import {
  Inter,
  Inter_Tight,
  Public_Sans,
  Sora,
} from 'next/font/google';

/**
 * Self-hosted variable Google Fonts via next/font/google.
 * - Eliminates render-blocking external fonts.googleapis.com stylesheet requests.
 * - Uses variable fonts for Public Sans, Inter, and Inter Tight (1 compact woff2 per family
 *   instead of 9–16 individual static weight slices) with font-display: swap.
 */
const publicSans = Public_Sans({
  subsets: ['latin'],
  variable: '--font-public-sans',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const interTight = Inter_Tight({
  subsets: ['latin'],
  variable: '--font-inter-tight',
  display: 'swap',
});

const sora = Sora({
  subsets: ['latin'],
  variable: '--font-sora',
  display: 'swap',
  weight: ['400', '500', '600'],
});

export const fontVariables = [
  publicSans.variable,
  inter.variable,
  interTight.variable,
  sora.variable,
].join(' ');

export { inter, interTight, publicSans, sora };
