import {active,istDay,type Entry,type Person} from './model';

export const quoteStages=['Draft','Sent','Accepted','Declined'] as const;
export type Quotation={stage:typeof quoteStages[number];amount:number;validUntil:string;sharedAt?:number};
export type Lead={
  quote?:Quotation;
  followUp?:string;
  repeat?:string;
  nextStep?:string;
  costing?:{cost:number;tax:number};
};
export function offset(day:string,days:number){
  return new Date(Date.parse(day+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
}

export function quoteStatus(r:Entry,today:string){
  const q=r.lead?.quote;
  if(!q)return '';
  if(r.stage==='Cancelled')return 'Closed';
  if(active(r))return 'Converted';
  return q.validUntil && q.validUntil<today && (q.stage==='Draft'||q.stage==='Sent')?'Expired':q.stage;
}
export function canShareQuote(r:Entry,today:string){
  const q=r.lead?.quote;
  return !!(r.uid||r.receiptProof)&&!r.deletedAt&&!r.confirmed&&r.stage==='Enquiry'&&
    !!q&&(q.stage==='Sent'||q.stage==='Accepted')&&(!q.validUntil||q.validUntil>=today);
}
export function expiring(r:Entry,today:string){
  const q=r.lead?.quote;
  return !!q?.validUntil&&!r.deletedAt&&quoteStatus(r,today)==='Sent'&&q.validUntil<=offset(today,3);
}
// Keep only the saved public fields. An expired quote remains identifiable as expired.
export function receiptQuote(r:Entry){
  const q=r.lead?.quote;
  if(!q?.sharedAt||r.confirmed||r.stage!=='Enquiry'||(q.stage!=='Sent'&&q.stage!=='Accepted'))return;
  return {amount:q.amount,validUntil:q.validUntil,sharedAt:q.sharedAt,accepted:q.stage==='Accepted'};
}
export function reminder(r:Entry){
  if(r.deletedAt||r.stage==='Cancelled')return;
  const repeat=active(r);
  const date=repeat?r.lead?.repeat:r.lead?.followUp;
  if(date)return {date,kind:repeat?'Repeat order':'Follow-up'};
}
export function dueToday(r:Entry,today:string){
  const task=reminder(r);
  return !!task&&task.date<=today;
}
export function profit(r:Entry){
  const c=r.lead?.costing;
  return active(r)&&c ? r.total-c.tax-c.cost : null;
}
export function sales(rows:Entry[],start='',end=''){
  // A soft delete hides an order, but does not reverse a real sale.
  const orders=rows.filter(r=>active(r)&&(!start||istDay(r.confirmed)>=start)&&(!end||istDay(r.confirmed)<=end))
    .sort((a,b)=>b.confirmed-a.confirmed);
  let total=0,paid=0,cost=0,tax=0,covered=0,count=0;
  for(const r of orders){
    total+=r.total; paid+=r.paid;
    if(r.lead?.costing){
      count++;covered+=r.total;
      cost+=r.lead.costing.cost;tax+=r.lead.costing.tax;
    }
  }
  const net=covered-tax;
  return {orders,total,paid,outstanding:total-paid,cost,tax,net,count,missing:orders.length-count,
    profit:count?net-cost:null,margin:net?100*(net-cost)/net:null};
}

function phoneKey(phone:string){
  const digits=phone.replace(/\D/g,'');
  return /^(?:91|0)?[6-9]\d{9}$/.test(digits)?digits.slice(-10):digits;
}
// Private owner view only. Keep different accounts separate even on a shared phone.
export function customerDirectory(entries:Entry[],people:Person[]){
  const owners=new Map<string,Set<string>>();
  for(const r of entries){
    if(!r.uid)continue;
    const phone=phoneKey(r.contact.phone);
    if(!owners.has(phone))owners.set(phone,new Set());
    owners.get(phone)!.add(r.uid);
  }
  const profiles=new Map<string,{p:Person;history:Entry[]}>();
  for(const p of people)profiles.set(p.uid,{p,history:[]});
  for(const r of [...entries].sort((a,b)=>b.created-a.created)){
    const phone=phoneKey(r.contact.phone);
    const linked=owners.get(phone);
    const uid=r.uid || (linked?.size===1?[...linked][0]:'guest:'+phone);
    if(!profiles.has(uid))profiles.set(uid,{p:{uid,email:r.contact.email||'',registered:0,logins:[]},history:[]});
    profiles.get(uid)!.history.push(r);
  }
  return [...profiles.values()].map(({p,history})=>({
    p,history,buyer:history[0]?.contact,bought:history.filter(active),
  })).sort((a,b)=>Math.max(b.history[0]?.created||0,b.p.logins[0]||0)-Math.max(a.history[0]?.created||0,a.p.logins[0]||0));
}
