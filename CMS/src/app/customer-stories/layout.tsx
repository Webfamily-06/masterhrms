import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  'Customer Stories & Enterprise Case Studies — MasterHRMS',
  'See how Indian and global enterprises consolidate Core HR, India Statutory Payroll, Biometric Attendance, and Plant Operations on MasterHRMS.',
  'https://www.masterhrms.com/customer-stories'
);

export default function CustomerStoriesLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
