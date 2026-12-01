import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  '17 Modular Enterprise Add-ons & Power Suite — MasterHRMS',
  'Extend MasterHRMS with WhatsApp ESS, CLRA Contract Labour, Plant Gate & Canteen Ops, Earned Wage Access, Vernacular Worker Mode, CRM, POS, and Finance ERP.',
  'https://www.masterhrms.com/enterprise-addons'
);

export default function EnterpriseAddonsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
