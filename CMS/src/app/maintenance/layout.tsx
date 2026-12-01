import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Scheduled Maintenance — MasterHRMS',
  description: 'MasterHRMS is undergoing brief scheduled maintenance.',
  robots: { index: false, follow: false },
};
export default function MaintenanceLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
