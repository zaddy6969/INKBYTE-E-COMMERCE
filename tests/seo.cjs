// Audit production HTML, without executing the shop script or scrolling.
const {readFileSync, existsSync} = require('node:fs');
const assert = require('node:assert/strict');
const data = require('../generated/catalogue.json');
const pages = require('../lib/pages.json');
const read = path => readFileSync('.next/server/app/' + path, 'utf8');
const xml = read('sitemap.xml.body');
const paths = [...xml.matchAll(/<loc>https:\/\/inkbyte\.co(.*?)<\/loc>/g)].map(m => m[1]);
assert.equal(paths.length, new Set(paths).size);
for(const slug of Object.keys(pages)) assert(paths.includes('/' + slug), slug);
const images = new Set([...xml.matchAll(/<image:loc>https:\/\/inkbyte\.co(.*?)<\/image:loc>/g)].map(m => m[1]));
assert.equal(images.size, data.products.length);
for (const image of images) assert(existsSync('public' + image), image);
const links = new Map(), titles = new Set(), summaries = new Set();
for (const path of paths) {
  const html = read(path === '/' ? 'index.html' : path.slice(1) + '.html').split('<script>self.__next_f')[0];
  const title = html.match(/<title>(.*?)<\/title>/)?.[1];
  const summary = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert(title && !titles.has(title), 'Duplicate or missing title on ' + path);
  assert(summary && !summaries.has(summary), 'Duplicate or missing summary on ' + path);
  titles.add(title);
  summaries.add(summary);
  assert.equal((html.match(/<h1\b/g) || []).length, 1, path);
  assert(!html.includes('noindex'), path);
  const schema = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  const types = schema.map(s => s['@type']);
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  assert.equal(new URL(canonical).href, 'https://inkbyte.co' + path);
  const info = pages[path.slice(1)];
  if (info) assert(types.includes(info.type), path);
  if (path === '/contact' || path === '/about') {
    assert(html.includes(data.business.address.streetAddress));
    assert(html.includes('query_place_id='));
  }
  if (path === '/contact' || path === '/quote') assert(html.includes('id="enquiry-form" inert'));
  if (path === '/') {
    const business = schema.find(s => s['@type'] === 'LocalBusiness');
    assert.equal(business.telephone, data.business.phone);
    assert.equal(business.address.postalCode, data.business.address.postalCode);
    assert.equal(business.hasMap, data.business.maps);
    assert.equal(schema.find(s => s['@type'] === 'WebSite').publisher['@id'], business['@id']);
  }
  else {
    const crumbs = schema.find(s => s['@type'] === 'BreadcrumbList');
    assert.equal(crumbs.itemListElement.at(-1).item, 'https://inkbyte.co' + path);
    for (const item of crumbs.itemListElement) assert(paths.includes(new URL(item.item).pathname), item.item);
  }
  if (path.startsWith('/products/')) {
    const p = data.products.find(p => '/products/' + p.slug === path);
    const product = schema.find(s => s['@type'] === (p.initialPrice ? 'Product' : 'ItemPage'));
    assert.equal(product.sku ?? product.identifier, p.productNumber);
    if (!p.initialPrice) assert(!types.includes('Product'), path);
    else assert.equal(product.offers.priceCurrency, 'INR');
    assert.equal(product.offers?.price ?? null, p.initialPrice ?? null);
    assert(images.has(new URL(product.image[0]).pathname));
  }
  if (path.startsWith('/collections/')) assert(html.includes('class="collection-guide"'), path);
  const hrefs = [...html.matchAll(/<a [^>]*?href="(\/[^"#?]*)"/g)].map(m => m[1]);
  for (const href of hrefs) assert(paths.includes(href), path + ' -> ' + href);
  links.set(path, hrefs);
}
const seen = new Set(['/']);
for (let i = 0; i < 3; i++) for (const path of [...seen]) for (const href of links.get(path)) seen.add(href);
assert.deepEqual(paths.filter(p => !seen.has(p)), []);
console.log('PASS:', seen.size, 'pages within three links of home, unique titles and descriptions, valid breadcrumbs, prices and', images.size, 'image URLs.');
