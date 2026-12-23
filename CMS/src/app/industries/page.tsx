import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_INDUSTRIES, INDUSTRY_MEDIA } from '@/src/data/hrms-site-data';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = buildMeta(
  'Industries — Tailored HRMS & Payroll Solutions | MasterHRMS',
  'Explore industry-ready MasterHRMS solutions for IT Services, Manufacturing, Retail, Healthcare, Staffing & CLRA, BFSI, Logistics, Construction, Education, and Startups.',
  'https://www.masterhrms.com/industries'
);

export default function IndustriesDirectoryPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>10 Industry Playbooks</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Purpose-built HRMS for white-collar offices and blue-collar operations
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Every industry runs different shift models, compliance statutes, and frontline
                workflows. Pick your sector to see pre-configured MasterHRMS modules and add-ons.
              </p>
            </TextReveal>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/book-demo">
                <ButtonPrimary>Book an Industry Demo</ButtonPrimary>
              </Link>
              <Link href="/enterprise-addons">
                <ButtonWhite>Browse Enterprise Add-ons</ButtonWhite>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {HRMS_INDUSTRIES.map((ind, idx) => (
              <RevealAnimation key={ind.slug} delay={0.05 * (idx % 4)}>
                <Link
                  href={`/industries/${ind.slug}`}
                  className="border-stroke-1 group flex h-full flex-col justify-between rounded-[20px] border bg-white p-7 transition-all duration-300 hover:border-secondary/40"
                >
                  <div className="space-y-4">
                    <div className="relative h-44 w-full overflow-hidden rounded-2xl bg-background-4">
                      <Image
                        src={INDUSTRY_MEDIA[ind.slug] || '/images/product/onboarding-company-setup.png'}
                        alt={ind.name}
                        fill
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                      {ind.badge}
                    </span>
                    <h2 className="text-heading-4 text-secondary group-hover:text-primary-600 transition-colors">
                      {ind.name}
                    </h2>
                    <p className="text-tagline-2 text-background-14/65">{ind.summary}</p>
                  </div>

                  <div className="mt-6 space-y-4">
                    <div className="grid grid-cols-3 gap-2.5">
                      {ind.metrics.map((m) => (
                        <div key={m.label} className="rounded-xl bg-background-4 p-3 text-center">
                          <p className="text-tagline-1 text-secondary font-semibold">{m.value}</p>
                          <p className="text-tagline-3 text-background-14/60 line-clamp-1">
                            {m.label}
                          </p>
                        </div>
                      ))}
                    </div>
                    <p className="text-tagline-3 text-primary-600 font-medium">
                      Explore {ind.name} playbook →
                    </p>
                  </div>
                </Link>
              </RevealAnimation>
            ))}
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
