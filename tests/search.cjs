const fs=require('fs'),vm=require('vm'),assert=require('assert');
process.chdir(require('path').resolve(__dirname,'..'));
const data=JSON.parse(fs.readFileSync('dist/index.html','utf8').match(/window.INKBYTE=(.*);<\/script>/)[1]);
const events={},storage=new Map();
const ctx={window:{INKBYTE:data,addEventListener(){},scrollTo(){throw Error('Typing must not scroll the page')}},document:{addEventListener(type,fn){(events[type]??=[]).push(fn)}},Intl,URLSearchParams,console,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},location:{get hash(){return '#/shop?collection=all'},set hash(_){throw Error('Typing must not navigate')}}};
vm.createContext(ctx);
for(const f of ['artwork.js','cards.js','app.js'])vm.runInContext(fs.readFileSync('dist/'+f,'utf8').replace('renderShell();render();',''),ctx);
const run=s=>vm.runInContext(s,ctx),find=q=>run(`rankedSearch(PRODUCTS,${JSON.stringify(q)})`);
for(const q of ['INK-193','ink 193','ink193','193'])assert.equal(find(q).items[0].productNumber,'T-01',q);
const sectionCodes=new Map(),assigned=JSON.parse(fs.readFileSync('product-numbers.json'));
const legacy=JSON.parse(fs.readFileSync('legacy-product-numbers.json'));
for(const p of data.products){
 const prefix=p.productNumber.split('-')[0];
 assert.equal(p.productNumber,assigned[p.id]);
 assert.equal(p.legacyProductNumber,legacy[p.id]);
 assert.equal(prefix,sectionCodes.get(p.category)||prefix,p.category);
 sectionCodes.set(p.category,prefix);
 for(const q of [p.productNumber,p.productNumber.toLowerCase().replace('-',''),p.legacyProductNumber].filter(Boolean)){
  assert.deepEqual(Array.from(find(q).items,item=>item.id),[p.id],q);
 }
}
assert.equal(new Set(sectionCodes.values()).size,sectionCodes.size);
for(const prefix of sectionCodes.values()){
 // Count reserved codes as well, so removing a product never requires renumbering.
 const numbers=Object.values(assigned).filter(code=>code.startsWith(prefix+'-')).map(code=>Number(code.split('-')[1])).sort((a,b)=>a-b);
 assert.deepEqual(numbers,numbers.map((_,i)=>i+1),prefix);
}
for(const q of ['P-01','p 01','p1'])assert.equal(find(q).items[0].category,'pens');
assert.equal(find('B-01').items[0].category,'bags');
assert.equal(find('BT-01').items[0].category,'bottles');
for(const type of ['calendars','flyers'])assert(find('A3').items.some(p=>p.category===type&&p.name.includes('A3')));
for(const q of ['INK-999','INK-007','P-99','B-00'])assert.equal(find(q).items.length,0,q);
for(const [a,b] of [['business cards','visiting cards'],['t-shirts','tshirt'],['key chains','keychains'],['cups','mugs']])assert.deepEqual(Array.from(find(a).items,p=>p.id),Array.from(find(b).items,p=>p.id));
for(const [q,category] of [['bottel','bottles'],['visiitng cards','visiting-cards'],['keychian','keychains']]){const r=find(q);assert(r.fuzzy&&r.items.length,q);assert(r.items.some(p=>p.category===category),q)}
assert.equal(find('black bottle').fuzzy,false);
assert(find('black bottle').items.every(p=>[p.name,...(p.highlights||[]),...(p.keywords||[])].join(' ').toLowerCase().includes('black')));
assert.equal(find('zzzzzz unknown').items.length,0);
assert.equal(find('   ').items.length,data.products.length);
const p=data.products.find(p=>p.productNumber==='T-05');assert.equal(find(p.name).items[0].id,p.id);
const forms=[run('searchForm()'),run('searchForm()')];
assert.notEqual(forms[0].match(/aria-controls="([^"]+)/)[1],forms[1].match(/aria-controls="([^"]+)/)[1]);
// Exercise actual delegated input/keyboard handlers with an overlay DOM stub.
const attrs={},panel={id:'test-search',hidden:true,innerHTML:'',scrollTop:0,clientHeight:90,querySelectorAll:()=>options},clear={hidden:true},status={textContent:''};
let clicked=0;const options=[0,1,2].map(i=>({id:'option-'+i,offsetTop:i*60,offsetHeight:60,setAttribute(){},click(){clicked++}}));
const input={value:'bottel',id:'',dataset:{},matches:s=>s==='.search-form input',closest:s=>s==='[data-gallery]'?null:form,setAttribute:(k,v)=>attrs[k]=v,removeAttribute:k=>delete attrs[k]};
const form={dataset:{},contains:x=>x===input,querySelector:s=>s==='input'?input:s==='.search-dropdown'?panel:s==='.search-clear'?clear:status};
ctx.document.querySelectorAll=s=>s==='.search-form'?[form]:[];
ctx.document.querySelector=()=>null;
ctx.input=input;ctx.document.activeElement=input;
for(const fn of events.input)fn({target:input,isComposing:false});
assert(!panel.hidden);assert.equal(attrs['aria-expanded'],'true');assert(panel.innerHTML.includes('Closest matches'));assert(panel.innerHTML.includes('search-product'));assert.equal(ctx.document.activeElement,input);
const key=key=>{const e={target:input,key,defaultPrevented:false,preventDefault(){this.defaultPrevented=true}};for(const fn of events.keydown)fn(e);return e};
assert(key('ArrowUp').defaultPrevented);assert.equal(attrs['aria-activedescendant'],'option-2');assert.equal(panel.scrollTop,90);
assert(key('Enter').defaultPrevented);assert.equal(clicked,1);
assert(key('Escape').defaultPrevented);assert(panel.hidden);assert.equal(attrs['aria-expanded'],'false');
input.value='<img src=x onerror=alert(1)>';run('showSearch(input)');assert(!panel.innerHTML.includes('onerror='));
run('rememberSearch("bottles");rememberSearch("BOTTLES");rememberSearch("cards")');assert.equal(run('recentSearches().length'),2);
console.log('PASS: ranked exact/code/alias/typo matching, unknown queries, unique accessible dropdowns, input preserves route/focus/scroll, dropdown-only keyboard scrolling, selection, Escape and recent-search deduplication.');
for (const q of ['900ml tumbler','900 ml tumbler','0.9L tumbler'])assert.equal(find(q).items.length,2,q);
for (const q of ['pens under 100','gifts under ₹500']){
 const results=find(q).items;
 assert.ok(results.length,q);
 assert(results.every(p=>run('startingPrice(product('+JSON.stringify(p.id)+'))')<(q.includes('pens')?100:500)));
}
assert.ok(find('employee joining kit').items.length);
assert.equal(find('tumbeler').items.length,find('tumbler').items.length);
assert.equal(run("collectionProducts('drinkware').length"),65);
assert.equal(run("collectionProducts('writing').length"),49);

for(const [first,second] of [['water bottle','bottle'],['100 business cards','business cards'],['100 pens','pens'],['100 bottles under ₹500 each','bottle under 500']]){
 const ids=q=>Array.from(find(q).items,p=>p.id);
 assert(ids(first).length,first);
 assert.deepEqual(ids(first),ids(second),first);
}
assert.equal(find('F-05').items.length,0);
assert.equal(find('INK-054').items.length,0);
assert.equal(find('A3 flyer').items.length,1);
assert.equal(run("shopView(new URLSearchParams('custom=design')).items.length"),15);
console.log('PASS: bulk search and budgets, retired A3 code and customisation filters.');
