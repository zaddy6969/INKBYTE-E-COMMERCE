// Run against a production build served on port 3202.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const baseURL='http://127.0.0.1:3202';
(async()=>{
 const binary=process.env.INKBYTE_CHROMIUM_MODULE?require(process.env.INKBYTE_CHROMIUM_MODULE).default:null;
 const browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args}:{headless:true});
 try {
  const paths=Object.keys(require('../generated/collections.json')).map(route=>{
   const params=new URLSearchParams(route.split('?')[1]);
   return '/collections/'+(params.get('category')||params.get('collection'));
  });
  for (const path of paths) {
   const html=(await (await fetch(baseURL+path)).text()).split('<script>self.__next_f')[0];
   const cards=html.match(/class="product-card"/g)||[];
   assert(cards.length>0 && cards.length<=32,path);
   assert.equal(cards.length,(html.match(/data-product-image="/g)||[]).length,path);
   assert(!html.includes('ib-index') && !html.includes('inkbyte.co/undefined'),path);
  }
  console.log('Initial product cards and images present on '+paths.length+' collection routes.');
  for (const width of [390,1440]) {
   const context=await browser.newContext({baseURL,viewport:{width,height:860}});
   const page=await context.newPage();
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text())});
   page.setDefaultTimeout(7500);
   let resume;
   const gate=new Promise(r=>resume=r);
   await page.route('**/runtime/*',async route=>{await gate;await route.continue()});
   await page.goto('/collections/all',{waitUntil:'domcontentloaded'});
   const first=page.locator('.catalogue .product-card').first();
   await page.waitForFunction(()=>document.querySelector('.product-card img')?.naturalWidth>0);
   assert.equal(await page.locator('.catalogue .product-card').count(),32);
   const original=await first.elementHandle();
   const position=await first.boundingBox();
   await page.evaluate(()=>window.scrollTo({top:430,behavior:'instant'}));
   resume();
   await page.waitForSelector('#mobile-drawer',{state:'attached'});
   await page.waitForFunction(()=>!document.querySelector('[data-initial-grid]'));
   assert(await original.evaluate(el=>el.isConnected),'first card replaced');
   assert(Math.abs((await first.boundingBox()).x-position.x)<2);
   assert(Math.abs(await page.evaluate(()=>window.scrollY)-430)<2,'unexpected jump');
   assert.equal(await page.locator('.catalogue').count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   if(process.env.INKBYTE_SHOTS)await page.screenshot({path:'/tmp/catalogue-'+width+'.jpg'});
   await first.locator('.save-btn').click();
   assert.equal(await first.locator('.save-btn').getAttribute('aria-pressed'),'true');
   const other=await page.context().newPage();
   await other.goto(baseURL+'/collections/all');
   await other.waitForSelector('#mobile-drawer',{state:'attached'});
   await other.waitForSelector('.product-card:first-child .save-btn[aria-pressed="true"]');
   await other.locator('.product-card .save-btn').first().click();
   await page.waitForSelector('.product-card:first-child .save-btn[aria-pressed="false"]');
   await other.close();
   const bags = require('../generated/catalogue.json').products.filter(p=>p.category==='bags');
   assert(bags.length>0);
   const checkBags=async()=>page.waitForFunction(ids=>{
    const images=[...document.querySelectorAll('.catalogue .product-card [data-product-image]')];
    return images.length===Math.min(32,ids.length)&&images.every(el=>ids.includes(el.dataset.productImage));
   },bags.map(p=>p.id));
   await page.goto('/collections/all#/shop?collection=all&category=bags');
   await checkBags();
   await page.reload();
   await checkBags();
   assert.deepEqual(errors,[]);
   await context.close();
  }
  const images=await browser.newPage({baseURL});
  const broken=require('../generated/catalogue.json').products.find(p=>p.productNumber==='T-05');
  await images.route('**/'+broken.photo.thumbnail,r=>r.abort());
  await images.goto('/collections/all');
  await images.waitForFunction(()=>document.querySelector('.product-card .product-photo-frame img')?.naturalWidth>0,null,{timeout:7000});
  await images.close();
  const offline=await browser.newPage({baseURL});
  await offline.route('**/runtime/*',route=>route.abort());
  await offline.goto('/collections/all');
  await offline.waitForSelector('.shop-retry',{timeout:6000});
  assert.equal(await offline.locator('.product-card').count(),32);
  await offline.locator('.product-card h3 a').first().click();
  await offline.waitForSelector('.ib-initial h1');
  await offline.unroute('**/runtime/*');
  await offline.click('.shop-retry button');
  await offline.waitForSelector('.product-gallery');
  console.log('PASS: delayed and blocked scripts, stable grid, scroll position, saved items, filters, retry.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
