import { active, istDay, rupees, type Entry } from './model';
import { canShareQuote, quoteStages, reminder, type Lead, type Quotation } from './leads';
import { check, Invalid, num, str, type Input } from './records';

function day(value:unknown){
  const date=str(value,10);
  if(!date)return '';
  check(/^20\d{2}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&
    new Date(date).toISOString().slice(0,10)===date,'Choose a valid date.');
  return date;
}
export function changeLead(old:Entry,d:Input,at:number):Entry {
  if(d.version!==old.version)throw new Invalid('This record changed. Refresh and try again.',409);
  check(!old.deletedAt&&old.stage!=='Cancelled','This record is closed.');
  const lead:Lead={...old.lead};
  let event='';
  switch(d.mode){
    case 'quote':{
      check(!old.confirmed&&old.stage==='Enquiry','This order is already confirmed.');
      const stage=d.stage as Quotation['stage'];
      const amount=num(d.amount),validUntil=day(d.validUntil);
      check(quoteStages.includes(stage)&&amount>0,'Enter a quotation amount and status.');
      const prev=lead.quote;
      check(!prev||prev.amount!==amount||prev.stage!==stage||prev.validUntil!==validUntil,'No changes to save.');
      lead.quote={stage,amount,validUntil};
      event=(prev?.sharedAt?'Previous quote withdrawn · ':'')+'Quotation · '+stage+' · '+rupees(amount)+(validUntil?' · valid through '+validUntil:'');
      break;
    }
    case 'publishQuote': case 'withdrawQuote':{
      const q=lead.quote;
      check(q&&old.stage==='Enquiry'&&!old.confirmed,'Open an enquiry with a saved quotation.');
      if(d.mode==='publishQuote'){
        check(!q.sharedAt&&canShareQuote(old,istDay(at)),'Choose a current sent or accepted quote with a linked receipt.');
        lead.quote={...q,sharedAt:at};
        event='Quotation shown on customer receipt · '+rupees(q.amount);
      }else{
        check(q.sharedAt,'This quotation is already private.');
        lead.quote={...q,sharedAt:undefined};
        event='Quotation withdrawn from customer receipt';
      }
      break;
    }
    case 'schedule':{
      const repeat=active(old);
      const key=repeat?'repeat':'followUp';
      const date=day(d.date),nextStep=str(d.nextStep,300);
      check(date,'Choose a reminder date.');
      check(lead[key]!==date||lead.nextStep!==nextStep,'No changes to save.');
      lead[key]=date;lead.nextStep=nextStep;
      event=(repeat?'Repeat order':'Follow-up')+' · '+date+(nextStep?' · '+nextStep:'');
      break;
    }
    case 'done': case 'dismiss':{
      const task=reminder(old);
      check(task,'No reminder scheduled.');
      event=task.kind+(d.mode==='done'?' completed':' removed')+' · '+task.date;
      delete lead.followUp;delete lead.repeat;delete lead.nextStep;
      break;
    }
    case 'cost':{
      check(active(old),'Confirm the order before recording costs.');
      const cost=num(d.cost),tax=num(d.tax,old.total);
      check(cost!==lead.costing?.cost||tax!==lead.costing?.tax,'No changes to save.');
      lead.costing={cost,tax};
      event='Direct cost '+rupees(cost)+' · included tax '+rupees(tax);
      break;
    }
    case 'clearCost':
      check(active(old)&&lead.costing);
      delete lead.costing;
      event='Cost and tax cleared';
      break;
    default:throw new Invalid();
  }
  return {...old,lead,version:old.version+1,history:[...old.history,{at,event}]};
}
