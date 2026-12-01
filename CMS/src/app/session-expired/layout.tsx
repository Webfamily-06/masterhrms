import type { Metadata } from 'next';
import type { ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Session Expired — MasterHRMS',
  description: 'Your session has expired. Please sign in again.',
  robots: { index: false, follow: false },
};
export default function SessionExpiredLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
