import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Gerijoy — a joyful daily brain-fitness session',
  description:
    'Gerijoy is a 15-minute daily session of memory, speed, words, numbers and hand games for adults 40–80, in Hindi and English. A brain-fitness activity, not a medical device.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#07403F',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
