import {snapshot} from '@/lib/listing-store';
import {mergeProducts} from '@/lib/listings';
import {stock,feedback,measurement} from '@/lib/office/shop';
export const dynamic='force-dynamic';
export async function GET(){
 const [stockMap,reviews,state,measurementId]=await Promise.all([stock(),feedback(),snapshot(),measurement().catch(()=>'')]);
 const active=new Set(mergeProducts(state.entries).map(p=>p.id));
 const counts=Object.fromEntries(Object.entries(stockMap).filter(([id])=>active.has(id)));
 return Response.json({measurementId,counts,soldOut:Object.keys(counts).filter(k=>counts[k]===0),reviews},
   {headers:{'Cache-Control':'public, max-age=0, s-maxage=15','X-Robots-Tag':'noindex'}});
}
