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
      <body>
        <Providers>
          <AuthProvider>{children}</AuthProvider>
        </Providers>
      </body>
    </html>
  );
}
