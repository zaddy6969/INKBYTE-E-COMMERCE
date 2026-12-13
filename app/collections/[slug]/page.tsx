import { Storefront } from '@/components/storefront';
import { collections, productUrl } from '@/lib/catalogue';
import { notFound } from 'next/navigation';

type Props = {params:Promise<{slug:string}>};
export const dynamicParams=false;
export const generateStaticParams=()=>collections.map(({slug})=>({slug}));
async function lookup({params}:Props){
  const {slug}=await params;
  return collections.find(c=>c.slug===slug) ?? notFound();
}
export async function generateMetadata(props:Props){
  const c=await lookup(props);
  const title=c.title+' | INKBYTE',url='/collections/'+c.slug;
  const description='Browse '+c.items.length+' products in '+c.title+' at Inkbyte. Compare prices, customise your selection and request a bulk quote.';
  return {title,description,alternates:{canonical:url},openGraph:{title,description,url,images:['/'+c.items[0]?.photo.thumbnail]}};
}
export default async function CollectionPage(props:Props){
  const c=await lookup(props);
  return <Storefront initialPath={c.route}><section className="wrap ib-index"><h1>{c.title}</h1>
    <div>{c.items.map(p=><a key={p.id} href={productUrl(p)}>{p.name}</a>)}</div>
  </section></Storefront>;
}
