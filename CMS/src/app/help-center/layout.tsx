import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  'Help Center & Knowledge Base — MasterHRMS Support',
  'Search troubleshooting guides, payroll checklists, biometric device setup instructions, and HR admin tutorials in the MasterHRMS Help Center.',
  'https://www.masterhrms.com/help-center'
);

export default function HelpCenterLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
