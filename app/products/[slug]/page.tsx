import {listings} from '@/lib/listing-store';
import {mergeProducts} from '@/lib/listings';
import { Storefront } from '@/components/storefront';
import { catalogue, collections, shop } from '@/lib/catalogue';
import { absolute, Breadcrumbs, companyId, imageFor, JsonLd, pageMetadata, productSummary } from '@/lib/seo';
import { unstable_cache } from 'next/cache';
import { feedback } from '@/lib/office/shop';
import { offerPrice } from '@/lib/merchant';
import { notFound } from 'next/navigation';

const published = unstable_cache(feedback,['published-reviews-v1'],{tags:['published-reviews'],revalidate:300});
type Props = { params: Promise<{slug: string}> };
export const dynamicParams = true;
export const generateStaticParams = () => catalogue.products.map(({slug}) => ({slug}));

async function lookup({params}: Props) {
  const { slug } = await params;
  return mergeProducts(await listings()).find(p => p.slug === slug) ?? notFound();
}

export async function generateMetadata(props: Props) {
  const p = await lookup(props);
  const { name, description, path } = productSummary(p);
  return pageMetadata(name + ' | Inkbyte', description, path, imageFor(p), p.name);
}

export default async function ProductPage(props: Props) {
  const p = await lookup(props);
  const reviews = (await published()).filter(r => r.product === p.id);
  const price = offerPrice(p);
  const rating = reviews.length ? {
    '@type':'AggregateRating', ratingValue:Number((reviews.reduce((s,r)=>s+r.stars,0)/reviews.length).toFixed(2)),
    reviewCount:reviews.length, bestRating:5, worstRating:1,
  } : null;
  const { offer, quantity, path } = productSummary(p);
  const category = catalogue.categories.find(c => c.id === p.category)!;
  const division = collections.find(c => c.slug === p.division)!;
  const url = absolute(path);
  const image = p.gallery.map(photo => absolute('/' + (photo.sheet===p.photo.sheet && p.customImage || catalogue.photoSheets[photo.sheet].src)));
  // A quotation without an approved price or reviews is not a Google product offer.
  const structured = !p.initialPrice ? {
    '@type': 'ItemPage', name: p.name, description: p.description,
    identifier: p.productNumber, image, url
  } : {
    '@type': 'Product', name: p.name, description: p.description, sku: p.productNumber,
    '@id': url+'#product', category: category.name, image, url,
    ...(rating ? {aggregateRating:rating}:{}),
    ...(p.productBrand ? { brand: { '@type': 'Brand', name: p.productBrand } } : {}),
    ...(p.capacity ? { additionalProperty: { '@type': 'PropertyValue', name: 'Capacity', value: p.capacity } } : {}),
    offers: {
      '@type': 'Offer', priceCurrency: 'INR', price, url, seller: { '@id': companyId, '@type': 'Organization', name: 'Inkbyte' },
      ...(p.availability ? { availability: 'https://schema.org/' + p.availability.status } : {}),
      eligibleQuantity: { '@type': 'QuantitativeValue', minValue: quantity, unitText: 'pieces' }
    }
  };
  return <>
    <JsonLd data={structured} />
    <Breadcrumbs trail={[[division.title, shop(division.slug)], [category.name, shop(category.id)], [p.name, path]]} />
    <Storefront entries={await listings()} initialPath={'/product/' + p.id}>
      <article className="wrap ib-initial">
        <img alt={p.name} srcSet={!p.customImage && p.photo.thumbnail && p.photo.thumbnailWidth && p.photo.thumbnailWidth<catalogue.photoSheets[p.photo.sheet].width ?
          `/${p.photo.thumbnail} ${p.photo.thumbnailWidth}w, ${imageFor(p)} ${catalogue.photoSheets[p.photo.sheet].width}w`:undefined}
          sizes="(max-width:640px) 92vw, 540px" src={'/' + (p.customImage || catalogue.photoSheets[p.photo.sheet].src)} width="420" height="420" fetchPriority="high" />
        <div>
          <p>{p.productNumber} {p.capacity}</p><h1>{p.name}</h1><p>{p.description}</p>
          {(p.productBrand || p.availability) && <p>{[p.productBrand, p.availability?.label].filter(Boolean).join(' · ')}</p>}
          <b>{offer}</b>
          {price && (!p.cardType || !Number.isInteger(price)) ? <p>Order total ₹{price.toLocaleString('en-IN',{minimumFractionDigits:Number.isInteger(price)?0:2,maximumFractionDigits:2})} including GST</p> : null}
          {rating && <details><summary>★ {rating.ratingValue} · {rating.reviewCount} verified reviews</summary>
            {reviews.map((r,i)=><div key={i}><p>{r.stars}/5 {r.text}</p>
              {r.photo&&<img alt={'Customer photo of '+p.name} src={'/api/review-photo/'+r.photo} loading="lazy" width={160}/>}</div>)}
          </details>}
          <p><a href={shop(category.id)}>Browse {category.name}</a></p>
        </div>
      </article>
    </Storefront>
  </>;
}
