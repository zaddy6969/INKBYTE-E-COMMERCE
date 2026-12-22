import {stock,feedback} from '@/lib/office/shop';
export const dynamic='force-dynamic';
export async function GET(){
 const [counts,reviews]=await Promise.all([stock(),feedback()]);
 return Response.json({soldOut:Object.keys(counts).filter(k=>counts[k]===0),reviews},
   {headers:{'Cache-Control':'public, max-age=0, s-maxage=15','X-Robots-Tag':'noindex'}});
}
