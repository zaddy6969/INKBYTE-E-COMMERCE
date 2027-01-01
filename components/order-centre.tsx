'use client';
import {useState,useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import type {User} from 'firebase/auth';
import {office} from '@/lib/office/client';
import {invoice,quotationPdf} from '@/lib/office/invoice';
import type {Contact} from '@/lib/office/model';
import {istDay,when,rupees} from '@/lib/office/model';
type Order=ReturnType<typeof import('@/lib/office/shop').summary>&{artwork?:{name:string;item:string;line?:number;slot:number}[]};
type Data={orders:Order[];addresses:Contact[]};
type Draft={reference:string;sent:boolean;ticket:string;mail?:string;tracking?:boolean;contact:Contact};
type Screen={node:HTMLElement;kind:string;draft?:Draft;files?:Map<string,File>};
async function reviewPhoto(file:FormDataEntryValue|null) {
 if(!(file instanceof File) || !file.size)return;
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)
  throw Error('Choose a JPG, PNG or WebP up to 8 MB.');
 const img=await createImageBitmap(file);
 try{
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,1200/Math.max(img.width,img.height));
  canvas.width=Math.max(1,Math.round(img.width*scale));
  canvas.height=Math.max(1,Math.round(img.height*scale));
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Could not read this photo.');
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const quality of [.84,.68,.50]){
   const data=canvas.toDataURL('image/jpeg',quality);
   if(data.length<820000)return data;
  }
  throw Error('Choose a smaller photo.');
 } finally { img.close(); }
}
function CustomerQuote({order,quote}:{order:Order;quote:NonNullable<Order['quote']>}){
 const [today,setToday]=useState(()=>istDay(Date.now()));
 const [error,report]=useState(false);
 useEffect(()=>{
  if(!quote.validUntil)return;
  const update=()=>setToday(istDay(Date.now()));
  const timer=setInterval(update,60000);
  window.addEventListener('focus',update);
  return ()=>{clearInterval(timer);window.removeEventListener('focus',update)};
 },[quote.validUntil]);
 const expired=!quote.accepted&&!!quote.validUntil&&quote.validUntil<today;
 const question=expired?'Could you renew quotation ':'I have a question about quotation ';
 const label=expired?'Quotation expired':quote.accepted?'Quotation accepted':'Quoted total';
 return <div className="ib-customer-quote">
  <div><b>{label}</b><strong>{rupees(quote.amount)}</strong></div>
  {quote.validUntil&&!quote.accepted&&<small>{expired?'Expired on ':'Valid through '}
   {new Date(quote.validUntil+'T12:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})} (IST)</small>}
  {quote.accepted&&<small>Awaiting order confirmation from Inkbyte.</small>}
  <div className="ib-purchase-links">
   {!expired&&<button type="button" onClick={()=>{report(false);quotationPdf(order.ref,order.items,quote).catch(()=>report(true))}}>Quotation PDF ↓</button>}
   <a target="_blank" rel="noopener noreferrer" href={'https://wa.me/919606796764?text='+encodeURIComponent('Hello Inkbyte, '+question+order.ref+(expired?'?':'.'))}>
    {expired?'Request a new quote':'Ask about this quote'} ↗
   </a>
  </div>
  {error&&<small role="alert">Could not create the PDF. Try again.</small>}
 </div>
}
function OrderView({order:o,user,ticket,files}:{order:Order;user:User|null;ticket?:string;files?:Map<string,File>}){
 const [message,show]=useState('');
 const [busy,setBusy]=useState(false);
 const [sent,mark]=useState<Record<string,string>>({});
 const [reviewed,done]=useState<string[]>([]);
 const billed=!!o.confirmed&&o.stage!=='Cancelled';
 const quote=!o.confirmed&&o.stage!=='Cancelled'?o.quote:undefined;
 async function send(file:File,index:number,slot:number){
  setBusy(true);show('Uploading…');
  try{
   if(file.size>3145728)throw Error('Choose a PDF or image up to 3 MB.');
   const res=await fetch('/api/office',{method:'POST',headers:{'x-inkbyte-art':'1','x-reference':o.ref,'x-ticket':ticket||'','x-line':String(index),'x-slot':String(slot),'x-name':encodeURIComponent(file.name)},body:file});
   if(!res.ok)throw Error((await res.json()).error);
   const {name}=await res.json();
   if(!name)throw Error('Check your receipt for upload confirmation.');
   mark(old=>({...old,[index+'-'+slot]:name}));show('Artwork received · '+name);
  }catch(e){show(e instanceof Error?e.message:'Upload failed. Try again.')}
  finally{setBusy(false)}
 }
 return <div className="ib-purchase">
  <div className="ib-purchase-head"><b>{o.stage==='Enquiry'?'Received':o.stage}</b><time>{when(o.created)}</time></div>
  {o.items.map((x,i)=><div className="ib-purchase-line" key={i}>
   <b>{x.code} · {x.name}</b> × {x.qty}{x.units!==x.qty?' ('+x.units+' pieces)':''}
   {ticket&&[0,1].map(slot=>{
    const key=i+'-'+slot, file=files?.get(key);
    const saved=sent[key]||o.artwork?.find(f=>f.slot===slot&&(f.line===i||
      (f.line===undefined&&f.item===x.code&&o.items.filter(v=>v.code===x.code).length===1)))?.name;
    if(saved)return <small key={key} role="status">✓ {slot?'Back artwork':'Artwork'} attached · {saved}</small>;
    if(!['Pending','Enquiry','Confirmed'].includes(o.stage))return null;
    if(slot&&!file&&!sent[i+'-0']&&!o.artwork?.some(f=>f.line===i))return null;
    return <details key={key} open={!!file}>
     <summary>{slot?'Attach back artwork':'Attach artwork'}</summary>
     {file&&<button type="button" disabled={busy} onClick={()=>send(file,i,slot)}>Send {file.name}</button>}
     <label>{file?'Or choose another file':'Choose PDF, JPG, PNG or WebP'} · max 3 MB
      <input type="file" disabled={busy} accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void send(f,i,slot);e.target.value=''}}/>
     </label>
    </details>
   })}
   {o.stage==='Delivered'&&!reviewed.includes(x.id)&&<details>
    <summary>Review product</summary>
    <form onSubmit={async e=>{
      e.preventDefault();const d=new FormData(e.currentTarget);
      setBusy(true);
      try{
       const photo=await reviewPhoto(d.get('photo'));
       const photoConsent=d.get('photoConsent')==='on';
       if(photo&&!photoConsent)throw Error('Please allow us to share the photo or remove the attachment.');
       await office('review',user,{ticket,ref:o.ref,product:x.id,text:d.get('text'),stars:Number(d.get('stars')),photo,photoConsent});done(a=>[...a,x.id]);show('Submitted for review.')}
      catch(error){show(error instanceof Error?error.message:'Please retry.')}
      finally{setBusy(false)}
    }}>
     <label>Rating<select required name="stars" defaultValue=""><option value="" disabled>Choose rating</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label>
     <label>Public review<textarea name="text" required minLength={3} maxLength={500} placeholder="Leave out personal details."/></label>
     <label>Product photo (optional)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"/></label>
     <small>Up to 8 MB. Keep addresses, faces and personal details out of the photo.</small>
     <label><input type="checkbox" name="photoConsent"/> I own this photo and allow Inkbyte to display it publicly with my review.</label>
     <button disabled={busy}>Submit review</button>
    </form>
   </details>}
  </div>)}
  {quote&&<CustomerQuote key={quote.sharedAt} order={o} quote={quote}/>}
  {!quote&&o.stage!=='Cancelled'&&!!(o.total||o.estimate)&&<p>{billed?'Agreed total':'Estimate'} · {rupees(o.total||o.estimate||0)}{billed?' · Balance '+rupees(o.total-o.paid):''}</p>}
  {(o.courier||o.tracking)&&<p>{[o.courier,o.tracking].filter(Boolean).join(' · ')}</p>}
  <div className="ib-purchase-links">
   {o.trackingUrl&&<a href={o.trackingUrl} target="_blank" rel="noopener noreferrer">Track shipment ↗</a>}
   {billed&&<button onClick={()=>invoice(o).catch(()=>show('Could not create PDF.'))}>Pro forma PDF ↓</button>}
   {billed&&o.payment&&<a target="_blank" rel="noopener noreferrer" href={o.payment}>Pay {rupees(o.total-o.paid)} via Razorpay ↗</a>}
  </div>
  {message&&<p role="status">{message}</p>}
 </div>
}
export function Centre({user,dialog,updates}:{user:User|null;dialog:React.RefObject<HTMLDialogElement|null>;updates:{ref:string;stage:string}[]|null}){
 const [data,set]=useState<Data>({orders:[],addresses:[]});
 const [error,warn]=useState('');
 const [screen,view]=useState<Screen|null>(null);
 const [order,setOrder]=useState<Order|null>(null);
 const [retry,refresh]=useState(0);
 const current=useRef(user);current.current=user;
 useEffect(()=>{
  const listener=(e:Event)=>{setOrder(null);warn('');view((e as CustomEvent<Screen>).detail)};
  window.addEventListener('inkbyte:screen',listener);
  window.dispatchEvent(new Event('inkbyte:locate'));
  return ()=>window.removeEventListener('inkbyte:screen',listener);
 },[]);
 useEffect(()=>{set({orders:[],addresses:[]});warn('');setOrder(null)},[user]);
 useEffect(()=>{
  let live=true;
  const load=()=>{
   if(user)office<Data>('account',user).then(v=>{if(live)set(v)}).catch(()=>{if(live)warn('Order history unavailable. Refresh to retry.')});
   const r=screen?.draft;
   if(r?.sent&&r.ticket)office<Order>('receipt',user,{ref:r.reference,ticket:r.ticket}).then(v=>{if(live){setOrder(v);warn('')}}).catch(()=>{if(live){setOrder(null);warn('Tracking unavailable. Keep your reference.')}});
  };
  load();
  const open=dialog.current;
  const onOpen=()=>{if(open?.open)load()};
  open?.addEventListener('toggle',onOpen);
  return ()=>{live=false;open?.removeEventListener('toggle',onOpen)};
 },[user,updates,screen,retry,dialog]);
 async function change(payload:unknown){
  try{const result=await office<Pick<Data,'addresses'>>('address',user,payload);
   if(current.current===user){set(d=>({...d,addresses:result.addresses}));warn('Address book updated.')}}
  catch(e){if(current.current===user)warn(e instanceof Error?e.message:'Please retry.')}
 }
 function fill(row:Contact){
  const form=document.querySelector<HTMLFormElement>('#checkout-form');
  if(!form)return;
  form.querySelector<HTMLInputElement>('[name=deliveryMode][value=address]')?.click();
  for(const [key,value] of Object.entries(row)){
   const input=form.elements.namedItem(key);
   if(input instanceof HTMLInputElement||input instanceof HTMLSelectElement)input.value=value;
  }
 }
 const r=screen?.draft;
 const previous=updates?.filter(u=>!data.orders.some(o=>o.ref===u.ref))||[];
 return <>
 {user&&dialog.current&&createPortal(<div className="ib-account-orders">
  <h3>My orders <button type="button" onClick={()=>refresh(x=>x+1)}>Refresh</button></h3>
  {data.orders.map(o=><details key={o.ref}><summary>{o.ref} · {o.quote?'Quotation':o.stage}</summary><OrderView user={user} order={o}/></details>)}
  {previous.map(o=><p key={o.ref}>{o.ref} · {o.stage==='Enquiry'?'Received':o.stage}</p>)}
  {!data.orders.length&&!previous.length&&<p>No recent account orders.</p>}
  <details><summary>Saved addresses ({data.addresses.length})</summary>
   {data.addresses.map(a=><p key={a.id}>{a.name} · {a.address}, {a.locality}, {a.city} {a.postcode} <button onClick={()=>change({remove:a.id})}>Remove</button></p>)}
   {!data.addresses.length&&<p>Save a delivery address at checkout.</p>}
  </details>
  {error&&<small role="status">{error}</small>}
 </div>,dialog.current.querySelector('#ib-account-orders')||dialog.current)}
 {screen?.node&&createPortal(<div className="ib-live-order">
  {screen.kind==='checkout'&&user&&<>
   {data.addresses.length>0&&<label>Saved address<select defaultValue="" onChange={e=>{const a=data.addresses.find(x=>x.id===e.target.value);if(a)fill(a)}}>
     <option value="">Choose an address</option>{data.addresses.map(a=><option key={a.id} value={a.id}>{a.address} · {a.city} {a.postcode}</option>)}
   </select></label>}
   <button type="button" onClick={()=>{const form=document.querySelector<HTMLFormElement>('#checkout-form');if(form)void change({address:Object.fromEntries(new FormData(form))})}}>Save this address</button>
  </>}
  {r?.sent&&r.ticket&&<>
    {order&&order.ref===r.reference&&<OrderView key={order.ref} order={order} user={user} ticket={r.ticket} files={screen.files}/>}
    <button onClick={()=>refresh(x=>x+1)}>Refresh order status</button>
    {r.mail==='failed'&&<small>Email unavailable. Save this receipt.</small>}
  </>}
  {error&&<small role="status">{error}</small>}
 </div>,screen.node)}
 </>
}
