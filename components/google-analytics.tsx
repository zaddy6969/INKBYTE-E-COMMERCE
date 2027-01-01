'use client';
import { useEffect, useState } from 'react';

declare global {
  interface Window { dataLayer?: unknown[]; inkbyteAnalyticsId?: string }
}
const preference = 'inkbyte:analytics-choice';
type Metric = {name:string;code?:string};
const events = new Map([
  ['Product viewed','view_item'],['Product added','add_to_cart'],['Hamper added','add_to_cart'],
  ['Quote started','begin_checkout'],['WhatsApp opened','whatsapp_click'],
  ['Order submitted','order_submitted'],['Enquiry submitted','generate_lead']
]);

export default function GoogleAnalytics() {
  const [id,setId] = useState('');
  const [choice,setChoice] = useState('');
  const [open,setOpen] = useState(false);
  useEffect(()=>{
    try { setChoice(localStorage.getItem(preference)||'') } catch {}
    const configure=()=>setId(window.inkbyteAnalyticsId||'');
    configure();
    window.addEventListener('inkbyte:analytics',configure);
    return ()=>window.removeEventListener('inkbyte:analytics',configure);
  },[]);
  useEffect(()=>{
    if(!/^G-[A-Z0-9]{6,18}$/.test(id)||choice!=='yes')return;
    const flag = 'ga-disable-'+id;
    Reflect.set(window,flag,false);
    const queue = window.dataLayer ||= [];
    function gtag(...args:unknown[]){void args; queue.push(arguments)}
    // Exclude all query strings, receipts, form fields and customer notes.
    const locationInfo=()=>({
      page_location:location.origin+location.pathname,
      page_referrer:document.referrer?new URL(document.referrer).origin:'',
      page_title:location.pathname,
    });
    gtag('js',new Date());
    gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,...locationInfo()});
    if(!document.getElementById('ib-ga')){
      const tag=document.createElement('script');
      tag.src='https://www.googletagmanager.com/gtag/js?id='+id;
      tag.id='ib-ga';tag.async=true;document.head.appendChild(tag);
    }
    let last='';
    function view(){
      const page=locationInfo();
      const route=location.hash.split('?')[0];
      if(['#/checkout','#/cart','#/shop','#/hamper'].includes(route))page.page_location+=route;
      if(last===page.page_location)return;
      last=page.page_location;
      gtag('event','page_view',{...page,send_to:id});
    }
    function report({name,code}:Metric){
      const eventName=events.get(name);
      if(!eventName)return;
      const items=code && /^[A-Za-z0-9_-]{1,60}$/.test(code)?[{item_id:code}]:
        name==='Hamper added'?[{item_name:'Custom hamper'}]:undefined;
      gtag('event',eventName,{send_to:id,...locationInfo(),...(items?{items}:{})});
    }
    const metric=(event:Event)=>report((event as CustomEvent<Metric>).detail);
    view();
    // The initial page renders before the availability request supplies our tag.
    // Only report the item still on screen when analytics actually starts.
    const current=window.INKBYTE?.products.find(p=>'/products/'+p.slug===location.pathname);
    if(current&&!location.hash)report({name:'Product viewed',code:current.productNumber});
    if(location.hash==='#/checkout' && document.getElementById('order-sum'))report({name:'Quote started'});
    window.addEventListener('inkbyte:metric',metric);
    window.addEventListener('hashchange',view);
    return ()=>{
      Reflect.set(window,flag,true);
      window.removeEventListener('inkbyte:metric',metric);
      window.removeEventListener('hashchange',view);
    };
  },[id,choice]);
  if(!id)return null;
  function choose(value:string){
    try{localStorage.setItem(preference,value)}catch{}
    setChoice(value);setOpen(false);
  }
  return <>
    <button type="button" onClick={()=>setOpen(true)}>Analytics preferences</button>
    {(open||!choice)&&<aside role="region" aria-label="Analytics preferences" className="ib-cookie">
      Can we use Google Analytics cookies to understand which products you browse and whether you submit an order?
      <div><button type="button" onClick={()=>choose('no')}>Decline</button>
      <button type="button" onClick={()=>choose('yes')}>Allow analytics</button></div>
    </aside>}
  </>;
}
