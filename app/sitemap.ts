import { catalogue, collections, productUrl } from '@/lib/catalogue';
export default function sitemap(){
  return ['/', ...collections.map(c=>'/collections/'+c.slug), ...catalogue.products.map(productUrl)]
    .map(path=>({url:'https://inkbyte.co'+path}));
}
