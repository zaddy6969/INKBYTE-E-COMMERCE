'use strict';
const {products:PRODUCTS,categories:CATEGORIES,photoSheets:PHOTO_SHEETS}=window.INKBYTE;
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
// Round only for display. Order summaries and documents retain the exact charge.
const wholeRupees=new Intl.NumberFormat('en-IN',{maximumFractionDigits:0});
const rupeesWithPaise=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const money=amount=>amount>0&&amount<0.5?'Under ₹1':'₹'+wholeRupees.format(amount);
const billingMoney=amount=>'₹'+(Number.isInteger(amount)?wholeRupees:rupeesWithPaise).format(amount);
const category=id=>CATEGORIES.find(c=>c.id===id);
const product=id=>PRODUCTS.find(p=>p.id===id);
const guide=p=>p.quoteLabel||'Request price';
const startingPrice=item=>item.cardType?(cardPrice(cardDefault(item),1,item)?.grossPaise/100||null):item.price==null?null:productPaise(item,null,item.quantityOptions?.min||item.bulkMin||1)/100;
const unitPrice=(p,size,quantity=1)=>{
 if(!p.cardType&&p.volumeRates?.length){
  const tier=p.volumeRates.reduce((best,r)=>quantity>=r.from?r:best,null);
  if(tier)return Math.round(tier.paise*(p.category==='flyers'?FLYER_RATES[paperWeight(p.gsm)]:100)/100)/100;
 }
 // Explicit piece rates already include the full quantity discount.
 if(p.unitRatesPaise){
  const {min,step}=p.quantityOptions;
  const q=productQuantity(p,quantity);
  const lower=min+Math.floor((q-min)/step)*step;
  return p.unitRatesPaise[lower]/100;
 }
 if(p.sheetPricing)return sheetRate(p,quantity);
 const rate=p.sizePrices?.[size]??p.price;
 if(rate==null||!['flyers','envelopes'].includes(p.category))return rate;
 // The chosen GSM is already priced. Keep fractional paise until the line total.
 if(p.category==='flyers')return Math.round(rate*100)*flyerRateBps(quantity)/1000000;
 // Envelope quantities are stored as packs.
 const pieces=p.packSize||1;
 const discount=printDiscountPaise(pieces*quantity);
 return (Math.round(rate*100)-discount*pieces)/100;
};
function sheetRate(p,quantity){
 const tiers=p.sheetPricing.tiers;
 return tiers.reduce((rate,tier)=>quantity>=tier.fromQty?tier.price:rate,tiers[0].price);
}
// A flat tier already covers the full run. Never divide it into rounded unit rates.
function productPaise(p,size,quantity){
 if(p.sheetPricing?.mode==='total')return Math.round(sheetRate(p,quantity)*100);
 return linePaise(unitPrice(p,size,quantity),quantity);
}
function quoteSubtotal(x){
 return x.flatRate?x.price:linePaise(x.price,x.qty)/100;
}
function flyerRateBps(quantity){
 const tiers=window.INKBYTE.flyerRateBps;
 return tiers[Math.min(tiers.length-1,Math.floor(quantity/100))];
}
// Rates can contain six decimal places in INR. Round to paise just once per line.
function linePaise(rate,quantity){
 return Math.round(Math.round(rate*1000000)*quantity/10000);
}
function rateText(rate){
 return Number(rate).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:6});
}
const unitMoney=rate=>(Number.isInteger(rate)||rate<0.5?'':'≈')+money(rate);
function sizedProduct(p,size){
 const price=p.sizePrices?.[size]??p.price;
 return price===p.price?p:{...p,price,regularPrice:null};
}
// Multipliers apply to the unit rate in paise before quantity and tax.
const FLYER_RATES={120:100,200:120,300:140};
const paperWeight=value=>Object.hasOwn(FLYER_RATES,value)?Number(value):120;
function flyerVariant(p,weight){
 const gsm=paperWeight(weight);
 const price=p.price==null?null:Math.round(Math.round(p.price*100)*FLYER_RATES[gsm]/100)/100;
 return {...p,gsm,price,regularPrice:null};
}
function flyerPicker(p,compact=false){
 const name=compact?'paper-'+p.id:'product-gsm';
 return `<div class="field paper-picker"><label for="${name}">Paper weight</label><select id="${name}" ${compact?`data-flyer-id="${p.id}" aria-label="Paper weight for ${p.productNumber}"`:'name="gsm"'}>${Object.keys(FLYER_RATES).map(weight=>`<option value="${weight}"${Number(weight)===paperWeight(p.gsm)?' selected':''}>${weight} GSM</option>`).join('')}</select></div>`;
}
function updateFlyerCard(el){
 const p=product(el.dataset.flyerId),card=el.closest('.product-card');
 if(!card||p?.category!=='flyers')return;
 const variant=flyerVariant(p,el.value);
 card.querySelector('.price-guide').innerHTML=displayPrice(variant)+'<small>'+sellingPriceNote(variant)+'</small>';
 card.querySelectorAll('a').forEach(link=>link.href=productHref(p)+'?gsm='+variant.gsm);
}
const productNumber=p=>`<span class="product-number">Product ${esc(p.productNumber)}</span>`;
// Comparison amounts are display-only. Checkout and quotes use selling prices.
function pricePair(total,list=null){
 const regular=list>total&&money(list)!==money(total)?`<s class="regular-price"><span class="sr-only">Regular price </span>${money(list)}</s>`:'';
 return `<span class="price-pair">${regular}<span class="selling-price"><span class="sr-only">Selling price </span>${money(total)}</span></span>`;
}
function linePrice(item,quantity){
 if(item.price==null)return esc(guide(item));
 const total=amount=>linePaise(amount,quantity)/100;
 return pricePair(productPaise(item,null,quantity)/100,item.regularPrice==null?null:total(item.regularPrice));
}
function displayPrice(item,quantity=item.quantityOptions?.min||item.bulkMin||1){
 if(item.cardType){
  const price=startingPrice(item);
  return price==null?'Request price':pricePair(price);
 }
 return linePrice(item,productQuantity(item,quantity));
}
const cleanQuantity=value=>Math.min(10000,Math.max(1,Math.floor(Number(value)||1)));
function productQuantity(p,value){
 if(!p?.quantityOptions)return Math.max(p?.bulkMin||1,cleanQuantity(value));
 const {min,max}=p.quantityOptions;
 // The dropdown step controls presets only. Keep the exact quantity for billing.
 return Math.min(max,Math.max(min,cleanQuantity(value)));
}
function quantityUnit(p){
 return p.sheetPricing?'sheets':p.category==='envelopes'?'envelopes':'flyers';
}
function quantitySelect(p,value,index=null){
 const {min,max,step}=p.quantityOptions,selected=productQuantity(p,value);
 const unit=quantityUnit(p);
 const id=index===null?'product-quantity':`cart-quantity-${index}`;
 const options=Array.from({length:(max-min)/step+1},(_,i)=>min+i*step);
 const manual=!options.includes(selected);
 const other=id+'-manual';
 const choices=options.map(q=>`<option value="${q}"${q===selected?' selected':''}>${q.toLocaleString('en-IN')} ${unit}${p.unitRatesPaise&&index===null?' · '+unitMoney(unitPrice(p,null,q))+' each':''}</option>`);
 const title=index===null?'Quantity ('+unit+')':'Quantity';
 const field=index===null?'name="quantity"':`data-cart-quantity="${index}"`;
 return `<div class="field quantity-select">
  <label for="${id}">${title}</label>
  <select id="${id}" ${field} aria-label="Quantity for ${esc(p.name)}">
   <option value="custom"${manual?' selected':''}>Enter custom quantity</option>${choices.join('')}
  </select>
  <div class="manual-count"${manual?'':' hidden'}>
   <label for="${other}">${min}–${max.toLocaleString('en-IN')} ${unit}</label>
   <input id="${other}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" required
    ${index===null?'name="customQuantity"':`data-manual-cart="${index}"`} aria-label="Custom quantity for ${esc(p.name)}" value="${selected}"${manual?'':' disabled'}>
  </div>
 </div>`;
}
function setManualQuantity(select,quantity){
 const box=select.parentElement.querySelector('.manual-count');
 const input=box.querySelector('input');
 const manual=select.value==='custom';
 box.hidden=input.disabled=!manual;
 if(quantity!=null)input.value=quantity;
 if(!manual)input.value=select.value;
 else if(quantity==null){input.focus();input.select()}
}
function selectedQuantity(fields){
 return fields.get('quantity')==='custom'?fields.get('customQuantity'):fields.get('quantity');
}
function sellingPriceNote(p,quantity=p.quantityOptions?.min||p.bulkMin||1){
 if(p.bulkMin>1&&p.price!=null)return 'For '+quantity.toLocaleString('en-IN')+' pieces · '+unitMoney(unitPrice(p,null,quantity))+' each · GST extra';
 if(!p.quantityOptions)return p.price!=null?`Per ${p.unit}`:'Ask for a personalised quote';
 const q=productQuantity(p,quantity);
 if(p.sheetPricing){
  const note=p.sheetPricing.mode==='total'?'Flat price':unitMoney(sheetRate(p,q))+' per sheet';
  return `For ${q.toLocaleString('en-IN')} sheets · ${note} · GST extra`;
 }
 const label=`For ${q.toLocaleString('en-IN')} ${quantityUnit(p)}`;
 if(p.category==='envelopes')return label+(p.price==null?' · Request price':' · '+unitMoney(unitPrice(p,null,q))+' each · GST extra');
 if(p.price==null)return label+' · Priced after design review';
 const saving=p.volumeRates?.length?0:(10000-flyerRateBps(q))/100;
 return label+' · '+unitMoney(unitPrice(p,null,q))+' each'+(saving?' · '+saving+'% off':'')+' · GST extra';
}
let storageAvailable=true;
let customerId=null;
function accountChange(group,id,add){
 window.dispatchEvent(new CustomEvent('inkbyte:change',{detail:{group,id,add}}));
}
function draftKey(key){return 'inkbyte-session-'+customerId+'-'+key}
function privateDraft(key){return customerId&&(key==='history'||key==='request')}
function clearSessionDrafts(){
 if(customerId)try{for(const key of ['request','history'])sessionStorage.removeItem(draftKey(key))}catch{}
}
function readStore(key,fallback){try{return JSON.parse(privateDraft(key)?sessionStorage.getItem(draftKey(key)):localStorage.getItem('inkbyte-v1-'+key))??fallback}catch{return fallback}}
function writeStore(key,value){try{if(privateDraft(key))sessionStorage.setItem(draftKey(key),JSON.stringify(value));else localStorage.setItem('inkbyte-v1-'+key,JSON.stringify(value));return true}catch{storageAvailable=false;return false}}
function readSaved(){
 const ids=readStore('saved',[]);
 return Array.isArray(ids)?[...new Set(ids.filter(id=>product(id)))]:[];
}
function readCart(){
 const rows=readStore('cart',[]);
 if(!Array.isArray(rows))return [];
 return rows.filter(x=>x&&product(x.id)&&typeof x.key==='string').map(x=>({...x,qty:productQuantity(product(x.id),x.qty),gsm:product(x.id).category==='flyers'?paperWeight(x.gsm):null,brand:String(x.brand||'').slice(0,30),size:String(x.size||Object.keys(product(x.id).sizePrices||{})[0]||''),color:/^#[0-9a-f]{6}$/i.test(x.color)?x.color:'#2c5d87',artworkName:String(x.artworkName||''),notes:String(x.notes||'').slice(0,2000)}));
}
let saved=readSaved(),cart=readCart();
const pendingFiles=new Map(),fileKeys=new WeakMap();
function holdFile(file){
 if(!fileKeys.has(file))fileKeys.set(file,makeReference());
 const key=fileKeys.get(file);
 pendingFiles.set(key,file);
 return key;
}
let offer=null, availability=null;
let checkoutDraft=null,request=readStore('request',null),toastTimer,currentProduct=null,selectedColor='#2c5d87',currentArtwork=null,drawerOpener=null;
const combinedGroups={
 drinkware:['bottles','mugs','tumblers'],writing:['notebooks','pens'],accessories:['pens','keychains']
};
const collectionData={drinkware:{name:'Drinkware'},writing:{name:'Notebooks & pens'},accessories:{name:'Pens & keychains'},new:{title:'Selected gift sets',name:'New items',text:'Explore recently added options for gifts, print, apparel and more.'},all:{title:'A little something. For every idea.',name:'All products',text:'Explore custom print, thoughtful gifts and everyday essentials. Find the right detail to put your name on.'},corporate:{title:'Gifts that mean business.',name:'Corporate gifts',text:'From a first-day welcome to a well-earned thank you. Discover gifts that keep your brand close.'},printing:{title:'Put your ideas into print.',name:'Print & stationery',text:'Visiting cards, business essentials and beautiful paper goods. Make every first impression count.'},wedding:{title:'Your story. Beautifully invited.',name:'Wedding invitations',text:'Traditional, modern, floral or a little unexpected. Find an invitation that feels like the two of you.'},apparel:{title:'Wear it. Carry it. Make it yours.',name:'Clothing & bags',text:'Custom T-shirts, hoodies and thoughtfully chosen bags. Everyday pieces with your own identity.'},hampers:{title:'Good things, thoughtfully together.',name:'Gift hampers',text:'Desk essentials, festive favourites and welcome gifts. Find a thoughtful combination for every occasion.'}};
function collectionProducts(key){
 if(Object.hasOwn(combinedGroups,key))return PRODUCTS.filter(p=>combinedGroups[key].includes(p.category));
 if(key==='new')return [
  ...PRODUCTS.filter(item=>item.isNew&&item.featured),
  ...PRODUCTS.filter(item=>item.isNew&&!item.featured),
 ];
 return PRODUCTS.filter(p=>key==='all'||!key||p.division===key||key==='wedding'&&p.category==='wedding-cards'||key==='apparel'&&['t-shirts','bags','hoodies'].includes(p.category)||key==='hampers'&&['corporate-hampers','festival-hampers'].includes(p.category))}
function route(){const raw=location.hash.slice(1)||window.INKBYTE_ROUTE||'/';const [path,query='']=raw.split('?');return {path,params:new URLSearchParams(query)}}
function go(path){if(location.hash==='#'+path)render();else location.hash=path}
function shopUrl(collection='all',cat=''){return '/shop?'+new URLSearchParams({collection,...(cat?{category:cat}:{})})}
function toast(message,href='',label=''){clearTimeout(toastTimer);const el=$('#toast');el.innerHTML=`<span>${esc(message)}</span>${href?`<a href="#${esc(href)}">${esc(label)}</a>`:''}`;el.classList.add('show');toastTimer=setTimeout(()=>el.classList.remove('show'),4500)}
function brand(){return `<a class="brand" href="#/" aria-label="Inkbyte home"><span class="brand-logo"><img src="/assets/inkbyte-logo.png" alt="Inkbyte" width="760" height="205"></span></a>`}
function navLinks(){return [['Home','/'],['All products',shopUrl()],['Corporate gifts',shopUrl('corporate')],['Print & stationery',shopUrl('printing')],['Drinkware',shopUrl('drinkware')],['Visiting cards',shopUrl('all','visiting-cards')],['Notebooks & pens',shopUrl('writing')],['Clothing & bags',shopUrl('apparel')],['Wedding invitations',shopUrl('wedding')],['Gift hampers',shopUrl('hampers')]]}
function searchForm(extra=''){const id=`search-suggestions-${++searchSequence}`;return `<form class="search-form ${extra}" role="search" autocomplete="off"><input name="q" type="search" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}" autocomplete="off" enterkeyhint="search" placeholder="Search products, categories or codes…" aria-label="Search products" maxlength="100"><button class="search-clear" type="button" aria-label="Clear search" hidden>×</button><button aria-label="Submit product search" type="submit">${icon('search')}</button><div class="search-dropdown" id="${id}" role="listbox" aria-label="Product search suggestions" hidden></div><span class="search-status sr-only" role="status" aria-live="polite"></span></form>`}
function renderShell(){
 if(!window.INKBYTE_NEXT){
 $('#header').innerHTML=`<div class="top-strip"><div class="wrap"><span>${icon('spark')} Your ideas. Printed, personalised & thoughtfully packed.</span><span class="top-right">A little detail. A lasting impression.</span></div></div><header class="site-header"><div class="wrap header-main"><button class="icon-btn mobile-menu-button" data-action="menu" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-drawer">${icon('menu')}</button>${brand()}${searchForm()}<div class="header-actions"><a class="contact-short" href="/contact">${icon('chat')} Let’s talk</a><button class="icon-btn mobile-menu-button" data-action="search-menu" aria-label="Open product search">${icon('search')}</button><a class="icon-btn" href="#/saved" aria-label="Saved products">${icon('heart')}<span class="counter saved-counter hidden"></span></a><a class="icon-btn" href="#/cart" aria-label="Shopping cart">${icon('bag')}<span class="counter cart-counter hidden"></span></a></div></div><div class="nav-row"><nav class="wrap desktop-nav" aria-label="Main navigation">${navLinks().map(([name,url])=>`<a href="#${url}">${name}</a>`).join('')}<a class="quote-link" href="/quote">Bulk order? Get a quote ${icon('up')}</a></nav></div></header>`;
 $('#footer').innerHTML=`<footer class="site-footer"><div class="wrap"><div class="footer-main"><div class="footer-brand">${brand()}<p>Thoughtful products for the names, brands and moments that matter.</p><a class="link" href="/about">A little about us ${icon('arrow')}</a></div><div class="footer-column"><strong>Find your thing</strong><a href="#${shopUrl('corporate')}">Corporate gifts</a><a href="#${shopUrl('printing')}">Print & stationery</a><a href="#${shopUrl('apparel')}">Clothing & bags</a><a href="#${shopUrl('wedding')}">Wedding invitations</a><a href="#${shopUrl('hampers')}">Gift hampers</a></div><div class="footer-column"><strong>Here to help</strong><a href="#/help">Frequently asked questions</a><a href="#/help?topic=artwork">Artwork & personalisation</a><a href="#/help?topic=delivery">Delivery & pricing</a><a href="/contact">Contact us</a><a href="#/saved">Your saved products</a></div><div class="footer-column"><strong>Talk to INKBYTE</strong><a href="https://wa.me/919606796764" target="_blank" rel="noopener">WhatsApp +91 96067 96764</a><a href="tel:+919606796764">Call +91 96067 96764</a><a href="mailto:support@inkbyte.co">support@inkbyte.co</a><a href="/quote">Plan a bulk order ${icon('up')}</a><a href="/contact">Start a conversation ${icon('up')}</a><a href="#/request">Your saved quotation</a></div></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} INKBYTE. Made for your ideas.</span><div class="footer-meta"><span>INR ₹</span><span>Illustrative product imagery</span><span class="preview-chip"><i></i> Personalised gifts & print</span></div></div></div></footer>`;
 }
 $('#drawer-backdrop').innerHTML=`<aside id="mobile-drawer" class="mobile-drawer" role="dialog" aria-modal="true" aria-label="Navigation" tabindex="-1"><div class="drawer-head">${brand()}<button class="icon-btn" data-action="close-menu" aria-label="Close menu">${icon('close')}</button></div>${searchForm()}<nav aria-label="Mobile navigation">${navLinks().map(([name,url])=>`<a href="#${url}">${name}${icon('chevron')}</a>`).join('')}<a href="#/hamper">Build a gift hamper ${icon('chevron')}</a><a href="#/history">Saved requests ${icon('chevron')}</a><a href="/quote">Get a bulk quote ${icon('up')}</a><a href="/about">Our story ${icon('chevron')}</a><a href="/contact">Contact us ${icon('chevron')}</a></nav><p class="muted">Print. Personalise. Gift. Make it yours.</p></aside>`;
 updateCounters();
}
function updateCounters(){const count=cart.reduce((s,c)=>s+c.qty,0);for(const [selector,val] of [['.saved-counter',saved.length],['.cart-counter',count]]){$$(selector).forEach(el=>{el.textContent=val>99?'99+':val;el.classList.toggle('hidden',!val)})}}
function crumbHref(path){
 if(window.INKBYTE_NEXT && path==='/')return '/';
 if(window.INKBYTE_NEXT && path.startsWith('/shop?')){
  const params=new URLSearchParams(path.split('?')[1]);
  return '/collections/'+(params.get('category')||params.get('collection')||'all');
 }
 return '#'+path;
}
function crumb(items){return `<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="${crumbHref('/')}">Home</a>${items.map(([name,url])=>`${icon('chevron')}${url?`<a href="${esc(crumbHref(url))}">${esc(name)}</a>`:`<span aria-current="page">${esc(name)}</span>`}`).join('')}</nav>`}
function priceNote(){return `<div class="inline-note">${icon('info')}<span>Products without a listed price are quoted to your quantity and customisation.</span></div>`}
function photoAspect(photo) {
 const s = PHOTO_SHEETS[photo.sheet];
 return (s.width * s.rows) / (s.height * s.columns);
}
const asset=url=>window.INKBYTE_NEXT && (url.startsWith('assets/')||url.startsWith('api/photo/'))?'/'+url:url;
function productImage(item, { eager = false, photo = item?.photo, full = false, small = false } = {}) {
 if(!item||!photo)return '';
 if(photo.small && window.INKBYTE_NEXT){
  const sheet=PHOTO_SHEETS[photo.sheet], original=asset(sheet.src);
  const thumb=small ? photo.small : full ? null : photo.thumbnail;
  const src=thumb?asset(thumb):original;
  const responsive=full&&photo.thumbnail&&photo.thumbnailWidth<sheet.width
   ? ' srcset="'+asset(photo.thumbnail)+' '+photo.thumbnailWidth+'w, '+original+' '+sheet.width+'w'+(photo.detail&&photo.detailWidth>sheet.width?', '+asset(photo.detail)+' '+photo.detailWidth+'w':'')+'" sizes="(max-width: 640px) 92vw, (max-width: 1100px) 50vw, 640px"'
   : full&&photo.detail
   ? ' srcset="'+original+' '+sheet.width+'w, '+asset(photo.detail)+' '+photo.detailWidth+'w" sizes="(max-width: 640px) 92vw, (max-width: 1100px) 50vw, 640px"'
   : thumb&&!small&&sheet.width>photo.thumbnailWidth
   ? ' srcset="'+src+' '+photo.thumbnailWidth+'w, '+original+' '+sheet.width+'w" sizes="(max-width: 640px) 46vw, (max-width: 1100px) 30vw, 320px"':'';
  const label=esc(item.name+' · '+(photo.label||'Overview'));
  return `<span class="product-photo isolated-view" role="img" aria-label="${label}"><span class="product-photo-frame" style="--photo-aspect:${sheet.width/sheet.height}"><img src="${src}"${responsive} alt="${label}" width="${sheet.width}" height="${sheet.height}" loading="${eager?'eager':'lazy'}" decoding="async" data-product-image="${esc(item.id)}" data-view-key="${photo.sheet}" data-original="${original}"></span></span>`;
 }
 // Extend the studio backdrop into the side margins without cropping the handles.
 const extend = item.id==='non-woven-loop-handle-bag' && photoAspect(photo)<1;
 const source = asset(!full && photo.thumbnail ? photo.thumbnail : PHOTO_SHEETS[photo.sheet].src);
 const backdrop = extend ? ` style="background-image:url('${esc(source)}');background-size:100% 100%"` : '';
 if (photo.thumbnail && !full) {
  return `<span class="product-photo product-photo-single${extend?' extend-backdrop':''}"${backdrop} role="img" aria-label="${esc(item.name)} AI studio illustration"><img src="${esc(asset(photo.thumbnail))}" data-product-image="${esc(item.id)}" alt="" width="${photo.thumbnailWidth}" height="${photo.thumbnailHeight}" loading="${eager?'eager':'lazy'}" decoding="async"></span>`;
 }
 const { sheet, index } = photo;
 const { src, columns, rows, width, height } = PHOTO_SHEETS[sheet];
 const column = index % columns;
 const row = Math.floor(index / columns);
 const aspect = (width * rows) / (height * columns);
 return `<span class="product-photo${extend?' extend-backdrop':''}"${backdrop} role="img" aria-label="${esc(item.name)}${photo.label?' — '+esc(photo.label):''} AI studio illustration"><span class="product-photo-frame" style="--photo-column:${column};--photo-row:${row};--photo-columns:${columns};--photo-rows:${rows};--photo-aspect:${aspect};--photo-native-width:${width/columns}px"><img src="${esc(asset(src))}" alt="" width="${width}" height="${height}" loading="${eager?'eager':'lazy'}" decoding="async"></span></span>`;
}
function productViews(p) {
 return p.gallery?.length ? p.gallery : [{ ...p.photo, label: 'Overview' }];
}
function productGallery(p) {
 const views = productViews(p), multiple = views.length > 1;
 return `<section class="product-gallery" data-gallery="${esc(p.id)}" data-gallery-index="0" aria-label="${esc(p.name)} images">
  <div class="detail-art" id="detail-art" aria-label="Product images">
   <button type="button" class="detail-artwork" id="detail-artwork" data-action="image-enlarge" aria-label="Enlarge ${esc(p.name)} image" aria-haspopup="dialog">${productImage(p,{eager:true,photo:views[0],full:true})}</button>
   <span class="gallery-enlarge-hint" aria-hidden="true">＋ View full size</span>
   <button class="save-btn ${saved.includes(p.id)?'selected':''}" data-action="save" data-id="${p.id}" aria-label="${saved.includes(p.id)?'Unsave':'Save'} ${esc(p.name)}" aria-pressed="${saved.includes(p.id)}">${icon('heart')}</button>
   ${multiple?`<button class="gallery-arrow gallery-previous" type="button" data-action="gallery-previous" aria-label="Previous product image">${icon('chevron')}</button><button class="gallery-arrow gallery-next" type="button" data-action="gallery-next" aria-label="Next product image">${icon('chevron')}</button>`:''}
  </div>
  ${multiple?`<div class="gallery-summary" aria-live="polite" aria-atomic="true"><span class="gallery-label">${esc(views[0].label)}</span><span class="gallery-count">1 / ${views.length}</span></div><div class="gallery-thumbnails" role="group" aria-label="Choose product image">${views.map((photo,i)=>`<button class="gallery-thumbnail ${i===0?'active':''}" type="button" data-action="gallery-select" data-index="${i}" aria-label="Show ${esc(photo.label)}, image ${i+1} of ${views.length}" aria-pressed="${i===0}"><span class="gallery-thumbnail-image" aria-hidden="true">${productImage(p,{photo,small:true})}</span><span>${esc(photo.label)}</span></button>`).join('')}</div>`:''}
  <p class="detail-caption">${p.customImage?'':p.cardType?'Illustrative card design with sample details.':'Studio illustration · colours and finishes may vary.'}</p>
 </section>`;
}
function selectGalleryImage(gallery, requestedIndex) {
 const p = product(gallery?.dataset.gallery);
 if (!p) return;
 const views = productViews(p);
 if (views.length < 2 || !Number.isInteger(requestedIndex)) return;
 const index = ((requestedIndex % views.length) + views.length) % views.length;
 if (index === Number(gallery.dataset.galleryIndex)) return;
 gallery.dataset.galleryIndex = String(index);
 gallery.querySelector('.detail-artwork').innerHTML = productImage(p,{eager:true,photo:views[index],full:true});
 if(gallery.matches('.image-viewer'))setupZoom(gallery,views[index]);
 gallery.querySelector('.gallery-label').textContent = views[index].label;
 gallery.querySelector('.gallery-count').textContent = `${index+1} / ${views.length}`;
 gallery.querySelectorAll('.gallery-thumbnail').forEach((button,i)=>{
  button.classList.toggle('active', i === index);
  button.setAttribute('aria-pressed', String(i === index));
 });
}
let imageViewerOpener = null;
let galleryClickBlockedUntil = 0;
function closeImageViewer() {
 document.querySelector('.image-viewer')?.close();
}
function openImageViewer(gallery, opener) {
 if (!gallery || Date.now() < galleryClickBlockedUntil) return;
 const p = product(gallery.dataset.gallery);
 if (!p || document.querySelector('.image-viewer')) return;
 const views = productViews(p), index = Number(gallery.dataset.galleryIndex || 0);
 const dialog = document.createElement('dialog');
 dialog.className = 'image-viewer';
 dialog.dataset.gallery = p.id;
 dialog.dataset.galleryIndex = String(index);
 dialog.setAttribute('aria-labelledby', 'image-viewer-title');
 dialog.innerHTML = `<header class="image-viewer-header"><div><p id="image-viewer-title">${esc(p.name)}</p><div class="gallery-summary" aria-live="polite" aria-atomic="true"><span class="gallery-label">${esc(views[index].label)}</span><span class="gallery-count">${index+1} / ${views.length}</span></div></div><button class="viewer-close" type="button" data-action="image-close" aria-label="Close enlarged image">${icon('close')}</button></header><div class="detail-art"><div class="detail-artwork">${productImage(p,{eager:true,photo:views[index],full:true})}</div>${views.length>1?`<button class="gallery-arrow gallery-previous" type="button" data-action="gallery-previous" aria-label="Previous product image">${icon('chevron')}</button><button class="gallery-arrow gallery-next" type="button" data-action="gallery-next" aria-label="Next product image">${icon('chevron')}</button>`:''}</div><p class="viewer-help">${views.length>1?'Swipe or use the arrow keys to browse. ':''}Press Esc to close.</p>`;
 imageViewerOpener = opener;
 dialog.addEventListener('close', () => {
  selectGalleryImage(gallery, Number(dialog.dataset.galleryIndex));
  document.body.classList.remove('image-viewer-open');
  dialog.remove();
  if (imageViewerOpener?.isConnected) imageViewerOpener.focus({preventScroll:true});
  imageViewerOpener = null;
 });
 dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
 document.body.append(dialog);
 document.body.classList.add('image-viewer-open');
 dialog.showModal();
 setupZoom(dialog,views[index]);
 dialog.querySelector('.viewer-close').focus();
}
// Keep the source visible while the full enlargement decodes. Never allow
// a slow response for an earlier slide to replace the current selection.
function setupZoom(dialog,view){
 if(!window.INKBYTE_NEXT||!view.small)return;
 const box=dialog.querySelector('.detail-artwork');
 let image=box.querySelector('img');
 if(!image)return;
 box.classList.remove('magnified');
 box.scrollTo(0,0);
 const help=dialog.querySelector('.viewer-help');
 help.innerHTML='<button type="button" class="zoom-toggle" aria-pressed="false">＋ Zoom in</button>';
 const toggle=help.firstChild;
 function change(){
  if(Date.now()<galleryClickBlockedUntil)return;
  const zoomed=box.classList.toggle('magnified');
  toggle.textContent=zoomed?'− Zoom out':'＋ Zoom in';
  toggle.setAttribute('aria-pressed',String(zoomed));
  if(zoomed){
   loadZoom();
   box.scrollTo((box.scrollWidth-box.clientWidth)/2,(box.scrollHeight-box.clientHeight)/2);
  }else box.scrollTo(0,0);
 }
 toggle.onclick=change;
 box.onclick=change;
 let loading=false;
 function loadZoom(){
  if(loading||view.sheet.length===32||image.src.endsWith('/zoom/'+view.sheet))return;
  loading=true;
  const large=new Image();
  large.decoding='async';
  large.src='/zoom/'+view.sheet;
  large.decode().then(()=>{
   if(!image.isConnected||!dialog.open)return;
   // A responsive thumbnail can retain its density correction after a
   // src swap. Use the decoded full-size element with no responsive sizing.
   large.alt=image.alt;
   large.width=large.naturalWidth;
   large.height=large.naturalHeight;
   Object.assign(large.dataset,{productImage:image.dataset.productImage,viewKey:view.sheet,original:image.dataset.original});
   image.replaceWith(large);
   image=large;
  }).catch(()=>{loading=false;/* Retain the local image and allow a retry. */});
 }
}
function canAddPlain(p){
 return !(p.bulkMin>1)&&p.price!=null&&!p.sizePrices&&orderFields(p)[0]?.values?.[0]==='Plain';
}
function productHref(p){return window.INKBYTE_NEXT && p.slug?'/products/'+p.slug:'#/product/'+p.id}
function productCard(p,index=0){
 const href=productHref(p)+(p.gsm?'?gsm='+p.gsm:''),quick=canAddPlain(p),price=startingPrice(p);
 const note=p.cardType?(price!=null?'100 cards · incl. GST':'Custom quote'):p.quantityOptions||p.bulkMin>1?sellingPriceNote(p):price!=null?`Per ${esc(p.unit)} · GST extra`:'Custom quote';
 const savedItem=saved.includes(p.id);
 return `<article class="product-card">
 <div class="product-media" style="--gallery-aspect:${photoAspect(p.photo)}">
  <a href="${href}" aria-label="View ${esc(p.name)}">${productImage(p,{eager:index<4})}</a>
  ${compareButton(p)}<button class="ib-preview" type="button" data-preview="${p.id}" aria-label="Quick view ${esc(p.name)}">${icon('search')}</button>
  <button type="button" class="save-btn ${savedItem?'selected':''}" data-action="save" data-id="${p.id}" aria-label="${savedItem?'Unsave':'Save'} ${esc(p.name)}" aria-pressed="${savedItem}">${icon('heart')}</button>
 </div>
 <div class="product-info">
  <div class="item-meta"><span>${esc(p.productNumber)}</span><span>${esc(p.capacity||category(p.category).name)}</span></div>
  <h3><a href="${href}">${esc(p.name)}</a></h3>${colourDots(p)}
  ${p.category==='flyers'?flyerPicker(p,true):''}
  <div class="product-bottom"><div class="price-guide">${p.sizePrices?'<span class="price-prefix">From</span> ':''}${displayPrice(p)}<small>${note}</small></div></div>
  <div class="card-actions">
   ${quick?`<button type="button" class="card-buy" data-action="quick-add" data-id="${p.id}" aria-label="Add ${esc(p.name)} to cart without personalisation">${icon('bag')} Add to cart</button>`:''}
   <a class="card-options" href="${href}" aria-label="Customise ${esc(p.name)} ${esc(p.productNumber)}">${quick?'Customise':price==null?'Get a quote':'Choose options'}${quick?'':icon('arrow')}</a>
  </div>
 </div></article>`;
}
function addPlainProduct(button){
 const p=product(button.dataset.id);
 if(!p||!canAddPlain(p))return;
 const defaults=new FormData();
 orderFields(p).forEach((field,index)=>{if(field.values)defaults.set('option'+index,field.values[0])});
 const item={id:p.id,qty:1,brand:'',color:p.colour||'#2c5d87',size:'',personalisation:orderPreferences(p,defaults),artworkName:'',notes:'',gsm:null};
 addCartItem(p,item);
 button.innerHTML=icon('check')+' Added';
 clearTimeout(button.resetTimer);
 button.resetTimer=setTimeout(()=>{button.innerHTML=icon('bag')+' Add to cart'},1400);
}
function productsGrid(items){return `<div class="products-grid">${items.map((p,i)=>productCard(p,i)).join('')}</div>`}
function empty(title,text,cta='Explore the collection',url=shopUrl(),symbol='bag'){return `<div class="empty">${icon(symbol)}<h2>${title}</h2><p>${text}</p><a class="btn" href="#${url}">${cta}${icon('arrow')}</a></div>`}
function homePage(){
 const sample=(id,categoryId)=>product(id)||PRODUCTS.find(p=>p.category===categoryId)||PRODUCTS[0];
 const tiles=[
  ['Gift hampers','new-starter-welcome-kit','hampers','Thoughtfully put together','corporate-hampers'],
  ['Drinkware','dw-black-carry-handle-jug','corporate','Mugs, bottles & tumblers','bottles'],
  ['Visiting cards','p32','printing','A great first impression','visiting-cards'],
  ['Desk essentials','a5-hardcover-notebook','corporate','For a little everyday joy','notebooks'],
  ['BAGS','g44','apparel','Carry your identity','bags'],
  ['Wedding invitations','foil-wedding-invitation-suite','wedding','For your next chapter','wedding-cards'],
 ];
 const featured=['blue-notebook-card-holder-four-piece-gift-set','grey-notebook-bottle-and-pen-gift-set','sand-ribbed-bottle-two-mug-gift-set','tan-wrap-flap-notebook-pen-gift-set'].map(product).filter(Boolean);
 const selected=featured.length?featured:collectionProducts('hampers').slice(0,4);
 return `<section class="hero"><div class="wrap hero-inner"><div class="hero-copy"><div class="eyebrow"><span class="tiny-line"></span> CORPORATE GIFTS & CUSTOM PRINT</div><h1>Gifts that leave<br><em>an impression.</em></h1><p>Discover gift sets, everyday essentials and custom print.<br>Choose your products. Make them yours.</p><div class="hero-actions"><a class="btn" href="#${shopUrl()}">Explore the collection ${icon('arrow')}</a><a class="btn light" href="/quote">Plan a bulk order ${icon('up')}</a></div><div class="hero-footnote"><span>${icon('check')} Custom personalisation</span><span>${icon('check')} Small ideas. Big occasions.</span></div></div><div class="hero-visual"><img class="hero-img" src="assets/hero.webp" alt="Concept INKBYTE gift set with notebook, gold pen, mug, bottle and kraft gift box" fetchpriority="high"><div class="hero-label">THE INKBYTE EDIT</div><div class="hero-bubble">${icon('spark')}A little detail.<br>A lasting<br>impression.</div><div class="hero-caption">Thoughtfully chosen. Uniquely yours.</div></div></div></section><section class="value-bar" aria-label="Why shop Inkbyte"><div class="wrap values"><div class="value">${icon('pen')}<div><strong>Your identity, in every detail</strong><small>Products that look and feel like you</small></div></div><div class="value">${icon('gift')}<div><strong>For all the right moments</strong><small>Everyday essentials to thoughtful gifts</small></div></div><div class="value">${icon('layers')}<div><strong>Print & gifting, together</strong><small>A whole world of possibilities, in one place</small></div></div></div></section><section class="wrap section"><div class="section-head"><div><div class="eyebrow">Find your inspiration</div><h2>Shop by category</h2></div><a class="link" href="#${shopUrl()}">Shop all categories ${icon('arrow')}</a></div><div class="category-grid">${tiles.map(([title,example,collection,subtitle,cat])=>`<a class="category-tile" href="#${shopUrl(collection,cat)}"><div class="category-art">${productImage(sample(example,cat))}</div><strong>${title}</strong><small>${subtitle}</small></a>`).join('')}</div></section><section class="background-cream"><div class="wrap section"><div class="section-head"><div><h2>Selected gift sets</h2></div><a class="link" href="#${shopUrl('hampers')}">Explore the collection ${icon('arrow')}</a></div>${productsGrid(selected)}${priceNote()}</div></section><section class="wrap section"><div class="edit-panels"><article class="editorial-card blue"><div class="editorial-copy"><div class="eyebrow">For the people behind your brand</div><h2>A warm welcome.<br>A lasting connection.</h2><p>Thoughtfully paired gifts for teams, clients and new beginnings.</p><a class="link" href="#${shopUrl('hampers','corporate-hampers')}">Explore corporate gift sets ${icon('arrow')}</a></div><div class="editorial-art">${productImage(sample('blue-notebook-card-holder-four-piece-gift-set','corporate-hampers'))}</div></article><article class="editorial-card sunshine"><div class="editorial-copy"><div class="eyebrow">A beautiful beginning</div><h2>Your forever.<br>On paper.</h2><p>Invitations as personal as the story you’re about to write.</p><a class="link" href="#${shopUrl('wedding')}">Find your invitation ${icon('arrow')}</a></div><div class="editorial-art">${productImage(sample('p06','wedding-cards'))}</div></article></div></section><section class="wrap process-section"><div class="process-top"><div class="eyebrow">From your idea to the final detail</div><h2>Make it yours, simply.</h2></div><div class="steps"><div class="step"><span class="step-number">01</span><div><h3>Find your perfect fit</h3><p>Explore products for your people, your budget and your occasion.</p></div></div><div class="step"><span class="step-number">02</span><div><h3>Add a little you</h3><p>Add your name, logo or artwork requirements.</p></div></div><div class="step"><span class="step-number">03</span><div><h3>Bring the details together</h3><p>Build your selection and request a quote for exactly what you have in mind.</p></div></div></div></section><section class="wrap"><div class="cta-band"><div><h2>Big ideas deserve a personal touch.</h2><p>Planning something for your team, an event or a special occasion?</p></div><a class="btn" href="/quote">Let’s plan your order ${icon('arrow')}</a></div></section>`;
}
const budgetOptions=[['','Any budget'],['100','Up to ₹100'],['250','Up to ₹250'],['500','Up to ₹500'],['1000','Up to ₹1,000'],['1000+','₹1,000+']];
function shopPath(params,changes={}){
 const next=new URLSearchParams(params);
 if(Object.keys(changes).some(key=>key!=='page'))next.delete('page');
 for(const [key,value] of Object.entries(changes)){
  if(value)next.set(key,value);
  else next.delete(key);
 }
 const query=next.toString();
 return query?`/shop?${query}`:'/shop';
}
function inCategory(items,id){return id?items.filter(item=>item.category===id):items}
function withinBudget(items,budget){
 if(!budget)return items;
 return items.filter(item=>{
  const price=startingPrice(item);
  return price!==null&&(budget==='1000+'?price>=1000:price<=Number(budget));
 });
}
// Search is local: typing only updates this overlay, never the route or page focus.
const SEARCH_ALIASES={stationary:'stationery',flasks:'flask',invites:'invitation',flyers:'flyer',bags:'bag',joining:'welcome',tumbeler:'tumbler',gifts:'gift',business:'visiting',diary:'notebook',diaries:'notebook',notebooks:'notebook',notepad:'notebook',bottles:'bottle',cups:'mug',cup:'mug',mugs:'mug',pens:'pen',hampers:'hamper',tumblers:'tumbler',keychains:'keychain',cards:'card',tees:'tshirt',shirts:'tshirt',weddings:'wedding'};
function searchText(value){return String(value||'').toLowerCase().replace(/t[\s-]*shirts?\b/g,'tshirt').replace(/key[\s-]+chains?\b/g,'keychain').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).map(w=>SEARCH_ALIASES[w]||w).join(' ')}
function searchTokens(value){return searchText(value).split(' ').filter(Boolean)}
// One edit or adjacent transposition, only for words of at least four letters.
function nearbySearchWord(a,b){
 if(a.length<4||b.length<4||/\d/.test(a+b)||Math.abs(a.length-b.length)>1)return false;
 if(a.length===b.length){const diff=[];for(let i=0;i<a.length;i++)if(a[i]!==b[i])diff.push(i);return diff.length===1||diff.length===2&&diff[1]===diff[0]+1&&a[diff[0]]===b[diff[1]]&&a[diff[1]]===b[diff[0]]}
 if(a.length>b.length)[a,b]=[b,a];let i=0,j=0,skips=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++}else{if(++skips>1)return false;j++}}return true;
}
const CODE_PREFIXES=new Set(PRODUCTS.map(p=>p.productNumber.split('-')[0].toLowerCase()));
const SEARCH_INDEX=new Map(PRODUCTS.map(item=>{
 const name=searchText(item.name),group=searchText(category(item.category).name);
 const aliases=item.category==='corporate-hampers'?'diary notebook kit welcome onboarding gift hamper':'';
 return [item.id,{name,group,words:searchTokens([item.name,group,item.division,...(item.keywords||[]),...(item.highlights||[]),aliases].join(' '))}];
}));
function rankedSearch(items,query){
 const budget=String(query).match(/\b(under|below|up to|above|over)\s*(?:rs\.?|₹|inr)?\s*([\d,]+(?:\.\d+)?)/i);
 if(budget){
  const limit=Number(budget[2].replace(/,/g,''));
  items=items.filter(p=>{
   const price=startingPrice(p);
   return price!=null && (/above|over/i.test(budget[1])?price>limit:/up to/i.test(budget[1])?price<=limit:price<limit);
  });
  query=query.replace(budget[0],'').replace(/^\s*gifts?\s*$/i,'');
 }
 const size=String(query).match(/\b(\d+(?:\.\d+)?)\s*(ml|l|litres?|liters?)\b/i);
 if(size){
  const ml=Number(size[1])*(size[2].toLowerCase()==='ml'?1:1000);
  items=items.filter(p=>p.capacity && volume(p.capacity)===ml);
  query=query.replace(size[0],'');
 }
 // Ignore quantities in product phrases while retaining paper sizes, capacities and SKUs.
 query=String(query).replace(/\bwater\s+(?=bott?les?|flasks?)/gi,'')
  .replace(/\b(per\s+(piece|item|unit)|each)\b/gi,'')
  .replace(/^\s*(?:pack of\s+)?[\d,]+\s+(?:(?:pcs?|pieces?|units?|x)\s+)?(?=[a-z])/i,'')
  .replace(/\b\d+\s*(pcs?|pieces?|units?)\b/gi,'').trim();
 const normalized=searchText(query),words=searchTokens(query),code=normalized.replace(/ /g,'');
 if(!words.length)return {items,fuzzy:false};
 // Resolve identifiers before fuzzy text matching. Keep paper sizes like A3 searchable.
 const match=code.match(/^([a-z]+)(\d+)$/);
 if(match&&(match[1]==='ink'||CODE_PREFIXES.has(match[1]))){
  const [,prefix,digits]=match;
  const legacy=prefix==='ink';
  const field=legacy?'legacyProductNumber':'productNumber';
  const key=prefix.toUpperCase()+'-'+digits.padStart(legacy?3:2,'0');
  return {items:items.filter(p=>p[field]===key),fuzzy:false};
 }
 if(/^\d{3}$/.test(code)){
  const previous=items.filter(p=>p.legacyProductNumber==='INK-'+code);
  if(previous.length)return {items:previous,fuzzy:false};
 }
 const score=(item,fuzzy)=>{
  const entry=SEARCH_INDEX.get(item.id);
  let total=0;
  for(const word of words){
   if(entry.words.includes(word))total+=20;
   else if(entry.words.some(w=>w.startsWith(word)))total+=10;
   else if(fuzzy&&entry.words.some(w=>nearbySearchWord(word,w)))total+=2;
   else return 0;
  }
  return total+(entry.name===normalized?100:entry.name.startsWith(normalized)?40:entry.name.includes(normalized)?25:0)+(entry.group===normalized?15:0);
 };
 const rank=fuzzy=>items.map(item=>({item,score:score(item,fuzzy)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).map(x=>x.item);
 const exact=rank(false);return exact.length?{items:exact,fuzzy:false}:{items:rank(true),fuzzy:true};
}
function searchProducts(items,query){return rankedSearch(items,query).items}
function searchDestination(query){return '/shop?'+new URLSearchParams({collection:'all',...(query.trim()?{q:query.trim()}:{})})}
let searchSequence=0;
function closeSearch(form){
 const forms=form?[form]:$$('.search-form');
 forms.forEach(f=>{f.querySelector('.search-dropdown').hidden=true;const input=f.querySelector('input');input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');f.dataset.activeOption='-1'});
}
function recentSearches(){const values=readStore('searches',[]);return Array.isArray(values)?values.filter(q=>typeof q==='string'&&q.length<=100).slice(0,5):[]}
function rememberSearch(query){const q=query.trim().slice(0,100);if(q)writeStore('searches',[q,...recentSearches().filter(x=>x.toLowerCase()!==q.toLowerCase())].slice(0,5))}
function showSearch(input){
 const form=input.closest('.search-form'),panel=form.querySelector('.search-dropdown'),query=input.value.trim();
 $$('.search-form').filter(f=>f!==form).forEach(closeSearch);
 const result=rankedSearch(PRODUCTS,query),matches=result.items;
 let optionIndex=0;
 const option=(url,body,extra='')=>`<a id="${panel.id}-${optionIndex++}" class="search-option ${extra}" role="option" aria-selected="false" tabindex="-1" href="${url.startsWith('/product/')?productHref(product(url.slice(9))):'#'+esc(url)}">${body}</a>`;
 const heading=text=>`<div class="search-section" role="presentation">${text}</div>`;
 let html='';
 if(!query){
  const recent=recentSearches();
  if(recent.length)html+=heading('Recent searches')+recent.slice(0,3).map(q=>option(searchDestination(q),`${icon('search')}<span>${esc(q)}</span>`)).join('');
  html+=heading('Explore the collection')+['Visiting cards','Bottles','Keychains','Gift hampers'].map(q=>option(searchDestination(q),`${icon('search')}<span>${q}</span>`)).join('');
 }else{
  const groups=CATEGORIES.filter(c=>matches.some(p=>p.category===c.id)).slice(0,3);
  if(groups.length)html+=heading('Matching categories')+groups.map(c=>option('/shop?'+new URLSearchParams({collection:'all',category:c.id,q:query}),`<span>${esc(c.name)}</span><small>Matching products</small>`)).join('');
 }
 const viewed=readStore('viewed',[]);
 const picks=query?matches.slice(0,5):[...new Set([...(Array.isArray(viewed)?viewed:[]).map(product).filter(Boolean),...PRODUCTS.filter(p=>p.featured)])].slice(0,3);
 if(picks.length){
  html+=heading(query?(result.fuzzy?'Closest matches':'Products'):'Selected for you');
  html+=picks.map(p=>{const price=startingPrice(p);return option('/product/'+p.id,`${productImage(p,{eager:true})}<span class="search-product-text"><strong>${esc(p.name)}</strong><small>${esc(p.productNumber)} · ${esc(category(p.category).name)}</small><span class="search-price">${price==null?esc(guide(p)):displayPrice(p)+(p.cardType?' / 100 cards · incl. GST':p.quantityOptions?` / ${p.quantityOptions.min} flyers`:' / '+esc(p.unit))}</span></span>`,'search-product')}).join('');
 }else if(query){html+=`<div class="search-empty" role="presentation"><strong>No matching products</strong><span>Try a product name, category or code such as P-01.</span></div>`;html+=heading('Explore instead')+['Visiting cards','Bottles','Keychains'].map(q=>option(searchDestination(q),`${icon('search')}<span>${q}</span>`)).join('')}
 if(query&&matches.length)html+=option(searchDestination(query),`<strong>See all ${matches.length} results</strong>${icon('arrow')}`,'search-all');
 panel.innerHTML=html;panel.hidden=false;panel.scrollTop=0;form.dataset.activeOption='-1';input.removeAttribute('aria-activedescendant');input.setAttribute('aria-expanded','true');form.querySelector('.search-clear').hidden=!input.value;
 form.querySelector('.search-status').textContent=query?`${matches.length} ${result.fuzzy&&matches.length?'close ':''}matches. Use up and down arrows to explore suggestions.`:'Search suggestions available. Use up and down arrows to explore.';
}
function selectSearchOption(input,index){
 const form=input.closest('.search-form'),panel=form.querySelector('.search-dropdown'),options=Array.from(panel.querySelectorAll('[role="option"]'));
 if(!options.length)return;
 index=(index+options.length)%options.length;
 options.forEach((option,i)=>option.setAttribute('aria-selected',String(i===index)));
 form.dataset.activeOption=String(index);input.setAttribute('aria-activedescendant',options[index].id);
 // Scroll only the dropdown, never scrollIntoView (which also moves the document).
 const chosen=options[index],top=chosen.offsetTop,bottom=top+chosen.offsetHeight;
 if(top<panel.scrollTop)panel.scrollTop=top;
 else if(bottom>panel.scrollTop+panel.clientHeight)panel.scrollTop=bottom-panel.clientHeight;
}
document.addEventListener('focusin',e=>{if(e.target.matches('.search-form input'))showSearch(e.target)});
document.addEventListener('input',e=>{if(e.target.matches('.search-form input')&&!e.isComposing)showSearch(e.target)});
document.addEventListener('compositionend',e=>{if(e.target.matches('.search-form input'))showSearch(e.target)});
document.addEventListener('focusout',e=>{const form=e.target.closest('.search-form');if(form&&!form.contains(e.relatedTarget))closeSearch(form)});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.search-form'))closeSearch();else if(e.target.closest('.search-option')&&e.pointerType==='mouse')e.preventDefault()});
document.addEventListener('click',e=>{
 const clear=e.target.closest('.search-clear');
 if(clear){const input=clear.closest('form').querySelector('input');input.value='';input.focus({preventScroll:true});showSearch(input);return}
 const option=e.target.closest('.search-option');if(!option)return;
 e.preventDefault();const form=option.closest('form');rememberSearch(form.querySelector('input').value);closeSearch();closeDrawer();const href=option.getAttribute('href');if(href.startsWith('#'))go(href.slice(1));else location.assign(href);
});
document.addEventListener('keydown',e=>{
 const input=e.target;if(!input.matches('.search-form input')||e.isComposing)return;
 const form=input.closest('form'),panel=form.querySelector('.search-dropdown');
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(panel.hidden)showSearch(input);const active=Number(form.dataset.activeOption);selectSearchOption(input,active<0?(e.key==='ArrowDown'?0:-1):active+(e.key==='ArrowDown'?1:-1))}
 else if(e.key==='Escape'&&!panel.hidden){e.preventDefault();closeSearch(form)}
 else if(e.key==='Enter'&&!panel.hidden&&Number(form.dataset.activeOption)>=0){e.preventDefault();panel.querySelectorAll('[role="option"]')[Number(form.dataset.activeOption)]?.click()}
});

const featuredCodes=['T-05','P-01','GH-03','N-11','B-07','M-01','K-01','BT-03','VC-01','GH-07','P-02','N-02','T-13','B-01','M-02','K-04'];
const colourGroups=[
 ['Black','#252934',/\b(black|charcoal|graphite)\b/i],
 ['Blue','#386a9d',/\b(blue|cobalt|navy|midnight)\b/i],
 ['White','#fffdf8',/\b(white|ivory|cream)\b/i],
 ['Brown','#956245',/\b(brown|tan|sand|mocha|chestnut|espresso|cognac|woodgrain)\b/i],
 ['Grey','#a7acb4',/\b(grey|silver|slate|chrome)\b/i],
 ['Red','#b93f45',/\b(red|ruby|crimson|burgundy|scarlet)\b/i],
 ['Green','#539281',/\b(green|mint|teal)\b/i],
 ['Gold','#d3a747',/\b(gold|champagne)\b/i],
 ['Pink','#e4a4bc',/\b(pink|blush)\b/i],
 ['Yellow','#ffcc41',/\b(yellow|amber)\b/i]
];
const productColours=new Map(PRODUCTS.map(p=>[p.id,colourGroups.filter(([, ,pattern])=>pattern.test(p.id==='non-woven-loop-handle-bag'?'White '+p.name:p.name)).map(([name])=>name)]));
const capacities=[...new Set(PRODUCTS.map(p=>p.capacity).filter(Boolean))];
const volume=value=>parseFloat(value)*(/ L$/i.test(value)?1000:1);
capacities.sort((a,b)=>volume(a)-volume(b));
const personalisationFilters=[
 ['name','Names & initials',p=>orderFields(p).some(f=>f.values?.includes('Name'))],
 ['logo','Logo branding',p=>orderFields(p).some(f=>f.values?.some(v=>/logo/i.test(v)))],
 ['design','Visiting card designer',p=>!!p.cardType],
 ['placement','Print placement',p=>orderFields(p).some(f=>/placement|position|print area|bag printing/i.test(f.label))]
];
const filterKeys=['custom','gsm','feature','category','pricing','budget','min','max','colour','capacity'];
const priceModes=[['','Any pricing'],['priced','Price listed'],['quote','Quote only']];
const sortModes=[['featured','Featured'],['price-low','Price: low to high'],['price-high','Price: high to low'],['name','Name: A to Z'],['name-desc','Name: Z to A']];
const filterValues=(params,key,allowed)=>allowed.filter(value=>(params.get(key)||'').split(',').includes(value));
const amountFilter=value=>value&&/^\d{1,8}(\.\d{1,2})?$/.test(value)?Number(value):null;
function shopView(params){
 params.delete('page');
 if(params.get('category')==='eco-bags')params.set('category','bags');
 const collection=Object.hasOwn(collectionData,params.get('collection'))?params.get('collection'):'all';
 if(params.has('collection'))params.set('collection',collection);
 const base=collectionProducts(collection),query=(params.get('q')||'').trim();
 let searched=searchProducts(base,query);
 const categories=CATEGORIES.filter(c=>base.some(p=>p.category===c.id));
 const selected=(collection==='all'?CATEGORIES:categories).find(c=>c.id===params.get('category'));
 const gsm=selected?.id==='flyers'&&Object.hasOwn(FLYER_RATES,params.get('gsm'))?params.get('gsm'):'';
 if(gsm)searched=searched.map(p=>p.category==='flyers'?flyerVariant(p,gsm):p);
 const matching=inCategory(searched,selected?.id);
 const custom=personalisationFilters.find(([key])=>key===params.get('custom'));
 const pricing=priceModes.find(([k])=>k===params.get('pricing'))?.[0]||'';
 const budget=budgetOptions.find(([k])=>k===params.get('budget'))?.[0]||'';
 const min=amountFilter(params.get('min')),max=amountFilter(params.get('max'));
 const colour=filterValues(params,'colour',colourGroups.map(([name])=>name));
 const capacity=filterValues(params,'capacity',capacities);
 const sort=sortModes.find(([k])=>k===params.get('sort'))?.[0]||'featured';
 const features=selected?featureGroups(selected.id,matching):[];
 const feature=filterValues(params,'feature',features.flatMap(group=>group.options.map(o=>o.label)));
 const fields={custom:custom?.[0],gsm,feature:feature.join(','),category:selected?.id,pricing,budget,min,max,colour:colour.join(','),capacity:capacity.join(','),q:query,sort:sort==='featured'?'':sort,view:params.get('view')==='list'?'list':''};
 for(const [key,value] of Object.entries(fields)){
  if(value==null||value==='')params.delete(key);
  else params.set(key,value);
 }
 const candidates=withinBudget(searched,budget).filter(p=>{
  if(custom&&!custom[2](p))return false;
  if(!features.every(group=>{
   const active=group.options.filter(o=>feature.includes(o.label));
   return !active.length||active.some(o=>o.matches(p));
  }))return false;
  const price=startingPrice(p);
  if(pricing==='priced'&&price==null||pricing==='quote'&&price!=null)return false;
  if(min!=null&&(price==null||price<min)||max!=null&&(price==null||price>max))return false;
  return (!capacity.length||capacity.includes(p.capacity))&&(!colour.length||colour.some(c=>productColours.get(p.id).includes(c)));
 });
 const items=inCategory(candidates,selected?.id).slice();
 if(sort==='price-low')items.sort((a,b)=>(startingPrice(a)??Infinity)-(startingPrice(b)??Infinity));
 if(sort==='price-high')items.sort((a,b)=>(startingPrice(b)??-1)-(startingPrice(a)??-1));
 if(sort==='name'||sort==='name-desc')items.sort((a,b)=>a.name.localeCompare(b.name)*(sort==='name'?1:-1));
 if(sort==='featured'&&!selected&&!query&&collection!=='new'){
  const rank=p=>{const i=featuredCodes.indexOf(p.productNumber);return i===-1?featuredCodes.length:i};
  items.sort((a,b)=>rank(a)-rank(b));
 }
 return {custom,gsm,features,feature,collection,base,categories,selected,query,searched,matching,candidates,pricing,budget,min,max,colour,capacity,sort,items};
}
function filterSection(title,body,open=true){
 return `<details class="facet" ${open?'open':''}><summary>${title}${icon('down')}</summary><div class="facet-body">${body}</div></details>`;
}
function filterControls(view){
 const {categories,candidates,selected,pricing,budget,min,max,colour,capacity,matching}=view;
 const groupRow=(id,name)=>`<label class="category-choice"><input type="radio" name="category" value="${id}" ${id===(selected?.id||'')?'checked':''}><span>${esc(name)}</span><small>${inCategory(candidates,id).length}</small></label>`;
 const categoryRows=[...categories].sort((a,b)=>Number(b===selected)-Number(a===selected));
 const more=categoryRows.length>6;
 const groups=filterSection('Category',groupRow('','All categories')+categoryRows.map(({id,name})=>groupRow(id,name)).join('')+(more?`<button type="button" class="show-categories" aria-expanded="false" data-more="${categoryRows.length-6}">+ ${categoryRows.length-6} more categories</button>`:''));
 const radios=(key,options,selected)=>options.map(([id,label])=>`<label class="filter-choice"><input type="radio" name="${key}" value="${id}" ${id===selected?'checked':''}>${label}</label>`).join('');
 const prices=filterSection('Price range',`<div class="price-range"><label>Min ₹<input name="min" type="number" min="0" max="99999999" step="0.01" inputmode="decimal" placeholder="0" value="${min??''}"></label><label>Max ₹<input name="max" type="number" min="0" max="99999999" step="0.01" inputmode="decimal" placeholder="Any" value="${max??''}"></label><button type="submit" aria-label="Apply price range">${icon('arrow')}</button></div>
 <div class="price-presets">${budgetOptions.slice(1).map(([v,label])=>`<label><input type="checkbox" name="budget" value="${v}" ${budget===v?'checked':''}><span>${label}</span></label>`).join('')}</div>`);
 const options=personalisationFilters.filter(([key,,matches])=>view.custom?.[0]===key||matching.some(matches));
 const personal=options.length?filterSection('Customisation',radios('custom',[['','Any option'],...options],view.custom?.[0]||'')):'';
 const modes=filterSection('Order type',radios('pricing',priceModes,pricing));
 const weights=selected?.id==='flyers'?filterSection('Paper weight',radios('gsm',Object.keys(FLYER_RATES).map(k=>[k,k+' GSM']),view.gsm||'120')):'';
 const volumes=capacities.filter(value=>capacity.includes(value)||matching.some(p=>p.capacity===value));
 const colours=colourGroups.filter(([value])=>colour.includes(value)||matching.some(p=>productColours.get(p.id).includes(value)));
 const volumeOptions=volumes.length?filterSection('Capacity','<div class="volume-grid">'+volumes.map(v=>`<label><input type="checkbox" name="capacity" value="${esc(v)}" ${capacity.includes(v)?'checked':''}><span>${esc(v)}</span></label>`).join('')+'</div>',!!selected||!!capacity.length):'';
 const swatches=colours.length?filterSection('Colour','<div class="colour-grid">'+colours.map(([v,hex])=>`<label class="filter-choice"><input type="checkbox" name="colour" value="${v}" ${colour.includes(v)?'checked':''}><i style="background:${hex}"></i>${v}</label>`).join('')+'</div>',!!selected||!!colour.length):'';
 return `<form id="catalogue-filters">
 <div class="filter-top"><strong>${icon('filter')} Filters</strong><button type="button" class="filter-reset">Reset</button><button type="button" class="filter-close" aria-label="Close filters">${icon('close')}</button></div>
 <div class="filter-scroll">${groups}${prices}${modes}${weights}${personal}${featureFilters(view)}${volumeOptions}${swatches}</div>
 <button class="btn show-results" type="submit">Show ${view.items.length} products</button></form>`;
}
// Expose subcategories in the initial HTML, including items beyond the first scroll batch.
function collectionGuide(view){
 const {selected,collection,query,categories}=view;
 const intro=window.INKBYTE.collectionIntros?.[selected?.id||collection];
 if(!intro||query)return '';
 const links=selected?[]:collection==='all'
  ?['corporate','printing','drinkware','writing','accessories','apparel','wedding','hampers'].map(id=>[id,collectionData[id].name])
  :categories.map(c=>[c.id,c.name]);
 return `<div class="collection-guide"><p>${esc(intro)}</p>${links.length?`<nav aria-label="Shop by category">${links.map(([id,label])=>`<a href="/collections/${esc(id)}">${esc(label)}</a>`).join('')}</nav>`:''}</div>`;
}
function shopPage(params,view){
 const {collection,selected,query,pricing,budget,min,max,colour,capacity,items,sort}=view;
 const config=collectionData[collection],list=params.get('view')==='list';
 const title=query?`Results for “${query}”`:selected?.name||config.name;
 const chips=[];
 function chip(label,changes){
  chips.push(`<a href="#${esc(shopPath(params,changes))}" aria-label="Remove ${esc(label)}">${esc(label)}${icon('close')}</a>`);
 }
 if(selected)chip(selected.name,{category:'',feature:'',gsm:''});
 if(view.gsm)chip(view.gsm+' GSM',{gsm:''});
 if(view.custom)chip(view.custom[1],{custom:''});
 if(query)chip(query,{q:''});
 if(pricing)chip(priceModes.find(([v])=>v===pricing)[1],{pricing:''});
 if(budget)chip(budgetOptions.find(([v])=>v===budget)[1],{budget:''});
 if(min!=null||max!=null)chip(min==null?'Up to '+money(max):max==null?'From '+money(min):money(min)+' – '+money(max),{min:'',max:''});
 for(const [key,values] of Object.entries({colour,capacity,feature:view.feature})){
  for(const value of values)chip(value,{[key]:values.filter(x=>x!==value).join(',')});
 }
 const clearPath=esc(shopPath(params,Object.fromEntries([...filterKeys,'q'].map(k=>[k,'']))));
 const toggle=(mode,path)=>`<a href="#${esc(shopPath(params,{view:mode==='grid'?'':mode}))}" aria-label="${mode==='grid'?'Grid':'List'} view" ${list===(mode==='list')?'aria-current="true"':''}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg></a>`;
 return `<div class="wrap catalogue">
 ${crumb([[config.name,selected||query?shopUrl(collection):null],...(selected?[[selected.name,null]]:query?[['Search',null]]:[])])}
 <div class="catalogue-head">
 <div class="catalogue-title"><h1>${esc(title)}</h1><span role="status">${items.length} ${items.length===1?'product':'products'}</span></div>
 <div class="catalogue-tools">
 <button class="mobile-filters" data-action="filters" aria-haspopup="dialog">${icon('filter')} Filters${chips.length?' ('+chips.length+')':''}</button>
 <label class="sort-label"><span>Sort by</span><select class="sort-select" name="sort" aria-label="Sort products">${sortModes.map(([value,label])=>`<option value="${value}" ${sort===value?'selected':''}>${label}</option>`).join('')}</select>${icon('down')}</label>
 <div class="view-toggle">${toggle('grid','M2 2h7v7H2zM11 2h7v7h-7zM2 11h7v7H2zM11 11h7v7h-7z')}${toggle('list','M2 3h3v3H2zM7 3h11v3H7zM2 9h3v3H2zM7 9h11v3H7zM2 15h3v3H2zM7 15h11v3H7z')}</div>
 </div></div>
 ${collectionGuide(view)}
 <div class="shop-layout">
 <aside class="filter-sidebar" id="filter-sidebar" aria-label="Filter products">${filterControls(view)}</aside>
 <section class="catalogue-results ${list?'list-mode':''}" aria-label="Products">
 ${chips.length?`<div class="filter-chips">${chips.join('')}<a class="reset-all" href="#${clearPath}">Clear all</a></div>`:''}
 ${items.length?progressiveGrid(items):empty('No products match these filters','Try a different price range or remove a filter.','Clear all',clearPath,'search')}
 </section></div></div>`;
}
// Keep the shopper's place on this history entry, including a chosen flyer weight.
document.addEventListener('click',event=>{
 if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 const link=event.target.closest('.catalogue .product-card a');
 if(!link)return;
 const card=link.closest('.product-card');
 const selection=card.querySelector('[data-flyer-id]')?.value;
 const shopReturn={hash:location.hash,top:window.scrollY,id:card.querySelector('[data-id]').dataset.id,selection};
 history.replaceState({...history.state,shopReturn},'');
});
function restoreShopPosition(){
 const last=history.state?.shopReturn;
 if(!last||last.hash!==location.hash)return;
 const card=$$('.catalogue .product-card').find(el=>el.querySelector('[data-id]')?.dataset.id===last.id);
 if(!card)return;
 const picker=card.querySelector('[data-flyer-id]');
 if(picker&&last.selection){picker.value=last.selection;updateFlyerCard(picker)}
 card.querySelector('h3 a').focus({preventScroll:true});
 // A full-page Back navigation can rebuild the catalogue before React removes the loader.
 const restore=()=>requestAnimationFrame(()=>{
  if(card.isConnected&&location.hash===last.hash)window.scrollTo({top:last.top,behavior:'instant'});
 });
 restore();
 if($('.store-loading'))window.addEventListener('inkbyte:sync',restore,{once:true});
}
function filterParams(form){
 const params=route().params,values=new FormData(form);
 for(const key of filterKeys){
  const value=values.getAll(key).filter(Boolean).join(',');
  if(value)params.set(key,value);else params.delete(key);
 }
 return params;
}
function refreshFilterPreview(form){
 const params=filterParams(form);
 const {min,max}=form.elements;
 max.setCustomValidity(min.value&&max.value&&Number(max.value)<Number(min.value)?'Enter a maximum at least as high as the minimum.':'');
 const view=shopView(params);
 const submit=form.querySelector('.show-results');
 submit.textContent=`Show ${view.items.length} ${view.items.length===1?'product':'products'}`;
 form.querySelectorAll('[name="category"]').forEach(input=>{
  input.parentElement.querySelector('small').textContent=inCategory(view.candidates,input.value).length;
 });
}
function applyShopFilters(form){
 refreshFilterPreview(form);
 if(!form.reportValidity())return;
 const path=shopPath(filterParams(form));
 const dialog=form.closest('dialog');
 dialog?.close();
 go(path);
}
function openShopFilters(){
 const form=$('#catalogue-filters');
 if(!form||form.closest('dialog'))return;
 const sidebar=form.parentElement;
 const sheet=document.createElement('dialog');
 sheet.className='filter-sheet';
 sheet.setAttribute('aria-label','Filter products');
 sheet.append(form);
 document.body.append(sheet);
 sheet.addEventListener('click',event=>{if(event.target===sheet)sheet.close()});
 sheet.addEventListener('close',()=>{
  if(sidebar.isConnected)sidebar.innerHTML=filterControls(shopView(route().params));
  sheet.remove();
 },{once:true});
 sheet.showModal();
 sheet.querySelector('.filter-close').focus();
}
document.addEventListener('click',e=>{
 const button=e.target.closest('#catalogue-filters button');
 if(!button)return;
 const form=button.form;
 if(button.matches('.filter-close'))form.closest('dialog')?.close();
 if(button.matches('.show-categories')){
  const open=button.parentElement.classList.toggle('expanded');
  button.setAttribute('aria-expanded',String(open));
  button.textContent=open?'Show fewer categories':'+ '+button.dataset.more+' more categories';
 }
 if(button.matches('.filter-reset')){
  for(const input of form.querySelectorAll('input')){
   if(input.type==='number')input.value='';
   else input.checked=input.value==='';
  }
  if(form.closest('dialog')){
   const preview=shopView(filterParams(form));
   form.outerHTML=filterControls(preview);
   $('.filter-sheet .filter-close').focus();
  }else applyShopFilters(form);
 }
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.form?.id!=='catalogue-filters'||el.type!=='number')return;
 const form=el.form;
 form.querySelectorAll('[name="budget"]').forEach(input=>input.checked=false);
 if(el.value&&form.elements.pricing.value==='quote')form.elements.pricing.value='priced';
 refreshFilterPreview(form);
});
document.addEventListener('change',e=>{
 const el=e.target,form=el.form;
 if(form?.id!=='catalogue-filters'||el.type==='number')return;
 if(el.name==='budget'||el.name==='pricing'&&el.value==='quote'){
  form.querySelectorAll('[name="budget"]').forEach(input=>{if(input!==el)input.checked=false});
  form.elements.min.value=form.elements.max.value='';
  if(el.name==='budget'&&form.elements.pricing.value==='quote')form.elements.pricing.value='priced';
 }
 if(el.name==='category'){
  form.querySelectorAll('[name="capacity"],[name="colour"],[name="feature"],[name="custom"]').forEach(input=>input.checked=false);
  if(form.closest('dialog')){
   const next=shopView(filterParams(form));
   const container=document.createElement('div');
   container.innerHTML=filterControls(next);
   const scroll=form.querySelector('.filter-scroll');
   scroll.querySelectorAll('.facet:nth-child(n+4)').forEach(node=>node.remove());
   scroll.append(...container.querySelectorAll('.facet:nth-child(n+4)'));
  }
 }
 if(form.closest('dialog'))refreshFilterPreview(form);
 else applyShopFilters(form);
});
document.addEventListener('submit',e=>{
 if(e.target.id!=='catalogue-filters')return;
 e.preventDefault();
 applyShopFilters(e.target);
});
// Options describe customer requests. Only catalogue variants change the price.
function orderFields(p){
 const choice=(label,...values)=>({label,values});
 const select=(label,...values)=>({label,values,select:true});
 const text=(label,placeholder)=>({label,placeholder});
 const branding=label=>choice(label,'Plain','Name','Logo','Name + logo');
 const sides=label=>choice(label,'Front','Back','Both sides');
 const layout=choice('Layout','Portrait','Landscape');
 const paper=select('Paper preference','Recommend a stock','Matte','Gloss','Recycled');
 const ink=choice('Ink preference','Any','Blue','Black','Red');
 const format=select('Finished size','To confirm','A4','A5','Custom');
 switch(p.category){
  case 'notepads':return [choice('Artwork','Use sample layout','Upload my design'),text('Heading','Company name or title')];
  case 'bill-books':return [text('Business name','Name on the bill'),text('First bill number','e.g. 001'),text('Required fields','Tax, address and payment details')];
  case 'id-cards':return p.holderOnly?[]:[text('Organisation','Company, event or club'),text('Card details','Names, roles or numbering')];
  case 'posters':return [text('Finished size','Width × height in cm'),choice('Artwork','Print ready','Need design help')];
  case 'packaging-labels':return [text('Label or tag size','Width × height in mm'),text('Brand or wording','Text for the design')];
  case 'packaging-products':return [text('Dimensions','Required dimensions in cm'),text('Print details','Brand name or design notes')];
  case 'packaging-boxes':return p.name.startsWith('Shipping carton')?[]:[text('Box dimensions','Length × width × height in cm'),text('Brand name','Name on the box')];
  case 'photo-frames':return [choice('Photo orientation','As uploaded','Portrait','Landscape'),text('Optional caption','Name or date')];
  case 'signage':return [text('Sign wording','Text as it should appear'),text('Finished size','Width × height in cm')];
  case 'trophies-awards':return [text('Award title','Name of the event or achievement'),text('Inscription','Recipient and date')];
  case 'button-badges':return [choice('Badge design','Use sample design','Upload my design')];
  case 'pens':return [branding('Barrel personalisation'),choice('Ink preference','Any','Blue','Black')];
  case 'bags':return [choice('Bag printing','Plain','One side','Both sides'),text('Preferred dimensions','Width × height in cm')];
  case 'notebooks':return [branding('Cover personalisation'),{...choice('Cover position','Front','Back','Both covers'),branded:true}];
  case 'bottles':return [branding('Bottle personalisation'),{...choice('Placement','Centre','Near the base'),branded:true}];
  case 'tumblers':return [branding('Tumbler personalisation'),{...choice('Print position','Centre','Upper body','Lower body'),branded:true}];
  case 'mugs':return [choice('Mug design','Plain','Name','Logo','Artwork'),{...choice('Print area','One side','Both sides'),branded:true}];
  case 'keychains':return [choice('Keychain design','Plain','Initials','Name','Logo')];
  case 'corporate-hampers':return [choice('Gift branding','Plain','Box','Items','Box + items'),text('Gift message','A short note for the recipient')];
  case 't-shirts':return [choice('Print placement','Plain','Left chest','Front','Back','Front + back')];
  case 'hoodies':return [choice('Branding request','Plain','Print','Embroidery'),choice('Placement','Chest','Sleeve','Back')];
  case 'calendars':return [text('Calendar year','e.g. '+(new Date().getFullYear()+1)),choice('Calendar artwork','Company logo','Custom photos','Full design')];
  case 'wedding-cards':return [text('Couple’s names','Names as they should appear'),text('Wedding date','Day, month and year'),p.id==='p14'?choice('Digital format','Image','PDF','Both'):choice('Invitation set','Card only','With envelope','With inserts')];
  case 'flyers':return [choice('Artwork','Print ready','Need design help')];
  case 'catalogues':return [format,text('Page count','Including covers'),paper,layout];
  case 'visiting-cards':return [sides('Print sides'),paper,layout];
  case 'letterheads':return [format,choice('Printing','Full colour','Black only'),text('Paper weight','Preferred GSM')];
  case 'envelopes':return [...(p.packSize?[]:[text('Envelope size','Dimensions or paper size')]),choice('Envelope artwork','Logo','Return address','Full design')];
  case 'stickers':return [text('Sticker size','Width × height in mm'),choice('Cut shape','Round','Square','Rectangle','Custom'),choice('Finish','To confirm','Matte','Gloss')];
  case 'stamps':{
   if(['paid-stamp','received-stamp','teacher-reward-stamp'].includes(p.id))return [ink];
   if(p.id==='adjustable-date-stamp')return [text('Date format','e.g. 12 DEC 2026'),text('Year range','First and last year')];
   if(p.id==='six-digit-number-stamp')return [text('Digit height','Height in mm')];
   if(p.id==='custom-packaging-stamp')return [text('Print dimensions','Width × height in mm'),text('Packaging material','e.g. Kraft paper')];
   const label={'round-company-stamp':'Company name','return-address-stamp':'Return address','personalised-name-stamp':'Name on stamp'}[p.id]||'Stamp wording';
   return [text(label,'Exact text for the impression'),text('Impression size','Size in mm'),ink];
  }
  default:return [];
 }
}
function fieldMarkup(field,index){
 const {label,values,placeholder,select}=field,name='option'+index;
 const conditional=field.branded;
 const attr=conditional?' data-if-branded hidden':'';
 if(!values)return `<div class="field"${attr}><label for="${name}">${esc(label)}</label><input id="${name}" name="${name}" maxlength="120" placeholder="${esc(placeholder)}"></div>`;
 if(select)return `<div class="field"${attr}><label for="${name}">${esc(label)}</label><select id="${name}" name="${name}">${values.map(v=>`<option>${esc(v)}</option>`).join('')}</select></div>`;
 return `<fieldset class="choice-group"${attr}><legend>${esc(label)}</legend><div class="choice-list">${values.map((v,i)=>`<label><input type="radio" name="${name}" value="${esc(v)}"${i===0?' checked':''}><span>${esc(v)}</span></label>`).join('')}</div></fieldset>`;
}
function orderPreferences(p,d){
 const first=d.get('option0');
 return orderFields(p).flatMap(({label,values,branded},i)=>{
  const value=String(d.get('option'+i)||'').trim();
  if(!value||values&&!values.includes(value)||branded&&first==='Plain')return [];
  return [label+': '+value];
 }).join(' · ');
}
function sizePicker(p){
 const clothing=['t-shirts','hoodies'].includes(p.category);
 if(!clothing&&!p.sizePrices)return '';
 const sizes=clothing?['S','M','L','XL','XXL','Mixed sizes']:Object.keys(p.sizePrices);
 return `<fieldset class="choice-group"><legend>${clothing?'Requested size':'Mug size'}</legend><div class="choice-list">${sizes.map((v,i)=>`<label><input type="radio" name="size" value="${esc(v)}"${i===0?' checked':''}><span>${esc(v)}${p.sizePrices?' · '+money(p.sizePrices[v]):''}</span></label>`).join('')}</div></fieldset>${clothing?'<div class="field" id="size-breakdown" hidden><label for="size-split">Quantities by size</label><input name="split" id="size-split" placeholder="e.g. 4 M, 6 L" maxlength="160"></div>':''}`;
}
function orderQuantity(p){
 if(p.quantityOptions)return quantitySelect(p,p.quantityOptions.min);
 const unit=p.packSize?'Packs':({'corporate-hampers':'Gift sets','catalogues':'Copies','wedding-cards':p.id==='p14'?'Designs':'Invitations','letterheads':'Sheets','stickers':'Labels','calendars':'Calendars'})[p.category]||'Quantity';
 return `<div class="count-control"><label for="product-quantity">${unit}</label><div class="qty"><button type="button" data-action="product-minus" aria-label="Decrease quantity">−</button><input id="product-quantity" name="quantity" type="number" inputmode="numeric" value="${p.bulkMin||1}" min="${p.bulkMin||1}" max="10000" step="1" required><button type="button" data-action="product-plus" aria-label="Increase quantity">+</button></div></div>`;
}
function artworkOptions(p){
 const example=({'pens':'Ink colour or individual names','bags':'Print dimensions or bag colour','flyers':'Trim size, folds or a delivery deadline','wedding-cards':'Venue, language or wording','catalogues':'Binding, page stock and cover finish','corporate-hampers':'Recipient names or packing instructions','stamps':'Line breaks, logo or border details','stickers':'Surface and intended use'})[p.category]||'Colours, special instructions or a delivery date';
 return `<details class="order-extra"><summary>${icon('upload')} Artwork & notes <span>Optional</span></summary>
 <div class="order-extra-body"><label class="upload-box">${icon('upload')}<span>Choose artwork<small>PDF, PNG, JPG or WebP up to 3 MB</small></span><input type="file" id="artwork" name="artwork" accept="application/pdf,image/png,image/jpeg,image/webp" aria-label="Choose artwork for local preview"></label>
 <div id="file-status" class="file-status" aria-live="polite"></div>
 <small>Preview here. Send the artwork from your receipt after checkout.</small>
 <div class="field"><label for="product-notes">Order notes</label><textarea id="product-notes" name="notes" rows="2" maxlength="2000" placeholder="${esc(example)}"></textarea></div></div></details>`;
}
function orderSummary(p,quantity){
 const note=basePriceNote(p,quantity);
 if(p.price==null || p.studioSample)return note;
 const base=productPaise(p,null,quantity);
 return note.replace(' · GST extra','')+' · '+billingMoney((base+Math.round(base*18/100))/100)+' incl. GST';
}
function basePriceNote(p,quantity){
 if(p.studioSample&&p.price!=null){
  const base=productPaise(p,null,quantity);
  return unitMoney(unitPrice(p,null,quantity))+' per '+p.unit+(p.bulkMin>1?' · Min. '+p.bulkMin:'')+' · '+billingMoney((base+Math.round(base*18/100))/100)+' total incl. GST';
 }
 if(p.quantityOptions)return sellingPriceNote(p,quantity);
 if(p.price==null)return 'Choose your options to request a quote';
 const count=p.packSize?quantity*p.packSize:null;
 const rate=unitPrice(p,null,quantity);
 if(count)return `${count.toLocaleString('en-IN')} envelopes · ${unitMoney(rate/p.packSize)} each · ${money(rate)} per pack · GST extra`;
 return `${unitMoney(rate)} per ${esc(p.unit)} · GST extra`;
}
function printSteps(p){
 if(p.studioSample&&p.volumeRates?.length&&p.price!=null){
  return '<small class="tier-hint">Per '+esc(p.unit)+' before GST · '+p.volumeRates.map(r=>r.from+'+ '+unitMoney(r.paise/100)).join(' · ')+'</small>';
 }
 if(p.volumeRates?.length&&!p.packSize)return '';
 if(p.price==null)return '';
 if(p.sheetPricing){
  const {max}=p.quantityOptions;
  const rates=p.sheetPricing.tiers.map(({fromQty,price},i,tiers)=>{
   const end=tiers[i+1]?tiers[i+1].fromQty-1:max;
   const range=fromQty===end?fromQty:fromQty+'–'+end.toLocaleString('en-IN');
   return range+' sheets · '+money(price)+(p.sheetPricing.mode==='total'?' total':' per sheet');
  });
  return '<small class="tier-hint">'+rates.join('<br>')+'</small>';
 }
 if(p.category==='flyers'){
  const {min,max}=p.quantityOptions;
  if(flyerRateBps(min)===flyerRateBps(max))return '';
  const saving=(10000-flyerRateBps(max))/100;
  return `<small class="tier-hint">Save up to ${saving}% per flyer at ${max.toLocaleString('en-IN')} flyers. Discounts apply automatically.</small>`;
 }
 if(!p.packSize)return '';
 const counts=[100,200,300,400,500,600,700,800,900,1000].filter(n=>n%p.packSize===0);
 if(counts.length<2)return '';
 const options=counts.map(n=>`<option value="${n/p.packSize}" ${n===p.packSize?'selected':''}>${n.toLocaleString('en-IN')} envelopes</option>`);
 const picker=`<div class="field"><label for="envelope-count">Quick quantity</label><select id="envelope-count"><option value="">Custom pack count</option>${options.join('')}</select></div>`;
 if(p.volumeRates?.length)return picker;
 return picker+'<small class="tier-hint">Save 10 paise per piece at each 100-piece step from 200 to 500. The 500-piece rate continues through 1,000.</small>';
}
// Compare line totals at real price breaks. Never change a quantity without a click.
function orderedUnits(row){
 return row.qty*(row.card?.quantity||product(row.id)?.packSize||1);
}
function remainingFor(id,index=-1){
 const count=availability?.counts?.[id]??(availability?.soldOut?.includes(id)?0:null);
 if(!Number.isSafeInteger(count))return Infinity;
 return count-cart.reduce((n,row,i)=>n+(i!==index&&row.id===id?orderedUnits(row):0),0);
}
function betterValue(p,q,index=-1,card=null,batches=1){
 if(!p||p.division!=='printing'||(!card&&p.price==null))return '';
 const max=card?1000:p.quantityOptions?.max||10000;
 const points=new Set(card?CARD_QUANTITIES:[]);
 if(!card){
  for(const r of p.sheetPricing?.tiers||[])points.add(r.fromQty);
  for(const n of Object.keys(p.unitRatesPaise||{}))points.add(Number(n));
  for(const r of p.volumeRates||[])points.add(r.from);
  if(p.category==='flyers')for(let n=200;n<=1000;n+=100)points.add(n);
  if(p.packSize)for(let n=200;n<=500;n+=100)points.add(Math.ceil(n/p.packSize));
 }
 const cost=n=>card?cardPrice({...card,quantity:n},batches,p)?.grossPaise*batches:productPaise(p,null,n);
 const before=cost(q);
 if(!(before>0))return '';
 const scale=card?batches:p.packSize||1;
 const left=remainingFor(p.id,index);
 let best=null;
 for(const n of [...points].sort((a,b)=>a-b)){
  if(n<=q||n>max||n*scale>left)continue;
  const amount=cost(n);
  if(!(amount>0)||amount*q>=before*n)continue;
  if(!best||(amount<=before&&amount<=best.amount))best={n,amount};
 }
 if(!best)return '';
 const {n,amount}=best;
 const unit=card?'cards':p.packSize?'envelopes':p.quantityOptions?quantityUnit(p):p.category==='notepads'?'notepads':'items';
 const saving=before-amount;
 const benefit=saving>=50?'save '+money(saving/100):saving===0?'same total':'lower unit price';
 const attr=card?'data-tier':index>=0?'data-bulk-line="'+index+'" data-bulk':'data-bulk';
 return `<button type="button" class="ib-better" ${attr}="${n}">${(n*scale).toLocaleString('en-IN')} ${unit} for ${money(amount/100)} · ${benefit} ${card?'(incl. GST)':'before GST'} →</button>`;
}
function refreshBulk(){
 const form=$('#product-form');
 if(form&&currentProduct){
  const fields=new FormData(form),q=Number(selectedQuantity(fields));
  const p=currentProduct.category==='flyers'?flyerVariant(currentProduct,fields.get('gsm')):currentProduct;
  const slot=$('#ib-bulk');
  const hint=productQuantity(p,q)===q?betterValue(p,q,cart.indexOf(editing(p))):'';
  // A change event on blur precedes click. Keep the focused button mounted.
  if(slot&&slot.dataset.hint!==hint){slot.dataset.hint=hint;slot.innerHTML=hint}
 }
 for(const slot of $$('[data-bulk-slot]')){
  const i=Number(slot.dataset.bulkSlot),row=cart[i];
  if(row&&!row.card&&!row.kit)slot.innerHTML=betterValue(cartProduct(row),row.qty,i);
 }
}
document.addEventListener('click',e=>{
 const pick=e.target.closest('[data-bulk]');
 if(!pick)return;
 const q=Number(pick.dataset.bulk);
 if(pick.dataset.bulkLine!==undefined){
  updateLineQuantity(Number(pick.dataset.bulkLine),q);persistCart();render();
 }else{
  const input=$('#product-quantity');
  input.value=String(q);
  if(input.tagName==='SELECT'){
   if(!input.value)input.value='custom';
   setManualQuantity(input,q);
  }
  updateProductQuantityPrice();
 }
});
function updateProductQuantityPrice(){
 const p=currentProduct,form=$('#product-form');
 if(!p||!form)return;
 refreshBulk();
 const fields=new FormData(form);
 const custom=form.elements.namedItem('customQuantity');
 if(custom&&!custom.disabled&&!custom.validity.valid){
  $('.detail-price').textContent='';
  $('.detail-price-note').textContent='Enter a whole number from '+custom.min+' to '+Number(custom.max).toLocaleString('en-IN')+'.';
  $('#order-sum').textContent='';
  return;
 }
 const q=productQuantity(p,selectedQuantity(fields));
 const chosen=p.category==='flyers'?flyerVariant(p,fields.get('gsm')):sizedProduct(p,fields.get('size'));
 const packs=$('#envelope-count');
 if(packs)packs.value=Array.from(packs.options).some(opt=>opt.value===String(q))?String(q):'';
 $('.detail-price').innerHTML=displayPrice(chosen,q);
 $('.detail-price-note').textContent=orderSummary(chosen,q);
 $('#order-action').textContent=form.hasAttribute('data-editing')?'Save changes':chosen.price==null?'Add to quote':'Add to cart';
 $('#order-sum').textContent=chosen.price==null?'':money(productPaise(chosen,null,q)/100);
 const first=fields.get('option0');
 form.querySelectorAll('[data-if-branded]').forEach(el=>el.hidden=first==='Plain');
 const nameField=$('#order-name');
 if(nameField){
  nameField.hidden=!['Name','Name + logo','Initials'].includes(first);
  $('#brand-name').disabled=nameField.hidden;
  nameField.querySelector('label').textContent=first==='Initials'?'Initials':'Name to print';
 }
 if($('#size-breakdown'))$('#size-breakdown').hidden=fields.get('size')!=='Mixed sizes';
}
function productPage(id,weight){
 const p=product(id);
 if(!p)return notFound();
 const previous=readStore('viewed',[]);
 writeStore('viewed',[p.id,...(Array.isArray(previous)?previous:[]).filter(k=>k!==id&&product(k))].slice(0,12));
 if(p.cardType)return cardPage(p);
 currentProduct=p;selectedColor=p.colour||'#2c5d87';currentArtwork=null;
 const coll=p.division,fields=orderFields(p),qty=p.quantityOptions?.min||p.bulkMin||1;
 const initial=p.category==='flyers'?flyerVariant(p,weight):p;
 const nameInput=fields.some(f=>f.values?.some(v=>v==='Name'||v==='Initials'));
 const intro=p.description||sectionDescription(p);
 const specs=[p.productBrand,p.availability?.label,p.capacity,p.packSize?'Pack of '+p.packSize.toLocaleString('en-IN'):'',...(p.highlights||[]).filter(h=>/^(Material|Size|Finish): /.test(h))].filter(Boolean);
 return `<div class="wrap order-page">${crumb([[collectionData[coll].name,shopUrl(coll)],[category(p.category).name,shopUrl(coll,p.category)],[p.name,null]])}
 <div class="detail-grid order-layout">
 <div class="order-gallery">${productGallery(p)}</div>
 <div class="detail-info">
 <div class="order-meta"><a href="#${shopUrl(coll,p.category)}">${esc(category(p.category).name)}</a>${productNumber(p)}</div>
 <h1>${esc(p.name)}</h1>${variants(p)}
 ${specs.length?`<div class="order-specs">${specs.map(v=>`<span>${esc(v)}</span>`).join('')}</div>`:''}
 <div class="order-price" aria-live="polite" aria-atomic="true"><div class="detail-price">${displayPrice(initial,qty)}</div><div class="detail-price-note">${orderSummary(initial,qty)}</div></div>
 <form id="product-form" class="order-form">
 ${sizePicker(p)}
 ${p.category==='flyers'?`<div class="order-pair">${flyerPicker(initial)}${orderQuantity(p)}</div>`:p.quantityOptions?orderQuantity(p):''}
 ${fields.map(fieldMarkup).join('')}
 ${nameInput?`<div class="field" id="order-name" hidden><label for="brand-name">Name to print</label><input id="brand-name" name="brand" placeholder="Enter the exact lettering" maxlength="30" disabled><figure class="personalisation-preview" id="personalisation-preview" hidden><div class="personalisation-preview-art"></div><figcaption>Lettering preview · placement may vary</figcaption></figure></div>`:''}
 ${artworkOptions(p)}
 ${p.packSize?`<small>Each unit is one pack of ${p.packSize.toLocaleString('en-IN')} envelopes.</small>`:''}
 ${printSteps(p)}
 <div id="ib-bulk" aria-live="polite"></div>
 <div class="order-submit">${p.quantityOptions?'':orderQuantity(p)}<button type="submit" class="btn order-add">${icon('bag')}<span id="order-action">${p.price==null?'Add to quote':'Add to cart'}</span><span id="order-sum">${initial.price==null?'':money(productPaise(initial,null,qty)/100)}</span></button></div>
 <button type="submit" class="order-checkout" name="next" value="checkout">Continue to checkout ${icon('arrow')}</button>

 </form>
 <div class="details-list"><details><summary>Product details</summary><p>${esc(intro)}</p>${p.highlights?.length?`<ul>${p.highlights.map(h=>`<li>${esc(h)}</li>`).join('')}</ul>`:''}</details>
 ${careNotes(p)}<details><summary>Delivery & customisation</summary><p>Share your PIN code, preferred date and artwork with your request. We’ll confirm the available options, minimum order and delivery cost before production.</p></details></div>
 </div></div>
 <section class="section"><div class="section-head"><h2>Similar products</h2><a class="link" href="#${shopUrl(coll,p.category)}">View all ${icon('arrow')}</a></div>${productsGrid(relatedProducts(p))}</section></div>`;
}
function careNotes(p){
 if(['bottles','tumblers','mugs'].includes(p.category))return '<details><summary>Care & use</summary><p>Check the care label for your specific finish and lid. Confirm heat and dishwasher suitability with the team before use. Avoid abrasive cleaners on printed areas.</p></details>';
 if(['t-shirts','hoodies','bags'].includes(p.category))return '<details><summary>Fabric & care</summary><p>Confirm fabric weight and dimensions before approving your order. Follow the care label and avoid direct heat on printed artwork.</p></details>';
 if(p.division==='printing')return '<details><summary>Artwork checklist</summary><p>Confirm the trim size, print sides and bleed. Check spelling and image resolution at the final size, and supply fonts as outlines where possible.</p></details>';
 return '';
}
function sectionDescription(p){
 const descriptions={
  't-shirts':'Choose your preferred sizes and logo placement. For a team order, select mixed sizes and list the quantity for each.',
  hoodies:'Choose a size and a preferred decoration method for your team or event.',
  calendars:'Specify the calendar year and whether you want to use your logo, photographs or a full calendar layout.',
  bags:'Choose the number of printed sides and share the bag dimensions you need.',
  'wedding-cards':'Share the couple’s names, event date and wording to prepare your invitation.',
  flyers:'Select a paper weight and print quantity. Send the artwork at the final print size or request help with the layout.',
  catalogues:'Page count, cover stock and binding determine the final print quote.',
  letterheads:'Share your letterhead layout, paper size and preferred stock.',
  envelopes:'Choose artwork for your envelopes and include the return address or logo with your enquiry.',
  stamps:'Share the wording and desired impression size for an artwork proof.',
  stickers:'Specify the label dimensions, cut shape and finish for your packaging.'
 };
 return descriptions[p.category]||p.name;
}
// Checkout immediately after "Add" must not add the same selection twice.
const addedSelections=new WeakMap();
function alreadyAdded(form,item,checkout){
 const {key,...options}=item;
 const fingerprint=JSON.stringify(options);
 if(checkout&&addedSelections.get(form)===fingerprint){go('/checkout');return true}
 addedSelections.set(form,fingerprint);
 return false;
}
function submitProduct(form,checkout){
 const d=new FormData(form),p=currentProduct;
 if(!p)return;
 const gsm=p.category==='flyers'?paperWeight(d.get('gsm')):null;
 const size=String(d.get('size')||'');
 const split=size==='Mixed sizes'?String(d.get('split')||'').trim():'';
 const personalisation=[orderPreferences(p,d),split?'Size breakdown: '+split:''].filter(Boolean).join(' · ');
 const item={id:p.id,options:Object.fromEntries([...d.entries()].filter(([key])=>/^(option\d+|split)$/.test(key))),qty:productQuantity(p,selectedQuantity(d)),brand:String(d.get('brand')||'').trim(),color:selectedColor,size,personalisation,artworkName:currentArtwork||'',notes:String(d.get('notes')||'').trim(),gsm};
 addCartItem(p,item,form,checkout);
}
function addCartItem(p,item,form=null,checkout=false){
 if(availability?.soldOut.includes(p.id)){toast('Out of stock');return}
 const artwork=form?.querySelector?.('#artwork')?.files?.[0];
 if(artwork&&item.artworkName){
  item.attachment=holdFile(artwork);
 }
 item.key=JSON.stringify([item.id,item.brand,item.color,item.size,item.personalisation,item.artworkName,item.notes,item.gsm,...(item.attachment?[item.attachment]:[])]);
 if(saveEdit(item,form))return;
 if(form&&alreadyAdded(form,item,checkout))return;
 const previous=cart.find(x=>x.key===item.key);
 const capped=previous&&p.quantityOptions&&previous.qty+item.qty>p.quantityOptions.max;
 trackShop('Product added',{code:p.productNumber});
 if(previous)previous.qty=productQuantity(p,previous.qty+item.qty);
 else cart.push(item);
 persistCart();
 if(checkout&&!capped){go('/checkout');return}
 toast(capped?`Cart quantity set to the maximum of ${p.quantityOptions.max} ${quantityUnit(p)}.`:storageAvailable?`${p.name} added to your ${p.price==null?'quote':'cart'}.`:'Added for this session. Browser storage is unavailable.','/cart','View cart');
}
function checkoutItems(){
 return '<div class="checkout-items">'+cart.map(item=>{
  const p=cartProduct(item);
  const options=[item.size,orderOptions(item),item.brand,item.artworkName,item.notes].filter(Boolean).join(' · ');
  return '<div><strong>'+esc(p.name)+' × '+item.qty+'</strong><span>'+cartLinePrice(p,item.qty,item.size)+'</span><small>'+esc(options)+'</small></div>';
 }).join('')+'</div>';
}
function orderOptions(item){
 const gsm=item.gsm&&product(item.id)?.category==='flyers'?paperWeight(item.gsm)+' GSM':'';
 return [gsm,item.personalisation].filter(Boolean).join(' · ');
}
function savedPage(){return `<div class="wrap">${crumb([['Saved products',null]])}<div class="page-heading"><div class="eyebrow">Keep a little inspiration</div><h1>Your favourites.<span class="badge-count">${saved.length}</span></h1><p>${customerId?'Your account favourites.':'Your favourites on this device. Sign in to use a separate list across devices.'}</p></div>${saved.length?productsGrid(saved.map(product).filter(Boolean)):empty('Something will catch your eye.','Tap the heart on any product to save it here.','Find your favourites',shopUrl(),'heart')}</div>`}
function cartPrices(){
 let subtotalPaise=0,cardGstPaise=0,ordinarySubtotalPaise=0,low=0,high=0,unknown=false,gstExtra=false;
 for(const item of cart){
  const p=cartProduct(item);
  if(p.price!=null){
   const base=productPaise(p,item.size,item.qty);subtotalPaise+=base;
   if(p.card){cardGstPaise+=p.cardRate.gstPaise*item.qty;}else ordinarySubtotalPaise+=base;
   gstExtra||=p.gstExtra===true;
  }else{unknown=true;}
 }
 const gstPaise=cardGstPaise+Math.round(ordinarySubtotalPaise*18/100);
 return {subtotal:subtotalPaise/100,gst:gstPaise/100,total:(subtotalPaise+gstPaise)/100,low,high,unknown,gstExtra,partial:cart.some(item=>cartProduct(item).price==null)};
}
function rangeLabel({low,high,unknown}){
 if(!low)return 'To be quoted';
 return `${money(low)}${unknown?' onwards':`–${wholeRupees.format(high)}`}`;
}
function summary(action=true){
 const prices=cartPrices();
 const sellingTotal=prices.subtotal?`<div class="summary-row"><span>Subtotal before GST</span><span>${billingMoney(prices.subtotal)}</span></div>`:'';
 const guideTotal=!prices.subtotal?'<div class="summary-row"><span>Subtotal before GST</span><span>To be quoted</span></div>':'';
 const partialNote=prices.partial?(prices.subtotal?'Some items need a separate quote.':'We’ll confirm the price after reviewing your selection.'):'';
 const note=prices.subtotal?'Customisation and delivery are extra.':'We’ll confirm the total before production.';
 return `<aside class="summary-card"><h3>Your selection</h3>${action?'':checkoutItems()}
 <div class="summary-row"><span>Products</span><span>${cart.length}</span></div>
 ${cart.some(x=>x.card)?`<div class="summary-row"><span>Visiting cards</span><span>${cart.reduce((n,x)=>n+(x.card?normaliseCard(x.card,product(x.id).cardType).quantity*x.qty:0),0)}</span></div>`:''}${sellingTotal}${guideTotal}<div class="summary-row"><span>GST (18%)</span><span>${prices.subtotal?billingMoney(prices.gst):'Calculated after quote'}</span></div>${prices.subtotal?`<div class="summary-row total"><span>${prices.partial?'Priced items estimate':'Estimated total'} including GST</span><span>${billingMoney(prices.total)}</span></div>`:''}
 ${!prices.partial&&prices.total?couponBox(prices.total):''}
 ${partialNote?`<p class="summary-note">${partialNote}</p>`:''}
 ${action?`<a class="btn full" href="#/checkout">Continue to checkout ${icon('arrow')}</a><button type="button" class="link share-selection" data-share-cart>Share cart</button>`:''}
 <p class="summary-note">${note}</p></aside>`;
}
function cartLinePrice(p,quantity,size){
 const price=p.cardRate;
 if(p.card&&!price)return esc(guide(p));
 if(price)return pricePair(price.grossPaise*quantity/100)+'<small> incl. GST</small>';
 return linePrice(sizedProduct(p,size),quantity);
}
function cartPage(){return `<div class="wrap">${crumb([['Your cart',null]])}<div class="page-heading"><h1>Your cart</h1></div>${!cart.length?empty('Your cart is empty','Choose a product to get started.'): `<div class="cart-layout"><div><div class="cart-items">${cart.map((item,i)=>{const p=cartProduct(item);return `<article class="cart-item"><a class="cart-item-art" href="${productHref(p)}" aria-label="View ${esc(p.name)}">${productImage(p,{eager:i<3})}</a><div>${productNumber(p)}<h3><a href="${productHref(p)}">${esc(p.name)}</a></h3><p>${esc([orderOptions(item),item.brand].filter(Boolean).join(' · '))} ${item.size?' · '+esc(item.size):''}</p>${item.artworkName?`<p>${esc(item.artworkName)} · ${pendingFiles.has(item.attachment)||pendingFiles.has(item.backAttachment)?'Selected, send on receipt':'Reselect on receipt'}</p>`:''}${p.quantityOptions?quantitySelect(p,item.qty,i):`<div class="qty"><button data-action="cart-minus" data-index="${i}" aria-label="Decrease quantity for ${esc(p.name)}">−</button><input type="number" min="${p.bulkMin||1}" max="10000" step="1" value="${item.qty}" data-cart-quantity="${i}" aria-label="Quantity for ${esc(p.name)}"><button data-action="cart-plus" data-index="${i}" aria-label="Increase quantity for ${esc(p.name)}">+</button></div>`}${p.card?`<small class="limit-note">Batches of ${p.card.quantity} cards · ${p.card.quantity*item.qty} cards total</small>`:p.packSize?`<small class="limit-note">Packs of ${p.packSize.toLocaleString('en-IN')} envelopes · ${(p.packSize*item.qty).toLocaleString('en-IN')} envelopes total</small>`:p.unit==='pack of 100'?'<small class="limit-note">Packs of 100 cards</small>':''}<div data-bulk-slot="${i}"></div></div><div class="cart-item-end"><strong>${cartLinePrice(p,item.qty,item.size)}</strong>${p.price!=null&&!p.card?`<small style="display:block;margin-top:5px">${p.sheetPricing?.mode==='total'?'Flat price':unitMoney(unitPrice(p,item.size,item.qty))+' × '+item.qty}</small>`:''}${item.kit?'':`<button class="link edit-line" data-edit-line="${i}">Edit options</button>`}<button class="remove-btn" data-action="remove"  data-index="${i}">Remove</button></div></article>`}).join('')}</div><a class="link cart-bottom-link" href="#${shopUrl()}">Add products ${icon('arrow')}</a> <button class="link ib-empty-cart" type="button" data-clear-bag>Clear cart</button></div>${summary()}</div>`}</div>`}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-clear-bag]')&&confirm('Remove all items from your cart?')){
  cart=[];checkoutDraft=null;persistCart();render();
 }
});
function inputField(id,label,type='text',value='',extra=''){return `<div class="field"><label for="${id}">${label}</label><input type="${type}" id="${id}" name="${id}" value="${esc(value)}" ${extra}></div>`}
function deliveryDay(){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
function quoteOptions(d={}){
 return `<label class="check-line quote-volume"><input type="checkbox" name="bulkPricing" value="Please check volume pricing for these quantities." ${d.bulkPricing?'checked':''}><span>Ask about bulk pricing for my quantities</span></label>`;
}
function deliveryForm(d){
 const later=d.deliveryMode==='later';
 const states=window.INKBYTE.deliveryStates||[];
 return `<section class="ib-delivery" aria-labelledby="delivery-heading">
 <h2 id="delivery-heading">Delivery address</h2>
 <div class="ib-delivery-options">
 <label><input type="radio" name="deliveryMode" value="address" ${later?'':'checked'}> Add full address</label>
 <label><input type="radio" name="deliveryMode" value="later" ${later?'checked':''}> Share address later</label>
 </div>
 ${inputField('postcode','PIN code *','text',d.postcode,'required pattern="[1-9][0-9]{5}" inputmode="numeric" maxlength="6" autocomplete="shipping postal-code" placeholder="6-digit Indian PIN" title="Enter a valid six-digit Indian PIN code."')}
 <fieldset id="delivery-fields" ${later?'hidden disabled':''}>
 ${inputField('address','Flat, house number or building *','text',d.address,'required pattern=".*\\S.*" maxlength="300" autocomplete="shipping address-line1" placeholder="e.g. Flat 204, Lake View Apartments"')}
 ${inputField('locality','Street, area or locality *','text',d.locality,'required pattern=".*\\S.*" maxlength="180" autocomplete="shipping address-line2" placeholder="e.g. 5th Main Road, Peenya"')}
 ${inputField('landmark','Landmark (optional)','text',d.landmark,'maxlength="180" placeholder="Nearby shop, school or junction"')}
 <div class="form-row">
 ${inputField('city','City or town *','text',d.city,'required pattern=".*\\S.*" maxlength="100" autocomplete="shipping address-level2"')}
 <div class="field"><label for="state">State or union territory *</label><select id="state" name="state" autocomplete="shipping address-level1" required>
 <option value="">Select state or UT</option>${states.map(name=>`<option ${d.state===name?'selected':''}>${esc(name)}</option>`).join('')}</select></div>
 </div>
 <small>Country · India</small>
 </fieldset>
 <p id="delivery-later" ${later?'':'hidden'}>We’ll use your PIN for the estimate and ask for the full address before dispatch.</p>
 </section>`;
}
document.addEventListener('change',e=>{
 if(e.target.name!=='deliveryMode'||e.target.form?.id!=='checkout-form')return;
 const later=e.target.value==='later';
 const fields=$('#delivery-fields');
 fields.hidden=fields.disabled=later;
 $('#delivery-later').hidden=!later;
});
function checkoutPage(){
 if(!cart.length)return `<div class="wrap">${crumb([['Checkout',null]])}${empty('Your cart is waiting.','Choose your products before requesting a quote.')}</div>`;
 const d=checkoutDraft||{};
 return `<div class="wrap">${crumb([['Your cart','/cart'],['Checkout',null]])}
 <div class="page-heading"><h1>Contact & delivery</h1></div>
 <div class="checkout-steps"><span class="current">01 · Your details</span>${icon('chevron')}<span>02 · Review & submit</span></div>
 <div class="cart-layout"><form id="checkout-form" class="form-panel"><h2>Contact details</h2><div class="form-fields">
 <div class="form-row">${inputField('name','Full name *','text',d.name,'required maxlength="100" autocomplete="name"')}${inputField('phone','Phone number *','tel',d.phone,'required pattern="[+0-9 \\(\\)\\-]{7,20}" maxlength="20" autocomplete="tel"')}</div>
 <div class="form-row">${inputField('email','Email (optional)','email',d.email,'maxlength="150" autocomplete="email"')}${inputField('company','Company (optional)','text',d.company,'maxlength="150" autocomplete="organization"')}</div>
 <div id="ib-address-slot"></div>
 ${deliveryForm(d)}
 ${inputField('requiredDate','Preferred delivery date (optional)','date',d.requiredDate,'min="'+deliveryDay()+'"')}
 <div class="field"><label for="checkout-notes">Any other details?</label><textarea id="checkout-notes" name="notes" maxlength="2000" placeholder="Packaging ideas or special requirements…">${esc(d.notes||'')}</textarea></div>${quoteOptions(d)}
 <label class="check-line"><input type="checkbox" name="acknowledge" required><span>I agree to receive a final quote before production.</span></label>
 <button class="btn full" type="submit">Review & continue ${icon('arrow')}</button></div></form>${summary(false)}</div></div>`;
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-edit-checkout]')&&request&&!request.sent)checkoutDraft={...request.contact};
});
function checkoutReview(){return checkoutPage()}
function isOrder(r){
 if(r.sent&&r.receivedAs)return r.receivedAs==='Order';
 return !!(r.items?.length && r.totalIncludingGst>0 && !r.partialTotal && !r.contact?.bulkPricing);
}
function requestPage(){
 const r=request;
 if(!r?.reference)return `<div class="wrap">${crumb([['Your request',null]])}${empty('Your next idea starts here.','Build a selection or tell us about your project.','Plan a custom order','/quote','mail')}</div>`;
 const order=isOrder(r),sent=r.sent===true;
 const title=sent?(order?'Order received':'Enquiry received'):(order?'Review your order':'Review your enquiry');
 const c=r.contact||{};
 const address=[c.address,c.locality,c.landmark&&'Landmark · '+c.landmark,[c.city,c.state].filter(Boolean).join(', '),c.postcode&&c.postcode+' · India',c.deliveryMode==='later'&&'Full address to follow'].filter(Boolean).join('\n');
 const details=Object.entries({name:c.name,phone:c.phone,email:c.email,company:c.company,delivery:address,preferredDate:c.requiredDate,interest:c.interest,quantity:c.quantity,message:c.message,notes:c.notes,bulkPricing:c.bulkPricing})
  .filter(([,v])=>v).map(([k,v])=>`<div><dt>${esc(k.replace(/([A-Z])/g,' $1'))}</dt><dd>${esc(v)}</dd></div>`).join('');
 const lines=(r.items||[]).map(x=>{
  const p=product(x.id);
  return `<li class="ib-review-line">${p?productImage(p,{small:true}):''}<div><strong>${esc(x.productNumber)} · ${esc(x.name)} × ${esc(x.qty)}</strong><small>${esc([x.pricingUnit,x.size,orderOptions(x),x.brand,x.notes,x.artworkName].filter(Boolean).join(' · '))}</small></div></li>`;
 }).join('');
 return `<div class="wrap">${crumb([[sent?'Receipt':'Review',null]])}<section class="success-panel ib-receipt">
 <div class="reference-code">${esc(r.reference)}</div><h1>${title}</h1>
 <p role="status" data-submit-status>${sent?'Keep this reference for updates.':'Review your details. No payment due now.'}</p>
 ${sent?'<div id="ib-receipt-slot"></div>':''}
 <details class="ib-review" ${sent?'':'open'}><summary>${sent?'Original request & delivery':'Items & delivery'}</summary>
 ${lines?'<ul>'+lines+'</ul>':''}
 ${r.totalIncludingGst?`<strong>${r.partialTotal?'Priced items only':'Estimate'} incl. GST · ${billingMoney(r.totalIncludingGst)}</strong><small>Customisation and delivery are extra.</small>`:''}
 ${r.discount?'<p>'+esc(r.coupon)+' · −'+billingMoney(r.discount/100)+' · After discount '+billingMoney((Math.round(r.totalIncludingGst*100)-r.discount)/100)+'</p>':''}
 <dl>${details}</dl>
 ${!sent&&r.items?.length&&r.cartSnapshot===selectionKey(cart)?'<a class="link" data-edit-checkout href="#/checkout">Edit address & contact details</a> <a class="link" href="#/cart">Edit cart</a>':''}</details>
 <div class="hero-actions">
 ${sent?'':`<button class="btn full" type="button" data-submit-request>${order?'Submit order':'Submit enquiry'} ${icon('arrow')}</button>
 `}
 <button class="btn light" data-action="download-request">${sent?'Original request PDF':'Save PDF'} ${icon('download')}</button><a class="btn light" href="#${shopUrl()}">Keep exploring ${icon('arrow')}</a></div>
 <p>${r.persisted===false?'Save a PDF before leaving this page.':'<a class="link" href="#/history">Saved requests</a>'}</p>
 </section></div>`;
}
function businessLocation(){
 const business=window.INKBYTE.business;
 if(!business)return '';
 const a=business.address;
 return `<address class="ib-location">${esc(a.streetAddress)}<br>${esc(a.addressLocality)}, ${esc(a.addressRegion)} ${esc(a.postalCode)}, India<br><a href="${esc(business.maps)}" target="_blank" rel="noopener noreferrer">View Inkbyte on Google Maps ${icon('arrow')}</a></address>`;
}
function enquiryPage(kind){const quote=kind==='quote';return `<div class="wrap">${crumb([[quote?'Bulk & custom orders':'Contact us',null]])}<section class="split-content section" style="padding-top:18px"><div class="quote-copy"><div class="eyebrow">${quote?'Inkbyte · Bengaluru':'Peenya · Bengaluru'}</div><h1>${quote?'Bulk print & gift quotes':'Contact Inkbyte'}</h1><p>${quote?'Include your quantity, budget and preferred delivery date.':'Have a question about a product, personalisation or a project? Send your enquiry below.'}</p><p class="contact-email"><a href="mailto:support@inkbyte.co">${icon('mail')} support@inkbyte.co</a><a href="tel:+919606796764">${icon('chat')} +91 96067 96764</a></p>${quote?'':businessLocation()}<div class="art-panel">${productImage(product(quote?'blue-notebook-card-holder-four-piece-gift-set':'dw-white-flip-spout-travel-tumbler'))}</div></div><form id="enquiry-form" ${window.INKBYTE_BUILD?'inert':''} class="form-panel" data-kind="${kind}"><h2>${quote?'Tell us about your project.':'How can we help?'}</h2><div class="preview-notice">Review, then submit directly to Inkbyte.</div><div class="form-fields"><div class="form-row">${inputField('name','Your name *','text','','required maxlength="100" autocomplete="name"')}${inputField('company','Company / organisation','text','','maxlength="150" autocomplete="organization"')}</div><div class="form-row">${inputField('email','Email address (optional)','email','',' maxlength="150" autocomplete="email"')}${inputField('phone','Phone number *','tel','','required pattern="[+0-9 \\(\\)\\-]{7,20}" maxlength="20" autocomplete="tel"')}</div><div class="form-row"><div class="field"><label for="interest">I’m interested in</label><select id="interest" name="interest">${['Corporate gifts','Print & stationery','Clothing & bags','Wedding invitations','Gift hampers',...(quote?[]:['Order status','Product feedback']),'Something else'].map(x=>`<option>${x}</option>`).join('')}</select></div>${inputField('quantity','Approximate quantity','number','','min="1" max="100000" step="1" placeholder="e.g. 100"')}</div>${quote?`<div class="form-row">${inputField('postcode','Delivery PIN (optional)','text','','pattern="[1-9][0-9]{5}" inputmode="numeric" maxlength="6" autocomplete="postal-code" title="Enter a six-digit Indian PIN code."')}${inputField('requiredDate','Preferred date','date','','min="'+deliveryDay()+'"')}</div>${quoteOptions()}`:''}<div class="field"><label for="message">Tell us a little more *</label><textarea id="message" name="message" required minlength="10" maxlength="4000" placeholder="Your products, budget, occasion and any personal touches you have in mind…"></textarea></div><label class="check-line"><input type="checkbox" required><span>Inkbyte may contact me about this enquiry.</span></label><button class="btn full" type="submit">Review enquiry ${icon('arrow')}</button></div></form></section></div>`}
function shoppingGuide(privacy){
 const topics=privacy?[
  ['Using your information','Your cart, saved products, recent searches, viewed items, design drafts and up to eight recent quotation drafts including contact information can be stored in this browser. Clear site data in your browser to remove them. Signed-in drafts are cleared on sign-out. Firebase handles email sign-in and stores only your account favourites and quote references for syncing. Remove these with the heart and account controls. Clearing browser data does not delete your account. For account deletion, contact support@inkbyte.co.'],
  ['Sharing an enquiry','When you sign in, Inkbyte records your account email and sign-in time for customer support. Submitting an enquiry stores your contact details, product choices and notes with Inkbyte for follow-up and order management. Deleting a draft does not delete a submitted enquiry. Contact support@inkbyte.co to request removal. Inkbyte receives your details when you submit on the website. Artwork sent from a receipt is stored privately with your order. Signed-in users can save and remove addresses. Public reviews are moderated and shown without your name. Never share your receipt access. Avoid including sensitive details in artwork or notes.'],
  ['Analytics and external services','This store uses Vercel Analytics for site usage statistics. Opening a WhatsApp link shares the prepared link with WhatsApp. WhatsApp handles messages under its own privacy terms. You can also contact us directly by email.'],
  ['Prices and artwork','Prices apply to the displayed quantity and options. Check GST, branding, delivery and availability in the final quote. Only share artwork you have permission to use. Review names, dimensions, colours and spelling before approval.']
 ]:[
  ['Shipping and delivery','Include your delivery PIN, quantity and preferred arrival date in the quote request. Ask for delivery cost and production time before confirming. A preferred date is a request until the team confirms it.'],
  ['Changes and cancellations','Send your reference number and requested change as soon as possible. The team will check production status and confirm what can still be changed or cancelled.'],
  ['Returns and refunds','Ask the team to confirm the terms for your specific product before ordering. For missing, incorrect or damaged items, include the order reference and photos so the team can review the issue.'],
  ['Order updates','For a confirmed order, contact the team with your reference to request a dispatch or tracking update. A saved quotation alone does not place an order.']
 ];
 return `<section class="wrap ib-guide"><h1>${privacy?'Privacy & ordering terms':'Delivery, changes & returns'}</h1>${topics.map(([heading,body])=>`<h2>${heading}</h2><p>${body}</p>`).join('')}<h2>Talk to Inkbyte</h2><p><a href="mailto:support@inkbyte.co">support@inkbyte.co</a> · <a href="tel:+919606796764">+91 96067 96764</a></p><a href="/contact" class="btn">Contact the team</a></section>`;
}
function aboutPage(){
 return `<section class="about-hero"><div class="wrap about-hero-inner"><div>
  <div class="eyebrow">About Inkbyte</div><h1>Printing & gifting <em>in Bengaluru.</em></h1>
  <p>Based in Peenya, Inkbyte helps businesses and individuals personalise print and gifts. Choose a paper finish for your visiting cards or put together a welcome kit for an entire team.</p>
  <a class="btn" href="/collections/all">Explore our products ${icon('arrow')}</a></div>
  <div class="about-art">${productImage(product('grey-notebook-bottle-and-pen-gift-set'))}</div></div></section>
  <div class="wrap"><div class="editorial-text"><h2>From artwork to quotation</h2>
  <p>For <a class="link" href="/collections/printing">custom printing</a>, choose your format, quantity and finish. For <a class="link" href="/collections/corporate">corporate gifts</a>, start with your budget per person and the items you want to brand.</p>
  <p>Review your selection and submit it here. Our team will confirm the branding, final cost and delivery details before you order.</p>
  <a class="link" href="/quote">Request a bulk quote ${icon('arrow')}</a></div>
  <div class="cta-band"><div><h2>Inkbyte in Peenya</h2>${businessLocation()}</div><a class="btn" href="/contact">Contact Inkbyte ${icon('arrow')}</a></div></div>`;
}
const FAQ=[['Ordering & enquiries',[
['How do I request a quote?','Add products and quantities to your cart, enter your contact details and review your quotation. Select Submit enquiry or Submit order. Keep the reference shown after Inkbyte receives it.'],
['Is my order confirmed at checkout?','Checkout sends your request. We confirm availability, customisation, total and delivery before payment.']]],['Artwork & personalisation',[
['How do I supply my artwork?','Add your requirements on the product page. The artwork preview stays on your device. Use Attach artwork on your receipt to send a PDF, JPG, PNG or WebP up to 3 MB per file. Email other files with your reference. Approve the final artwork before production.'],
['Are the images actual product photos?','Product galleries use AI-enhanced studio illustrations. Confirm the final colour, finish, dimensions and contents with INKBYTE.']]],['Pricing & delivery',[
['How are prices and GST calculated?','Confirmed product prices are shown in INR. Products without a confirmed price show Request price. Your bill adds quantities first, then 18% GST to the priced subtotal. Unpriced items are excluded until quoted. Personalisation and delivery charges require confirmation.'],
['How does visiting card quantity work?','For products labelled pack of 100, one quantity means one pack of 100 cards.'],
['When will my order arrive?','Share your destination and required date. INKBYTE must confirm the production time, delivery estimate and shipping charge before your order is final.'],
['What are the return and cancellation terms?','Contact INKBYTE for the terms applicable to your selection before confirming an order. Published return and cancellation terms are not yet available.']]],['Your saved information',[
['Can I download my quotation?','Yes. Use Save PDF on the request page for a copy of your selection, quantities and estimated charges. It is not a tax invoice or an order confirmation.'],
['Are my details saved across devices?','With a verified account, favourites and quote reference numbers sync across devices. The cart and full drafts stay in your browser. Guest favourites are kept separate.'],
['How do I remove saved information?','Use Clear my saved data below to remove your cart, favourites and quotation drafts from this browser.']]]];
function helpPage(params){const topic=params.get('topic');return `<div class="wrap help-layout">${crumb([['A little help',null]])}<div class="page-heading"><div class="eyebrow">The details, explained</div><h1>Ordering from Inkbyte</h1><p>Answers about products, customisation, pricing and delivery.</p></div>${FAQ.map(([title,qs],gi)=>`<section class="faq-group"><h2>${title}</h2>${qs.map(([q,a],i)=>`<details ${(topic==='artwork'&&gi===1&&i===0)||(topic==='delivery'&&gi===2&&i===0)?'open':''}><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>`).join('')}<button class="btn light" data-action="clear-local">Clear my saved data ${icon('close')}</button><section style="margin-top:35px"><div class="cta-band"><div><h2>Still a little curious?</h2><p>Contact our team online.</p></div><a class="btn" href="/contact">Let’s talk ${icon('arrow')}</a></div></section></div>`}
function notFound(){return `<div class="wrap section">${empty('That page has moved on.','There are plenty more good things to discover.','Back to the collection',shopUrl(),'search')}</div>`}
const initialPageTitle=window.INKBYTE_NEXT?document.title:'';
function render(){$('.filter-sheet')?.close();closeSearch();closeImageViewer();closeDrawer();currentProduct=null;const r=route();
 // Keep the first grid, its images and scroll position. Filters and browser
 // history restores can require a different order or a larger batch.
 const main=$('#main');
 const reuse=main.hasAttribute('data-initial-grid')&&!location.hash&&!history.state?.shopReturn&&r.path==='/shop';
 let html,title='INKBYTE | Personalised Gifts & Custom Print';if(r.path==='/')html=window.INKBYTE_NEXT?'':homePage();else if(r.path==='/shop'){
 const before=r.params.toString();
 const view=shopView(r.params);
 if(location.hash && before!==r.params.toString())history.replaceState(history.state,'','#'+shopPath(r.params));
 if(reuse)visibleItems=view.items;
 else html=shopPage(r.params,view);
 title=(view.query?'Search':view.selected?.name||collectionData[view.collection].name)+' | INKBYTE';
}else if(r.path.startsWith('/product/')){const id=r.path.split('/')[2];html=productPage(id,r.params.get('gsm'));title=(product(id)?.name||'Product')+' | INKBYTE'}else if(r.path==='/saved'){html=savedPage();title='Your saved products | INKBYTE'}else if(r.path==='/cart'){html=cartPage();title='Your cart | INKBYTE'}else if(r.path==='/checkout'){html=checkoutPage();title='Quote request | INKBYTE'}else if(r.path==='/checkout/review'){html=checkoutReview();title='Review your request | INKBYTE'}else if(r.path==='/quote'||r.path==='/contact'){html=enquiryPage(r.path.slice(1));title=(r.path==='/quote'?'Plan a custom order':'Contact')+' | INKBYTE'}else if(['/privacy','/guidance'].includes(r.path)){html=shoppingGuide(r.path==='/privacy');title='Shopping guide | INKBYTE'}else if(r.path==='/about'){html=aboutPage();title='Our story | INKBYTE'}else if(r.path==='/help'){html=helpPage(r.params);title='A little help | INKBYTE'}else if(r.path==='/hamper'){html=hamperPage();title='Build a gift hamper | INKBYTE'}else if(r.path==='/history'){html=historyPage();title='Saved requests | INKBYTE'}else if(r.path==='/request'){html=requestPage();title='Your quotation | INKBYTE'}else html=notFound();main.removeAttribute('data-initial-grid');
 if(!reuse)main.innerHTML=html;
 else for(const img of main.querySelectorAll('img[data-product-image]')){
  if(img.complete&&!img.naturalWidth)recoverImage(img);
 }
 initCardPage();enhancePage(r);compareBar();locateOrder();applyAvailability();recoverCart();
 document.title=initialPageTitle&&!location.hash?initialPageTitle:title;
 updateCounters();const current='#'+r.path+(r.params.toString()?'?'+r.params.toString():'');$$('.desktop-nav a').forEach(a=>{const active=a.getAttribute('href')===current||r.path==='/shop'&&a.getAttribute('href')==='/collections/'+(r.params.get('category')||r.params.get('collection')||'all');a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});$$('.search-form input').forEach(x=>x.value=r.path==='/shop'?r.params.get('q')||'':'');if(!reuse){window.scrollTo({top:0,behavior:'instant'});main.focus({preventScroll:true})}if(r.path==='/shop')restoreShopPosition();}
function updateFilter(key,value){go(shopPath(route().params,{[key]:value}))}
function refreshArt() {
 if (!currentProduct) return;
 const preview = $('#personalisation-preview');
 if(!$('#brand-name').value.trim()){preview.hidden=true;return}
 preview.querySelector('.personalisation-preview-art').innerHTML = art(currentProduct.art, {
  label: $('#brand-name').value || 'inkbyte',
  color: selectedColor,
  title: currentProduct.name + ' personalisation sketch',
 });
 preview.hidden = false;
}
let cartStored=true;
function recoverCart(){
 $('#ib-resume')?.remove();
 const path=route().path;
 let updated=readStore('cart-updated',0);
 if(cart.length&&!updated){
  updated=Date.now()-1800000;
  if(!writeStore('cart-updated',updated))return;
 }
 if(!cart.length||!updated||readStore('cart-dismissed',0)===updated)return;
 if(path==='/cart'||path.startsWith('/checkout')){
  if(Date.now()-updated>=1800000)writeStore('cart-dismissed',updated);
  return;
 }
 if(Date.now()-updated<1800000||!['/','/shop','/saved'].includes(path)&&!path.startsWith('/product/'))return;
 const bar=document.createElement('aside');
 bar.id='ib-resume';
 bar.innerHTML='<span>Your cart is saved on this device.</span><button type="button" class="link">Resume cart ('+cart.length+')</button><button type="button" aria-label="Dismiss saved cart reminder">×</button>';
 const [resume,dismiss]=bar.querySelectorAll('button');
 dismiss.onclick=()=>{writeStore('cart-dismissed',updated);bar.remove()};
 resume.onclick=()=>{dismiss.click();go('/cart')};
 document.body.append(bar);
}
function persistCart(){
 offer=null;
 writeStore('cart-updated',cart.length?Date.now():0);
 if(typeof document.querySelector==='function')$('#ib-resume')?.remove();
 for(const row of cart)if(!row.bagLine)row.bagLine=makeReference();
 cartStored=writeStore('cart',cart);
 if(!cartStored&&!cart.length)try{localStorage.removeItem('inkbyte-v1-cart')}catch{}
 updateCounters();
 trackShop('Cart updated',{items:cart.length});
}
function finishBag(r){
 if(!r.cartSnapshot||!r.items?.length)return;
 const latest=cartStored?readCart():cart;
 const submitted=new Map(r.items.map(item=>[item.bagLine||item.key,item]));
 cart=latest.flatMap(row=>{
  const match=submitted.get(row.bagLine||row.key);
  if(!match||row.key!==match.key||String(row.artworkName||'')!==String(match.artworkName||'')||String(row.notes||'')!==String(match.notes||''))return [row];
  if(row.qty===match.qty)return [];
  if(row.qty<match.qty)return [row];
  const qty=row.qty-match.qty;
  return [{...row,qty:productQuantity(product(row.id),qty),bagLine:makeReference()}];
 });
 checkoutDraft=null;
 persistCart();
 if(route().path==='/cart'||route().path==='/checkout')render();
}
function makeReference(){
 if(typeof crypto!=='undefined'&&crypto.getRandomValues)
  return 'IB-QUOTE-'+Array.from(crypto.getRandomValues(new Uint8Array(9)),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
 return 'IB-QUOTE-'+Date.now().toString(36).toUpperCase()
}
function saveRequest(value){value.persisted=true;const recent=draftRows();request=value;const ok=writeStore('request',request);if(ok)writeStore('history',[value,...recent].slice(0,8));if(!ok){request.persisted=false;toast('Browser storage is unavailable. Download your request to keep a copy.')}go('/request')}
function openDrawer(search=false){drawerOpener=document.activeElement;$('#drawer-backdrop').classList.add('open');document.body.classList.add('no-scroll');$$('[data-action="menu"]').forEach(x=>x.setAttribute('aria-expanded','true'));setTimeout(()=>{const target=search?$('#mobile-drawer input'):$('#mobile-drawer [data-action="close-menu"]');target?.focus({preventScroll:true})},20)}
function closeDrawer(){const el=$('#drawer-backdrop');if(!el?.classList.contains('open'))return;el.classList.remove('open');document.body.classList.remove('no-scroll');$$('[data-action="menu"]').forEach(x=>x.setAttribute('aria-expanded','false'));drawerOpener?.focus({preventScroll:true})}
document.addEventListener('click',e=>{const anchor=e.target.closest('#mobile-drawer a');if(anchor)closeDrawer();if(e.target.id==='drawer-backdrop')closeDrawer();const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action,id=b.dataset.id,index=Number(b.dataset.index);if(action==='quick-add')addPlainProduct(b);else if(action==='image-enlarge'){openImageViewer(b.closest('[data-gallery]'),b)}else if(action==='image-close'){closeImageViewer()}else if(action.startsWith('gallery-')){const gallery=b.closest('[data-gallery]');const current=Number(gallery?.dataset.galleryIndex||0);selectGalleryImage(gallery,action==='gallery-select'?index:current+(action==='gallery-next'?1:-1))}else if(action==='menu')openDrawer();else if(action==='search-menu')openDrawer(true);else if(action==='close-menu')closeDrawer();else if(action==='save'){const selected=saved.includes(id);saved=selected?saved.filter(x=>x!==id):[...saved,id];if(customerId)accountChange('saved',id,!selected);else writeStore('saved',saved);updateCounters();$$(`.save-btn[data-id="${id}"]`).forEach(x=>{x.classList.toggle('selected',!selected);x.setAttribute('aria-pressed',String(!selected));x.setAttribute('aria-label',`${selected?'Save':'Unsave'} ${product(id).name}`)});if(route().path==='/saved')render();toast(selected?'Removed from your favourites.':'Saved a little inspiration.','/saved','View saved')}else if(action==='filters')openShopFilters();else if(action==='colour'){selectedColor=b.dataset.color;$$('.swatch').forEach(x=>{const selected=x===b;x.classList.toggle('active',selected);x.setAttribute('aria-pressed',String(selected))});refreshArt()}else if(action==='product-plus'||action==='product-minus'){const q=$('#product-quantity');q.value=productQuantity(currentProduct,Number(q.value)+(action.endsWith('plus')?1:-1));updateProductQuantityPrice()}else if(['cart-plus','cart-minus','remove'].includes(action)){if(!cart[index])return;if(action==='remove'){
 const [removed]=cart.splice(index,1);
 if(removed.kit&&removed.notes){
  const next=cart.find(x=>x.kit===removed.kit);
  if(next)next.notes=removed.notes;
 }
 }else updateLineQuantity(index,cart[index].qty+(action==='cart-plus'?1:-1)*(product(cart[index].id).quantityOptions?.step||1));persistCart();render()}else if(action==='save-checkout'){if(checkoutDraft&&cart.length)saveCheckoutRequest()}else if(action==='download-request')downloadQuotationPdf();else if(action==='clear-local'){clearSessionDrafts();if(!customerId)saved=[];cart=[];request=null;editLine=null;checkoutDraft=null;try{for(const key of Object.keys(localStorage))if(key.startsWith('inkbyte-v1-card-draft-'))localStorage.removeItem(key);['saved','cart','request','history','viewed','searches','compare'].forEach(k=>localStorage.removeItem('inkbyte-v1-'+k))}catch{}updateCounters();toast('Local data cleared. Account favourites and reference numbers are unchanged.')}});
document.addEventListener('keydown', e => {
 if(e.key==='Enter'&&e.target.matches?.('[data-manual-cart]')){
  e.preventDefault();e.target.blur();return;
 }
 const gallery = e.target.closest('[data-gallery]');
 if (!gallery || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
 const views = productViews(product(gallery.dataset.gallery));
 if (views.length < 2) return;
 e.preventDefault();
 const current = Number(gallery.dataset.galleryIndex);
 const next = e.key === 'Home' ? 0 : e.key === 'End' ? views.length-1 : current+(e.key==='ArrowRight'?1:-1);
 selectGalleryImage(gallery, next);
});
let gallerySwipe = null;
document.addEventListener('pointerdown', e => {
 const stage = e.target.closest('[data-gallery] .detail-art');
 if (!stage || stage.querySelector('.magnified') || e.target.closest('button:not(.detail-artwork)') || !e.isPrimary || !['touch','pen'].includes(e.pointerType)) return;
 gallerySwipe = {gallery:stage.closest('[data-gallery]'),id:e.pointerId,x:e.clientX,y:e.clientY};
}, {passive:true});
document.addEventListener('pointerup', e => {
 if (!gallerySwipe || e.pointerId !== gallerySwipe.id) return;
 const {gallery,x,y} = gallerySwipe;
 gallerySwipe = null;
 if (!gallery.isConnected) return;
 const dx=e.clientX-x,dy=e.clientY-y;
 if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy)*1.4) {
  galleryClickBlockedUntil = Date.now() + 450;
  selectGalleryImage(gallery, Number(gallery.dataset.galleryIndex)+(dx<0?1:-1));
 }
}, {passive:true});
document.addEventListener('pointercancel', () => {gallerySwipe=null}, {passive:true});
document.addEventListener('input',e=>{if(e.target.id==='brand-name')refreshArt();if(e.target.id==='product-quantity'||e.target.name==='customQuantity')updateProductQuantityPrice()});
document.addEventListener('change',async e=>{const el=e.target;if(el.dataset.flyerId)updateFlyerCard(el);
 if(el.tagName==='SELECT'&&(el.id==='product-quantity'||el.dataset.cartQuantity!==undefined)){
  setManualQuantity(el);
  if(el.value==='custom')return;
 }
 if(el.dataset.manualCart!==undefined){
  const i=Number(el.dataset.manualCart);
  if(!cart[i])return;
  if(!el.validity.valid){
   el.value=cart[i].qty;
   toast('Enter a whole number from '+el.min+' to '+el.max+'.');
   return;
  }
  updateLineQuantity(i,el.value);persistCart();render();return;
 }
 if(el.form?.id==='product-form'){
  if(el.id==='envelope-count'){
   const qty=$('#product-quantity');
   if(!el.value){qty.focus();qty.select();return}
   qty.value=el.value;
  }
  if(el.id==='product-quantity')el.value=productQuantity(currentProduct,el.value);
  updateProductQuantityPrice();
 }
 if(el.name==='sort')updateFilter('sort',el.value);if(el.dataset.cartQuantity!==undefined){const i=Number(el.dataset.cartQuantity);if(cart[i]){updateLineQuantity(i,el.value);persistCart();render()}}if(el.id==='artwork'){const f=el.files[0],status=$('#file-status');currentArtwork=null;status.textContent='';if(!f)return;if(!['application/pdf','image/png','image/jpeg','image/webp'].includes(f.type)||!f.size||f.size>3*1024*1024){status.textContent='Choose a PDF, PNG, JPG or WebP up to 3 MB.';el.value='';return}
 if(f.type==='application/pdf'){
  currentArtwork=f.name;status.textContent=f.name+' · PDF selected, ready to send from your receipt.';return
 }
 const img=document.createElement('img');const url=URL.createObjectURL(f);img.src=url;img.className='upload-preview';img.alt='Your chosen artwork, visible only on this device';img.onload=()=>URL.revokeObjectURL(url);img.onerror=()=>{URL.revokeObjectURL(url);if(el.files[0]!==f)return;currentArtwork=null;status.textContent='This image could not be opened. Choose a different image.';el.value=''};currentArtwork=f.name;status.textContent=f.name+' · local preview only';status.append(img);logoMockup(currentProduct,f,status)}});
document.addEventListener('submit',e=>{const f=e.target;if(f.matches('.search-form')){e.preventDefault();const q=new FormData(f).get('q').trim();rememberSearch(q);closeSearch();closeDrawer();go(searchDestination(q));return}if(f.id==='product-form'){e.preventDefault();submitProduct(f,e.submitter?.value==='checkout');return}if(f.id==='checkout-form'||f.id==='enquiry-form'){
 e.preventDefault();
 const fields=f.elements;
 for(const [input,valid,message] of [
  [fields.namedItem('name'),v=>!!v.trim(),'Enter your name.'],
  [fields.namedItem('phone'),v=>v.replace(/\D/g,'').length>=7,'Enter at least seven digits.'],
  [fields.namedItem('message'),v=>v.trim().length>=10,'Enter at least 10 characters.']
 ]){
  if(input&&!valid(input.value)){
   input.setCustomValidity(message);input.reportValidity();
   input.addEventListener('input',()=>input.setCustomValidity(''),{once:true});
   return;
  }
 }
}
if(f.id==='checkout-form'){e.preventDefault();checkoutDraft=Object.fromEntries(new FormData(f).entries());saveCheckoutRequest();return}if(f.id==='enquiry-form'){e.preventDefault();saveRequest({reference:makeReference(),type:f.dataset.kind==='quote'?'Custom order preview':'Enquiry preview',createdAt:new Date().toISOString(),contact:Object.fromEntries(new FormData(f).entries()),items:[],sent:false});return}});
function cartQuote(){
 const prices=cartPrices();
 const items=cart.map(item=>{
  const p=cartProduct(item);
  const pricing=p.price==null?{marketGuide:guide(p)}:p.sheetPricing?.mode==='total'?{flatRate:true,price:sheetRate(p,item.qty)}:{price:unitPrice(p,item.size,item.qty)};
  return {...item,revision:p.revision||0,productNumber:p.productNumber,name:p.name,pricingUnit:p.unit,...pricing};
 });
 return {
  reference:makeReference(),type:'Product quotation request',createdAt:new Date().toISOString(),
  contact:{},items,sent:false,
  ...(offer&&offer.amount===Math.round(prices.total*100)&&!prices.partial?{coupon:offer.coupon,discount:offer.discount}:{}),
  ...(prices.subtotal?{pricedSubtotal:prices.subtotal,gstRate:18,gstAmount:prices.gst,totalIncludingGst:prices.total,partialTotal:prices.partial}:{}),
  ...(prices.low||!prices.subtotal?{marketGuideTotal:rangeLabel(prices)}:{}),
 };
}
function saveCheckoutRequest(){
 if(typeof document.querySelector==='function'&&stockSummary()){toast('Please check stock in your cart.','/cart','Edit cart');return}
 if(cart.some(row=>!row.bagLine))persistCart();
 trackShop('Quote prepared',{items:cart.length});
 const draft=cartQuote();
 if(checkoutDraft?.bulkPricing&&draft.coupon){toast('Remove the coupon before requesting bulk pricing.');return}
 saveRequest({...draft,cartSnapshot:selectionKey(cart),contact:checkoutDraft||{}});
}
function downloadRequest(){if(!request)return;const r=request;let content=`INKBYTE — ${r.type}\nReference: ${r.reference}\nCreated: ${r.createdAt}\n\nPREVIEW ONLY — NOT SENT. NO ORDER OR PAYMENT HAS BEEN PLACED.\nMarket guide amounts are not selling prices. Final specifications, quantity, availability, pricing, taxes and delivery require confirmation.\n\nCONTACT & REQUIREMENTS\n`;for(const [k,v]of Object.entries(r.contact||{}))if(v&&k!=='acknowledge')content+=`${k}: ${v}\n`;if(r.items?.length){content+='\nPRODUCT SELECTION\n';r.items.forEach((x,i)=>{content+=`\n${i+1}. ${x.productNumber||product(x.id)?.productNumber||''} · ${x.name}\nQuantity: ${x.qty} (${x.pricingUnit})\n${x.flatRate?'Flat price: '+billingMoney(x.price):x.price!=null?`Selling price per ${x.pricingUnit}: ${'₹'+rateText(x.price)}\nLine subtotal (${x.qty} × ${'₹'+rateText(x.price)}): ${billingMoney(quoteSubtotal(x))}`:`Market guide: ${x.marketGuide}`}\nBrand: ${x.brand||'Not specified'}\nPreview colour: ${x.color}\nSize: ${x.size||'Not applicable'}\nPersonalisation: ${x.personalisation}\nArtwork filename: ${x.artworkName||'Not selected'}\nNotes: ${x.notes||'None'}\n`});if(r.pricedSubtotal!=null)content+=`\nPriced items subtotal: ${billingMoney(r.pricedSubtotal)}\n`;if(r.gstAmount!=null)content+=`\nGST (${r.gstRate}%): ${billingMoney(r.gstAmount)}\n${r.partialTotal?'Priced items total':'Total'} including GST: ${billingMoney(r.totalIncludingGst)}\n`;else content+='\nGST: Calculated after quote\n';if(r.marketGuideTotal)content+=`\nCombined market guide: ${r.marketGuideTotal}\n`}content+='\nOriginal artwork is not included. Attach it separately when arranging a real order.\n';const blob=new Blob([content],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=r.reference+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Your quotation is ready to download.')}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented){closeSearch();closeDrawer()};if(e.key==='Tab'&&$('#drawer-backdrop').classList.contains('open')){const els=$$('#mobile-drawer a[href],#mobile-drawer button,#mobile-drawer input'),first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
function recoverImage(image){
 if(!image.matches?.('img[data-product-image]'))return;
 const item=product(image.dataset.productImage);
 if(image.dataset.original){
  const original=image.dataset.original;
  const current=image.currentSrc||image.src;
  image.removeAttribute('sizes');image.removeAttribute('srcset');
  if(!image.dataset.triedOriginal && !current.endsWith(original)){
   image.dataset.triedOriginal='1';
   image.src=original;
  }else if(!image.dataset.triedZoom && image.dataset.viewKey){
   image.dataset.triedZoom='1';
   image.src='/zoom/'+image.dataset.viewKey;
  }else{
   const view=item?.gallery?.find(v=>v.sheet===image.dataset.viewKey);
   const preview=view?.thumbnail&&asset(view.thumbnail)!==image.dataset.original?view.thumbnail:view?.small;
   if(preview&&!image.dataset.triedPreview){
    image.dataset.triedPreview='1';
    image.src=asset(preview);
    return;
   }
   const fallback=document.createElement('span');
   fallback.className='missing-photo';
   fallback.dataset.retryProduct=image.dataset.productImage;
   fallback.dataset.retryView=image.dataset.viewKey;
   fallback.textContent='Image unavailable';
   image.replaceWith(fallback);
  }
  return;
 }
 const holder=image.closest('.product-photo');
 if(item&&holder)holder.outerHTML=productImage(item,{eager:true,full:true});
}
document.addEventListener('error',event=>recoverImage(event.target),true);
window.addEventListener('online',()=>{
 for(const el of $$('[data-retry-product], img[data-tried-preview]')){
  const p=product(el.dataset.retryProduct||el.dataset.productImage);
  const photo=p?.gallery?.find(v=>v.sheet===(el.dataset.retryView||el.dataset.viewKey));
  const holder=el.closest('.isolated-view');
  if(!photo||!holder)continue;
  const small=!!holder.closest('.gallery-thumbnail');
  const full=!!holder.closest('.detail-artwork');
  holder.outerHTML=productImage(p,{photo,small,full});
  const viewer=document.querySelector('dialog.image-viewer');
  if(full&&viewer?.dataset.gallery===p.id&&viewer.querySelector('.detail-artwork img')?.dataset.viewKey===photo.sheet)setupZoom(viewer,photo);
 }
});

function relatedProducts(p){
 const rank=x=>(x.category===p.category?10:0)+(p.capacity&&x.capacity===p.capacity?4:0)+(p.price&&x.price?Math.min(p.price,x.price)/Math.max(p.price,x.price):0);
 return PRODUCTS.filter(x=>x.id!==p.id&&x.division===p.division).sort((x,y)=>rank(y)-rank(x)).slice(0,4);
}
function colourDots(p){
 const colours=colourGroups.filter(([key])=>productColours.get(p.id)?.includes(key));
 return colours.length?`<span class="ib-colours" title="Shown in ${colours.map(c=>c[0]).join(', ')}">${colours.map(([key,hex])=>`<i aria-label="${key}" role="img" style="background:${hex}"></i>`).join('')}</span>`:'';
}
function featureGroups(id,items){
 const specs={
  pens:{Finish:['Matte','Gloss','Satin','Chrome','Gold','Silver'],Style:['Click','Cap','Clip','Dome']},
  bags:{Material:['Cotton','Canvas','Jute','Non woven'],Style:['Tote','Shopper','Zip','Drawstring','Loop']},
  bottles:{},tumblers:{},mugs:{},
  'corporate-hampers':{Includes:['Notebook','Bottle','Mug','Pen','Keychain']},
  'festival-hampers':{Occasion:['Diwali','Festive','Christmas','Wedding']},
  'visiting-cards':{'Card style':['Matte','Gloss','Foil','Embossed','Textured','Spot UV','Laminated','Kraft','Acrylic','Square','Rounded','QR']},
  stamps:{Use:['Company','Address','Date','Name','Logo','Paid','Received','Teacher','Packaging','Number']},
  't-shirts':{Style:['Polo','Round neck','V neck','Sports','Oversized','Sleeveless']},
  flyers:{Format:['DL','A3','A4','Tri fold','Bi fold','Double sided','Die cut'],Use:['Menu','Corporate','Event','Real estate']},
  notebooks:{Style:['Elastic','Clasp','Spiral','Flap','Strap','Pen']},
  'wedding-cards':{Style:['Floral','Minimalist','Photo','Laser cut','Box','Scroll','Digital','Acrylic']},
  calendars:{Style:['Desk','Wall','Wooden','Spiral']},
  envelopes:{Style:['Kraft','A5','A4','Window','Mailer']}
 };
 if(['bottles','mugs','tumblers'].includes(id))specs[id]={'Lid & features':['Straw','Handle','Loop','Flip','Infuser','Lock','Screw','Display','Clear lid','Slider','Insulated','Stainless steel']};
 const groups=Object.entries(specs[id]||{}).map(([title,values])=>{
  const options=values.map(label=>{
   const pattern=new RegExp('\\b'+label+'(s|ed|y)?\\b','i');
   return {label,matches:p=>pattern.test([p.name,...(['mugs','bottles','tumblers','corporate-hampers'].includes(id)?p.highlights||[]:[])].join(' ').replace(/-/g,' '))};
  });
  return {title,options:options.filter(o=>items.some(o.matches))};
 });
 if(id==='visiting-cards'){
  const stock=p=>cardProfile(p.cardType)?.stockLabel||'';
  groups.push({title:'Paper weight',options:[...new Set(items.map(p=>stock(p).match(/\d+ GSM/i)?.[0]).filter(Boolean))].map(label=>({label,matches:p=>stock(p).includes(label)}))});
 }
 return groups.filter(g=>g.options.length);
}
function featureFilters(view){
 return view.features.map(group=>filterSection(group.title,group.options.map(o=>`<label class="filter-choice"><input type="checkbox" name="feature" value="${esc(o.label)}" ${view.feature.includes(o.label)?'checked':''}>${esc(o.label)}</label>`).join(''))).join('');
}
let moreObserver,visibleItems=[],buyObserver,priceObserver;
function progressiveGrid(items){
 visibleItems=items;
 const index=typeof history==='undefined'||history.state?.shopReturn?.hash!==location.hash?-1:items.findIndex(p=>p.id===history.state?.shopReturn?.id);
 const count=Math.max(32,index+12);
 return productsGrid(items.slice(0,count))+(items.length>count?'<button class="ib-more link" type="button">Show more products</button>':'');
}
function loadMoreProducts(){
 const button=$('.ib-more'),grid=$('.catalogue-results .products-grid');
 if(!button||!grid)return;
 const start=grid.children.length;
 grid.insertAdjacentHTML('beforeend',visibleItems.slice(start,start+24).map((p,i)=>productCard(p,start+i)).join(''));
 compareBar();applyAvailability();
 if(grid.children.length>=visibleItems.length){button.remove();moreObserver?.disconnect()}
}
function quickView(id){
 const base=product(id);
 if(!base)return;
 const p=base.category==='flyers'?flyerVariant(base,$('#paper-'+id)?.value):base;
 const dialog=document.createElement('dialog');
 dialog.className='ib-quick';dialog.setAttribute('aria-label',p.name);
 dialog.innerHTML=`<button aria-label="Close quick view" class="icon-btn" autofocus>${icon('close')}</button>
 <div>${productImage(p,{eager:true})}</div><section>${productNumber(p)}<h2>${esc(p.name)}</h2>
 <div class="detail-price">${displayPrice(p)}</div><small>${p.cardType?'100 cards · incl. GST':esc(sellingPriceNote(p))}</small>
 <p>${esc(p.description||sectionDescription(p))}</p>
 <a class="btn" href="${productHref(p)}${p.gsm?'?gsm='+p.gsm:''}">View product ${icon('arrow')}</a></section>`;
 document.body.append(dialog);
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
 dialog.onclose=()=>dialog.remove();
 dialog.showModal();
}
function mountDeliveryEnquiry(p){
  const info=$('.detail-info');
  const enquiry=document.createElement('div');
  enquiry.className='ib-pin';
  enquiry.innerHTML=`<label>Delivery PIN <input inputmode="numeric" placeholder="6 digits" maxlength="6" aria-label="Delivery PIN"></label><button type="button">Use this PIN</button><span role="status"></span>`;
  const pin=enquiry.querySelector('input');
  pin.value=checkoutDraft?.postcode||'';
  enquiry.querySelector('button').onclick=()=>{
   if(!/^[1-9]\d{5}$/.test(pin.value)){enquiry.querySelector('span').textContent='Enter a valid six-digit Indian PIN.';pin.focus();return}
   enquiry.querySelector('span').textContent='';
   checkoutDraft={...checkoutDraft,postcode:pin.value};
   enquiry.querySelector('span').textContent='PIN saved for checkout. We’ll confirm delivery charges after submission.';
  };
  info.append(enquiry);
}
function enhancePage(r){
 document.querySelectorAll('.shop-modal[open]').forEach(modal=>modal.close());
 if(!r.params.has('edit'))editLine=null;
 moreObserver?.disconnect();buyObserver?.disconnect();priceObserver?.disconnect();
 $('#toast')?.classList.remove('show');
 if(window.INKBYTE_NEXT){
  for(const a of $$('#main .breadcrumbs a,#mobile-drawer a,#main .order-meta a,#main .section-head a')){
   const href=a.getAttribute('href');
   if(href==='#/')a.href='/';
   if(href?.startsWith('#/shop?')){
    const params=new URLSearchParams(href.split('?')[1]);
    a.href='/collections/'+(params.get('category')||params.get('collection')||'all');
   }
  }
 }
 $('.ib-quick')?.close();
 document.body.classList.toggle('ib-detail',r.path.startsWith('/product/'));
 if($('.ib-more')&&window.IntersectionObserver){
  moreObserver=new IntersectionObserver(([entry])=>{if(entry.isIntersecting)loadMoreProducts()},{rootMargin:'900px'});
  moreObserver.observe($('.ib-more'));
 }
 if(r.path==='/shop'&&r.params.get('q')&&!$('.catalogue .product-card'))trackShop('Search missed',{length:r.params.get('q').length});
 if(r.path==='/checkout'&&cart.length)trackShop('Quote started',{items:cart.length});
 const add=$('.order-form .order-add');
 if(add){
  const p=product(r.path.split('/')[2]);
  trackShop('Product viewed',{code:p.productNumber});
  restoreOptions(p);
  $('#main').insertAdjacentHTML('beforeend',pairings(p));
  if(!p.cardType)mountDeliveryEnquiry(p);
  else $('#card-pin').value=checkoutDraft?.postcode||'';
  if(window.IntersectionObserver){
  const bar=document.createElement('div');
  bar.className='ib-buy';
  bar.innerHTML='<button type="button" class="sticky-add"></button><button type="button">Checkout</button>';
  bar.firstChild.onclick=()=>add.click();
  bar.lastChild.onclick=()=>$('.order-form .order-checkout').click();
  bar.lastChild.hidden=!!editing(p);
  $('#main').append(bar);
  const sync=()=>{bar.firstChild.textContent=editing(p)?'Save changes':($('.order-price .selling-price')?'Add to cart · '+$('.order-price .selling-price').textContent.replace('Selling price ',''):'Add to quote')};
  sync();
  priceObserver=new MutationObserver(sync);
  priceObserver.observe($('.order-price'),{childList:true,subtree:true,characterData:true});
  buyObserver=new IntersectionObserver(([entry])=>{bar.hidden=entry.isIntersecting});
  buyObserver.observe(add);
  }
 }
 const old=readStore('viewed',[]);
 const recent=(Array.isArray(old)?old:[]).map(product).filter(p=>p&&r.path!=='/product/'+p.id).slice(0,4);
 if((add||r.path==='/')&&recent.length){
  $('#main').insertAdjacentHTML('beforeend',`<section class="wrap section ib-recent"><div class="section-head"><h2>Recently viewed</h2><button class="link" data-clear-recent>Clear history</button></div>${productsGrid(recent)}</section>`);
 }
 if(r.path==='/request'&&request?.items?.length){
  const actions=$('.success-panel .hero-actions');
  if(actions&&(request.sent||request.cartSnapshot!==selectionKey(cart)))actions.insertAdjacentHTML('beforeend','<button class="btn light" type="button" data-repeat>Reuse this selection</button>');
  const panel=$('.success-panel');
  const artwork=request.items.flatMap(item=>item.artworkName?[item.artworkName]:[]);
  if(panel&&request.sent&&artwork.length&&(!request.ticket||request.tracking===false)){
   panel.insertAdjacentHTML('beforeend',`<div class="ib-follow"><strong>Artwork & updates</strong>
    <p>${artwork.length?'Your files stayed on your device. Attach '+esc(artwork.join(', '))+' to your email. ':''}Include your reference when contacting Inkbyte.</p>
    <a href="mailto:support@inkbyte.co?subject=${encodeURIComponent('Artwork for '+request.reference)}">Email artwork ↗</a>
    ${followUp(request)}</div>`);
  }
 }
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(!button)return;
 if(button.dataset.preview)quickView(button.dataset.preview);
 if(button.matches('.ib-more'))loadMoreProducts();
 if(button.hasAttribute('data-clear-recent')){writeStore('viewed',[]);button.closest('.ib-recent').remove()}
 if(button.hasAttribute('data-repeat')){
  let added=0;
  for(const item of request.items){
   const p=product(item.id);
   if(!p||cart.some(x=>x.key===item.key))continue;
   const {price,marketGuide,productNumber,name,pricingUnit,bagLine,...line}=item;
   cart.push({...line,qty:productQuantity(p,item.qty)});added++;
  }
  persistCart();go('/cart');toast(added?'Selection restored. Review current prices and reattach artwork.':'Available items are already in your cart.');
 }
});
document.addEventListener('pointerover',e=>{
 if(e.pointerType!=='mouse')return;
 const link=e.target.closest('.product-media > a');
 if(!link||link.querySelector('.ib-alt'))return;
 const p=product(link.parentElement.querySelector('[data-id]').dataset.id);
 if(p?.gallery?.[1]){
  link.insertAdjacentHTML('beforeend',`<span class="ib-alt">${productImage(p,{photo:p.gallery[1],eager:true})}</span>`);
  const alt=link.querySelector('.ib-alt');
  alt.querySelector('img').decode().then(()=>alt.classList.add('loaded')).catch(()=>alt.remove());
 }
});

window.addEventListener('hashchange',render);
function syncSaved(){updateCounters();$$('.save-btn[data-id]').forEach(el=>{const selected=saved.includes(el.dataset.id);el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',String(selected));el.setAttribute('aria-label',`${selected?'Unsave':'Save'} ${product(el.dataset.id)?.name||'product'}`)})}
window.addEventListener('inkbyte:customer',e=>{
 const next=e.detail?.uid||null,changed=next!==customerId;
 if(changed){
  clearSessionDrafts();
  customerId=next;
  request=readStore('request',null);
  checkoutDraft=null;
 }
 const ids=customerId?e.detail.saved.filter(id=>product(id)):readSaved();
 const refresh=changed||ids.join(',')!==saved.join(',');
 saved=ids;
 syncSaved();
 const path=route().path;
 if((refresh&&path==='/saved')||(changed&&['/request','/history','/checkout/review','/checkout'].includes(path)))render();
});
window.addEventListener('inkbyte:sync-error',()=>toast('Could not sync your account. Open Account to retry.'));
function refreshStoredItems(key){
 if(!customerId)saved=readSaved();
 const before=selectionKey(cart);
 if(cartStored)cart=readCart();
 const changed=before!==selectionKey(cart);
 if(changed)offer=null;
 syncSaved();
 const path=route().path;
 if(changed&&path==='/checkout'){
  const summaryBox=$('.summary-card');
  if(!cart.length||!summaryBox){render();return}
  summaryBox.outerHTML=summary(false);
  const agree=$('#checkout-form [name=acknowledge]');
  if(agree)agree.checked=false;
  applyAvailability();toast('Cart updated. Review your new total.');
 }
 if(changed){
  recoverCart();refreshBulk();
  if(path==='/request'&&!request?.sent&&request?.cartSnapshot&&request.cartSnapshot!==selectionKey(cart)){
   const button=$('[data-submit-request]');
   if(button){
    button.removeAttribute('data-submit-request');
    button.textContent='Cart changed · Review cart';
    button.onclick=()=>go('/cart');
   }
  }
 }
 if(path==='/saved'||path==='/cart'||(path==='/checkout/review'&&key!=='inkbyte-v1-saved'))render();
}
window.addEventListener('storage',e=>{
 if(e.key==='inkbyte-v1-cart-dismissed')recoverCart();
 if(e.key===null||e.key==='inkbyte-v1-saved'||e.key==='inkbyte-v1-cart')refreshStoredItems(e.key);
});
window.addEventListener('pageshow',e=>{if(e.persisted)refreshStoredItems()});
// Product discovery tools. Keep selection on this device across canonical product URLs.
function comparison(){
 const ids=readStore('compare',[]);
 return Array.isArray(ids)?[...new Set(ids)].filter(product).slice(0,3):[];
}
function compareButton(p){
 return `<button type="button" class="compare-toggle" data-compare="${p.id}" aria-pressed="false" aria-label="Compare ${esc(p.name)}">Compare</button>`;
}
function compareBar(){
 const ids=comparison();
 for(const b of $$('[data-compare]'))b.setAttribute('aria-pressed',String(ids.includes(b.dataset.compare)));
 $('#compare-tray')?.remove();
 if(!ids.length||!['/shop','/saved'].includes(route().path))return;
 $('#main').insertAdjacentHTML('beforeend',`<div id="compare-tray"><button data-compare-open>Compare (${ids.length}/3) →</button><button data-compare-reset aria-label="Clear comparison">×</button></div>`);
}
function panel(title,content){
 const dialog=document.createElement('dialog');
 dialog.className='shop-modal';
 dialog.setAttribute('aria-label',title);
 dialog.innerHTML=`<header><h2>${esc(title)}</h2><button type="button" aria-label="Close" autofocus>×</button></header>${content}`;
 document.body.append(dialog);
 dialog.querySelector('header button').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 dialog.showModal();
 return dialog;
}
function openComparison(){
 const items=comparison().map(product);
 if(!items.length)return;
 const row=(label,render)=>`<tr>${items.map(p=>`<td><small>${label}</small>${render(p)}</td>`).join('')}</tr>`;
 const fields=[
  ['Product',p=>`<a href="${productHref(p)}">${productImage(p,{eager:true})}<b>${esc(p.name)}</b></a>${esc(p.productNumber)}`],
  ['Starting price',p=>startingPrice(p)==null?'Request price':money(startingPrice(p))+(p.cardType?' / 100 incl. GST':p.bulkMin>1?' / '+p.bulkMin+' pieces':p.quantityOptions?' / '+p.quantityOptions.min+' + GST':' / '+esc(p.unit)+' + GST')],
  ...(items.some(p=>p.capacity)?[['Capacity',p=>esc(p.capacity||'—')]]:[]),
  ['Details',p=>esc(p.description||sectionDescription(p))],
  ['Options',p=>p.cardType?'Design or upload artwork':esc(orderFields(p).map(f=>f.label).join(' · ')||'Enquire')],
  ['Selection',p=>`<a class="link" href="${productHref(p)}">View product ↗</a><button data-compare="${p.id}">Remove</button>`]
 ];
 panel('Compare products',`<div class="compare-sheet"><table><tbody>${fields.map(([label,render])=>row(label,render)).join('')}</tbody></table></div>`);
}
function hamperPage(){
 const groups=['notebooks','pens','bottles','tumblers','mugs','bags','keychains'];
 return `<section class="wrap kit"><div class="eyebrow">Corporate gifts</div><h1>Build your gift hamper</h1>
 <p>Choose one item from each category you like. Every hamper will contain the same selection.</p>
 <form id="kit-form" class="cart-layout"><div class="kit-choices">
 ${groups.map(group=>`<label><span class="kit-image">${icon('bag')}</span><span>${esc(category(group).name)}
 <select name="${group}"><option value="">Skip this category</option>${PRODUCTS.filter(p=>p.category===group&&!(p.bulkMin>1)).map(p=>`<option value="${p.id}">${esc(p.name)} · ${p.price?money(p.price):'Request price'}</option>`).join('')}</select></span></label>`).join('')}
 </div><aside class="summary-card"><h3>Your hamper</h3>
 <div class="field"><label for="kit-count">Number of hampers</label><input id="kit-count" type="number" name="qty" value="1" required min="1" max="10000"></div>
 <div class="field"><label for="kit-notes">Branding & packaging</label><textarea name="brief" id="kit-notes" maxlength="300" placeholder="Company logo, gift wrap or a personal message"></textarea></div>
 <div id="kit-total" aria-live="polite"></div><p class="summary-note">GST, packaging, branding and delivery are extra. We’ll confirm fit and availability after reviewing your request.</p>
 <button class="btn full" disabled>Add hamper to cart</button></aside></form></section>`;
}
function kitProducts(f){return Array.from(f.querySelectorAll('select'),s=>product(s.value)).filter(Boolean)}
document.addEventListener('input',e=>{
 const f=e.target.form;
 if(f?.id!=='kit-form')return;
 if(e.target.tagName==='SELECT'){
  const p=product(e.target.value);
  e.target.closest('label').querySelector('.kit-image').innerHTML=p?productImage(p,{eager:true}):icon('bag');
 }
 const items=kitProducts(f),total=items.reduce((n,p)=>n+Math.round((p.price||0)*100),0);
 const qty=cleanQuantity(f.elements.qty.value);
 $('#kit-total').innerHTML=`<p>${items.length} items per hamper</p><b>${total?money(total/100)+' × '+qty+' = '+money(total*qty/100):'Select items'}${items.some(p=>!p.price)?' + unpriced items':''}</b>`;
 f.querySelector('button').disabled=!items.length;
});
document.addEventListener('submit',e=>{
 const f=e.target;
 if(f.id!=='kit-form')return;
 e.preventDefault();
 const items=kitProducts(f),qty=cleanQuantity(f.elements.qty.value);
 if(!items.length)return;
 trackShop('Hamper added',{items:items.length});
 const kit='Hamper '+Date.now().toString(36).toUpperCase();
 items.forEach((p,i)=>cart.push({id:p.id,key:kit+p.id,qty,kit,size:Object.keys(p.sizePrices||{})[0]||'',notes:i===0?f.elements.brief.value.trim():'',personalisation:kit+' · Pack together, one per set'}));
 persistCart();go('/cart');
});
function trackShop(name,fields={}){
 // Only catalogue codes, counts and fixed labels. Never send a query, contact, file or note.
 try{
  if(typeof window.va==='function')window.va('event',{name,data:fields});
  if(window.INKBYTE_NEXT&&!window.INKBYTE_BUILD){
   window.dispatchEvent(new CustomEvent('inkbyte:metric',{detail:{name,code:fields.code,source:fields.source}}));
  }
 }catch{ /* Analytics must never interrupt an order. */ }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button,a');
 if(!b)return;
 if(b.matches('a[href^="https://wa.me/"]'))trackShop('WhatsApp opened',{page:route().path.split('/')[1]||'home'});
 if(b.hasAttribute('data-compare')){
  const ids=comparison(),id=b.dataset.compare;
  if(!ids.includes(id)&&ids.length>=3){toast('Compare up to three products. Remove one to add another.');return}
  writeStore('compare',ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);
  compareBar();
  if(b.closest('dialog')){b.closest('dialog').close();openComparison()}
 }
 if(b.hasAttribute('data-compare-reset')){writeStore('compare',[]);compareBar()}
 if(b.hasAttribute('data-compare-open'))openComparison();
 if(b.hasAttribute('data-share-cart')){
  const r=cartQuote();
  const text=quotationText(r);
  const dialog=panel('Share cart',`<p>Review your selection and notes before sharing. Attach artwork separately.</p>
  <textarea readonly aria-label="Cart details" rows="9">${esc(text)}</textarea><div class="hero-actions"><button class="btn light" data-copy>Copy cart</button></div>`);
  dialog.querySelector('[data-copy]').onclick=async ev=>{
   const button=ev.currentTarget;
   try{await navigator.clipboard.writeText(text);button.textContent='Copied'}
   catch{dialog.querySelector('textarea').select();button.textContent='Select Copy on your device'}
  };
 }
});
const siblingColours=[
 [['T-01','Black'],['T-13','White']],
 [['T-03','Blue'],['T-04','Black'],['T-05','Pink']],
 [['BT-05','Black'],['BT-07','White']],
 [['BT-08','Blue'],['BT-14','White']],
 [['BT-22','Red'],['BT-23','Blue']],
 [['T-11','Black'],['T-12','White']]
];
function variants(p){
 const group=siblingColours.find(parts=>parts.some(([code])=>code===p.productNumber));
 if(!group)return '';
 return `<div class="product-shades">Explore colours ${group.map(([code,shade])=>{
  const alt=PRODUCTS.find(item=>item.productNumber===code);
  if(!alt)return '';
  return `<a href="${productHref(alt)}" aria-label="${esc(alt.name)} ${money(alt.price)}" title="${esc(alt.name)} · ${money(alt.price)}" aria-current="${p===alt?'true':'false'}" style="--tone:${colourGroups.find(c=>c[0]===shade)[1]}"></a>`;
 }).join('')}</div>`;
}
function pairings(p){
 const picks={bags:['N-11','P-01','T-13','K-01'],notebooks:['P-01','B-06','T-05','K-04'],pens:['N-11','B-06','GH-03','K-01'],'visiting-cards':['E-01','RS-02','P-01','F-04'],flyers:['VC-01','E-01','RS-02','P-01']};
 const codes=picks[p.category]||(p.capacity?['B-06','N-11','P-01','K-01']:[]);
 const items=codes.map(code=>PRODUCTS.find(x=>x.productNumber===code)).filter(Boolean);
 return items.length?`<section class="wrap section"><div class="section-head"><h2>Pairs well with</h2></div>${productsGrid(items)}</section>`:'';
}


// Edit through the same configurator, retaining the old line until explicitly saved.
let editLine=null;
function editing(p){
 return editLine?.id===p.id&&route().params.has('edit')?editLine:null;
}
function saveEdit(item,form){
 if(!editLine||!form?.hasAttribute('data-editing'))return false;
 const old=editLine;
 const i=cart.findIndex(x=>x===old);
 if(i<0){toast('The cart changed. Reopen it to edit this item.','/cart','Cart');return true}
 if(old.card)item.qty=old.qty;
 if(!item.attachment&&!item.backAttachment&&item.artworkName&&item.artworkName===old.artworkName){
  item.attachment=old.attachment;item.backAttachment=old.backAttachment;
 }
 cart[i]=item;
 persistCart();editLine=null;go('/cart');return true;
}
function restoreOptions(p){
 const old=editing(p);
 if(!old)return;
 const f=$('.order-form');
 f.dataset.editing='true';
 if(!p.cardType)f.querySelector('#order-action').textContent='Save changes';else f.querySelector('.order-add').textContent='Save changes';
 f.querySelector('.order-checkout').hidden=true;
 f.insertAdjacentHTML('beforebegin','<a href="#/cart" class="link">← Cancel edit</a>');
 if(p.cardType){
  $('#card-notes').value=old.userNotes??old.notes??'';
  if(old.design)$('[data-card-panel="design"]').click();
 }else{
  const opts=old.options||{};
  const set=(name,value)=>{if(f.elements.namedItem(name)&&value!=null)f.elements.namedItem(name).value=value};
  orderFields(p).forEach(({label},i)=>{
   const fallback=old.personalisation?.split(' · ').find(t=>t.startsWith(label+': '))?.slice(label.length+2);
   set('option'+i,opts['option'+i]??fallback);
  });
  set('quantity',old.qty);
  const quantity=f.elements.namedItem('quantity');
  if(p.quantityOptions&&!quantity.value){
   quantity.value='custom';
   setManualQuantity(quantity,old.qty);
  }
  set('brand',old.brand);set('gsm',old.gsm);set('notes',old.notes);
  if(old.size)set('size',old.size);
  set('split',opts.split||old.personalisation?.split('Size breakdown: ')[1]);
  currentArtwork=old.artworkName||null;
  if(old.artworkName)$('#file-status').textContent=old.artworkName+' · attach on receipt';
  updateProductQuantityPrice();
  if(old.brand&&$('#brand-name'))refreshArt();
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-edit-line]');
 if(!b)return;
 editLine=cart[Number(b.dataset.editLine)];
 if(editLine)go('/product/'+editLine.id+'?edit=1');
});
function updateLineQuantity(i,n){
 const line=cart[i];
 line.qty=productQuantity(product(line.id),n);
 if(line.kit)for(const entry of cart)if(entry.kit===line.kit)entry.qty=line.qty;
}
function logoMockup(p,file,status){
 if(!p||!['bags','bottles','mugs','tumblers','notebooks','t-shirts','hoodies'].includes(p.category))return;
 const figure=document.createElement('figure');
 figure.className='logo-mock';
 figure.innerHTML=`<div>${productImage(p,{eager:true,full:true})}<img class="mock-mark" alt="Your logo"></div><figcaption>Indicative preview · final position subject to approval</figcaption>
 <label>Logo size <input type="range" min="6" max="38" value="17"></label>
 <label>Horizontal <input type="range" min="20" max="80" value="50"></label>
 <label>Vertical <input type="range" min="20" max="80" value="55"></label>`;
 const mark=figure.querySelector('.mock-mark'),url=URL.createObjectURL(file);
 mark.onload=mark.onerror=()=>URL.revokeObjectURL(url);mark.src=url;
 figure.querySelectorAll('input').forEach((el,i)=>el.oninput=()=>mark.style[['width','left','top'][i]]=el.value+'%');
 status.append(figure);
}


if(!window.INKBYTE_BUILD){renderShell();render();if(window.INKBYTE_NEXT&&typeof fetch==='function')watchAvailability();}
window.addEventListener('inkbyte:sync',syncSaved);
window.dispatchEvent?.(new Event('inkbyte:ready'));

function quotationHtml(r){
 const amount=n=>'INR '+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const lines=(r.items||[]).map(x=>`<tr><td><strong>${esc(x.productNumber||'')}</strong><br>${esc(x.name)}${orderOptions(x)?'<br>'+esc(orderOptions(x)):''}${x.size?'<br>Size: '+esc(x.size):''}${x.brand?'<br>Personalisation: '+esc(x.brand):''}</td><td>${esc(String(x.qty))}${x.pricingUnit?`<br><small>${esc(x.pricingUnit)}</small>`:""}</td><td>${x.flatRate?'Flat price':x.price!=null?'INR '+rateText(x.price):'On request'}</td><td>${x.price!=null?amount(quoteSubtotal(x)):'To be quoted'}</td></tr>`).join('');
 const contact=Object.entries(r.contact||{}).filter(([k,v])=>v&&k!=='acknowledge').map(([k,v])=>`<div><b>${esc(k.replace(/([A-Z])/g,' $1'))}:</b> ${esc(String(v))}</div>`).join('');
 return `<!doctype html><html><head><meta charset="utf-8"><title>INKBYTE quotation ${esc(r.reference)}</title><style>@page{size:A4;margin:18mm}*{box-sizing:border-box}body{font:12px/1.6 Arial,sans-serif;color:#142b45;margin:25px auto;padding:24px;max-width:900px}header{border-bottom:5px solid #ffc83d;display:flex;justify-content:space-between;align-items:center;padding:20px 0}h1{font-size:30px;letter-spacing:3px;margin:0}h2{font-size:20px}small{color:#657284}.contact{background:#f6f7f9;padding:16px;margin:20px 0;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;table-layout:fixed}th{text-align:left;background:#142b45;color:white;padding:10px}td{padding:12px 10px;border-bottom:1px solid #dce1e8;vertical-align:top;overflow-wrap:anywhere}th:first-child{width:48%}th:nth-child(2){width:10%}thead{display:table-header-group}tr{break-inside:avoid}.totals{width:310px;margin:25px 0 25px auto;break-inside:avoid}.totals div{display:flex;justify-content:space-between;padding:8px;gap:20px}.grand{background:#fff3ce;font-size:16px;font-weight:bold}footer{border-top:1px solid #dce1e8;padding-top:16px;color:#657284}.toolbar{padding:15px;background:#f6f7f9}button{background:#142b45;color:white;padding:12px 20px;border:0;cursor:pointer}@media print{body{margin:0;padding:0;max-width:none}.toolbar{display:none}}</style></head><body><div class="toolbar"><button onclick="window.print()">Print / Save as PDF</button> Choose “Save as PDF” in the print dialog.</div><header><div><h1>INKBYTE</h1><small>Personalised gifts & custom print · +91 96067 96764</small></div><div>QUOTATION DRAFT<br>${esc(r.reference)}<br>${esc(new Date(r.createdAt).toLocaleDateString('en-IN'))}</div></header><section class="contact">${contact||'Customer details not provided.'}</section>${lines?`<table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Subtotal</th></tr></thead><tbody>${lines}</tbody></table>`:'<h2>Custom enquiry</h2>'}<section class="totals">${r.pricedSubtotal!=null?`<div><span>Subtotal before GST</span><span>${amount(r.pricedSubtotal)}</span></div><div><span>GST (${r.gstRate||18}%)</span><span>${r.gstAmount!=null?amount(r.gstAmount):'To be confirmed'}</span></div><div class="grand"><span>${r.partialTotal?'Priced items total':'Total'}</span><span>${r.totalIncludingGst!=null?amount(r.totalIncludingGst):'To be confirmed'}</span></div>`:'Prices to be quoted.'}</section><footer>This is a quotation draft, not a tax invoice or order confirmation. No request has been sent. ${r.partialTotal?'Products marked “To be quoted” are excluded from the total. ':''}Personalisation, delivery, availability and final specifications require confirmation. Artwork files are not attached.</footer></body></html>`;
}
function printQuotation(){
 if(!request)return;
 const popup=window.open('','_blank');
 if(!popup){toast('Allow pop-ups to open your printable quotation.');return;}
 popup.opener=null;popup.document.open();popup.document.write(quotationHtml(request));popup.document.close();
}

function quotationText(r){
 const lines=[r.type==='Enquiry preview'?'Hello INKBYTE, I have an enquiry.':'Hello INKBYTE, I would like a quote.', 'Reference: '+r.reference];
 if(r.contact?.name)lines.push('Name: '+r.contact.name);
 if(r.contact?.company)lines.push('Company: '+r.contact.company);
 for(const x of r.items||[])lines.push((x.productNumber||'')+' '+x.name+(x.size?' ('+x.size+')':'')+' x '+x.qty+(x.card?' batches ('+x.card.quantity*x.qty+' cards)':x.pricingUnit?' ('+x.pricingUnit+')':'')+(x.price!=null?' — '+billingMoney(quoteSubtotal(x))+' before GST':' — request price')+(orderOptions(x)?' | '+orderOptions(x):'')+(x.artworkName?' | Artwork: '+x.artworkName:'')+(x.brand?' | Branding: '+x.brand:'')+(x.notes?' | '+x.notes:''));
 if(r.pricedSubtotal!=null)lines.push('Subtotal: '+billingMoney(r.pricedSubtotal),'GST (18%): '+billingMoney(r.gstAmount),'Total'+(r.partialTotal?' (priced items)':'')+': '+billingMoney(r.totalIncludingGst));
 if(r.discount)lines.push('Coupon '+r.coupon+' · −'+billingMoney(r.discount/100),'After discount '+billingMoney((Math.round(r.totalIncludingGst*100)-r.discount)/100));
 for(const key of ['email','phone','address','city','state','postcode','interest','quantity','requiredDate','message','notes','bulkPricing'])if(r.contact?.[key])lines.push(key+': '+r.contact[key]);
 if(r.pricedSubtotal!=null)lines.push('Estimate only. Customisation and delivery are extra.'+(r.partialTotal?' Unpriced items are excluded.':''));
 if(r.items?.some(x=>x.artworkName))lines.push('Artwork to be attached separately.');
 if(r.type!=='Enquiry preview')lines.push('Please confirm availability, customisation, delivery charges and timing.');
 const message=lines.join('\n');
 return message.toWellFormed?.()??message;
}
// Submission is explicit. A saved draft, shared cart or PDF never contacts the store.
const submitting=new Set();
function requestPayload(r){
 return {ref:r.reference,source:isOrder(r)?'Order':r.type==='Custom order preview'?'Bulk':'Contact',contact:r.contact,
  ticket:r.ticket,coupon:r.coupon,discount:r.discount,estimate:Math.round((r.totalIncludingGst||0)*100),
  items:(r.items||[]).map(x=>({id:x.id,revision:x.revision||0,qty:x.qty,batch:x.card?.quantity,card:x.card,gsm:x.gsm,size:x.size,
   details:[x.size,orderOptions(x),x.brand,x.notes,x.artworkName&&'Artwork filename: '+x.artworkName].filter(Boolean).join(' · ')}))};
}
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-submit-request]');
 if(!btn||btn.disabled||!request||request.sent||submitting.has(request.reference))return;
 const r=request,uid=customerId,ref=r.reference,status=btn.closest('.success-panel').querySelector('[data-submit-status]');
 submitting.add(ref);
 btn.disabled=true;
 status.textContent='Submitting…';
 try{
  if(!r.ticket){
   r.ticket=Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,'0')).join('');
   writeStore('request',r);
   writeStore('history',draftRows().map(x=>x.reference===ref?r:x));
  }
  const response=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(reject,22000);
   window.dispatchEvent(new CustomEvent('inkbyte:submit',{detail:{uid,data:requestPayload(r),
    resolve:result=>{clearTimeout(timeout);resolve(result)},reject:err=>{clearTimeout(timeout);reject(err)}}}));
  });
  if(response?.ref!==ref)throw Error();
  trackShop(response.source==='Order'?'Order submitted':'Enquiry submitted',{source:response.source});
  finishBag(r);
  if(customerId!==uid)return;
  r.receivedAs=response.source;
  r.sent=true;r.tracking=response.tracking;r.mail=response.mail;
  const rows=draftRows().map(x=>x.reference===ref?r:x);
  writeStore('history',rows);
  if(request?.reference===ref){
   request=r;
   r.persisted=writeStore('request',r);
  }
  if(uid)accountChange('quotes',ref,true);
  if(route().path==='/request'&&request?.reference===ref)render();
  else toast('Inkbyte received '+ref);
 }catch(err){
  if(err?.status===409){
   status.textContent='This selection changed. Reload your cart to review current products and prices.';
   btn.textContent='Reload cart';
   btn.disabled=false;btn.removeAttribute('data-submit-request');
   btn.onclick=()=>location.replace('/?refresh='+Date.now()+'#/cart');
   return;
  }
  status.textContent=err?.status===429?'Please wait one minute, then retry with this reference.':
   err?.status===413?'This request is too large. Split the selection into smaller requests.':
   err?.status===400?err.message+' Check your details or contact support@inkbyte.co.':
   'Submission unconfirmed. Check your connection and retry using this reference. Your details are still saved here.';
  btn.disabled=false;btn.textContent='Retry submission';
 }finally{submitting.delete(ref)}
});
function selectionKey(items){
 return JSON.stringify(items.map(x=>[x.key,x.qty,x.notes||'',x.artworkName||'']));
}
function draftRows(){
 const stored=readStore('history',[]);
 const rows=Array.isArray(stored)?stored.filter(r=>r&&typeof r.reference==='string'&&Array.isArray(r.items)&&r.contact).slice(0,8):[];
 if(request?.reference&&!rows.some(x=>x.reference===request.reference))rows.unshift(request);
 return rows;
}
function followUp(r){
 return r.sent?'<a class="link" href="mailto:support@inkbyte.co?subject='+encodeURIComponent('Update on '+r.reference)+'">Ask for an update ↗</a>':'';
}
function historyPage(){
 const rows=draftRows();
 return '<section class="wrap section draft-list"><h1>Saved requests</h1><p>Up to eight recent requests '+(customerId?'in this tab until sign-out':'on this device')+'. Deleting a local copy does not cancel a submission.</p>'+
 (rows.length?rows.map((r,i)=>'<article><div><strong>'+esc(r.reference)+'</strong><p>'+esc(String(r.createdAt||'').slice(0,10))+' · '+(r.items?.length||0)+' products · '+(r.sent?'Received':'Draft')+(r.totalIncludingGst?' · '+billingMoney(r.totalIncludingGst)+' estimated':'')+'</p></div><button class="btn light" data-open-draft="'+i+'">View details</button>'+followUp(r)+'<button class="link" data-delete-draft="'+i+'">Delete</button></article>').join(''):'<p>No saved quotations yet.</p>')+'<a class="link" href="#/cart">Your cart →</a></section>';
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-open-draft],button[data-delete-draft]');
 if(!b)return;
 const rows=draftRows(), index=Number(b.dataset.openDraft??b.dataset.deleteDraft);
 if(!rows[index])return;
 if(b.hasAttribute('data-open-draft')){
  request=rows[index];writeStore('request',request);go('/request');return;
 }
 const [removed]=rows.splice(index,1);
 if(removed.reference===request?.reference){request=rows[0]||null;writeStore('request',request)}
 writeStore('history',rows);render();
});

let pdfLibraryPromise;
function loadPdfLibrary(){
 if(window.PDFLib)return Promise.resolve(window.PDFLib);
 if(!pdfLibraryPromise)pdfLibraryPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/assets/vendor/pdf-lib.min.js';script.onload=()=>resolve(window.PDFLib);script.onerror=()=>{pdfLibraryPromise=null;script.remove();reject(new Error('PDF library failed to load'));};document.head.append(script);});
 return pdfLibraryPromise;
}
async function downloadQuotationPdf(){
 if(!request)return;
 const button=document.querySelector('[data-action="download-request"]');
 if(button?.disabled)return;
 if(button)button.disabled=true;
 try{
 const r=request,{PDFDocument}=await loadPdfLibrary(),pdf=await PDFDocument.create();
 pdf.setTitle((r.sent?'INKBYTE original request ':'INKBYTE draft ')+r.reference);pdf.setAuthor('INKBYTE');
 const canvas=document.createElement('canvas');canvas.width=1190;canvas.height=1684;
 const ctx=canvas.getContext('2d');ctx.scale(2,2);
 let y=0,pageNumber=0;
 const moneyPdf=n=>'INR '+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const text=(value,x,top,size=10,bold=false,color='#142b45')=>{ctx.fillStyle=color;ctx.font=`${bold?'bold ':''}${size}px Arial, sans-serif`;ctx.fillText(String(value),x,top);};
 const wrap=(value,width=505,size=10)=>{ctx.font=`${size}px Arial, sans-serif`;const rows=[];for(const paragraph of String(value).split('\n')){let row='';for(const char of paragraph){if(ctx.measureText(row+char).width>width){rows.push(row);row='';}row+=char;}rows.push(row);}return rows;};
 const begin=()=>{pageNumber++;ctx.fillStyle='#ffffff';ctx.fillRect(0,0,595,842);ctx.fillStyle='#142b45';ctx.fillRect(0,0,595,100);text('INKBYTE',40,46,27,true,'#ffffff');text('Personalised gifts & custom print',40,68,10,false,'#ffffff');text('+91 96067 96764  |  support@inkbyte.co',40,85,10,false,'#ffffff');ctx.fillStyle='#ffc83d';ctx.fillRect(0,100,595,5);text(r.sent?'REQUEST RECEIVED':'QUOTATION DRAFT',40,130,13,true);text(r.reference,40,148);text(new Date(r.createdAt).toLocaleDateString('en-IN'),440,148);y=173;};
 const flush=async()=>{text(r.sent?'Original request only. See your receipt for current pricing and payment status.':'Draft only — not a tax invoice or confirmed order.',40,806,9);text('Page '+pageNumber,505,806,9);const png=await pdf.embedPng(canvas.toDataURL('image/png'));pdf.addPage([595,842]).drawImage(png,{x:0,y:0,width:595,height:842});};
 const line=async(value,{bold=false,size=10,indent=0}={})=>{for(const row of wrap(value,505-indent,size)){if(y>755){await flush();begin();}text(row,40+indent,y,size,bold);y+=size+6;}};
 begin();
 for(const [key,value]of Object.entries(r.contact||{}))if(value&&key!=='acknowledge')await line(key.replace(/([A-Z])/g,' $1')+': '+value);
 y+=12;
 await line('PRODUCT SELECTION',{bold:true,size:12});
 for(const x of r.items||[]){
  if(y>675){await flush();begin();}
  await line((x.productNumber||'')+'  '+x.name,{bold:true,size:11});
  if(x.size)await line((x.card?'Configuration: ':'Size: ')+x.size);
  await line('Quantity: '+x.qty+(x.card?' batches of '+x.card.quantity+' cards':x.pricingUnit?' ('+x.pricingUnit+')':'')+(x.flatRate?'  |  Flat price':'  |  Unit price: '+(x.price!=null?'INR '+rateText(x.price):'Request price')));
  await line('Subtotal: '+(x.price!=null?moneyPdf(quoteSubtotal(x)):'To be quoted'));
  for(const [label,value]of [['Branding',x.brand],['Options',orderOptions(x)],['Artwork filename',x.artworkName],['Notes',x.notes]])if(value)await line(label+': '+value);
  ctx.strokeStyle='#dce1e8';ctx.beginPath();ctx.moveTo(40,y);ctx.lineTo(555,y);ctx.stroke();y+=20;
 }
 await line('Selected products: '+(r.items||[]).length+'  |  Total quantity: '+(r.items||[]).reduce((sum,x)=>sum+Number(x.qty),0),{bold:true});
 if(r.pricedSubtotal!=null){await line('Products subtotal: '+moneyPdf(r.pricedSubtotal));await line('GST (18%): '+moneyPdf(r.gstAmount));await line((r.partialTotal?'Priced items total: ':'Total: ')+moneyPdf(r.totalIncludingGst),{bold:true,size:14});}
 else await line('Prices and GST will be confirmed with your quote.');
 if(r.discount)await line('Coupon '+r.coupon+'  −'+moneyPdf(r.discount/100)+'   After discount '+moneyPdf((Math.round(r.totalIncludingGst*100)-r.discount)/100),{bold:true});
 y+=12;
 await line('Estimate only. Unpriced items are excluded. Customisation and delivery are extra. Confirm availability and specifications before ordering.',{size:9});
 await line('Send artwork from the order receipt or email support@inkbyte.co. Downloading a PDF does not submit a request.',{size:9});
 await flush();
 const url=URL.createObjectURL(new Blob([await pdf.save()],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=(r.sent?'Inkbyte-Request-':'')+r.reference+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);toast('Your quotation PDF has been downloaded.');
 }catch(error){toast('Could not create the PDF. Please try again.');console.error(error);}
 finally{if(button)button.disabled=false;}
}

function locateOrder(){
 const address=$('#ib-address-slot'),receipt=$('#ib-receipt-slot');
 const files=new Map();
 if(receipt&&request?.sent)request.items?.forEach((item,i)=>{
  [item.attachment,item.backAttachment].forEach((key,slot)=>{
   const file=pendingFiles.get(key);
   if(file)files.set(i+'-'+slot,file);
  });
 });
 const detail=address?{node:address,kind:'checkout'}:receipt?{node:receipt,kind:'receipt',draft:request,files}:null;
 if(window.INKBYTE_NEXT&&typeof CustomEvent==='function')window.dispatchEvent(new CustomEvent('inkbyte:screen',{detail}));
}
window.addEventListener('inkbyte:locate',locateOrder);
function couponBox(total){
 const amount=Math.round(total*100);
 const active=offer?.amount===amount;
 return '<details class="ib-coupon" '+(active?'open':'')+'><summary>Coupon code</summary>'+
 (active?'<div><strong>'+esc(offer.coupon)+' · −'+billingMoney(offer.discount/100)+'</strong><button type="button" data-remove-offer>Remove</button></div><b>After discount '+billingMoney((amount-offer.discount)/100)+'</b>':
 '<div><input aria-label="Coupon code" maxlength="24" placeholder="Enter code"><button type="button" data-apply-offer>Apply</button></div>')+
 '<small role="status"></small></details>';
}
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-apply-offer],[data-remove-offer]');
 if(!btn)return;
 const box=btn.closest('.ib-coupon'),total=cartPrices().total;
 const amount=Math.round(total*100);
 if(btn.hasAttribute('data-remove-offer'))offer=null;
 else{
  btn.disabled=true;
  try{
   const res=await fetch('/api/office',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'coupon',data:{code:box.querySelector('input').value,amount}})});
   const result=await res.json();
   if(!res.ok)throw Error(result.error);
   if(!box.isConnected||Math.round(cartPrices().total*100)!==amount)return;
   offer={...result,amount};
  }catch(err){box.querySelector('small').textContent=err.message||'Please retry.';btn.disabled=false;return}
 }
 box.outerHTML=couponBox(total);
});
function stockSummary(){
 const summary=$('.summary-card');
 if(!summary||!['/cart','/checkout','/checkout/review'].includes(route().path))return false;
 let warning=false;
 const rows=[];
 for(const id of new Set(cart.map(row=>row.id))){
  const count=availability?.counts?.[id]??(availability?.soldOut?.includes(id)?0:null);
  if(!Number.isSafeInteger(count))continue;
  const needed=count-remainingFor(id);
  const short=count===0||needed>count;
  warning||=short;
  rows.push(`<p class="${short?'ib-short':''}">${esc(product(id).name)} · ${count} available${short?' · '+(Number.isFinite(needed)?needed+' requested':'out of stock'):''}</p>`);
 }
 let slot=summary.querySelector('.ib-stock-summary');
 if(!slot){
  slot=document.createElement('div');slot.className='ib-stock-summary';slot.setAttribute('role','status');
  summary.querySelector('h3').after(slot);
 }
 slot.innerHTML=rows.join('')+(warning?'<a class="link" href="#/cart">Reduce the quantity or remove the item</a>':'');
 for(const button of $$('.summary-card a.btn,#checkout-form [type=submit]')){
  if(warning){
   if(button.tagName==='A')button.hidden=true;
   else if(!button.disabled){button.disabled=true;button.dataset.blockStock='1'}
  }else if(button.tagName==='A')button.hidden=false;
  else if(button.dataset.blockStock){button.disabled=false;delete button.dataset.blockStock}
 }
 return warning;
}
function applyAvailability(){
 refreshBulk();stockSummary();
 if(!availability)return;
 if($('#card-order-form'))updateCardPrice();
 const unavailable=id=>availability.soldOut.includes(id);
 for(const card of $$('.product-card,.editor-product,.cart-item')){
  const id=card.querySelector('[data-product-image]')?.dataset.productImage||card.querySelector('[data-id]')?.dataset.id;
  const out=unavailable(id);
  const button=card.querySelector('[data-action=quick-add]');
  if(button)button.disabled=out;
  let badge=card.querySelector('.ib-stock-label');
  if(out&&!badge)(card.querySelector('.product-info,.editor-product-copy,.cart-item-info')||card).insertAdjacentHTML('afterbegin','<span class="ib-stock-label">Out of stock</span>');
  if(!out)badge?.remove();
 }
 const id=route().path.split('/')[2];
 if(!route().path.startsWith('/product/')||!id)return;
 const out=unavailable(id),info=$('.detail-info');
 for(const el of $$('#product-form [type=submit],#card-order-form [type=submit],.ib-sticky-buy button')){
  if(out&&!el.disabled){el.disabled=true;el.dataset.stockLock='1'}
  if(!out&&el.dataset.stockLock){el.disabled=false;delete el.dataset.stockLock}
 }
 if(!info)return;
 for(const el of $$('.order-specs span'))if(['Available to order','Out of stock'].includes(el.textContent)){
  el.hidden=out||!product(id)?.initialPrice;
  if(!out)el.textContent='Available to order';
 }
 info.querySelector('.ib-stock-label')?.remove();
 const count=availability.counts?.[id];
 if(out||Number.isSafeInteger(count))info.querySelector('h1')?.insertAdjacentHTML('afterend','<span class="ib-stock-label'+(out?'':' ib-available')+'">'+(out?'Out of stock':count.toLocaleString('en-IN')+' pieces in stock')+'</span>');
 const rows=availability.reviews.filter(x=>x.product===id);
 let reviews=info.querySelector('.ib-ratings');
 if(!rows.length){reviews?.remove();return}
 const signature=JSON.stringify(rows);
 if(reviews?.dataset.signature===signature)return;
 reviews?.remove();
 reviews=document.createElement('details');reviews.className='ib-ratings';reviews.dataset.signature=signature;
 const avg=rows.reduce((n,r)=>n+r.stars,0)/rows.length;
 reviews.innerHTML='<summary>★ '+avg.toFixed(1)+' · '+rows.length+' verified '+(rows.length===1?'review':'reviews')+'</summary>'+rows.map(x=>'<figure><figcaption><b>'+x.stars+'/5</b> '+esc(x.text)+'</figcaption>'+(x.photo?'<a href="/api/review-photo/'+encodeURIComponent(x.photo)+'" target="_blank" rel="noopener"><img alt="Customer photo" loading="lazy" src="/api/review-photo/'+encodeURIComponent(x.photo)+'"></a>':'')+'</figure>').join('');
 info.append(reviews);
}
function watchAvailability(){
 let busy=false;
 async function refresh(){
  if(document.hidden||busy)return;
  busy=true;
  try{
   const response=await fetch('/api/availability');
   if(response.ok){
    availability=await response.json();applyAvailability();
    if(window.INKBYTE_NEXT && window.inkbyteAnalyticsId!==availability.measurementId){
     window.inkbyteAnalyticsId=availability.measurementId;
     window.dispatchEvent(new Event('inkbyte:analytics'));
    }
   }
  }catch{}finally{busy=false}
 }
 refresh();
 window.addEventListener('focus',refresh);
 window.addEventListener('focus',recoverCart);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)recoverCart()});
 document.addEventListener('visibilitychange',refresh);
 setInterval(refresh,60000);
}
