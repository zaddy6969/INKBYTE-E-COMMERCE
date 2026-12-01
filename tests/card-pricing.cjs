const fs=require('fs'),vm=require('vm'),assert=require('assert');
process.chdir(require('path').resolve(__dirname,'..'));
const app=fs.readFileSync('dist/app.js','utf8'),cards=fs.readFileSync('dist/cards.js','utf8');
const data=JSON.parse(fs.readFileSync('catalogue.json'));data.products.push(...JSON.parse(fs.readFileSync('catalogue-additions.json')));data.cardPricing=JSON.parse(fs.readFileSync('card-pricing.json'));
const ctx={window:{INKBYTE:data},document:{addEventListener(){}},Intl,cart:[],product:id=>data.products.find(p=>p.id===id)};vm.createContext(ctx);
vm.runInContext(cards,ctx);vm.runInContext(app.slice(app.indexOf('const unitPrice='),app.indexOf('const productNumber='))+app.slice(app.indexOf('function cartPrices()'),app.indexOf('function rangeLabel(')),ctx);
const run=s=>vm.runInContext(s,ctx);
for(const row of data.cardPricing.prices){ctx.config=row;const v=run('cardPrice(config)');assert.equal(v.grossPaise,Math.round(row.total*90));assert.equal(v.basePaise+v.gstPaise,v.grossPaise);assert(Math.abs(v.gstPaise-v.basePaise*.18)<=1);}
ctx.cart=[{id:'p35',qty:1,card:{material:'lykam',finish:'silky',side:'front',quantity:100}}];assert.equal(run('cartPrices().total'),648);assert.equal(run('cartPrices().subtotal'),549.15);assert.equal(run('cartPrices().gst'),98.85);
ctx.cart[0].qty=2;assert.equal(run('cartPrices().total'),1296);
ctx.cart.push({id:'p41',qty:1,card:{material:'plastic',finish:'straight',side:'both',quantity:100}});assert.equal(run('cartPrices().total'),2017.8);
ctx.cart.push({id:'p35',qty:1,card:{material:'app',finish:'matte',side:'both',quantity:5000}});assert.equal(run('cartPrices().partial'),true);assert.equal(run('cartPrices().total'),2017.8);
ctx.cart=[{id:'sand-sculpted-lid-ribbed-cup',size:'Big',qty:2},{id:'espresso-ribbed-travel-cup',size:'Small',qty:3}];assert.equal(run('cartPrices().total'),1163.48);
ctx.cart=[];assert.equal(run('cartPrices().total'),0);
ctx.config={material:'lykam',finish:'silky',side:'front',quantity:5000};assert.equal(run('cardPrice(config).grossPaise'),2601900);
assert.equal(run("normaliseCard({material:'evil',quantity:-1,side:'evil'},'plastic').quantity"),100);
assert.equal(run("normaliseCard({material:'lykam'},'plastic').material"),'plastic');
assert.equal(new Set(data.cardPricing.prices.map(r=>[r.material,r.finish,r.side,r.quantity].join('|'))).size,39);
console.log('PASS: 39 verified prices, 10% discount, tax decomposition, repeated batches, mixed/unknown items, existing cup GST, quantity validation.');
