import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  'Frequently Asked Questions (FAQ) — MasterHRMS',
  'Answers on MasterHRMS pricing, India 4 Labour Codes compliance, EPF/ESIC/PT/TDS filings, ZKTeco biometric sync, multi-tenant security, and implementation timelines.',
  'https://www.masterhrms.com/faq'
);

export default function FaqLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
