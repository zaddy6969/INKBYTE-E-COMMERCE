// After npm run build, start Next on port 3202 and run:
// firebase emulators:exec --only auth,database --project demo-inkbyte "node tests/account.cjs"
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const web = 'http://127.0.0.1:3202';
const auth = 'http://127.0.0.1:9099';
const db = 'http://127.0.0.1:9000';
const namespace = 'demo-inkbyte-default-rtdb';
const email = 'inkbyte-local-emulator@gmail.com';
const password = 'example-local-only';
const api = async (method, data) => {
  const res = await fetch(auth+'/identitytoolkit.googleapis.com/v1/accounts:'+method+'?key=demo',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  const result = await res.json();
  assert(res.ok,result.error?.message);
  return result;
};
async function code(type) {
  const {oobCodes} = await (await fetch(auth+'/emulator/v1/projects/demo-inkbyte/oobCodes')).json();
  return oobCodes.filter(x=>x.email===email && x.requestType===type).at(-1).oobCode;
}
(async()=>{
  const binary=process.env.INKBYTE_CHROMIUM_MODULE?require(process.env.INKBYTE_CHROMIUM_MODULE).default:null;
  const browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args}:{headless:true});
  const page=await browser.newPage({viewport:{width:360,height:800}});
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on("response",r=>{if(r.url().endsWith("/api/office")&&!r.ok())console.log("Office error",r.status())});
  const click=selector=>page.locator(selector).first().click();
  const visible=selector=>page.locator(selector).first().waitFor();
  const credentials=async (pw=password)=>{
    await page.fill('#ib-email',email);
    await page.fill('#ib-password',pw);
    await click('.ib-account [type=submit]');
  };
  try{
    // Isolate the production bundle from real Firebase endpoints.
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.host==='identitytoolkit.googleapis.com'){
        if(route.request().method()==='OPTIONS')return route.fulfill({headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST, GET, OPTIONS','access-control-allow-headers':'*'}});
        const response=await route.fetch({url:auth+'/'+url.host+url.pathname+'?key=demo'});
        return route.fulfill({response,headers:{...response.headers(),'access-control-allow-origin':'*'}});
      }
      if(url.origin===web && url.pathname.endsWith('.js')){
        const response=await route.fetch();
        const body=(await response.text()).replace('https://inkbyte-store-default-rtdb.asia-southeast1.firebasedatabase.app',db+'?ns='+namespace);
        return route.fulfill({response,body});
      }
      if(url.origin!==web && url.origin!==db) return route.abort();
      await route.continue();
    });
    await page.goto(web+'/collections/all');
    await visible('.product-card .save-btn');
    await click('.product-card .save-btn');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('inkbyte-v1-saved'))?.length===1);
    const guest=await page.evaluate(()=>JSON.parse(localStorage.getItem('inkbyte-v1-saved'))[0]);
    await click('.ib-user');
    await click('.ib-options button');
    await page.screenshot({path:'/tmp/ib-mobile.png'});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await credentials();
    await visible('.ib-notice:has-text("Verification email requested")');
    assert.match(await page.innerText('.ib-verify'),/Spam or Junk/);
    assert.match(await page.innerText('.ib-verify'),/Verify your email for INKBYTE/);
    assert.equal(await page.locator('#ib-password').count(),0);
    assert(await page.locator('.ib-verify .ib-options button').first().isDisabled());
    const search = await page.locator('.ib-mail-search').getAttribute('href');
    assert.equal(decodeURIComponent(search),'https://mail.google.com/mail/#search/in:anywhere from:inkbyte-store.firebaseapp.com');
    await page.screenshot({path:'/tmp/ib-verify.png'});
    await click('.ib-verify .ib-primary');
    assert.equal(await page.inputValue('#ib-email'),email);
    await credentials();
    await visible('.ib-notice:has-text("Verify your email first")');
    await click('.ib-verify .ib-primary');
    await page.reload();
    await click('.ib-user');
    await click('.ib-options button:has-text("Resend verification")');
    await page.route('**/accounts:sendOobCode?*',async route=>{
      if (route.request().method()==='OPTIONS') return route.fallback();
      await route.fulfill({status:400,headers:{'access-control-allow-origin':'*'},json:{error:{message:'TOO_MANY_ATTEMPTS_TRY_LATER'}}});
    });
    await credentials();
    await visible('.ib-error:has-text("Your account exists")');
    assert.equal(await page.locator('.ib-verify').count(),0);
    await page.unroute('**/accounts:sendOobCode?*');
    await credentials();
    await visible('.ib-notice:has-text("Verification email requested")');
    await click('.ib-verify .ib-primary');
    const login=()=>api('signInWithPassword',{email,password,returnSecureToken:true});
    const {localId,idToken}=await login();
    const customer=async(token,path='',value)=>fetch(db+'/customers/'+localId+path+'.json?ns='+namespace+(token?'&auth='+token:''),value===undefined?{}:{method:'PUT',body:JSON.stringify(value)});
    for(const token of ['',idToken]){
      assert.equal((await customer(token)).status,401);
      assert.equal((await customer(token,'/saved/g26',true)).status,401);
    }
    await api('update',{oobCode:await code('VERIFY_EMAIL')});
    const owner=(await login()).idToken;
    assert.equal((await customer(owner,'/saved/g28',true)).status,200);
    assert.equal((await customer(owner,'/profile','anything')).status,401);
    assert.equal((await customer(owner,'/quotes/invalid',true)).status,401);
    const second={email:'other@example.test',password,returnSecureToken:true};
    const signup=await api('signUp',second);
    await api('sendOobCode',{requestType:'VERIFY_EMAIL',idToken:signup.idToken});
    const codes=await (await fetch(auth+'/emulator/v1/projects/demo-inkbyte/oobCodes')).json();
    await api('update',{oobCode:codes.oobCodes.find(x=>x.email===second.email).oobCode});
    const other=await api('signInWithPassword',second);
    assert.equal((await customer(other.idToken,'/saved/g26',true)).status,401);
    await credentials();
    await visible('.ib-account a:has-text("Saved products (1)")');
    await click('.ib-account a.ib-primary');
    await visible('.save-btn[data-id="g28"]');
    await click('.save-btn[data-id="g28"]');
    await visible('.badge-count:has-text("0")');
    await page.goto(web+'/products/a3-flyer');
    await visible('.ib-user i.connected');
    assert.equal(await page.locator('a[href="/admin"]').count(), 0);
    await click('.save-btn[data-id=p16]');
    await click('.order-add');
    await click('.order-checkout');
    await visible('#checkout-form');
    for(const [name,value] of Object.entries({name:'Sample',email,phone:'9999999999',address:'Test address',city:'Bengaluru',postcode:'560001',locality:'Peenya Main Road',landmark:'Near park'})){
      await page.locator('#checkout-form [name="'+name+'"]').fill(value);
    }
    await page.selectOption('#checkout-form [name=state]','Karnataka');
    await page.check('[name="acknowledge"]');
    await click('#checkout-form button[type="submit"]');
    await visible('.success-panel');
    await click('[data-submit-request]');
    await visible('h1:has-text("Order received")');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('inkbyte-v1-cart')).length),0);
    assert.equal(await page.locator('.cart-counter:visible').count(),0);
    assert.equal(await page.locator('.success-panel a[href*="wa.me"]').count(),0);
    await click('.ib-user');
    await click('.ib-account summary:has-text("Saved references")');
    await visible('.ib-account a[href^="mailto:"]');
    await page.reload();
    await visible('.ib-user i.connected');
    await click('.ib-user');
    await click('.ib-account summary:has-text("Saved references")');
    await visible('.ib-account a[href^="mailto:"]');
    const doc=await (await customer(owner)).json();
    assert.deepEqual(doc.saved,{p16:true});
    assert.deepEqual(Object.keys(doc).sort(),['quotes','saved']);
    assert.match(Object.keys(doc.quotes)[0],/^IB-QUOTE-/);
    assert.equal((await customer(other.idToken)).status,401);
    await click('.ib-account button:has-text("Sign out")');
    await visible('#ib-email');
    assert(await page.evaluate(()=>!Object.keys(sessionStorage).some(key=>key.startsWith('inkbyte-session-'))));
    assert(await page.evaluate(address=>!JSON.stringify(localStorage).includes(address),email));
    await click('.ib-account button:has-text("Forgot password")');
    await page.fill('#ib-email',email);
    await click('.ib-account [type=submit]');
    await visible('.ib-notice:has-text("reset link")');
    await api('resetPassword',{oobCode:await code('PASSWORD_RESET'),newPassword:password+'2'});
    await credentials();
    await visible('.ib-error');
    await page.setViewportSize({width:1440,height:900});
    await credentials(password+'2');
    await visible('.ib-account a:has-text("Saved products (1)")');
    await click('.ib-account button:has-text("Sign out")');
    await page.screenshot({path:'/tmp/ib-desktop.png'});
    await click('.ib-close');
    await click('a[aria-label="Saved products"]');
    await visible('.save-btn[data-id="'+guest+'"]');
    assert.deepEqual(errors,[]);
    console.log('PASS: verification, private data rules, favourites, quote references, session restore, guest isolation and password reset.');
  }catch(e){
    console.error(errors,await page.locator('.ib-account').innerText().catch(()=>''),page.url());
    await page.screenshot({path:'/tmp/ib-debug.png'});
    throw e;
  }finally{await browser.close();}
})();
