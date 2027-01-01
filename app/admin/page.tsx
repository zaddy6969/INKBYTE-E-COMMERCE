import type { Metadata } from 'next';
import Office from './office';
import './office.css';
import './leads.css';

export const metadata: Metadata = {
  title: 'Owner dashboard | Inkbyte',
  robots: { index: false, follow: false, nocache: true },
};
export default function Page() {
  return <Office />;
}
