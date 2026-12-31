import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sharp15 — a gentle daily brain-fitness session',
  description:
    'Sharp15 is a 12-minute daily session of memory, speed and hand games for adults 40–80, in Hindi and English. A brain-fitness activity, not a medical device.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FAF6EE',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
