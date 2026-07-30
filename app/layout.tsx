import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Homunculus Race — fantasy draft order',
  description:
    'Grow a grotesque little homunculus for every manager, race them at a glowing draft portal, and let the vat decide your fantasy football draft order.',
};

export const viewport: Viewport = {
  themeColor: '#07100c',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
