import type { Metadata } from 'next';
import { catalogue, money, productUrl, type Product } from './catalogue';

export const origin = 'https://inkbyte.co';
export const companyId = origin + '/#organization';
export const siteId = origin + '/#website';
export const absolute = (path: string) => new URL(path, origin).href;
export const imageFor = (p: Product) => absolute('/' + (p.customImage || catalogue.photoSheets[p.photo.sheet].src));

export function pageMetadata(title: string, description: string, url: string, image: string, alt: string): Metadata {
  const images = [{ url: image, alt }];
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, images, siteName: 'Inkbyte', type: 'website', locale: 'en_IN' },
    twitter: { card: 'summary_large_image', title, description, images }
  };
}

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{
    __html: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')
  }} />;
}

export function Breadcrumbs({ trail }: { trail: [string, string][] }) {
  return <JsonLd data={{
    '@type': 'BreadcrumbList',
    itemListElement: [['Home', '/'], ...trail].map(([name, path], i) => ({
      '@type': 'ListItem', position: i + 1, name, item: absolute(path)
    }))
  }} />;
}

export function productSummary(p: Product) {
  const quantity = p.cardType ? 100 : p.packSize || p.quantityOptions?.min || p.bulkMin || 1;
  const unit = p.cardType ? 'for 100 cards including GST'
    : p.sheetPricing ? 'for ' + quantity + ' sheets'
    : p.category === 'envelopes' && p.quantityOptions ? 'for ' + quantity + ' envelopes'
    : p.quantityOptions ? 'for ' + quantity + ' flyers on 120 GSM paper'
    : p.bulkMin && p.bulkMin > 1 ? 'for ' + quantity + ' pieces'
    : 'per ' + p.unit;
  const offer = p.initialPrice ? money(p.initialPrice) + ' ' + unit + (p.cardType ? '' : ' plus GST') : 'Request a custom quote';
  const name = p.name + (p.capacity && !p.name.includes(p.capacity) ? ' (' + p.capacity + ')' : '');
  const prefix = name + '. ' + offer + '.';
  const category = catalogue.categories.find(c=>c.id===p.category)?.name;
  const detail = p.description.split(/(?<=[.!?]) /)[0];
  const description = prefix.length + detail.length <= 164 && !detail.toLowerCase().startsWith(p.name.toLowerCase())
    ? prefix + ' ' + detail
    : prefix + ' Compare '+(category || 'options').toLowerCase()+' and customise online with Inkbyte, Bengaluru.';
  return { name, offer, description, quantity, path: productUrl(p) };
}
