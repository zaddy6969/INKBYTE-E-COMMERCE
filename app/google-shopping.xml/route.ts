import { listings } from '@/lib/listing-store';
import { mergeProducts } from '@/lib/listings';
import { shoppingFeed } from '@/lib/merchant';
import { stock } from '@/lib/office/shop';

export const dynamic = 'force-dynamic';
export async function GET() {
  const [entries, counts] = await Promise.all([listings(), stock()]);
  return new Response(shoppingFeed(mergeProducts(entries), counts), {headers:{
    'Content-Type':'application/xml; charset=utf-8',
    'Cache-Control':'public, max-age=0, s-maxage=120, stale-while-revalidate=60',
    'X-Robots-Tag':'noindex',
  }});
}
