// After next build, serve the production build on port 3202.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const {products,photoSheets}=require('../generated/catalogue.json');
const urls=require('../generated/zoom.json');
const baseURL='http://127.0.0.1:3202';
(async()=>{
 let total=0;
 const jobs=[];
 for(const p of products){
  assert.equal(new Set(p.gallery.map(v=>v.sheet)).size,p.gallery.length,p.productNumber);
  for(const v of p.gallery){
   total++;
   const s=photoSheets[v.sheet];
   assert.equal(s.columns*s.rows,1);
   assert.equal(s.src,urls[v.sheet]);
   for(const src of [s.src,v.small,v.thumbnail,v.detail].filter(Boolean)){
    jobs.push(async()=>{
     const r=await fetch(baseURL+'/'+src);
     assert.equal(r.status,200,src);
     const info=await sharp(Buffer.from(await r.arrayBuffer())).metadata();
     assert(info.width>0 && info.height>0,src);
     if(src===v.detail)assert(info.width===v.detailWidth&&info.width>s.width);
     if(Math.max(s.width,s.height)<800)assert(v.detail);
     if(src===s.src)assert.deepEqual([info.width,info.height],[s.width,s.height]);
    });
   }
  }
 }
 let next=0;
 await Promise.all(Array.from({length:8},async()=>{while(next<jobs.length)await jobs[next++]()}));
 console.log('Verified',jobs.length,'image URLs and sizes for',total,'views across',products.length,'products');
 const binary=process.env.INKBYTE_CHROMIUM_MODULE?require(process.env.INKBYTE_CHROMIUM_MODULE).default:null;
 const browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args}:{headless:true});
 try{
  const errors=[];
  const page=await browser.newPage({baseURL,viewport:{width:1440,height:900}});
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(14000);
  const zooms=[];
  page.on('request',r=>{if(r.url().includes('/zoom/'))zooms.push(r.url())});
  for(const code of ['B-07','BT-28','F-01','P-01','VC-01','N-09','K-03','T-05']){
   const p=products.find(p=>p.productNumber===code);
   const count=zooms.length;
   if(code==='N-09')await page.setViewportSize({width:390,height:844});
   await page.goto('/products/'+p.slug);
   await page.waitForSelector('.product-gallery');
   assert.equal(zooms.length,count);
   for(const [index,v] of p.gallery.entries()){
    await page.locator('.gallery-thumbnail').nth(index).click();
    await page.waitForFunction(key=>{
     const image=document.querySelector('.product-gallery .detail-artwork img');
     return image?.naturalWidth && image.dataset.viewKey===key && image.src.includes(key);
    },v.sheet);
   }
   await page.click('.product-gallery .detail-artwork');
   const dlg=page.locator('dialog.image-viewer');
   await page.waitForFunction(()=>document.querySelector('dialog .detail-artwork img')?.naturalWidth);
   assert.equal(zooms.length,count);
   await dlg.locator('.zoom-toggle').click();
   await page.waitForFunction(()=>Math.max(document.querySelector('dialog .detail-artwork img')?.naturalWidth,document.querySelector('dialog .detail-artwork img')?.naturalHeight)===3840);
   assert(await dlg.locator('.magnified').evaluate(el=>el.scrollWidth>el.clientWidth));
   await dlg.locator('.gallery-next').click();
   await page.waitForFunction(key=>document.querySelector('dialog .detail-artwork img')?.dataset.viewKey===key,p.gallery[0].sheet);
   assert.equal(zooms.length,count+1);
   assert.equal(await dlg.locator('.magnified').count(),0);
   await page.keyboard.press('Escape');
   await page.waitForSelector("dialog.image-viewer",{state:"detached"});
   assert.equal(await page.locator('.product-gallery .gallery-count').innerText(),'1 / '+p.gallery.length);
  }
  // An offline slide should retain its thumbnail and recover on reconnect.
  const bag=products.find(p=>p.productNumber==='B-07');
  const id=bag.gallery[0].sheet;
  await page.setViewportSize({width:1440,height:900});
  const fail=route=>route.request().url().match(/-small|-card/)?route.continue():route.abort();
  await page.route('**/*'+id+'*',fail);
  await page.goto('/products/'+bag.slug);
  await page.waitForFunction(()=>document.querySelector('.product-gallery .detail-artwork img[data-tried-preview]')?.naturalWidth);
  await page.unroute('**/*'+id+'*',fail);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.waitForFunction(()=>document.querySelector('.product-gallery .detail-artwork img')?.currentSrc.includes('-detail.webp'));
  await page.waitForFunction(()=>document.querySelector('.product-gallery .detail-artwork img')?.naturalWidth);
  assert.deepEqual(errors,[]);
  console.log('PASS: desktop and mobile galleries, delayed 4K delivery, zoom, pan, wrapping and keyboard close');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
