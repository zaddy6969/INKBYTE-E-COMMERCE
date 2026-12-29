import { get, head, put, BlobPreconditionFailedError } from '@vercel/blob';
import { cache } from 'react';
import { unstable_cache, revalidateTag, revalidatePath } from 'next/cache';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { prices } from '@/generated/pricing';
import { catalogue } from './catalogue';
import flyerRates from './flyer-rates.json';
import { mergeProducts, nextCode, simpleRate, type Listing } from './listings';
import { check, Invalid, str, num, type Input } from './office/records';

const sandbox = process.env.INKBYTE_EMULATOR === '1' && !process.env.VERCEL;
const prefix = process.env.VERCEL_ENV === 'production' ? 'shop/' : 'test/';
const dir = tmpdir() + '/inkbyte-listings-' + process.pid + '/';
export async function read(key: string) {
  if (sandbox) {
    try {
      return { body: new Uint8Array(await readFile(dir + key)), etag: '' };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.VERCEL) return null;
  const found = await get(prefix + key, {
    access: 'private',
    useCache: false,
    ...(key === 'listings.json' ? { headers: { 'Accept-Encoding': 'identity' } } : {}),
  });
  if (!found || found.statusCode !== 200) return null;
  return {
    body: new Uint8Array(await new Response(found.stream).arrayBuffer()),
    etag: found.blob.etag,
  };
}
export async function write(key: string, body: Buffer, etag?: string) {
  if (sandbox) {
    await mkdir(dir, { recursive: true });
    await writeFile(dir + key, body);
    return;
  }
  try {
    await put(prefix + key, body, {
      access: 'private',
      addRandomSuffix: false,
      contentType: key.endsWith('webp') ? 'image/webp' : key.endsWith('.bin') ? 'application/octet-stream' : 'application/json',
      allowOverwrite: !!etag,
      ifMatch: etag || undefined,
    });
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError)
      throw new Invalid('Catalogue changed. Refresh before saving.', 409);
    throw e;
  }
}
function flyerMinimumPrice(ratePaise: number, minimum: number) {
  const tier = Math.min(flyerRates.length - 1, Math.floor(minimum / 100));
  return Math.round(ratePaise * flyerRates[tier] * minimum / 10000) / 100;
}
export async function snapshot() {
  const result = await read('listings.json');
  const entries: Listing[] = result
    ? JSON.parse(new TextDecoder().decode(result.body))
    : [];
  // Existing overrides may still hold the old minimum-quantity total.
  for (const item of entries) {
    if (item.category === 'flyers' && item.quantityOptions) {
      // Saved listings can still carry the previous small-run limits.
      if (item.quantityOptions.min < 100 && (item.id === 'p24' || item.id === 'p25'))
        item.quantityOptions = { min: 100, max: 1000, step: 100 };
      if (item.price && !item.volumeRates?.length)
        item.initialPrice = flyerMinimumPrice(Math.round(item.price * 100), item.quantityOptions.min);
    }
  }
  return { entries, etag: result?.etag };
}
const cached = unstable_cache(
  async () => (await snapshot()).entries,
  ['shop-listings-v1'],
  { tags: ['shop-listings'], revalidate: 300 },
);
async function unavailable(){
  const data=await read('availability.json');
  if(!data)return [] as string[];
  const counts=JSON.parse(new TextDecoder().decode(data.body)).counts as Record<string,number>;
  return Object.keys(counts).filter(id=>counts[id]===0);
}
const cachedUnavailable=unstable_cache(unavailable,['shop-unavailable-v1'],{tags:['shop-stock'],revalidate:60});
export const listings = cache(async function listings() {
  const [changes,out]=await Promise.all([sandbox?snapshot().then(x=>x.entries):cached(),sandbox?unavailable():cachedUnavailable()]);
  const entries=changes.slice();
  for(const id of out){
    const i=entries.findIndex(p=>p.id===id);
    const item=i>=0?entries[i]:catalogue.products.find(p=>p.id===id);
    if(!item||item.archived)continue;
    entries[i>=0?i:entries.length]={...item,availability:{status:'OutOfStock',label:'Out of stock'}};
  }
  // A removed listing only needs an ID to hide its bundled version.
  return entries.map((p) =>
    p.archived ? ({ id: p.id, archived: true } as Listing) : p,
  );
});
export async function photo(key: string) {
  if (!/^[a-f0-9]{32}(-small)?\.webp$/.test(key)) return null;
  return (await read(key))?.body;
}
async function upload(image: string) {
  check(
    /^data:image\/(?:webp|jpeg|png);base64,/.test(image),
    'Upload a JPG, PNG or WebP photo.',
  );
  const raw = Buffer.from(image.split(',')[1], 'base64');
  const sharp = (await import('sharp')).default;
  const source = sharp(raw, { limitInputPixels: 36000000 }).rotate();
  const meta = await source.metadata().catch(() => null);
  check(
    meta && ['jpeg', 'png', 'webp'].includes(meta.format),
    'Invalid product image.',
  );
  const id = crypto.randomUUID().replaceAll('-', '');
  for (const size of [1200, 360]) {
    const out = await source
      .clone()
      .resize(size, size, { fit: 'contain', background: '#f1e7da' })
      .webp({ quality: 88 })
      .toBuffer();
    await write(id + (size === 360 ? '-small' : '') + '.webp', out);
  }
  const url = 'api/photo/' + id;
  const photo = {
    sheet: id,
    index: 0,
    label: 'Overview',
    small: url + '-small.webp',
    thumbnail: url + '-small.webp',
    thumbnailWidth: 360,
    thumbnailHeight: 360,
  };
  return { photo, gallery: [photo], customImage: url + '.webp' };
}
async function prepareListing(
  d: Input,
  entries: Listing[],
  preparePhoto: typeof upload,
) {
  const all = mergeProducts(entries, true);
  const id = str(d.id);
  const existing = all.find((p) => p.id === id);
  check(!id || existing);
  if ((existing?.revision || 0) !== d.revision)
    throw new Invalid('This product changed. Copy your edits, refresh and review the latest details before saving.', 409);
  let item: Listing;
  if (d.mode === 'archive' || d.mode === 'restore') {
    check(existing);
    item = { ...existing, archived: d.mode === 'archive' };
  } else {
    check(d.mode === 'save');
    const name = str(d.name, 110),
      description = str(d.description, 900),
      category = existing?.category || str(d.category);
    const base = catalogue.products.find((p) => p.category === category);
    check(
      base && name && description && !/[<>]/.test(name + description),
      'Check the product name, category and description.',
    );
    const productNumber = existing?.productNumber || nextCode(category, all);
    const key = 'sku-' + productNumber.toLowerCase();
    check(
      existing ||
        !all.some(
          (p) =>
            p.id === key || p.slug === key || p.productNumber === productNumber,
        ),
      'Refresh and try again.',
    );
    item = existing
      ? { ...existing, name, description }
      : {
          id: key,
          slug: key,
          name,
          description,
          category,
          productNumber,
          unit: category === 'envelopes' ? 'pack of 100' : 'item',
          division: base.division,
          art: base.art,
          keywords: [],
          colour: '#255079',
          gstExtra: true,
          isNew: true,
          photo: base.photo,
          gallery: [],
          ...(category === 'flyers'
            ? { quantityOptions: { min: 100, max: 1000, step: 100 } }
            : {}),
          ...(category === 'envelopes' ? { packSize: 100 } : {}),
        };
    if (category === 'flyers' && d.min !== undefined) {
      const min = num(d.min, 10000),
        max = num(d.max, 10000),
        step = num(d.step, 10000);
      check(
        min >= 100 && max <= 1000 &&
          max >= min &&
          step > 0 &&
          (max - min) % step === 0 &&
          (max - min) / step < 200,
        'Choose a positive step that reaches the maximum in 200 options or fewer.',
      );
      item.quantityOptions = { min, max, step };
    }
    if (item.unitRatesPaise && item.quantityOptions) {
      const rates = d.unitRatesPaise;
      check(rates && typeof rates === 'object' && !Array.isArray(rates), 'Enter a price for each quantity.');
      const updated: Record<string, number> = {};
      for (const count of Object.keys(item.unitRatesPaise)) {
        const paise = num((rates as Input)[count], 100000000);
        check(paise > 0, 'Enter a positive price for each quantity.');
        updated[count] = paise;
      }
      const minimum = item.quantityOptions.min;
      item.unitRatesPaise = updated;
      item.price = updated[minimum] / 100;
      item.initialPrice = updated[minimum] * minimum / 100;
    } else if (simpleRate(item)) {
      const rate = d.price === null ? 0 : num(d.price, 100000000);
      if (rate && category === 'envelopes')
        check(
          rate > 40 * (item.packSize || 1),
          'Price must cover the volume discount.',
        );
      const price = rate / 100;
      const minimum = item.quantityOptions?.min || item.bulkMin || 1;
      const startingPrice = category === 'flyers'
        ? flyerMinimumPrice(rate, minimum)
        : price * minimum;
      Object.assign(item, {
        price: price || null,
        regularPrice: Math.round(rate * 1.2) / 100 || null,
        initialPrice: rate ? startingPrice : null,
        productBrand: rate ? 'Inkbyte' : undefined,
        availability: rate
          ? { status: 'InStock', label: 'Available to order' }
          : undefined,
      });
    }
    if(item.division==='printing' && !item.unitRatesPaise && d.volumeRates!==undefined){
      const engine=prices(catalogue,[item]);
      const options=item.cardType?engine.options(item):[];
      const seen=new Set<string>();
      const min=item.cardType?100:item.quantityOptions?.min||item.bulkMin||1;
      const max=item.cardType?100000:item.quantityOptions?.max||10000;
      check(Array.isArray(d.volumeRates)&&d.volumeRates.length<=200,'Use up to 200 price rows.');
      const rates=d.volumeRates.map(row=>{
        check(row && typeof row==='object');
        const from=num(row.from,max), paise=num(row.paise,100000000);
        const variant=item.cardType?str(row.variant):undefined;
        if(item.cardType)check(engine.cardQuantity(from)===from&&options.some(x=>x.value===variant),'Check the card quantity and finish.');
        check(from>=min&&paise>0,'Check the quantity and price.');
        const key=from+'-'+variant;
        check(!seen.has(key),'Each quantity and option needs a single price.');
        seen.add(key);
        return {from,paise,variant};
      }).sort((a,b)=>a.from-b.from);
      if(item.sheetPricing){
        check(rates[0]?.from===min,'Keep the starting price at '+min+' sheets.');
        item.sheetPricing={...item.sheetPricing,tiers:rates.map(r=>({fromQty:r.from,price:r.paise/100}))};
        item.price=rates[0].paise/100;
      }else{
        check(item.cardType||!rates.length||item.price,'Add a base price before setting quantity rates.');
        item.volumeRates=rates.length?rates:undefined;
      }
      item.initialPrice=engine.startingPrice(item);
      if(item.initialPrice) item.availability={status:'InStock',label:'Available to order'};
      else if(item.cardType)delete item.availability;
    }
    const image = str(d.image, 3000000);
    check(existing || image, 'Add a product photo.');
    if (image) {
      const uploaded = await preparePhoto(image);
      Object.assign(item, uploaded, {
        gallery: [uploaded.photo, ...item.gallery.slice(1)],
      });
    }
  }
  item.revision = (existing?.revision || 0) + 1;
  return [item, ...entries.filter((x) => x.id !== item.id)];
}

export async function saveListing(
  d: Input,
  state: Awaited<ReturnType<typeof snapshot>>,
) {
  let photo: ReturnType<typeof upload> | undefined;
  const preparePhoto = (image: string) => (photo ??= upload(image));
  for (let attempt = 0; ; attempt++) {
    // Recheck the submitted product revision and allocate new codes on every
    // attempt. Never replay a stale array or upload the same photo twice.
    const next = await prepareListing(d, state.entries, preparePhoto);
    const bytes = Buffer.from(JSON.stringify(next));
    check(
      bytes.length < 1800000,
      'Catalogue storage limit reached. Contact support.',
    );
    try {
      await write('listings.json', bytes, state.etag);
    } catch (error) {
      if (!(error instanceof Invalid) || error.status !== 409) throw error;
      if (attempt >= 2)
        throw new Invalid('Product not saved. The catalogue is busy. Please try Save again.', 409);
      // Get the storage API's write validator BEFORE reading the uncached
      // body. A concurrent write after head() will fail the next ifMatch.
      const meta = await head(prefix + 'listings.json');
      const fresh = await snapshot();
      if (!meta.etag || fresh.etag === undefined) throw error;
      state = { entries: fresh.entries, etag: meta.etag };
      continue;
    }
    revalidateTag('shop-listings', { expire: 0 });
    revalidatePath('/', 'layout');
    revalidatePath('/sitemap.xml');
    return next;
  }
}
