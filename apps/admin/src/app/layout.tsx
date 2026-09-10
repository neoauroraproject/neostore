import type { Metadata } from 'next';
import '@neostore/ui/styles.css';
import { AdminProviders } from '../components/AdminProviders';

export const metadata: Metadata = {
  title: 'NeoStore Admin',
  description: 'Platform & seller console',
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
      <body style={{ background: 'var(--ns-surface)', minHeight: '100dvh' }}>
        <AdminProviders>{children}</AdminProviders>
      </body>
    </html>
  );
}
