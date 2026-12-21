import { Suspense } from 'react';
import Script from 'next/script';
import { WorkspaceShell } from '@/src/components/layout/WorkspaceShell';
import { DashboardDropdownHandler } from '@/src/components/dashboard/dashboard-dropdown-handler';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Workspace — Master HRMS',
  description: 'Master HRMS & Global Enterprise ERP Workspace',
  robots: {
    index: false,
    follow: false,
  },
};

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* ── DreamsERP / SmartHR Core Stylesheets & Self-Hosted Icon Fonts (Single Authoritative Set) ── */}
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/duotone/style.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/regular/style.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/fill/style.css" />
      <link rel="stylesheet" href="/ui-assets/libs/lucide-static/font/lucide.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@tabler/icons-webfont/tabler-icons.min.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@fortawesome/fontawesome-free/css/all.min.css" />
      <link rel="stylesheet" href="/assets/css/bootstrap-dashboard.css?v=2" />
      <Script id="masterhrms-workspace-sidebar-init" strategy="afterInteractive">
        {`(() => { try { const d = document.documentElement; d.classList.add('sidebar-no-transition'); const b = document.body; if (b) { const fv = localStorage.getItem('master_hrms_full_view') === 'true'; const c = localStorage.getItem('master_hrms_sidebar_collapsed') === 'true'; if (fv) { b.classList.add('full-view', 'full-width'); b.classList.remove('mini-sidebar', 'expand-menu'); } else if (c) { b.classList.add('mini-sidebar'); b.classList.remove('full-view', 'full-width'); } } requestAnimationFrame(() => { requestAnimationFrame(() => { d.classList.remove('sidebar-no-transition'); }); }); } catch {} })();`}
      </Script>
      <DashboardDropdownHandler />
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <WorkspaceShell>{children}</WorkspaceShell>
      </Suspense>
    </>
  );
}

