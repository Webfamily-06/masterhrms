import { safeJsonLd } from "@/lib/safe-json-ld";
import FAQ from '@/src/components/home/faq';
import Pricing from '@/src/components/home/pricing';
import Testimonial from '@/src/components/home/testimonial';
import CTA from '@/src/components/shared/cta';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { generateMetadata } from '@/src/utils/generateMetaData';
import { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  ...generateMetadata(
    'Pricing & Enterprise Plans — MasterHRMS',
    'Transparent MasterHRMS pricing with headcount estimator, India Statutory Payroll, Biometric Sync, and modular Enterprise Add-ons.',
    'https://www.masterhrms.com/pricing'
  ),
};

const MATRIX_ROWS = [
  { group: 'Core HR & ESS', feature: 'Employee Master, Org Tree & Digital Contracts', starter: 'Included', growth: 'Included', enterprise: 'Included' },
  { group: 'Core HR & ESS', feature: 'Complete Employee Self-Service Portal', starter: 'Included', growth: 'Included', enterprise: 'Included' },
  { group: 'Core HR & ESS', feature: 'Built-In Team Chat, Calls, Todo & Gantt', starter: 'Included', growth: 'Included', enterprise: 'Included' },
  { group: 'Payroll & India Compliance', feature: 'Monthly Pay Runs, Payslips & IT Declarations', starter: 'Included', growth: 'Included', enterprise: 'Included' },
  { group: 'Payroll & India Compliance', feature: 'India Statutory Core (EPF ECR, ESIC, PT, LWF, Form 16)', starter: 'Included', growth: 'Included', enterprise: 'Included' },
  { group: 'Payroll & India Compliance', feature: 'TallyPrime XML Bridge & Bank H2H Payouts', starter: 'Add-on', growth: 'Included', enterprise: 'Included' },
  { group: 'Payroll & India Compliance', feature: 'Earned Wage Access (EWA) & Benefits/ESOP', starter: 'Add-on', growth: 'Add-on', enterprise: 'Included' },
  { group: 'Attendance & Plant Ops', feature: 'Shift Rosters, Leave Sandwich Rules & Overtime', starter: 'Included', growth: 'Included', enterprise: 'Included' },
  { group: 'Attendance & Plant Ops', feature: 'Biometric Sync (ZKTeco/eSSL) & Smart Selfie/Kiosk', starter: 'Add-on', growth: 'Included', enterprise: 'Included' },
  { group: 'Attendance & Plant Ops', feature: 'Plant Operations (Gate, Canteen, PPE) & CLRA', starter: 'Add-on', growth: 'Add-on', enterprise: 'Included' },
  { group: 'Talent & Growth', feature: 'Recruitment ATS, Career Site & Pre-boarding KYC/BGV', starter: 'Add-on', growth: 'Included', enterprise: 'Included' },
  { group: 'Talent & Growth', feature: '360° Appraisals, 9-Box, OKRs & Succession Matrix', starter: 'Add-on', growth: 'Included', enterprise: 'Included' },
  { group: 'Talent & Growth', feature: 'WhatsApp ESS Bot & 6-Language Vernacular Mode', starter: 'Add-on', growth: 'WhatsApp Incl.', enterprise: 'Both Included' },
  { group: 'Security & Governance', feature: 'Granular RBAC, TOTP 2FA & Instant Exit Revocation', starter: 'Included', growth: 'Included', enterprise: 'Included' },
  { group: 'Security & Governance', feature: 'Custom Domain, SAML SSO/SCIM, Public API & 99.9% SLA', starter: 'Subdomain', growth: 'Custom Domain', enterprise: 'Full + Dedicated SLA' },
];

const pricingJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'SoftwareApplication',
      name: 'MasterHRMS',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web, Android, iOS',
      url: 'https://www.masterhrms.com/pricing',
      offers: [
        {
          '@type': 'Offer',
          name: 'Starter Cloud',
          price: '2999',
          priceCurrency: 'INR',
          description: 'Up to 50 employees — Core HRMS, Attendance, Leave & India Statutory Payroll.',
        },
        {
          '@type': 'Offer',
          name: 'Growth Enterprise',
          price: '7999',
          priceCurrency: 'INR',
          description: 'Up to 250 employees — Full Talent ATS, Biometrics, 360 Appraisals, WhatsApp ESS & TallyPrime.',
        },
        {
          '@type': 'Offer',
          name: 'Enterprise Sovereign',
          price: '18999',
          priceCurrency: 'INR',
          description: 'Unlimited scale — All 17 Enterprise Add-ons, Plant Ops, CLRA, AI Copilot & 99.9% SLA.',
        },
      ],
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.masterhrms.com' },
        { '@type': 'ListItem', position: 2, name: 'Pricing', item: 'https://www.masterhrms.com/pricing' },
      ],
    },
  ],
};

const PricingPage = () => {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(pricingJsonLd) }}
      />
      <div className="pt-20 md:pt-8">
        <Pricing asPageHeading />
      </div>

      {/* Full Plan Comparison Matrix */}
      <section id="compare-plans" className="pt-10 md:pt-16 lg:pt-20">
        <div className="main-container space-y-8">
          <div className="space-y-3 text-center">
            <h2 className="text-secondary text-2xl font-semibold tracking-tight md:text-4xl">
              Full feature comparison across plans
            </h2>
            <p className="text-secondary/65 mx-auto max-w-[600px] text-sm md:text-base">
              Every tier includes multi-tenant PostgreSQL isolation, RBAC, and India statutory
              compliance. Add specialized enterprise modules as your workforce expands.
            </p>
          </div>

          <div className="border-stroke-1 overflow-x-auto rounded-2xl border bg-white">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="border-stroke-1 bg-background-4 border-b">
                  <th className="text-secondary px-6 py-4 text-sm font-semibold">Capability</th>
                  <th className="text-secondary px-5 py-4 text-sm font-semibold">Starter Cloud</th>
                  <th className="text-primary-700 px-5 py-4 text-sm font-semibold">Growth Enterprise</th>
                  <th className="text-secondary px-5 py-4 text-sm font-semibold">Enterprise Sovereign</th>
                </tr>
              </thead>
              <tbody>
                {MATRIX_ROWS.map((row) => (
                  <tr key={row.feature} className="border-stroke-1 border-b last:border-0">
                    <td className="px-6 py-4">
                      <span className="text-secondary/50 block text-xs">{row.group}</span>
                      <span className="text-secondary text-sm">{row.feature}</span>
                    </td>
                    <td className="text-secondary/75 px-5 py-4 text-sm">{row.starter}</td>
                    <td className="text-secondary px-5 py-4 text-sm font-medium">{row.growth}</td>
                    <td className="text-secondary/85 px-5 py-4 text-sm">{row.enterprise}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Zero-Downtime Switch + Calculators Strip */}
          <div className="border-stroke-1 grid grid-cols-1 gap-6 rounded-2xl border bg-white p-6 md:grid-cols-3 md:p-8">
            <div className="space-y-2">
              <p className="text-tagline-3 text-primary-600 font-medium uppercase">Zero-Downtime Migration</p>
              <h3 className="text-heading-6 text-secondary">Switching from spreadsheets, Keka, or greytHR?</h3>
              <p className="text-tagline-2 text-background-14/65">
                Our onboarding engineers verify a full parallel payroll cycle before you switch.
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-tagline-3 text-primary-600 font-medium uppercase">Modular Add-ons</p>
              <h3 className="text-heading-6 text-secondary">17 Enterprise Add-ons</h3>
              <p className="text-tagline-2 text-background-14/65">
                Add WhatsApp ESS, CLRA, Plant Operations, EWA, or ERP/POS anytime from App Marketplace.
              </p>
            </div>
            <div className="flex flex-col justify-center gap-3">
              <Link href="/enterprise-addons">
                <ButtonWhite className="w-full">Explore Enterprise Add-ons</ButtonWhite>
              </Link>
              <Link href="/tools/ctc-payroll-calculator">
                <ButtonWhite className="w-full">Try Free CTC &amp; Tax Calculator</ButtonWhite>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Testimonial />
      <FAQ />
      <CTA />
    </>
  );
};

export default PricingPage;
