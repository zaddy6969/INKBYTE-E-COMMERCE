import { Storefront } from '@/components/storefront';
import grids from '@/generated/collections.json';
import { collections } from '@/lib/catalogue';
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
  const grid = (grids as Record<string, string>)[c.route];
  if (!grid) throw Error('Missing collection grid for ' + c.slug);
  const collectionData={
    '@context':'https://schema.org','@type':'CollectionPage',name:c.title,url:'https://inkbyte.co/collections/'+c.slug,
    mainEntity:{'@type':'ItemList',numberOfItems:c.items.length,
      itemListElement:c.items.map((item,index)=>({'@type':'ListItem',position:index+1,name:item.name,url:'https://inkbyte.co/products/'+item.slug}))}
  };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(collectionData).replace(/</g,'\\u003c')}}/>
    <Storefront initialPath={c.route} initialGrid={grid} /></>;
}
