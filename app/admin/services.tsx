'use client';
import { useState,useEffect } from 'react';
import type {User} from 'firebase/auth';
import {office} from '@/lib/office/client';
import {invoice} from '@/lib/office/invoice';
import {type Dashboard,type Entry,rupees} from '@/lib/office/model';
import type {Listing} from '@/lib/listings';
type Props={busy:boolean;save:(action:string,data:unknown)=>Promise<void>;controls:NonNullable<Dashboard['controls']>};
function ReviewPhoto({photo,user}:{photo:string;user:User}){
 const [src,setSrc]=useState('');
 const [error,setError]=useState(false);
 if(src)return <a href={src} download="review.webp"><img src={src} alt="Customer submission" width="180"/></a>;
 return <button className="ib-btn" onClick={async()=>{
   try{
     const res=await office<{photo:string}>('reviewPhoto',user,{key:photo});
     if(!res.photo)throw Error();
     setSrc(res.photo);
   }catch{setError(true)}
 }}>{error?'Retry photo':'Preview customer photo'}</button>
}
export function Services({controls,busy,save,items,user}:Props&{items:Listing[];user:User}){
 const [notifications,setNotifications]=useState(false);
 const [message,show]=useState('');
 useEffect(()=>setNotifications(localStorage.getItem('ib-alerts')==='on'&&'Notification' in window&&Notification.permission==='granted'),[]);
 const [edit,setEdit]=useState<(typeof controls.coupons)[number]>();
 return <section className="ib-block ib-services">
  <h2>Store settings</h2>
  <div className="ib-integrations">
   <div><b>Order & low-stock alerts</b><p>While the dashboard is open</p>
    <button className="ib-btn" onClick={async()=>{
     if(!('Notification' in window)){show('Browser alerts unavailable. In-app alerts are on.');return}
     const enabled=!notifications&&await Notification.requestPermission()==='granted';
     localStorage.setItem('ib-alerts',enabled?'on':'off');setNotifications(enabled);
     show(!enabled&&!notifications?'Allow notifications in your browser settings.':'');
    }}>{notifications?'Disable desktop alerts':'Enable desktop alerts'}</button>
    {message&&<small role="status">{message}</small>}
   </div>
   <div><b>Order emails</b><p>{controls.mail?'Sender configured':'Connect Resend and a verified sender'}</p></div>
   <div><b>Razorpay</b><p>{controls.payments?'Payment links enabled':'Connect Razorpay to collect payments'}</p></div>
  </div>
  <h2>Google tools</h2>
  <form key={'ga-'+controls.measurementId} className="ib-form ib-offers" onSubmit={e=>{
   e.preventDefault();void save('analytics',{id:new FormData(e.currentTarget).get('id')});
  }}>
   <label>Google Analytics 4 measurement ID<input name="id" maxLength={20} defaultValue={controls.measurementId} placeholder="G-XXXXXXXXXX"/></label>
   <button type="submit" className="ib-btn" disabled={busy}>Save analytics</button>
  </form>
  <p>Leave blank to turn off Google Analytics. Tracking starts after visitor consent.</p>
  <div className="ib-actions">
   <a className="ib-btn" href="https://search.google.com/search-console?resource_id=sc-domain%3Ainkbyte.co" target="_blank" rel="noopener">Search Console</a>
   <a className="ib-btn" href="/sitemap.xml" target="_blank" rel="noopener">Sitemap</a>
   <a className="ib-btn" href="https://analytics.google.com/" target="_blank" rel="noopener">Analytics</a>
   <a className="ib-btn" href="https://merchants.google.com/" target="_blank" rel="noopener">Merchant Center</a>
   <a className="ib-btn" href="/google-shopping.xml" target="_blank" rel="noopener">Shopping feed</a>
  </div>
  <h2>Coupons</h2>
  <form key={edit?.code||'add'} className="ib-form ib-offers" onSubmit={async e=>{
   e.preventDefault();const form=e.currentTarget,d=new FormData(form);
   await save('offer',{code:d.get('code'),percent:Number(d.get('percent')),minimum:Math.round(Number(d.get('minimum'))*100),end:d.get('end'),active:true});
   setEdit(undefined);form.reset();
  }}>
   <label>Code<input name="code" required readOnly={!!edit} defaultValue={edit?.code} pattern="[A-Za-z0-9_\-]{3,24}" maxLength={24}/></label>
   <label>Discount %<input type="number" name="percent" min="1" max="95" required defaultValue={edit?.percent}/></label>
   <label>Minimum ₹<input type="number" name="minimum" min="0" step=".01" required defaultValue={(edit?.minimum||0)/100}/></label>
   <label>Valid through (IST)<input type="date" name="end" required defaultValue={edit?.end}/></label>
   <button disabled={busy} className="ib-btn primary">{edit?'Save & activate':'Create coupon'}</button>
   {edit&&<button type="button" className="ib-btn" onClick={()=>setEdit(undefined)}>Cancel</button>}
  </form>
  {controls.coupons.map(c=><div className="ib-actions ib-service-row" key={c.code}>
   <b>{c.code} · {c.percent}%</b><span>From {rupees(c.minimum)} · through {c.end}</span>
   <button className="ib-btn" onClick={()=>setEdit(c)}>Edit</button>
   <button disabled={busy} className="ib-btn" onClick={()=>save('offer',{...c,active:!c.active})}>{c.active?'Pause':'Activate'}</button>
   <button disabled={busy} className="ib-btn" onClick={()=>{if(confirm('Delete '+c.code+'?'))void save('offer',{code:c.code,remove:true})}}>Delete</button>
  </div>)}
  <h2>Product reviews</h2>
  {!controls.reviews.length&&<p>No reviews yet.</p>}
  {controls.reviews.map(r=><article className="ib-service-row" key={r.id}>
   <b>{items.find(p=>p.id===r.product)?.name} · {r.stars}/5 · {r.state}</b><p>{r.text}</p>{r.photo&&<ReviewPhoto user={user} photo={r.photo}/>}
   <div className="ib-actions">{(['Published','Hidden'] as const).map(state=>state!==r.state&&
    <button className="ib-btn" key={state} disabled={busy} onClick={()=>save('moderate',{id:r.id,state})}>{state==='Published'?'Publish':'Hide'}</button>)}</div>
  </article>)}
 </section>
}
export function OrderTools({r,user,controls,save,busy}:Props&{r:Entry;user:User}){
 const [files,list]=useState<{name:string;item:string}[]>([]);
 const [message,show]=useState('');
 const [retry,refresh]=useState(0);
 useEffect(()=>{
  let live=true;
  office<{files:typeof files}>('artwork',user,{ref:r.ref}).then(x=>{if(live){list(x.files);show('')}}).catch(()=>{if(live)show('Could not load artwork.')});
  return ()=>{live=false};
 },[user,r.ref,retry]);
 async function download(index:number){
  try{
   const res=await fetch('/api/office',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await user.getIdToken()},body:JSON.stringify({action:'artwork',data:{ref:r.ref,index}})});
   if(!res.ok)throw Error();
   const a=document.createElement('a');a.href=URL.createObjectURL(await res.blob());a.download=files[index].name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }catch{show('Download failed. Refresh and retry.')}
 }
 const identity={ref:r.ref,version:r.version};
 return <section className="ib-order-tools">
  {r.coupon&&<p>Coupon {r.coupon} · {rupees(r.discount||0)} off the original estimate</p>}
  <div className="ib-actions">
   <button className="ib-btn" onClick={()=>refresh(x=>x+1)}>Artwork ({files.length}) ↻</button>
   {files.map((f,i)=><button key={i} className="ib-btn" onClick={()=>download(i)}>↓ {f.item} · {f.name}</button>)}
   {!!r.confirmed&&r.stage!=='Cancelled'&&<button className="ib-btn" onClick={()=>invoice(r).catch(()=>show('Could not create PDF.'))}>Pro forma PDF</button>}
   {!r.deletedAt&&<button className="ib-btn" disabled={busy} onClick={()=>save('sync',identity)}>Sync customer view</button>}
   {controls.payments&&!!r.confirmed&&!r.deletedAt&&r.total>r.paid&&r.stage!=='Cancelled'&&<>
    <button className="ib-btn" disabled={busy} onClick={()=>save('payment',identity)}>{r.payment?.status==='created'?'Check payment':'Create Razorpay link'}</button>
    {r.payment?.status==='created'&&<>
     <a className="ib-btn" target="_blank" rel="noopener noreferrer" href={r.payment.url}>View payment link</a>
     <button className="ib-btn" disabled={busy} onClick={()=>{if(confirm('Cancel this payment link?'))void save('payment',{...identity,cancel:true})}}>Cancel link</button>
    </>}
   </>}
  </div>
  {message&&<p role="alert">{message}</p>}
 </section>
}
