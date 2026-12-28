// Run with node tests/listing-conflicts.cjs. All storage and cache calls are local.
const assert = require('node:assert/strict');
const esbuild = require('esbuild');
const { BlobPreconditionFailedError } = require('@vercel/blob');
const stamp = {
  id: 'test-stamp', productNumber: 'RS-12', category: 'stamps',
  name: 'Name stamp', description: 'Personalised stamp', gallery: [],
};
const edit = { ...stamp, mode: 'save', revision: 0, price: 44900 };
const other = { ...stamp, id: 'other', productNumber: 'RS-13', revision: 3 };
let rows, version, attempts, invalidate, beforePut, quoted;
function reset() {
  rows = [other];
  version = 1;
  attempts = invalidate = 0;
  quoted = false;
  beforePut = () => {};
}
const tag = () => 'v' + version;
const blob = {
  BlobPreconditionFailedError,
  async get(key, options) {
    if (key === 'test/availability.json') return null;
    assert.equal(key, 'test/listings.json');
    assert.equal(options.useCache, false);
    return {
      statusCode: 200,
      stream: new Response(JSON.stringify(rows)).body,
      blob: { etag: quoted ? '"' + tag() + '"' : tag() },
    };
  },
  async head(key) {
    assert.equal(key, 'test/listings.json');
    return { etag: tag() };
  },
  async put(key, body, options) {
    assert.equal(key, 'test/listings.json');
    attempts++;
    beforePut();
    assert.ok(options.allowOverwrite && options.ifMatch);
    if (options.ifMatch !== tag()) throw new BlobPreconditionFailedError();
    rows = JSON.parse(body);
    version++;
  },
};
const cache = {
  unstable_cache: fn => fn,
  revalidateTag: () => invalidate++,
  revalidatePath: () => {},
};
async function run(){
await (await import('../scripts/pricing.mjs')).buildPricing();
const compiled = esbuild.buildSync({
  entryPoints: ['lib/listing-store.ts'],
  platform: 'node', format: 'cjs', bundle: true, write: false,
  external: ['@vercel/blob', 'next/cache', 'react', 'sharp', '@/generated/catalogue.json'],
  define: {
    'process.env.VERCEL_ENV': '"test"',
    'process.env.INKBYTE_EMULATOR': '"0"',
    'process.env.VERCEL': '"1"',
  },
}).outputFiles[0].text;
const mocks = {
  '@vercel/blob': blob, 'next/cache': cache, react: { cache: fn => fn },
  '@/generated/catalogue.json': { products: [stamp, {...require('../catalogue-additions.json').find(p=>p.id==='window-business-envelopes'),productNumber:'E-02'}, { ...stamp, id: 'flyer', category: 'flyers' }], categories: [], photoSheets: {} },
};
const store = {};
new Function('module', 'require', compiled)(store, name => mocks[name] || require(name));
const { snapshot, saveListing, listings } = store.exports;
const save = async (input = edit) => saveListing(input, await snapshot());

(async () => {
  reset();
  beforePut = () => {
    if (attempts === 1) {
      rows = [{ ...other, revision: 4, name: 'Other updated' }];
      version++;
    }
  };
  await save();
  assert.equal(attempts, 2);
  assert.equal(invalidate, 1);
  assert.equal(rows[1].name, 'Other updated');
  assert.equal(rows[0].revision, 1);
  assert.equal(rows[0].price, 449);
  assert.equal((await listings())[0].initialPrice, 449);
  await assert.rejects(save(), {status: 409});
  assert.equal(attempts, 2);
  await save({ ...edit, revision: 1, price: null });
  assert.equal(rows[0].initialPrice, null);

  reset();
  quoted = true;
  await save();
  assert.equal(attempts, 2);
  assert.equal(rows[0].price, 449);

  reset();
  beforePut = () => {
    rows.push({ ...stamp, revision: 1, price: 500 });
    version++;
  };
  await assert.rejects(save(), {status: 409, message: /This product changed/});
  assert.equal(attempts, 1);
  assert.equal(invalidate, 0);
  assert.equal(rows[1].price, 500);

  reset();
  beforePut = () => { version++; };
  await assert.rejects(save(), {status: 409});
  assert.equal(attempts, 3);
  assert.equal(invalidate, 0);

  reset();
  beforePut = () => { throw Error('offline'); };
  await assert.rejects(save(), /offline/);
  assert.equal(attempts, 1);
  assert.equal(invalidate, 0);
  reset();
  rows = [{ ...stamp, id: 'flyer', category: 'flyers', price: 8.5, initialPrice: 4050,
    quantityOptions: { min: 500, max: 1000, step: 100 } }];
  assert.equal((await snapshot()).entries[0].initialPrice, 3633.75);
  await save({ ...edit, id: 'flyer', price: 850, min: 600, max: 1000, step: 100 });
  assert.equal(rows[0].price, 8.5);
  assert.equal(rows[0].initialPrice, 4186.08);
  reset();
  const windowProduct = mocks['@/generated/catalogue.json'].products.find(p=>p.id==='window-business-envelopes');
  const unitRatesPaise = { ...windowProduct.unitRatesPaise, 100: 1250, 600: 605 };
  const change = { ...edit, id: windowProduct.id, price: null, unitRatesPaise };
  await assert.rejects(save({ ...change, unitRatesPaise: {100: 1200} }), {status: 400});
  await save(change);
  assert.equal(rows[0].initialPrice,1250);
  assert.equal(rows[0].price,12.50);
  assert.deepEqual(rows[0].unitRatesPaise,unitRatesPaise);
  console.log('Listing conflict, pricing and retry checks passed.');
})().catch(e => { console.error(e); process.exitCode = 1; });

}
run().catch(e=>{console.error(e);process.exitCode=1});
