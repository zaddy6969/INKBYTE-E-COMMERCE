import {changeLead} from '@/lib/office/lead-actions';
import {recalculate} from '@/lib/office/estimate';
import * as shop from '@/lib/office/shop';
import { snapshot, saveListing } from '@/lib/listing-store';
import { mergeProducts, type Listing } from '@/lib/listings';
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
function dashboard(
  raw: Raw,
  listings: Listing[],
  lookup: (id: string) => Listing,
): Dashboard {
  const entries: Entry[] = [];
  for (const [ref, r] of Object.entries(raw.inbox || {})) {
    try {
      const edited = raw.changes?.[ref];
      if (edited) {
        entries.push(JSON.parse(edited.entry));
        continue;
      }
      const body = JSON.parse(r.payload);
      const entry = createEntry(
          { ...body, ref },
          r.uid === 'guest' ? '' : r.uid,
          r.created,
          false,
          // Keep the name and order classification from checkout, including
          // when the owner later renames a listing or switches to quoting.
          (id) => {
            const current = lookup(id);
            if (!current) return current;
            const line = body.items.find((x: Input) => x.id === id);
            const name = str(line?.name, 110) || current.name;
            return {
              ...current,
              name,
              initialPrice:
                body.source === 'Order' ? body.estimate : current.initialPrice,
            };
          },
        );
      if(typeof body.receiptProof==='string'&&/^[0-9a-f]{64}$/.test(body.receiptProof))
        entry.receiptProof=body.receiptProof;
      if (body.coupon && typeof body.coupon==='string' && Number.isSafeInteger(body.discount) && body.discount>0){
        entry.coupon=str(body.coupon,24);
        entry.discount=body.discount;
      }
      entries.push(entry);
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
  return {
    entries,
    people,
    listings,
    inventory: Object.values(raw.stock || {}),
  };
}
export async function POST(req: Request) {
  try {
    if(req.headers.get('x-inkbyte-art')==='1'){
      if(req.headers.get('sec-fetch-site')==='cross-site')throw new Invalid('Invalid request.',403);
      limit(req);
      return response(await shop.upload(req));
    }
    if (
      req.headers.get('sec-fetch-site') === 'cross-site' ||
      !/^application\/json(;|$)/i.test(req.headers.get('content-type') || '')
    )
      throw new Invalid('Invalid request.', 403);
    limit(req);
    const photoReview = req.headers.get('x-inkbyte-review') === '1';
    const large = req.headers.get('x-inkbyte-listing') === '1';
    if (large) await connection(req).db('/access');
    if (Number(req.headers.get('content-length')) > (large ? 3200000 : photoReview ? 900000 : 100000))
      throw new Invalid('Request is too large.', 413);
    const text = await req.text();
    check(text.length < (large ? 3100000 : photoReview ? 890000 : 95000));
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
    if(photoReview)check(action==='review');
    const { uid, email, time, db } = connection(req);
    const now = Date.now();
    if(action==='coupon')return response(await shop.coupon(d));
    if(action==='receipt'||action==='review'){
      if(uid)await db('/status/'+uid);
      if(action==='receipt'){
        const order=await shop.receipt(d,uid);
        const attachments=await shop.files(order.ref);
        return response({...order,attachments:attachments.map(f=>f.item),
          artwork:attachments.map(({name,item,line,slot})=>({name,item,line,slot:slot||0}))});
      }
      await shop.review(d,uid);
      return response({ok:true});
    }
    if(action==='account'||action==='address'){
      if(!uid)throw new Invalid('Please sign in.',401);
      await db('/status/'+uid);
      return response(action==='address'?{addresses:await shop.address(uid,d)}:await shop.account(uid));
    }
    if (action === 'submit') {
      const products = mergeProducts((await snapshot()).entries);
      recalculate(d,products);
      const entry = createEntry(d, uid, now, false, (id) =>
        products.find(p=>p.id===id)!, true);
      if(d.ticket)entry.receiptProof=shop.proof(d.ticket);
      if(entry.items.length)shop.enforceStock(entry,await shop.stock());
      if(d.coupon){
        check(entry.source==='Order'&&entry.estimate,'Coupons require a priced order.');
        const deal=await shop.coupon({code:d.coupon,amount:entry.estimate});
        check(deal.discount===d.discount,'Coupon changed. Review your cart.');
        entry.coupon=deal.coupon;
        entry.discount=deal.discount;
        entry.estimate-=deal.discount;
      }
      const body = JSON.stringify({
        receiptProof:entry.receiptProof,
        coupon:entry.coupon,discount:entry.discount,
        contact: entry.contact,
        source: entry.source,
        estimate: entry.estimate,
        items: entry.items.map((l) => ({
          id: l.id,
          ...(products.find((p) => p.id === l.id)?.revision
            ? { name: l.name }
            : {}),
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
      // Firebase acceptance is final. Secondary services cannot turn it into a failed checkout.
      const [record,mail]=await Promise.allSettled([shop.project(entry),shop.notify(entry,'received')]);
      return response({ ref:entry.ref,source:entry.source,tracking:record.status==='fulfilled',mail:mail.status==='fulfilled'?mail.value:'failed' });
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
    // Authorize through Firebase rules before any private listing read or write.
    if(action==='reviewPhoto'){
      await db('/access');
      const body=await shop.reviewImage(str(d.key,36),true);
      return response({photo:body?'data:image/webp;base64,'+Buffer.from(body).toString('base64'):null});
    }
    if(action==='artwork'){
      await db('/access');
      const result=await shop.artwork(d);
      return result instanceof Response?result:response(result);
    }
    const raw = (await db('')) || {};
    if(action==='analytics')await shop.setMeasurement(d);
    if(action==='offer')await shop.manageCoupon(d);
    if(action==='moderate')await shop.moderate(d);
    const current = await snapshot();
    const products = mergeProducts(current.entries, true);
    const lookup = (id: string) => products.find((p) => p.id === id)!;
    const listed = (id: string) =>
      products.find((p) => p.id === id && !p.archived)!;
    const state = dashboard(raw, current.entries, lookup);
    state.controls=await shop.controls();
    if(action==='dashboard'||action==='offer'||action==='moderate'||action==='analytics'){
      if(action==='dashboard'&&state.inventory.length)await shop.syncStock(state,now);
      return response(state);
    }
    if (action === 'listing') {
      state.listings = await saveListing(d, current);
      return response(state);
    }

    if (action === 'stock') {
      const id = str(d.id);
      check(lookup(id));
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
      if(action==='sync'){check(old);await shop.project(old);return response(state)}
      if (action === 'manual') {
        check(!old);
        next = createEntry(d, '', now, true, listed);
        check(!d.nextStep||d.followUp,'Choose a date for the reminder.');
        if(d.followUp){
          const scheduled=changeLead(next,{version:1,mode:'schedule',date:d.followUp,nextStep:d.nextStep},now);
          next={...scheduled,version:1};
        }
      } else if(action==='lead'){
        check(old);
        next=changeLead(old,d,now);
      } else if(action==='payment'){
        check(old);
        next=await shop.payment(old,d);
      } else if (action === 'revise') {
        check(
          old && !old.deletedAt && !old.confirmed && old.stage === 'Enquiry',
          'Only pending requests can be edited.',
        );
        if (old.version !== d.version)
          throw new Invalid('Refresh this order before editing.', 409);
        const updated = createEntry(
          { ref, contact: old.contact, items: d.items },
          old.uid,
          now,
          true,
          (id) =>
            old.items.some((line) => line.id === id) ? lookup(id) : listed(id),
        );
        check(updated.items.length, 'Keep at least one item.');
        const before = old.items.map((x) => x.code + ' × ' + x.qty).join(', ');
        const after = updated.items
          .map((x) => x.code + ' × ' + x.qty)
          .join(', ');
        next = {
          ...old,
          items: updated.items,
          lead:old.lead?{...old.lead,quote:undefined}:undefined,
          estimate: undefined, coupon:undefined, discount:undefined,
          version: old.version + 1,
          history: [
            ...old.history,
            { at: now, event: (old.lead?.quote?'Quotation cleared · ':'')+'Items edited · ' + before + ' → ' + after },
          ],
        };
      } else {
        check(
          old &&
            (action === 'update' ||
              action === 'delete' ||
              action === 'restore'),
        );
        next = changeEntry(old, d, now, action);
      }
      if(action==='update' && next.lead && ((!old?.confirmed&&next.confirmed)||next.stage==='Cancelled')){
        next.lead={...next.lead,followUp:undefined,repeat:undefined,nextStep:undefined};
      }
      if(next.confirmed&&!old?.confirmed)shop.enforceStock(next,shop.stockOf(state));
      const patch: Input = {
        ['changes/' + ref]: {
          version: next.version,
          entry: JSON.stringify(next),
        },
      };
      if (next.uid && (action === 'update'||action==='payment'||action==='revise'))
        patch['status/' + next.uid + '/' + ref] = statusLabel(next);
      await db('', patch);
      state.entries = [next, ...state.entries.filter((r) => r.ref !== ref)];
      const receiptChanged=action==='lead' && (d.mode==='publishQuote'||d.mode==='withdrawQuote'||
        (d.mode==='quote'&&old?.lead?.quote?.sharedAt));
      if(receiptChanged||(action!=='lead'&&action!=='delete'&&action!=='restore')){
        try {await shop.project(next)}catch{state.warning='Order saved. Customer sync failed. Retry from order details.'}
        if(next.confirmed&&!old?.confirmed){
          try{await shop.notify(next,'confirmed')}catch{state.warning='Order saved. Confirmation email failed.'}
        }
      }
    }
    if(state.inventory.length&&(action==='stock'||action==='update')){
      try{await shop.syncStock(state,now)}catch{state.warning='Saved. Refresh to retry stock sync.'}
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
