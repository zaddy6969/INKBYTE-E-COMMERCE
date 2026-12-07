const fs=require('fs'),vm=require('vm'),assert=require('assert');
process.chdir(require('path').resolve(__dirname,'..'));
const html=fs.readFileSync('dist/index.html','utf8');
const data=JSON.parse(html.match(/window.INKBYTE=(.*);<\/script>/)[1]);
const retired=JSON.parse(fs.readFileSync('retired-products.json'));
assert.equal(data.products.length,236);
assert(data.products.every(p=>!retired.includes(p.id)&&!/[\u2010-\u2015-]/.test(p.name)));
for(const p of data.products){
 assert(fs.existsSync('dist/'+p.photo.thumbnail),p.id);
 assert(p.photo.thumbnailWidth<=480&&p.photo.thumbnailHeight<=480);
 for(const view of p.gallery)assert(fs.existsSync('dist/'+data.photoSheets[view.sheet].src),p.id);
}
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
const seen=[];
for(let page=1;page<=10;page++){
 const params=new URLSearchParams({collection:'all',page:String(page)});ctx.params=params;
 const result=vm.runInContext('shopPage(params,shopView(params))',ctx);
 assert.equal((result.match(/class="product-card"/g)||[]).length,page===10?20:24);
 seen.push(...Array.from(result.matchAll(/aria-label="View [^"]*"/g)));
}
assert.equal(seen.length,236);
assert(!vm.runInContext('shopPath(new URLSearchParams("page=8&collection=all"),{category:"mugs"})',ctx).includes('page='));
assert(vm.runInContext('searchProducts(PRODUCTS,"tshirt").length',ctx)>0);
assert(vm.runInContext('searchProducts(PRODUCTS,"t-shirt").length',ctx)>0);
assert.equal(vm.runInContext('searchProducts(PRODUCTS,"INK-193")[0].id',ctx),'dw-black-flip-spout-travel-tumbler');
for(const f of ['app.js','styles.css','cards.js','artwork.js'])assert(html.includes(f+'?v='));
console.log('PASS: 246 product pages, retired routes and saved items, dash-free names, thumbnail/gallery files, pagination, filters, search and asset versions.');
