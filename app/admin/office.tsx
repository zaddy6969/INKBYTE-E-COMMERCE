'use client';
import {
  useState,
  createContext,
  useContext,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import {
  ContactRound, ChartColumn,
  Trash2,
  RotateCcw,
  LayoutDashboard,
  Inbox,
  ShoppingBag,
  Users,
  Boxes,
  LogOut,
  ArrowRight,
  Plus,
  Download,
  Search,
  RefreshCw,
  ChevronRight,
  X,
  IndianRupee,
  Clock3,
  Eye,
  EyeOff,
  LockKeyhole,
  Printer,
  ArrowUpRight,
  Menu,
  PackageOpen,
  Minus,
} from 'lucide-react';
import deliveryStates from '@/lib/india-states.json';
import { catalogue, productUrl } from '@/lib/catalogue';
import { mergeProducts, type Listing } from '@/lib/listings';
import { Leads, LeadTools, Purchases, ReminderAlert, Sales } from './leads';
import { customerDirectory, dueToday, quoteStatus } from '@/lib/office/leads';
import { Services, OrderTools } from './services';
import { ListingForm, Inventory, EditLines } from './catalogue-tools';
import {
  active,
  statusLabel,
  inOrders,
  stages,
  rupees,
  units,
  when,
  istDay,
  orderId,
  type Entry,
  type Dashboard,
  type Person,
} from '@/lib/office/model';
import { office } from '@/lib/office/client';

const sections = [
  'Overview',
  'Leads',
  'Enquiries',
  'Orders',
  'Customers',
  'Sales',
  'Products',
  'Settings',
] as const;
const icons = [LayoutDashboard, ContactRound, Inbox, ShoppingBag, Users, ChartColumn, Boxes, PackageOpen];
const logo = (
  <img className="ib-logo" src="/assets/inkbyte-logo.png" alt="Inkbyte" />
);
const dateLabel = (day: string) =>
  new Date(day + 'T12:00:00Z').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
const sum = (rows: Entry[], field: 'paid' | 'total') =>
  rows.reduce((t, row) => t + row[field], 0);
const matches = (q: string, ...fields: (string | undefined)[]) =>
  fields.join(' ').toLowerCase().includes(q.trim().toLowerCase());
const recent = (a: Entry, b: Entry) => b.created - a.created;
const money = (v: FormDataEntryValue | null) => Math.round(Number(v) * 100);
function exportRows(title: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const s = String(cell);
          return (
            '"' +
            (/^[\s\u0000-\u001f]*[=+@-]/.test(s) ? "'" : '') +
            s.replaceAll('"', '""') +
            '"'
          );
        })
        .join(','),
    )
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }),
  );
  a.download = 'Inkbyte-' + title + '-' + istDay(Date.now()) + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
const Items = createContext<Listing[]>(catalogue.products);
function ProductThumb({ id }: { id?: string }) {
  const photo = useContext(Items).find((p) => p.id === id)?.photo;
  if (!photo) return null;
  return (
    <img
      className="ib-order-thumb"
      alt=""
      loading="lazy"
      width={56}
      height={56}
      src={
        '/' +
        (photo.small ||
          photo.thumbnail ||
          catalogue.photoSheets[photo.sheet].src)
      }
    />
  );
}
function deliveryAddress(c: Entry['contact']) {
  return [
    c.address,
    c.locality,
    c.landmark && 'Landmark · ' + c.landmark,
    [c.city, c.state].filter(Boolean).join(', '),
    c.postcode && c.postcode + ' · India',
    c.deliveryMode === 'later' && 'Full address to follow',
  ]
    .filter(Boolean)
    .join('\n');
}
function StageBadge({ r }: { r: Entry }) {
  if (r.deletedAt) return <span className="ib-status">Deleted</span>;
  return (
    <span className={'ib-status stage-' + r.stage}>
      {statusLabel(r) === 'Enquiry' ? 'New' : statusLabel(r)}
    </span>
  );
}
function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="ib-sheet"
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="ib-row">
        <h2>{title}</h2>
        <button aria-label="Close panel" type="button" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function RecordList({
  rows,
  open,
}: {
  rows: Entry[];
  open: (r: Entry) => void;
}) {
  if (!rows.length)
    return (
      <div className="ib-blank">
        <PackageOpen />
        No matching requests
      </div>
    );
  return (
    <div className="ib-records">
      {rows.map((r) => (
        <button className="ib-line" key={r.ref} onClick={() => open(r)}>
          <span>
            <b>{r.contact.name}</b>
            <small>{r.confirmed ? orderId(r) : r.ref}</small>
          </span>
          <span className="ib-order-preview">
            <ProductThumb id={r.items[0]?.id} />
            <span>
              {r.items[0]?.name || r.contact.interest || r.source}
              {r.items.length > 1 ? ' +' + (r.items.length - 1) : ''}
              <small>{when(r.created)}</small>
            </span>
          </span>
          <StageBadge r={r} />
          <span>
            {r.confirmed
              ? rupees(r.total)
              : r.estimate
                ? rupees(r.estimate)
                : 'Quote'}
            <small>
              {r.stage === 'Cancelled'
                ? 'Closed'
                : r.confirmed
                  ? r.paid === r.total
                    ? 'Paid'
                    : rupees(r.total - r.paid) + ' due'
                  : r.estimate
                    ? 'Estimate'
                    : r.source}
            </small>
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
    </div>
  );
}
function Trend({ rows }: { rows: Entry[] }) {
  const [period, setPeriod] = useState(7);
  const days = Array.from({ length: period }, (_, i) =>
    istDay(Date.now() - (period - 1 - i) * 86400000),
  );
  const values = days.map((day) =>
    sum(
      rows.filter((x) => istDay(x.confirmed) === day),
      'total',
    ),
  );
  const max = Math.max(1, ...values);
  return (
    <section className="ib-block">
      <div className="ib-row">
        <h2>Order value</h2>
        <select
          aria-label="Chart period"
          value={period}
          onChange={(e) => setPeriod(+e.target.value)}
        >
          {[7, 14, 30].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </select>
      </div>
      <strong className="ib-value">
        {rupees(values.reduce((a, b) => a + b, 0))}
      </strong>
      <div className="ib-chart">
        {days.map((day, i) => (
          <div
            key={day}
            tabIndex={0}
            aria-label={dateLabel(day) + ' ' + rupees(values[i])}
            data-tip={rupees(values[i])}
          >
            <i style={{ height: (values[i] / max) * 100 + '%' }} />
            <small>
              {i % Math.ceil(period / 7) === 0 ? dateLabel(day) : ''}
            </small>
          </div>
        ))}
      </div>
    </section>
  );
}
type Save = (action: string, data: unknown) => Promise<void>;
function Detail({ r, save, busy, user, controls, today, repeat }: { today:string;repeat:()=>void; r: Entry; save: Save; busy: boolean; user:User; controls:Dashboard['controls'] }) {
  const items = useContext(Items);
  const [stage, setStage] = useState(r.stage);
  const [confirming, confirmDelete] = useState(false);
  const label = inOrders(r) ? 'order' : 'enquiry';
  const identity = { ref: r.ref, version: r.version };
  const index = stages.indexOf(r.stage),
    c = r.contact;
  const quotation = r.stage==='Enquiry' && !r.confirmed ? r.lead?.quote : undefined;
  const agreed = r.confirmed || stage === 'Confirmed';
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    void save('update', {
      ref: r.ref,
      version: r.version,
      stage,
      total: money(d.get('total')),
      paid: money(d.get('paid')),
      tracking: d.get('tracking'), courier:d.get('courier'), trackingUrl:d.get('trackingUrl'),
      notes: d.get('notes'),
    });
  }
  return (
    <>
      <div className={quotation?"ib-paper crm-quotation":"ib-paper"}>
        <div className="ib-row">
          {quotation?<strong>{r.ref}</strong>:<StageBadge r={r} />}
          <time>{quotation?"Enquiry received ":""}{when(r.created)}</time>
        </div>
        <h3>{c.name}</h3>
        <a href={'tel:' + c.phone}>{c.phone}</a>{' '}
        {c.email && (
          <span>
            {' '}
            · <a href={'mailto:' + c.email}>{c.email}</a>
          </span>
        )}
        {c.company && <p>{c.company}</p>}
        {deliveryAddress(c) && (
          <div className="ib-destination">
            <b>Delivery address</b>
            <address>{deliveryAddress(c)}</address>
          </div>
        )}
        {c.requiredDate && <p>Requested by {c.requiredDate}</p>}
        <p>
          {[
            c.interest,
            c.quantity && 'Quantity ' + c.quantity,
            c.message,
            c.notes,
            c.bulkPricing,
          ]
            .filter(Boolean)
            .join('\n')}
        </p>
        {quotation&&<div className="ib-destination">
          <b>Quotation · {quoteStatus(r,today)} · {rupees(quotation.amount)}</b>
          {quotation.validUntil&&<p>Valid through {quotation.validUntil}</p>}
          <small>Inkbyte · support@inkbyte.co</small>
        </div>}
        {!!r.estimate && !r.lead?.quote && (
          <p>
            Customer estimate incl. GST · {rupees(r.estimate)}
            <br />
            Check product prices, any unpriced items and extras before
            confirming.
          </p>
        )}
        <h3>Selection</h3>
        {r.items.map((item, i) => (
          <div className="ib-item ib-order-product" key={i}>
            <ProductThumb id={item.id} />
            <div>
              <b>
                {items.some((p) => p.id === item.id && !p.archived) ? (
                  <a
                    target="_blank"
                    rel="noopener"
                    href={productUrl(items.find((p) => p.id === item.id)!)}
                  >
                    {item.code} · {item.name}
                  </a>
                ) : (
                  item.code + ' · ' + item.name
                )}{' '}
                × {item.qty}
              </b>
              {item.units !== item.qty && <span> ({item.units} pieces)</span>}
              {item.details && <p>{item.details}</p>}
            </div>
          </div>
        ))}
        {!r.items.length && (
          <p>Custom request · see project description above.</p>
        )}
        {r.confirmed > 0 && (
          <>
            <h3>{orderId(r)}</h3>
            <p>
              Agreed total {rupees(r.total)} · Received {rupees(r.paid)}
              {active(r) && ' · Due ' + rupees(r.total - r.paid)}
            </p>
            <p>{r.tracking}</p>
            <small>Inkbyte · {r.ref} · Order summary only</small>
          </>
        )}
      </div>
      <div className="ib-actions">
        <a
          className="ib-btn"
          target="_blank"
          rel="noopener noreferrer"
          href={
            'https://wa.me/' +
            (c.phone.replace(/\D/g, '').length === 10 ? '91' : '') +
            c.phone.replace(/\D/g, '') +
            '?text=' +
            encodeURIComponent(
              'Hello ' + c.name + ', regarding your Inkbyte request ' + r.ref,
            )
          }
        >
          WhatsApp <ArrowUpRight />
        </a>
        <button className="ib-btn" onClick={() => window.print()}>
          <Printer /> {quotation?'Print quotation':'Print / PDF'}
        </button>
        {active(r)&&!r.deletedAt&&<button type="button" className="ib-btn" onClick={repeat}>New repeat enquiry</button>}
      </div>
      <LeadTools r={r} today={today} save={save} busy={busy}/>
      {controls&&<OrderTools r={r} user={user} controls={controls} busy={busy} save={save}/>}
      {!r.deletedAt && r.stage === 'Enquiry' && !r.confirmed && (
        <EditLines items={items} save={save} busy={busy} order={r} />
      )}
      {!r.deletedAt && (
        <form className="ib-form" onSubmit={submit}>
          <h3>Order updates</h3>
          <label>
            Order status
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as Entry['stage'])}
            >
              {stages
                .filter(
                  (s, i) =>
                    s === r.stage ||
                    (index < 5 && (i === index + 1 || s === 'Cancelled')),
                )
                .map((s) => (
                  <option key={s} value={s}>
                    {s === 'Enquiry' ? statusLabel(r) : s}
                  </option>
                ))}
            </select>
          </label>
          {stage === 'Confirmed' && !r.confirmed && (
            <p>
              Confirm only after the customer agrees. Include tax, delivery and
              extras. The final total locks on confirmation.
            </p>
          )}
          {stage === 'Cancelled' && (
            <p>
              Reconcile payments before cancelling. This closes the request
              permanently.
            </p>
          )}
          {!!agreed && (
            <div className="ib-pair">
              <label>
                Final total (₹)
                <input
                  name="total"
                  type="number"
                  min=".01"
                  max="10000000"
                  step=".01"
                  required
                  readOnly={!!r.confirmed}
                  defaultValue={r.total ? r.total / 100 : r.lead?.quote?.stage==='Accepted'?r.lead.quote.amount/100:''}
                />
              </label>
              <label>
                Received to date (₹)
                <input
                  name="paid"
                  type="number"
                  min="0"
                  step=".01"
                  required
                  defaultValue={r.paid / 100}
                />
              </label>
            </div>
          )}
          <label>
            Courier
            <input name="courier" maxLength={70} defaultValue={r.courier} placeholder="Courier name" />
          </label>
          <label>
            Tracking number / AWB
            <input name="tracking" maxLength={200} defaultValue={r.tracking} />
          </label>
          <label>
            Tracking link
            <input type="url" name="trackingUrl" placeholder="https://" maxLength={500} defaultValue={r.trackingUrl} />
          </label>
          <label>
            Private notes
            <textarea
              name="notes"
              rows={3}
              defaultValue={r.notes}
              maxLength={3000}
            />
          </label>
          <button className="ib-btn primary" disabled={busy}>
            {busy
              ? 'Saving…'
              : stage !== r.stage
                ? 'Save as ' + stage
                : 'Save changes'}
          </button>
        </form>
      )}
      <div className="ib-delete-tools">
        {r.deletedAt ? (
          <>
            <p>
              Deleted {when(r.deletedAt)} IST · Previous status {statusLabel(r)}
            </p>
            <button
              className="ib-btn"
              type="button"
              disabled={busy}
              onClick={() => void save('restore', identity)}
            >
              <RotateCcw />
              Restore {label}
            </button>
          </>
        ) : confirming ? (
          <div role="group" aria-label="Confirm deletion">
            <b>
              Delete this {label} for {r.contact.name}?
            </b>
            <p>
              {r.ref} will move to the Deleted filter. You can restore it there.
              This does not cancel an order, issue a refund or notify the
              customer.
            </p>
            {active(r) && (
              <p>
                Confirmed sales, payments and stock counts will stay on record.
              </p>
            )}
            <div className="ib-actions">
              <button
                type="button"
                className="ib-btn"
                disabled={busy}
                onClick={() => confirmDelete(false)}
              >
                Keep {label}
              </button>
              <button
                type="button"
                className="ib-btn ib-danger"
                disabled={busy}
                onClick={() => void save('delete', identity)}
              >
                Confirm deletion
              </button>
            </div>
          </div>
        ) : (
          <button
            className="ib-btn ib-danger"
            type="button"
            disabled={busy}
            onClick={() => confirmDelete(true)}
          >
            <Trash2 />
            Delete {label}
          </button>
        )}
      </div>
      <h3>Activity · IST</h3>
      {r.history
        .slice()
        .reverse()
        .map((h, i) => (
          <div className="ib-item" key={i}>
            {h.event}
            <small>{when(h.at)}</small>
          </div>
        ))}
    </>
  );
}
function Manual({ save, busy, previous }: { save: Save; busy: boolean; previous?:Entry }) {
  const available = useContext(Items).filter((x) => !x.archived);
  const copied=previous?.items.filter(line=>available.some(p=>p.id===line.id))||[];
  const [lines, setLines] = useState(()=>copied.length?copied.map((_,i)=>i):[0]);
  const [ref] = useState(
    () =>
      'IB-QUOTE-' +
      crypto.randomUUID().replaceAll('-', '').slice(0, 18).toUpperCase(),
  );
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const contact = Object.fromEntries(
      [
        'name',
        'phone',
        'email',
        'company',
        'message',
        'address',
        'locality',
        'landmark',
        'city',
        'state',
        'postcode',
      ].map((k) => [k, d.get(k)]),
    );
    const items = lines
      .map((i) => ({
        id: d.get('id' + i),
        qty: Number(d.get('qty' + i)),
        details: d.get('details' + i),
        batch: 1,
      }))
      .filter((x) => x.id);
    void save('manual', { ref, contact, items, followUp:d.get('followUp'), nextStep:d.get('nextStep') });
  }
  return (
    <form className="ib-form" onSubmit={submit}>
      <p>
        Record a phone, WhatsApp or walk-in enquiry. Confirm it after checking
        the final price.
      </p>
      {previous&&<p>Repeat of {orderId(previous)}. Check products and quantities before saving. {previous.items.length!==copied.length?'Unavailable products were skipped.':''}</p>}
      <label>
        Name
        <input name="name" maxLength={100} required defaultValue={previous?.contact.name}/>
      </label>
      <label>
        Phone
        <input name="phone" defaultValue={previous?.contact.phone} type="tel" required maxLength={20} />
      </label>
      <label>
        Email
        <input name="email" defaultValue={previous?.contact.email} type="email" maxLength={150} />
      </label>
      <label>
        Company
        <input name="company" maxLength={150} defaultValue={previous?.contact.company}/>
      </label>
      <label>First follow-up (IST)<input type="date" name="followUp"/></label>
      <label>Next step<input name="nextStep" maxLength={300} placeholder="Optional reminder note"/></label>
      <label>
        House number or building
        <input name="address" defaultValue={previous?.contact.address} maxLength={300} />
      </label>
      <label>
        Street or locality
        <input name="locality" defaultValue={previous?.contact.locality} maxLength={180} />
      </label>
      <label>
        Landmark
        <input name="landmark" defaultValue={previous?.contact.landmark} maxLength={180} />
      </label>
      <label>
        City or town
        <input name="city" defaultValue={previous?.contact.city} maxLength={100} />
      </label>
      <label>
        State or union territory
        <select name="state" defaultValue={previous?.contact.state}>
          <option value="">Select state or UT</option>
          {deliveryStates.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        PIN code
        <input
          name="postcode" defaultValue={previous?.contact.postcode}
          inputMode="numeric"
          pattern="[1-9][0-9]{5}"
          maxLength={6}
        />
      </label>
      {lines.map((i) => (
        <fieldset key={i}>
          <div className="ib-row">
            <b>Product</b>
            {lines.length > 1 && (
              <button
                type="button"
                aria-label="Remove item"
                onClick={() => setLines(lines.filter((x) => x !== i))}
              >
                <Minus />
              </button>
            )}
          </div>
          <select name={'id' + i} defaultValue={copied[i]?.id} aria-label="Product">
            <option value="">Custom request</option>
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.productNumber} · {p.name}
              </option>
            ))}
          </select>
          <label>
            Quantity (window envelopes and cards in pieces, other envelope packs as listed)
            <input
              type="number"
              name={'qty' + i}
              defaultValue={copied[i]?(available.find(p=>p.id===copied[i].id)?.cardType?copied[i].units:copied[i].qty):1}
              required
              min={1}
              max={100000}
            />
          </label>
          <label>
            Specifications
            <input name={'details' + i} defaultValue={copied[i]?.details} maxLength={4000} />
          </label>
        </fieldset>
      ))}
      <button
        type="button"
        className="ib-btn"
        onClick={() => setLines([...lines, lines[lines.length - 1] + 1])}
      >
        <Plus /> Add product
      </button>
      <label>
        Project description
        <textarea rows={3} name="message" maxLength={4000} defaultValue={previous?'Repeat request for '+orderId(previous):''} />
      </label>
      <button className="ib-btn primary" disabled={busy}>
        Save enquiry
      </button>
    </form>
  );
}
function StockAlerts({rows,open,updated}:{
  rows:{p:Listing;remaining:number|null;s?:{threshold:number}}[];
  open:()=>void;
  updated:number;
}){
  const [live,setLive]=useState<{updated:number;counts:Record<string,number>}>();
  useEffect(()=>{
    let active=true;
    async function refresh(){
      try{
        const reply=await fetch('/api/availability',{cache:'no-store'});
        if(!reply.ok)return;
        const {counts}=await reply.json();
        if(active&&counts)setLive({updated,counts});
      }catch{ /* Retain the last dashboard count on connection loss. */ }
    }
    const timer=window.setInterval(refresh,60000);
    return ()=>{active=false;clearInterval(timer)};
  },[updated]);
  const low=rows.flatMap(({p,s,remaining})=>{
    const n=live?.updated===updated?live.counts[p.id]??remaining:remaining;
    if(p.archived||!s||n===null||n>s.threshold)return [];
    return [{id:p.id,label:p.productNumber+' · '+p.name+' ('+Math.max(n,0)+' left)',out:n<=0}];
  });
  const signature=JSON.stringify(low);
  useEffect(()=>{
    try{
      const key='ib-stock-alerts';
      const previous:Record<string,string>=JSON.parse(localStorage.getItem(key)||'{}');
      const changed=low.filter(x=>!previous[x.id]||(x.out&&previous[x.id]!=='out'));
      if(!low.length){localStorage.removeItem(key);return}
      if(!('Notification' in window)||Notification.permission!=='granted'||localStorage.getItem('ib-alerts')!=='on')return;
      if(changed.length){
        const alert=new Notification('INKBYTE · Low stock',{tag:'inkbyte-stock',body:changed.slice(0,3).map(x=>x.label).join(', ')});
        alert.onclick=()=>window.focus();
      }
      localStorage.setItem(key,JSON.stringify(Object.fromEntries(low.map(x=>[x.id,x.out?'out':'low']))));
    }catch{ /* In-app notifications also work without desktop permission. */ }
  },[signature]);
  if(!low.length)return null;
  return <div role="status" className="ib-warning">
    <strong>Low stock · {low.length}</strong> {low.slice(0,2).map(x=>x.label).join(', ')}
    {low.length>2?' and '+(low.length-2)+' more ': ' '}
    <button type="button" className="ib-btn" onClick={open}>Review stock</button>
  </div>
}

export default function Office() {
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<Dashboard | null>(null);
  const [checking, setChecking] = useState(true);
  const [retryUser, setRetryUser] = useState<User | null>(null);
  const [section, setSection] = useState<(typeof sections)[number]>('Overview');
  const [menu, setMenu] = useState(false),
    [q, query] = useState(''),
    [filter, select] = useState('');
  const [busy, setBusy] = useState(false),
    [error, alert] = useState(''),
    [show, reveal] = useState(false);
  const [detail, view] = useState<Entry | null>(null),
    [person, inspect] = useState<Person | null>(null);
  const [product, stock] = useState(''),
    [manual, create] = useState(false);
  const [previous,copyOrder]=useState<Entry>();
  const [leadTab,showTab]=useState('Open');
  const [today,setToday]=useState(()=>istDay(Date.now()));
  useEffect(()=>{
    if(!user)return;
    const tick=()=>setToday(istDay(Date.now()));
    tick();
    const timer=setInterval(tick,60000);
    window.addEventListener('focus',tick);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',tick)};
  },[user]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [updated, refresh] = useState(0);
  const [incoming, notify] = useState(false);
  useEffect(() => {
    if (!user || !updated) return;
    let live = true,
      stop: (() => void) | undefined;
    import('@/lib/customer').then((api) => {
      if (live)
        stop = api.newRequests(
          updated,
          () => {
            if (!live) return;
            notify(true);
            try {
              if ('Notification' in window && Notification.permission==='granted' && localStorage.getItem('ib-alerts')==='on') {
                const alert = new Notification('INKBYTE',{body:'New order or enquiry received',tag:'inkbyte-inbox'});
                alert.onclick=()=>window.focus();
              }
            } catch { /* The in-app alert remains visible. */ }
          },
          () => {
            if (live) clear();
          },
        );
    });
    return () => {
      live = false;
      stop?.();
    };
  }, [user, updated]);
  const session = useRef(0);
  function close() {
    view(null);
    inspect(null);
    stock('');
    create(false);
    copyOrder(undefined);
    alert('');
  }
  function go(s: typeof section) {
    close();
    setSection(s);
    showTab('Open');
    setCategoryFilter('');
    setMenu(false);
    query('');
    select('');
  }
  function clear() {
    session.current++;
    setData(null);
    setUser(null);
    setChecking(false);
    setRetryUser(null);
    setBusy(false);
    go('Overview');
  }
  async function leave() {
    setBusy(true);
    try {
      await (await import('@/lib/customer')).logout();
      clear();
    } catch {
      setBusy(false);
      alert('Could not sign out. Try again.');
    }
  }
  async function load(u: User, action = 'dashboard', payload: unknown = {}) {
    const n = ++session.current;
    if (!data) setChecking(true);
    setBusy(true);
    alert('');
    try {
      const result = await office<Dashboard>(action, u, payload);
      if (n !== session.current) return;
      setRetryUser(null);
      setUser(u);
      setData(result);
      notify(false);
      refresh(Date.now());
      close();
      if (action === 'manual') {
        go('Leads');
        view(result.entries.find(x=>x.ref===(payload as {ref:string}).ref)||null);
      }
      if (
        action === 'listing' &&
        (payload as { mode: string }).mode !== 'archive'
      )
        go('Products');
      if(result.warning)alert(result.warning);
      if (['revise','payment','sync'].includes(action) ||
          (action==='lead' && ['quote','publishQuote','withdrawQuote'].includes((payload as {mode:string}).mode)))
        view(
          result.entries.find(
            (x) => x.ref === (payload as { ref: string }).ref,
          ) || null,
        );
    } catch (err) {
      if (n !== session.current) return;
      const message = err instanceof Error ? err.message : 'Please retry.';
      const status = (err as {status?:number})?.status;
      // Losing dashboard access must never sign out the storefront.
      if (status === 401 || status === 403) {
        clear();
      } else if (!data) {
        setRetryUser(u);
      }
      alert(message);
    } finally {
      if (n === session.current) {
        setBusy(false);
        setChecking(false);
      }
    }
  }
  useEffect(() => {
    let sub: (() => void) | undefined,
      live = true;
    (async () => {
      const { auth } = await import('@/lib/customer');
      if (!live) return;
      sub = auth.onAuthStateChanged((u) => {
        if (!live) return;
        clear();
        if (u?.emailVerified) void load(u);
      });
    })().catch(() => {
      if (!live) return;
      clear();
      alert('Could not load your account. Refresh to retry.');
    });
    const back = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener('pageshow', back);
    return () => {
      live = false;
      sub?.();
      session.current++;
      window.removeEventListener('pageshow', back);
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    // Mirror the database's eight-hour owner rule without ending the
    // shared Firebase login. A fresh sign-in unlocks only the dashboard.
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void user.getIdTokenResult().then(({authTime}) => {
      if (!live) return;
      const remaining = Date.parse(authTime) + 8 * 3600000 - Date.now();
      timer = setTimeout(() => {
        clear();
        alert('Verify owner access again to open the dashboard.');
      }, Math.max(0, remaining));
    }).catch(() => { /* The database checks each request independently. */ });
    return () => { live = false; clearTimeout(timer); };
  }, [user]);
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    alert('');
    try {
      const api = await import('@/lib/customer');
      const previous = api.auth.currentUser?.uid;
      const u = await api.authenticate(
        'signin',
        String(d.get('email')).trim(),
        String(d.get('password')),
      );
      if (!u) {
        setBusy(false);
        alert('Verify your store email first, then sign in.');
      } else if (previous === u.uid) {
        // Re-verification of the same UID does not trigger onAuthStateChanged.
        await load(u);
      }
    } catch {
      alert('Sign-in failed. Check your email and password.');
      setBusy(false);
    }
  }
  const warning = error && (
    <p role="alert" className="ib-warning">
      {error}
    </p>
  );
  if (!user || !data)
    return (
      <div className="ib-office ib-gate">
        <div className="ib-login">
          <a href="/">{logo}</a>
          {checking ? <p role="status">Checking owner access…</p> : retryUser ? (
            <div className="ib-form">
              {warning}
              <button className="ib-btn primary" onClick={() => load(retryUser)} disabled={busy}>Retry</button>
              <button className="ib-btn" onClick={leave} disabled={busy}>Sign out</button>
            </div>
          ) : <form className="ib-form" onSubmit={login} method="post">
            <div className="ib-caption">
              <LockKeyhole size={15} /> Owner access
            </div>
            <h1>Store dashboard</h1>
            <p>Sign in with your verified Inkbyte owner account.</p>
            <label>
              Email address
              <input
                type="email"
                autoComplete="username"
                name="email"
                placeholder="you@company.com"
                required
              />
            </label>
            <label>
              Password
              <span className="ib-secret">
                <input
                  autoComplete="current-password"
                  name="password"
                  placeholder="Enter your password"
                  type={show ? 'text' : 'password'}
                  required
                />
                <button
                  aria-label={show ? 'Hide password' : 'Show password'}
                  type="button"
                  onClick={() => reveal(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </label>
            {warning}
            <button className="ib-btn primary" disabled={busy}>
              {busy ? 'Checking access…' : 'Sign in'} <ArrowRight />
            </button>
            <a href="/?account=signin">Forgot your password?</a>
          </form>}
          <a href="/">← Back to Inkbyte</a>
        </div>
        <div className="ib-scene" aria-hidden="true" />
      </div>
    );
  const save: Save = (action, payload) => load(user, action, payload);
  // Deleting hides a record without reversing a real sale, payment or stock use.
  const allRows = [...data.entries].sort(recent);
  const rows = allRows.filter((r) => !r.deletedAt);
  const orders = allRows.filter(active);
  const incomingRows = rows.filter((x) => x.stage === 'Enquiry');
  const pending = incomingRows.filter((r) => !inOrders(r));
  const awaiting = incomingRows.filter(inOrders);
  const dueCount=rows.filter(r=>dueToday(r,today)).length;
  const people = [...data.people].sort((a, b) => b.logins[0] - a.logins[0]);
  const items = mergeProducts(data.listings, true);
  const productRows = items
    .map((p) => {
      const s = data.inventory.find((x) => x.id === p.id);
      const remaining = s ? s.count - units(orders, p.id, s.at) : null;
      return {
        p,
        s,
        remaining,
        sold: units(orders, p.id),
        low: s && remaining !== null && remaining <= s.threshold,
      };
    })
    .sort((a, b) => b.sold - a.sold);
  const selection = productRows.find((x) => x.p.id === product);
  const results = (
    filter === 'Deleted' ? allRows.filter((r) => r.deletedAt) : rows
  ).filter(
    (r) =>
      (section === 'Orders' ? inOrders(r) : !inOrders(r)) &&
      (!filter ||
        filter === 'Deleted' ||
        (filter === 'Balance due'
          ? active(r) && r.total > r.paid
          : statusLabel(r) === filter)) &&
      matches(
        q,
        r.ref,
        orderId(r),
        r.contact.name,
        r.contact.phone,
        r.contact.email,
        deliveryAddress(r.contact),
        r.tracking,
        ...r.items.map((i) => i.name + ' ' + i.code),
      ),
  );
  const directory=customerDirectory(allRows,people);
  const selectedCustomer=person?directory.find(x=>x.p.uid===person.uid):undefined;
  const customers=directory.filter(({p,history,bought})=>
    (matches(q,p.email)||history.some(r=>matches(q,r.contact.name,r.contact.company,r.contact.phone,r.contact.email,r.ref,orderId(r))))&&
    (!filter||(filter==='Signed in today'?!!p.logins[0]&&istDay(p.logins[0])===today:
       filter==='Repeat buyers'?bought.length>=2:filter==='Guests & manual'?!p.logins.length:bought.length>0)));
  const products = productRows.filter(
    (x) =>
      (!categoryFilter || x.p.category === categoryFilter) &&
      matches(q, x.p.name, x.p.productNumber, x.p.category) &&
      (filter === 'Removed'
        ? x.p.archived
        : !x.p.archived && (!filter || x.low)),
  );
  const stats = [
    ['New enquiries', pending.length, Inbox, 'Enquiries'],
    ['Confirmed orders', orders.length, ShoppingBag, 'Orders'],
    ['Payments received', rupees(sum(orders, 'paid')), IndianRupee, 'Orders'],
    ['Customers', directory.length, Users, 'Customers'],
  ] as const;
  function download() {
    if (section === 'Products')
      return exportRows(section, [
        ['Product code', 'Product', 'Units ordered', 'Remaining', 'Reorder at'],
        ...products.map((x) => [
          x.p.productNumber,
          x.p.name,
          x.sold,
          x.remaining ?? '',
          x.s?.threshold ?? '',
        ]),
      ]);
    if (section === 'Customers')
      return exportRows(section, [
        [
          'Account',
          'Name',
          'Phone',
          'Registered IST',
          'Last login IST',
          'Orders',
          'Paid INR',
        ],
        ...customers.map(({ p, buyer, bought }) => [
          p.email,
          buyer?.name || '',
          buyer?.phone || '',
          p.registered?when(p.registered):'',
          p.logins[0]?when(p.logins[0]):'',
          bought.length,
          sum(bought, 'paid') / 100,
        ]),
      ]);
    exportRows(section, [
      [
        'Reference',
        'Order',
        'Created IST',
        'Name',
        'Phone',
        'Account',
        'Delivery address',
        'Status',
        'Items',
        'Customer estimate INR',
        'Total INR',
        'Received INR',
        'Outstanding INR',
      ],
      ...results.map((r) => [
        r.ref,
        r.confirmed ? orderId(r) : '',
        when(r.created),
        r.contact.name,
        r.contact.phone,
        people.find((p) => p.uid === r.uid)?.email || '',
        deliveryAddress(r.contact).replaceAll('\n', ', '),
        r.deletedAt ? 'Deleted' : statusLabel(r),
        r.items.map((x) => x.code + ' ' + x.name + ' × ' + x.units).join(' | '),
        r.estimate ? r.estimate / 100 : '',
        r.total / 100,
        r.paid / 100,
        active(r) ? (r.total - r.paid) / 100 : 0,
      ]),
    ]);
  }
  const adding = product === 'new-listing';
  const drawer = detail || person || manual || selection || adding;
  return (
    <Items.Provider value={items}>
      <div className="ib-office ib-work">
        <aside className={menu ? 'open' : ''}>
          <div className="ib-row">
            {logo}
            <button
              className="ib-mobile-only"
              onClick={() => setMenu(false)}
              aria-label="Close menu"
            >
              <X />
            </button>
          </div>
          <div className="ib-caption">Store management</div>
          {sections.map((s, i) => {
            const Icon = icons[i];
            return (
              <button
                key={s}
                className={'ib-nav ' + (s === section ? 'chosen' : '')}
                onClick={() => go(s)}
              >
                <Icon />
                {s}
                {s==='Leads' && dueCount>0 && <b>{dueCount}</b>}
                {s === 'Orders' && awaiting.length > 0 && (
                  <b>{awaiting.length}</b>
                )}
                {s === 'Enquiries' && pending.length > 0 && (
                  <b>{pending.length}</b>
                )}
              </button>
            );
          })}
          <div className="ib-owner">
            <small>Signed in as owner</small>
            {user.email}
            <button className="ib-nav" onClick={leave}>
              <LogOut />
              Sign out
            </button>
          </div>
        </aside>
        <div className="ib-body">
          <div className="ib-row ib-topbar">
            <button
              className="ib-mobile-only"
              aria-label="Menu"
              onClick={() => setMenu(true)}
            >
              <Menu />
            </button>
            <h1>{section}</h1>
            <button
              className="ib-refresh"
              aria-label="Refresh dashboard"
              disabled={busy}
              onClick={() => load(user)}
            >
              <RefreshCw size={16} />
              <small>{busy ? 'Updating…' : when(updated) + ' IST'}</small>
            </button>
            <a className="ib-store" href="/" target="_blank" rel="noopener">
              View store <ArrowUpRight size={16} />
            </a>
            {section==='Settings'||section==='Sales'?null:section === 'Products' ? (
              <button
                className="ib-btn primary"
                onClick={() => stock('new-listing')}
              >
                <Plus />
                Add product
              </button>
            ) : (
              <button className="ib-btn primary" onClick={() => create(true)}>
                <Plus />
                New enquiry
              </button>
            )}
          </div>
          {!drawer && warning}
          <StockAlerts rows={productRows} updated={updated} open={()=>{
            go('Products');select('Low stock');void load(user);
          }}/>
          {incoming && (
            <button role="status" className="ib-btn" onClick={() => load(user)}>
              New request received · Refresh dashboard <RefreshCw />
            </button>
          )}
          <ReminderAlert rows={rows} today={today} show={section==='Leads'?undefined:()=>{go('Leads');showTab('Due now')}}/>
          {section==='Leads'?<Leads rows={rows} today={today} open={view} csv={exportRows} tab={leadTab} setTab={showTab}/>:
           section==='Sales'?<Sales rows={allRows} today={today} open={view} csv={exportRows}/>:
           section==='Settings'&&data.controls&&user?<Services user={user} controls={data.controls} save={save} busy={busy} items={items}/>:section === 'Overview' ? (
            <>
              <div className="ib-stats">
                {stats.map(([label, value, Icon, target]) => (
                  <button key={label} onClick={() => go(target)}>
                    <span>
                      <Icon />
                      {label}
                    </span>
                    <strong className="ib-value">{value}</strong>
                  </button>
                ))}
              </div>
              <div className="ib-grid">
                <Trend rows={orders} />
                <section className="ib-block">
                  <h2>At a glance</h2>
                  {(
                    [
                      [
                        'Outstanding balance',
                        rupees(sum(orders, 'total') - sum(orders, 'paid')),
                        'Orders',
                        'Balance due',
                      ],
                      [
                        'In production',
                        orders.filter((r) => r.stage === 'Printing').length,
                        'Orders',
                        'Printing',
                      ],
                      [
                        'Low stock',
                        productRows.filter((p) => p.low && !p.p.archived).length,
                        'Products',
                        'Low stock',
                      ],
                      [
                        'Signed in today',
                        people.filter((p) => istDay(p.logins[0]) === today)
                          .length,
                        'Customers',
                        'Signed in today',
                      ],
                    ] as const
                  ).map(([label, v, s, f]) => (
                    <button
                      key={label}
                      className="ib-jump"
                      onClick={() => {
                        go(s);
                        select(f);
                      }}
                    >
                      {label}
                      <b>{v}</b>
                      <ChevronRight />
                    </button>
                  ))}
                </section>
              </div>
              {awaiting.length > 0 && (
                <section className="ib-block">
                  <div className="ib-row">
                    <h2>Orders awaiting confirmation ({awaiting.length})</h2>
                    <button
                      onClick={() => {
                        go('Orders');
                        select('Pending');
                      }}
                    >
                      View pending →
                    </button>
                  </div>
                  <RecordList rows={awaiting.slice(0, 5)} open={view} />
                </section>
              )}
              <section className="ib-block">
                <div className="ib-row">
                  <h2>Latest enquiries</h2>
                  <button onClick={() => go('Enquiries')}>View all →</button>
                </div>
                <RecordList rows={pending.slice(0, 5)} open={view} />
              </section>
              <section className="ib-block">
                <div className="ib-row">
                  <h2>Top products by pieces ordered</h2>
                  <button onClick={() => go('Products')}>Products →</button>
                </div>
                {productRows
                  .filter((x) => x.sold)
                  .slice(0, 5)
                  .map((x) => (
                    <button
                      key={x.p.id}
                      className="ib-jump"
                      onClick={() => stock(x.p.id)}
                    >
                      {x.p.name}
                      <b>{x.sold}</b>
                      <ChevronRight />
                    </button>
                  ))}
                {!productRows[0]?.sold && (
                  <div className="ib-blank">
                    Confirmed orders will appear here.
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="ib-block">
              <div className="ib-actions ib-tools">
                <label>
                  <Search />
                  <input
                    type="search"
                    placeholder={'Search ' + section.toLowerCase()}
                    aria-label="Search"
                    value={q}
                    onChange={(e) => query(e.target.value)}
                  />
                </label>
                {section === 'Products' && (
                  <select
                    aria-label="Product category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="">All categories</option>
                    {catalogue.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
                {
                  <select
                    aria-label="Filter"
                    value={filter}
                    onChange={(e) => select(e.target.value)}
                  >
                    <option value="">All {section.toLowerCase()}</option>
                    {(section === 'Customers'
                      ? ['Signed in today','With purchases','Repeat buyers','Guests & manual']
                      : section === 'Products'
                        ? ['Low stock', 'Removed']
                        : section === 'Orders'
                          ? [
                              'Pending',
                              ...stages.slice(1),
                              'Balance due',
                              'Deleted',
                            ]
                          : ['Enquiry', 'Cancelled', 'Deleted']
                    ).map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                }
                <button className="ib-btn" onClick={download}>
                  <Download /> Export CSV
                </button>
              </div>
              {(section === 'Enquiries' || section === 'Orders') && (
                <RecordList rows={results} open={view} />
              )}
              {section === 'Customers' && (
                <>
                  <p>
                    Includes guest and manual requests grouped by phone number.
                  </p>
                  {!customers.length && (
                    <div className="ib-blank">No matching customers</div>
                  )}
                  {customers.map(({ p, buyer, bought }) => (
                    <button
                      className="ib-jump"
                      key={p.uid}
                      onClick={() => inspect(p)}
                    >
                      <span>
                        {buyer?.name || p.email || 'Customer'}
                        {buyer && <small>{buyer.company || p.email} {buyer.phone}</small>}
                        <small>{p.logins.length?'Last sign-in · '+when(p.logins[0]):'Guest or manual entry'}</small>
                      </span>
                      <b>
                        {bought.length} {bought.length===1?'order':'orders'}
                        <small>{rupees(sum(bought, 'paid'))} received</small>
                      </b>
                      <ChevronRight />
                    </button>
                  ))}
                </>
              )}
              {section === 'Products' && (
                <>
                  {!products.length && (
                    <div className="ib-blank">No matching products</div>
                  )}
                  {products.map(({ p, sold, remaining, low }) => (
                    <button
                      key={p.id}
                      className="ib-jump"
                      onClick={() => stock(p.id)}
                    >
                      <img
                        loading="lazy"
                        alt=""
                        src={'/' + p.photo.thumbnail}
                      />
                      <span>
                        {p.name}
                        <small>
                          {p.productNumber} ·{' '}
                          {p.initialPrice
                            ? rupees(Math.round(p.initialPrice * 100))
                            : 'Request price'}
                        </small>
                      </span>
                      <b>
                        {p.archived ? 'Removed' : sold + ' ordered'}
                        <small className={low ? 'low' : ''}>
                          {remaining === null
                            ? 'Stock unset'
                            : remaining + ' remaining'}
                        </small>
                      </b>
                      <ChevronRight />
                    </button>
                  ))}
                </>
              )}
            </section>
          )}
        </div>
        {drawer && (
          <Sheet
            title={
              manual
                ? 'New enquiry'
                : detail
                  ? inOrders(detail)
                    ? 'Order details'
                    : 'Enquiry details'
                  : person
                    ? 'Customer details'
                    : adding
                      ? 'Add product'
                      : 'Product details'
            }
            close={() => {
              if (!busy) close();
            }}
          >
            {warning}
            {adding && <ListingForm save={save} items={items} busy={busy} />}
            {manual && <Manual save={save} busy={busy} previous={previous} />}
            {detail && (
              <>
                <small>
                  {detail.ref} ·{' '}
                  {detail.uid
                    ? people.find((p) => p.uid === detail.uid)?.email ||
                      'Signed in'
                    : detail.source === 'Manual'
                      ? 'Manual entry'
                      : 'Guest'}
                </small>
                <Detail
                  key={detail.ref + detail.version}
                  user={user} controls={data.controls} r={detail} today={today}
                  repeat={()=>{close();copyOrder(detail);create(true)}}
                  save={save}
                  busy={busy}
                />
              </>
            )}
            {person && (
              <>
                <h3>{selectedCustomer?.buyer?.name||person.email}</h3>
                <p>{selectedCustomer?.buyer?.phone} {person.email}</p>
                {!!person.registered&&<p>Registered {when(person.registered)}</p>}
                <Purchases rows={selectedCustomer?.bought||[]} open={r=>{inspect(null);view(r)}}/>
                <h3>Other requests</h3>
                <RecordList
                  rows={selectedCustomer?.history.filter(r=>!r.deletedAt&&!active(r))||[]}
                  open={(r) => {
                    inspect(null);
                    view(r);
                  }}
                />
                {!!person.logins.length&&<h3>Recent sign-ins · IST</h3>}
                {person.logins.map((t) => (
                  <div key={t} className="ib-actions">
                    <Clock3 />
                    {when(t)}
                  </div>
                ))}
              </>
            )}
            {selection && (
              <>
                <ProductThumb id={selection.p.id} />
                <h3>
                  {selection.p.productNumber} · {selection.p.name}
                </h3>
                <p>
                  {selection.sold} ordered · {selection.remaining ?? '—'}{' '}
                  remaining
                </p>
                <ListingForm
                  key={selection.p.id+'-'+(selection.p.revision||0)}
                  product={selection.p}
                  save={save}
                  busy={busy}
                  items={items}
                />
                <Inventory
                  save={save}
                  busy={busy}
                  id={product}
                  record={selection.s}
                  remaining={selection.remaining}
                />
                <h3>Requests & orders</h3>
                <RecordList
                  rows={rows.filter((r) =>
                    r.items.some((x) => x.id === product),
                  )}
                  open={(r) => {
                    stock('');
                    view(r);
                  }}
                />
              </>
            )}
          </Sheet>
        )}
      </div>
    </Items.Provider>
  );
}
