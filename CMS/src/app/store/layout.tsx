import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Online Storefront — MasterHRMS',
  description: 'MasterHRMS tenant storefront.',
  robots: { index: false, follow: false },
};
export default function StoreLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
