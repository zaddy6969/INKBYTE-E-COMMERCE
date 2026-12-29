import {prices} from '@/generated/pricing';
import {catalogue, type Product} from '../catalogue';
import {check, Invalid, type Input} from './records';

// Rebuild the estimate from the active catalogue, including the exact print
// configuration. Only compare against the customer's figure to detect drift.
export function recalculate(data: Input, products: Product[]) {
  const lines=data.items;
  check(Array.isArray(lines) && lines.length<=100);
  if(!lines.length)return;
  const engine=prices(catalogue,products,lines);
  for(const line of lines){
    const p=products.find(p=>p.id===line?.id);
    if(!p || (line.revision??0)!==(p.revision||0))throw new Invalid('Review the updated catalogue.',409);
    const range=p.quantityOptions;
    check(Number.isSafeInteger(line.qty)&&line.qty>=(range?.min??p.bulkMin??1)&&line.qty<=(range?.max??10000),'Check the selected quantity.');
    if(p.category==='flyers')check([120,200,300].includes(line.gsm),'Choose a paper weight again.');
    if(p.sizePrices)check(typeof line.size==='string'&&Object.hasOwn(p.sizePrices,line.size),'Choose a size again.');
    if(p.cardType){
      const c=engine.normaliseCard(line.card,p.cardType);
      check(line.card && line.batch===c.quantity && Object.keys(c).every(k=>c[k]===line.card[k]),'Review the card options.');
    }else check(!line.card&&line.batch==null);
  }
  const {partial,total}=engine.cartPrices();
  const amount=Math.round(total*100);
  check(Number.isSafeInteger(amount)&&amount>=0,'Review the order total.');
  if(amount!==(data.estimate??0))throw new Invalid('Prices changed. Review your cart before submitting.',409);
  data.estimate=amount;
  if(partial)data.source='Store';
}
