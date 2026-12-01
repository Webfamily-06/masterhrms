import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Lock Screen — MasterHRMS',
  description: 'Re-enter your password to unlock your MasterHRMS workspace session.',
  robots: { index: false, follow: false },
};
export default function LockScreenLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
