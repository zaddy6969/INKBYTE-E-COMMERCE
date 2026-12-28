import deliveryStates from '../india-states.json';
import { findProduct } from '../catalogue';
import {
  stages,
  rupees,
  type Entry,
  type Contact,
  type Line,
  type Stage,
} from './model';
export class Invalid extends Error {
  constructor(
    message = 'Check the details and try again.',
    public status = 400,
  ) {
    super(message);
  }
}
export function check(ok: unknown, message?: string): asserts ok {
  if (!ok) throw new Invalid(message);
}
export function str(v: unknown, max = 150) {
  if (v == null) return '';
  check(typeof v === 'string' && v.length <= max);
  return v.trim();
}
export function num(n: unknown, max = 1000000000) {
  check(typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max);
  return n;
}
export function reference(v: unknown) {
  check(
    typeof v === 'string' && /^IB-QUOTE-[A-Z0-9]{5,18}$/.test(v),
    'Invalid quote reference.',
  );
  return v;
}
export type Input = Record<string, unknown>;
function object(value: unknown): asserts value is Input {
  check(!!value && typeof value === 'object' && !Array.isArray(value));
}
export function createEntry(
  data: Input,
  uid: string,
  at: number,
  manual = false,
  lookup = findProduct,
  verifiedEstimate = false,
): Entry {
  const ref = reference(data.ref);
  const raw = data.contact;
  object(raw);
  const contact = {} as Contact;
  for (const key of [
    'name',
    'phone',
    'email',
    'company',
    'deliveryMode',
    'address',
    'locality',
    'landmark',
    'city',
    'state',
    'postcode',
    'interest',
    'message',
    'notes',
    'requiredDate',
    'quantity',
    'bulkPricing',
  ]) {
    const s = str(
      raw[key],
      key === 'message'
        ? 4000
        : key === 'notes'
          ? 2000
          : key === 'address'
            ? 300
            : 180,
    );
    if (s) contact[key] = s;
  }
  check(
    contact.name &&
      /^[+()0-9 -]{7,20}$/.test(contact.phone || '') &&
      contact.phone.replace(/\D/g, '').length >= 7,
    'Enter a name and valid phone number.',
  );
  check(
    !contact.postcode || /^[1-9]\d{5}$/.test(contact.postcode),
    'Check the PIN code.',
  );
  // Older records predate structured addresses. Keep those readable.
  if (contact.deliveryMode) {
    check(
      contact.postcode && ['address', 'later'].includes(contact.deliveryMode),
      'Check the delivery option and PIN.',
    );
    if (contact.deliveryMode === 'address') {
      check(
        contact.address &&
          contact.locality &&
          contact.city &&
          deliveryStates.includes(contact.state),
        'Enter a complete delivery address and choose a state or union territory.',
      );
    } else {
      for (const field of ['address', 'locality', 'landmark', 'city', 'state'])
        delete contact[field];
    }
  }
  check(Array.isArray(data.items) && data.items.length <= 100);
  const items: Line[] = data.items.map((x: unknown) => {
    object(x);
    const p = lookup(str(x.id));
    check(
      p,
      'This selection includes an unavailable product. Please check your cart.',
    );
    const qty = num(x.qty, 100000);
    check(qty > 0);
    const batch = p.cardType ? num(x.batch ?? 100, 100000) : p.packSize || 1;
    check(batch > 0);
    return {
      id: p.id,
      name: p.name,
      code: p.productNumber,
      qty,
      units: qty * batch,
      details: str(x.details, 4000),
    };
  });
  check(
    items.length || contact.message,
    'Add a product or project description.',
  );
  // This is a request for an order. The owner still agrees the binding
  // amount with the customer before confirmation, stock or revenue changes.
  const estimate =
    !manual && items.length && data.estimate
      ? num(data.estimate, Number.MAX_SAFE_INTEGER)
      : 0;
  const order =
    !manual &&
    data.source === 'Order' &&
    !!estimate &&
    !contact.bulkPricing &&
    !!contact.postcode &&
    (verifiedEstimate || items.every((line) => (lookup(line.id).initialPrice || 0) > 0));
  return {
    ref,
    ...(estimate ? { estimate } : {}),
    created: at,
    uid,
    contact,
    items,
    source: manual
      ? 'Manual'
      : order
        ? 'Order'
        : items.length
          ? 'Store'
          : data.source === 'Bulk'
            ? 'Bulk'
            : 'Contact',
    stage: 'Enquiry',
    confirmed: 0,
    total: 0,
    paid: 0,
    tracking: '',
    notes: '',
    history: [
      {
        at,
        event: manual
          ? 'Entered by owner'
          : order
            ? 'Order submitted for confirmation'
            : 'Enquiry submitted',
      },
    ],
    version: 1,
  };
}
export function changeEntry(
  old: Entry,
  d: Input,
  at: number,
  action: 'update' | 'delete' | 'restore' = 'update',
): Entry {
  if (old.version !== d.version)
    throw new Invalid('This order changed. Refresh and try again.', 409);
  if (action !== 'update') {
    const deleting = action === 'delete';
    check(
      deleting !== Boolean(old.deletedAt),
      'Refresh to see the current order.',
    );
    return {
      ...old,
      deletedAt: deleting ? at : undefined,
      version: old.version + 1,
      history: [
        ...old.history,
        { at, event: deleting ? 'Moved to Deleted' : 'Restored from Deleted' },
      ],
    };
  }
  check(!old.deletedAt, 'Restore this record before editing it.');
  const stage = d.stage as Stage;
  const current = stages.indexOf(old.stage);
  check(
    stage === old.stage ||
      (current < 5 && (stage === 'Cancelled' || stage === stages[current + 1])),
    'Invalid status change.',
  );
  const confirmed = old.confirmed || (stage === 'Confirmed' ? at : 0);
  const total = num(d.total),
    paid = num(d.paid);
  check(
    confirmed ? total > 0 && paid <= total : !total && !paid,
    'Check the agreed total and amount received.',
  );
  check(
    !old.confirmed || total === old.total,
    'The agreed total is locked after confirmation.',
  );
  check(
    stage !== 'Cancelled' || !paid,
    'Reconcile any payment before cancelling.',
  );
  const tracking = str(d.tracking, 200),
    notes = str(d.notes, 3000);
  const trackingUrl=str(d.trackingUrl??old.trackingUrl,500);
  const courier=str(d.courier??old.courier,70);
  if(trackingUrl){
    let parsed:URL|undefined;
    try { parsed=new URL(trackingUrl); }catch{}
    check(parsed&&parsed.protocol==='https:'&&!parsed.username&&!parsed.password,'Enter an HTTPS tracking link.');
  }
  check(old.payment?.status!=='created'||(paid===old.paid&&stage!=='Cancelled'),'Cancel or reconcile the payment link first.');
  check(old.payment?.status!=='paid'||paid===old.paid,'Reconcile the payment with Razorpay first.');
  const changes = [];
  if (stage !== old.stage)
    changes.push(
      stage === 'Confirmed' ? 'Confirmed at ' + rupees(total) : stage,
    );
  if (old.paid !== paid) changes.push('Received to date ' + rupees(paid));
  if ((old.trackingUrl||'')!==trackingUrl||(old.courier||'')!==courier||old.tracking !== tracking) changes.push('Tracking updated');
  if (old.notes !== notes) changes.push('Private notes updated');
  check(changes.length, 'No changes to save.');
  return {
    ...old,
    stage,
    total,
    paid,
    tracking, trackingUrl, courier,
    notes,
    confirmed,
    version: old.version + 1,
    history: [...old.history, { at, event: changes.join(' · ') }],
  };
}
