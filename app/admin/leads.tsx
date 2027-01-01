'use client';
import {useState,useEffect, type FormEvent} from 'react';
import {AlarmClock,ArrowRight,ChevronRight,Download,Repeat2,Check,CalendarClock} from 'lucide-react';
import {active,istDay,orderId,rupees,statusLabel,when,type Entry} from '@/lib/office/model';
import {canShareQuote,expiring,dueToday,offset,profit,quoteStages,quoteStatus,reminder,sales} from '@/lib/office/leads';

type ReportProps={rows:Entry[];today:string;open:(r:Entry)=>void;csv:(name:string,rows:(string|number)[][])=>void};
function nice(day:string){
  return new Date(day+'T12:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
}
function timing(date:string,today:string){
  return date<today?'Overdue · '+nice(date):date===today?'Today':date===offset(today,1)?'Tomorrow':nice(date);
}
function matches(r:Entry,q:string){
  const c=r.contact;
  return [r.ref,orderId(r),c.name,c.phone,c.company,c.email,c.interest,c.message,r.source,r.lead?.nextStep,
    ...r.items.map(i=>i.code+' '+i.name)].join(' ').toLowerCase().includes(q.trim().toLowerCase());
}
const subject=(r:Entry)=>r.items[0]?.name||r.contact.interest||r.contact.message||r.source;
export function ReminderAlert({rows,today,show}:{rows:Entry[];today:string;show?:()=>void}){
  const due=rows.filter(r=>dueToday(r,today));
  const late=due.filter(r=>reminder(r)!.date<today).length;
  const token=due.map(r=>r.ref+reminder(r)!.date).sort().join(',');
  useEffect(()=>{
    if(!token)return;
    try{
      if(localStorage.getItem('ib-alerts')!=='on'||!('Notification' in window)||Notification.permission!=='granted')return;
      const key='ib-reminders-'+today;
      if(sessionStorage.getItem(key)===token)return;
      const n=new Notification('Inkbyte reminders',{body:due.length+' due · '+late+' overdue',tag:'ib-reminders'});
      n.onclick=()=>window.focus();
      sessionStorage.setItem(key,token);
    }catch{/* The in-app alert works without notification permission. */}
  },[token,today]);
  if(!due.length||!show)return null;
  return <button className="crm-notice" onClick={show}>
    <AlarmClock/><span>{due.length} reminder{due.length===1?'':'s'} due{late?' · '+late+' overdue':''}</span>
    <strong>View tasks</strong><ArrowRight/>
  </button>;
}

export function Leads({rows,today,open,csv,tab,setTab}:ReportProps&{tab:string;setTab:(s:string)=>void}){
  const [q,search]=useState(''),[stage,setStage]=useState('');
  const groups:Record<string,Entry[]>={
    Open:rows.filter(r=>r.stage==='Enquiry'&&quoteStatus(r,today)!=='Declined'),
    'Due now':rows.filter(r=>dueToday(r,today)),
    'Follow-ups':rows.filter(r=>reminder(r)?.kind==='Follow-up'),
    Quotes:rows.filter(r=>r.lead?.quote),
    'Expiring soon':rows.filter(r=>expiring(r,today)),
    'Repeat orders':rows.filter(r=>reminder(r)?.kind==='Repeat order'),
    All:rows,
  };
  const list=(groups[tab]||rows).filter(r=>matches(r,q)&&(!stage||quoteStatus(r,today)===stage))
    .sort((a,b)=>tab==='Expiring soon'?a.lead!.quote!.validUntil.localeCompare(b.lead!.quote!.validUntil):
      (reminder(a)?.date||'z').localeCompare(reminder(b)?.date||'z')||b.created-a.created);
  const pipeline=groups.Open.reduce((sum,r)=>sum+(['Sent','Accepted'].includes(quoteStatus(r,today))?r.lead!.quote!.amount:0),0);
  function download(){
    csv('Leads',[
      ['Reference','Customer','Company','Phone','Email','Source','Status','Quote status','Quote INR','Valid through','Reminder','Due IST','Next step'],
      ...list.map(r=>[r.ref,r.contact.name,r.contact.company||'',r.contact.phone,r.contact.email||'',r.source,statusLabel(r),
        quoteStatus(r,today),r.lead?.quote?r.lead.quote.amount/100:'',r.lead?.quote?.validUntil||'',reminder(r)?.kind||'',reminder(r)?.date||'',r.lead?.nextStep||''])
    ]);
  }
  return <section className="crm-board">
    <div className="crm-title"><div><span>Open quotations</span><strong>{rupees(pipeline)}</strong></div>
      <small>Sent or accepted · awaiting order confirmation</small></div>
    <div className="crm-tabs">{Object.entries(groups).map(([key,group])=>
      <button key={key} aria-pressed={tab===key} onClick={()=>{setTab(key);setStage('')}}>{key} <b>{group.length}</b></button>)}</div>
    {tab==='Expiring soon'&&<small>Sent quotations valid through today or the next three days, in India time.</small>}
    <div className="crm-bar">
      <input type="search" aria-label="Search leads" placeholder="Search customer, phone, product or reference" value={q} onChange={e=>search(e.target.value)}/>
      {tab==='Quotes'&&<select aria-label="Quote status filter" value={stage} onChange={e=>setStage(e.target.value)}>
        <option value="">All quote statuses</option>{[...quoteStages,'Expired','Converted','Closed'].map(s=><option key={s}>{s}</option>)}
      </select>}
      <button className="ib-btn" onClick={download}><Download/>Export CSV</button>
    </div>
    <div className="crm-list">
      {!list.length&&<p className="ib-blank">{q||stage?'No matching records':tab==='Open'?'New website and manual enquiries appear here.':'No records in this view.'}</p>}
      {list.map(r=>{
        const task=reminder(r),quote=r.lead?.quote;
        return <button className="crm-row" key={r.ref} onClick={()=>open(r)}>
          <span><b>{r.contact.name}</b><small>{r.contact.company||r.contact.phone} · {r.source}</small></span>
          <span><b>{subject(r)}</b><small>{r.confirmed?orderId(r):r.ref}</small></span>
          <span><b>{quote?rupees(quote.amount):r.confirmed?rupees(r.total):r.estimate?rupees(r.estimate):'Unquoted'}</b>
            <small>{quote?quoteStatus(r,today)+(quote.sharedAt&&!r.confirmed&&r.stage==='Enquiry'?' · On receipt':''):r.estimate&&!r.confirmed?'Estimate':statusLabel(r)}</small></span>
          <span className={task&&task.date<=today?'crm-due':''}>
            {(tab==='Expiring soon'||tab==='Quotes')&&quote?.validUntil&&r.stage==='Enquiry'?<>
              <b>Valid through {nice(quote.validUntil)}</b>
              <small>{task?task.kind+' · '+timing(task.date,today):r.contact.phone}</small>
            </>:<>
              <b>{task?timing(task.date,today):statusLabel(r)}</b>
              <small>{task?(r.lead?.nextStep||task.kind):nice(istDay(r.created))}</small>
            </>}
          </span><ChevronRight/>
        </button>;
      })}
    </div>
  </section>;
}

export function Sales({rows,today,open,csv}:ReportProps){
  const [range,select]=useState('This month'),[from,setFrom]=useState(today.slice(0,8)+'01'),[to,setTo]=useState(today);
  const [filter,filterBy]=useState<'all'|'missing'|'unpaid'>('all');
  const start=range==='This month'?today.slice(0,8)+'01':range==='Last 30 days'?offset(today,-29):range==='Today'?today:range==='Custom'?from:'';
  const end=range==='Custom'?to:today;
  const invalid=!!start&&!!end&&end<start;
  const result=sales(rows,start,end),{orders,count,net,total,paid,cost,margin}=result;
  const display=orders.filter(r=>filter==='missing'?!r.lead?.costing:filter==='unpaid'?r.paid<r.total:true);
  function download(){
    csv('Sales',[
      ['Order','Confirmed IST','Customer','Stage','Total INR','Paid INR','Balance INR','Included tax INR','Cost INR','Gross profit INR'],
      ...display.map(r=>{
        const c=r.lead?.costing;
        return [orderId(r),when(r.confirmed),r.contact.name,statusLabel(r),r.total/100,r.paid/100,(r.total-r.paid)/100,
          c?c.tax/100:'',c?c.cost/100:'',c?profit(r)!/100:''];
      }),
    ]);
  }
  return <section className="crm-board">
    <div className="crm-bar">
      <select value={range} aria-label="Sales period" onChange={e=>select(e.target.value)}>
        {['Today','This month','Last 30 days','All time','Custom'].map(v=><option key={v}>{v}</option>)}
      </select>
      {range==='Custom'&&<><label>From <input aria-label="From" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label>To <input aria-label="To" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></>}
      <button className="ib-btn" disabled={!display.length||invalid} onClick={download}><Download/>Export CSV</button>
    </div>
    {invalid?<p role="alert">Choose an end date on or after the start date.</p>:<>
    <div className="crm-numbers">
      {[['Confirmed sales',rupees(total),orders.length+' orders incl. tax'],['Received',rupees(paid),'Payments to date'],
        ['Outstanding',rupees(result.outstanding),'Balance due'],['Gross profit',result.profit===null?'—':rupees(result.profit),
          count+' of '+orders.length+' orders costed']].map(([label,value,hint])=>
          <div key={label}><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>)}
    </div>
    <div className="crm-summary">
      <h2>Profit breakdown</h2>
      <div className="crm-bar"><span>Sales excluding tax <b>{count?rupees(net):'—'}</b></span>
      <span>Direct costs <b>{count?rupees(cost):'—'}</b></span>
      <span>Gross margin <b>{margin===null?'—':margin.toFixed(1)+'%'}</b></span></div>
      <small>Only orders with recorded cost and tax contribute to gross profit. Sales use confirmation dates in IST and include hidden sales. Cancelled orders are excluded.</small>
    </div>
    <div className="crm-bar"><h2>Sales by order</h2>
      <button className="ib-btn" aria-pressed={filter==='unpaid'} onClick={()=>filterBy(filter==='unpaid'?'all':'unpaid')}>Balance due ({orders.filter(r=>r.paid<r.total).length})</button>
      <button className="ib-btn" aria-pressed={filter==='missing'} onClick={()=>filterBy(filter==='missing'?'all':'missing')}>Missing costs ({result.missing})</button></div>
    <div className="crm-list">{!display.length&&<p className="ib-blank">{filter==='unpaid'?'No outstanding balances in this period.':filter==='missing'?'No missing costs in this period.':'No confirmed sales for these dates.'}</p>}
      {display.map(r=><button className="crm-row" key={r.ref} onClick={()=>open(r)}>
        <span><b>{r.contact.name}</b><small>{orderId(r)}{r.deletedAt?' · Hidden':''}</small></span>
        <span>{nice(istDay(r.confirmed))}<small>{r.stage}</small></span>
        <span><b>{rupees(r.total)}</b><small>Sale incl. tax</small></span>
        {filter==='unpaid'?<span className="crm-due"><b>{rupees(r.total-r.paid)}</b><small>Balance due</small></span>:
          <span><b>{r.lead?.costing?rupees(profit(r)!):r.deletedAt?'Restore to edit':'Add cost'}</b><small>Gross profit</small></span>}
        <ChevronRight/>
      </button>)}
    </div>
    </>}
  </section>;
}

function formData(e:FormEvent<HTMLFormElement>){e.preventDefault();return new FormData(e.currentTarget)}
const paise=(d:FormData,k:string)=>Math.round(Number(d.get(k))*100);
type EditProps={r:Entry;today:string;busy:boolean;save:(action:string,data:unknown)=>Promise<void>};
export function LeadTools({r,busy,save,today}:EditProps){
  const task=reminder(r),q=r.lead?.quote,c=r.lead?.costing;
  const [date,setDate]=useState(task?.date||'');
  const [editing,edit]=useState(false);
  const confirmed=active(r);
  if(r.deletedAt||r.stage==='Cancelled')return null;
  const update=(mode:string,fields:Record<string,unknown>={})=>void save('lead',{ref:r.ref,version:r.version,mode,...fields});
  return <section className="crm-tools">
    {!confirmed?<details open={!!q}>
      <summary>Quotation {q&&<span>{quoteStatus(r,today)} · {rupees(q.amount)}</span>}</summary>
      {q&&<div className="crm-share">
        <small role="status">{q.sharedAt?'On customer receipt · '+when(q.sharedAt):
          !r.uid&&!r.receiptProof?'No linked receipt. Use Print quotation to save a PDF.':
          canShareQuote(r,today)?'Private until you show it on the customer’s receipt.':
          'Only current Sent or Accepted quotes can appear on a receipt.'}</small>
        {(q.sharedAt||canShareQuote(r,today))&&<>
          <button type="button" className="ib-btn" disabled={busy||(!q.sharedAt&&editing)}
            onClick={()=>update(q.sharedAt?'withdrawQuote':'publishQuote')}>
            {q.sharedAt?'Remove from receipt':'Show on customer receipt'}
          </button>
          <small>{editing?'Save your changes before sharing.':'The customer can see the quoted total and validity. No message is sent.'}</small>
        </>}
      </div>}
      <form className="ib-form" onChange={()=>edit(true)} onSubmit={e=>{
        const d=formData(e);update('quote',{amount:paise(d,'amount'),stage:d.get('stage'),validUntil:d.get('validUntil')});
      }}>
        <div className="ib-pair">
          <label>Quoted total (₹)<input name="amount" type="number" min=".01" max="10000000" step=".01" required defaultValue={q?q.amount/100:r.estimate?r.estimate/100:''}/></label>
          <label>Quote status<select name="stage" defaultValue={q?.stage||'Draft'}>{quoteStages.map(s=><option key={s}>{s}</option>)}</select></label>
        </div>
        <label>Valid through (optional)<input name="validUntil" type="date" defaultValue={q?.validUntil}/></label>
        <small>{q?.sharedAt?'Saving revisions removes the previous quote from the receipt. Share the revised quote when ready.':'Save before printing. Confirm the order separately after agreement.'}</small>
        <button className="ib-btn primary" disabled={busy}>Save quotation</button>
      </form>
    </details>:<details>
      <summary>Order costs {c&&<span>Profit {rupees(profit(r)!)}</span>}</summary>
      <form className="ib-form" onSubmit={e=>{
        const d=formData(e);update('cost',{cost:paise(d,'cost'),tax:paise(d,'tax')});
      }}>
        <div className="ib-pair">
          <label>Direct cost (₹)<input type="number" name="cost" required min="0" step=".01" max="10000000" defaultValue={c?c.cost/100:''}/></label>
          <label>Tax in sale (₹)<input type="number" name="tax" required min="0" step=".01" max={r.total/100} defaultValue={c?c.tax/100:''}/></label>
        </div>
        <small>Include production, packing and delivery costs. Enter the actual tax included in the final sale, or 0 if none.</small>
        <button className="ib-btn primary" disabled={busy}>Save costs</button>
        {c&&<button type="button" className="ib-btn" disabled={busy} onClick={()=>update('clearCost')}>Clear costs</button>}
      </form>
    </details>}
    <details open={!!task}>
      <summary>{confirmed?<Repeat2/>:<CalendarClock/>}{confirmed?'Repeat-order reminder':'Follow-up reminder'}
        {task&&<span className={task.date<=today?'crm-due':''}>{timing(task.date,today)}</span>}</summary>
      <form className="ib-form" onSubmit={e=>{
        const d=formData(e);update('schedule',{date,nextStep:d.get('nextStep')});
      }}>
        <label>Reminder date (IST)<input name="date" type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
        <div className="crm-chips">{(confirmed?[30,60,90]:[0,1,3,7]).map(days=>
          <button type="button" key={days} onClick={()=>setDate(offset(today,days))}>{days===0?'Today':days===1?'Tomorrow':'In '+days+' days'}</button>)}</div>
        <label>Next step<input name="nextStep" maxLength={300} defaultValue={r.lead?.nextStep} placeholder={confirmed?'Check whether they need a refill':'Call about the quotation'}/></label>
        <small>Private reminder for the store team. No customer message is sent.</small>
        <button className="ib-btn primary" disabled={busy}>{task?'Update reminder':'Set reminder'}</button>
        {task&&<div className="crm-chips"><button type="button" disabled={busy} onClick={()=>update('done')}><Check/>Mark done</button>
          <button type="button" disabled={busy} onClick={()=>update('dismiss')}>Remove reminder</button></div>}
      </form>
    </details>
  </section>;
}
export function Purchases({rows,open}:{rows:Entry[];open:(r:Entry)=>void}){
  const s=sales(rows);
  return <div className="crm-history">
    <h3>Purchase history</h3>
    <p>{s.orders.length} confirmed · {rupees(s.total)} total · {rupees(s.outstanding)} outstanding</p>
    {s.orders.map(r=><button key={r.ref} className="ib-jump" onClick={()=>open(r)}>
      <span>{subject(r)}<small>{orderId(r)} · {when(r.confirmed)}{r.deletedAt?' · Hidden':''}</small></span>
      <b>{rupees(r.total)}<small>{statusLabel(r)}</small></b><ChevronRight/></button>)}
  </div>;
}
