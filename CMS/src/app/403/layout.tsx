import type { Metadata } from 'next';
import type { ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Access Denied (403) — MasterHRMS',
  description: 'You do not have permission to access this resource.',
  robots: { index: false, follow: false },
};
export default function ForbiddenLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
