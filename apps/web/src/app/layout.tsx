import type { Metadata, Viewport } from 'next';
import { Geist, Source_Serif_4 } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });
const sourceSerif = Source_Serif_4({ subsets: ['latin'], variable: '--font-source-serif' });

export const metadata: Metadata = {
  title: 'KnowYourDocs',
  description: 'Ask questions about your own documents and get answers with sources.',
};

export const viewport: Viewport = {
  themeColor: '#262624',
};

/**
 * Runs before the first paint: applies the saved sidebar state so a collapsed
 * sidebar never renders open first. Collapsed by default; it opens only for
 * visitors who opened it before. Kept tiny and dependency-free.
 */
const SIDEBAR_STATE_SCRIPT = `try{if(localStorage.getItem('kyd.sidebar-open')!=='1')document.documentElement.dataset.sidebar='closed'}catch(e){document.documentElement.dataset.sidebar='closed'}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The inline script and later effects add data-* attributes to <html>.
    <html
      lang="en"
      className={`dark ${geist.variable} ${sourceSerif.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_STATE_SCRIPT }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
