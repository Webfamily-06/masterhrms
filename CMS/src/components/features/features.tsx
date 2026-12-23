import avatarImgOne from '@/public/images/product/enterprise-auth-portal.png';
import avatarImgTwo from '@/public/images/product/mobile-core-tabs.png';
import featureImgOne from '@/public/images/product/onboarding-company-setup.png';
import featureImgTwo from '@/public/images/product/mobile-ess-modules.png';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import Image from 'next/image';

const featureCards = [
  {
    type: 'image' as const,
    src: featureImgOne,
    alt: 'MasterHRMS Core HR and Payroll Workspace',
  },
  {
    type: 'card' as const,
    variant: 'white' as const,
    title: 'India Statutory Payroll',
    description:
      'Automate monthly pay runs, EPF ECR, ESIC, PT, LWF, Old vs New Tax Regime TDS, Form 16, and Labour Code registers.',
  },
  {
    type: 'image' as const,
    src: avatarImgTwo,
    alt: 'MasterHRMS HR Operations Leader',
  },
  {
    type: 'card' as const,
    variant: 'white' as const,
    title: 'Biometric & Smart Kiosk',
    description:
      'Connect ZKTeco/eSSL terminals, GPS selfie check-ins, rotational shift rosters, overtime rules, and Leave Sandwich math.',
  },
  {
    type: 'card' as const,
    variant: 'accent' as const,
    title: 'Talent & Appraisals',
    description:
      'Run full ATS pipelines, tokenized KYC/BGV pre-boarding, 360° appraisals, 9-Box calibration, OKRs, LMS, and Succession.',
  },
  {
    type: 'image' as const,
    src: featureImgTwo,
    alt: 'MasterHRMS Employee Self-Service and Analytics',
  },
  {
    type: 'card' as const,
    variant: 'accent' as const,
    title: 'RBAC, 2FA & Audit Governance',
    description:
      'Protect every workspace with strict multi-tenant isolation, TOTP 2FA, instant exit session revocation, and immutable audit logs.',
  },
  {
    type: 'image' as const,
    src: avatarImgOne,
    alt: 'MasterHRMS Enterprise Security Administrator',
  },
];

const FeaturesSection = () => {
  return (
    <section className="pt-20 pb-13 md:pt-25 md:pb-20 lg:pt-39 lg:pb-28 xl:pb-36">
      <div className="main-container space-y-10 md:space-y-14">
        <div className="space-y-3 text-center md:pb-4">
          <div className="space-y-2 text-center md:space-y-3">
            <RevealAnimation delay={0.1}>
              <BadgePrimary>Platform Capabilities</BadgePrimary>
            </RevealAnimation>

            <TextReveal immediate>
              <h1 className="mx-auto max-w-[780px]">
                Everything HR, Payroll &amp; Operations teams need in one workspace
              </h1>
            </TextReveal>

            <TextReveal immediate>
              <p className="text-tagline-1 text-secondary/60 mx-auto max-w-[640px]">
                208 HR portal screens, 100 Employee Self-Service views, built-in Chat/Todo/Gantt,
                and 17 modular Enterprise Add-ons — zero fragmented tools.
              </p>
            </TextReveal>
          </div>
        </div>

        <RevealAnimation
          delay={0.1}
          asChild={false}
          className="relative grid w-full grid-cols-1 gap-8 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-2 md:p-8 lg:grid-cols-4"
        >
          {featureCards.map((item) => {
            if (item.type === 'image') {
              return (
                <div key={item.src.src} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <Image
                    src={item.src}
                    alt={item.alt}
                    sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className="size-full object-cover object-top"
                  />
                </div>
              );
            }

            const isAccent = item.variant === 'accent';

            return (
              <div
                key={item.title}
                className={`flex flex-col justify-between rounded-xl border p-8 lg:p-10 ${
                  isAccent ? 'border-slate-900 bg-slate-950 text-white' : 'border-slate-200 bg-white'
                }`}
              >
                <TextReveal delay={0.1}>
                  <h2 className={`text-heading-4 ${isAccent ? 'text-white' : 'text-slate-900'}`}>
                    {item.title}
                  </h2>
                </TextReveal>
                <TextReveal delay={0.2}>
                  <p className={`text-tagline-2 mt-4 ${isAccent ? 'text-slate-300' : 'text-slate-600'}`}>
                    {item.description}
                  </p>
                </TextReveal>
              </div>
            );
          })}
        </RevealAnimation>
      </div>
    </section>
  );
};

export default FeaturesSection;
