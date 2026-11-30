import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { LEGAL_DOCUMENTS } from '@/src/data/legal-docs-data';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = buildMeta(
  'Legal & Compliance Hub — MasterHRMS',
  'Access MasterHRMS Privacy Policy, Terms of Service, Data Processing Addendum (DPA), 99.9% SLA, India DPDP Act & GDPR Compliance, Sub-processors, and Grievance Redressal.',
  'https://www.masterhrms.com/legal'
);

export default function LegalIndexPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Legal &amp; Regulatory Transparency</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[780px]">MasterHRMS Legal &amp; Compliance Library</h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[640px]">
                Every contract, privacy commitment, SLA, and India DPDP Act 2023 compliance document
                governing your MasterHRMS workspace.
              </p>
            </TextReveal>
            <div className="pt-2">
              <Link href="/security">
                <ButtonWhite>Visit Security &amp; Trust Center</ButtonWhite>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {LEGAL_DOCUMENTS.map((doc) => (
              <Link
                key={doc.slug}
                href={`/legal/${doc.slug}`}
                className="border-stroke-1 group flex flex-col justify-between rounded-[20px] border bg-white p-6 transition-all duration-300 hover:border-secondary/40"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-3 py-1 font-medium">
                      {doc.badge}
                    </span>
                    <span className="text-tagline-3 text-secondary/60">{doc.lastUpdated}</span>
                  </div>
                  <h2 className="text-heading-5 text-secondary group-hover:text-primary-600 transition-colors">
                    {doc.title}
                  </h2>
                  <p className="text-tagline-2 text-background-14/65">{doc.summary}</p>
                </div>
                <p className="text-tagline-3 text-primary-600 mt-5 font-medium">
                  Read document →
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
