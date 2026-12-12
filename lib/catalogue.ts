import raw from '@/generated/catalogue.json';

export type Photo = { sheet: string; index: number; label?: string; thumbnail?: string; thumbnailWidth?: number; thumbnailHeight?: number };
export type Product = { id: string; name: string; category: string; productNumber: string; legacyProductNumber?: string; description: string; price?: number; regularPrice?: number; unit: string; photo: Photo; gallery: Photo[]; [key: string]: unknown };
export type Catalogue = { products: Product[]; categories: { id: string; name: string }[]; photoSheets: Record<string, { src: string; width: number; height: number; columns: number; rows: number }>; [key: string]: unknown };
export const catalogue = raw as unknown as Catalogue;
export const findProduct = (id: string) => catalogue.products.find(item => item.id === id)!;
export const money = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
export const shop = (category = '', collection = 'all') => `#/shop?${new URLSearchParams({ collection, ...(category ? { category } : {}) })}`;
