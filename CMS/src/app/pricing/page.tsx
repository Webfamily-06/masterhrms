import FAQ from '@/src/components/home/faq';
import Pricing from '@/src/components/home/pricing';
import Testimonial from '@/src/components/home/testimonial';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pricingJsonLd) }}
      />
      <div className="pt-20">
        <Pricing asPageHeading />
      </div>

      {/* Full Plan Comparison Matrix */}
      <section className="pt-20 md:pt-25 lg:pt-32">
        <div className="main-container space-y-10">
          <div className="space-y-4 text-center">
            <BadgePrimary>Compare Plans</BadgePrimary>
            <h2>Full feature comparison across plans</h2>
            <p className="text-background-14/60 mx-auto max-w-[600px]">
              Every tier includes strict multi-tenant PostgreSQL isolation, RBAC, and India Statutory
              statutory compliance — unlock specialized add-ons as you expand.
            </p>
          </div>

          <RevealAnimation delay={0.15}>
            <div className="border-stroke-1 overflow-x-auto rounded-[20px] border bg-white">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-stroke-1 border-b bg-background-4">
                    <th className="text-tagline-2 text-secondary px-6 py-4 font-medium">Capability</th>
                    <th className="text-tagline-2 text-secondary px-5 py-4 font-medium">Starter Cloud</th>
                    <th className="text-tagline-2 text-primary-700 px-5 py-4 font-medium">Growth Enterprise</th>
                    <th className="text-tagline-2 text-secondary px-5 py-4 font-medium">Enterprise Sovereign</th>
                  </tr>
                </thead>
                <tbody>
                  {MATRIX_ROWS.map((row) => (
                    <tr key={row.feature} className="border-stroke-1 border-b last:border-0">
                      <td className="px-6 py-4">
                        <span className="text-tagline-3 text-background-14/50 block">{row.group}</span>
                        <span className="text-tagline-2 text-secondary">{row.feature}</span>
                      </td>
                      <td className="text-tagline-2 text-secondary/75 px-5 py-4">{row.starter}</td>
                      <td className="text-tagline-2 text-secondary px-5 py-4 font-medium">{row.growth}</td>
                      <td className="text-tagline-2 text-secondary/85 px-5 py-4">{row.enterprise}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </RevealAnimation>

          {/* Zero-Downtime Switch + Calculators Strip */}
          <div className="border-stroke-1 grid grid-cols-1 gap-6 rounded-[20px] border bg-white p-6 md:grid-cols-3 md:p-8">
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
