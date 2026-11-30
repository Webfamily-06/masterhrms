import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_ADDONS, HRMS_MODULES } from '@/src/data/hrms-site-data';
import { generateMetadata } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  ...generateMetadata(
    'Product Suite — MasterHRMS Enterprise HRMS & Payroll',
    'Explore all 8 MasterHRMS core modules and 17+ enterprise add-ons: Core HR, India Statutory Payroll, Biometric & Smart Attendance, Leave, ATS, Appraisals, WhatsApp ESS & People AI.',
    'https://www.masterhrms.com/product'
  ),
};

export default function ProductPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>MasterHRMS Product Suite</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[840px]">
                Eight integrated HR pillars plus 17 modular Enterprise Add-ons
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[640px]">
                Replace fragmented HRIS, payroll bureaus, biometric middleware, ATS, and appraisal
                tools with one secure multi-tenant PostgreSQL platform.
              </p>
            </TextReveal>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
              <Link href="/book-demo">
                <ButtonPrimary>Book a live walkthrough</ButtonPrimary>
              </Link>
              <Link href="/pricing">
                <ButtonWhite>View pricing &amp; estimator</ButtonWhite>
              </Link>
            </div>
          </div>

          <div className="space-y-8 pt-6">
            {HRMS_MODULES.map((mod, idx) => (
              <RevealAnimation key={mod.slug} delay={0.05 * (idx % 4)}>
                <div
                  id={mod.slug}
                  className="border-stroke-1 grid scroll-mt-28 grid-cols-12 items-center gap-8 rounded-[20px] border bg-white p-6 md:p-10"
                >
                  <div className={`col-span-12 space-y-5 lg:col-span-6 ${idx % 2 === 1 ? 'lg:order-2' : ''}`}>
                    <span className="border-stroke-3 text-tagline-3 text-secondary inline-block rounded-full border bg-background-4 px-3.5 py-1">
                      {mod.badge}
                    </span>
                    <h2 className="text-heading-4 text-secondary">{mod.name}</h2>
                    <p className="text-tagline-1 text-background-14/65">{mod.summary}</p>
                    <ul className="space-y-2.5">
                      {mod.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2.5">
                          <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background-4">
                            <CheckIcon className="stroke-secondary size-3" />
                          </span>
                          <span className="text-tagline-2 text-secondary/85">{h}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="pt-2">
                      <Link href={`/modules/${mod.slug}`}>
                        <ButtonWhite>Deep-dive into {mod.shortName}</ButtonWhite>
                      </Link>
                    </div>
                  </div>

                  <div className={`col-span-12 space-y-4 lg:col-span-6 ${idx % 2 === 1 ? 'lg:order-1' : ''}`}>
                    <div className="grid grid-cols-3 gap-3">
                      {mod.metrics.map((m) => (
                        <div key={m.label} className="rounded-2xl bg-background-4 p-4 text-center">
                          <p className="text-heading-5 text-secondary font-medium">{m.value}</p>
                          <p className="text-tagline-3 text-background-14/60 mt-1">{m.label}</p>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {mod.capabilities.map((cap) => (
                        <div key={cap.title} className="border-stroke-1 rounded-xl border bg-background-1 p-4">
                          <p className="text-tagline-2 text-secondary font-medium">{cap.title}</p>
                          <p className="text-tagline-3 text-background-14/60 mt-1">{cap.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </RevealAnimation>
            ))}
          </div>

          {/* Enterprise Add-ons Callout */}
          <div className="bg-background-5 rounded-[20px] p-8 text-white md:p-12">
            <div className="grid grid-cols-12 items-center gap-6">
              <div className="col-span-12 space-y-3 lg:col-span-8">
                <span className="text-tagline-3 rounded-full bg-white/10 px-3.5 py-1 text-white/90">
                  Modular Enterprise Extensions
                </span>
                <h2 className="text-heading-4 text-white">
                  Extend anytime with {HRMS_ADDONS.length} Modular Enterprise Add-ons
                </h2>
                <p className="text-tagline-1 text-white/70">
                  Activate Appraisal Cycles, Pre-boarding KYC/BGV, Smart Kiosk, WhatsApp ESS, CLRA,
                  POSH, Earned Wage Access, Plant Operations, Vernacular Worker Mode, and full
                  ERP/Accounting/POS without changing platforms.
                </p>
              </div>
              <div className="col-span-12 flex lg:col-span-4 lg:justify-end">
                <Link href="/enterprise-addons">
                  <ButtonPrimary>Explore Add-on Marketplace</ButtonPrimary>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
