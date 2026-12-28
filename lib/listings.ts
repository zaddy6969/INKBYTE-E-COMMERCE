import { catalogue, type Product } from './catalogue';

export type Listing = Product & {
  archived?: boolean;
  revision?: number;
  customImage?: string;
};
export function mergeProducts(entries: Listing[], all = false) {
  const items = new Map<string, Listing>(
    catalogue.products.map((p) => [p.id, p]),
  );
  for (const p of entries) items.set(p.id, p);
  return Array.from(items.values()).filter((p) => all || !p.archived);
}
export function storeData(entries: Listing[]) {
  const sheets = { ...catalogue.photoSheets };
  for (const p of entries)
    if (p.customImage)
      sheets[p.photo.sheet] = {
        src: p.customImage,
        width: 1200,
        height: 1200,
        columns: 1,
        rows: 1,
      };
  return {
    ...catalogue,
    products: mergeProducts(entries),
    photoSheets: sheets,
  };
}
export const simpleRate = (p: Product) => !p.cardType && !p.sizePrices && !p.sheetPricing && !p.unitRatesPaise;
export function nextCode(category: string, items: Product[]) {
  const codes = items
    .filter((x) => x.category === category)
    .map((x) => x.productNumber);
  const prefix = codes[0]?.split('-')[0] || 'SKU';
  const num =
    1 +
    Math.max(
      0,
      ...items
        .filter((x) => x.productNumber.startsWith(prefix + '-'))
        .map((x) => Number(x.productNumber.split('-')[1]) || 0),
    );
  return prefix + '-' + String(num).padStart(2, '0');
}
