import autoRemindersImg from '@/public/images/ns-img-19.svg';
import scaleWithoutComplexityImg from '@/public/images/ns-img-20.svg';
import multiStepAutomationImg from '@/public/images/ns-img-21.png';
import timezoneImg from '@/public/images/ns-img-22.png';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { GradientCircleIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import Image from 'next/image';
import Link from 'next/link';

const CoreFeatures = () => {
  return (
    <section className="pt-20 md:pt-25 lg:pt-39">
      <div className="main-container">
        <div className="space-y-10 lg:space-y-18">
          <div className="space-y-8">
            <div className="space-y-5 text-center">
              <RevealAnimation delay={0.1}>
                <BadgePrimary>Enterprise Differentiators</BadgePrimary>
              </RevealAnimation>

              <div className="space-y-3">
                <TextReveal delay={0.2}>
                  <h2>Engineered for India compliance &amp; frontline scale</h2>
                </TextReveal>
                <TextReveal delay={0.3}>
                  <p className="text-background-14/60 mx-auto max-w-[540px]">
                    Go beyond basic HR records with India 4 Labour Codes, biometric kiosks,
                    WhatsApp ESS, vernacular regional screens, and bank-grade multi-tenant security.
                  </p>
                </TextReveal>
              </div>

              <RevealAnimation delay={0.4}>
                <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
                  <li className="flex items-center justify-center gap-x-1">
                    <GradientCircleIcon />
                    <span className="text-tagline-2 text-secondary font-inter-tight font-normal italic">
                      India Statutory Compliance.
                    </span>
                  </li>
                  <li className="flex items-center justify-center gap-x-1">
                    <GradientCircleIcon />
                    <span className="text-tagline-2 text-secondary font-inter-tight font-normal italic">
                      Modular Enterprise Add-ons.
                    </span>
                  </li>
                  <li className="flex items-center justify-center gap-x-1">
                    <GradientCircleIcon />
                    <span className="text-tagline-2 text-secondary font-inter-tight font-normal italic">
                      Zero Per-Module Lock-In.
                    </span>
                  </li>
                </ul>
              </RevealAnimation>
            </div>

            <RevealAnimation delay={0.5} className="flex items-center justify-center">
              <Link href="/enterprise-addons">
                <ButtonWhite
                  className="mx-auto w-[80%]! md:w-fit!"
                  textClassName="text-center text-nowrap max-sm:flex-1 max-sm:pr-8!"
                >
                  Explore Enterprise Add-ons
                </ButtonWhite>
              </Link>
            </RevealAnimation>
          </div>

          <div className="grid grid-cols-12 items-center justify-center gap-y-5 md:gap-4">
            <RevealAnimation delay={0.1} className="col-span-12 md:col-span-6 lg:col-span-5">
              <div className="h-[425px] space-y-5 rounded-[20px] bg-white p-5 md:space-y-8 lg:p-8 xl:h-[510px]">
                <figure className="h-[290px] w-full max-[376px]:h-[250px] md:h-[250px] lg:h-[265px] xl:h-[340px]">
                  <Image
                    src={autoRemindersImg}
                    alt="India Statutory Payroll and Labour Code Alerts"
                    className="size-full object-cover"
                  />
                </figure>

                <div className="space-y-1">
                  <h3 className="text-heading-5">India Statutory Core</h3>
                  <p className="text-background-14/60 line-clamp-2">
                    EPF ECR, ESIC, PT, LWF, Form 16, POSH/ICC, CLRA registers, and FTE appointment
                    letters out of the box.
                  </p>
                </div>
              </div>
            </RevealAnimation>

            <RevealAnimation delay={0.2} className="col-span-12 md:col-span-6 lg:col-span-7">
              <div className="h-[425px] rounded-[20px] bg-white p-5 max-xl:space-y-8 lg:p-8 xl:h-[510px]">
                <figure className="h-[265px] w-full max-[376px]:h-[235px] lg:h-[265px] xl:h-[365px]">
                  <Image
                    src={multiStepAutomationImg}
                    alt="Biometric Sync, Smart Selfie and Plant Operations"
                    className="size-full object-cover"
                  />
                </figure>

                <div className="space-y-1">
                  <h3 className="text-heading-5">Biometric, Kiosk &amp; Plant Operations</h3>
                  <p className="text-background-14/60 line-clamp-2">
                    Unify ZKTeco/eSSL terminals, GPS selfie check-ins, rotational shift rosters,
                    visitor gate passes, canteen subsidies, and PPE logs.
                  </p>
                </div>
              </div>
            </RevealAnimation>

            <RevealAnimation delay={0.3} className="col-span-12 md:col-span-6 lg:col-span-7">
              <div className="lp:space-y-4 h-[425px] rounded-[20px] bg-white p-5 lg:p-8 xl:h-[510px]">
                <figure className="h-[310px] w-full lg:h-[275px] xl:h-[360px]">
                  <Image
                    src={scaleWithoutComplexityImg}
                    alt="WhatsApp ESS Bot and 6-Language Vernacular Worker Mode"
                    className="size-full object-cover"
                  />
                </figure>

                <div className="space-y-1">
                  <h3 className="text-heading-5">WhatsApp ESS &amp; 6-Language Worker Mode</h3>
                  <p className="text-background-14/60 line-clamp-2">
                    Deliver instant payslips and approvals on WhatsApp plus simplified ESS in Hindi,
                    Tamil, Telugu, Kannada, Marathi, and Bengali.
                  </p>
                </div>
              </div>
            </RevealAnimation>

            <RevealAnimation delay={0.4} className="col-span-12 md:col-span-6 lg:col-span-5">
              <div className="lp:space-y-8 h-[425px] space-y-5 rounded-[20px] bg-white p-5 lg:p-8 xl:h-[510px]">
                <figure className="h-[265px] w-full lg:h-[250px] xl:h-[340px]">
                  <Image
                    src={timezoneImg}
                    alt="Multi-Tenant RBAC, 2FA and High-Concurrency Security"
                    className="size-full object-cover"
                  />
                </figure>

                <div className="space-y-1">
                  <h3 className="text-heading-5">Multi-Tenant RBAC &amp; Enterprise Security</h3>
                  <p className="text-background-14/60 line-clamp-2">
                    Strict tenant isolation, custom domains, TOTP 2FA, instant exit session
                    revocation, and 1,000+ concurrent login readiness.
                  </p>
                </div>
              </div>
            </RevealAnimation>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CoreFeatures;
