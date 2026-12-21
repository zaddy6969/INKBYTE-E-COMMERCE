import pages from '@/lib/pages.json';
import type { MetadataRoute } from 'next';
import { catalogue, collections, productUrl } from '@/lib/catalogue';
import { absolute, imageFor } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: absolute('/') },
    { url: absolute('/review') },
    ...Object.keys(pages).map(page => ({ url: absolute('/' + page) })),
    ...collections.map(c => ({ url: absolute('/collections/' + c.slug) })),
    ...catalogue.products.map(p => ({ url: absolute(productUrl(p)), images: [imageFor(p)] }))
  ];
}
