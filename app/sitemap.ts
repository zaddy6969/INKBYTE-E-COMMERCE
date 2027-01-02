import { shoppingImages } from '@/lib/merchant';
import {listings} from '@/lib/listing-store';
import {mergeProducts} from '@/lib/listings';
import pages from '@/lib/pages.json';
import type { MetadataRoute } from 'next';
import { services } from '@/lib/services';
import { collections, productUrl } from '@/lib/catalogue';
import { absolute } from '@/lib/seo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return [
    { url: absolute('/') },
    { url: absolute('/review') },
    ...Object.keys(services).map(slug => ({ url: absolute('/services/' + slug) })),
    ...Object.keys(pages).map(page => ({ url: absolute('/' + page) })),
    ...collections.map(c => ({ url: absolute('/collections/' + c.slug) })),
    ...mergeProducts(await listings()).map(p => ({ url: absolute(productUrl(p)), images: shoppingImages(p).slice(0,1) }))
  ];
}
