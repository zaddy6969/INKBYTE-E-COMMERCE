const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
process.chdir(require('path').resolve(__dirname,'..'));
const data=JSON.parse(fs.readFileSync('dist/index.html','utf8').match(/window.INKBYTE=(.*);<\/script>/)[1]);
const audit=JSON.parse(fs.readFileSync('envelope-pricing.json')).prices;
assert.equal(audit.length,6);
const ctx={window:{INKBYTE:data,addEventListener(){}},document:{addEventListener(){}},Intl,URLSearchParams,console,localStorage:{getItem(){return null}}};vm.createContext(ctx);
for(const f of ['artwork.js','cards.js','app.js'])vm.runInContext(fs.readFileSync('dist/'+f,'utf8').replace('renderShell();render();',''),ctx);
const run=s=>vm.runInContext(s,ctx);
for(const row of audit){
 const p=data.products.find(p=>p.id===row.productId);assert(p);assert.equal(p.packSize,row.sourceQuantity);assert.equal(p.unit,`pack of ${row.sourceQuantity} envelopes`);
 assert.equal(p.gallery.length,3);assert.equal(p.price,row.sellingBasePrice);
 for(const qty of [1,2,3]){
  ctx.items=[{id:p.id,qty}];run('cart=items');const totals=run('cartPrices()');
  assert.equal(Math.round(totals.total*100),Math.round(row.sourceTotalIncludingGst*95*qty),p.id+' GST total');
  assert(run('cartPage()').includes(`${(p.packSize*qty).toLocaleString('en-IN')} envelopes total`));
 }
 const html=run(`productPage(${JSON.stringify(p.id)})`);assert(html.includes(`one pack of ${p.packSize.toLocaleString('en-IN')} envelopes`));assert(!/Printo|reference price/i.test(html));
 ctx.req={items:[{name:p.name,qty:2,price:p.price,pricingUnit:p.unit}]};assert(run('quotationHtml(req)').includes(p.unit));assert(decodeURIComponent(run('whatsappRequestUrl(req)')).includes(p.unit));
}
assert(!/Printo|reference price/i.test(fs.readFileSync('dist/cards.js','utf8')));
assert.equal(data.products.filter(p=>p.category==='envelopes').length,9);
console.log('PASS: six envelope pack prices exactly 5% below matched source totals including GST, three gallery views, pack quantities in cart/quotations and no competitor pricing statement.');
