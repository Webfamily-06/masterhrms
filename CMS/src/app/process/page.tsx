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
  'Implementation Process — 5 to 15 Day Enterprise Rollout | MasterHRMS',
  'See how MasterHRMS migrates employee masters, biometric devices, India statutory payroll rules, and parallel pay runs in 5 to 15 business days with zero payroll disruption.',
  'https://www.masterhrms.com/process'
);

const ROLLOUT_STAGES = [
  {
    step: '01',
    timeline: 'Days 1–3',
    title: 'Tenant Provisioning & Org Structure Blueprint',
    summary:
      'Spin up your dedicated multi-tenant workspace, map legal entities, branches, departments, reporting lines, and granular RBAC permissions.',
    deliverables: [
      'Custom subdomain or white-label domain SSL & branding setup',
      'Bulk Excel import for Employee Master, statutory UAN/ESIC/PAN & bank details',
      'Workspace RBAC permission matrix + mandatory TOTP 2FA configuration',
    ],
  },
  {
    step: '02',
    timeline: 'Days 4–7',
    title: 'India Statutory Payroll, Leave & Attendance Configuration',
    summary:
      'Configure CTC templates, India 4 Labour Codes rules, EPF/ESIC/PT/LWF slabs, Sandwich Leave calendars, rotational shifts, and biometric bridges.',
    deliverables: [
      'CTC structures, Old vs New IT regime formulas & reimbursement policies',
      'Leave types, Sandwich Rule dry-run settings & opening ledger balances',
      'MasterHRMS Device Manager connected to ZKTeco/eSSL terminals or GPS kiosks',
    ],
  },
  {
    step: '03',
    timeline: 'Days 8–12',
    title: 'Parallel Payroll Verification & Add-on Activation',
    summary:
      'Run a full side-by-side shadow payroll against your previous month’s register until every rupee of Gross, PF, ESIC, PT, TDS, and Net Pay matches 100%.',
    deliverables: [
      '100% variance reconciliation report across every employee payslip',
      'TallyPrime XML journal & Bank H2H payout format verification',
      'Targeted activation of enterprise add-ons (WhatsApp ESS, CLRA, POSH, Appraisals)',
    ],
  },
  {
    step: '04',
    timeline: 'Days 13–15',
    title: 'Employee Enablement, Go-Live & Hypercare SLA',
    summary:
      'Roll out Employee Self-Service, WhatsApp Bot, and 6-language Vernacular Worker Mode with live HR/Manager training and first-cycle hypercare.',
    deliverables: [
      'Automated credential dispatch & guided employee onboarding walkthrough',
      'Dedicated HR admin, payroll specialist, and plant supervisor training sessions',
      'Two full payroll cycles of priority implementation engineer hypercare',
    ],
  },
];

export default function ProcessPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-14">
          {/* Header */}
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Guided Rollout Methodology</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Go live in 5 to 15 business days — with zero payroll disruption
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Whether you are migrating from spreadsheets, greytHR, Keka, or Zoho, our structured
                4-stage implementation playbook verifies every statutory rupee before switchover.
              </p>
            </TextReveal>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/book-demo">
                <ButtonPrimary>Schedule Rollout Discovery</ButtonPrimary>
              </Link>
              <Link href="/services">
                <ButtonWhite>Explore Implementation Services</ButtonWhite>
              </Link>
            </div>
          </div>

          {/* Visual Preview Banner */}
          <div className="border-stroke-1 relative h-64 w-full overflow-hidden rounded-[20px] border bg-white sm:h-80">
            <Image
              src="/images/hrms/banner-process.svg"
              alt="MasterHRMS 4-Stage Guided Enterprise Implementation"
              fill
              className="object-cover"
            />
          </div>

          {/* Key Guarantee Strip */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            {[
              { value: '5–15 Days', label: 'Typical SMB to Multi-Plant Go-Live' },
              { value: '100% Match', label: 'Mandatory Parallel Payroll Reconciliation' },
              { value: 'Zero Loss', label: 'Historical Payslip & Leave Ledger Migration' },
            ].map((item) => (
              <div
                key={item.label}
                className="border-stroke-1 rounded-[20px] border bg-white p-6 text-center"
              >
                <p className="text-heading-3 text-secondary">{item.value}</p>
                <p className="text-tagline-2 text-background-14/65 mt-1">{item.label}</p>
              </div>
            ))}
          </div>

          {/* 4-Stage Timeline Cards */}
          <div className="space-y-6">
            {ROLLOUT_STAGES.map((stage, idx) => (
              <RevealAnimation key={stage.step} delay={0.08 * idx}>
                <div className="border-stroke-1 grid grid-cols-12 gap-6 rounded-[20px] border bg-white p-6 md:p-8">
                  <div className="col-span-12 space-y-3 lg:col-span-5">
                    <div className="flex items-center gap-3">
                      <span className="bg-secondary text-tagline-2 inline-flex size-10 items-center justify-center rounded-full font-medium text-white">
                        {stage.step}
                      </span>
                      <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-3 py-1 font-medium">
                        {stage.timeline}
                      </span>
                    </div>
                    <h2 className="text-heading-4 text-secondary">{stage.title}</h2>
                    <p className="text-tagline-2 text-background-14/65">{stage.summary}</p>
                  </div>

                  <div className="col-span-12 rounded-2xl bg-background-4 p-5 lg:col-span-7">
                    <p className="text-tagline-3 text-secondary/70 mb-3 font-medium uppercase tracking-wider">
                      Stage Deliverables
                    </p>
                    <ul className="space-y-3">
                      {stage.deliverables.map((del) => (
                        <li key={del} className="flex items-start gap-2.5">
                          <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-white">
                            <CheckIcon className="stroke-secondary size-3" />
                          </span>
                          <span className="text-tagline-2 text-secondary/85">{del}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </RevealAnimation>
            ))}
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
