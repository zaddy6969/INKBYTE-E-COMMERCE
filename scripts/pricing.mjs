// Package only the storefront's pure price functions. Fail the build if a boundary moves.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {transform} from 'esbuild';
export async function buildPricing(){
 const [cards,app]=await Promise.all(['cards','app'].map(f=>readFile('dist/'+f+'.js','utf8')));
 function part(source,start,stop){
  const a=source.indexOf(start),b=source.indexOf(stop,a);
  if(a<0||b<=a)throw Error('Missing price source '+start);
  return source.slice(a,b);
 }
 const code=`
 export function prices(data,products,cart=[]){
 const window={INKBYTE:data}, product=id=>products.find(p=>p.id===id);
 ${part(cards,'function printDiscountPaise(','function cardSelect(')}
 ${part(app,'const startingPrice=','function flyerPicker(')}
 ${part(app,'const cleanQuantity=','function quantityUnit(')}
 ${part(app,'function cartPrices()','function rangeLabel(')}
 function options(p){
  const choices=new Map(),profile=cardProfile(p.cardType);
  for(const material of profile?[profile.material]:['lykam','art','app'])
   for(const finish of profile?.finishes||['straight','round','silky','linen','velvet','matte'])
    for(const side of ['front','both']){
     const c=normaliseCard({material,finish,side},p.cardType);
     choices.set(variantKey(c),[CARD_MATERIALS[c.material],CARD_FINISHES[c.finish],c.side==='both'?'Both sides':'Front'].join(' · '));
    }
  return Array.from(choices,([value,label])=>({value,label}));
 }
 function sample(p,variant){
  if(p.cardType){
   const [material,finish,side]=variant.split('/');
   return CARD_QUANTITIES.map(n=>({n,rate:(cardPrice({material,finish,side,quantity:n},1,p)?.grossPaise||0)/100}));
  }
  const quantities=p.category==='flyers'?Array.from({length:10},(_,i)=>(i+1)*100)
    :p.packSize?[...new Set([1,...[200,300,400,500].map(n=>Math.ceil(n/p.packSize))])]:[p.bulkMin||1];
  return quantities.filter(n=>n>=(p.quantityOptions?.min||1)&&n<=(p.quantityOptions?.max||10000))
   .map(n=>({n,rate:p.price==null?0:unitPrice(p,null,n)}));
 }
 return {cartPrices,startingPrice,normaliseCard,options,cardQuantity,sample};
 }`;
 await mkdir('generated',{recursive:true});
 await writeFile('generated/pricing.js',(await transform(code,{format:'esm',target:'es2020'})).code);
 await writeFile('generated/pricing.d.ts',`export declare function prices(data: unknown,products:unknown[],cart?:unknown[]):{
  cartPrices():{total:number;partial:boolean};
  startingPrice(p:unknown):number|null;
  options(p:unknown):{value:string;label:string}[];
  cardQuantity(n:number):number;
  sample(p:unknown,variant:string):{n:number;rate:number}[];
  normaliseCard(c:unknown,type:unknown):Record<string,unknown>;
 };`);
}
