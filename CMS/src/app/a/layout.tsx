import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Asset Tag Lookup — MasterHRMS',
  description: 'Enterprise QR asset tag lookup.',
  robots: { index: false, follow: false },
};
export default function AssetTagLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
