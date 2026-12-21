import {renderGrid} from '@/generated/render-grid';
import {storeData} from '@/lib/listings';
import {listings} from '@/lib/listing-store';
import { notFound } from 'next/navigation';
import { Storefront } from '@/components/storefront';
import pages from '@/lib/pages.json';
import previews from '@/generated/info.json';
import { absolute, Breadcrumbs, companyId, JsonLd, pageMetadata, siteId } from '@/lib/seo';

type Props = { params: Promise<{ info: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(pages).map(info => ({ info }));

async function lookup({ params }: Props) {
  const { info } = await params;
  if (!Object.hasOwn(pages, info)) notFound();
  const key = info as keyof typeof pages;
  return { ...pages[key], path: '/' + key, markup: previews[key] };
}

export async function generateMetadata(props: Props) {
  const page = await lookup(props);
  return pageMetadata(page.title, page.description, page.path, '/assets/campaigns/printing.webp', 'Inkbyte printed stationery');
}

export default async function InfoPage(props: Props) {
  const page = await lookup(props);
  const entries = await listings();
  return <>
    <JsonLd data={{
      '@type': page.type, name: page.name, url: absolute(page.path),
      description: page.description, isPartOf: { '@id': siteId }, about: { '@id': companyId }
    }} />
    <Breadcrumbs trail={[[page.name, page.path]]} />
    <Storefront entries={entries} initialPath={page.path} initialGrid={entries.length ? renderGrid(storeData(entries),page.path) : page.markup} />
  </>;
}
