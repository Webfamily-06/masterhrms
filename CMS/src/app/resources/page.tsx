import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_CHANGELOG, HRMS_COMPETITORS, HRMS_CUSTOMERS } from '@/src/data/hrms-site-data';
import { generateMetadata } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  ...generateMetadata(
    'HRMS Resources, Calculators, Playbooks & Case Studies — MasterHRMS',
    'Free India CTC & PF/ESI/Gratuity calculators, enterprise case studies, competitor comparisons, implementation guides, and API documentation.',
    'https://www.masterhrms.com/resources'
  ),
};

const RESOURCE_CARDS = [
  {
    badge: 'Interactive Tool',
    title: 'India CTC & In-Hand Salary Calculator',
    description:
      'Model Basic, HRA, Special Allowance, EPF, Professional Tax, and Old vs New Income Tax Regime take-home pay instantly.',
    href: '/tools/ctc-payroll-calculator',
    cta: 'Launch CTC Calculator',
  },
  {
    badge: 'Interactive Tool',
    title: 'EPF, ESIC & Gratuity Calculator',
    description:
      'Compute employer/employee PF contributions, ESIC eligibility under ₹21,000 gross, and Payment of Gratuity Act payouts.',
    href: '/tools/pf-esi-gratuity-calculator',
    cta: 'Launch Statutory Calculator',
  },
  {
    badge: 'Desktop Utility',
    title: 'Biometric Device Manager Downloads',
    description:
      'Download official Windows and Cross-Platform builds to sync ZKTeco, eSSL, and BioTime terminals directly to MasterHRMS.',
    href: '/downloads',
    cta: 'Go to Downloads',
  },
  {
    badge: 'Verification Portal',
    title: 'Public Certificate Verification',
    description:
      'Verify authenticity of MasterHRMS-issued experience letters, relieving certificates, and training credentials by QR/ID.',
    href: '/verify-certificate',
    cta: 'Verify a Certificate',
  },
  {
    badge: 'Technical Docs',
    title: 'Product Documentation & API Reference',
    description:
      'Step-by-step setup guides for HR admins plus REST API keys, signed outbound webhooks, and PostgreSQL architecture docs.',
    href: '/docs',
    cta: 'Read Documentation',
  },
  {
    badge: 'Knowledge Base',
    title: 'Help Center & Categorized FAQs',
    description:
      'Quick troubleshooting playbooks for Payroll Runs, Sandwich Leaves, Biometric Sync, RBAC roles, and Employee Self-Service.',
    href: '/faq',
    cta: 'Browse FAQs',
  },
];

export default function ResourcesPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-16">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Resources, Tools &amp; Playbooks</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Practical India HR, Payroll &amp; Compliance resources
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[620px]">
                Interactive statutory calculators, real customer outcomes, competitor comparisons,
                biometric installers, and technical documentation — all free to explore.
              </p>
            </TextReveal>
          </div>

          {/* Tools & Guides Grid */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {RESOURCE_CARDS.map((card) => (
              <div
                key={card.href}
                className="border-stroke-1 flex flex-col justify-between rounded-[20px] border bg-white p-7"
              >
                <div className="space-y-3">
                  <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                    {card.badge}
                  </span>
                  <h2 className="text-heading-5 text-secondary">{card.title}</h2>
                  <p className="text-tagline-2 text-background-14/65">{card.description}</p>
                </div>
                <div className="pt-6">
                  <Link href={card.href}>
                    <ButtonWhite>{card.cta}</ButtonWhite>
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {/* Case Studies Anchor */}
          <div id="case-studies" className="scroll-mt-28 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <BadgePrimary>Customer Stories</BadgePrimary>
                <h2 className="text-heading-3 text-secondary">Enterprise Case Studies</h2>
              </div>
              <Link href="/customer-stories">
                <ButtonWhite>View all customer stories</ButtonWhite>
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {HRMS_CUSTOMERS.slice(0, 3).map((c) => (
                <div
                  key={c.company}
                  className="border-stroke-1 flex flex-col justify-between rounded-[20px] border bg-white p-6"
                >
                  <div className="space-y-3">
                    <span className="border-stroke-3 text-tagline-3 text-secondary inline-block rounded-full border bg-background-4 px-3 py-1">
                      {c.industry}
                    </span>
                    <h3 className="text-heading-5 text-secondary">{c.company}</h3>
                    <p className="text-tagline-2 text-primary-700 font-medium">{c.impact}</p>
                    <p className="text-tagline-2 text-background-14/65">&ldquo;{c.quote}&rdquo;</p>
                  </div>
                  <p className="text-tagline-3 text-background-14/55 mt-4 pt-3 border-t border-stroke-1">
                    {c.headcount}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Comparisons & Changelog */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-7">
              <BadgePrimary>Compare Platforms</BadgePrimary>
              <h2 className="text-heading-4 text-secondary">How MasterHRMS compares</h2>
              <p className="text-tagline-2 text-background-14/65">
                Objective side-by-side evaluations across India compliance, plant ops, CLRA, and
                modular pricing.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                {HRMS_COMPETITORS.map((comp) => (
                  <Link
                    key={comp.slug}
                    href={`/compare/${comp.slug}`}
                    className="border-stroke-1 text-tagline-2 text-secondary hover:border-secondary rounded-full border bg-background-4 px-4 py-2 transition-colors"
                  >
                    MasterHRMS vs {comp.name} →
                  </Link>
                ))}
              </div>
            </div>

            <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-7">
              <BadgePrimary>Latest Release</BadgePrimary>
              <h2 className="text-heading-4 text-secondary">{HRMS_CHANGELOG[0].version}</h2>
              <p className="text-tagline-2 text-background-14/65">
                {HRMS_CHANGELOG[0].highlights[0]}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/changelog">
                  <ButtonPrimary>Read Full Changelog</ButtonPrimary>
                </Link>
                <Link href="/blog">
                  <ButtonWhite>Browse HR Blog</ButtonWhite>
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
