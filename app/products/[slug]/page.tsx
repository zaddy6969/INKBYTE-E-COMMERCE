import {listings} from '@/lib/listing-store';
import {mergeProducts} from '@/lib/listings';
import { Storefront } from '@/components/storefront';
import { catalogue, collections, shop } from '@/lib/catalogue';
import { absolute, Breadcrumbs, companyId, imageFor, JsonLd, pageMetadata, productSummary } from '@/lib/seo';
import { notFound } from 'next/navigation';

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
    category: category.name, image, url,
    ...(p.productBrand ? { brand: { '@type': 'Brand', name: p.productBrand } } : {}),
    ...(p.capacity ? { additionalProperty: { '@type': 'PropertyValue', name: 'Capacity', value: p.capacity } } : {}),
    offers: {
      '@type': 'Offer', priceCurrency: 'INR', price: p.initialPrice, url, seller: { '@id': companyId, '@type': 'Organization', name: 'Inkbyte' },
      ...(p.availability ? { availability: 'https://schema.org/' + p.availability.status } : {}),
      eligibleQuantity: { '@type': 'QuantitativeValue', minValue: quantity, unitText: 'pieces' }
    }
  };
  return <>
    <JsonLd data={structured} />
    <Breadcrumbs trail={[[division.title, shop(division.slug)], [category.name, shop(category.id)], [p.name, path]]} />
    <Storefront entries={await listings()} initialPath={'/product/' + p.id}>
      <article className="wrap ib-initial">
        <img alt={p.name} src={'/' + (p.customImage || catalogue.photoSheets[p.photo.sheet].src)} width="420" height="420" fetchPriority="high" />
        <div>
          <p>{p.productNumber} {p.capacity}</p><h1>{p.name}</h1><p>{p.description}</p>
          {(p.productBrand || p.availability) && <p>{[p.productBrand, p.availability?.label].filter(Boolean).join(' · ')}</p>}
          <b>{offer}</b>
          <p><a href={shop(category.id)}>Browse {category.name}</a></p>
        </div>
      </article>
    </Storefront>
  </>;
}
