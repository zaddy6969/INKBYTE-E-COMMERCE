import studio from '@/generated/merchant-images.json';
const images:Record<string,string> = studio;
import { catalogue, type Product } from './catalogue';
import { absolute, productSummary } from './seo';

// The store quotes regular products before GST and visiting cards including GST.
// Round at the order-line level, like cartPrices, never per individual sheet.
export function offerPrice(p: Product) {
  if (!p.initialPrice || !Number.isFinite(p.initialPrice) || p.initialPrice <= 0) return null;
  const base = Math.round(p.initialPrice * 100);
  return (base + (p.cardType ? 0 : Math.round(base * 18 / 100))) / 100;
}

const xml = (v:string) => v.toWellFormed().replace(/\p{Cc}/gu, ' ').replaceAll('&','&amp;')
  .replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');

// Use matching high-resolution views in Merchant Center and the landing page schema.
// A custom admin cover takes precedence over the original cover.
export function shoppingImages(p: Product) {
  const links = new Set<string>();
  for (const photo of [p.photo, ...p.gallery]) {
    if (p.customImage && photo.sheet === p.photo.sheet) {
      links.add(absolute('/'+p.customImage));
      continue;
    }
    const sheet = catalogue.photoSheets[photo.sheet];
    if (!sheet) continue;
    const small = Math.min(sheet.width, sheet.height) < 500;
    const source = small && photo.detail ? photo.detail : sheet.src;
    links.add(absolute(images[photo.sheet] || '/'+source));
  }
  return [...links].slice(0,11);
}

export function shoppingFeed(products: Product[], counts: Record<string,number>) {
  const rows = products.flatMap(p => {
    const price = offerPrice(p);
    if (!price || !p.description?.trim() || !p.photo || !p.slug) return [];
    const {name, quantity, path} = productSummary(p);
    const category = catalogue.categories.find(c => c.id === p.category)?.name;
    const title = name + (quantity > 1 ? ' – '+quantity+' '+(p.cardType?'cards':p.packSize?'pieces':p.sheetPricing?'sheets':p.category==='flyers'?'flyers':'pieces') : '');
    const out = p.availability?.status === 'OutOfStock' || counts[p.id] < quantity;
    const [cover,...gallery] = shoppingImages(p);
    if (!cover) return [];
    const fields: Record<string,string> = {
      id:p.productNumber, title:title.slice(0,150), description:p.description.slice(0,5000),
      link:absolute(path), image_link:cover, condition:'new',
      availability:out?'out_of_stock':'in_stock', price:price.toFixed(2)+' INR',
      brand:p.productBrand || 'Inkbyte', product_type:category || p.division,
    };
    // Keep stock codes as offer IDs. Never fabricate GTINs or manufacturer numbers.
    const tags = Object.entries(fields).map(([key,value]) =>
      '<g:'+key+'>'+xml(value)+'</g:'+key+'>');
    for (const url of gallery) tags.push('<g:additional_image_link>'+xml(url)+'</g:additional_image_link>');
    return ['<item>'+tags.join('')+'</item>'];
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>'+
    '<title>Inkbyte India</title><link>https://inkbyte.co/</link><description>Printing and corporate gifts</description>\n'+
    rows.join('\n')+'\n</channel></rss>';
}
