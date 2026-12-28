const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
process.chdir(require('path').resolve(__dirname,'..'));
const data=JSON.parse(fs.readFileSync('dist/index.html','utf8').match(/window.INKBYTE=(.*);<\/script>/)[1]);
// Derive expectations from the successive percentage reductions, independently
// of the basis-point table used by the storefront and the admin editor.
assert.deepEqual(data.flyerRateBps,require('../lib/flyer-rates.json'));
function expectedBps(qty){
 if(qty<200)return 10000;
 if(qty<400)return 9000;
 const steps=Math.max(0,Math.min(5,Math.floor(qty/100)-5));
 return 90*95*(100-4*steps)/100;
}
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
  assert.equal(totals.subtotal,Math.round(rate*100*expectedBps(qty)*qty/10000)/100,code+' must multiply the unit rate once');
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
events.change.forEach(fn=>fn({target:{dataset:{cartQuantity:'0'},value:'200'}}));assert.equal(run('cart[0].qty'),200);assert.equal(run('cartPrices().subtotal'),1530);
run('saveRequest=r=>{request=r};saveCheckoutRequest()');assert.equal(run('request.items[0].productNumber'),'F-01');assert.equal(run('request.items[0].price'),7.65);assert.equal(run('request.items[0].qty'),200);assert.equal(run('request.pricedSubtotal'),1530);
assert(run('quotationHtml(request)').includes('1,530'));assert(run('quotationText(request)').includes('200'));
console.log('PASS: flyer unit rates, quantity limits/defaults, old carts, removal, repeated additions, live cart edits, mixed totals/GST and quote quantities without double multiplication.');

for(const p of data.products.filter(p=>p.category==='flyers')){
 ctx.p=p;
 for(const [gsm,factor] of [[120,100],[200,120],[300,140]]){
  ctx.gsm=gsm;
  const price=p.price==null?null:Math.round(p.price*factor)/100;
  const variant=run('flyerVariant(p,gsm)');
  assert.equal(variant.price,price);
  assert(run('productPage(p.id,gsm)').includes('value="'+gsm+'" selected'));
  let previous=0;
  assert(!run('productPage(p.id,gsm)').includes('₹0.10 per piece'));
  for(let qty=p.quantityOptions.min;qty<=p.quantityOptions.max;qty+=p.quantityOptions.step){
   ctx.items=[{id:p.id,qty,gsm}];
   run('cart=items; saveCheckoutRequest()');
   const scaled=Math.round(price*100)*expectedBps(qty);
   const paise=Math.round(scaled*qty/10000);
   const totals=run('cartPrices()');
   assert.equal(totals.subtotal,paise/100);
   assert.equal(totals.gst,Math.round(paise*18/100)/100);
   if(price!=null){
    assert(paise>previous,p.id+' total must increase at '+qty);
    previous=paise;
    assert.equal(run('request.items[0].price'),scaled/1000000);
    assert.equal(run('request.pricedSubtotal'),paise/100);
    const shown=run('money(request.pricedSubtotal)');
    assert(run('displayPrice(flyerVariant(p,gsm),items[0].qty)').includes(shown));
    assert(run('checkoutItems()').includes(shown));
    assert(run('quotationText(request)').includes(shown+' before GST'));
    const amount=(paise/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
    assert(run('quotationHtml(request)').includes('INR '+amount+'</td>'));
   }
   assert.equal(run('cartPrices().partial'),price==null);
   assert(run('quotationHtml(request)').includes(gsm+' GSM'));
   assert(run('quotationText(request)').includes(gsm+' GSM'));
  }
 }
}
run('cart=[];currentProduct=product("p16")');
for(const gsm of [120,200,300,200]){
 ctx.choice={values:{quantity:100,gsm:String(gsm)}};
 run('submitProduct(choice,false)');
}
assert.equal(run('cart.length'),3);
assert.equal(run('cartPrices().subtotal'),3876);
assert.equal(run('cartPrices().total'),4573.68);
assert.equal(run('cartProduct({id:"p16"}).price'),8.5);
console.log('PASS: all flyer paper weights, price adjustments, design quotes, mixed stocks and saved quotes.');

const sample=[850,1530,2295,2907,3633.75,4186.08,4680.27,5116.32,5494.23,5814];
for(const [index,total] of sample.entries()){
 ctx.items=[{id:'p16',gsm:120,qty:(index+1)*100}];
 assert.equal(run('cart=items;cartPrices().subtotal'),total);
}
assert.match(run('sellingPriceNote(product("p16"),500)'),/7\.2675 each · 14\.5% off/);
assert.match(run('sellingPriceNote(product("p16"),1000)'),/5\.814 each · 31\.6% off/);
assert.equal(run('linePaise(unitPrice({category:"flyers",price:8.51},null,425),425)'),309232);
console.log('PASS: 100–1,000 flyer schedule, fractional unit rates and consistent line totals.');
