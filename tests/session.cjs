const { chromium } = require('playwright');
// Run after catalogue preparation with node tests/session.cjs.
// Use the real Firebase browser SDK and persistent Chromium profile with
// isolated responses. No traffic reaches the live site or Firebase.
const moduleName = process.env.INKBYTE_CHROMIUM_MODULE;
const mod = moduleName ? require(moduleName) : null;
const binary = mod?.default || mod;
const assert = require('node:assert/strict'),
  fs = require('fs');
const esbuild = require('esbuild');
const dir = fs.mkdtempSync(
  require('node:path').join(require('node:os').tmpdir(), 'ib-restore-'),
);
let ctx;
(async () => {
  const js = (
    await esbuild.build({
      stdin: {
        contents: `
import {createRoot} from 'react-dom/client';
import Account from './components/account';
import Admin from './app/admin/office';
createRoot(document.getElementById('root')).render(location.pathname==='/admin'?<Admin/>:<Account/>);`,
        resolveDir: process.cwd(),
        loader: 'tsx',
      },
      write: false,
      bundle: true,
      platform: 'browser',
      jsx: 'automatic',
      tsconfig: 'tsconfig.json',
      define: { 'process.env.NODE_ENV': '"production"' },
      plugins: [
        {
          name: 'offline',
          setup(b) {
            b.onResolve({ filter: /^firebase\/database$/ }, () => ({
              path: 'db',
              namespace: 'local',
            }));
            b.onLoad({ filter: /.*/, namespace: 'local' }, () => ({
              contents: `
export const getDatabase=()=>({}),set=()=>Promise.resolve(),ref=(_,path)=>path,query=p=>p,orderByChild=()=>null,limitToLast=()=>null;
export function onValue(p,fn){queueMicrotask(()=>fn({val:()=>p==='.info/connected'?true:{},child:()=>({val:()=>({})}),forEach:()=>{}})); return ()=>{}}
`,
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
  const base = 'http://127.0.0.1:3218';
  const email = 'local@example.test',
    uid = 'demoLocalBuyer';
  const info = {
    localId: uid,
    email,
    emailVerified: true,
    createdAt: String(Date.now() - 100000),
    lastLoginAt: String(Date.now()),
  };
  const errors = [];
  let renewals = 0,
    authTime = 0;
  let logins = 0,
    deny = false,
    offline = false,
    lookups = 0;
  function exampleToken() {
    const now = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(
      JSON.stringify({
        sub: uid,
        auth_time: authTime,
        email,
        email_verified: true,
        iat: now,
        exp: now + 3600,
      }),
    ).toString('base64url');
    return 'e30.' + payload + '.demo';
  }
  async function launch() {
    ctx = await chromium.launchPersistentContext(
      dir,
      binary
        ? {
            args: binary.args.filter(
              (x) => x !== '--incognito' && x !== '--single-process',
            ),
            executablePath: await binary.executablePath(),
            headless: true,
          }
        : { headless: true },
    );
    ctx.setDefaultTimeout(7000);
    ctx.on('page', (p) =>
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.error(e.message);
      }),
    );
    await ctx.route('**/*', async (r) => {
      const req = r.request(),
        u = new URL(req.url()),
        headers = {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'POST,GET,OPTIONS',
        };
      if (req.method() === 'OPTIONS') return r.fulfill({ headers });
      if (u.hostname === 'securetoken.googleapis.com') {
        renewals++;
        return r.fulfill({
          headers,
          json: {
            access_token: exampleToken(),
            refresh_token: 'offline-test',
            expires_in: '3600',
          },
        });
      }
      if (u.hostname === 'identitytoolkit.googleapis.com') {
        if (u.pathname.endsWith(':signInWithPassword')) {
          logins++;
          authTime = Math.floor(Date.now() / 1000);
          return r.fulfill({
            headers,
            json: {
              ...info,
              idToken: exampleToken(),
              refreshToken: 'offline-test',
              expiresIn: '3600',
            },
          });
        }
        if (u.pathname.endsWith(':lookup')) {
          lookups++;
          return r.fulfill({ headers, json: { users: [info] } });
        }
      }
      if (u.origin !== base) return r.abort();
      if (u.pathname === '/api/office') {
        const action = req.postDataJSON().action;
        if (action === 'dashboard' && offline)
          return r.fulfill({
            status: 503,
            json: { error: 'Temporarily unavailable' },
          });
        if (action === 'dashboard' && deny)
          return r.fulfill({
            status: 403,
            json: { error: 'Owner access required. Please sign in again.' },
          });
        return r.fulfill({
          json: {
            owner: true,
            orders: [],
            addresses: [],
            entries: [],
            inventory: [],
            listings: [],
            people: [],
          },
        });
      }
      if (u.pathname === '/js')
        return r.fulfill({ contentType: 'text/javascript', body: js });
      if (req.resourceType() === 'document')
        return r.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><div id="root"></div><script src="/js"></script>',
        });
      return r.abort();
    });
    const p = await ctx.newPage();
    await p.goto(base);
    return p;
  }
  const signed = (p) => p.waitForSelector('.ib-user[aria-label="My account"]');
  const guest = (p) =>
    p.waitForSelector('.ib-user[aria-label="Sign in"]:enabled');
  let p = await launch();
  await guest(p);
  let observer = await ctx.newPage();
  await observer.goto(base + '/products/test');
  await guest(observer);
  await p.click('.ib-user');
  await p.fill('#ib-email', email);
  await p.fill('#ib-password', 'local-only');
  await p.click('button[type=submit]');
  await signed(p);
  await signed(observer);
  await p.reload();
  await signed(p);
  console.log('PASS verified login, existing tab and reload');
  let second = await ctx.newPage();
  await second.goto(base + '/products/test');
  await signed(second);
  console.log('PASS new storefront tab');
  await ctx.close();
  p = await launch();
  await signed(p);
  assert.equal(logins, 1);
  assert(lookups >= 4);
  console.log(
    'PASS browser restart with the same user profile, no credential prompt',
  );
  let admin = await ctx.newPage();
  await admin.clock.install();
  await admin.goto(base + '/admin');
  await admin.waitForSelector('.ib-stats');
  await admin.clock.fastForward(16 * 60 * 1000);
  await admin.waitForSelector('.ib-stats');
  await signed(p);
  console.log('PASS dashboard inactive for 16 minutes');
  await admin.clock.fastForward(60 * 60 * 1000);
  await p.reload();
  await signed(p);
  assert(renewals > 0);
  assert.equal(logins, 1);
  console.log('PASS expired ID token renewed without entering credentials');
  await admin.clock.fastForward(7 * 60 * 60 * 1000);
  await admin.waitForSelector('input[name=email]');
  await signed(p);
  console.log('PASS eight-hour owner lock preserves the store account');
  await ctx.close();
  p = await launch();
  await signed(p);
  admin = await ctx.newPage();
  offline = true;
  await admin.goto(base + '/admin');
  await admin.getByText('Retry', { exact: true }).waitFor();
  offline = false;
  await admin.getByText('Retry', { exact: true }).click();
  await admin.waitForSelector('.ib-stats');
  deny = true;
  await admin.reload();
  await admin.waitForSelector('input[name=email]');
  await p.reload();
  await signed(p);
  console.log(
    'PASS temporary error, retry and denied owner access preserve store login',
  );
  deny = false;
  await admin.fill('input[name=email]', email);
  await admin.fill('input[name=password]', 'local-only');
  await admin.click('button.primary');
  await admin.waitForSelector('.ib-stats');
  await p.click('.ib-user');
  await p.getByRole('button', { name: 'Sign out', exact: true }).click();
  await guest(p);
  await admin.waitForSelector('input[name=email]');
  console.log('PASS same user re-verification and cross-tab logout');
  await ctx.close();
  p = await launch();
  await guest(p);
  assert.equal(logins, 2);
  console.log('PASS explicit sign-out stays signed out after restart');
  assert.deepEqual(errors, []);
})()
  .catch(async (e) => {
    console.error(e.message);
    for (let p of ctx?.pages() || [])
      console.log(
        (
          await p
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(0, 120),
      );
    process.exitCode = 1;
  })
  .finally(async () => {
    await ctx?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
