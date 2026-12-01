import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  'Developer Portal & REST API Explorer — MasterHRMS',
  'Explore MasterHRMS REST APIs, webhook events, authentication guides, biometric device protocols, and live sandbox endpoints for enterprise integrations.',
  'https://www.masterhrms.com/developer'
);

export default function DeveloperLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
