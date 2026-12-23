import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { Check } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

const PROCESS_STEPS = [
  {
    step: '01',
    title: 'Configure Workspace & Org Tree',
    description:
      'Launch your branded subdomain with branches, departments, designations, RBAC roles, and India statutory templates pre-seeded.',
    image: '/images/product/onboarding-company-setup.png',
    imageAlt: 'MasterHRMS guided tenant workspace setup',
    points: [
      'Multi-branch shift rosters, leave rules & holiday calendars',
      'Granular Workspace Admin, HR Manager & Employee RBAC',
    ],
  },
  {
    step: '02',
    title: 'Import Employees & Sync Biometrics',
    description:
      'Bulk-import employee master records, salary structures, and leave balances while connecting ZKTeco and eSSL terminals.',
    image: '/images/product/mobile-core-tabs.png',
    imageAlt: 'MasterHRMS employee mobile attendance and sync',
    points: [
      'Validated bulk import with KYC & document verification',
      'Biometric terminals, mobile GPS selfie & kiosk punches',
    ],
  },
  {
    step: '03',
    title: 'Verify Parallel Payroll & Compliance',
    description:
      'Run a dry-run payroll comparing EPF, ESIC, PT, TDS, overtime, and LOP outputs line-by-line before payday.',
    image: '/images/product/enterprise-auth-portal.png',
    imageAlt: 'MasterHRMS enterprise command suite security portal',
    points: [
      'Validated ECR, ESIC, Form 24Q & Labour Code registers',
      'Bank H2H transfer sheets & TallyPrime XML exports',
    ],
  },
  {
    step: '04',
    title: 'Go Live & Activate Enterprise Add-ons',
    description:
      'Roll out Employee Self-Service, WhatsApp Bot, and 6-language Worker Mode — expanding modularly as you scale.',
    image: '/images/product/mobile-ess-modules.png',
    imageAlt: 'MasterHRMS ESS mobile self-service modules',
    points: [
      'Instant ESS & WhatsApp payslip downloads with zero training',
      'Activate Appraisals, CLRA, POSH, EWA or Plant Ops anytime',
    ],
  },
];

const Process = () => {
  return (
    <section className="py-24 lg:py-32">
      <div className="main-container">
        <div className="space-y-14 lg:space-y-16">
          <div className="grid grid-cols-12 items-end gap-8">
            <div className="col-span-12 space-y-5 lg:col-span-6">
              <RevealAnimation duration={0.7} delay={0.08}>
                <BadgePrimary>Implementation</BadgePrimary>
              </RevealAnimation>
              <TextReveal delay={0.14}>
                <h2>From spreadsheets to live payroll — in 4 guided steps</h2>
              </TextReveal>
            </div>
            <div className="col-span-12 space-y-6 lg:col-span-6">
              <TextReveal delay={0.2}>
                <p className="text-base leading-relaxed text-slate-600">
                  Go live in days, not months, with zero-downtime data migration, parallel payroll
                  verification, and dedicated HR implementation engineers.
                </p>
              </TextReveal>
              <RevealAnimation duration={0.7} delay={0.26}>
                <Link href="/process">
                  <ButtonWhite>See implementation process</ButtonWhite>
                </Link>
              </RevealAnimation>
            </div>
          </div>

          {/* Real-Work 2×2 Grid Aligned to the 12-Column Master Grid (Zero Stock Photos) */}
          <div className="grid grid-cols-12 gap-6 lg:gap-8">
            {PROCESS_STEPS.map((item, idx) => (
              <RevealAnimation
                key={item.step}
                duration={0.7}
                delay={0.08 * (idx + 1)}
                offset={24}
                className="col-span-12 md:col-span-6"
              >
                <div className="border-stroke-1 flex h-full flex-col justify-between gap-6 rounded-2xl border bg-white p-6 lg:p-8">
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="border-stroke-1 rounded-full border bg-[#FAFBFD] px-3 py-1 text-sm font-semibold text-slate-900 tabular-nums">
                        Step {item.step}
                      </span>
                    </div>

                    <figure className="border-stroke-1 relative h-[220px] w-full overflow-hidden rounded-xl border bg-[#FAFBFD]">
                      <Image
                        src={item.image}
                        alt={item.imageAlt}
                        fill
                        sizes="(max-width: 768px) 100vw, 48vw"
                        className={
                          item.image.includes('mobile-')
                            ? 'object-contain p-3'
                            : 'object-cover object-top'
                        }
                      />
                    </figure>

                    <div className="space-y-2">
                      <h3>{item.title}</h3>
                      <p className="text-sm leading-relaxed text-slate-600">{item.description}</p>
                    </div>
                  </div>

                  <ul className="border-stroke-1 space-y-2.5 border-t pt-5">
                    {item.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <Check className="text-primary-600 mt-0.5 size-4 shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </RevealAnimation>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default Process;
