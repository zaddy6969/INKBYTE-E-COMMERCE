import { descriptions } from "./product-copy.mjs";
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import { transform } from 'esbuild';
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';

const html = await readFile('dist/index.html', 'utf8');
const match = html.match(/window.INKBYTE=(.*);<\/script>/);
if (!match) throw new Error('Build the catalogue with python build.py before preparing the storefront.');
const data = JSON.parse(match[1]);
for (const p of data.products) {
  p.description ||= descriptions[p.productNumber];
  if (!p.description) throw Error("Missing copy for " + p.productNumber);
  p.slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
const slugs = new Set();
for(const p of data.products){
  if(slugs.has(p.slug)) p.slug += "-" + p.productNumber.toLowerCase();
  slugs.add(p.slug);
}
if (data.products.length !== 232) throw new Error('Unexpected catalogue count; review the data before publishing.');
await mkdir('generated', { recursive: true });
// These two output directories are generated exclusively by this script.
for (const dir of ['public/assets', 'public/runtime']) await rm(dir, { recursive: true, force: true });
await mkdir('public/runtime', { recursive: true });
data.categories = data.categories.filter(c => data.products.some(p => p.category === c.id));
// Ship only live gallery sheets, thumbnails, brand and checkout assets.
const assets = new Set([
  ...Object.values(data.photoSheets).map(sheet => sheet.src),
  ...data.products.map(p => p.photo.thumbnail),
  'assets/campaigns', 'assets/inkbyte-logo.png', 'assets/vendor'
]);
for (const file of assets) {
  if (!file?.startsWith('assets/') || file.includes('..')) throw Error('Invalid catalogue path');
  await cp('dist/'+file, 'public/'+file, { recursive: true });
}
for (const name of ['favicon.svg', 'favicon.png', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'robots.txt', 'site.webmanifest']) {
  await cp(`dist/${name}`, `public/${name}`).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
// Use the same pricing, sorting and product-card renderer for the first response
// and subsequent filtering. Only local build inputs are evaluated here.
const source = (await Promise.all(['artwork.js', 'cards.js', 'app.js']
  .map(name => readFile('dist/' + name, 'utf8')))).join('\n;\n');
const preview = runInNewContext(source + `
  for(const p of PRODUCTS) p.initialPrice = startingPrice(p);
  (route) => {
    const params = new URLSearchParams(route.split('?')[1]);
    const view = shopView(params);
    if (!view.items.length) throw Error('Empty collection ' + route);
    return shopPage(params, view);
  }`, {
    window: { INKBYTE: data, INKBYTE_NEXT: true, INKBYTE_BUILD: true, addEventListener() {} },
    document: { addEventListener() {} }, URLSearchParams
  });
await writeFile('generated/catalogue.json', JSON.stringify(data));
const routes = [
  ...data.categories.map(c => 'all&category=' + c.id),
  'all', 'corporate', 'printing', 'drinkware', 'writing', 'accessories', 'apparel', 'wedding', 'hampers'
].map(query => '/shop?collection=' + query);
const previews = Object.fromEntries(routes.map(route => [route, preview(route)]));
await writeFile('generated/collections.json', JSON.stringify(previews));

// One cacheable script avoids three dependent requests after hydration.
const { code } = await transform(source, { format: 'iife', minify: true, target: 'es2020' });
const version = createHash('sha256').update(code).digest('hex').slice(0, 12);
const runtime = '/runtime/shop-' + version + '.js';
await writeFile('public' + runtime, code);
await writeFile('generated/runtime.json', JSON.stringify({ runtime }));
console.log(`Prepared ${data.products.length} products and ${routes.length} collection grids.`);
