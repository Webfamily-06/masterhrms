import { Suspense } from 'react';
import Script from 'next/script';
import { SuperShell } from '@/src/components/layout/SuperShell';
import { LoadingState } from '@/components/system-states/loading-state';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Super Admin Console — Master HRMS',
  description: 'Enterprise Super Administrator Control Center',
  robots: {
    index: false,
    follow: false,
  },
};

export default function SuperLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/duotone/style.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/regular/style.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/fill/style.css" />
      <Script id="masterhrms-super-sidebar-init" strategy="afterInteractive">
        {`(() => { try { const d = document.documentElement; d.classList.add('sidebar-no-transition'); const b = document.body; if (b) { const fv = localStorage.getItem('master_super_full_view') === 'true'; const c = localStorage.getItem('master_super_sidebar_collapsed') === 'true'; if (fv) { b.classList.add('full-view', 'full-width'); b.classList.remove('mini-sidebar', 'expand-menu'); } else if (c) { b.classList.add('mini-sidebar'); b.classList.remove('full-view', 'full-width'); } } requestAnimationFrame(() => { requestAnimationFrame(() => { d.classList.remove('sidebar-no-transition'); }); }); } catch {} })();`}
      </Script>
      <Suspense fallback={<div className="min-h-screen bg-background p-6"><LoadingState variant="table" /></div>}>
        <SuperShell>{children}</SuperShell>
      </Suspense>
    </>
  );
}
