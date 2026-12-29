// Run after prepare-next.mjs. Compare the real browser basket with server totals.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const data=require('../generated/catalogue.json');
const scripts=['artwork','cards','app'].map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n;\n');
const ctx={window:{INKBYTE:data,INKBYTE_BUILD:true,addEventListener(){}},document:{addEventListener(){}},Intl,URLSearchParams,console,localStorage:{getItem(){return null}}};
vm.createContext(ctx);
const run=s=>vm.runInContext(s,ctx);
run(scripts);
const mod={};
const source=require('esbuild').buildSync({entryPoints:['lib/office/estimate.ts'],bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text;
new Function('module','require',source)(mod,require);
const {recalculate}=mod.exports;
const items=data.products.filter(x=>x.studioSample);
assert.equal(items.length,136);
assert.equal(new Set(items.map(x=>x.photo.sheet)).size,136);
assert.equal(new Set(data.products.map(x=>x.slug)).size,data.products.length);
// Product amounts display in whole rupees. Never feed the rounded numbers back into orders.
assert.equal(run('money(48.60)'),'₹49');
assert.equal(run('money(4.5)'),'₹5');
assert.equal(run('money(123456.49)'),'₹1,23,456');
assert.equal(run('billingMoney(48.60)'),'₹48.60');
for(const p of data.products){
 ctx.p=p;
 assert.doesNotMatch(run('displayPrice(p)+sellingPriceNote(p)+productPage(p.id)'),/₹[\d,]+\.\d/,p.productNumber);
}
let cases=0;
for(const p of items){
 ctx.p=p;
 assert(require('../lib/collection-guides.json')[p.category]);
 assert(fs.existsSync('public/'+data.photoSheets[p.photo.sheet].src));
 assert.equal(run('startingPrice(p)'),p.initialPrice,p.name);
 assert(run('productPage(p.id)').includes(p.productNumber));
 assert(run("searchProducts(PRODUCTS,p.productNumber).some(v=>v.id===p.id)"),p.productNumber);
 const rates=p.productNumber==='NP-01'?[[1,185],[9,185],[10,175],[20,165],[30,155],[40,145],[49,145],[50,135],[100,135]]:[[p.bulkMin,p.price],[p.bulkMin+1,p.price]];
 for(const [qty,rate] of rates){
  ctx.qty=qty;
  const payload=JSON.parse(JSON.stringify(run('cart=[{id:p.id,qty}];requestPayload(cartQuote())')));
  assert.doesNotMatch(run('checkoutItems()'),/₹[\d,]+\.\d/,p.productNumber);
  recalculate(payload,data.products);
  const net=Math.round(rate*100)*qty;
  assert.equal(payload.estimate,net+Math.round(net*18/100));
  payload.items[0].qty=p.bulkMin-1;
  assert.throws(()=>recalculate(payload,data.products),{status:400});
  cases++;
 }
}
console.log('PASS',items.length,'listings and images,',cases,'prices, minimums and checkout totals');
