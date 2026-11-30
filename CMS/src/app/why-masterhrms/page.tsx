import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = buildMeta(
  'Why MasterHRMS — Unified India HRMS, Plant Ops & Modular ERP',
  'Discover why growing companies replace 5+ disconnected HR, payroll, biometric, and collaboration tools with MasterHRMS.',
  'https://www.masterhrms.com/why-masterhrms'
);

const DIFFERENTIATORS = [
  {
    title: 'Built for Both Office & Factory Floors',
    detail:
      'Most HR tools serve only laptop employees. MasterHRMS pairs hybrid IT workflows (OKRs, ATS, ESOPs) with shop-floor biometrics, CLRA registers, canteen subsidies, PPE logs, WhatsApp ESS, and 6-language Vernacular Mode.',
  },
  {
    title: 'India 4 Labour Codes & Statutory Core',
    detail:
      'Run EPF ECR, ESIC, Professional Tax, LWF, Gratuity, Old vs New Tax Regime TDS, Form 16, Sandwich Leave ledgers, and POSH/ICC workflows from one live payroll database — zero CSV stitching.',
  },
  {
    title: 'Modular Enterprise Marketplace Without Bloat',
    detail:
      'Start fast with Core HR, Attendance, Leave, and Payroll. Switch on specialized Enterprise Add-ons or optional Accounting, POS, and CRM modules per tenant only when you need them.',
  },
  {
    title: 'One Login for HR, Collaboration & Self-Service',
    detail:
      'Cut SaaS sprawl immediately: built-in Team Chat, WebRTC Audio/Video Calls, Todo & Gantt boards, Helpdesk, and a complete Employee Self-Service portal live inside one workspace.',
  },
];

export default function WhyMasterHrmsPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-14">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>The MasterHRMS Advantage</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Why modern teams consolidate HR, India payroll, and plant ops on MasterHRMS
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Stop paying five vendors to manage one workforce. Replace spreadsheet glue, legacy
                payroll bureaus, and disconnected point apps with one enterprise workspace.
              </p>
            </TextReveal>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/book-demo">
                <ButtonPrimary>Book Live Walkthrough</ButtonPrimary>
              </Link>
              <Link href="/compare/keka">
                <ButtonWhite>Compare vs Keka &amp; Others</ButtonWhite>
              </Link>
            </div>
          </div>

          {/* Platform Preview Visual */}
          <div className="border-stroke-1 relative h-64 w-full overflow-hidden rounded-[20px] border bg-white sm:h-80">
            <Image
              src="/images/hrms/banner-why-masterhrms.svg"
              alt="MasterHRMS Unified Enterprise HRMS Platform"
              fill
              className="object-cover object-top"
            />
          </div>

          {/* Old Way vs MasterHRMS */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-7">
              <span className="border-stroke-1 text-tagline-3 text-secondary/70 inline-block rounded-full border bg-background-4 px-3 py-1 font-medium">
                Fragmented HR Stack
              </span>
              <h2 className="text-heading-4 text-secondary">5+ tools that never stay in sync</h2>
              <ul className="text-tagline-2 text-background-14/70 space-y-3">
                <li>• Attendance exported via CSV from biometric software into payroll every month</li>
                <li>• Separate subscriptions for ATS, appraisals, helpdesk, chat, and Tally entry</li>
                <li>• Zero blue-collar adoption because portals are English-only and desktop-first</li>
                <li>• Manual spreadsheets for CLRA contractors, POSH cases, and asset clearance</li>
              </ul>
            </div>

            <div className="border-stroke-1 bg-secondary space-y-4 rounded-[20px] border p-7 text-white">
              <span className="text-tagline-3 inline-block rounded-full bg-white/15 px-3 py-1 font-medium text-white">
                MasterHRMS Unified Core
              </span>
              <h2 className="text-heading-4 text-white">One real-time database from hire to retire</h2>
              <ul className="space-y-3 text-white/85">
                {[
                  'Direct ZKTeco/eSSL biometric sync + GPS selfie kiosk locked straight to payroll',
                  'Native India 4 Labour Codes, TallyPrime XML, and Bank H2H payouts',
                  'WhatsApp Self-Service Bot + 6-language Vernacular Worker Mode for 100% adoption',
                  'Complete HR Suite + Employee Self-Service Portal + Modular Enterprise Add-ons ready on click',
                ].map((point) => (
                  <li key={point} className="text-tagline-2 flex items-start gap-2.5">
                    <CheckIcon className="mt-0.5 size-4 shrink-0 stroke-white" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 4 Differentiator Cards */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {DIFFERENTIATORS.map((diff, idx) => (
              <RevealAnimation key={diff.title} delay={0.08 * idx}>
                <div className="border-stroke-1 h-full space-y-3 rounded-[20px] border bg-white p-7">
                  <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                    0{idx + 1}
                  </span>
                  <h3 className="text-heading-5 text-secondary">{diff.title}</h3>
                  <p className="text-tagline-2 text-background-14/65">{diff.detail}</p>
                </div>
              </RevealAnimation>
            ))}
          </div>

          {/* Comparison Quick Links */}
          <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-7 text-center">
            <h3 className="text-heading-4 text-secondary">See Side-by-Side Comparisons</h3>
            <p className="text-tagline-2 text-background-14/65 mx-auto max-w-[560px]">
              Evaluating alternatives? Inspect detailed capability comparisons across India payroll,
              plant ops, compliance, and implementation speed.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link href="/compare/keka">
                <ButtonWhite>MasterHRMS vs Keka</ButtonWhite>
              </Link>
              <Link href="/compare/greythr">
                <ButtonWhite>MasterHRMS vs greytHR</ButtonWhite>
              </Link>
              <Link href="/compare/zoho-people">
                <ButtonWhite>MasterHRMS vs Zoho People</ButtonWhite>
              </Link>
              <Link href="/compare/darwinbox">
                <ButtonWhite>MasterHRMS vs Darwinbox</ButtonWhite>
              </Link>
            </div>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
