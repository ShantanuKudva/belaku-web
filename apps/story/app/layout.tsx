import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { EARLY_SCRIPT } from '../lib/early';
import './globals.css';

export const metadata: Metadata = {
  title: 'Belaku',
  description: 'A commute guardian for Bengaluru. Join the waitlist.',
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
