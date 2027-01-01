'use strict';
// One discount per piece, in paise. The first full reduction is at 200.
function printDiscountPaise(pieces){
 return 10*Math.max(0,Math.min(4,Math.floor(pieces/100)-1));
}
const CARD_MATERIALS={lykam:'Lykam matte coated · 300 GSM',art:'Art paper matte · 350 GSM',app:'APP art board · 400 GSM',plastic:'Premium plastic · 200 micron'};
const CARD_FINISHES={silky:'Silky matte',linen:'Linen',velvet:'Velvet',matte:'Matte',straight:'Straight edges',round:'Rounded corners · 6 mm'};
const CARD_QUANTITIES=[100,200,300,400,500,600,700,750,800,900,1000];
const CARD_CUSTOM_MIN=1001,CARD_CUSTOM_MAX=100000; // Per-batch limit in office/records.ts.
function cardQuantity(value){
 const n=Number(value);
 return CARD_QUANTITIES.includes(n)||(Number.isSafeInteger(n)&&n>=CARD_CUSTOM_MIN&&n<=CARD_CUSTOM_MAX)?n:100;
}

const CARD_PROFILES={"standard": {"material": "standardstock", "stockLabel": "Lykam matte coated paper · 300 GSM", "finishes": ["standardmatte"], "square": false, "bothOnly": false}, "glossy": {"material": "glossystock", "stockLabel": "Lykam glossy coated paper · 300 GSM", "finishes": ["gloss"], "square": false, "bothOnly": false}, "double": {"material": "doublestock", "stockLabel": "Lykam coated paper · 300 GSM", "finishes": ["standardmatte", "gloss"], "square": false, "bothOnly": true}, "spotuv": {"material": "spotuvstock", "stockLabel": "Lykam matte coated paper · matte lamination", "finishes": ["spotuv"], "square": false, "bothOnly": false}, "relief": {"material": "reliefstock", "stockLabel": "Heavy card stock — confirm GSM", "finishes": ["emboss", "deboss"], "square": false, "bothOnly": false}, "kraft": {"material": "kraftstock", "stockLabel": "Recycled Kraft paper", "finishes": ["natural"], "square": false, "bothOnly": false}, "textured": {"material": "texturedstock", "stockLabel": "Natural Evolution White paper (textured option)", "finishes": ["texture", "cotton"], "square": false, "bothOnly": false}, "acrylic": {"material": "acrylicstock", "stockLabel": "Acrylic — confirm thickness", "finishes": ["clear", "frosted"], "square": false, "bothOnly": false}, "customshape": {"material": "customshapestock", "stockLabel": "Ninbo Star art paper · 350 GSM", "finishes": ["customshape"], "square": false, "bothOnly": false}, "square": {"material": "squarestock", "stockLabel": "Ninbo Star art paper · 350 GSM", "finishes": ["plain", "standardmatte", "gloss"], "square": true, "bothOnly": false}, "qr": {"material": "qrstock", "stockLabel": "Lykam matte coated paper · 300 GSM", "finishes": ["plain", "standardmatte", "gloss"], "square": false, "bothOnly": false}, "foil": {"material": "foilstock", "stockLabel": "Lykam matte coated paper · matte lamination", "finishes": ["goldfoil", "silverfoil"], "square": false, "bothOnly": false}, "roundedpaper": {"material": "roundedpaperstock", "stockLabel": "Ninbo Star art paper · 350 GSM", "finishes": ["plain", "standardmatte", "gloss"], "square": false, "bothOnly": false}};
Object.assign(CARD_MATERIALS,Object.fromEntries(Object.values(CARD_PROFILES).map(p=>[p.material,p.stockLabel])));
Object.assign(CARD_FINISHES,{"plain":"No added lamination","standardmatte": "Matte finish", "gloss": "Gloss finish", "spotuv": "Spot UV accents", "emboss": "Embossed (raised)", "deboss": "Debossed (pressed)", "natural": "Natural uncoated", "texture": "Textured paper", "cotton": "Cotton paper", "clear": "Clear acrylic", "frosted": "Frosted acrylic", "customshape": "Custom shape \u2014 supply outline", "goldfoil": "Gold foil", "silverfoil": "Silver foil"});
function cardProfile(type){return CARD_PROFILES[type]||null}
let cardDraft=null;
function normaliseCard(c,type){
 const profile=cardProfile(type);if(profile)return {type,material:profile.material,finish:profile.finishes.includes(c?.finish)?c.finish:profile.finishes[0],side:profile.bothOnly?'both':c?.side==='both'?'both':'front',orientation:profile.square?'landscape':c?.orientation==='portrait'?'portrait':'landscape',quantity:cardQuantity(c?.quantity)};
 const plastic=type==='plastic';
 return {material:plastic?'plastic':(['lykam','art','app'].includes(c?.material)?c.material:'lykam'),finish:(plastic?['straight','round']:['silky','linen','velvet','matte']).includes(c?.finish)?c.finish:(plastic?'straight':'silky'),side:c?.side==='both'?'both':'front',orientation:c?.orientation==='portrait'?'portrait':'landscape',quantity:cardQuantity(c?.quantity)};
}
// Card rates include tax. Preserve fractional paise in the 100-card
// reference until the batch total is calculated. Larger runs have their own rates.
function variantKey(c){return [c.material,c.finish,c.side].join('/')}
function cardPrice(config,batches=1,p){
 const override=p?.volumeRates?.find(r=>r.from===config.quantity&&r.variant===variantKey(config));
 if(override){
  const gross=override.paise,base=Math.round(gross*100/118);
  return {grossPaise:gross,basePaise:base,gstPaise:gross-base};
 }
 const tiered=config.quantity<=1000;
 const basis=tiered?100:config.quantity;
 const pricing=window.INKBYTE.cardPricing;
 const row=pricing.prices.find(r=>r.quantity===basis&&['material','finish','side'].every(k=>r[k]===config[k]));
 if(!row)return null;
 const reference=Math.round(row.total*(100-pricing.discountPercent));
 const reduction=tiered?printDiscountPaise(config.quantity*batches):0;
 const gross=Math.round(reference*config.quantity/basis)-reduction*config.quantity;
 const base=Math.round(gross*100/118);
 return {checkedAt:row.checkedAt||pricing.checkedAt,source:row.source,sourcePaise:Math.round(row.total*100),grossPaise:gross,basePaise:base,gstPaise:gross-base};
}
function cardConfigurationText(c){return `${CARD_MATERIALS[c.material]} · ${CARD_FINISHES[c.finish]} · ${cardProfile(c.type)?.square?'Square 2.5 × 2.5 in (requested)':c.orientation==='portrait'?'Portrait':'Landscape'} · ${c.side==='both'?'Front & back':'Front only'} · ${c.quantity} cards`}
function cartProduct(item){const p=product(item.id);if(p?.category==='flyers')return flyerVariant(p,item.gsm);if(!p?.cardType)return p;if(!item.card)return {...p,price:null};const c=normaliseCard(item.card,p.cardType),price=cardPrice(c,item.qty,p);return {...p,cardRate:price,price:price?price.basePaise/100:null,unit:`batch of ${c.quantity} cards`,card:c};}
function cardDefault(p){return normaliseCard({},p.cardType)}
function cardSelect(name,label,options,value){
 if(Object.keys(options).length===1)return '<div class="fixed-choice"><span>'+esc(label)+'</span><strong>'+esc(Object.values(options)[0])+'</strong></div>';
 return `<div class="field"><label for="card-${name}">${label}</label><select id="card-${name}" name="${name}">${Object.entries(options).map(([k,v])=>`<option value="${k}" ${k===String(value)?'selected':''}>${esc(v)}</option>`).join('')}</select></div>`}
function cardQuantityFields(quantity,batches){
 const custom=quantity>=CARD_CUSTOM_MIN;
 const options=Object.fromEntries(CARD_QUANTITIES.map(q=>[q,q.toLocaleString('en-IN')+' cards']));
 options.custom='More than 1,000 cards · Enter quantity';
 const label=batches>1?'Cards per batch ('+batches+' batches)':'Number of cards';
 return `<div class="field" style="display:grid">
  ${cardSelect('quantity',label,options,custom?'custom':quantity)}
  <div class="field" id="card-custom-field"${custom?'':' hidden'}>
   <label for="card-custom-quantity">Enter quantity (1,001–1,00,000 cards)</label>
   <input id="card-custom-quantity" name="customCards" type="number" inputmode="numeric" step="1" min="${CARD_CUSTOM_MIN}" max="${CARD_CUSTOM_MAX}" placeholder="e.g. 1250" value="${custom?quantity:''}" required${custom?'':' disabled'}>
  </div>
 </div>`;
}
function cardPage(p){
 const previous=editing(p);const savedDraft=previous?{...previous.design,config:previous.card}:readStore('card-draft-'+p.id,null);cardDraft={...{template:'signature',company:'YOUR BRAND',name:'Your name',role:'Your role',phone:'+91 00000 00000',email:'hello@yourbrand.com',website:'yourbrand.com',back:'A little detail.\nA lasting impression.',colour:'#142b45',previewSide:'front'},...p.cardSample,...savedDraft,artworkMode:null,config:normaliseCard(savedDraft?.config,p.cardType),files:{}};
 const c=cardDraft.config,plastic=p.cardType==='plastic',profile=cardProfile(p.cardType),square=profile?.square;
 return `<div class="wrap order-page card-studio">${crumb([['Print & stationery',shopUrl('printing')],['Visiting cards',shopUrl('printing','visiting-cards')],[p.name,null]])}<div class="card-studio-grid order-layout"><section class="card-visual-column order-gallery" aria-label="Selected card style">${productGallery(p)}</section><section class="card-order-column detail-info">
 <div class="order-meta"><a href="#${shopUrl('printing','visiting-cards')}">Visiting cards</a>${productNumber(p)}</div>
 <h1>${esc(p.name)}</h1><div class="order-specs">${[p.productBrand,p.availability?.label].filter(Boolean).map(v=>`<span>${esc(v)}</span>`).join('')}<span>${square?'2.5 × 2.5 in':'3.5 × 2 in'}</span><span>${square?'Square':'Standard size'}</span></div>
 <div id="card-price" class="order-price" aria-live="polite"></div>
 <form id="card-order-form" class="order-form" data-product="${p.id}"><div class="card-config-fields">${cardSelect('material','Material',profile?{[profile.material]:profile.stockLabel}:plastic?{plastic:CARD_MATERIALS.plastic}:Object.fromEntries(Object.entries(CARD_MATERIALS).filter(([k])=>['lykam','art','app'].includes(k))),c.material)}${cardSelect('finish',profile?'Finish':plastic?'Corner type':'Lamination',profile?Object.fromEntries(profile.finishes.map(k=>[k,CARD_FINISHES[k]])):Object.fromEntries(Object.entries(CARD_FINISHES).filter(([k])=>plastic?['straight','round'].includes(k):['silky','linen','velvet','matte'].includes(k))),c.finish)}<div class="form-row">${cardSelect('orientation','Orientation',square?{landscape:'Square'}:{landscape:'Landscape',portrait:'Portrait'},c.orientation)}${cardSelect('side','Printing sides',profile?.bothOnly?{both:'Front & back'}:{front:'Front only',both:'Front & back'},c.side)}</div>${cardQuantityFields(c.quantity,previous?.qty)}</div><details class="card-bulk-table"><summary>Compare quantity prices</summary><div id="card-tier-table"></div></details><div class="card-artwork-actions"><button class="btn light" type="button" data-card-panel="upload" aria-expanded="false" aria-controls="card-upload-panel">Choose artwork</button><button class="btn light" type="button" data-card-panel="design" aria-expanded="false" aria-controls="card-design-panel">Create your design</button></div><section id="card-upload-panel" class="card-panel" hidden><h2>Your artwork files</h2><p>Select PDF, PNG, JPG or WebP, up to 3 MB each. Send your files from the order receipt after checkout.</p><label class="upload-box">Front artwork or two-page PDF<input type="file" data-card-file="front" accept="application/pdf,image/png,image/jpeg,image/webp" aria-label="Front artwork or two-page PDF"></label><label class="upload-box">Back artwork (if separate)<input type="file" data-card-file="back" accept="application/pdf,image/png,image/jpeg,image/webp" aria-label="Back artwork"></label><div id="card-file-status" role="status"></div></section><section id="card-design-panel" class="card-panel" hidden><h2>Make it your own</h2><div class="card-preview-stage"><div class="eyebrow">Your design preview</div><div id="card-preview" class="card-design-preview"></div><div class="card-view-buttons"><button type="button" data-card-view="front" aria-pressed="true">Front</button><button type="button" data-card-view="back" aria-pressed="false">Back</button></div><p class="card-preview-caption">Design preview · colours and finish may vary in print</p></div><p>Replace the sample details with your own. Only edited fields go into your quote. Download the design PDF and attach it on your receipt.</p>${cardSelect('template','Design style',{signature:'Signature · dark',minimal:'Minimal · white',bold:'Bold · colour block'},cardDraft.template)}<div class="card-editor-fields">${[['company','Business name',40],['name','Your name',40],['role','Role / title',55],['phone','Phone',40],['email','Email',60],['website','Website',60]].map(([key,label,max])=>`<div class="field"><label for="design-${key}">${label}</label><input id="design-${key}" data-card-text="${key}" value="${esc(cardDraft[key])}" maxlength="${max}"></div>`).join('')}</div><div class="field"><label for="design-back">Back-of-card message</label><textarea id="design-back" data-card-text="back" maxlength="140" rows="3">${esc(cardDraft.back)}</textarea></div><div class="field"><label for="design-colour">Brand colour</label><input id="design-colour" type="color" data-card-text="colour" value="${/^#[0-9a-f]{6}$/i.test(cardDraft.colour)?cardDraft.colour:'#142b45'}"></div><label class="upload-box">Add your logo<input type="file" data-card-file="logo" accept="image/png,image/jpeg,image/webp" aria-label="Logo for card design"></label><button type="button" class="btn light" data-card-download>Download design PDF</button><small class="limit-note">Design draft with bleed and trim guides. Final print proof requires approval.</small></section><details class="order-extra"><summary>Order notes <span>Optional</span></summary><div class="field"><label for="card-notes">Special instructions <span class="muted">(optional)</span></label><textarea id="card-notes" name="notes" rows="2" maxlength="1000" placeholder="Brand colours, deadline or design help…"></textarea></div></details>
 <button class="btn full order-add" id="card-add-button" type="submit">Add to cart</button>
 <button type="submit" class="order-checkout" name="next" value="checkout">Continue to checkout →</button>
 <small class="order-hint">One batch contains your selected quantity. Email artwork with your reference after submission.</small></form>
 <details class="card-guidelines"><summary>Prepare your artwork</summary><p>Use a ${square?'2.7 × 2.7':'3.7 × 2.2'} inch file including bleed, at 300 DPI or higher. Keep important text and logos at least 5 mm inside the trim edge. CMYK colour and outlined fonts are recommended.</p>${profile?'<p>Requested materials and finishes are confirmed in your quotation. For foil, Spot UV, embossing or custom shapes, include a separate effect mask or cutting outline. For QR cards, upload your QR artwork and check it scans before approving the proof.</p>':''}<p>For two-sided printing, supply both sides or a two-page PDF. We’ll confirm the proof before production.</p></details><details class="order-extra"><summary>Delivery enquiry</summary><section class="card-delivery"><form id="card-delivery-form"><label for="card-pin">Delivery PIN code</label><div class="card-pin-row"><input id="card-pin" inputmode="numeric" pattern="[1-9][0-9]{5}" maxlength="6" required placeholder="6-digit PIN code"><button class="btn light" type="submit">Use this PIN</button></div></form><p>Delivery charges and estimated arrival are confirmed by our team for your PIN code and quantity.</p><div id="card-delivery-result" aria-live="polite"></div></section></details></section></div></div>`;
}
function cardSvg(side,bleed=false){
 const d=cardDraft,c=d.config,portrait=c.orientation==='portrait',square=cardProfile(c.type)?.square,w=square?750:portrait?600:1050,h=square?750:portrait?1050:600,pad=bleed?30:0;
 const colour=/^#[0-9a-f]{6}$/i.test(d.colour)?d.colour:'#142b45',light=d.template==='minimal',fg=light?'#142b45':'#ffffff',bg=light?'#ffffff':colour,accent=light?colour:'#ffc83d';
 const back=side==='back',x=65,company=esc(d.company||'YOUR BRAND');
 let contents=`<rect width="${w}" height="${h}" fill="${bg}"/><rect x="0" y="0" width="${d.template==='bold'?w:12}" height="${d.template==='bold'?h*.25:h}" fill="${accent}"/>`;
 if(back){const lines=String(d.back||'Your brand. Your story.').split('\n').flatMap(s=>s.match(/.{1,32}(?:\s|$)|.{1,32}/g)||['']).slice(0,5);contents+=`<text x="${w/2}" y="${h*.3}" text-anchor="middle" fill="${fg}" font-size="${portrait?30:38}" font-weight="700">${company}</text><line x1="${w*.4}" x2="${w*.6}" y1="${h*.4}" y2="${h*.4}" stroke="${accent}" stroke-width="5"/>${lines.map((l,i)=>`<text x="${w/2}" y="${h*.52+i*36}" text-anchor="middle" fill="${fg}" font-size="26">${esc(l)}</text>`).join('')}`;}else{
 contents+=`<text x="${x}" y="${h*.18}" fill="${d.template==='bold'?'#142b45':accent}" font-size="${portrait?24:32}" font-weight="700">${company}</text><text x="${x}" y="${h*.45}" fill="${fg}" font-size="${portrait?32:42}" font-weight="700">${esc(d.name)}</text><text x="${x}" y="${h*.45+40}" fill="${fg}" font-size="24">${esc(d.role)}</text>${[d.phone,d.email,d.website].map((v,i)=>`<text x="${x}" y="${h*.70+i*34}" fill="${fg}" font-size="${portrait?19:23}">${esc(v)}</text>`).join('')}`;
 if(d.logoData)contents+=`<image href="${d.logoData}" x="${w-180}" y="${h*.28}" width="110" height="110" preserveAspectRatio="xMidYMid meet"/>`;
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${w+pad*2} ${h+pad*2}" width="${w+pad*2}" height="${h+pad*2}" role="img" aria-label="${side==='back'?'Back':'Front'} card design"><rect x="${-pad}" y="${-pad}" width="${w+pad*2}" height="${h+pad*2}" fill="${bg}"/>${contents}${bleed?`<rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="#999" stroke-width="1" stroke-dasharray="8 8"/>`:''}</svg>`;
}
function updateCardPreview(){if(!cardDraft||!$('#card-preview'))return;const d=cardDraft,box=$('#card-preview'),file=d.artworkMode==='upload'?d.files?.[d.previewSide]:null;box.classList.toggle('portrait',d.config.orientation==='portrait');box.classList.toggle('rounded',d.config.finish==='round'||d.config.type==='roundedpaper');box.classList.toggle('square',!!cardProfile(d.config.type)?.square);box.innerHTML=file?.url?`<img src="${file.url}" alt="${esc(d.previewSide)} artwork preview">`:cardSvg(d.previewSide);$$('[data-card-view]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.cardView===d.previewSide));b.disabled=b.dataset.cardView==='back'&&d.config.side!=='both'});if(d.config.side!=='both'&&d.previewSide==='back'){d.previewSide='front';updateCardPreview()}const {files,logoData,...safeDraft}=d;writeStore('card-draft-'+$('#card-order-form').dataset.product,safeDraft);}
function updateCardPrice(){
 if(!cardDraft||!$('#card-price'))return;
 const previous=editing(product($('#card-order-form').dataset.product));
 const batches=previous?.qty||1;
 const input=$('#card-custom-quantity');
 if(!input.disabled){
  if(!input.validity.valid){
   $('#card-price').innerHTML='<p>Enter a whole number from 1,001 to 1,00,000 cards.</p>';
   $('#card-add-button').textContent=previous?'Save changes':'Enter quantity';
   renderTiers({...cardDraft.config,quantity:null},batches);
   return;
  }
  cardDraft.config.quantity=input.valueAsNumber;
 }
 const c=cardDraft.config,v=cardPrice(c,batches,product($('#card-order-form').dataset.product));
 const pieces=c.quantity*batches;
 const total=v?v.grossPaise*batches/100:null;
 $('#card-price').innerHTML=v?`<div class="card-price-main">${pricePair(total)} <span class="batch-label">for ${pieces.toLocaleString('en-IN')} cards</span></div><p>${Number.isInteger(total)?'Including 18% GST':'Order total '+billingMoney(total)+' including 18% GST'} · ${unitMoney(total/pieces)} per card</p>`:`<div class="card-price-main">Request price</div><p>We’ll confirm the price for ${pieces.toLocaleString('en-IN')} cards before ordering.</p>`;
 const p=product($('#card-order-form').dataset.product);
 $('#card-price').insertAdjacentHTML('beforeend',betterValue(p,c.quantity,cart.indexOf(previous),c,batches));
 $('#card-add-button').textContent=previous?'Save changes':v?'Add to cart · '+money(total):'Add to quote';
 renderTiers(c,batches);
 updateCardPreview();
}
function renderTiers(config,batches){
 const priced=[], custom=[];
 for(const quantity of CARD_QUANTITIES){
  const price=cardPrice({...config,quantity},batches,product($('#card-order-form').dataset.product));
  const current=config.quantity===quantity;
  const count=quantity.toLocaleString('en-IN');
  const pick=`<button type="button" data-tier="${quantity}" aria-pressed="${current}" aria-label="Select ${count} cards">${count}</button>`;
  if(price)priced.push(`<tr class="${current?'selected':''}"><td>${pick}</td><td>${unitMoney(price.grossPaise/100/quantity)}</td><td>${money(price.grossPaise*batches/100)}</td></tr>`);
  else custom.push(pick);
 }
 const table=priced.length?`<table><caption>${batches>1?'Choose cards per batch. Totals cover all '+batches+' batches.':'Choose a quantity.'} Prices include GST. Per-card rates are rounded for display.</caption><thead><tr><th>Cards</th><th>Per card</th><th>Total</th></tr></thead><tbody>${priced.join('')}</tbody></table>`:'';
 const choices=custom.length?`<div class="tier-inquiry"><p>Choose a quantity for a custom quote</p>${custom.join('')}</div>`:'';
 $('#card-tier-table').innerHTML=table+choices;
 $('.card-bulk-table summary').textContent=priced.length>1?'Compare quantity prices':'Quantity & custom quotes';
 $('#card-delivery-result').replaceChildren();
}
document.addEventListener('click',event=>{
 const tier=event.target.closest('#card-tier-table [data-tier],#card-price [data-tier]');
 if(!tier)return;
 const quantity=$('#card-quantity');
 quantity.value=tier.dataset.tier;
 quantity.dispatchEvent(new Event('change',{bubbles:true}));
 $('#card-tier-table [aria-pressed=true]')?.focus({preventScroll:true});
});
function initCardPage(){if($('#card-order-form'))updateCardPrice();}
async function downloadCardDesign(){
 const button=$('[data-card-download]');if(button)button.disabled=true;
 try{await loadPdfLibrary();const pdf=await window.PDFLib.PDFDocument.create(),d=cardDraft,c=d.config;for(const side of c.side==='both'?['front','back']:['front']){const svg=cardSvg(side,true),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));try{const img=new Image();img.src=url;await img.decode();const canvas=document.createElement('canvas');canvas.width=cardProfile(c.type)?.square?810:c.orientation==='portrait'?660:1110;canvas.height=cardProfile(c.type)?.square?810:c.orientation==='portrait'?1110:660;canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);const png=await pdf.embedPng(canvas.toDataURL('image/png'));const page=pdf.addPage(cardProfile(c.type)?.square?[194.4,194.4]:c.orientation==='portrait'?[158.4,266.4]:[266.4,158.4]);page.drawImage(png,{x:0,y:0,width:page.getWidth(),height:page.getHeight()});}finally{URL.revokeObjectURL(url)}}const url=URL.createObjectURL(new Blob([await pdf.save()],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download='INKBYTE-visiting-card-design-draft.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);toast('Design PDF downloaded. Attach it on your receipt.');}catch(err){console.error(err);toast('The PDF could not be created. Please try again.')}finally{if(button)button.disabled=false}
}
document.addEventListener('click',e=>{const panel=e.target.closest('[data-card-panel]');if(panel){const target=$('#card-'+panel.dataset.cardPanel+'-panel');const opening=target.hidden;if(opening)cardDraft.artworkMode=panel.dataset.cardPanel;['upload','design'].forEach(name=>{const el=$('#card-'+name+'-panel');el.hidden=name!==panel.dataset.cardPanel||!opening;const button=$('[data-card-panel="'+name+'"]');button.setAttribute('aria-expanded',String(!el.hidden));});updateCardPreview();if(!target.hidden){target.scrollIntoView({behavior:'smooth',block:'nearest'});}}const view=e.target.closest('[data-card-view]');if(view&&cardDraft){cardDraft.previewSide=view.dataset.cardView;updateCardPreview()}if(e.target.closest('[data-card-download]'))downloadCardDesign();});
document.addEventListener('input',e=>{if(e.target.id==='card-custom-quantity')updateCardPrice();if(e.target.id==='card-pin')$('#card-delivery-result').replaceChildren();if(e.target.dataset.cardText&&cardDraft){cardDraft[e.target.dataset.cardText]=e.target.value;updateCardPreview()}});
document.addEventListener('change',async e=>{
 if(!cardDraft||!$('#card-order-form'))return;const t=e.target;
 if(t.closest('#card-order-form')&&t.tagName==='SELECT'){
  if(t.id==='card-quantity'){
   const input=$('#card-custom-quantity');
   const custom=t.value==='custom';
   $('#card-custom-field').hidden=input.disabled=!custom;
   if(custom){input.focus();input.select()}
   else cardDraft.config.quantity=cardQuantity(t.value);
  }else if(t.name==='template')cardDraft.template=t.value;
  else cardDraft.config=normaliseCard({...cardDraft.config,[t.name]:t.value},product($('#card-order-form').dataset.product).cardType);
  updateCardPrice();
 }
 if(t.dataset.cardFile){const file=t.files?.[0],side=t.dataset.cardFile;if(!file)return;const ok=['image/png','image/jpeg','image/webp',...(side==='logo'?[]:['application/pdf'])].includes(file.type);if(!ok||!file.size||file.size>3*1024*1024){t.value='';toast('Choose a supported file up to 3 MB.');return}if(side==='logo'){const reader=new FileReader();reader.onload=()=>{cardDraft.logoData=reader.result;updateCardPreview()};reader.readAsDataURL(file);return}if(cardDraft.files[side]?.url)URL.revokeObjectURL(cardDraft.files[side].url);cardDraft.files[side]={attachment:holdFile(file),name:file.name,url:file.type.startsWith('image/')?URL.createObjectURL(file):null};$('#card-file-status').textContent=Object.entries(cardDraft.files).map(([k,f])=>`${k}: ${f.name}`).join(' · ')+' — selected locally. Send from your receipt.';cardDraft.previewSide=side;updateCardPreview();}
});
document.addEventListener('submit',e=>{
 if(e.target.id==='card-order-form'){
  e.preventDefault();
  const f=e.target,p=product(f.dataset.product);
  const input=f.elements.namedItem('customCards');
  if(!input.disabled&&!input.reportValidity())return;
  const quantity=input.disabled?f.elements.namedItem('quantity').value:input.valueAsNumber;
  const c=normaliseCard({...cardDraft.config,quantity},p.cardType),d=cardDraft,details=cardConfigurationText(c),design=d.artworkMode==='design';const changes=design?['template','company','name','role','phone','email','website','back','colour'].filter(k=>d[k]&&d[k]!==p.cardSample?.[k]):[];
 const designNotes=design?changes.map(k=>k+': '+d[k]).join(' · '):'';
 const item={id:p.id,qty:1,design:design?Object.fromEntries(['template','company','name','role','phone','email','website','back','colour'].map(k=>[k,d[k]])):null,userNotes:String(new FormData(f).get('notes')||''),card:c,brand:changes.includes('company')?String(d.company).slice(0,30):'',size:details,personalisation:design?'Custom card design':'Supplied artwork / design to confirm',artworkName:Object.values(design?{}:d.files).map(x=>x.name).join(', '),notes:[designNotes,String(new FormData(f).get('notes')||'')].filter(Boolean).join('\n'),key:'card-'+Date.now()+'-'+Math.random().toString(36).slice(2)};if(!design){
  item.attachment=d.files.front?.attachment;
  item.backAttachment=d.files.back?.attachment;
 }
 if(!design&&!item.artworkName&&editing(p))item.artworkName=editing(p).artworkName;if(saveEdit(item,f))return;if(alreadyAdded(f,item,e.submitter?.value==='checkout'))return;trackShop('Product added',{code:p.productNumber});cart.push(item);persistCart();if(e.submitter?.value==='checkout'){go('/checkout');return}toast(`${c.quantity} configured cards added.`,'/cart','View cart');}
 if(e.target.id==='card-delivery-form'){e.preventDefault();const pin=$('#card-pin').value;if(!/^[1-9]\d{5}$/.test(pin))return;checkoutDraft={...checkoutDraft,postcode:pin};$('#card-delivery-result').textContent='PIN saved for checkout. We’ll confirm delivery after submission.';}
});
