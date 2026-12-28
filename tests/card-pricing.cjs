const fs=require('fs'),vm=require('vm'),assert=require('assert');
process.chdir(require('path').resolve(__dirname,'..'));
const app=fs.readFileSync('dist/app.js','utf8'),cards=fs.readFileSync('dist/cards.js','utf8');
const data=JSON.parse(fs.readFileSync('dist/index.html','utf8').match(/window.INKBYTE=(.*);<\/script>/)[1]);
const ctx={window:{INKBYTE:data},document:{addEventListener(){}},Intl,editing:()=>null,cart:[],product:id=>data.products.find(p=>p.id===id)};vm.createContext(ctx);
vm.runInContext(cards,ctx);vm.runInContext(app.slice(app.indexOf('const unitPrice='),app.indexOf('const productNumber='))+app.slice(app.indexOf('function cartPrices()'),app.indexOf('function rangeLabel(')),ctx);
const run=s=>vm.runInContext(s,ctx);
for(const row of data.cardPricing.prices){ctx.config=row;const v=run('cardPrice(config)');const reference=data.cardPricing.prices.find(r=>r.material===row.material&&r.finish===row.finish&&r.side===row.side&&r.quantity===100);
 const discount={100:0,200:10,300:20,400:30,500:40,750:40,1000:40}[row.quantity];
 const expected=discount==null?Math.round(row.total*95):Math.round(Math.round(reference.total*95)*row.quantity/100)-row.quantity*discount;
 assert.equal(v.grossPaise,expected);assert.equal(v.basePaise+v.gstPaise,v.grossPaise);assert(Math.abs(v.gstPaise-v.basePaise*.18)<=1);}
ctx.cart=[{id:'p35',qty:1,card:{material:'lykam',finish:'silky',side:'front',quantity:100}}];assert.equal(run('cartPrices().total'),684);assert.equal(run('cartPrices().subtotal'),579.66);assert.equal(run('cartPrices().gst'),104.34);
ctx.cart[0].qty=2;assert.equal(run('cartPrices().total'),1348);
ctx.cart.push({id:'p41',qty:1,card:{material:'plastic',finish:'straight',side:'both',quantity:100}});assert.equal(run('cartPrices().total'),2109.9);
ctx.cart.push({id:'p35',qty:1,card:{material:'app',finish:'matte',side:'both',quantity:5000}});assert.equal(run('cartPrices().partial'),false);assert.equal(run('cartPrices().total'),37981.9);
ctx.cart.push({id:'p35',qty:1});assert.equal(run('cartPrices().partial'),true);assert.equal(run('cartPrices().total'),37981.9);
ctx.cart=[{id:'sand-sculpted-lid-ribbed-cup',size:'Big',qty:2},{id:'espresso-ribbed-travel-cup',size:'Small',qty:3}];assert.equal(run('cartPrices().total'),1163.48);
ctx.cart=[];assert.equal(run('cartPrices().total'),0);
ctx.config={material:'lykam',finish:'silky',side:'front',quantity:5000};assert.equal(run('cardPrice(config).grossPaise'),2746450);
assert.equal(run("normaliseCard({material:'evil',quantity:-1,side:'evil'},'plastic').quantity"),100);
assert.equal(run("normaliseCard({material:'lykam'},'plastic').material"),'plastic');
assert.equal(new Set(data.cardPricing.prices.map(r=>[r.material,r.finish,r.side,r.quantity].join('|'))).size,data.cardPricing.prices.length);
console.log('PASS: Verified prices, 5% discount, tax decomposition, repeated batches, mixed/unknown items, existing cup GST, quantity validation.');

for(const material of ['lykam','art','app','plastic'])for(const finish of material==='plastic'?['straight','round']:['silky','linen','velvet','matte'])for(const side of ['front','both'])for(const quantity of [100,200,300,400,500,750,1000,1500,2000,3000,4000,5000]){ctx.config={material,finish,side,quantity};assert(run('cardPrice(config)'),JSON.stringify(ctx.config));ctx.cart=[{id:material==='plastic'?'p41':'p35',qty:3,card:ctx.config}];assert.equal(run('cartPrices().total'),Math.round(run('cardPrice(config,3).grossPaise')*3)/100);}
console.log('PASS: complete material/finish/side/quantity coverage and three-batch totals.');
Object.assign(ctx,{readStore:()=>null,esc:s=>String(s??''),crumb:()=>'',shopUrl:()=> '#/shop?collection=printing&category=visiting-cards',productNumber:p=>p.id,productGallery:p=>'<section data-gallery="'+p.id+'">Finished card imagery</section>'});
const visiting=data.products.filter(p=>p.category==='visiting-cards');assert.equal(visiting.length,15);
for(const p of visiting){assert(p.cardType,p.id);ctx.p=p;const html=run('cardPage(p)');for(const token of ['card-order-form','Create your design','Choose artwork','Download design PDF','Number of cards'])assert(html.includes(token),p.id+token);assert(!html.includes('undefined'),p.id);ctx.config=run('cardDefault(p)');if(['relief','acrylic'].includes(p.cardType)){assert.equal(run('cardPrice(config)'),null);ctx.cart=[{id:p.id,qty:2,card:ctx.config}];assert.equal(run('cartPrices().partial'),true);assert.equal(run('cartPrices().total'),0);}if(p.id==='p43')assert(run("cardSvg('front')").includes('width="750" height="750"'));}
ctx.p=visiting.find(p=>p.id==='p35');const laminated=run('cardPage(p)');assert(!laminated.includes('value="goldfoil"'));assert(!laminated.includes('value="acrylicstock"'));
assert.equal(run("normaliseCard({side:'front'},'double').side"),'both');
console.log('PASS: all 15 card pages render controls; unmatched specialty quotes stay unpriced; square preview and laminated option isolation.');

for(const p of visiting){ctx.p=p;const html=run('cardPage(p)');assert(html.indexOf('data-gallery=')<html.indexOf('id="card-design-panel"'));assert(html.indexOf('id="card-preview"')>html.indexOf('id="card-design-panel"'));assert(html.includes('id="card-design-panel" class="card-panel" hidden'));assert(html.includes('Selected card style'));}
console.log('PASS: all 15 card pages show product galleries first and keep design previews inside the hidden editor.');

assert.equal(data.cardPricing.discountPercent,5);
let priced=0;
for(const p of visiting){
 ctx.p=p;const c=run('cardDefault(p)');ctx.config=c;const v=run('cardPrice(config)');
 if(v)priced++;
 assert(p.cardSample?.name&&p.cardSample.email.endsWith('@example.com'),p.id);
 assert.equal(p.gallery.length,3,p.id+' three gallery views');assert.equal(new Set(p.gallery.map(g=>g.sheet)).size,3);assert(p.gallery.every(g=>data.photoSheets[g.sheet].src.includes('/finished-cards/')),p.id+' no blank gallery');
 const html=run('cardPage(p)');assert(html.includes(p.cardSample.name),p.id+' populated editor');
 if(v){ctx.cart=[{id:p.id,qty:2,card:c}];assert.equal(run('cartPrices().total'),(v.grossPaise-1000)*2/100);}
}
assert.equal(priced,13);
ctx.config={type:'standard',material:'standardstock',finish:'standardmatte',side:'front',quantity:100};assert.equal(run('cardPrice(config).grossPaise'),30305);
ctx.config.quantity=500;assert.equal(run('cardPrice(config).grossPaise'),131525);
ctx.config={type:'textured',material:'texturedstock',finish:'cotton',side:'front',quantity:100};assert.equal(run('cardPrice(config)'),null,'Cotton is not interchangeable with textured paper');
ctx.config={type:'qr',material:'qrstock',finish:'gloss',side:'front',quantity:100};assert.equal(run('cardPrice(config)'),null,'Lamination is not included in a no-finish QR price');
console.log('PASS: 13 priced card defaults, all 15 finished samples, volume rates, unverified materials remain quoted.');

for(const p of visiting){
 ctx.p=p;
 const c=run('cardDefault(p)');
 ctx.config=c;
 const base=run('cardPrice(config)');
 for(const [pieces,off] of [[100,0],[200,10],[300,20],[400,30],[500,40],[600,40],[700,40],[750,40],[800,40],[900,40],[1000,40]]){
  ctx.config={...c,quantity:pieces};
  ctx.cart=[{id:p.id,qty:1,card:ctx.config}];
  const v=run('cartPrices()');
  const expected=base?Math.round(base.grossPaise*pieces/100)-off*pieces:0;
  assert.equal(Math.round(v.total*100),expected,p.productNumber+' '+pieces);
  assert.equal(v.partial,!base);
 }
}

const presets=[100,200,300,400,500,600,700,750,800,900,1000];
assert.deepEqual(Array.from(run('CARD_QUANTITIES')),presets);
for(const p of visiting){
 ctx.p=p;
 const html=run('cardPage(p)');
 const picker=html.match(/<select id="card-quantity"[^>]*>(.*?)<\/select>/)[1];
 assert.deepEqual(Array.from(picker.matchAll(/value="([^"]+)"/g),m=>m[1]),[...presets.map(String),'custom']);
 assert(html.includes('id="card-custom-quantity"'));
 for(const count of [1001,1234,1500,2000,3000,4000,5000,8127,100000]){
  ctx.count=count;
  const config=run('normaliseCard({quantity:count},p.cardType)');
  assert.equal(config.quantity,count,p.id);
  ctx.cart=[{id:p.id,qty:2,card:config}];
  assert.equal(run('cartProduct(cart[0]).card.quantity'),count);
  assert(run('cardQuantityFields(count,2)').includes('value="custom" selected'));
  const amount=run('cardPrice(cart[0].card,2)');
  assert.equal(run('cartPrices().partial'),!amount);
  if(![1500,2000,3000,4000,5000].includes(count))assert.equal(amount,null);
 }
}
for(const count of [0,99,999,1000.5,100001]){
 ctx.count=count;
 assert.equal(run('cardQuantity(count)'),100);
}
console.log('PASS: 15 visiting card styles, 11 presets through 1,000, larger typed quantities, saved configurations and quote handling.');
