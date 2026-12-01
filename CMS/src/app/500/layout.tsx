import type { Metadata } from 'next';
import type { ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Server Error (500) — MasterHRMS',
  description: 'An unexpected server error occurred.',
  robots: { index: false, follow: false },
};
export default function ServerErrorLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
