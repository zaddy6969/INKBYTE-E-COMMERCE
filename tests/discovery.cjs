// Run after npm run build, with next start on port 3202.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const binary=process.env.INKBYTE_CHROMIUM_MODULE?require(process.env.INKBYTE_CHROMIUM_MODULE).default:null;
 const b=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args}:{headless:true});
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(8500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400&&!r.url().includes('_vercel'))errors.push(r.url())});
 const base='http://127.0.0.1:3202';
 const goto=async path=>{
  await page.goto(base+path);
  await page.waitForSelector('#mobile-drawer',{state:'attached'});
 };
 const shot=async name=>{
  if(name.startsWith('banner'))await page.waitForFunction(()=>document.querySelector('.campaign-art img')?.naturalWidth>0);
  await page.screenshot({path:'/tmp/inkbyte-'+name+'.jpg'});
 };
 try{
  const xml=await(await fetch(base+'/sitemap.xml')).text();
  const pages=[...xml.matchAll(/<loc>https:\/\/inkbyte.co(.*?)<\/loc>/g)].map(m=>m[1]);
  const info = Object.keys(require('../lib/pages.json'));
  assert(pages.includes("/review"));
  const catalogue = require('../generated/catalogue.json');
  const servicePages = require('node:fs').readdirSync('.next/server/app/services').filter(f=>f.endsWith('.html'));
  const expected = ['/', '/review', ...info.map(key=>'/'+key),
    ...servicePages.map(f=>'/services/'+f.slice(0,-5)),
    ...Object.keys(catalogue.collectionIntros).map(key=>'/collections/'+key),
    ...catalogue.products.map(p=>'/products/'+p.slug)];
  assert.deepEqual([...pages].sort(),expected.sort());
  for (const name of info) {
    await goto('/'+name);
    assert.equal(await page.locator('h1').count(),1);
    if (name==='contact'||name==='quote') {
      await page.locator('#enquiry-form:not([inert]) input[name=name]').fill('Example');
      assert.equal(await page.locator('#enquiry-form').getAttribute('data-kind'),name);
    }
    if (name==='about'||name==='contact') assert.match(await page.innerText('address'),/560058/);
  }
  for(let i=0;i<pages.length;i+=8)await Promise.all(pages.slice(i,i+8).map(async path=>{
   const response=await fetch(base+path);
   assert(response.ok,path);
   const html=await response.text();
   assert(html.includes('rel="canonical" href="https://inkbyte.co'+(path==='/'?'':path)+'"'),path);
   if(path.startsWith('/products/')){
    const item=require('../generated/catalogue.json').products.find(p=>'/products/'+p.slug===path);
    assert(html.includes(item.initialPrice?'"@type":"Product"':'"@type":"ItemPage"'),path);
   }
  }));
  console.log('Verified',pages.length,'sitemap URLs and canonical links.');
  await goto('/');
  assert.equal(await page.locator('.department-row a').count(),9);
  assert.equal(await page.locator('.campaign-art img').getAttribute('src'),'/assets/campaigns/gifting.webp');
  await page.click('[aria-label="Next banner"]');await shot('banner2');
  assert.equal(await page.locator('.campaign-art').getAttribute('href'),'/collections/drinkware');
  await page.click('[aria-label="Next banner"]');await shot('banner3');
  await page.fill('.premium-search input','900ml tumbler');
  await page.waitForSelector('.search-product');
  assert.equal(await page.locator('.search-product').count(),2);
  await page.locator('.search-product').filter({hasText:'T-13'}).click();
  await page.waitForSelector('[data-gallery="dw-white-flip-spout-travel-tumbler"]');
  assert(page.url().includes('/products/'));
  await page.waitForFunction(()=>document.querySelector('.detail-artwork img')?.naturalWidth>0);
  await shot('white');
  await page.click('.order-checkout');
  await page.waitForSelector('#checkout-form');
   await page.check('[name=deliveryMode][value=later]');
  for(const [key,value] of Object.entries({name:'Example',phone:'9999999999',postcode:'560001'}))await page.fill('#checkout-form [name="'+key+'"]',value);
  await page.check('[name=acknowledge]');
  await page.click('#checkout-form button[type=submit]');
  await page.waitForSelector('.ib-review a[href="#/cart"]');
  const draft=await page.innerText('.success-panel');
  assert.match(draft,/T-13/);assert.match(draft,/560001/);assert.doesNotMatch(draft,/undefined/);
  await page.click('.ib-review a[href="#/cart"]');await page.waitForSelector('.cart-item');
  assert.equal(await page.locator('.cart-item').count(),1);
  await goto('/collections/drinkware');
  assert.match(await page.innerText('.catalogue-title'),/65 products/);
  await page.locator('.ib-preview').first().click();
  await page.waitForSelector('.ib-quick[open]');await shot('quick');
  await page.keyboard.press('Escape');
  await page.locator('.ib-more').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelectorAll('.catalogue .product-card').length>32);
  await goto('/collections/pens');
  await page.click('.mobile-filters');await page.click('label:has([name=feature][value=Matte])');
  await page.click('.show-results');
  await page.waitForSelector('.filter-chips [aria-label="Remove Matte"]');
  for(const name of await page.locator('.catalogue h3').allInnerTexts())assert.match(name,/matte/i);
  await goto('/collections/flyers');
  await page.click('.mobile-filters');await page.click('label:has([name=gsm][value="300"])');
  await page.click('.show-results');
  await page.waitForSelector('.filter-chips [aria-label="Remove 300 GSM"]');
  assert.equal(await page.inputValue('#paper-p16'),'300');
  await page.click('.product-card:has(#paper-p16) h3 a');await page.waitForSelector('#product-gsm');
  assert.equal(await page.inputValue('#product-gsm'),'300');
  await goto('/products/standard-matte-visiting-cards');
  await page.click('#card-add-button');
  await page.click('a[aria-label="Shopping cart"]');
  await page.waitForSelector('.cart-item');
  assert.match(await page.innerText('.cart-items'),/₹303(?![.\d])/);
  await goto('/#/privacy');await page.waitForSelector('.ib-guide');
  await goto('/');await page.waitForSelector('.ib-recent');
  for(const tab of await page.locator('.shelf-tabs button').all()){
   await tab.click();
   assert.equal(await tab.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('.shelf-items .selling-price:visible').count(),6);
  }
  for(const price of await page.locator('.shelf-items .selling-price').allTextContents())assert(Number(price.split('₹')[1])<100);
  await page.locator('.shelf-items .card-buy').first().click();
  await page.waitForSelector('.toast.show');
  await page.click('a[aria-label="Shopping cart"]');
  await page.waitForSelector('.cart-item:has-text("K-03")');
  assert.deepEqual(errors,[]);
  console.log('PASS: search to product, PIN-only delivery details, direct review, cart editing, quick view, infinite scroll, material & GSM filters, GST, recently viewed.');
 }finally{if(errors.length)console.log(errors.slice(0,5));await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
