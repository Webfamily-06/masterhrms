'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';

interface GuideArticle {
  id: string;
  category: string;
  readTime: string;
  title: string;
  summary: string;
  icon: string;
  steps: string[];
  actionHref: string;
  actionLabel: string;
}

const DOC_CATEGORIES = [
  'All Guides',
  'Getting Started',
  'Core HR & Lifecycle',
  'India Payroll & Compliance',
  'Attendance & Biometrics',
  'Employee Self-Service',
  'Security & Integrations',
] as const;

const PUBLIC_GUIDES: GuideArticle[] = [
  {
    id: 'workspace-quickstart',
    category: 'Getting Started',
    readTime: '4 min read',
    title: 'Launch Your Company Workspace in 15 Minutes',
    summary:
      'Set up your custom workspace branding, branches, departments, designations, and initial HR admin roles.',
    icon: '/addons-icons/Planning.png',
    steps: [
      'Create your MasterHRMS account and verify your work email to provision an isolated company workspace.',
      'Upload your company logo, statutory registrations (GSTIN, EPF, ESIC, TAN), and office/plant locations.',
      'Import employees individually or via Bulk Excel Upload — login credentials and welcome emails dispatch automatically.',
      'Assign role permissions so HR, Payroll, Managers, and Employees only see data relevant to their role.',
    ],
    actionHref: '/process',
    actionLabel: 'View 5–15 Day Rollout Plan',
  },
  {
    id: 'employee-onboarding',
    category: 'Core HR & Lifecycle',
    readTime: '5 min read',
    title: 'Digital Onboarding, Contracts & Verifiable Certificates',
    summary:
      'Automate 5-step employee onboarding, offer/appointment letters, company asset allocation, and QR-verified certificates.',
    icon: '/addons-icons/ContractTemplate.png',
    steps: [
      'Send new hires a pre-boarding link to upload KYC documents (PAN, Aadhaar, UAN, Bank details) before day one.',
      'Generate branded offer letters, Fixed-Term Employment (FTE) letters, and digital policy acknowledgements.',
      'Allocate laptops, ID cards, or safety gear with QR-tagged handover logs and automated exit clearance checklists.',
      'Issue tamper-evident experience, relieving, and training certificates verifiable online by third parties.',
    ],
    actionHref: '/modules/core-hr',
    actionLabel: 'Explore Core HR',
  },
  {
    id: 'india-payroll-run',
    category: 'India Payroll & Compliance',
    readTime: '6 min read',
    title: 'Running Error-Free Monthly India Payroll & Statutory Filings',
    summary:
      'Lock verified attendance, run Old vs New Income Tax calculations, generate EPF ECR/ESIC/PT/Form 16, and export bank payout files.',
    icon: '/addons-icons/DoubleEntryAccounting.png',
    steps: [
      'Configure CTC salary templates (Basic, HRA, Special Allowance, Overtime, Reimbursements, and Deductions).',
      'Review auto-synced attendance days, approved leaves, Sandwich Rules, LOP, and arrears inside the pre-run checklist.',
      'Finalize the monthly pay run to publish branded PDF payslips directly to the Employee Self-Service portal and WhatsApp.',
      'Download ready-to-upload EPF ECR text files, ESIC contribution sheets, Bank H2H transfer files, and TallyPrime XML vouchers.',
    ],
    actionHref: '/tools/ctc-payroll-calculator',
    actionLabel: 'Try Free CTC Calculator',
  },
  {
    id: 'biometric-kiosk-setup',
    category: 'Attendance & Biometrics',
    readTime: '5 min read',
    title: 'Connecting ZKTeco / eSSL Biometrics & Shop-Floor Kiosks',
    summary:
      'Sync existing office and factory biometric terminals in minutes or launch zero-hardware GPS selfie and tablet kiosk check-ins.',
    icon: '/addons-icons/BiometricAttendance.png',
    steps: [
      'Download the official MasterHRMS Device Manager (Windows or Cross-Platform) from our Downloads Hub.',
      'Generate a branch-scoped sync token inside Workspace Settings and paste it into the Device Manager setup.',
      'Map biometric device user IDs to Employee IDs — punches automatically de-duplicate and flow into live shift rosters.',
      'For remote or multi-outlet teams, enable geo-fenced selfie check-in or shared shop-floor tablet kiosk mode.',
    ],
    actionHref: '/downloads',
    actionLabel: 'Open Downloads Hub',
  },
  {
    id: 'leave-sandwich-rules',
    category: 'Attendance & Biometrics',
    readTime: '4 min read',
    title: 'Configuring Leave Policies, Holiday Calendars & Sandwich Rules',
    summary:
      'Eliminate manual leave tracking with accrual cycles, branch holiday calendars, real-time Sandwich Rule previews, and an audit-proof balance ledger.',
    icon: '/addons-icons/Rotas.png',
    steps: [
      'Define Casual, Sick, Earned, Maternity/Paternity, and Comp-Off policies with monthly/quarterly accrual caps.',
      'Enable Sandwich Rule checks so employees immediately see intervening weekend/holiday debit counts before applying.',
      'Track every credit, approval, cancellation, and year-end encashment inside an immutable leave ledger synced to payroll.',
    ],
    actionHref: '/modules/leave-management',
    actionLabel: 'Explore Leave Management',
  },
  {
    id: 'ess-whatsapp-vernacular',
    category: 'Employee Self-Service',
    readTime: '4 min read',
    title: 'Rolling Out Employee Self-Service, WhatsApp Bot & 6-Language Mode',
    summary:
      'Empower desk and shop-floor employees to fetch payslips, check leave balances, and submit claims without emailing HR.',
    icon: '/addons-icons/WhatsAppChat.png',
    steps: [
      'Activate the Employee Self-Service portal for payslips, Form 16, tax proof uploads, shift schedules, and HR helpdesk tickets.',
      'Connect WhatsApp Business Cloud so workers can type a quick message to download PDF payslips or apply for leave.',
      'Switch on Blue-Collar Vernacular Worker Mode for Hindi, Tamil, Telugu, Kannada, Marathi, and Bengali interfaces.',
    ],
    actionHref: '/modules/employee-self-service',
    actionLabel: 'Explore Employee Self-Service',
  },
  {
    id: 'security-sso-webhooks',
    category: 'Security & Integrations',
    readTime: '5 min read',
    title: 'Enterprise Security, SAML SSO, TallyPrime & Outbound Webhooks',
    summary:
      'Harden access with mandatory 2FA, instant offboarding session revocation, SAML SSO, and real-time accounting/ERP connectors.',
    icon: '/addons-icons/Webhook.png',
    steps: [
      'Enforce TOTP Two-Factor Authentication and deny-by-default Role-Based Access Control across HR and Payroll admins.',
      'Connect Google Workspace or Microsoft 365 via SAML 2.0 / OIDC SSO and automate provisioning via SCIM.',
      'Configure TallyPrime XML payroll voucher exports, Bank H2H salary files, and signed event webhooks from Workspace Settings.',
    ],
    actionHref: '/security',
    actionLabel: 'Visit Security & Trust Center',
  },
];

export default function PublicDocumentationPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All Guides');
  const [search, setSearch] = useState('');
  const [activeGuideId, setActiveGuideId] = useState<string>(PUBLIC_GUIDES[0].id);

  const filteredGuides = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PUBLIC_GUIDES.filter((g) => {
      const catOk = selectedCategory === 'All Guides' || g.category === selectedCategory;
      const qOk =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.steps.some((s) => s.toLowerCase().includes(q));
      return catOk && qOk;
    });
  }, [selectedCategory, search]);

  const activeGuide =
    filteredGuides.find((g) => g.id === activeGuideId) || filteredGuides[0] || PUBLIC_GUIDES[0];

  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          {/* Breadcrumbs */}
          <nav
            aria-label="Breadcrumb"
            className="text-tagline-3 text-secondary/60 flex items-center justify-center gap-2"
          >
            <Link href="/" className="hover:text-secondary">
              Home
            </Link>
            <span>/</span>
            <Link href="/resources" className="hover:text-secondary">
              Resources
            </Link>
            <span>/</span>
            <span className="text-secondary">Product Documentation</span>
          </nav>

          {/* Hero */}
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Customer Documentation &amp; Playbooks</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                MasterHRMS Product Guides &amp; Implementation Docs
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Step-by-step customer documentation for HR leaders, payroll managers, plant
                supervisors, and IT administrators setting up and scaling MasterHRMS.
              </p>
            </TextReveal>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link href="/book-demo">
                <ButtonPrimary>Request Guided Onboarding</ButtonPrimary>
              </Link>
              <Link href="/help-center">
                <ButtonWhite>Visit Help Center</ButtonWhite>
              </Link>
            </div>
          </div>

          {/* Search & Category Filter */}
          <div className="border-stroke-1 flex flex-col items-center justify-between gap-4 rounded-[20px] border bg-white p-4 lg:flex-row">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {DOC_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    'text-tagline-3 cursor-pointer rounded-full border px-3.5 py-1.5 transition-colors',
                    selectedCategory === cat
                      ? 'border-secondary bg-secondary text-white'
                      : 'border-stroke-1 text-secondary/75 hover:border-secondary/40 bg-background-4'
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search payroll, biometric, leave, SSO..."
              aria-label="Search documentation guides"
              className="border-stroke-1 text-tagline-2 text-secondary placeholder:text-secondary/50 w-full rounded-full border bg-background-4 px-4 py-2 focus:border-secondary/60 focus:outline-none lg:w-72"
            />
          </div>

          {/* Interactive 2-Column Guide Reader */}
          <div className="grid grid-cols-12 items-start gap-6">
            {/* Left Guide List */}
            <div className="col-span-12 space-y-3 lg:col-span-5">
              {filteredGuides.length > 0 ? (
                filteredGuides.map((guide) => {
                  const selected = activeGuide?.id === guide.id;
                  return (
                    <button
                      key={guide.id}
                      type="button"
                      onClick={() => setActiveGuideId(guide.id)}
                      className={cn(
                        'flex w-full cursor-pointer items-start gap-3.5 rounded-[20px] border p-5 text-left transition-all',
                        selected
                          ? 'border-secondary bg-secondary text-white'
                          : 'border-stroke-1 hover:border-secondary/40 bg-white text-secondary'
                      )}
                    >
                      <Image
                        src={guide.icon}
                        alt={guide.title}
                        width={40}
                        height={40}
                        className="size-10 shrink-0 rounded-xl bg-white object-contain p-1.5"
                      />
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              'text-tagline-3 font-medium',
                              selected ? 'text-white/75' : 'text-primary-700'
                            )}
                          >
                            {guide.category}
                          </span>
                          <span
                            className={cn(
                              'text-tagline-3',
                              selected ? 'text-white/60' : 'text-secondary/50'
                            )}
                          >
                            · {guide.readTime}
                          </span>
                        </div>
                        <p className="text-tagline-1 font-medium leading-snug">{guide.title}</p>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="border-stroke-1 rounded-[20px] border bg-white p-8 text-center">
                  <p className="text-heading-6 text-secondary">No matching guides found.</p>
                  <p className="text-tagline-2 text-background-14/65 mt-1">
                    Try another keyword or contact our onboarding specialists.
                  </p>
                </div>
              )}
            </div>

            {/* Right Active Playbook Detail */}
            {activeGuide && (
              <article className="border-stroke-1 col-span-12 space-y-6 rounded-[20px] border bg-white p-7 md:p-9 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Image
                      src={activeGuide.icon}
                      alt={activeGuide.title}
                      width={48}
                      height={48}
                      className="border-stroke-1 size-12 rounded-2xl border bg-background-4 object-contain p-2"
                    />
                    <div>
                      <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-3 py-0.5 font-medium">
                        {activeGuide.category}
                      </span>
                      <p className="text-tagline-3 text-secondary/60 mt-1">
                        {activeGuide.readTime}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <h2 className="text-heading-3 text-secondary">{activeGuide.title}</h2>
                  <p className="text-tagline-1 text-background-14/70">{activeGuide.summary}</p>
                </div>

                <div className="space-y-3 rounded-2xl bg-background-4 p-6">
                  <p className="text-tagline-3 text-secondary/70 font-medium uppercase tracking-wider">
                    Step-by-Step Setup Checklist
                  </p>
                  <ol className="space-y-3.5">
                    {activeGuide.steps.map((step, i) => (
                      <li key={step} className="flex items-start gap-3">
                        <span className="bg-secondary mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white">
                          {i + 1}
                        </span>
                        <span className="text-tagline-2 text-secondary/85 leading-relaxed">
                          {step}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="border-stroke-1 flex flex-wrap items-center justify-between gap-3 border-t pt-5">
                  <span className="text-tagline-3 text-secondary/70 flex items-center gap-1.5">
                    <CheckIcon className="stroke-secondary size-4" />
                    Included with Guided Implementation Support
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    <Link href={activeGuide.actionHref}>
                      <ButtonPrimary>{activeGuide.actionLabel}</ButtonPrimary>
                    </Link>
                    <Link href="/contact">
                      <ButtonWhite>Ask an Expert</ButtonWhite>
                    </Link>
                  </div>
                </div>
              </article>
            )}
          </div>

          {/* Quick Resource Links */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                title: 'Biometric Device Manager',
                desc: 'Download official Windows & Cross-Platform installers for ZKTeco and eSSL hardware.',
                href: '/downloads',
                cta: 'Go to Downloads →',
              },
              {
                title: 'Free India Payroll Calculators',
                desc: 'Estimate monthly take-home salary, Old vs New tax, EPF, ESIC, and Gratuity instantly.',
                href: '/tools',
                cta: 'Open Calculators →',
              },
              {
                title: 'Security & DPDP Trust Center',
                desc: 'Review multi-tenant isolation, RBAC, 2FA, 99.9% SLA, and legal compliance documents.',
                href: '/security',
                cta: 'Explore Trust Center →',
              },
            ].map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="border-stroke-1 hover:border-secondary/40 space-y-2 rounded-[20px] border bg-white p-6 transition-colors"
              >
                <h3 className="text-heading-6 text-secondary">{card.title}</h3>
                <p className="text-tagline-3 text-background-14/65">{card.desc}</p>
                <p className="text-tagline-3 text-primary-600 pt-2 font-medium">{card.cta}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
