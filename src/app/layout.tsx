import type { Metadata } from 'next';
import { DM_Sans, Playfair_Display, JetBrains_Mono } from 'next/font/google';
import { ClerkProvider } from '@clerk/nextjs';
import { ErrorBoundary } from '@/components/error-boundary';
import { GlobalErrorHandler } from '@/components/global-error-handler';
import { Providers } from '@/components/providers';
import './globals.css';

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-dm-sans',
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-playfair',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['300', '400', '500'],
  variable: '--font-jetbrains',
});

export const metadata: Metadata = {
  title: process.env['NEXT_PUBLIC_APP_NAME'] ?? 'App Boilerplate',
  description: 'Proveli platform application',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const dept = process.env['NEXT_PUBLIC_DEPT'] ?? 'shared';
  const brand = process.env['NEXT_PUBLIC_BRAND'] ?? '';

  return (
    <ClerkProvider>
      <html
        lang="en"
        data-dept={dept}
        data-brand={brand || undefined}
        className={`${dmSans.variable} ${playfair.variable} ${jetbrains.variable}`}
      >
        <body className="font-sans antialiased">
          <ErrorBoundary>
            <Providers>{children}</Providers>
          </ErrorBoundary>
          <GlobalErrorHandler />
        </body>
      </html>
    </ClerkProvider>
  );
}
