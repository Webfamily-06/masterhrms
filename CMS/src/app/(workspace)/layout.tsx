import { Suspense } from 'react';
import Script from 'next/script';
import { WorkspaceShell } from '@/src/components/layout/WorkspaceShell';
import { LoadingState } from '@/components/system-states/loading-state';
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
      {/* ── Self-Hosted Phosphor Icon Stylesheets (FontAwesome, Tabler & Lucide-static stripped; bootstrap-dashboard scoped to .dashboard-scope views) ── */}
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/duotone/style.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/regular/style.css" />
      <link rel="stylesheet" href="/ui-assets/libs/@phosphor-icons/web/fill/style.css" />
      <Script id="masterhrms-workspace-sidebar-init" strategy="afterInteractive">
        {`(() => { try { const d = document.documentElement; d.classList.add('sidebar-no-transition'); const b = document.body; if (b) { const fv = localStorage.getItem('master_hrms_full_view') === 'true'; const c = localStorage.getItem('master_hrms_sidebar_collapsed') === 'true'; if (fv) { b.classList.add('full-view', 'full-width'); b.classList.remove('mini-sidebar', 'expand-menu'); } else if (c) { b.classList.add('mini-sidebar'); b.classList.remove('full-view', 'full-width'); } } requestAnimationFrame(() => { requestAnimationFrame(() => { d.classList.remove('sidebar-no-transition'); }); }); } catch {} })();`}
      </Script>
      <DashboardDropdownHandler />
      <Suspense fallback={<div className="min-h-screen bg-background p-6"><LoadingState variant="table" /></div>}>
        <WorkspaceShell>{children}</WorkspaceShell>
      </Suspense>
    </>
  );
}

