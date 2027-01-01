import { runtime as shopRuntime } from '@/generated/runtime.json';
import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/react';
import { origin } from '@/lib/seo';
import './globals.css';
import './home.css';
import './shopping.css';
import './account.css';

export const metadata: Metadata = {
  verification: {google:process.env.GOOGLE_SITE_VERIFICATION},
  metadataBase: new URL(origin),
  title: 'Inkbyte | Custom Printing & Corporate Gifts in Bengaluru',
  robots: { index: true, follow: true, 'max-image-preview': 'large' },
  icons: {
    icon: [{ url: '/favicon.png?v=ib-monogram', type: 'image/png', sizes: '512x512' }],
    shortcut: '/favicon.ico?v=ib-monogram',
    apple: [{ url: '/apple-touch-icon.png?v=ib-monogram', sizes: '180x180', type: 'image/png' }],
  },
  manifest: '/site.webmanifest',
};
export const viewport: Viewport = { themeColor: '#15334c', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IN"><head><link rel="preload" as="script" href={shopRuntime} /></head><body>{children}<Analytics /></body></html>;
}
