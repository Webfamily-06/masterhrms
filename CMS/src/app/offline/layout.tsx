import type { Metadata } from 'next';
import type { ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Offline — MasterHRMS',
  description: 'You appear to be offline. Reconnect to continue using MasterHRMS.',
  robots: { index: false, follow: false },
};
export default function OfflineLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
