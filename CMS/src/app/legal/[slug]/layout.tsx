import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { resolveLegalDocument } from '@/src/data/legal-docs-data';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = resolveLegalDocument(slug);
  if (!doc) {
    return buildMeta(
      'Legal & Compliance Policy — MasterHRMS',
      'Official MasterHRMS legal, privacy, security, and statutory compliance documentation.',
      `https://www.masterhrms.com/legal/${slug}`
    );
  }
  return buildMeta(
    `${doc.title} — MasterHRMS Legal & Trust`,
    doc.summary,
    `https://www.masterhrms.com/legal/${doc.slug}`
  );
}

export default function LegalSlugLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
