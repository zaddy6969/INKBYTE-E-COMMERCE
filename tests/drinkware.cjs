const fs=require('fs'),vm=require('vm'),assert=require('assert');
process.chdir(require('path').resolve(__dirname,'..'));
const data=JSON.parse(fs.readFileSync('catalogue.json'));data.products.push(...JSON.parse(fs.readFileSync('catalogue-additions.json')));data.cardPricing=JSON.parse(fs.readFileSync('card-pricing.json'));
const products=data.products.filter(p=>p.id.startsWith('dw-'));assert.equal(products.length,61);
const nums=JSON.parse(fs.readFileSync('product-numbers.json'));assert.equal(new Set(Object.values(nums)).size,Object.keys(nums).length);
const primary=JSON.parse(fs.readFileSync('product-photos.json')).sheets, gallery=JSON.parse(fs.readFileSync('product-gallery.json')).sheets;
for(const p of products){assert(Number.isInteger(p.price)&&p.price>0);assert(p.highlights.length>=3);const views=[...primary,...gallery].filter(s=>s.products.includes(p.id));assert(views.length>=3&&views.length<=4,p.id);for(const s of views)assert(fs.existsSync('dist/'+s.src));assert(views.some(s=>s.label==='Actual product'));assert(!('supplierPrice' in p));}
const app=fs.readFileSync('dist/app.js','utf8');const ctx={window:{INKBYTE:data},document:{addEventListener(){}},Intl,cart:[],product:id=>data.products.find(p=>p.id===id)};vm.createContext(ctx);vm.runInContext(fs.readFileSync('dist/cards.js','utf8'),ctx);vm.runInContext(app.slice(app.indexOf('const unitPrice='),app.indexOf('const productNumber='))+app.slice(app.indexOf('function cartPrices()'),app.indexOf('function rangeLabel(')),ctx);
ctx.cart=[{id:'dw-black-flip-spout-travel-tumbler',qty:3},{id:'dw-black-carry-handle-jug',qty:2}];let totals=vm.runInContext('cartPrices()',ctx);assert.equal(totals.subtotal,4930);assert.equal(totals.gst,887.4);assert.equal(totals.total,5817.4);
ctx.cart[0].qty=1;totals=vm.runInContext('cartPrices()',ctx);assert.equal(totals.total,5019.72);
console.log('PASS: 61 product records, unique numbers, 3–4 existing gallery images, integer prices, descriptive details, mixed quantities and 18% GST.');
