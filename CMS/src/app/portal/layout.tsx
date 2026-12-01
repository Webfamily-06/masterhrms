import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Client & Candidate Portal — MasterHRMS',
  description: 'Secure tokenized MasterHRMS portal for pre-boarding, proposals, and invoices.',
  robots: { index: false, follow: false },
};
export default function PortalLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
