import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true },

  async redirects() {
    return [
      { source: '/appointment', destination: '/book-appointment', permanent: true },
      { source: '/home', destination: '/', permanent: true },
      { source: '/admin', destination: '/admin/dashboard', permanent: false },
      // Any other unknown /admin/... address goes to the dashboard.
      {
        source: '/admin/:path((?!login|dashboard|appointments|doctors|services|testimonials|faqs|feedback)[^/]+)/:rest*',
        destination: '/admin/dashboard',
        permanent: false,
      },
    ];
  },

  // The marketing "link in bio" page is a plain HTML file in public/links/.
  async rewrites() {
    return [{ source: '/links', destination: '/links/index.html' }];
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-DNS-Prefetch-Control', value: 'off' },
          { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
        ],
      },
      {
        source: '/assets/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000' }],
      },
    ];
  },
};

export default nextConfig;
