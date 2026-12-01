import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  'Free India EPF, ESIC & Gratuity Statutory Calculator — MasterHRMS',
  'Instantly compute employer & employee EPF, EPS, EDLI, ESIC contributions, and statutory Gratuity payout under Indian Labour Codes.',
  'https://www.masterhrms.com/tools/pf-esi-gratuity-calculator'
);

export default function PfEsiGratuityCalculatorLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
