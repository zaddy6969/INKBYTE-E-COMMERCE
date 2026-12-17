const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
process.chdir(require('path').resolve(__dirname,'..'));
const data=JSON.parse(fs.readFileSync('dist/index.html','utf8').match(/window.INKBYTE=(.*);<\/script>/)[1]);
const prices={'INK-050':8.5,'INK-051':12.5,'INK-052':8.5,'INK-053':10.5,'INK-055':27,'INK-056':28,'INK-058':34,'INK-059':50,'INK-060':12.5,'INK-061':12.5,'INK-115':28};
const events={},stored=[{id:'p16',key:'old-flyer',qty:1},{id:'p24',key:'old-event',qty:501},{id:'a5-handout-flyer',key:'retired',qty:100}];
const ctx={window:{INKBYTE:data,addEventListener(){}},document:{addEventListener(type,fn){(events[type]??=[]).push(fn)}},Intl,URLSearchParams,console,localStorage:{getItem(key){return key.endsWith('cart')?JSON.stringify(stored):null}},FormData:class{constructor(form){this.values=form.values}entries(){return Object.entries(this.values)}get(key){return this.values[key]??null}}};
vm.createContext(ctx);
for(const f of ['artwork.js','cards.js','app.js'])vm.runInContext(fs.readFileSync('dist/'+f,'utf8').replace('renderShell();render();',''),ctx);
const run=s=>vm.runInContext(s,ctx),byCode=code=>data.products.find(p=>p.legacyProductNumber===code);
assert.equal(run('cart.length'),2);assert.equal(run('cart[0].qty'),100);assert.equal(run('cart[1].qty'),500);
assert.equal(data.products.filter(p=>p.category==='flyers').length,12);
assert(!byCode('INK-114'));assert.equal(run('productPage("a5-handout-flyer")'),run('notFound()'));
assert.equal(byCode('INK-050').name,'A3 flyer');assert.match(byCode('INK-050').description,/A3 flyer/);
assert.equal(byCode('INK-157').price,188,'Pen price must remain unchanged');
for(const [code,rate] of Object.entries(prices)){
 const p=byCode(code),min=code==='INK-058'?25:code==='INK-059'?10:100,max=code==='INK-058'?500:code==='INK-059'?100:1000;
 assert.equal(p.price,rate);assert.deepEqual(p.quantityOptions,{min,max,step:min});
 ctx.p=p;
 assert.equal(run('startingPrice(p)'),rate*min);
 assert.equal(run('productQuantity(p,0)'),min);assert.equal(run('productQuantity(p,1e8)'),max);assert.equal(run('productQuantity(p,NaN)'),min);
 const page=run(`productPage(${JSON.stringify(p.id)})`);assert(page.includes('<select id="product-quantity"'));assert(page.includes(`value="${min}" selected`));assert(page.includes(`value="${max}"`));
 for(const qty of [min,min*2,max]){
  ctx.items=[{id:p.id,qty}];run('cart=items');const totals=run('cartPrices()');
  assert.equal(totals.subtotal,(rate*100-Math.max(0,Math.min(4,Math.floor(qty/100)-1))*10)*qty/100,code+' must multiply the unit rate once');
  assert.equal(Math.round(totals.gst*100),Math.round(totals.subtotal*100*.18));
  assert(run('cartPage()').includes(`value="${qty}" selected`));
 }
}
const die=byCode('INK-057');assert.equal(die.price,undefined);assert.equal(die.quoteLabel,'Request price as per design');
assert(run('productPage("p23")').includes('Request price as per design'));
assert.equal(run('cartLinePrice(product("p23"),100)'), 'Request price as per design');
ctx.items=[{id:'p16',qty:100},{id:'p24',qty:25},{id:'p25',qty:10},{id:'p23',qty:100}];run('cart=items');
assert.equal(run('cartPrices().subtotal'),2200);assert.equal(run('cartPrices().gst'),396);assert.equal(run('cartPrices().total'),2596);assert.equal(run('cartPrices().partial'),true);
run('toast=()=>{};persistCart=()=>{};render=()=>{};cart=[];currentProduct=product("p16")');
const submit=qty=>events.submit.forEach(fn=>fn({preventDefault(){},target:{id:'product-form',hasAttribute(){return false},matches(){return false},values:{quantity:String(qty)}}}));
submit(100);assert.equal(run('cart[0].qty'),100);submit(200);assert.equal(run('cart[0].qty'),300);submit(1000);assert.equal(run('cart[0].qty'),1000);
events.change.forEach(fn=>fn({target:{dataset:{cartQuantity:'0'},value:'200'}}));assert.equal(run('cart[0].qty'),200);assert.equal(run('cartPrices().subtotal'),1680);
run('saveRequest=r=>{request=r};saveCheckoutRequest()');assert.equal(run('request.items[0].productNumber'),'F-01');assert.equal(run('request.items[0].price'),8.4);assert.equal(run('request.items[0].qty'),200);assert.equal(run('request.pricedSubtotal'),1680);
assert(run('quotationHtml(request)').includes('1,680'));assert(decodeURIComponent(run('whatsappRequestUrl(request)')).includes('200'));
console.log('PASS: flyer unit rates, quantity limits/defaults, old carts, removal, repeated additions, live cart edits, mixed totals/GST and quote quantities without double multiplication.');

for(const p of data.products.filter(p=>p.category==='flyers')){
 ctx.p=p;
 for(const [gsm,factor] of [[120,100],[200,120],[300,140]]){
  ctx.gsm=gsm;
  const price=p.price==null?null:Math.round(p.price*factor)/100;
  const variant=run('flyerVariant(p,gsm)');
  assert.equal(variant.price,price);
  assert(run('productPage(p.id,gsm)').includes('value="'+gsm+'" selected'));
  for(let qty=p.quantityOptions.min;qty<=p.quantityOptions.max;qty+=p.quantityOptions.step){
   ctx.items=[{id:p.id,qty,gsm}];
   run('cart=items; saveCheckoutRequest()');
   const reduction=qty>=500?40:qty>=400?30:qty>=300?20:qty>=200?10:0;
   const adjusted=price==null?0:Math.round(price*100)-reduction;
   assert.equal(run('cartPrices().subtotal'),adjusted*qty/100);
   if(price!=null)assert.equal(run('request.items[0].price'),adjusted/100);
   assert.equal(run('cartPrices().partial'),price==null);
   assert(run('quotationHtml(request)').includes(gsm+' GSM'));
   assert(decodeURIComponent(run('whatsappRequestUrl(request)')).includes(gsm+' GSM'));
  }
 }
}
run('cart=[];currentProduct=product("p16")');
for(const gsm of [120,200,300,200]){
 ctx.choice={values:{quantity:100,gsm:String(gsm)}};
 run('submitProduct(choice,false)');
}
assert.equal(run('cart.length'),3);
assert.equal(run('cartPrices().subtotal'),4060);
assert.equal(run('cartPrices().total'),4790.8);
assert.equal(run('cartProduct({id:"p16"}).price'),8.5);
console.log('PASS: all flyer paper weights, price adjustments, design quotes, mixed stocks and saved quotes.');
