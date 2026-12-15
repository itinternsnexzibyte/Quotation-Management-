import type { Metadata } from 'next';
import { AuthProvider, Providers } from '@nexzi/ui';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Quotation Management · NexziByte', template: '%s · Quotation Management' },
  description: 'Quotation Generation & Management — customers, products, controlled pricing, approved quotation formats and history.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Playfair+Display:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        <Providers>
          <AuthProvider>{children}</AuthProvider>
        </Providers>
      </body>
    </html>
  );
}
