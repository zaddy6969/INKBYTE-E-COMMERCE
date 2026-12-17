import { Storefront } from '@/components/storefront';
import { absolute, companyId, JsonLd, pageMetadata, siteId } from '@/lib/seo';

export const metadata = pageMetadata(
  'Inkbyte | Custom Printing & Corporate Gifts in Bengaluru',
  'Shop personalised corporate gifts, visiting cards, flyers and branded drinkware from Inkbyte in Bengaluru. Compare prices and request a bulk quote on WhatsApp.',
  '/', '/assets/campaigns/gifting.webp', 'Inkbyte corporate gifts and personalised stationery'
);

export default function Page() {
  return <>
    <JsonLd data={{
      '@type': 'Organization', '@id': companyId, name: 'Inkbyte', url: absolute('/'),
      logo: absolute('/favicon.png'), email: 'support@inkbyte.co', telephone: '+919606796764',
      address: { '@type': 'PostalAddress', addressLocality: 'Bengaluru', addressRegion: 'Karnataka', addressCountry: 'IN' },
      areaServed: 'India'
    }} />
    <JsonLd data={{
      '@type': 'WebSite', '@id': siteId, name: 'Inkbyte', url: absolute('/'),
      publisher: { '@id': companyId }, inLanguage: 'en-IN'
    }} />
    <Storefront />
  </>;
}
