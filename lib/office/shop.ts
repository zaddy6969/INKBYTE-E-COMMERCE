import { revalidateTag, revalidatePath } from 'next/cache';
import { createHash } from 'node:crypto';
import { read, write } from '../listing-store';
import { Invalid, check, str, num, reference, type Input } from './records';
import { statusLabel, units, type Dashboard, type Entry, type Contact } from './model';
import { receiptQuote } from './leads';
import states from '../india-states.json';

type Coupon={code:string;percent:number;minimum:number;end:string;active:boolean};
type Review={id:string;photo?:string;product:string;stars:number;text:string;state:'Pending'|'Published'|'Hidden'};
type StockMap=Record<string,number>;
type Receipt=ReturnType<typeof summary>;
type StoreRecord={uid:string;proof:string;order:Receipt};
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export function proof(value:unknown){
 const key=str(value);
 check(/^[0-9a-f]{48}$/.test(key),'Open your original order receipt.');
 return digest(key);
}
async function get<T>(key:string,fallback:T){
 const stored=await read(key+'.json');
 return {data:stored?JSON.parse(new TextDecoder().decode(stored.body)) as T:fallback,etag:stored?.etag};
}
async function modify<T>(key:string,fallback:T,change:(old:T)=>T){
 for(let retry=0;;retry++){
  const {data,etag}=await get(key,fallback);
  const next=change(data);
  if(next===data)return data;
  const body=Buffer.from(JSON.stringify(next));
  check(body.length<2500000,'Storage limit reached. Contact support.');
  try{await write(key+'.json',body,etag);return next}
  catch(e){if(retry>=2||(!(e instanceof Invalid)&&etag))throw e}
 }
}
export function summary(r:Entry){
 return {ref:r.ref,created:r.created,quote:receiptQuote(r),stage:statusLabel(r),version:r.version,
   total:r.total,paid:r.paid,estimate:r.estimate,confirmed:r.confirmed,tracking:r.tracking,
   courier:r.courier,trackingUrl:r.trackingUrl,discount:r.discount,coupon:r.coupon,
   payment:r.payment?.status==='created'&&r.stage!=='Cancelled'&&r.paid<r.total?r.payment.url:undefined,
   items:r.items.map(({id,code,name,qty,units})=>({id,code,name,qty,units}))};
}
const orderKey=(ref:string)=>'receipt-'+reference(ref);
export async function project(r:Entry){
 const token=r.receiptProof||'';
 if(!token&&!r.uid&&r.version===1)return;
 const doc=await modify<StoreRecord|null>(orderKey(r.ref),null,previous=>{
  if(previous && previous.order.version>=r.version)return previous;
  if(!previous&&!token&&!r.uid)return null;
  return {uid:r.uid,proof:previous?.proof||token,order:summary(r)};
 });
 if(r.uid&&doc)await modify<Receipt[]>('history-'+digest(r.uid),[],rows=>{
   if(rows.some(x=>x.ref===r.ref&&x.version>=doc.order.version))return rows;
   return [doc.order,...rows.filter(x=>x.ref!==r.ref)].sort((a,b)=>b.created-a.created).slice(0,100);
 });
}
export async function receipt(d:Input,uid=''){
 const {data}=await get<StoreRecord|null>(orderKey(reference(d.ref)),null);
 if(!data || !(uid&&data.uid===uid) && !(d.ticket&&data.proof===proof(d.ticket)))
   throw new Invalid('Open your saved receipt or sign in.',403);
 return data.order;
}
export async function account(uid:string){
 const [history,addresses]=await Promise.all([get<Receipt[]>('history-'+digest(uid),[]),get<Contact[]>('addresses-'+digest(uid),[])]);
 return {orders:history.data,addresses:addresses.data};
}
export async function address(uid:string,d:Input){
 const key='addresses-'+digest(uid);
 if(d.remove)return modify<Contact[]>(key,[],a=>a.filter(x=>x.id!==str(d.remove)));
 const data=d.address as Input;
 check(data&&typeof data==='object');
 const row={} as Contact;
 for(const field of ['name','phone','address','locality','landmark','city','state','postcode'])
   row[field]=str(data[field],field==='address'?300:180);
 check(row.name&&row.address&&row.city&&row.locality&&states.includes(row.state)&&/^[1-9]\d{5}$/.test(row.postcode)&&/^[+()\d -]{7,20}$/.test(row.phone),'Check the delivery address.');
 row.id=digest(JSON.stringify(row)).slice(0,24);
 return modify<Contact[]>(key,[],a=>{
  const list=[row,...a.filter(x=>x.id!==row.id)];
  check(list.length<=8,'Remove an address before saving another.');
  return list;
 });
}
export async function coupon(d:Input){
 const code=str(d.code,24).toUpperCase();
 check(/^[A-Z0-9_-]{3,24}$/.test(code),'Enter a valid coupon.');
 const amount=num(d.amount,Number.MAX_SAFE_INTEGER);
 const offer=(await get<Coupon[]>('coupons',[])).data.find(x=>x.code===code);
 check(offer?.active&&Date.parse(offer.end+'T23:59:59+05:30')>=Date.now(),'This coupon is unavailable.');
 check(amount>0&&amount>=offer.minimum,'Minimum order ₹'+offer.minimum/100+'.');
 return {coupon:code,discount:Math.min(amount-1,Math.round(amount*offer.percent/100)),percent:offer.percent};
}
export async function manageCoupon(d:Input){
 const code=str(d.code,24).toUpperCase();
 check(/^[A-Z0-9_-]{3,24}$/.test(code),'Use 3–24 letters, numbers, underscores or dashes.');
 return modify<Coupon[]>('coupons',[],all=>{
  const others=all.filter(x=>x.code!==code);
  if(d.remove)return others;
  const percent=num(d.percent,95),minimum=num(d.minimum),end=str(d.end,10);
  check(percent>0&&/^\d{4}-\d\d-\d\d$/.test(end)&&Number.isFinite(Date.parse(end)),'Check discount and expiry.');
  return [{code,percent,minimum,end,active:d.active===true},...others];
 });
}
export async function review(d:Input,uid:string){
 const order=await receipt(d,uid);
 const product=str(d.product),stars=num(d.stars,5),text=str(d.text,500);
 check(order.stage==='Delivered'&&order.items.some(l=>l.id===product),'Only delivered items can be reviewed.');
 check(stars>=1&&text.length>=3,'Enter a rating and a review.');
 const id=digest(order.ref+'|'+product);
 let photo:string|undefined;
 if(d.photo){
  check(!(await get<Review[]>('reviews',[])).data.some(x=>x.id===id),'This item has already been reviewed.');
  check(d.photoConsent===true,'Confirm that the photo can be shared publicly.');
  const image=str(d.photo,820000);
  check(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(image),'Invalid photo.');
  const raw=Buffer.from(image.slice(image.indexOf(',')+1),'base64');
  const sharp=(await import('sharp')).default;
  const input=sharp(raw,{limitInputPixels:16000000}).rotate();
  const meta=await input.metadata().catch(()=>null);
  check(meta && ['jpeg','png','webp'].includes(meta.format) && !((meta.pages||1)>1),'Upload one JPG, PNG or WebP photo.');
  const bytes=await input.resize(1200,1200,{fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer();
  photo=crypto.randomUUID();
  await write('review-'+photo+'.webp',bytes);
 }
 await modify<Review[]>('reviews',[],rows=>{
  check(!rows.some(x=>x.id===id),'This item has already been reviewed.');
  return [{id,stars,text,photo,product,state:'Pending'},...rows];
 });
}
export async function moderate(d:Input){
 const state=d.state;
 check(state==='Published'||state==='Hidden');
 await modify<Review[]>('reviews',[],rows=>rows.map(x=>x.id===d.id?{...x,state}:x));
 revalidateTag('published-reviews',{expire:0});
 revalidatePath('/products/[slug]','page');
}
export function stockOf(state:Dashboard){
 const result:StockMap={};
 for(const s of state.inventory)result[s.id]=Math.max(0,s.count-units(state.entries,s.id,s.at));
 return result;
}
export async function syncStock(state:Dashboard,at:number){
 const counts=stockOf(state);
 let changed=false;
 await modify('availability',{at:0,counts:{} as StockMap},old=>{
   if(old.at>at||JSON.stringify(old.counts)===JSON.stringify(counts))return old;
   const ids=new Set([...Object.keys(old.counts),...Object.keys(counts)]);
   changed=Array.from(ids).some(id=>(old.counts[id]===0)!==(counts[id]===0));
   return {at,counts};
 });
 if(changed){
   revalidateTag('shop-stock',{expire:0});
   revalidatePath('/','layout');
 }
}
export async function stock(){
 return (await get('availability',{counts:{} as StockMap})).data.counts;
}
export function enforceStock(r:Entry,counts:StockMap){
 const wanted=new Map<string,number>();
 for(const l of r.items){
  const n=(wanted.get(l.id)||0)+l.units;
  wanted.set(l.id,n);
  if(Object.hasOwn(counts,l.id)&&n>counts[l.id])throw new Invalid(l.name+' has insufficient stock. Change the quantity.',400);
 }
}
export async function feedback(){
 return (await get<Review[]>('reviews',[])).data.filter(x=>x.state==='Published').map(({product,stars,text,photo})=>({product,stars,text,photo}));
}
export async function reviewImage(key:string,admin=false){
 if(!/^[a-f0-9-]{36}$/.test(key))return null;
 const {data}=await get<Review[]>('reviews',[]);
 if(!data.some(x=>x.photo===key&&(admin||x.state==='Published')))return null;
 return (await read('review-'+key+'.webp'))?.body;
}
export async function measurement(){
 const id=(await get<string>('ga4',process.env.GA_MEASUREMENT_ID||'')).data;
 return /^G-[A-Z0-9]{6,18}$/.test(id)?id:'';
}
export async function setMeasurement(d:Input){
 const id=str(d.id,24).toUpperCase();
 check(!id||/^G-[A-Z0-9]{6,18}$/.test(id),'Enter a Google measurement ID beginning with G-.');
 await modify<string>('ga4','',()=>id);
}
export async function controls(){
 const [coupons,reviews]=await Promise.all([get<Coupon[]>('coupons',[]),get<Review[]>('reviews',[])]);
 return {measurementId:await measurement(),coupons:coupons.data,reviews:reviews.data,mail:mailReady(),payments:paymentsReady()};
}
export type Controls=Awaited<ReturnType<typeof controls>>;

function mailReady(){return !!(process.env.RESEND_API_KEY&&process.env.INKBYTE_FROM&&process.env.VERCEL_ENV==='production')}
function paymentsReady(){return !!(process.env.RAZORPAY_KEY_ID&&process.env.RAZORPAY_KEY_SECRET&&process.env.VERCEL_ENV==='production')}
export async function notify(r:Entry,kind:'received'|'confirmed'){
 if(!mailReady())return 'off';
 const email=r.contact.email;
 const admin=process.env.INKBYTE_ALERT_EMAIL;
 const send=async(to:string,owner:boolean)=>{
  const result=await fetch('https://api.resend.com/emails',{method:'POST',headers:{
    Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json',
    'Idempotency-Key':'inkbyte-'+r.ref+'-'+kind+(owner?'-admin':'-buyer')
  },body:JSON.stringify({from:process.env.INKBYTE_FROM,to:[to],subject:'INKBYTE · '+r.ref+' '+kind,
   text:owner?'New request '+r.ref+'. Open https://inkbyte.co/admin to review it.':
    (kind==='confirmed'?'Your order is confirmed. Agreed total INR '+(r.total/100).toFixed(2)+'.':'We received your request. We will confirm the total before production.')+
    '\nReference '+r.ref+'\nCheck your saved receipt for updates. Questions? support@inkbyte.co'
  }),signal:AbortSignal.timeout(4500)});
  if(!result.ok)throw Error('Email service unavailable');
 };
 const tasks=[];
 if(email&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email))tasks.push(send(email,false));
 if(admin&&kind==='received')tasks.push(send(admin,true));
 await Promise.all(tasks);
 return tasks.length?'accepted':'no address';
}
export async function payment(old:Entry,d:Input){
 check(paymentsReady()&&old.confirmed&&!old.deletedAt&&old.stage!=='Cancelled'&&old.total>old.paid,'Payment unavailable.');
 if(old.version!==d.version)throw new Invalid('Refresh the order.',409);
 const existing=old.payment?.status==='created'?old.payment:null;
 const due=old.total-old.paid;
 const referenceId=existing?.reference||old.ref+'-'+old.version;
 const cancel=d.cancel===true;
 check(!cancel||existing);
 const url='https://api.razorpay.com/v1/payment_links'+(existing?'/'+encodeURIComponent(existing.id)+(cancel?'/cancel':''):'');
 const res=await fetch(url,{method:existing&&!cancel?'GET':'POST',
  headers:{Authorization:'Basic '+Buffer.from(process.env.RAZORPAY_KEY_ID+':'+process.env.RAZORPAY_KEY_SECRET).toString('base64'),'Content-Type':'application/json'},
  body:existing?undefined:JSON.stringify({amount:due,currency:'INR',reference_id:referenceId,description:'Inkbyte '+old.ref,accept_partial:false,notify:{sms:false,email:false}}),
  redirect:'error',signal:AbortSignal.timeout(9000)});
 check(res.ok,'Check Razorpay before retrying.');
 const p=await res.json();
 check(p.reference_id===referenceId&&p.currency==='INR'&&p.amount===due&&(!existing||p.id===existing.id)&&
 /^plink_[a-zA-Z0-9]+$/.test(p.id)&&/^https:\/\/(rzp\.io|razorpay\.com)\//.test(p.short_url)&&['created','paid','expired','cancelled'].includes(p.status),'Unexpected payment details. Check Razorpay.');
 check(p.status!=='paid'||p.amount_paid===due);
 return {...old,paid:p.status==='paid'?old.total:old.paid,version:old.version+1,
  payment:{id:p.id,url:p.short_url,status:p.status,reference:referenceId},
  history:[...old.history,{at:Date.now(),event:'Razorpay · '+p.status}]};
}

type Attachment={name:string;key:string;item:string;line?:number;slot?:number};
export async function files(ref:string){
 return (await get<Attachment[]>('art-'+reference(ref),[])).data;
}
export async function upload(req:Request){
 const ref=reference(req.headers.get('x-reference'));
 const order=await receipt({ref,ticket:req.headers.get('x-ticket')});
 const index=num(Number(req.headers.get('x-line')),99);
 check(order.items[index]&&['Pending','Enquiry','Confirmed'].includes(order.stage),'Artwork is locked for this order.');
 const slot=num(Number(req.headers.get('x-slot')||0),1);
 const key='file-'+digest(ref+':'+index+(slot?':back':''))+'.bin';
 const name=decodeURIComponent(req.headers.get('x-name')||'').replace(/[^\w. -]/g,'_').slice(-110);
 const length=Number(req.headers.get('content-length'));
 check(length>0&&length<=3145728,'Choose a PDF or image up to 3 MB.');
 const bytes=Buffer.from(await req.arrayBuffer());
 check(bytes.length===length);
 let format:string;
 if(bytes.subarray(0,5).toString()==='%PDF-'){
  const pdf=bytes.toString('latin1');
  check(/^%PDF-(1\.[0-7]|2\.0)\b/.test(pdf)&&/startxref\s+\d+\s+%%EOF\s*$/.test(pdf)&&/\/Type\s*\/(?:Page|ObjStm)\b/.test(pdf),'Choose a valid print PDF.');
  check(!/\/(?:JavaScript|JS|Launch|EmbeddedFile|OpenAction|Encrypt)\b/i.test(pdf),'Export a flat PDF without scripts, attachments or passwords.');
  format='pdf';
 }else{
 const sharp=(await import('sharp')).default;
 const src=sharp(bytes,{limitInputPixels:30000000});
 const meta=await src.metadata().catch(()=>null);
 check(meta&&['jpeg','png','webp'].includes(meta.format)&&(meta.pages||1)===1,'Use a single JPG, PNG or WebP.');
 await src.clone().resize(20).png().toBuffer();
 format=meta.format;
 }
 const entry={key,line:index,slot,name:(name.replace(/\.[^.]*$/,'')||'artwork')+'.'+format,item:order.items[index].code};
 const current=await files(ref);
 if(!current.some(f=>f.key===key)){
  const saved=await read(key);
  if(!saved)await write(key,bytes);
  else check(bytes.equals(Buffer.from(saved.body)),'A file was already attached.');
  await modify<Attachment[]>('art-'+ref,[],rows=>rows.some(f=>f.key===key)?rows:[...rows,entry]);
 }else{
  const saved=await read(key);
  check(saved&&bytes.equals(Buffer.from(saved.body)),'Artwork already received. Contact us for changes.');
  return {name:current.find(f=>f.key===key)!.name};
 }
 return {name:entry.name};
}
export async function artwork(d:Input){
 const rows=await files(reference(d.ref));
 if(d.index===undefined)return {files:rows.map(({name,item,line,slot})=>({name,item:line===undefined?item:item+' · line '+(line+1)+(slot?' · back':'')}))};
 const f=rows[num(d.index,199)];
 check(f);
 const result=await read(f.key);
 check(result);
 return new Response(Buffer.from(result.body),{headers:{'Content-Type':'application/octet-stream','Cache-Control':'private, no-store','Content-Disposition':'attachment; filename="'+f.name+'"'}});
}
