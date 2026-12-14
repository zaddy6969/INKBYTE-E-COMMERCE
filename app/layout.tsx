import { runtime as shopRuntime } from '@/generated/runtime.json';
import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/react';
import './globals.css';
import './home.css';
import './shopping.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://inkbyte.co'),
  title: 'INKBYTE | Personalised Gifts & Custom Print',
  description: 'Thoughtful corporate gifts, everyday essentials and custom printing. Explore INKBYTE and personalise your next gift, team kit or brand essential.',
  alternates: { canonical: '/' },
  icons: {
    icon: [{ url: '/favicon.png?v=ib-monogram', type: 'image/png', sizes: '512x512' }],
    shortcut: '/favicon.ico?v=ib-monogram',
    apple: [{ url: '/apple-touch-icon.png?v=ib-monogram', sizes: '180x180', type: 'image/png' }],
  },
  manifest: '/site.webmanifest',
  openGraph: { title: 'INKBYTE | Custom Printing & Corporate Gifts', description: 'Discover gifts, drinkware, stationery and custom print for your people and your brand.', url: '/', siteName: 'INKBYTE', locale: 'en_IN', type: 'website', images: [{ url: '/assets/campaigns/gifting.webp', width: 1536, height: 1024 }] },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { themeColor: '#15334c', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IN"><head><link rel="preload" as="script" href={shopRuntime} /></head><body>{children}<Analytics /><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'Organization', name: 'INKBYTE', url: 'https://inkbyte.co', logo: 'https://inkbyte.co/assets/inkbyte-logo.png', email: 'support@inkbyte.co', telephone: '+91-96067-96764', areaServed: 'India' }) }} /></body></html>;
}
