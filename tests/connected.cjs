// Local integration suite. No live Firebase, email, payment or courier calls.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {spawn}=require('node:child_process');
const {mkdtempSync,readFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {chromium}=require('playwright');
const base='http://127.0.0.1:3217';
const memory={changes:{},inbox:{},stock:{},status:{}};
const tokens={};
for(const sub of ['owner01','buyer01','buyer02']){
 const payload={sub,email:sub+'@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000)};
 tokens[sub]='demo.'+Buffer.from(JSON.stringify(payload)).toString('base64url')+'.test';
}
const server=createServer(async(req,res)=>{
 let raw='';for await(const part of req)raw+=part;
 const u=new URL(req.url,'http://127.0.0.1');
 const token=u.searchParams.get('auth');
 const uid=Object.keys(tokens).find(k=>tokens[k]===token);
 const path=u.pathname.slice(0,-5).split('/').slice(2);
 const end=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
 if(u.searchParams.get('ns')!=='demo-inkbyte-default-rtdb'||(token&&!uid))return end(null,403);
 if(req.method==='PUT'&&path[0]==='inbox'){
  const value=JSON.parse(raw);
  if(value.uid!==(uid||'guest'))return end(null,403);
  const old=memory.inbox[path[1]];
  if(old&&(old.uid!==value.uid||old.payload!==value.payload))return end(null,403);
  memory.inbox[path[1]]={...value,created:Date.now()};return end(null);
 }
 if(uid&&path[0]==='status'&&path[1]===uid)return end(memory.status[uid]||{});
 if(uid!=='owner01')return end(null,403);
 if(req.method==='GET')return end(path.length?null:memory);
 function put(parts,data){let node=memory;for(const key of parts.slice(0,-1))node=node[key]??={};node[parts.at(-1)]=data}
 if(req.method==='PUT')put(path,JSON.parse(raw));
 if(req.method==='PATCH')for(const [key,value] of Object.entries(JSON.parse(raw)))put(key.split('/'),value);
 end(null);
});
async function call(action,data={},who='owner01',expected=200){
 const r=await fetch(base+'/api/office',{method:'POST',headers:{'Content-Type':'application/json','x-real-ip':who==='owner01'?'192.0.2.14':'192.0.2.15',...(who?{authorization:'Bearer '+tokens[who]}:{})},body:JSON.stringify({action,data})});
 const body=await r.json();
 assert.equal(r.status,expected,action+' '+r.status+' '+body.error);return body;
}
const status=async()=>await (await fetch(base+'/api/availability')).json();
let app,browser;
(async()=>{
 await new Promise((ok,bad)=>server.once('error',bad).listen(9000,'127.0.0.1',ok));
 app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3217'],{
  stdio:'inherit',env:{...process.env,INKBYTE_EMULATOR:'1',VERCEL:'',VERCEL_ENV:'',TMPDIR:mkdtempSync(tmpdir()+'/inkbyte-test-')}});
 for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 const offer={code:'TEST15',percent:15,minimum:1000,active:true,end:'2099-01-01'};
 await call('offer',offer,'buyer01',403);
 await call('offer',offer);
 await call('coupon',{code:'test15',amount:999},null,400);
 const address={name:'Local buyer',address:'Test Road',locality:'Peenya',city:'Bengaluru',postcode:'560001',phone:'9999999999',state:'Karnataka'};
 const a=await call('address',{address},'buyer01');
 assert.equal(a.addresses.length,1);
 assert.equal((await call('account',{},'buyer02')).addresses.length,0);
 assert.equal((await call('address',{remove:a.addresses[0].id},'buyer01')).addresses.length,0);
 const id='cobalt-and-chrome-pen';
 await call('stock',{id,count:1,threshold:1,version:0});
 const ticket='b'.repeat(48),errors=[];
 let ref='IB-QUOTE-OFFLINE123',page;
 const apiOnly=process.argv.includes('--api');
 if(apiOnly){
   const deal=await call('coupon',{code:'test15',amount:7316},null);
   const order={ref,ticket,...deal,estimate:7316,source:'Order',contact:address,items:[{id,qty:1}]};
   await call('submit',{...order,estimate:1},null,409);
   assert(!memory.inbox[ref]);
   await call('submit',{...order,discount:100},null,400);
   assert.equal((await call('submit',order,null)).tracking,true);
   await call('submit',order,null);
   // Simulate a persisted Firebase order whose first receipt write was interrupted.
   const recovery='IB-QUOTE-RECOVER01';
   assert(!memory.inbox[ref].payload.includes(ticket));
   memory.inbox[recovery]={...memory.inbox[ref]};
   await call('sync',{ref:recovery});
   const restored=await call('receipt',{ref:recovery,ticket},null);
   assert.equal(restored.ref,recovery);
   assert(!('receiptProof' in restored));
   const signed='IB-QUOTE-SIGNED01';
   await call('submit',{...order,ref:signed},'buyer01');
   assert.equal((await call('account',{},'buyer01')).orders[0].ref,signed);
   assert.equal((await call('account',{},'buyer02')).orders.length,0);
   await call('receipt',{ref:signed},'buyer02',403);
   const file=await fetch(base+'/api/office',{method:'POST',headers:{'x-inkbyte-art':'1','x-reference':ref,'x-ticket':ticket,'x-name':'favicon.png','x-line':'0'},body:readFileSync('dist/favicon.png')});
   assert.equal(file.status,200,await file.text());
   const headers={'x-inkbyte-art':'1','x-reference':ref,'x-ticket':ticket,'x-name':'back.pdf','x-line':'0','x-slot':'1'};
   const invalid=await fetch(base+'/api/office',{method:'POST',headers,body:'%PDF-1.4 invalid'});
   assert.equal(invalid.status,400);
   const receipt=await call('receipt',{ref,ticket},null);
   assert.deepEqual(receipt.artwork.map(x=>[x.line,x.slot,x.name]),[[0,0,'favicon.png']]);
 }else{
 const browserBin=process.env.INKBYTE_CHROMIUM_MODULE?require(process.env.INKBYTE_CHROMIUM_MODULE).default:null;
 browser=await chromium.launch(browserBin?{executablePath:await browserBin.executablePath(),args:browserBin.args}:{});
 page=await browser.newPage({viewport:{width:390,height:850}});
 page.setDefaultTimeout(10000);

 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await page.goto(base+'/products/cobalt-and-chrome-pen');
 await page.setInputFiles('#artwork','dist/favicon.png');
 await page.click('.order-checkout');
 await page.click('.ib-coupon summary');
 await page.fill('.ib-coupon input','test15');
 await page.click('[data-apply-offer]');
 await page.waitForSelector('[data-remove-offer]');
 for(const [k,v] of Object.entries(address))if(k!=='state')await page.fill('#checkout-form [name='+k+']',v);
 await page.selectOption('#state',address.state);
 await page.check('[name=acknowledge]');
 await page.click('#checkout-form [type=submit]');
 await page.waitForSelector('[data-submit-request]');
 ref=await page.innerText('.reference-code');
 assert.match(await page.innerText('.ib-review'),/TEST15/);
 await page.click('[data-submit-request]');
 await page.waitForSelector('.ib-purchase');
 assert.equal(await page.evaluate(()=>localStorage.getItem('inkbyte-v1-cart')),'[]');
 await page.getByRole('button',{name:'Send favicon.png'}).click();
 await page.waitForSelector('text=Artwork received · favicon.png');
 }
 await call('artwork',{ref},'buyer02',403);
 const f=await call('artwork',{ref});
 assert.equal(f.files[0].name,'favicon.png');
 const downloaded=await fetch(base+'/api/office',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+tokens.owner01},body:JSON.stringify({action:'artwork',data:{ref,index:0}})});
 assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),readFileSync('dist/favicon.png'));
 await call('receipt',{ref,ticket:'a'.repeat(48)},null,403);
 const dashboard=await call('dashboard');
 const entry=dashboard.entries.find(x=>x.ref===ref);
 assert.equal(entry.discount,1097);
 assert.equal(entry.estimate,6219);
 assert.equal(dashboard.controls.payments,false);
 let version=1;
 for(const stage of ['Confirmed','Printing','Packed','Shipped','Delivered']){
  const data={ref,version,stage,total:6219,paid:0,notes:'Private owner note',courier:'Local courier',tracking:'AB123',trackingUrl:'https://example.com/track'};
  if(version===1)await call('update',{...data,trackingUrl:'javascript:bad'},'owner01',400);
  await call('update',data);version++;
 }
 assert.deepEqual((await status()).soldOut,[id]);
 assert.equal((await status()).counts[id],0);
 await call('submit',{ref:'IB-QUOTE-UNAVAILABLE',estimate:7316,contact:address,items:[{id,qty:1}]},null,400);
 if(apiOnly){
   const receipt=await call('receipt',{ref,ticket},null);
   assert.equal(receipt.stage,'Delivered');
   assert.equal(receipt.trackingUrl,'https://example.com/track');
   assert(!('notes' in receipt||'contact' in receipt));
   const data={ref,ticket,stars:5,product:id,text:'Local test'};
   await call('review',data,null);
   await call('review',data,null,400);
 }else{
 await page.click('text=Refresh order status');
 await page.waitForSelector('.ib-purchase-head b:has-text("Delivered")');
 assert.doesNotMatch(await page.innerText('.ib-purchase'),/Private owner/);
 assert.equal(await page.getAttribute('a:has-text("Track shipment")','href'),'https://example.com/track');
 const download=page.waitForEvent('download');
 await page.click('button:has-text("Pro forma PDF")');
 assert.equal(readFileSync(await (await download).path()).subarray(0,4).toString(),'%PDF');
 await page.click('summary:has-text("Review product")');
 await page.selectOption('.ib-purchase select','5');
 await page.fill('.ib-purchase textarea','Sample review in local test');
 await page.click('button:has-text("Submit review")');
 await page.waitForSelector('text=Submitted for review.');
 }
 assert.deepEqual((await status()).reviews,[]);
 const review=(await call('dashboard')).controls.reviews[0];
 await call('moderate',{id:review.id,state:'Published'});
 assert.equal((await status()).reviews.length,1);
 if(!apiOnly){
 await page.goto(base+'/products/cobalt-and-chrome-pen');
 await page.waitForSelector('.detail-info .ib-stock-label');
 assert(await page.isDisabled('.order-checkout'));
 await page.waitForSelector('.ib-ratings');
 }
 await call('stock',{id,count:5,version:1,threshold:1});
 assert.deepEqual((await status()).soldOut,[]);
 const signed={ref:'IB-QUOTE-ACCOUNT01',contact:address,items:[{id,qty:1}],estimate:7316,source:'Order'};
 await call('submit',signed,'buyer01');
 assert.equal((await call('account',{},'buyer01')).orders[0].ref,signed.ref);
 assert.equal((await call('account',{},'buyer02')).orders.length,0);
 await call('review',{ref:signed.ref,product:id,text:'Too soon',stars:4},'buyer01',400);
 assert.deepEqual(errors,[]);
 console.log(apiOnly?'PASS local API integration':'PASS checkout, discounts, order access, address book, original artwork, stock, courier link, PDF and moderated review.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();app?.kill();server.close()});
