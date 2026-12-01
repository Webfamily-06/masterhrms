import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  'Product Documentation & API Reference — MasterHRMS',
  'Step-by-step setup guides, India payroll statutory manuals, ZKTeco/eSSL biometric sync docs, RBAC security guides, and REST API documentation.',
  'https://www.masterhrms.com/docs'
);

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
