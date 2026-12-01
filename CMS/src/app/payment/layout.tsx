import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Payment Status — MasterHRMS',
  description: 'MasterHRMS subscription payment processing status.',
  robots: { index: false, follow: false },
};
export default function PaymentLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
