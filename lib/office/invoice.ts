import { type Entry, rupees, when } from './model';
type Items=Pick<Entry['items'][number],'name'|'code'|'units'>[];
type Order=Pick<Entry,'ref'|'confirmed'|'total'|'paid'|'discount'|'coupon'>&{items:Items};
type Quote=NonNullable<ReturnType<typeof import('./leads').receiptQuote>>;
let library:Promise<any>|undefined;
function load(){
 if(!library)library=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='/assets/vendor/pdf-lib.min.js';
  script.onload=()=>resolve((window as any).PDFLib);
  script.onerror=()=>{library=undefined;reject(Error('PDF library unavailable'))};
  document.head.append(script);
 });
 return library;
}
export function invoice(r:Order){
 return documentPdf(r);
}
export function quotationPdf(ref:string,items:Items,quote:Quote){
 return documentPdf({ref,items,confirmed:0,total:0,paid:0},quote);
}
async function documentPdf(r:Order,quote?:Quote){
 const {PDFDocument}=await load();
 const pdf=await PDFDocument.create();
 pdf.setTitle('Inkbyte '+(quote?'quotation ':'pro forma invoice ')+r.ref);
 const canvas=document.createElement('canvas');
 canvas.width=1190;canvas.height=1684;
 const ctx=canvas.getContext('2d')!;
 ctx.scale(2,2);
 let y=0,page=1;
 function text(s:string,x:number,top:number,size=11,bold=false,right=false,width=500){
  ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';
  ctx.fillStyle='#122f4d';ctx.textAlign=right?'right':'left';ctx.fillText(s,x,top,width);
 }
 function start(){
  ctx.fillStyle='white';ctx.fillRect(0,0,595,842);
  text('INKBYTE',40,56,22,true);text(quote?'QUOTATION':'PRO FORMA INVOICE',555,56,14,true,true);
  text('Peenya, Bengaluru  •  support@inkbyte.co  •  +91 96067 96764',40,80,10);
  text(quote?r.ref:'PF-'+r.ref.replace('IB-QUOTE-',''),40,123,13,true);
  text(when(quote?.sharedAt||r.confirmed)+' IST',555,123,11,false,true);
  ctx.fillStyle='#eaf2f9';ctx.fillRect(40,145,515,30);
  text('PRODUCT',50,165,10,true);text('PIECES',545,165,10,true,true);
  y=201;
 }
 async function flush(){
  text(quote?'Quotation only. Confirm availability and delivery with Inkbyte before ordering.':'For order confirmation only. This is not a tax invoice or proof of payment.',40,804,10);
  text(String(page++),555,804,10,false,true);
  const img=await pdf.embedPng(canvas.toDataURL('image/png'));
  pdf.addPage([595,842]).drawImage(img,{x:0,y:0,width:595,height:842});
 }
 start();
 for(const item of r.items){
  if(y>745){await flush();start()}
  text(item.code+'  ·  '+item.name,50,y,11,false,false,420);
  text(String(item.units),545,y,11,true,true);y+=26;
 }
 if(y>625){await flush();start()}
 if(quote){
  if(!r.items.length){text('Custom request · '+r.ref,50,y);y+=26}
  ctx.fillStyle='#fff2cf';ctx.fillRect(40,y-8,515,46);
  text('Quoted total',50,y+21,14,true);text(rupees(quote.amount),545,y+21,16,true,true);
  if(quote.validUntil)text('Valid through '+quote.validUntil+' (India time)',50,y+68,11,true);
 }else{
 if(r.coupon){text('Coupon applied to original estimate · '+r.coupon,50,y+6,10);y+=22}
 for(const [label,amount] of [['Agreed total',r.total],['Received',r.paid],['Balance due',r.total-r.paid]] as const){
  y+=30;text(label,50,y,13,true);text(rupees(amount),545,y,13,true,true);
 }
 }
 await flush();
 const url=URL.createObjectURL(new Blob([await pdf.save()],{type:'application/pdf'}));
 const a=document.createElement('a');a.href=url;a.download=(quote?'Inkbyte-Quotation-':'Inkbyte-ProForma-')+r.ref+'.pdf';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
