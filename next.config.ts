import type { NextConfig } from 'next';

const config: NextConfig = {
  async redirects() {
    return ['phone-stands', 'cleaning-kits', 'plants', 'festival-hampers'].map(slug => ({
      source: '/collections/' + slug,
      destination: slug === 'festival-hampers' ? '/collections/hampers' : '/collections/corporate',
      permanent: false,
    }));
  },
  outputFileTracingIncludes: { '/zoom/*': ['./public/assets/views/????????????????????.webp'] },
  poweredByHeader: false,
  reactStrictMode: true,
};
export default config;
