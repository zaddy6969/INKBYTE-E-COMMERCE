import sharp from 'sharp';
import {extendCatalogue} from './launch.mjs';
import {buildPricing} from './pricing.mjs';
import { prepareImages } from './product-images.mjs';
import { descriptions } from "./product-copy.mjs";
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import { transform } from 'esbuild';
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';

const html = await readFile('dist/index.html', 'utf8');
const match = html.match(/window.INKBYTE=(.*);<\/script>/);
if (!match) throw new Error('Build the catalogue with python build.py before preparing the storefront.');
const data = JSON.parse(match[1]);
if(data.products.length!==231)throw Error('Check the base catalogue count.');
extendCatalogue(data);
data.business = JSON.parse(await readFile('lib/business.json', 'utf8'));
data.deliveryStates = JSON.parse(await readFile('lib/india-states.json', 'utf8'));
const pages = JSON.parse(await readFile('lib/pages.json', 'utf8'));
const guides = JSON.parse(await readFile('lib/collection-guides.json', 'utf8'));
data.collectionIntros = Object.fromEntries(Object.entries(guides).map(([slug, [, intro]]) => [slug, intro]));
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
if (data.products.length !== 367) throw new Error('Unexpected catalogue count; review the data before publishing.');
await mkdir('generated', { recursive: true });
await buildPricing();
// These two output directories are generated exclusively by this script.
for (const dir of ['public/assets', 'public/runtime']) await rm(dir, { recursive: true, force: true });
await mkdir('public/runtime', { recursive: true });
data.categories = data.categories.filter(c => data.products.some(p => p.category === c.id));
await prepareImages(data);
// Preserve the originals and their zoom keys. Tag generated studio examples
// in the Shopping export so the product photo's provenance travels with it.
const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta>';
const merchantImages = {};
for (const p of data.products.filter(item => item.studioSample)) {
  for (const view of p.gallery) {
    const file = data.photoSheets[view.sheet].src;
    const target = file.replace(/\.webp$/, '-shopping.webp');
    await sharp('public/'+file).withXmp(xmp).webp({quality:95,effort:1}).toFile('public/'+target);
    merchantImages[view.sheet] = '/'+target;
  }
}
await writeFile('generated/merchant-images.json', JSON.stringify(merchantImages));
// Ship only live gallery sheets, thumbnails, brand and checkout assets.
const assets = new Set([
  'assets/campaigns', 'assets/inkbyte-logo.png', 'assets/vendor'
]);
for (const file of assets) {
  if (!file?.startsWith('assets/') || file.includes('..')) throw Error('Invalid catalogue path');
  await cp('dist/'+file, 'public/'+file, { recursive: true });
}
// Keep the desktop campaign masters. Phones can request the smaller WebP directly.
for (const campaign of ['printing', 'gifting', 'drinkware']) {
  const base = 'public/assets/campaigns/' + campaign;
  await sharp(base + '.webp').resize({width:768, withoutEnlargement:true})
    .webp({quality:85, effort:3}).toFile(base + '-mobile.webp');
}
for (const name of ['favicon.svg', 'favicon.png', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'robots.txt', 'site.webmanifest']) {
  await cp(`dist/${name}`, `public/${name}`).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
// Use the same pricing, sorting and product-card renderer for the first response
// and subsequent filtering. Only local build inputs are evaluated here.
const source = (await Promise.all(['artwork.js', 'cards.js', 'app.js']
  .map(name => readFile('dist/' + name, 'utf8')))).join('\n;\n');
// Compile the same renderer for regenerated pages after the owner edits a listing.
// Product data stays separate from executable code.
const serverRenderer = await transform(`
 export function renderGrid(data, previewPath) {
   const window = { INKBYTE:data, INKBYTE_NEXT:true, INKBYTE_BUILD:true, addEventListener(){} };
   const document = { addEventListener(){} };
   const localStorage = { getItem(){ return null; } };
   ${source}
   if (previewPath === '/about') return aboutPage();
   if (previewPath === '/contact' || previewPath === '/quote') return enquiryPage(previewPath.slice(1));
   if (previewPath === '/help') return helpPage(new URLSearchParams());
   const params = new URLSearchParams(previewPath.split('?')[1]);
   return shopPage(params, shopView(params));
 }`, { format: 'esm', minify:true, target:'es2020' });
await writeFile('generated/render-grid.js', serverRenderer.code);
await writeFile('generated/render-grid.d.ts', 'export declare function renderGrid(data: unknown, route: string): string;');
const preview = runInNewContext(source + `
  for(const p of PRODUCTS) p.initialPrice = startingPrice(p);
  (route) => {
    if (route === '/about') return aboutPage();
    if (route === '/contact' || route === '/quote') return enquiryPage(route.slice(1));
    if (route === '/help') return helpPage(new URLSearchParams());
    const params = new URLSearchParams(route.split('?')[1]);
    const view = shopView(params);
    if (!view.items.length) throw Error('Empty collection ' + route);
    return shopPage(params, view);
  }`, {
    window: { INKBYTE: data, INKBYTE_NEXT: true, INKBYTE_BUILD: true, addEventListener() {} },
    document: { addEventListener() {} }, URLSearchParams
  });
// The store confirmed the current priced range is Inkbyte branded and orderable.
// Use the same facts for the initial HTML, interactive product details and JSON-LD.
for (const product of data.products) {
  if (!(product.initialPrice > 0)) continue;
  product.productBrand = data.business.name;
  product.availability = {status: 'InStock', label: 'Available to order'};
}
await writeFile('generated/catalogue.json', JSON.stringify(data));
const info = Object.fromEntries(Object.keys(pages).map(page => [page, preview('/' + page)]));
await writeFile('generated/info.json', JSON.stringify(info));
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
