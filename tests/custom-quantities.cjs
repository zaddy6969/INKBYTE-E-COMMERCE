const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
process.chdir(require('path').resolve(__dirname,'..'));
const data=JSON.parse(fs.readFileSync('dist/index.html','utf8').match(/window.INKBYTE=(.*);<\/script>/)[1]);
const ctx={window:{INKBYTE:data,addEventListener(){}},document:{addEventListener(){}},Intl,URLSearchParams,console,localStorage:{getItem(){return null}}};
vm.createContext(ctx);
const run=s=>vm.runInContext(s,ctx);
for(const f of ['artwork.js','cards.js','app.js'])run(fs.readFileSync('dist/'+f,'utf8').replace('renderShell();render();',''));
const selected=data.products.filter(p=>p.quantityOptions);
assert.equal(selected.length,16);
run('persistCart=()=>{};saveRequest=r=>{request=r}');
for(const p of selected){
 ctx.p=p;
 assert.deepEqual(p.quantityOptions,{min:100,max:1000,step:100});
 assert.match(run('productPage(p.id)'),/Enter custom quantity/);
 assert.equal(run('productQuantity(p,99)'),100);
 assert.equal(run('productQuantity(p,1001)'),1000);
 for(const gsm of p.category==='flyers'?[120,200,300]:[null]){
  ctx.gsm=gsm;
  run('globalThis.variant=gsm?flyerVariant(p,gsm):p');
  const error=run('('+checkAll.toString()+')()');
  assert.equal(error,undefined,p.id+' at '+error);
  for(const qty of [101,199,250,399,501,599,601,999]){
   ctx.qty=qty;
   const request=run('cart=[{id:p.id,qty,gsm}];saveCheckoutRequest();requestPayload(request)');
   assert.equal(request.items[0].qty,qty);
   assert(run('cartPage()').includes('value="custom" selected'));
   if(!p.price){assert.equal(request.estimate,0);continue}
   const rate=run('unitPrice(variant,null,Math.floor(qty/100)*100)');
   const base=p.sheetPricing?.mode==='total'?rate*100:Math.round(Math.round(rate*1e6)*qty/10000);
   assert.equal(request.estimate,base+Math.round(base*18/100));
   assert(run('checkoutItems()').includes(run('money(request.pricedSubtotal)')));
  }
 }
}
function checkAll(){
 for(let q=100;q<=1000;q++){
  const base=Math.floor(q/100)*100;
  if(productQuantity(variant,q)!==q||unitPrice(variant,null,q)!==unitPrice(variant,null,base))return q;
 }
}
assert.equal(run('productPaise(product("window-business-envelopes"),null,250)'),250000);
assert.equal(run('productPaise(product("window-business-envelopes"),null,300)'),255000);
assert.equal(run('productPaise(product("p16"),null,250)'),191250);
assert.equal(run('productPaise(product("p46"),null,250)'),299900);
assert.equal(run('productPaise(product("kraft-letterheads"),null,599)'),1198000);
assert.equal(run('productPaise(product("textured-letterheads"),null,600)'),720000);
console.log('PASS: exact quantities from 100 to 1,000 for all 16 products, every GSM, price breaks, cart and checkout payloads.');
