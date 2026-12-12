const fs=require('fs'),vm=require('vm'),assert=require('assert');
process.chdir(require('path').resolve(__dirname,'..'));
const data=JSON.parse(fs.readFileSync('dist/index.html','utf8').match(/window.INKBYTE=(.*);<\/script>/)[1]);
const expected=[
 ['kc-obsidian-loop',47],['kc-metro-black-clip',61],['kc-haven-house',43],
 ['kc-aura-rose-gold',61],['kc-classic-silver-tag',41],['kc-terra-wide-woodgrain',88],
 ['kc-terra-rounded-woodgrain',88],['kc-cork-arc-clip',88],['kc-woodgrain-arc-clip',88],
 ['kc-cork-frame-clip',88],['kc-orbit-round',61],['kc-terra-slim-woodgrain',88],
];
assert.equal(data.products.filter(p=>p.id.startsWith('kc-')).length,12);
for(const [i,[id,price]] of expected.entries()){
 const p=data.products.find(p=>p.id===id);assert(p,id);
 assert.equal(p.price,price,id);assert.equal(p.productNumber,`K-${String(i+1).padStart(2,'0')}`);assert.equal(p.legacyProductNumber,`INK-${253+i}`);
 assert.equal(p.category,'keychains');assert.equal(p.gstExtra,true);
 assert.equal(p.gallery.length,4);assert.equal(new Set(p.gallery.map(g=>g.sheet)).size,4);
 assert(p.highlights.length>=3);assert(!('supplierPrice' in p));
 const thumb='dist/'+p.photo.thumbnail;assert(fs.statSync(thumb).size<25000,id+' thumbnail budget');
 for(const view of p.gallery)assert(fs.statSync('dist/'+data.photoSheets[view.sheet].src).size<65000,id+' gallery budget');
}
const app=fs.readFileSync('dist/app.js','utf8');
const ctx={window:{INKBYTE:data},document:{addEventListener(){}},Intl,cart:[],product:id=>data.products.find(p=>p.id===id)};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('dist/cards.js','utf8'),ctx);
vm.runInContext(app.slice(app.indexOf('const unitPrice='),app.indexOf('const productNumber='))+app.slice(app.indexOf('function cartPrices()'),app.indexOf('function rangeLabel(')),ctx);
ctx.cart=expected.map(([id])=>({id,qty:1}));
let totals=vm.runInContext('cartPrices()',ctx);
assert.equal(totals.subtotal,842);assert.equal(totals.gst,151.56);assert.equal(totals.total,993.56);
ctx.cart=[{id:'kc-classic-silver-tag',qty:3},{id:'kc-cork-frame-clip',qty:2}];
totals=vm.runInContext('cartPrices()',ctx);assert.equal(totals.subtotal,299);assert.equal(totals.gst,53.82);assert.equal(totals.total,352.82);
console.log('PASS: 12 keychains, exact approved markup prices, stable product numbers, four gallery views, image budgets and mixed-quantity 18% GST.');
