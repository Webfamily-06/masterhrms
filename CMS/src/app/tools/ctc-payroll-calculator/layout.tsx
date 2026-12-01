import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  'Free India CTC to In-Hand Salary & Income Tax Calculator — MasterHRMS',
  'Calculate monthly take-home salary from annual CTC with Old vs New Tax Regime comparison, EPF, ESIC, Professional Tax, HRA exemption, and standard deduction.',
  'https://www.masterhrms.com/tools/ctc-payroll-calculator'
);

export default function CtcCalculatorLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
