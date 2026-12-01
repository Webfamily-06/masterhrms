import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'POS Customer Display — MasterHRMS',
  description: 'Live point-of-sale customer display.',
  robots: { index: false, follow: false },
};
export default function CustomerDisplayLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
