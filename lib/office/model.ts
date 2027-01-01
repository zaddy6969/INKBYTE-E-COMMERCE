export const stages = [
  'Enquiry',
  'Confirmed',
  'Printing',
  'Packed',
  'Shipped',
  'Delivered',
  'Cancelled',
] as const;
export type Stage = (typeof stages)[number];
export type Line = {
  id: string;
  code: string;
  name: string;
  qty: number;
  units: number;
  details: string;
};
export type Person = {
  uid: string;
  email: string;
  registered: number;
  logins: number[];
};
export type Contact = Record<string, string> & { name: string; phone: string };
export type Entry = {
  lead?: import('./leads').Lead;
  receiptProof?: string;
  ref: string;
  created: number;
  uid: string;
  contact: Contact;
  items: Line[];
  // Customer estimates never contribute to booked sales or payments.
  estimate?: number;
  source: 'Order' | 'Store' | 'Bulk' | 'Contact' | 'Manual';
  stage: Stage;
  deletedAt?: number;
  confirmed: number;
  total: number;
  paid: number;
  tracking: string;
  trackingUrl?: string;
  courier?: string;
  coupon?: string;
  discount?: number;
  payment?: {id:string;url:string;status:string;reference:string};
  notes: string;
  history: { at: number; event: string }[];
  version: number;
};
export type Stock = {
  id: string;
  count: number;
  threshold: number;
  at: number;
  version: number;
};
export type Dashboard = {
  controls?: import('./shop').Controls;
  warning?: string;
  listings: import('../listings').Listing[];
  people: Person[];
  entries: Entry[];
  inventory: Stock[];
};
export const orderId = (r: Entry) => r.ref.replace('IB-QUOTE-', 'IB-');
export const inOrders = (r: Entry) => r.source === 'Order' || !!r.confirmed;
export const statusLabel = (r: Entry) =>
  r.source === 'Order' && r.stage === 'Enquiry' ? 'Pending' : r.stage;
export const active = (r: Entry) => !!r.confirmed && r.stage !== 'Cancelled';
export const units = (rows: Entry[], id: string, since = 0) =>
  rows.reduce(
    (n, r) =>
      n +
      (active(r) && r.confirmed > since
        ? r.items.filter((x) => x.id === id).reduce((a, x) => a + x.units, 0)
        : 0),
    0,
  );
export const rupees = (paise: number) =>
  (paise / 100).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 ? 2 : 0,
  });
export const istDay = (ms: number) =>
  new Date(ms + 19800000).toISOString().slice(0, 10);
export const when = (ms: number) =>
  new Date(ms).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
