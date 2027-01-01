'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { LazyMotion, domAnimation, m, MotionConfig } from 'framer-motion';
import { House, LayoutGrid, ChevronLeft, ArrowUp, ArrowRight, ArrowUpRight, ChevronRight, Heart, Mail, Menu, MessageCircle, MapPin, PackageCheck, Palette, Phone, Search, ShoppingBag, Sparkles, Gift, PenTool } from 'lucide-react';
import { catalogue, money, shop, productUrl, type Product } from '@/lib/catalogue';
import business from '@/lib/business.json';
import { runtime } from '@/generated/runtime.json';
import Account from './account';
import GoogleAnalytics from './google-analytics';
import {storeData,type Listing} from '@/lib/listings';

declare global { interface Window { INKBYTE: typeof catalogue; INKBYTE_NEXT?: boolean; INKBYTE_ROUTE?: string; } }
let runtimePromise: Promise<void> | undefined;
function loadCommerce(entries:Listing[]) {
  if (!runtimePromise) runtimePromise = (async () => {
    window.INKBYTE = storeData(entries);
    window.INKBYTE_NEXT = true;
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      let started = false;
      const onReady = () => { started = true; };
      window.addEventListener('inkbyte:ready', onReady, { once: true });
      const finish = () => {
        window.removeEventListener('inkbyte:ready', onReady);
        if (started) resolve();
        else reject(new Error('Store unavailable'));
      };
      script.src = runtime;
      script.onload = script.onerror = finish;
      document.head.appendChild(script);
    });
  })();
  return runtimePromise;
}

const navigation = [
  ['All products', shop()], ['Corporate gifts', shop('', 'corporate')],
  ['Drinkware', shop('', 'drinkware')], ['Print & stationery', shop('', 'printing')],
  ['Visiting cards', shop('visiting-cards')], ['Clothing & bags', shop('', 'apparel')],
  ['Wedding invitations', shop('', 'wedding')], ['Gift hampers', shop('', 'hampers')],
];

function Logo() {
  return <a className="brand" href="/" aria-label="Inkbyte home"><span className="brand-logo"><img src="/assets/inkbyte-logo.png" alt="Inkbyte" width="760" height="205" /></span></a>;
}

function ProductPhoto({ product, full = false, eager = false }: { product: Product; full?: boolean; eager?: boolean }) {
  const photo = product.photo, sheet = product.customImage ? {src:product.customImage,width:1200,height:1200,columns:1,rows:1} : catalogue.photoSheets[photo.sheet];
  if (photo.thumbnail && !full) return <img className="editor-photo" src={`/${photo.thumbnail}`}
    srcSet={sheet.width>(photo.thumbnailWidth||0)?`/${photo.thumbnail} ${photo.thumbnailWidth}w, /${sheet.src} ${sheet.width}w`:undefined}
    sizes="(max-width:640px) 46vw, 296px"
    onError={event=>{const image=event.currentTarget;if(!image.dataset.retried){image.dataset.retried='1';image.removeAttribute('srcset');image.src='/'+sheet.src}else if(image.dataset.retried==='1'){image.dataset.retried='2';image.src='/zoom/'+photo.sheet}else{image.hidden=true;image.parentElement?.setAttribute('aria-label',product.name)}}} alt={product.name} width={480} height={480} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
  const style = { '--photo-column': photo.index % sheet.columns, '--photo-row': Math.floor(photo.index / sheet.columns), '--photo-columns': sheet.columns, '--photo-rows': sheet.rows, '--photo-aspect': (sheet.width * sheet.rows) / (sheet.height * sheet.columns) } as CSSProperties;
  return <span className="product-photo" role="img" aria-label={product.name}><span className="product-photo-frame" style={style}><img src={`/${sheet.src}`} alt="" width={sheet.width} height={sheet.height} loading={eager ? 'eager' : 'lazy'} decoding="async" /></span></span>;
}

function SearchBox() {
  return <form className="search-form premium-search" role="search" autoComplete="off">
    <Search size={19} className="search-leading" aria-hidden="true" />
    <input name="q" type="search" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded="false" aria-controls="premium-search-results" autoComplete="off" enterKeyHint="search" placeholder="Try 100 pens or bottles under ₹500" aria-label="Search products" maxLength={100} />
    <button className="search-clear" type="button" aria-label="Clear search" hidden>×</button>
    <button className="search-submit" aria-label="Submit product search" type="submit"><ArrowRight size={19} /></button>
    <div className="search-dropdown" id="premium-search-results" role="listbox" aria-label="Product search suggestions" hidden />
    <span className="search-status sr-only" role="status" aria-live="polite" />
  </form>;
}

function Header({ path }: { path: string }) {
  return <div id="header" className={path==='/'?'premium-header flagship-header':'premium-header'}>
    <div className="announcement"><div className="wrap flex items-center justify-between gap-4"><span className="flex items-center gap-2"><Sparkles size={13} /> Custom printing & bulk gifting enquiries</span><a href="mailto:support@inkbyte.co" className="announcement-email">support@inkbyte.co <ArrowUpRight size={13} /></a></div></div>
    <header className="site-header"><div className="wrap header-main">
      <button className="icon-btn mobile-menu-button" data-action="menu" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-drawer"><Menu size={23} /></button>
      <Logo /><SearchBox />
      <div className="header-actions">
        <a className="header-contact" href="/contact"><MessageCircle size={21} /><span>Need help?<b>Contact us</b></span></a>
        <Account />
        <a className="icon-btn" href="#/saved" aria-label="Saved products"><Heart size={22} /><span className="counter saved-counter hidden" /></a>
        <a className="icon-btn" href="#/cart" aria-label="Shopping cart"><ShoppingBag size={22} /><span className="counter cart-counter hidden" /></a>
      </div>
    </div><div className="nav-row"><nav className="wrap desktop-nav" aria-label="Main navigation">{navigation.map(([label, href]) => <a key={label} href={href} className={path === href ? 'active' : ''}>{label==='All products'&&<LayoutGrid size={16}/>}{label}</a>)}<a className="quote-link" href="/quote">Bulk orders <ArrowUpRight size={16} /></a></nav></div></header>
  </div>;
}

function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <m.div className={className} initial={{ opacity: 1, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ duration: 0.45, ease: 'easeOut' }}>{children}</m.div>;
}

function ProductTile({ product }: { product: Product }) {
  return <article className="editor-product">
    <div className="editor-product-image"><button type="button" className="ib-preview" data-preview={product.id} aria-label={`Quick view ${product.name}`}><Search size={16}/></button><a href={productUrl(product)} aria-label={`View ${product.name}`}><ProductPhoto product={product} /></a><button className="save-btn" data-action="save" data-id={product.id} aria-label={`Save ${product.name}`} aria-pressed="false"><Heart size={18} /></button></div>
    <div className="editor-product-copy"><span className="editor-product-code">{product.productNumber} <span>·</span> {catalogue.categories.find(c => c.id === product.category)?.name}</span><h3><a href={productUrl(product)}>{product.name}</a></h3><div className="flex items-center justify-between gap-3"><p className="editor-price">{product.price ? (
        <span className="price-pair">
          {product.regularPrice && product.regularPrice > product.price && money(product.regularPrice) !== money(product.price) && <s className="regular-price"><span className="sr-only">Regular price </span>{money(product.regularPrice)}</s>}
          <span className="selling-price"><span className="sr-only">Selling price </span>{money(product.price)}</span>
        </span>
      ) : 'Request price'}<small>{product.price ? `Per ${product.unit} · GST extra` : 'Personalised quotation'}</small></p></div></div>
    <div className="shelf-actions">
      <button type="button" className="card-buy" data-action="quick-add" data-id={product.id} aria-label={`Add ${product.name} to cart without personalisation`}><ShoppingBag size={16}/>Add to cart</button>
      <a href={productUrl(product)}>Customise</a>
    </div>
  </article>;
}

function departmentProduct(items:Product[],code:string) {
 const first=catalogue.products.find(p=>p.productNumber===code)!;
 return items.find(p=>p.id===first.id)||items.find(p=>p.category===first.category)||first;
}
const departments = [
  ['Build a kit','GH-03','#/hamper'],
  ['Drinkware','T-05',shop('', 'drinkware')],
  ['Visiting cards','VC-01',shop('visiting-cards')],
  ['Pens','P-01',shop('pens')],
  ['Bags','B-06',shop('bags')],
  ['Notebooks','N-11',shop('notebooks')],
  ['Clothing','TS-02',shop('t-shirts')],
  ['Keychains','K-04',shop('keychains')],
  ['Stamps','RS-02',shop('stamps')],
];
const slides = [
  {name:'gifting', label:'Inkbyte · Bengaluru',title:'Corporate gifts',accent:'& custom print',body:'Personalise team kits, drinkware and stationery with your name or logo.',alt:'Inkbyte tote, notebook, bottle and mug in navy and gold',link:shop(),cta:'Shop all'},
  {name:'drinkware',label:'Personalised drinkware',title:'Made for',accent:'every sip.',body:'Explore bottles, travel mugs and tumblers in colours to match your team.',alt:'Branded bottle, straw tumbler and golden mug',link:shop('', 'drinkware'),cta:'Drinkware'},
  {name:'printing',label:'Print & stationery',title:'Make your',accent:'first impression.',body:'Choose the right paper, finish and format for your visiting cards, envelopes and flyers.',alt:'Coordinated foil cards, envelope and printed stationery',link:shop('', 'printing'),cta:'Shop print'}
];

function Hero(){
  const [index,setIndex]=useState(0);
  const slide=slides[index];
  const change=(step:number)=>setIndex(value=>(value+slides.length+step)%slides.length);
  return <section className={'campaign '+slide.name} aria-label="Featured collections" aria-roledescription="carousel">
    <div className="wrap campaign-inner">
      <div className="campaign-copy" aria-live="polite" aria-atomic="true">
        <div className="campaign-label">{slide.label}</div>
        <h1>{slide.title}{' '}<br/><span>{slide.accent}</span></h1>
        <p>{slide.body}</p>
        <div className="campaign-actions">
          <a className="btn" href={slide.link}>{slide.cta}<ArrowRight size={18}/></a>
          <a href="/quote">Bulk quote <ArrowUpRight size={17}/></a>
        </div>
      </div>
      <a className="campaign-art" href={slide.link} aria-label={slide.cta}>
        <img src={'/assets/campaigns/'+slide.name+'.webp'} srcSet={`/assets/campaigns/${slide.name}-mobile.webp 768w, /assets/campaigns/${slide.name}.webp 1536w`} sizes="(max-width:640px) 94vw, 64vw" alt={slide.alt} width={1536} height={1024} fetchPriority="high"/>
      </a>
      <div className="campaign-controls">
        <button aria-label="Previous banner" onClick={()=>change(-1)}><ChevronLeft size={18}/></button>
        {slides.map((item,i)=><button className="campaign-indicator" key={item.name} aria-label={'Show '+item.label} aria-pressed={index===i} onClick={()=>setIndex(i)} />)}
        <button aria-label="Next banner" onClick={()=>change(1)}><ChevronRight size={18}/></button>
      </div>
    </div>
  </section>;
}

function MobileTools({path}:{path:string}){
  const [scrolled,setScrolled]=useState(false);
  useEffect(()=>{
    const check=()=>{setScrolled(window.scrollY>700);document.body.classList.toggle('ib-scrolled',window.scrollY>90)};
    check();window.addEventListener('scroll',check,{passive:true});
    return ()=>window.removeEventListener('scroll',check);
  },[]);
  return <>
    {scrolled&&<button className="ib-top" aria-label="Back to top" onClick={()=>window.scrollTo({top:0,behavior:'instant'})}><ArrowUp size={20}/></button>}
    <nav aria-label="Shopping shortcuts" className="ib-mobile">
      <a aria-current={path==='/'?'page':undefined} href="/"><House/>Home</a>
      <button data-action="menu" aria-controls="mobile-drawer" aria-expanded="false"><LayoutGrid/>Categories</button>
      <button onClick={()=>document.querySelector<HTMLInputElement>('.premium-search input')?.focus({preventScroll:true})}><Search/>Search</button>
      <a href="#/saved" aria-current={path==='/saved'?'page':undefined}><Heart/>Wishlist</a>
      <a href="#/cart" aria-current={path==='/cart'?'page':undefined}><ShoppingBag/>Cart</a>
    </nav>
  </>;
}

const shelves = [
  {name:'Featured',codes:['T-05','GH-03','P-01','B-06','N-11','K-01'],link:shop()},
  {name:'Gift sets', codes:['GH-02','GH-01','GH-07','GH-06','GH-03','GH-04'],link:shop('', 'hampers')},
  {name:'Drinkware',codes:['T-13','BT-03','T-01','T-02','BT-07','BT-02'],link:shop('', 'drinkware')},
  {name:'Under ₹100',codes:['K-03','P-02','B-07','K-04','P-05','P-03'],link:'#/shop?collection=all&max=99'}
];
function ProductShelf({items}:{items:Product[]}){
  const [selected,setSelected]=useState(0);
  const shelf=shelves[selected];
  useEffect(()=>{window.dispatchEvent(new Event('inkbyte:sync'))},[selected]);
  return <section className="wrap storefront-shelf">
    <div className="department-heading">
      <h2>Inkbyte picks</h2>
      <a href={shelf.link}>View all <ArrowRight size={17}/></a>
    </div>
    <div className="shelf-tabs" role="group" aria-label="Product collections">
      {shelves.map((s,i)=><button key={s.name} aria-pressed={selected===i} onClick={()=>setSelected(i)}>{s.name}</button>)}
    </div>
    <div key={shelf.name} className="shelf-items" aria-live="polite">
      {shelf.codes.map(code=>items.find(p=>p.productNumber===code)).filter((p):p is Product=>!!p).map(p=><ProductTile key={p.id} product={p}/>)}
    </div>
  </section>
}

function departmentRate(link:string,items:Product[]) {
  if (link==='#/hamper') return 'Custom kit';
  const group=link.split('/').pop();
  const prices=items.filter(p=>group==='drinkware'
    ? ['bottles','tumblers','mugs'].includes(p.category) : p.category===group)
    .map(p=>p.initialPrice).filter((n):n is number=>typeof n==='number');
  return prices.length ? 'From '+money(Math.min(...prices))+(group==='visiting-cards'?' / 100':'') : 'Get a quote';
}

function NewCollections({items}:{items:Product[]}) {
  const groups=new Map<string,Product>();
  for(const p of items)if(p.studioSample&&!groups.has(p.category))groups.set(p.category,p);
  if(!groups.size)return null;
  return <section className="wrap ib-arrivals" aria-label="New collections">
    <div className="department-heading"><h2>New in store</h2><a href={shop()}>All products <ArrowRight size={17}/></a></div>
    <div className="ib-arrival-grid">
      {Array.from(groups,([id,p])=><a href={shop(id)} key={id}>
        <ProductPhoto product={p}/>
        <span>{id==='bags'?'Bags':catalogue.categories.find(c=>c.id===id)?.name}</span>
      </a>)}
    </div>
  </section>;
}

function Home({items}:{items:Product[]}) {
  return <div className="premium-home flagship">
    <Hero/>
    <section className="wrap departments">
      <div className="department-heading">
        <h2>Shop by category</h2>
        <a href={shop()}>View all products <ArrowRight size={17}/></a>
      </div>
      <div className="department-row">
        {departments.map(([name,code,link])=><a key={code} href={link}>
          <span><ProductPhoto product={departmentProduct(items,code)}/></span>{name}<small className="dept-rate">{departmentRate(link,items)}</small>
        </a>)}
      </div>
    </section>
    <ProductShelf items={items}/>
    <NewCollections items={items}/>
    <section className="wrap ib-budgets">
      <h2>Shop by budget</h2>
      <div>{[100,250,500,1000].map(n=><a href={`#/shop?collection=all&max=${n-0.01}`} key={n}>Under {money(n)} <ArrowUpRight size={16}/></a>)}</div>
    </section>
    <section className="wrap shop-stories" aria-label="More collections">
      <a href={shop("", "printing")} className="printing">
        <img loading="lazy" src="/assets/campaigns/printing.webp" srcSet="/assets/campaigns/printing-mobile.webp 768w, /assets/campaigns/printing.webp 1536w" sizes="(max-width:640px) 94vw, 46vw" alt="" width="1536" height="1024"/>
        <div><small>PRINT STUDIO</small><h2>Custom printing</h2><span>Explore stationery <ArrowRight size={16}/></span></div>
      </a>
      <a href="#/hamper" className="drinkware">
        <img loading="lazy" src="/assets/campaigns/drinkware.webp" srcSet="/assets/campaigns/drinkware-mobile.webp 768w, /assets/campaigns/drinkware.webp 1536w" sizes="(max-width:640px) 94vw, 46vw" alt="" width="1536" height="1024"/>
        <div><small>TEAM GIFTING</small><h2>Build a hamper</h2><span>Choose your gifts <ArrowRight size={16}/></span></div>
      </a>
    </section>

  </div>;
}

const footerGroups = [
  { title: 'Shop categories', links: [['Mugs & drinkware', shop('', 'drinkware')], ['Bottles', shop('bottles')], ['Tumblers', shop('tumblers')], ['Notebooks', shop('notebooks')], ['Pens & keychains', shop('', 'accessories')], ['BAGS', shop('bags')], ['Visiting cards', shop('visiting-cards')], ['Flyers', shop('flyers')], ['Envelopes', shop('envelopes')], ['Explore all products', shop()]] },
  { title: 'Corporate gifts', links: [['Build a gift hamper', '#/hamper'], ['Bulk orders', '/quote'], ['Custom branding', '#/help?topic=artwork'], ['Employee welcome kits', '/services/employee-welcome-kits'], ['Event & conference gifts', shop('', 'corporate')], ['Gift hampers', shop('', 'hampers')], ['Get a personalised quote', '/quote']] },
  { title: 'Here to help', links: [['Contact us', '/contact'], ['FAQs', '/help'], ['Leave a review', '/review'], ['Artwork & personalisation', '#/help?topic=artwork'], ['Pricing & delivery', '#/help?topic=delivery'], ['Saved products', '#/saved'], ['Saved requests', '#/history'], ['About INKBYTE', '/about'], ['Shipping & changes', '#/guidance'], ['Privacy & terms', '#/privacy']] },
];

function Footer() {
  return <footer className="premium-footer" id="footer"><div className="wrap"><div className="footer-gold-line" /><div className="premium-footer-grid"><div className="premium-footer-brand"><Logo /><p>Custom printing and corporate gifts from Peenya, Bengaluru.</p><div className="footer-project"><strong>Let’s make something yours.</strong><p>A product question or a big gifting idea?<br />We’re here to help.</p><a className="footer-mail-button" href="mailto:support@inkbyte.co"><Mail size={18} /><span>Email our team</span><ArrowRight size={18} /></a></div></div>{footerGroups.map(group => <div className="premium-footer-column" key={group.title}><h2>{group.title}</h2><ul>{group.links.map(([label, href]) => <li key={label}><a href={href}>{label}</a></li>)}</ul></div>)}<div className="premium-footer-column footer-contact"><h2>Contact</h2><a className="footer-contact-item" href={business.maps} target="_blank" rel="noopener noreferrer"><span><MapPin size={20} /></span><div><strong>Peenya, Bengaluru</strong><small>View on Google Maps <ArrowUpRight size={12} /></small></div></a><a className="footer-contact-item" href="tel:+919606796764"><span><Phone size={20} /></span><div><strong>+91 96067 96764</strong><small>Call our team</small></div></a><a className="footer-contact-item" href="mailto:support@inkbyte.co"><span><Mail size={20} /></span><div><strong>support@inkbyte.co</strong><small>Product & order enquiries</small></div></a><a className="footer-contact-item" href="https://wa.me/919606796764" target="_blank" rel="noopener noreferrer"><span><MessageCircle size={20} /></span><div><strong>Chat on WhatsApp</strong><small>Let’s talk about your idea <ArrowUpRight size={12} /></small></div></a></div></div><nav className="ib-service-links" aria-label="Printing and gifting services">
  <a href="/services/printing-in-peenya">Printing in Peenya</a>
  <a href="/services/corporate-gifts-bangalore">Corporate gifts in Bangalore</a>
  <a href="/services/customised-gifts-online">Customised gifts online</a>
  <a href="/collections/t-shirts">Bulk T-shirt printing</a>
  <a href="/services/employee-welcome-kits">Employee welcome kits</a>
  <GoogleAnalytics />
</nav><div className="premium-footer-bottom"><p>© {new Date().getFullYear()} INKBYTE. All rights reserved.</p><span>Made for your people. Made personal.</span><span>Bengaluru, India <span className="footer-dot">·</span> INR ₹</span></div></div><div className="footer-benefits"><div className="wrap grid grid-cols-2 gap-6 lg:grid-cols-4"><span><Palette /> Custom personalisation</span><span><PackageCheck /> Artwork & order guidance</span><span><MessageCircle /> Dedicated support</span><span><Gift /> Corporate & bulk gifting</span></div></div></footer>;
}

export function Storefront({ entries=[], initialPath = '/', initialGrid, children, landing }: { entries?: Listing[]; initialPath?: string; initialGrid?: string; children?:ReactNode; landing?:ReactNode }) {
  // The runtime takes over this node once, then owns filters and scrolling.
  const [grid] = useState(() => initialGrid ? { __html: initialGrid } : undefined);
  const [path, setPath] = useState(initialPath);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const gsm = new URLSearchParams(window.location.search).get('gsm');
    window.INKBYTE_ROUTE=initialPath+(initialPath.startsWith('/product/')&&gsm?'?gsm='+encodeURIComponent(gsm):'');
    const update = () => setPath(window.location.hash.slice(1) || initialPath);
    update(); window.addEventListener('hashchange', update);
    let active = true;
    loadCommerce(entries).then(() => { if (active) setReady(true); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; window.removeEventListener('hashchange', update); };
  }, []);
  useEffect(() => { if (ready) window.dispatchEvent(new Event('inkbyte:sync')); }, [path, ready]);
  return <MotionConfig reducedMotion="user"><LazyMotion features={domAnimation}><a href="#content" className="skip-link" onClick={e => { e.preventDefault(); document.getElementById('content')?.focus(); }}>Skip to content</a><Header path={path} /><main id="content" tabIndex={-1} className="store-content">
    {path === '/' && (landing ?? <Home items={storeData(entries).products}/>)}
    {failed && <div className="wrap shop-retry" role="alert">
      <span>Shopping tools couldn’t load. <a href="mailto:support@inkbyte.co">Email us for help</a></span>
      <button className="btn" onClick={() => window.location.reload()}>Try again</button>
    </div>}
    {!ready && path === initialPath && children}
    {!ready && !failed && path !== '/' && ((!children && !grid) || path!==initialPath) &&
      <div className="store-loading" role="status"><span className="loading-dot" /><p>Loading…</p></div>}
    <div id="main" tabIndex={-1} data-initial-grid={grid && !ready ? '' : undefined}
      hidden={!ready && !!grid && path!==initialPath}
      dangerouslySetInnerHTML={grid}
      className={path === '/' ? 'commerce-home-host' : 'commerce-pages'} />
  </main><Footer /><MobileTools path={path}/><div id="drawer-backdrop" className="drawer-backdrop" /><div id="toast" className="toast" role="status" aria-live="polite" /><noscript><p className="wrap py-8">Enable JavaScript to browse products and customise your selection. For help, email <a href="mailto:support@inkbyte.co">support@inkbyte.co</a>.</p></noscript></LazyMotion></MotionConfig>;
}
