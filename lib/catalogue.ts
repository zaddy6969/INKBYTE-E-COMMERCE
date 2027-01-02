import raw from '@/generated/catalogue.json';

export type Photo = { sheet: string; detail?: string; detailWidth?: number; index: number; label?: string; small?: string; thumbnail?: string; thumbnailWidth?: number; thumbnailHeight?: number };
export type Product = {
  volumeRates?: {from:number;paise:number;variant?:string}[];
  bulkMin?: number;
  unitRatesPaise?: Record<string, number>;
  sheetPricing?: { mode: 'total' | 'perSheet'; tiers: { fromQty: number; price: number }[] };
  customImage?: string; productBrand?: string;
  availability?: { status: string; label: string };
  slug: string; division: string; capacity?: string; packSize?: number; initialPrice?: number | null; quantityOptions?: {min:number;max?:number;step?:number}; id: string; name: string; category: string; productNumber: string; legacyProductNumber?: string; description: string; price?: number; regularPrice?: number; unit: string; photo: Photo; gallery: Photo[]; [key: string]: unknown };
export type Catalogue = { products: Product[]; categories: { id: string; name: string }[]; photoSheets: Record<string, { src: string; width: number; height: number; columns: number; rows: number }>; [key: string]: unknown };
export const catalogue = raw as unknown as Catalogue;
export const findProduct = (id: string) => catalogue.products.find(item => item.id === id)!;
const wholeRupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export const money = (value: number) => value > 0 && value < 0.5 ? 'Under ₹1' : wholeRupees.format(value);
export const shop = (category = '', collection = 'all') => '/collections/' + (category || collection);
export const productUrl = (p:Product) => '/products/' + p.slug;
export const buildCollections = (products:Product[]) => [
  ...catalogue.categories.map(c => ({slug:c.id, title:c.name, route:'/shop?collection=all&category='+c.id, items:products.filter(p=>p.category===c.id)})),
  ...Object.entries({
    all:['All products'], corporate:['Corporate gifts'], printing:['Print & stationery'],
    drinkware:['Drinkware','mugs','bottles','tumblers'], writing:['Notebooks & pens','notebooks','pens'],
    accessories:['Pens & keychains','pens','keychains'], apparel:['Clothing & bags','t-shirts','hoodies','bags'],
    wedding:['Wedding invitations','wedding-cards'], hampers:['Gift hampers','corporate-hampers','festival-hampers']
  }).map(([slug,[title,...categories]])=>({slug,title,route:'/shop?collection='+slug,
    items:products.filter(p=>slug==='all'||p.division===slug||categories.includes(p.category))}))
];

export const collections=buildCollections(catalogue.products);
