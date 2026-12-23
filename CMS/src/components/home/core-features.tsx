import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import {
  BiometricPlantArtifact,
  EnterpriseSecurityArtifact,
  StatutoryCoreArtifact,
  WhatsappVernacularArtifact,
} from '@/src/components/home/real-product-showcase';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { Check } from 'lucide-react';
import Link from 'next/link';

const DIFFERENTIATORS = [
  {
    colSpan: 'lg:col-span-5',
    title: 'India Statutory Core',
    description:
      'EPF ECR, ESIC, PT, LWF, Form 16, POSH/ICC, CLRA registers, and FTE appointment letters ready out of the box.',
    Artifact: StatutoryCoreArtifact,
  },
  {
    colSpan: 'lg:col-span-7',
    title: 'Biometric, Kiosk & Plant Operations',
    description:
      'Unify ZKTeco and eSSL terminals, GPS selfie check-ins, rotational shift rosters, gate passes, and canteen subsidies.',
    Artifact: BiometricPlantArtifact,
  },
  {
    colSpan: 'lg:col-span-7',
    title: 'WhatsApp ESS & 6-Language Worker Mode',
    description:
      'Deliver instant payslips and leave approvals on WhatsApp alongside vernacular ESS in Hindi, Tamil, Telugu, Kannada, Marathi, and Bengali.',
    Artifact: WhatsappVernacularArtifact,
  },
  {
    colSpan: 'lg:col-span-5',
    title: 'Multi-Tenant RBAC & Enterprise Security',
    description:
      'Strict tenant isolation, custom subdomains, TOTP 2FA, instant exit session revocation, and bank-grade audit logging.',
    Artifact: EnterpriseSecurityArtifact,
  },
];

const CoreFeatures = () => {
  return (
    <section className="py-24 lg:py-32">
      <div className="main-container">
        <div className="space-y-14 lg:space-y-16">
          <div className="space-y-7 text-center">
            <RevealAnimation duration={0.7} delay={0.08}>
              <BadgePrimary>Enterprise Differentiators</BadgePrimary>
            </RevealAnimation>

            <div className="space-y-4">
              <TextReveal delay={0.14}>
                <h2 className="mx-auto max-w-[740px]">
                  Engineered for India compliance &amp; frontline scale
                </h2>
              </TextReveal>
              <TextReveal delay={0.2}>
                <p className="mx-auto max-w-[580px] text-base text-slate-600">
                  Go beyond basic HR records with India 4 Labour Codes, biometric kiosks, WhatsApp
                  ESS, vernacular regional screens, and bank-grade multi-tenant security.
                </p>
              </TextReveal>
            </div>

            <RevealAnimation duration={0.7} delay={0.24}>
              <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-medium text-slate-700">
                {[
                  'India Statutory Compliance',
                  'Modular Enterprise Add-ons',
                  'Zero Per-Module Lock-In',
                ].map((item) => (
                  <li key={item} className="inline-flex items-center gap-2">
                    <Check className="text-primary-600 size-4 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </RevealAnimation>

            <RevealAnimation duration={0.7} delay={0.28} className="flex justify-center pt-1">
              <Link href="/enterprise-addons">
                <ButtonWhite>Explore Enterprise Add-ons</ButtonWhite>
              </Link>
            </RevealAnimation>
          </div>

          {/* 12-Column Symmetric Bento Grid with Real Product UI Artifacts (Zero Template SVGs) */}
          <div className="grid grid-cols-12 gap-6 lg:gap-8">
            {DIFFERENTIATORS.map((card, idx) => {
              const Artifact = card.Artifact;
              return (
                <RevealAnimation
                  key={card.title}
                  duration={0.7}
                  delay={0.08 * (idx + 1)}
                  offset={24}
                  className={`col-span-12 md:col-span-6 ${card.colSpan}`}
                >
                  <div className="border-stroke-1 flex h-full flex-col justify-between gap-6 rounded-2xl border bg-white p-6 lg:p-8">
                    <div className="min-h-[260px] flex-1">
                      <Artifact />
                    </div>
                    <div className="space-y-2">
                      <h3>{card.title}</h3>
                      <p className="text-sm leading-relaxed text-slate-600">{card.description}</p>
                    </div>
                  </div>
                </RevealAnimation>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default CoreFeatures;
