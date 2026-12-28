import type { NextConfig } from 'next';

const config: NextConfig = {
  async redirects() {
    return [
      {source:'/products/letterheads',destination:'/products/normal-letterheads',permanent:true},
      {source:'/products/textured-letterheads',destination:'/products/bold-sheet-foil-letterhead',permanent:true},
      {source:'/products/a3-flyer-f-05',destination:'/products/a3-flyer',permanent:true}, ...['phone-stands', 'cleaning-kits', 'plants', 'festival-hampers'].map(slug => ({
      source: '/collections/' + slug,
      destination: slug === 'festival-hampers' ? '/collections/hampers' : '/collections/corporate',
      permanent: false,
    }))];
  },
  outputFileTracingIncludes: { '/zoom/*': ['./public/assets/views/????????????????????.webp'] },
  poweredByHeader: false,
  reactStrictMode: true,
};
export default config;
