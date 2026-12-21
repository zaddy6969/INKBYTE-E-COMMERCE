const fs=require('fs'),vm=require('vm'),assert=require('assert');
process.chdir(require('path').resolve(__dirname,'..'));
const html=fs.readFileSync('dist/index.html','utf8');
const data=JSON.parse(html.match(/window.INKBYTE=(.*);<\/script>/)[1]);
const retired=JSON.parse(fs.readFileSync('retired-products.json'));
assert.equal(data.products.length,231);
assert(!data.products.some(p=>['INK-007','INK-035'].includes(p.legacyProductNumber)));
assert(['g08','g45'].every(id=>retired.includes(id)));
assert(data.products.every(p=>!retired.includes(p.id)&&!/[\u2010-\u2015-]/.test(p.name)));
for(const p of data.products){
 assert(fs.existsSync('dist/'+p.photo.thumbnail),p.id);
 assert(p.photo.thumbnailWidth<=480&&p.photo.thumbnailHeight<=480);
 for(const view of p.gallery)assert(fs.existsSync('dist/'+data.photoSheets[view.sheet].src),p.id);
}
const newStamps=data.products.filter(p=>/^RS-(0[4-9]|1[0-2])$/.test(p.productNumber));
assert.equal(newStamps.length,9);
for(const stamp of newStamps){
 assert.equal(stamp.category,'stamps');
 assert.equal(stamp.gallery.length,3,stamp.id);
 assert.equal(stamp.gallery[2].label,'Sample impression');
}
assert.equal(new Set(newStamps.flatMap(p=>p.gallery.map(v=>data.photoSheets[v.sheet].src))).size,27);
const ctx={window:{INKBYTE:data,addEventListener(){}},document:{addEventListener(){}},Intl,URLSearchParams,console,localStorage:{getItem(key){return JSON.stringify(key.endsWith('saved')?retired:[])}}};
vm.createContext(ctx);
for(const f of ['artwork.js','cards.js','app.js'])vm.runInContext(fs.readFileSync('dist/'+f,'utf8').replace('renderShell();render();',''),ctx);
const homepage=vm.runInContext('homePage()',ctx);
assert(homepage.includes('Gifts that leave')&&homepage.includes('Shop by category'));
const mainNavigation=vm.runInContext('navLinks()',ctx);
assert.equal(mainNavigation[0][0],'Home');assert.equal(mainNavigation[0][1],'/');
for(const p of data.products){
 const page=vm.runInContext(`productPage(${JSON.stringify(p.id)})`,ctx);
 assert(page.includes(p.id),p.id);
 assert(page.includes(data.photoSheets[p.photo.sheet].src),p.id+' full image');
}
for(const id of retired)assert(vm.runInContext(`productPage(${JSON.stringify(id)})`,ctx).includes('That page has moved on'));
assert.equal(vm.runInContext('saved.length',ctx),0);
// All matching products remain in one scrollable list, including old paged URLs.
for(const query of ['collection=all','collection=all&page=8','collection=corporate&category=mugs','collection=all&q=keychain','collection=all&budget=100&sort=price-low']){
 ctx.params=new URLSearchParams(query);
 const view=vm.runInContext('shopView(params)',ctx);ctx.view=view;
 const result=vm.runInContext('shopPage(params,view)',ctx);
 assert.equal((result.match(/class="product-card"/g)||[]).length,Math.min(32,view.items.length));
 assert(!result.includes('Product pages'));
 assert(!result.includes('class="drinkware-links"'));
 assert(result.includes('class="filter-sidebar"'));
 assert(!ctx.params.has('page'));
 const links=Array.from(result.matchAll(/aria-label="Customise [^"]*"/g),m=>m[0]);
 assert.equal(new Set(links).size,Math.min(32,view.items.length));
 if(query.startsWith('collection=all')&&!query.includes('q=')&&!query.includes('budget=')){
  assert.equal(view.items.length,231);assert.equal(links.length,32);assert(result.includes("ib-more"));
  assert.equal((result.match(/loading="lazy"/g)||[]).length,32-4);
 }
}
assert(!vm.runInContext('shopPath(new URLSearchParams("page=8&collection=all"),{category:"mugs"})',ctx).includes('page='));
assert(vm.runInContext('searchProducts(PRODUCTS,"tshirt").length',ctx)>0);
assert(vm.runInContext('searchProducts(PRODUCTS,"t-shirt").length',ctx)>0);
assert.equal(vm.runInContext('searchProducts(PRODUCTS,"INK-193")[0].id',ctx),'dw-black-flip-spout-travel-tumbler');
for(const f of ['app.js','styles.css','cards.js','artwork.js'])assert(html.includes(f+'?v='));
console.log('PASS: 231 product pages, retired routes and saved items, dash-free names, thumbnail/gallery files, continuous scrolling, filters, search and asset versions.');

// A newly added product must also render and total correctly in the cart.
vm.runInContext("cart=[{id:'dw-white-flip-spout-travel-tumbler',qty:2}]",ctx);
const cartHtml=vm.runInContext('cartPage()',ctx);
assert(cartHtml.includes('Metro Flip Spout Tumbler White'));
const totals=vm.runInContext('cartPrices()',ctx);
assert.equal(totals.subtotal,1178);assert.equal(totals.gst,212.04);assert.equal(totals.total,1390.04);
console.log('PASS: white tumbler cart rendering, quantity totals and GST.');

// A comparison must be backed by the catalogue and never enter the selling total.
for(const p of data.products){
 ctx.p=p;
 const listed=vm.runInContext('displayPrice(p)',ctx);
 const amount=vm.runInContext('startingPrice(p)',ctx);
 assert.equal(listed.includes('class="regular-price"'),Boolean(p.regularPrice),p.productNumber);
 if(amount!=null){
  ctx.amount=amount;
  assert(listed.includes(vm.runInContext('money(amount)',ctx)),p.productNumber);
 }
 if(p.regularPrice&&!p.quantityOptions){
  const pair=vm.runInContext('displayPrice(p,2)',ctx);
  assert(pair.includes(vm.runInContext('money(p.regularPrice*2)',ctx)));
  assert(pair.includes(vm.runInContext('money(p.price*2)',ctx)));
  assert.equal(vm.runInContext('cartLinePrice(p,2)',ctx),pair);
 }
}
const bag=data.products.find(p=>p.productNumber==='B-07');
assert.equal(bag.price,45);assert.equal(bag.regularPrice,undefined);
ctx.bag=bag;
assert(vm.runInContext('productCard(bag)',ctx).includes('₹45'));
assert(vm.runInContext('productPage(bag.id)',ctx).includes('Add to cart'));
vm.runInContext("cart=[{id:bag.id,qty:2},{id:'cobalt-and-chrome-pen',qty:2}]",ctx);
assert.equal(vm.runInContext('cartPrices().subtotal',ctx),214);
assert.equal(vm.runInContext('cartPrices().total',ctx),252.52);
assert(vm.runInContext('checkoutItems()',ctx).includes('₹148.80'));
assert(!vm.runInContext('cartLinePrice(product("sand-sculpted-lid-ribbed-cup"),2,"Big")',ctx).includes('regular-price'));
console.log('PASS: B-07, stored comparison prices, variant isolation and mixed cart totals.');

// A second tab may change the bag while the server is accepting an order.
const result=vm.runInContext(`
(()=>{
 const line={id:'cobalt-and-chrome-pen',key:'blue',qty:2,bagLine:'original'};
 const order={items:[line],cartSnapshot:selectionKey([line])};
 const other={...line,key:'new',qty:1,bagLine:'added'};
 const latest=[{...line,qty:5},other];
 localStorage.getItem=()=>JSON.stringify(latest);
 localStorage.setItem=()=>{};
 document.querySelectorAll=()=>[];
 route=()=>({path:'/request'});
 finishBag(order);
 const kept=cart.map(x=>x.qty);
 cartStored=false;
 cart=[{...line,bagLine:'replaced'}];
 finishBag(order);
 const replaced=cart.length;
 cartStored=false;
 cart=[line];
 finishBag(order);
 return [kept,replaced,cart.length]
})()`,ctx);
assert.deepEqual(result,[[3,1],1,0]);
console.log('PASS: checkout preserves concurrent additions and replacement lines and clears session-only bags.');
