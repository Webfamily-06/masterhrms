import type { Metadata } from 'next';
import type { ReactNode } from 'react';
export const metadata: Metadata = {
  title: 'Page Not Found (404) — MasterHRMS',
  description: 'The requested MasterHRMS page could not be found.',
  robots: { index: false, follow: false },
};
export default function NotFoundRouteLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
