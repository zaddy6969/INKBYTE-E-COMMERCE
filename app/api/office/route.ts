import { findProduct } from '@/lib/catalogue';
import {
  createEntry,
  changeEntry,
  reference,
  num,
  str,
  check,
  Invalid,
  type Input,
} from '@/lib/office/records';
import {
  statusLabel,
  type Entry,
  type Person,
  type Stock,
  type Dashboard,
} from '@/lib/office/model';

const local = process.env.INKBYTE_EMULATOR === '1' && !process.env.VERCEL;
const root = local
  ? 'http://127.0.0.1:9000'
  : 'https://inkbyte-store-default-rtdb.asia-southeast1.firebasedatabase.app';
const response = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
const quota = new Map<string, { until: number; count: number }>();
function limit(request: Request) {
  const ip = request.headers.get('x-real-ip') || 'local';
  const now = Date.now();
  if (quota.size > 4000)
    for (const [id, q] of quota) if (q.until <= now) quota.delete(id);
  let bucket = quota.get(ip);
  if (!bucket || bucket.until <= now) {
    bucket = { until: now + 60000, count: 0 };
    quota.set(ip, bucket);
  }
  if (++bucket.count > 35) throw new Invalid('Please retry in a minute.', 429);
}

// Firebase, not the browser or decoded claims, enforces permissions on every read
// and write. Never return the raw office tree, private notes or other users to a shopper.
function connection(req: Request) {
  const header = req.headers.get('authorization');
  let uid = '',
    email = '',
    time = 0,
    token = '';
  if (header !== null) {
    try {
      if (
        !/^Bearer [\w-]+\.[\w-]+\.[\w-]*$/.test(header) ||
        header.length > 7000
      )
        throw Error();
      token = header.slice(7);
      const claims = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString(),
      );
      if (
        !claims.email_verified ||
        !claims.email ||
        typeof claims.sub !== 'string' ||
        !/^[-_a-zA-Z0-9]{6,128}$/.test(claims.sub) ||
        !Number.isInteger(claims.auth_time)
      )
        throw Error();
      uid = claims.sub;
      email = claims.email;
      time = claims.auth_time;
    } catch {
      throw new Invalid('Please sign in with a verified account.', 401);
    }
  }
  async function db(path: string, body?: unknown, method = 'PATCH') {
    const url = new URL(root + '/office' + path + '.json');
    if (token) url.searchParams.set('auth', token);
    if (local) url.searchParams.set('ns', 'demo-inkbyte-default-rtdb');
    if (body) url.searchParams.set('print', 'silent');
    const res = await fetch(url, {
      method: body ? method : 'GET',
      cache: 'no-store',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8500),
    });
    if ([401, 403].includes(res.status))
      throw new Invalid(
        body
          ? 'Save rejected. Refresh and check the latest version.'
          : 'Owner access required. Please sign in again.',
        403,
      );
    if (!res.ok) throw Error();
    return body ? null : res.json();
  }
  return { uid, email, time, db };
}
type Raw = {
  inbox?: Record<string, { created: number; uid: string; payload: string }>;
  changes?: Record<string, { entry: string; version: number }>;
  people?: Record<
    string,
    { email: string; registered: number; logins: Record<string, number> }
  >;
  stock?: Record<string, Stock>;
};
function dashboard(raw: Raw): Dashboard {
  const entries: Entry[] = [];
  for (const [ref, r] of Object.entries(raw.inbox || {})) {
    try {
      const edited = raw.changes?.[ref];
      if (edited) {
        entries.push(JSON.parse(edited.entry));
        continue;
      }
      const body = JSON.parse(r.payload);
      entries.push(
        createEntry(
          { ...body, ref },
          r.uid === 'guest' ? '' : r.uid,
          r.created,
          false,
        ),
      );
    } catch {
      /* Untrusted, malformed submissions must never break the inbox. */
    }
  }
  for (const [ref, edit] of Object.entries(raw.changes || {})) {
    if (!raw.inbox?.[ref]) entries.push(JSON.parse(edit.entry));
  }
  const people: Person[] = [];
  for (const [uid, p] of Object.entries(raw.people || {})) {
    const logins = Object.values(p.logins || {})
      .map((t) => t * 1000)
      .sort((a, b) => b - a)
      .slice(0, 60);
    if (p.email && logins.length)
      people.push({
        uid,
        email: p.email,
        registered: p.registered || logins[logins.length - 1],
        logins,
      });
  }
  return { entries, people, inventory: Object.values(raw.stock || {}) };
}
export async function POST(req: Request) {
  try {
    if (
      req.headers.get('sec-fetch-site') === 'cross-site' ||
      !/^application\/json(;|$)/i.test(req.headers.get('content-type') || '')
    )
      throw new Invalid('Invalid request.', 403);
    limit(req);
    if (Number(req.headers.get('content-length')) > 100000)
      throw new Invalid('Request is too large.', 413);
    const text = await req.text();
    check(text.length < 95000);
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Invalid();
    }
    check(
      payload &&
        typeof payload.action === 'string' &&
        payload.data &&
        typeof payload.data === 'object',
    );
    const action = payload.action,
      d: Input = payload.data;
    const { uid, email, time, db } = connection(req);
    const now = Date.now();
    if (action === 'submit') {
      const entry = createEntry(d, uid, now);
      const body = JSON.stringify({
        contact: entry.contact,
        source: entry.source,
        estimate: entry.estimate,
        items: entry.items.map((l) => ({
          id: l.id,
          qty: l.qty,
          batch: l.units / l.qty,
          details: l.details,
        })),
      });
      check(body.length <= 60000);
      await db(
        '/inbox/' + entry.ref,
        { uid: uid || 'guest', created: { '.sv': 'timestamp' }, payload: body },
        'PUT',
      );
      return response({ ref: entry.ref, source: entry.source });
    }
    if (!uid) throw new Invalid('Please sign in.', 401);
    if (action === 'access') {
      // This empty path inherits the owner-only read rule. No dashboard data
      // or owner email needs to be downloaded to show a navigation link.
      try {
        await db('/access');
        return response({ owner: true });
      } catch (err) {
        if (err instanceof Invalid && err.status === 403)
          return response({ owner: false });
        throw err;
      }
    }
    if (action === 'login') {
      await db('/people/' + uid, {
        email,
        registered: num(d.registered, now),
        ['logins/' + time]: time,
      });
      const statuses = (await db('/status/' + uid)) || {};
      return response({
        orders: Object.entries(statuses).map(([ref, stage]) => ({
          ref,
          stage,
        })),
      });
    }
    const state = dashboard((await db('')) || {});
    if (action === 'dashboard') return response(state);
    if (action === 'stock') {
      const id = str(d.id);
      check(findProduct(id));
      const record = {
        id,
        count: num(d.count),
        threshold: num(d.threshold),
        version: num(d.version) + 1,
        at: now,
      };
      await db('/stock/' + id, record, 'PUT');
      state.inventory = [record, ...state.inventory.filter((x) => x.id !== id)];
    } else {
      const ref = reference(d.ref);
      const old = state.entries.find((r) => r.ref === ref);
      let next: Entry;
      if (action === 'manual') {
        check(!old);
        next = createEntry(d, '', now, true);
      } else {
        check(
          old &&
            (action === 'update' ||
              action === 'delete' ||
              action === 'restore'),
        );
        next = changeEntry(old, d, now, action);
      }
      const patch: Input = {
        ['changes/' + ref]: {
          version: next.version,
          entry: JSON.stringify(next),
        },
      };
      if (next.uid && action === 'update')
        patch['status/' + next.uid + '/' + ref] = statusLabel(next);
      await db('', patch);
      state.entries = [next, ...state.entries.filter((r) => r.ref !== ref)];
    }
    return response(state);
  } catch (err) {
    return err instanceof Invalid
      ? response({ error: err.message }, err.status)
      : response(
          {
            error:
              'Unable to reach the store. Refresh to check before retrying.',
          },
          503,
        );
  }
}
