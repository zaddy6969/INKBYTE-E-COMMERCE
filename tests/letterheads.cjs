const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
process.chdir(require('path').resolve(__dirname,'..'));
const data=JSON.parse(fs.readFileSync('dist/index.html','utf8').match(/window.INKBYTE=(.*);<\/script>/)[1]);
const source=[...require('../catalogue.json').products,...require('../catalogue-additions.json')];
const ctx={window:{INKBYTE:data,addEventListener(){}},document:{addEventListener(){}},Intl,URLSearchParams,console,localStorage:{getItem(){return null}}};
vm.createContext(ctx);
const run=s=>vm.runInContext(s,ctx);
for(const f of ['artwork.js','cards.js','app.js'])run(fs.readFileSync('dist/'+f,'utf8').replace('renderShell();render();',''));
run('persistCart=()=>{};saveRequest=r=>{request=r}');
assert.equal(run('PRODUCTS.filter(p=>p.category==="letterheads" && startingPrice(p)!=null).length'),3);
const cases={
 'LH-01':[899,2999,2999,2999,2999,3799,3799,3799,3799,3799],
 'LH-02':[4500,6000,9000,12000,15000,7200,8400,9600,10800,12000],
 'LH-03':[2000,4000,6000,8000,10000,9000,10500,12000,13500,15000],
};
for(const [code,prices] of Object.entries(cases)){
 const p=ctx.p=data.products.find(x=>x.productNumber===code);
 assert.deepEqual(p.sheetPricing,source.find(x=>x.id===p.id).sheetPricing);
 assert.deepEqual(p.quantityOptions,{min:100,max:1000,step:100});
 assert.equal(run('startingPrice(p)'),prices[0]);
 if(code==='LH-02')assert.equal(p.name,'Bold Sheet Foil Letterhead');
 const page=run('productPage(p.id)');
 assert.match(page,/Quantity \(sheets\)/);
 assert.doesNotMatch(page,/id="product-gsm"/);
 assert.doesNotMatch(run('productCard(p)'),/flyers|GSM/);
 for(const [i,total] of prices.entries()){
  const qty=ctx.qty=(i+1)*100;
  ctx.items=[{id:p.id,qty}];
  run('cart=items; saveCheckoutRequest()');
  const shown=run('money(request.pricedSubtotal)');
  assert.equal(run('request.pricedSubtotal'),total,code+' at '+qty);
  assert.equal(run('cartPrices().total'),total*118/100);
  assert.equal(run('request.totalIncludingGst'),total*118/100);
  assert.equal(run('request.items[0].qty'),qty);
  assert.equal(run('quoteSubtotal(request.items[0])'),total);
  assert(run('displayPrice(p,qty)').includes(shown));
  assert(run('cartPage()').includes(shown));
  assert(run('checkoutItems()').includes(shown));
  assert(run('quotationText(request)').includes(shown+' before GST'));
  assert(run('quotationHtml(request)').includes('INR '+total.toLocaleString('en-IN')+'.00</td>'));
  if(code==='LH-01'){
   assert(run('request.items[0].flatRate'));
   assert.match(run('cartPage()'),/Flat price/);
   assert.match(run('quotationHtml(request)'),/Flat price/);
  }else{
   assert.equal(run('request.items[0].price'),total/qty);
   assert(run('orderSummary(p,qty)').includes('₹'+total/qty+' per sheet'));
  }
 }
}
run('cart=[{id:"p46",qty:300},{id:"kraft-letterheads",qty:600},{id:"textured-letterheads",qty:500},{id:"p16",gsm:120,qty:1000}]');
assert.equal(run('cartPrices().subtotal'),2999+9000+15000+5814);
console.log('PASS: 30 letterhead totals, product pages, cart, checkout, GST, quotations and mixed flyer order.');
