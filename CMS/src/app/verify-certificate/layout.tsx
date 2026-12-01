import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  'Verify Employee Certificate & QR Authenticity — MasterHRMS',
  'Instantly validate MasterHRMS-issued training certificates, employment verification letters, and experience certificates by QR code or certificate ID.',
  'https://www.masterhrms.com/verify-certificate'
);

export default function VerifyCertificateLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
