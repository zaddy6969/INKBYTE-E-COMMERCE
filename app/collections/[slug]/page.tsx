import {listings} from '@/lib/listing-store';
import {mergeProducts, storeData} from '@/lib/listings';
import {renderGrid} from '@/generated/render-grid';
import {buildCollections} from '@/lib/catalogue';
import { Storefront } from '@/components/storefront';
import grids from '@/generated/collections.json';
import { collections, productUrl, shop } from '@/lib/catalogue';
import { absolute, Breadcrumbs, imageFor, JsonLd, pageMetadata, siteId } from '@/lib/seo';
import guides from '@/lib/collection-guides.json';
import { notFound } from 'next/navigation';

type Props = { params: Promise<{slug: string}> };
export const dynamicParams = false;
export const generateStaticParams = () => collections.map(({slug}) => ({slug}));

async function lookup({params}: Props) {
  const { slug } = await params;
  return buildCollections(mergeProducts(await listings())).find(c => c.slug === slug) ?? notFound();
}

export async function generateMetadata(props: Props) {
  const c = await lookup(props);
  const [title, description] = guides[c.slug as keyof typeof guides];
  const first = c.items[0];
  return pageMetadata(title + ' | Inkbyte', description, shop(c.slug), first?imageFor(first):"/assets/campaigns/printing.webp", first?.name||title);
}

export default async function CollectionPage(props: Props) {
  const c = await lookup(props);
  const entries = await listings();
  const grid = entries.length ? renderGrid(storeData(entries), c.route) : (grids as Record<string, string>)[c.route];
  if (!grid) throw Error('Missing collection grid for ' + c.slug);
  const trail: [string, string][] = [];
  if (c.route.includes('&category=')) trail.push(['All products', shop()]);
  trail.push([c.title, shop(c.slug)]);
  return <>
    <JsonLd data={{
      '@type': 'CollectionPage', name: c.title, url: absolute(shop(c.slug)),
      description: guides[c.slug as keyof typeof guides][1], isPartOf: { '@id': siteId },
      mainEntity: { '@type': 'ItemList', numberOfItems: c.items.length,
        itemListElement: c.items.map((item, index) => ({
          '@type': 'ListItem', position: index + 1, name: item.name, url: absolute(productUrl(item))
        }))
      }
    }} />
    <Breadcrumbs trail={trail} />
    <Storefront entries={entries} initialPath={c.route} initialGrid={grid} />
  </>;
}
