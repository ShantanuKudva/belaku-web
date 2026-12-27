import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { EARLY_SCRIPT } from '../lib/early';
import './globals.css';

/** What a browser tab, a search result and a shared link say (docs/page.md, "The page's description"). */
const TITLE = 'Belaku: the whole way home';
const DESCRIPTION = "See what women report along the way, and let your people know you're home. A commute safety app for Bengaluru, built for women and open to everyone.";

export const metadata: Metadata = {
  // Where the preview picture's address starts (app/opengraph-image.jpg).
  metadataBase: new URL('https://belaku-blr.vercel.app'),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/', siteName: 'Belaku', locale: 'en_IN', type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0b0f1a' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The head script sets data-* on <html> before React hydrates, so React must not warn about them.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: EARLY_SCRIPT }} />
        <link rel="preload" href="/fonts/InstrumentSerif.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
