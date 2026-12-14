import { Storefront } from '@/components/storefront';
import { catalogue, money, productUrl } from '@/lib/catalogue';
import { notFound } from 'next/navigation';

type Props = {params: Promise<{slug:string}>};
export const dynamicParams = false;
export const generateStaticParams = () => catalogue.products.map(({slug})=>({slug}));
async function lookup({params}:Props){
  const {slug}=await params;
  return catalogue.products.find(p=>p.slug===slug) ?? notFound();
}
export async function generateMetadata(props:Props) {
  const p=await lookup(props);
  const title=p.name+' | INKBYTE',description=p.description,url=productUrl(p);
  return {title,description,alternates:{canonical:url},openGraph:{title,description,url,images:['/'+catalogue.photoSheets[p.photo.sheet].src]}};
}
export default async function ProductPage(props:Props){
  const p=await lookup(props);
  const quantity=p.quantityOptions?.min||1;
  const price=p.initialPrice;
  const structured={
    '@context':'https://schema.org','@type':'Product',name:p.name,description:p.description,
    sku:p.productNumber,category:catalogue.categories.find(c=>c.id===p.category)?.name, image:p.gallery.map(photo=>'https://inkbyte.co/'+catalogue.photoSheets[photo.sheet].src),url:'https://inkbyte.co'+productUrl(p),
    ...(price?{offers:{'@type':'Offer',priceCurrency:'INR',price,url:'https://inkbyte.co'+productUrl(p),
      eligibleQuantity:{'@type':'QuantitativeValue',minValue:p.cardType ? 100 : quantity}}}:{})
  };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structured).replace(/</g,'\\u003c')}}/>
    <Storefront initialPath={'/product/'+p.id}>
      <article className="wrap ib-initial"><img alt={p.name} src={'/'+catalogue.photoSheets[p.photo.sheet].src} width="420" height="420"/>
      <div><p>{p.productNumber}</p><h1>{p.name}</h1><p>{p.description}</p>
      {price ? <b>{money(price)} {p.cardType ? 'for 100 cards · incl. GST' : quantity>1 ? 'for '+quantity+' flyers' : 'per '+p.unit}</b> : <b>Request price</b>}
      <p><a href={'/collections/'+p.category}>Explore similar products</a></p></div></article>
    </Storefront></>;
}
