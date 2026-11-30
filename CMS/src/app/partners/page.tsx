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
  'Partner & Reseller Program — CA Firms, Payroll Consultants & Integrators | MasterHRMS',
  'Partner with MasterHRMS to deliver multi-tenant India HRMS, statutory payroll, biometric sync, and white-label workspaces to your clients with recurring partner margins.',
  'https://www.masterhrms.com/partners'
);

const PARTNER_TRACKS = [
  {
    badge: 'Track 01',
    title: 'Chartered Accountants & Payroll Bureaus',
    summary:
      'Manage dozens of client organizations from isolated tenant workspaces with automated EPF ECR, ESIC, PT, TDS Form 24Q/16, TallyPrime XML, and Labour Code registers.',
    perks: [
      'Centralized multi-client switching with zero cross-client data bleed',
      'Recurring revenue share across core subscriptions & enterprise add-ons',
      'Priority statutory update alerts & dedicated implementation engineers',
    ],
  },
  {
    badge: 'Track 02',
    title: 'Biometric Hardware & IT System Integrators',
    summary:
      'Bundle MasterHRMS cloud attendance and payroll with ZKTeco and eSSL hardware deployments using our official Windows & Cross-Platform Device Manager.',
    perks: [
      'Zero third-party biometric middleware licensing costs',
      'Co-branded plant rollout kits (Gate Pass, Canteen, PPE, Kiosk)',
      'Joint presales engineering support for multi-plant tenders',
    ],
  },
  {
    badge: 'Track 03',
    title: 'HR Consultants & White-Label Resellers',
    summary:
      'Deliver modern HR transformation—OKRs, 360° appraisals, POSH/ICC compliance, CLRA, and pre-boarding KYC—backed by custom tenant subdomains.',
    perks: [
      'Custom client branding, domain SSL & modular add-on packaging',
      'Partner sandbox environment pre-loaded with demo datasets',
      'Flexible referral or managed-service billing tiers',
    ],
  },
];

export default function PartnersPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-14">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>MasterHRMS Partner Ecosystem</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Grow recurring revenue with India’s most complete multi-tenant HRMS
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Built for Chartered Accountants, payroll service bureaus, biometric dealers, and HR
                advisory firms deploying modern workforce platforms across India and global teams.
              </p>
            </TextReveal>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link href="/contact">
                <ButtonPrimary>Apply to Become a Partner</ButtonPrimary>
              </Link>
              <Link href="/book-demo">
                <ButtonWhite>Request Partner Sandbox</ButtonWhite>
              </Link>
            </div>
          </div>

          <div className="border-stroke-1 relative h-64 w-full overflow-hidden rounded-[20px] border bg-white sm:h-80">
            <Image
              src="/images/hrms/banner-partners.svg"
              alt="MasterHRMS Partner & Reseller Ecosystem"
              fill
              className="object-cover"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {PARTNER_TRACKS.map((track, idx) => (
              <RevealAnimation key={track.title} delay={0.08 * idx}>
                <div className="border-stroke-1 flex h-full flex-col justify-between rounded-[20px] border bg-white p-7">
                  <div className="space-y-4">
                    <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                      {track.badge}
                    </span>
                    <h2 className="text-heading-5 text-secondary">{track.title}</h2>
                    <p className="text-tagline-2 text-background-14/65">{track.summary}</p>
                    <ul className="space-y-2.5 pt-2">
                      {track.perks.map((perk) => (
                        <li key={perk} className="flex items-start gap-2.5">
                          <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background-4">
                            <CheckIcon className="stroke-secondary size-3" />
                          </span>
                          <span className="text-tagline-3 text-secondary/85">{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </RevealAnimation>
            ))}
          </div>

          <div className="border-stroke-1 flex flex-col items-center justify-between gap-6 rounded-[20px] border bg-white p-8 md:flex-row">
            <div className="space-y-2">
              <h3 className="text-heading-4 text-secondary">
                Ready to onboard your first 5 or 50 client tenants?
              </h3>
              <p className="text-tagline-2 text-background-14/65">
                Get partner margin schedules, white-label onboarding guides, and dedicated presales
                access.
              </p>
            </div>
            <Link href="/contact" className="shrink-0">
              <ButtonPrimary>Connect with Partner Team</ButtonPrimary>
            </Link>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
