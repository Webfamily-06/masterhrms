import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export const metadata: Metadata = buildMeta(
  'Integrations & Partner Ecosystem — MasterHRMS',
  'Connect MasterHRMS with ZKTeco/eSSL biometrics, WhatsApp Business Cloud API, TallyPrime XML, Bank H2H payouts, Google Workspace, Microsoft 365, and SAML SSO.',
  'https://www.masterhrms.com/ecosystem'
);

export default function EcosystemLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
