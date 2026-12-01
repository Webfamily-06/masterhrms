import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const readable = slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return buildMeta(
    `${readable || 'Page'} — MasterHRMS`,
    `Explore ${readable || 'enterprise HRMS capabilities'} on MasterHRMS — unified HR, statutory payroll, biometric attendance, and workforce operations.`,
    `https://www.masterhrms.com/p/${slug}`
  );
}

export default function DynamicCmsPageLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}>{children}</Suspense>;
}
