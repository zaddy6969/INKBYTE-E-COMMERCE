import {listings} from '@/lib/listing-store';
import business from '@/lib/business.json';
import { Storefront } from '@/components/storefront';
import { absolute, companyId, JsonLd, pageMetadata, siteId } from '@/lib/seo';

export const metadata = pageMetadata(
  'Inkbyte | Custom Printing & Corporate Gifts in Bengaluru',
  'Shop personalised corporate gifts, visiting cards, flyers and branded drinkware from Inkbyte in Bengaluru. Compare prices and submit your order online.',
  '/', '/assets/campaigns/gifting.webp', 'Inkbyte corporate gifts and personalised stationery'
);

export default async function Page() {
  return <>
    <JsonLd data={{
      '@type': 'LocalBusiness', '@id': companyId, name: business.name, url: absolute('/'),
      description: business.description, logo: absolute('/favicon.png'),
      image: absolute('/assets/campaigns/gifting.webp'),
      email: business.email, telephone: business.phone,
      address: { '@type': 'PostalAddress', ...business.address },
      sameAs: [business.maps], hasMap: business.maps,
      contactPoint: { '@type': 'ContactPoint', contactType: 'customer service',
        url: absolute('/contact'), telephone: business.phone, email: business.email },
      areaServed: ['Peenya', 'Bengaluru', 'India'],
      knowsAbout: ['Visiting card printing', 'Flyer printing', 'Custom T-shirts', 'Corporate gifts', 'Employee welcome kits']
    }} />
    <JsonLd data={{
      '@type': 'WebSite', '@id': siteId, name: 'Inkbyte', url: absolute('/'),
      alternateName: 'Inkbyte.co', publisher: { '@id': companyId }, inLanguage: 'en-IN'
    }} />
    <Storefront entries={await listings()} />
  </>;
}
