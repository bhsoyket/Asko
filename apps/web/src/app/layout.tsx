import type { Metadata } from 'next';
import { Hind_Siliguri } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';

// Covers both Bangla and Latin.
const sans = Hind_Siliguri({
  variable: '--font-sans-bn',
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: 'Asko',
  description: 'AI customer support chatbot',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-100 font-sans text-slate-900">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
