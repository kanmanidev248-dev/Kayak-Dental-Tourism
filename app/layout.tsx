import type { Metadata, Viewport } from 'next';
import Providers from '@/app/providers';
import '@/styles/index.css';

const DEFAULT_SITE_URL = 'https://kayaldentalcare.com';

/**
 * The site's public address, for absolute links in page metadata. NEXT_PUBLIC_SITE_URL
 * should be one URL, but a comma- or space-separated list is tolerated: the first real
 * (non-localhost) http(s) address wins. An invalid value never breaks the build.
 */
const siteUrl = (): URL => {
  const urls = (process.env.NEXT_PUBLIC_SITE_URL || '')
    .split(/[\s,]+/)
    .map((entry) => {
      try {
        const url = new URL(entry);
        return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
      } catch {
        return null;
      }
    })
    .filter((url): url is URL => url !== null);
  const isLocal = (url: URL) => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  return urls.find((url) => !isLocal(url)) ?? urls[0] ?? new URL(DEFAULT_SITE_URL);
};

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: 'Kayal Dental Tourism | Trusted Dental Clinic in Coimbatore',
    template: '%s | Kayal Dental Tourism',
  },
  description:
    'Kayal Dental Tourism, Coimbatore — dental implants, smile makeovers, root canal and full-mouth rehabilitation for local and international patients, with visa, travel and stay assistance.',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/assets/kayal-favicon-logo.png', type: 'image/png' },
    ],
    apple: '/assets/kayal-favicon-logo.png',
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#451271',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: browser extensions (QuillBot, Grammarly, …) add attributes to
    // <html>/<body> before React loads. This ignores attribute differences on these two tags only.
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Comfortaa:wght@300;400;500;600;700&display=swap"
        />
      </head>
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
