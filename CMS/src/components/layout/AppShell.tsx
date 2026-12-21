'use client';

import { usePathname } from 'next/navigation';
import Navbar from '@/src/components/shared/layout/navbar/navbar';
import Footer from '@/src/components/shared/layout/footer/footer';

const MARKETING_PAGES = [
  '/',
  '/about',
  '/blog',
  '/book-demo',
  '/careers',
  '/changelog',
  '/compare',
  '/contact',
  '/customer-stories',
  '/docs',
  '/downloads',
  '/ecosystem',
  '/enterprise-addons',
  '/faq',
  '/features',
  '/help-center',
  '/industries',
  '/legal',
  '/modules',
  '/p',
  '/partners',
  '/pricing',
  '/process',
  '/product',
  '/resources',
  '/security',
  '/services',
  '/solutions',
  '/tools',
  '/verify-certificate',
  '/why-masterhrms',
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';

  // Marketing pages render the public website floating pill navbar and footer
  const isMarketing = MARKETING_PAGES.some((p) =>
    p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(p + '/')
  );

  return isMarketing ? (
    <div className="marketing-scope" suppressHydrationWarning>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="bg-background-13 outline-none">
        {children}
      </main>
      <Footer />
    </div>
  ) : (
    <div className="min-h-screen bg-background text-foreground antialiased" suppressHydrationWarning>{children}</div>
  );
}
