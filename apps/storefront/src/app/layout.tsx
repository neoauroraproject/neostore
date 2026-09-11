import type { Metadata } from 'next';
import '@neostore/ui/styles.css';
import { StorefrontProviders } from '@/components/StorefrontProviders';

export const metadata: Metadata = {
  title: {
    default: 'NeoStore',
    template: '%s · NeoStore',
  },
  description: 'Shop digital products from an independent NeoStore marketplace.',
  applicationName: 'NeoStore',
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    siteName: 'NeoStore',
    title: 'NeoStore',
    description: 'Shop digital products from an independent NeoStore marketplace.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Vazirmatn:wght@400;500;600;700&family=Syne:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <StorefrontProviders>{children}</StorefrontProviders>
      </body>
    </html>
  );
}
