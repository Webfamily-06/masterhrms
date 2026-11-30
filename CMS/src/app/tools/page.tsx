import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary } from '@/src/components/shared/ui/button';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = buildMeta(
  'Free India HR & Payroll Calculators — CTC, Tax, PF, ESIC & Gratuity | MasterHRMS',
  'Use free interactive India payroll tools built by MasterHRMS: CTC to In-Hand Salary Calculator (Old vs New Tax Regime) and EPF, ESIC & Gratuity Statutory Calculator.',
  'https://www.masterhrms.com/tools'
);

export default function ToolsIndexPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Free Interactive India Payroll Tools</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[780px]">
                Instant India CTC, Income Tax, EPF, ESIC &amp; Gratuity Calculators
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[640px]">
                Model salary breakups and statutory contributions using the exact same rules built
                into MasterHRMS India Statutory Payroll Engine.
              </p>
            </TextReveal>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="border-stroke-1 flex flex-col justify-between rounded-[20px] border bg-white p-8">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Image
                    src="/addons-icons/DoubleEntryAccounting.png"
                    alt="India CTC Calculator"
                    width={44}
                    height={44}
                    className="border-stroke-1 size-11 rounded-xl border bg-background-4 object-contain p-1.5"
                  />
                  <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                    FY 2025–26 Tax Regimes
                  </span>
                </div>
                <h2 className="text-heading-4 text-secondary">
                  India CTC to In-Hand Salary Calculator
                </h2>
                <p className="text-tagline-2 text-background-14/65">
                  Break down Annual CTC into Basic, HRA, Special Allowance, EPF, Professional Tax,
                  and compare Old vs New Income Tax Regimes side-by-side in real time.
                </p>
              </div>
              <div className="pt-6">
                <Link href="/tools/ctc-payroll-calculator">
                  <ButtonPrimary>Open CTC Calculator</ButtonPrimary>
                </Link>
              </div>
            </div>

            <div className="border-stroke-1 flex flex-col justify-between rounded-[20px] border bg-white p-8">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Image
                    src="/addons-icons/BudgetPlanner.png"
                    alt="EPF ESIC Gratuity Calculator"
                    width={44}
                    height={44}
                    className="border-stroke-1 size-11 rounded-xl border bg-background-4 object-contain p-1.5"
                  />
                  <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                    India Statutory Math
                  </span>
                </div>
                <h2 className="text-heading-4 text-secondary">
                  EPF, ESIC &amp; Gratuity Statutory Calculator
                </h2>
                <p className="text-tagline-2 text-background-14/65">
                  Compute exact Employee/Employer EPF &amp; EPS splits, ESIC eligibility &amp;
                  contributions (≤ ₹21,000 gross), and Payment of Gratuity Act payouts instantly.
                </p>
              </div>
              <div className="pt-6">
                <Link href="/tools/pf-esi-gratuity-calculator">
                  <ButtonPrimary>Open PF / ESIC / Gratuity Calculator</ButtonPrimary>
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
