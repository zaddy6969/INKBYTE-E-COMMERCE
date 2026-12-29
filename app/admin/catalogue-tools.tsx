'use client';
import { useState, type FormEvent } from 'react';
import { ArrowUpRight, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { prices } from '@/generated/pricing';
import { catalogue, productUrl } from '@/lib/catalogue';
import { nextCode, simpleRate, type Listing } from '@/lib/listings';
import type { Entry, Stock } from '@/lib/office/model';
type Common = {
  busy: boolean;
  save: (action: string, payload: unknown) => Promise<void>;
  items: Listing[];
};

async function prepare(file: File) {
  if (!file.size) return '';
  if (file.size > 15 * 1024 * 1024) throw Error('Choose an image under 15 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f1e7da';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.9);
  } finally {
    bitmap.close();
  }
}
export function ListingForm({
  product: p,
  items,
  save,
  busy,
}: Common & { product?: Listing }) {
  const [category, choose] = useState(p?.category || 'pens');
  const [image, setImage] = useState('');
  const [error, show] = useState('');
  const [reading, read] = useState(false);
  const [confirm, ask] = useState(false);
  const table=!p?.unitRatesPaise && (p||items.find(x=>x.category===category)||catalogue.products.find(x=>x.category===category))?.division==='printing';
  const calculator=prices(catalogue,p?[p]:[]);
  const variants=p?.cardType?calculator.options(p):[];
  const [preview,chooseVariant]=useState('');
  const variant=preview||variants[0]?.value||'';
  const [rows,setRows]=useState(()=>p?.sheetPricing
    ? p.sheetPricing.tiers.map((t,key)=>({key,from:t.fromQty,paise:Math.round(t.price*100),variant:''}))
    : (p?.volumeRates||[]).map((t,key)=>({...t,key,variant:t.variant||''})));
  const identity = { id: p?.id || '', revision: p?.revision || 0 };
  const unit = p?.packSize
    ? 'pack of ' + p.packSize
    : category === 'envelopes'
      ? 'pack of 100'
      : p?.unit || 'item';
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const price = form.get('price');
    void save('listing', {
      ...identity,
      mode: 'save',
      name: form.get('name'),
      description: form.get('description'),
      category,
      ...(category === 'flyers'
        ? {
            min: Number(form.get('min')),
            max: Number(form.get('max')),
            step: Number(form.get('step')),
          }
        : {}),
      ...(table?{volumeRates:form.getAll('tierFrom').map((from,i)=>({
        from:Number(from),paise:Math.round(Number(form.getAll('tierPrice')[i])*100),
        variant:form.getAll('variant')[i]||undefined
      }))}:{}),
      ...(p?.unitRatesPaise ? {
        unitRatesPaise: Object.fromEntries(Object.keys(p.unitRatesPaise).map(count =>
          [count, Math.round(Number(form.get('rate-' + count)) * 100)]
        )),
      } : {}),
      price: price ? Math.round(Number(price) * 100) : null,
      image,
    });
  }
  return (
    <section className="ib-editor">
      {p && (
        <div className="ib-actions">
          {p.archived ? (
            <button
              className="ib-btn primary"
              disabled={busy}
              onClick={() =>
                void save('listing', { ...identity, mode: 'restore' })
              }
            >
              <RotateCcw />
              Restore to store
            </button>
          ) : (
            <>
              <a
                href={productUrl(p)}
                className="ib-btn"
                target="_blank"
                rel="noopener"
              >
                View product <ArrowUpRight />
              </a>
              {!confirm && (
                <button
                  className="ib-btn ib-danger"
                  disabled={busy}
                  onClick={() => ask(true)}
                >
                  Remove from store
                </button>
              )}
              {confirm && (
                <div className="ib-paper">
                  <p>
                    Hide {p.name} from shoppers? Existing orders will stay on
                    file.
                  </p>
                  <div className="ib-actions">
                    <button className="ib-btn" onClick={() => ask(false)}>
                      Keep product
                    </button>
                    <button
                      className="ib-btn ib-danger"
                      disabled={busy}
                      onClick={() =>
                        void save('listing', { ...identity, mode: 'archive' })
                      }
                    >
                      Confirm removal
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
      <form className="ib-form" onSubmit={submit}>
        {!p && (
          <label>
            Category
            <select
              name="category"
              value={category}
              onChange={(e) => {choose(e.target.value);setRows([])}}
            >
              {catalogue.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <small>Next code · {nextCode(category, items)}</small>
          </label>
        )}
        <label>
          Product name
          <input name="name" required maxLength={110} defaultValue={p?.name} />
        </label>
        <label>
          Description
          <textarea
            required
            rows={3}
            maxLength={900}
            name="description"
            defaultValue={p?.description}
          />
        </label>
        {category === 'flyers' && (
          <fieldset className="ib-range">
            <legend>Flyer quantities</legend>
            <label>
              Minimum
              <input
                required
                type="number"
                min="100"
                max="1000"
                name="min"
                defaultValue={p?.quantityOptions?.min ?? 100}
              />
            </label>
            <label>
              Maximum
              <input
                required
                type="number"
                min="100"
                max="1000"
                name="max"
                defaultValue={p?.quantityOptions?.max ?? 1000}
              />
            </label>
            <label>
              Preset step
              <input
                required
                type="number"
                min="1"
                max="10000"
                name="step"
                defaultValue={p?.quantityOptions?.step ?? 100}
              />
            </label>
          </fieldset>
        )}
        {p?.bulkMin && p.bulkMin>1 ? <small>Minimum order · {p.bulkMin} pieces</small> : null}
        {!p || simpleRate(p) ? (
          <label>
            Price per {unit} (₹){category === 'flyers' ? ' · 120 GSM' : ''}
            <input
              type="number"
              step="0.01"
              min="0.01"
              max="1000000"
              name="price"
              placeholder="Leave blank for a quote"
              defaultValue={p?.price ?? ''}
            />
          </label>
        ) : p.unitRatesPaise ? (
          <fieldset className="ib-range">
            <legend>Price per envelope (₹) by quantity</legend>
            {Object.entries(p.unitRatesPaise).map(([count, paise]) => (
              <label key={count}>
                {count} pieces
                <input type="number" step="0.01" min="0.01" max="1000000" required
                  name={'rate-' + count} defaultValue={paise / 100} />
              </label>
            ))}
          </fieldset>
        ) : p.sheetPricing || p.cardType ? null : (
          <small>Prices follow the existing size or print options.</small>
        )}
        {table && <fieldset style={{border:'1px solid #d5dfe7',borderRadius:12,padding:12,minWidth:0}}>
          <legend>Quantity pricing</legend>
          <small>{p?.cardType?'Enter an exact batch total including GST for the selected finish and side. Other quantities keep their usual prices.':
            p?.sheetPricing?'Each rate applies until the next quantity. Keep a row for 100 sheets.':
            'Each rate replaces automatic pricing from that quantity onwards. Earlier quantities keep their usual prices.'}
            {category==='flyers'?' Enter 120 GSM prices. The 200 and 300 GSM multipliers still apply.':''}
          </small>
          {p&&!p.sheetPricing&&<details style={{marginTop:10}}>
            <summary style={{cursor:'pointer'}}>Current prices</summary>
            {!!p.cardType&&<select aria-label="View card prices" value={variant} onChange={e=>chooseVariant(e.target.value)}>
              {variants.map(v=><option key={v.value} value={v.value}>{v.label}</option>)}
            </select>}
            <table style={{width:'100%',textAlign:'left',marginTop:8}}>
              <thead><tr><th>{p.packSize?'Packs':'Qty'}</th><th>{p.cardType?'Total incl. GST':p.packSize?'Per pack':'Per piece'}</th><th/></tr></thead>
              <tbody>{calculator.sample(p,variant).map(({n,rate})=><tr key={n}>
                <td>{n}</td><td>{rate?'₹'+rate.toLocaleString('en-IN',{maximumFractionDigits:6}):'Quote'}</td>
                <td><button type="button" className="ib-btn" disabled={rows.length>=200||rows.some(r=>r.from===n&&r.variant===variant)}
                  onClick={()=>setRows([...rows,{key:(rows.at(-1)?.key??-1)+1,from:n,paise:Math.round(rate*100),variant}])}>Set rate</button></td>
              </tr>)}</tbody>
            </table>
          </details>}
          {rows.map(row=><div key={row.key} style={{marginTop:14,display:'grid',gap:8,gridTemplateColumns:'1fr 1fr auto',alignItems:'end'}}>
            {!!p?.cardType&&<label style={{gridColumn:'1/-1'}}>Card options
              <select name="variant" required defaultValue={row.variant||''}>
                <option disabled value="">Select finish and sides</option>
                {variants.map(v=><option value={v.value} key={v.value}>{v.label}</option>)}
              </select>
            </label>}
            <label>{p?.cardType?'Exact cards':p?.packSize||category==='envelopes'?'From packs':'From qty'}
              <input type="number" name="tierFrom" required min={p?.cardType?100:p?.quantityOptions?.min||p?.bulkMin||1} step="1"
                max={p?.cardType?100000:p?.quantityOptions?.max||10000} defaultValue={row.from||''}/>
            </label>
            <label>{p?.cardType||p?.sheetPricing?.mode==='total'?'Total':p?.packSize||category==='envelopes'?'Per pack':'Per piece'} (₹)
              <input type="number" name="tierPrice" required step="0.01" min="0.01" max="1000000" defaultValue={row.paise?row.paise/100:''}/>
            </label>
            <button type="button" aria-label="Remove rate" className="ib-btn" onClick={()=>setRows(rows.filter(r=>r!==row))}><Trash2 size={16}/></button>
          </div>)}
          <button type="button" className="ib-btn" style={{marginTop:12}} disabled={rows.length>=200}
            onClick={()=>setRows([...rows,{key:(rows.at(-1)?.key??-1)+1,from:0,paise:0,variant}])}>+ Add rate</button>
        </fieldset>}
        <label>
          {p ? 'Replace cover photo' : 'Product photo'}
          {image && (
            <img
              className="ib-photo-preview"
              src={image}
              alt="New product photo"
            />
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required={!p}
            disabled={reading}
            onChange={async (e) => {
              const input = e.currentTarget,
                file = input.files?.[0];
              setImage('');
              show('');
              if (!file) return;
              read(true);
              try {
                setImage(await prepare(file));
              } catch {
                input.value = '';
                show('Choose a JPG, PNG or WebP photo under 15 MB.');
              } finally {
                read(false);
              }
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button
          className="ib-btn primary"
          disabled={busy || reading || !!error || (!p && !image)}
        >
          {reading
            ? 'Preparing photo…'
            : p
              ? 'Save product'
              : 'Publish product'}
        </button>
      </form>
    </section>
  );
}
export function Inventory({
  id,
  record,
  remaining,
  save,
  busy,
}: Omit<Common, 'items'> & {
  id: string;
  record?: Stock;
  remaining: number | null;
}) {
  const [mode, setMode] = useState('set');
  const [amount, setAmount] = useState(String(Math.max(0, remaining ?? 0)));
  const value =
    mode === 'set'
      ? Number(amount)
      : (remaining ?? 0) + (mode === 'add' ? 1 : -1) * Number(amount);
  return (
    <form
      className="ib-form ib-stock-edit"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        void save('stock', {
          id,
          version: record?.version || 0,
          count: value,
          threshold: Number(d.get('threshold')),
        });
      }}
    >
      <h3>Inventory</h3>
      <div className="ib-stock-pair">
        <label>
          Adjustment
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setAmount('');
            }}
          >
            <option value="set">Set count</option>
            <option value="add">Add stock</option>
            <option disabled={remaining === null} value="remove">
              Remove stock
            </option>
          </select>
        </label>
        <label>
          Pieces
          <input
            name="count"
            type="number"
            value={amount}
            required
            min={mode === 'set' ? 0 : 1}
            max={mode === 'remove' ? (remaining ?? 0) : 1000000000}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
      </div>
      <label>
        Low stock alert at
        <input
          type="number"
          required
          name="threshold"
          min={0}
          defaultValue={record?.threshold ?? 5}
        />
      </label>
      <button disabled={busy || value < 0} className="ib-btn primary">
        Update stock{amount !== '' ? ' · ' + value + ' pieces' : ''}
      </button>
    </form>
  );
}
export function EditLines({
  order,
  items,
  busy,
  save,
}: Common & { order: Entry }) {
  const initialLines = () =>
    order.items.map((x, k) => ({
      key: String(k),
      id: x.id,
      qty: x.qty,
      batch: x.units / x.qty,
      details: x.details,
    }));
  const [lines, set] = useState(initialLines);
  const [active, open] = useState(false);
  if (!active)
    return (
      <button type="button" className="ib-btn" onClick={() => open(true)}>
        Edit items
      </button>
    );
  return (
    <form
      className="ib-form ib-adjust"
      onSubmit={(e) => {
        e.preventDefault();
        void save('revise', {
          ref: order.ref,
          version: order.version,
          items: lines,
        });
      }}
    >
      <h3>Edit order items</h3>
      {lines.map((x, i) => {
        const p = items.find((p) => p.id === x.id);
        const change = (values: Partial<typeof x>) =>
          set(lines.map((y) => (y === x ? { ...x, ...values } : y)));
        return (
          <fieldset key={x.key}>
            <div className="ib-row">
              <b>Item {i + 1}</b>
              <button
                type="button"
                aria-label={'Remove item ' + (i + 1)}
                onClick={() => set(lines.filter((y) => y !== x))}
              >
                <Trash2 size={17} />
              </button>
            </div>
            <label>
              Product
              <select
                required
                value={x.id}
                onChange={(e) =>
                  change({ id: e.target.value, batch: 1, details: '', qty: 1 })
                }
              >
                <option value="">Select product</option>
                {items
                  .filter((y) => !y.archived || y.id === x.id)
                  .map((y) => (
                    <option value={y.id} key={y.id}>
                      {y.productNumber} · {y.name}
                      {y.archived ? ' (removed)' : ''}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Quantity{' '}
              {p?.packSize
                ? ' · packs of ' + p.packSize
                : p?.unitRatesPaise ? ' · pieces' : x.batch > 1
                  ? ' · batches of ' + x.batch
                  : ''}
              <input
                name="quantity"
                type="number"
                required
                min={1}
                max={100000}
                value={x.qty || ''}
                onChange={(e) => change({ qty: Number(e.target.value) })}
              />
            </label>
            <label>
              Specifications
              <textarea
                rows={2}
                maxLength={4000}
                value={x.details}
                onChange={(e) => change({ details: e.target.value })}
              />
            </label>
          </fieldset>
        );
      })}
      <button
        type="button"
        className="ib-btn"
        disabled={lines.length >= 100}
        onClick={() =>
          set([
            ...lines,
            { key: crypto.randomUUID(), id: '', qty: 1, batch: 1, details: '' },
          ])
        }
      >
        <Plus />
        Add item
      </button>
      <small>
        Saving replaces the original estimate. Confirm a new total with the
        customer.
      </small>
      <div className="ib-actions">
        <button
          className="ib-btn"
          type="button"
          onClick={() => {
            set(initialLines());
            open(false);
          }}
        >
          Cancel
        </button>
        <button className="ib-btn primary" disabled={busy || !lines.length}>
          Save items
        </button>
      </div>
    </form>
  );
}
