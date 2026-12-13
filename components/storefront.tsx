'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { LazyMotion, domAnimation, m, MotionConfig } from 'framer-motion';
import { House, LayoutGrid, ChevronLeft, ArrowUp, ArrowRight, ArrowUpRight, Check, ChevronRight, Heart, Mail, Menu, MessageCircle, PackageCheck, Palette, Phone, Search, ShoppingBag, Sparkles, Gift, PenTool } from 'lucide-react';
import { catalogue, findProduct, money, shop, productUrl, type Product } from '@/lib/catalogue';
import runtimeScripts from '@/generated/runtime.json';

declare global { interface Window { INKBYTE: typeof catalogue; INKBYTE_NEXT?: boolean; INKBYTE_ROUTE?: string; } }
let runtimePromise: Promise<void> | undefined;
function loadCommerce() {
  if (!runtimePromise) runtimePromise = (async () => {
    window.INKBYTE = catalogue;
    window.INKBYTE_NEXT = true;
    for (const src of runtimeScripts) await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src; script.async = false;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Unable to load the shopping tools.'));
      document.body.appendChild(script);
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
  const photo = product.photo, sheet = catalogue.photoSheets[photo.sheet];
  if (photo.thumbnail && !full) return <img className="editor-photo" src={`/${photo.thumbnail}`} alt={product.name} width={480} height={480} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
  const style = { '--photo-column': photo.index % sheet.columns, '--photo-row': Math.floor(photo.index / sheet.columns), '--photo-columns': sheet.columns, '--photo-rows': sheet.rows, '--photo-aspect': (sheet.width * sheet.rows) / (sheet.height * sheet.columns) } as CSSProperties;
  return <span className="product-photo" role="img" aria-label={product.name}><span className="product-photo-frame" style={style}><img src={`/${sheet.src}`} alt="" width={sheet.width} height={sheet.height} loading={eager ? 'eager' : 'lazy'} decoding="async" /></span></span>;
}

function SearchBox() {
  return <form className="search-form premium-search" role="search" autoComplete="off">
    <Search size={19} className="search-leading" aria-hidden="true" />
    <input name="q" type="search" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded="false" aria-controls="premium-search-results" autoComplete="off" enterKeyHint="search" placeholder="Search gifts, products or product codes" aria-label="Search products" maxLength={100} />
    <button className="search-clear" type="button" aria-label="Clear search" hidden>×</button>
    <button className="search-submit" aria-label="Submit product search" type="submit"><ArrowRight size={19} /></button>
    <div className="search-dropdown" id="premium-search-results" role="listbox" aria-label="Product search suggestions" hidden />
    <span className="search-status sr-only" role="status" aria-live="polite" />
  </form>;
}

function Header({ path }: { path: string }) {
  return <div id="header" className="premium-header">
    <div className="announcement"><div className="wrap flex items-center justify-between gap-4"><span className="flex items-center gap-2"><Sparkles size={13} /> Custom printing & bulk gifting enquiries</span><a href="mailto:support@inkbyte.co" className="announcement-email">support@inkbyte.co <ArrowUpRight size={13} /></a></div></div>
    <header className="site-header"><div className="wrap header-main">
      <button className="icon-btn mobile-menu-button" data-action="menu" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-drawer"><Menu size={23} /></button>
      <Logo /><SearchBox />
      <div className="header-actions">
        <a className="header-contact" href="#/contact"><MessageCircle size={21} /><span>Need a hand?<b>Let’s talk</b></span></a>
        <a className="icon-btn" href="#/saved" aria-label="Saved products"><Heart size={22} /><span className="counter saved-counter hidden" /></a>
        <a className="icon-btn" href="#/cart" aria-label="Shopping cart"><ShoppingBag size={22} /><span className="counter cart-counter hidden" /></a>
      </div>
    </div><div className="nav-row"><nav className="wrap desktop-nav" aria-label="Main navigation">{navigation.map(([label, href]) => <a key={label} href={href} className={path === href ? 'active' : ''}>{label}</a>)}<a className="quote-link" href="#/quote">Get a quote <ArrowUpRight size={16} /></a></nav></div></header>
  </div>;
}

function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <m.div className={className} initial={{ opacity: 1, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ duration: 0.45, ease: 'easeOut' }}>{children}</m.div>;
}

function ProductTile({ product }: { product: Product }) {
  return <article className="editor-product">
    <div className="editor-product-image"><a href={productUrl(product)} aria-label={`View ${product.name}`}><ProductPhoto product={product} /></a><button className="save-btn" data-action="save" data-id={product.id} aria-label={`Save ${product.name}`} aria-pressed="false"><Heart size={18} /></button></div>
    <div className="editor-product-copy"><span className="editor-product-code">{product.productNumber} <span>·</span> {catalogue.categories.find(c => c.id === product.category)?.name}</span><h3><a href={productUrl(product)}>{product.name}</a></h3><div className="flex items-center justify-between gap-3"><p className="editor-price">{product.price ? (
        <span className="price-pair">
          {product.regularPrice && product.regularPrice > product.price && <s className="regular-price"><span className="sr-only">Regular price </span>{money(product.regularPrice)}</s>}
          <span className="selling-price"><span className="sr-only">Selling price </span>{money(product.price)}</span>
        </span>
      ) : 'Request price'}<small>{product.price ? `Per ${product.unit} · GST extra` : 'Personalised quotation'}</small></p><a className="tile-arrow" href={productUrl(product)} aria-label={`Explore ${product.name}`}><ArrowUpRight size={19} /></a></div></div>
  </article>;
}

const categoryTiles = [
  ['Drinkware', 'Bottles, mugs & tumblers', 'dw-white-flip-spout-travel-tumbler', shop('', 'drinkware')],
  ['Gift sets', 'Thoughtfully put together', 'blue-notebook-card-holder-four-piece-gift-set', shop('', 'hampers')],
  ['Visiting cards', 'Make a first impression', 'p32', shop('visiting-cards')],
  ['Notebooks & pens', 'For your everyday ideas', 'silver-woodgrain-elastic-notebook', shop('', 'writing')],
  ['BAGS', 'Made to carry more.', 'g44', shop('bags')],
  ['Invitations', 'Celebrate your story', 'foil-wedding-invitation-suite', shop('', 'wedding')],
];

const slides = [
  {label:'Corporate gifting',title:'Custom printing &',accent:'corporate gifts',body:'Personalise gifts, stationery and team essentials with your name or logo.',src:'/assets/hero.webp',alt:'Gift set with notebook, bottle and mug',link:shop(),cta:'Explore products'},
  {label:'Personalised drinkware',title:'Your brand,',accent:'on the go',body:'Compare capacities, lids and colours across bottles, tumblers and mugs.',id:'dw-white-flip-spout-travel-tumbler',link:shop('', 'drinkware'),cta:'Shop drinkware'},
  {label:'Print & stationery',title:'From first card',accent:'to full campaign',body:'Choose a visiting card finish, plan your flyers and put together matching stationery.',id:'p32',link:shop('', 'printing'),cta:'Explore printing'}
];

function Hero(){
  const [index,setIndex]=useState(0);
  const slide=slides[index];
  return <section className="home-hero" aria-label="Featured collections" aria-roledescription="carousel"><div className="wrap home-hero-grid">
    <div className="home-hero-copy" aria-live="polite">
      <span className="section-kicker"><span /> {slide.label}</span>
      <h1>{slide.title}<br /><span>{slide.accent}</span></h1>
      <p>{slide.body}</p>
      <div className="flex flex-wrap gap-3"><a href={slide.link} className="btn">{slide.cta} <ArrowRight size={18} /></a><a href="#/quote" className="btn light">Get a bulk quote <ArrowUpRight size={18} /></a></div>
    </div>
    <div className="home-hero-image">
      {slide.id&&<img className="ib-wash" src={'/'+findProduct(slide.id).photo.thumbnail} alt="" aria-hidden="true" />}
      {slide.src?<img src={slide.src} alt={slide.alt} width={1536} height={1024} fetchPriority="high" />:<ProductPhoto product={findProduct(slide.id!)} full eager />}
      <div className="ib-slides">
        <button aria-label="Previous banner" onClick={()=>setIndex((index+2)%3)}><ChevronLeft size={19}/></button>
        <span>0{index+1} / 03</span>
        <button aria-label="Next banner" onClick={()=>setIndex((index+1)%3)}><ChevronRight size={19}/></button>
      </div>
    </div>
  </div></section>;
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

function Home() {
  const picks = ['P-01','B-07','T-05','N-11'].map(code=>catalogue.products.find(p=>p.productNumber===code)!);
  const gifts = ['blue-notebook-card-holder-four-piece-gift-set', 'grey-notebook-bottle-and-pen-gift-set', 'sand-ribbed-bottle-two-mug-gift-set', 'tan-wrap-flap-notebook-pen-gift-set'];
  const favourites = ['dw-white-flip-spout-travel-tumbler', 'dw-ivory-blush-handled-straw-tumbler', 'dw-woodgrain-handled-travel-mug', 'dw-woven-sleeve-loop-cap-bottle'];
  return <div className="premium-home">
    <Hero />
    <div className="home-service-strip"><div className="wrap grid grid-cols-2 gap-5 md:grid-cols-4"><span><Palette size={21} /> Your logo. Your identity.</span><span><Gift size={21} /> Thoughtful combinations</span><span><PenTool size={21} /> Print & personalisation</span><span><MessageCircle size={21} /> Help from a real person</span></div></div>
    <section className="wrap home-section"><div className="home-section-head"><div><span className="section-kicker">THE COLLECTIONS</span><h2>Shop by category</h2></div><a href={shop()} className="text-link">All products <ArrowRight size={18} /></a></div><div className="home-category-grid">{categoryTiles.map(([title, text, id, href]) => <a key={title} href={href} className="home-category"><div className="home-category-photo"><ProductPhoto product={findProduct(id)} /><span><ArrowUpRight size={18} /></span></div><h3>{title}</h3><p>{text}</p></a>)}</div></section>
    <section className="wrap home-section ib-featured">
      <div className="home-section-head"><div><span className="section-kicker">THE INKBYTE EDIT</span><h2>Featured products</h2></div><a className="text-link" href={shop()}>See all <ArrowRight size={18}/></a></div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-7 lg:grid-cols-4 lg:gap-6">{picks.map(p=><ProductTile product={p} key={p.id}/>)}</div>
    </section>
    <section className="wrap ib-budgets">
      <h2>Shop by budget</h2>
      <div>{[100,250,500,750,1000].map(n=><a href={`#/shop?collection=all&max=${n}`} key={n}>Up to {money(n)} <ArrowUpRight size={16}/></a>)}</div>
    </section>
    <section className="home-curated"><div className="wrap home-section"><div className="home-section-head"><div><span className="section-kicker">CORPORATE GIFTING</span><h2>Gift sets for teams and clients</h2></div><a href={shop('', 'hampers')} className="text-link">Shop gift sets <ArrowRight size={18} /></a></div><div className="grid grid-cols-2 gap-x-4 gap-y-7 lg:grid-cols-4 lg:gap-6">{gifts.map(id => <ProductTile key={id} product={findProduct(id)} />)}</div></div></section>
    <section className="wrap home-section"><Reveal className="business-feature"><div className="business-feature-copy"><span className="section-kicker">FOR THE PEOPLE BEHIND YOUR BRAND</span><h2>Good gifts.<br />Great connections.</h2><p>Welcome a new teammate. Thank a client. Bring your event to life. We’ll help you put together something that feels like your brand.</p><a className="btn" href="#/quote">Let’s plan your gift <ArrowRight size={18} /></a><span className="business-feature-footnote">Your occasion. Your budget. Your personal touch.</span></div><div className="business-feature-photo"><ProductPhoto full product={findProduct('grey-notebook-bottle-and-pen-gift-set')} /></div></Reveal></section>
    <section className="wrap home-section home-favourites"><div className="home-section-head"><div><span className="section-kicker">THE DRINKWARE EDIT</span><h2>Featured drinkware</h2></div><a href={shop('tumblers')} className="text-link">Explore drinkware <ArrowRight size={18} /></a></div><div className="grid grid-cols-2 gap-x-4 gap-y-7 lg:grid-cols-4 lg:gap-6">{favourites.map(id => <ProductTile key={id} product={findProduct(id)} />)}</div></section>
    <section className="wrap home-section"><Reveal className="print-feature"><div className="print-feature-photo"><ProductPhoto full product={findProduct('p32')} /></div><div className="print-feature-copy"><span className="section-kicker">YOUR NEXT GREAT FIRST IMPRESSION</span><h2>Small card.<br />Big personality.</h2><p>From a clean matte finish to a distinctive detail, find a visiting card that feels like you. Explore finished samples and make the design your own.</p><a href={shop('visiting-cards')} className="btn light">Find your finish <ArrowUpRight size={18} /></a></div></Reveal></section>
    <section className="home-process"><div className="wrap"><div className="home-section-head"><div><span className="section-kicker">FROM AN IDEA TO SOMETHING REAL</span><h2>Make it yours in three simple steps.</h2></div></div><div className="grid gap-8 md:grid-cols-3">{[['01', 'Find your favourite', 'Browse the collection and choose the pieces that fit your people and your occasion.'], ['02', 'Add your personal touch', 'Tell us about your logo, artwork, names and the details that make it yours.'], ['03', 'Bring it all together', 'Share your selection. We’ll confirm the details, final quote and delivery with you.']].map(([n, title, text]) => <div className="home-step" key={n}><span>{n}</span><h3>{title}</h3><p>{text}</p></div>)}</div></div></section>
  </div>;
}

const footerGroups = [
  { title: 'Shop categories', links: [['Mugs & drinkware', shop('', 'drinkware')], ['Bottles', shop('bottles')], ['Tumblers', shop('tumblers')], ['Notebooks', shop('notebooks')], ['Pens & keychains', shop('', 'accessories')], ['BAGS', shop('bags')], ['Visiting cards', shop('visiting-cards')], ['Explore all products', shop()]] },
  { title: 'Corporate gifts', links: [['Bulk orders', '#/quote'], ['Custom branding', '#/help?topic=artwork'], ['Employee welcome kits', shop('corporate-hampers')], ['Event & conference gifts', shop('', 'corporate')], ['Gift hampers', shop('', 'hampers')], ['Get a personalised quote', '#/quote']] },
  { title: 'Here to help', links: [['Contact us', '#/contact'], ['FAQs', '#/help'], ['Artwork & personalisation', '#/help?topic=artwork'], ['Pricing & delivery', '#/help?topic=delivery'], ['Saved products', '#/saved'], ['Your quotation', '#/request'], ['About INKBYTE', '#/about'], ['Shipping & changes', '#/guidance'], ['Privacy & terms', '#/privacy']] },
];

function Footer() {
  return <footer className="premium-footer" id="footer"><div className="wrap"><div className="footer-gold-line" /><div className="premium-footer-grid"><div className="premium-footer-brand"><Logo /><p>Premium everyday essentials, thoughtfully chosen for individuals, teams and businesses.</p><div className="footer-project"><strong>Let’s make something yours.</strong><p>A product question or a big gifting idea?<br />We’re here to help.</p><a className="footer-mail-button" href="mailto:support@inkbyte.co"><Mail size={18} /><span>Email our team</span><ArrowRight size={18} /></a></div></div>{footerGroups.map(group => <div className="premium-footer-column" key={group.title}><h2>{group.title}</h2><ul>{group.links.map(([label, href]) => <li key={label}><a href={href}>{label}</a></li>)}</ul></div>)}<div className="premium-footer-column footer-contact"><h2>Contact</h2><a className="footer-contact-item" href="tel:+919606796764"><span><Phone size={20} /></span><div><strong>+91 96067 96764</strong><small>Call our team</small></div></a><a className="footer-contact-item" href="mailto:support@inkbyte.co"><span><Mail size={20} /></span><div><strong>support@inkbyte.co</strong><small>Product & order enquiries</small></div></a><a className="footer-contact-item" href="https://wa.me/919606796764" target="_blank" rel="noopener noreferrer"><span><MessageCircle size={20} /></span><div><strong>Chat on WhatsApp</strong><small>Let’s talk about your idea <ArrowUpRight size={12} /></small></div></a></div></div><div className="premium-footer-bottom"><p>© {new Date().getFullYear()} INKBYTE. All rights reserved.</p><span>Made for your people. Made personal.</span><span>India <span className="footer-dot">·</span> INR ₹</span></div></div><div className="footer-benefits"><div className="wrap grid grid-cols-2 gap-6 lg:grid-cols-4"><span><Palette /> Custom personalisation</span><span><PackageCheck /> Artwork & order guidance</span><span><MessageCircle /> Dedicated support</span><span><Gift /> Corporate & bulk gifting</span></div></div></footer>;
}

export function Storefront({ initialPath = '/', children }: { initialPath?: string; children?:ReactNode }) {
  const [path, setPath] = useState(initialPath);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const gsm = new URLSearchParams(window.location.search).get('gsm');
    window.INKBYTE_ROUTE=initialPath+(initialPath.startsWith('/product/')&&gsm?'?gsm='+encodeURIComponent(gsm):'');
    const update = () => setPath(window.location.hash.slice(1) || initialPath);
    update(); window.addEventListener('hashchange', update);
    let active = true;
    loadCommerce().then(() => { if (active) setReady(true); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; window.removeEventListener('hashchange', update); };
  }, []);
  useEffect(() => { if (ready) window.dispatchEvent(new Event('inkbyte:sync')); }, [path, ready]);
  return <MotionConfig reducedMotion="user"><LazyMotion features={domAnimation}><a href="#content" className="skip-link" onClick={e => { e.preventDefault(); document.getElementById('content')?.focus(); }}>Skip to content</a><Header path={path} /><main id="content" tabIndex={-1} className="store-content">
    {path === '/' && <Home />}
    {!ready && !failed && path === initialPath && children}
    {!ready && path !== '/' && (!children||failed||path!==initialPath) && <div className="store-loading" role="status">{failed ? <><h1>Let’s reconnect.</h1><p>The shopping tools could not load. Refresh the page or contact our team.</p><button className="btn" onClick={() => window.location.reload()}>Try again <ArrowRight size={18} /></button></> : <><span className="loading-dot" /><p>Getting everything ready for you…</p></>}</div>}
    <div id="main" tabIndex={-1} className={path === '/' ? 'commerce-home-host' : 'commerce-pages'} />
  </main><Footer /><MobileTools path={path}/><div id="drawer-backdrop" className="drawer-backdrop" /><div id="toast" className="toast" role="status" aria-live="polite" /><noscript><p className="wrap py-8">Enable JavaScript to browse products and customise your selection. For help, email <a href="mailto:support@inkbyte.co">support@inkbyte.co</a>.</p></noscript></LazyMotion></MotionConfig>;
}
