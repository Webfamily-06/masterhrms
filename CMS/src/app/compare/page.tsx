import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { HRMS_COMPETITORS } from '@/src/data/hrms-site-data';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = buildMeta(
  'Compare MasterHRMS vs Keka, greytHR, Zoho People & Darwinbox',
  'Objective side-by-side feature comparisons across India statutory payroll, plant operations, CLRA compliance, biometric sync, WhatsApp ESS, and modular ERP capabilities.',
  'https://www.masterhrms.com/compare'
);

export default function CompareIndexPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Side-by-Side Evaluations</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[780px]">How MasterHRMS compares</h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[640px]">
                Evaluating HRMS &amp; India Payroll vendors? Compare architecture, blue-collar plant
                support, statutory readiness, and implementation speed.
              </p>
            </TextReveal>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {HRMS_COMPETITORS.map((comp) => (
              <Link
                key={comp.slug}
                href={`/compare/${comp.slug}`}
                className="border-stroke-1 group flex flex-col justify-between rounded-[20px] border bg-white p-7 transition-all duration-300 hover:border-secondary/40"
              >
                <div className="space-y-3">
                  <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                    MasterHRMS vs {comp.name}
                  </span>
                  <h2 className="text-heading-4 text-secondary group-hover:text-primary-600 transition-colors">
                    {comp.headline}
                  </h2>
                  <p className="text-tagline-2 text-background-14/65">{comp.summary}</p>
                </div>
                <p className="text-tagline-3 text-primary-600 mt-6 font-medium">
                  View full comparison table →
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
