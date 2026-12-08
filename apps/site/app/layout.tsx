import type { Metadata } from 'next';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/700.css';
import './globals.css';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { Reveal } from '../components/Reveal';
import { SITE_URL } from '../lib/content';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'YukthiX: HR, payroll, hiring and assessment, everything included', template: '%s · YukthiX' },
  description: 'YukthiX is the all-in-one HR, payroll, hiring and assessment platform where every feature is included at ₹96 ($1) a person a month. Built in India for companies everywhere.',
  openGraph: { siteName: 'YukthiX', type: 'website', locale: 'en_IN', images: [{ url: '/og.png', width: 1200, height: 630, alt: 'YukthiX. Everything. Included.' }] },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        {/* Marks JS as on before first paint, so below-the-fold sections can wait to fade in. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      {/* Browser extensions (Grammarly and others) add attributes to <body> before React loads. */}
      <body suppressHydrationWarning>
        <a className="skip" href="#main">Skip to content</a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
        <Reveal />
      </body>
    </html>
  );
}
