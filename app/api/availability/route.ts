import {snapshot} from '@/lib/listing-store';
import {mergeProducts} from '@/lib/listings';
import {stock,feedback} from '@/lib/office/shop';
export const dynamic='force-dynamic';
export async function GET(){
 const [stockMap,reviews,state]=await Promise.all([stock(),feedback(),snapshot()]);
 const active=new Set(mergeProducts(state.entries).map(p=>p.id));
 const counts=Object.fromEntries(Object.entries(stockMap).filter(([id])=>active.has(id)));
 return Response.json({counts,soldOut:Object.keys(counts).filter(k=>counts[k]===0),reviews},
   {headers:{'Cache-Control':'public, max-age=0, s-maxage=15','X-Robots-Tag':'noindex'}});
}
