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
  'Security, Privacy & Trust Center — MasterHRMS',
  'Enterprise multi-tenant isolation, deny-by-default RBAC, TOTP 2FA, instant exit session revocation, DPDP Act 2023 readiness, and verified high-concurrency resilience.',
  'https://www.masterhrms.com/security'
);

const SECURITY_PILLARS = [
  {
    badge: '01 · Data Isolation',
    title: 'Strict Multi-Tenant PostgreSQL Isolation',
    summary:
      'Every workspace request is bound to an authenticated tenant context — enforcing hard logical isolation across employee records, payslips, documents, API keys, and webhooks.',
    controls: [
      'Strict company-level data isolation enforced across every HR, Payroll, and Employee Self-Service workflow',
      'Zero cross-tenant IDOR leakage verified via automated negative security suites',
      'Dedicated tenant object-storage prefixes for payslips, KYC proofs, and contracts',
    ],
  },
  {
    badge: '02 · Access Control',
    title: 'Deny-by-Default RBAC, 2FA & Instant Exit Revocation',
    summary:
      'Sensitive HR, payroll, and POSH records are locked behind granular module permissions, mandatory TOTP 2FA support, and immediate offboarding session kill-switches.',
    controls: [
      'Strict boundary separating HR Admin, Manager, Finance, and Employee Self-Service access',
      'Instant active-session revocation across all web and mobile devices the moment an employee exits',
      'Enterprise SAML 2.0 SSO & automated SCIM user provisioning via the Enterprise Integrations Hub',
    ],
  },
  {
    badge: '03 · Resilience & Anti-Abuse',
    title: '1,000+ Concurrent Shift-Start Login Resilience',
    summary:
      'Engineered to absorb morning shift-start login bursts behind shared corporate NAT IPs while deflecting brute-force bots and partial-batch failure edge cases.',
    controls: [
      'Multi-threaded password verification worker pool verified at 1,000 concurrent logins',
      'Cloudflare Turnstile anti-bot protection + smart per-account lockout controls',
      'Resilient, self-healing background queues ensuring zero dropped payslips, alerts, or payroll jobs',
    ],
  },
  {
    badge: '04 · Compliance & Auditability',
    title: 'India DPDP Act 2023, Encryption & Audit Trails',
    summary:
      'End-to-end cryptographic safeguards and immutable activity trails built for RBI/SEBI-regulated enterprises, statutory auditors, and DPDP compliance officers.',
    controls: [
      'TLS 1.2+/1.3 in transit and AES-256 encryption for backups & archived documents',
      'Immutable before/after audit logs on salary edits, payroll locks, and RBAC changes',
      'Confidential POSH/ICC case isolation and verifiable QR certificate authenticity',
    ],
  },
];

export default function SecurityTrustCenterPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-14">
          {/* Header */}
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Security &amp; Trust Center</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Enterprise-grade security built for payroll, PII, and multi-tenant scale
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                MasterHRMS protects sensitive salaries, biometric logs, statutory filings, and
                employee identities with defense-in-depth architecture tested under real-world
                stress.
              </p>
            </TextReveal>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/legal/dpa">
                <ButtonPrimary>Review Data Processing Addendum</ButtonPrimary>
              </Link>
              <Link href="/legal/gdpr-dpdp">
                <ButtonWhite>DPDP Act &amp; GDPR Overview</ButtonWhite>
              </Link>
            </div>
          </div>

          {/* Visual Trust Architecture Banner */}
          <div className="border-stroke-1 relative h-64 w-full overflow-hidden rounded-[20px] border bg-white sm:h-80">
            <Image
              src="/images/hrms/banner-security.svg"
              alt="MasterHRMS Enterprise Security & Multi-Tenant Isolation"
              fill
              className="object-cover"
            />
          </div>

          {/* Trust Metrics Bar */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { value: '99.9%', label: 'Enterprise Uptime SLA' },
              { value: '0ms', label: 'Session Revocation Delay on Exit' },
              { value: '1,000+', label: 'Verified Concurrent NAT Logins' },
              { value: 'DPDP', label: 'India 2023 & 4 Labour Codes Ready' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="border-stroke-1 rounded-[20px] border bg-white p-6 text-center"
              >
                <p className="text-heading-3 text-secondary">{stat.value}</p>
                <p className="text-tagline-3 text-background-14/65 mt-1">{stat.label}</p>
              </div>
            ))}
          </div>

          {/* 4 Security Pillars */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {SECURITY_PILLARS.map((pillar, idx) => (
              <RevealAnimation key={pillar.title} delay={0.08 * idx}>
                <div className="border-stroke-1 h-full space-y-4 rounded-[20px] border bg-white p-7 md:p-8">
                  <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                    {pillar.badge}
                  </span>
                  <h2 className="text-heading-4 text-secondary">{pillar.title}</h2>
                  <p className="text-tagline-2 text-background-14/65">{pillar.summary}</p>
                  <ul className="space-y-2.5 pt-2">
                    {pillar.controls.map((control) => (
                      <li key={control} className="flex items-start gap-2.5">
                        <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background-4">
                          <CheckIcon className="stroke-secondary size-3" />
                        </span>
                        <span className="text-tagline-2 text-secondary/85">{control}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </RevealAnimation>
            ))}
          </div>

          {/* Compliance Docs & Responsible Disclosure */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-7">
              <BadgePrimary>Governance Documentation</BadgePrimary>
              <h3 className="text-heading-4 text-secondary">Vendor Review &amp; Legal Pack</h3>
              <p className="text-tagline-2 text-background-14/65">
                Accelerate your InfoSec and procurement review with direct access to our published
                compliance documents.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <Link href="/legal/privacy-policy">
                  <ButtonWhite>Privacy Policy</ButtonWhite>
                </Link>
                <Link href="/legal/dpa">
                  <ButtonWhite>DPA</ButtonWhite>
                </Link>
                <Link href="/legal/sla">
                  <ButtonWhite>99.9% SLA</ButtonWhite>
                </Link>
                <Link href="/legal/subprocessors">
                  <ButtonWhite>Sub-Processors</ButtonWhite>
                </Link>
                <Link href="/legal/grievance-compliance">
                  <ButtonWhite>Grievance Officer</ButtonWhite>
                </Link>
              </div>
            </div>

            <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-7">
              <BadgePrimary>Responsible Disclosure</BadgePrimary>
              <h3 className="text-heading-4 text-secondary">Report a Security Vulnerability</h3>
              <p className="text-tagline-2 text-background-14/65">
                We partner with security researchers to keep every customer tenant safe. If you
                identify a potential security issue, please email our InfoSec engineering team
                directly with reproduction details.
              </p>
              <div className="rounded-xl bg-background-4 p-4">
                <p className="text-tagline-2 text-secondary font-medium">
                  Security Desk:{' '}
                  <a
                    href="mailto:security@masterhrms.com"
                    className="text-primary-600 hover:underline"
                  >
                    security@masterhrms.com
                  </a>
                </p>
                <p className="text-tagline-3 text-background-14/65 mt-1">
                  Target triage acknowledgement within 24 hours · Coordinated disclosure policy.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
