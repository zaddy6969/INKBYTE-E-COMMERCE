// After npm run build. No real Google requests, user uploads, or production data.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {createHash}=require('node:crypto');
const {mkdir,readFile,writeFile,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const sharp=require('sharp');
const data=require('../generated/catalogue.json');
const origin='http://127.0.0.1:3137';
(async()=>{
 const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3137'],
   {env:{...process.env,VERCEL:'',BLOB_READ_WRITE_TOKEN:'',INKBYTE_EMULATOR:'1',GA_MEASUREMENT_ID:'G-TEST123456'}});
 const dir=tmpdir()+'/inkbyte-listings-'+server.pid;
 let browser;
 try{
  for(let i=0;i<60;i++){
   try{if((await fetch(origin+'/api/availability')).ok)break}catch{}
   await new Promise(r=>setTimeout(r,250));
  }
  await mkdir(dir,{recursive:true});
  const feed=await fetch(origin+'/google-shopping.xml');
  assert.equal(feed.status,200);
  const xml=await feed.text();
  const items=new Map([...xml.matchAll(/<item><g:id>([^<]+)<\/g:id>(.*?)<\/item>/g)].map(m=>[m[1],m[2]]));
  assert.equal(items.size,data.products.filter(p=>p.initialPrice).length);
  for(const p of data.products){
   const row=items.get(p.productNumber);
   if(!p.initialPrice){assert(!row);continue}
   const base=Math.round(p.initialPrice*100);
   assert(row.includes('/products/'+p.slug+'<'));
   assert(row.includes('<g:price>'+((base+(p.cardType?0:Math.round(base*0.18)))/100).toFixed(2)+' INR</g:price>'));
   const urls=Array.from(row.matchAll(/<g:(image_link|additional_image_link)>([^<]+)<\/g:\1>/g),m=>m[2]);
   assert.equal(urls.length,Math.min(p.gallery.length,11),p.productNumber);
   assert.equal(new Set(urls).size,urls.length,p.productNumber);
   for (const link of urls){
    const url=new URL(link);
    assert.equal(url.origin,'https://inkbyte.co');
    const photo=await sharp('public'+url.pathname).metadata();
    assert(Math.min(photo.width,photo.height)>=500,link);
    if(p.studioSample)assert(photo.xmp?.toString().includes('trainedAlgorithmicMedia'));
   }
  }
  console.log('PASS',items.size,'feed offers, GST, images, studio labelling and quote exclusions');
  const ref='IB-QUOTE-TEST12345',ticket='a'.repeat(48),product=data.products[0].id;
  const save=(name,value)=>writeFile(dir+'/'+name+'.json',JSON.stringify(value));
  const receipt=stage=>save('receipt-'+ref,{proof:createHash('sha256').update(ticket).digest('hex'),order:{ref,stage,items:[{id:product}]}});
  const photo='data:image/jpeg;base64,'+(await sharp({create:{width:50,height:50,channels:3,background:'white'}}).jpeg().toBuffer()).toString('base64');
  const send=photoConsent=>fetch(origin+'/api/office',{method:'POST',headers:{'Content-Type':'application/json','x-inkbyte-review':'1'},
   body:JSON.stringify({action:'review',data:{ref,ticket,product,stars:4,text:'Local fixture',photo,photoConsent}})});
  await receipt('Pending');assert.equal((await send(true)).status,400);
  await receipt('Delivered');assert.equal((await send(false)).status,400);
  assert.equal((await send(true)).status,200);
  assert.equal((await send(true)).status,400);
  const rows=JSON.parse(await readFile(dir+'/reviews.json','utf8'));
  const fetchPhoto=()=>fetch(origin+'/api/review-photo/'+rows[0].photo);
  assert.equal((await fetchPhoto()).status,404);
  rows[0].state='Published';await save('reviews',rows);
  const approved=await fetchPhoto();
  assert.equal(approved.status,200);
  assert.equal((await sharp(Buffer.from(await approved.arrayBuffer())).metadata()).format,'webp');
  rows[0].state='Hidden';await save('reviews',rows);
  assert.equal((await fetchPhoto()).status,404);
  console.log('PASS receipt, delivered status, consent, duplicate review, photo approval and withdrawal');
  const binary=process.env.INKBYTE_CHROMIUM_MODULE?require(process.env.INKBYTE_CHROMIUM_MODULE).default:null;
  browser=await chromium.launch(binary?{executablePath:await binary.executablePath(),args:binary.args,headless:true}:{headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let tags=0;
  await page.route('https://www.googletagmanager.com/**',r=>{tags++;return r.fulfill({contentType:'application/javascript',body:''})});
  await page.goto(origin+'/services/printing-in-peenya?ref=PRIVATE');
  await page.waitForSelector('.ib-cookie');
  assert.equal(tags,0);
  assert.equal(await page.locator('h1').count(),1);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.getByText('Allow analytics',{exact:true}).click();
  await page.waitForFunction(()=>window.dataLayer?.length>=3);
  const simulate=()=>page.evaluate(()=>window.dispatchEvent(new CustomEvent('inkbyte:metric',{detail:{name:'Order submitted',source:'PRIVATE'}})));
  await simulate();
  const sent=await page.evaluate(()=>window.dataLayer.map(a=>Array.from(a)));
  assert.equal(tags,1);assert.equal(sent.at(-1)[1],'order_submitted');assert(!JSON.stringify(sent).includes('PRIVATE'));
  await page.getByText('Analytics preferences',{exact:true}).click();
  await page.getByText('Decline',{exact:true}).click();
  await simulate();assert.equal(await page.evaluate(()=>window.dataLayer.length),sent.length);
  await page.getByText('Analytics preferences',{exact:true}).click();
  await page.getByText('Allow analytics',{exact:true}).click();
  await page.goto(origin+'/products/'+data.products.find(p=>p.initialPrice).slug);
  await page.waitForFunction(()=>window.dataLayer?.some(event=>event[1]==='view_item'));
  assert.deepEqual(errors,[]);
  console.log('PASS mobile service page and opt-in, filtered, revocable Google events');
 }finally{await browser?.close();server.kill();await rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
