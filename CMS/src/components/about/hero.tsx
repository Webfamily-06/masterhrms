'use client';

import gradientImg from '@/public/images/gradient/opai-29.png';
import aboutHeroImg from '@/public/images/ns-img-29.jpg';
import CounterNumberOnScroll from '@/src/components/animation/counter-number-on-scroll';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { useCmsPage } from '@/src/hooks/use-cms-page';
import Image from 'next/image';

const pillars = [
  'India 4 Labour Codes, EPF, ESIC, PT & Form 16 engine built natively',
  'Complete HR Suite + Employee Self-Service Portal + 17 Enterprise Add-ons',
  'Built for both knowledge offices and multi-plant shop-floor workforces',
  'Strict multi-tenant isolation, RBAC, 2FA & instant exit session revocation',
];

const AboutHero = () => {
  const { content } = useCmsPage('about');
  const hero = content?.hero || {};
  const eyebrow = hero.eyebrow || 'About MasterHRMS';
  const title =
    hero.title && !String(hero.title).toLowerCase().includes('began')
      ? hero.title
      : 'Modern HR & payroll infrastructure built for real operations';
  const subtitle =
    hero.subtitle && !String(hero.subtitle).toLowerCase().includes('turn automation')
      ? hero.subtitle
      : 'MasterHRMS was engineered by Webfamily Tech Solutions to give Indian and global organizations one deeply integrated HR, Payroll, Biometric, Compliance, and Employee Experience platform.';

  return (
    <section className="relative overflow-hidden pt-[175px]">
      <div className="main-container">
        <div className="space-y-18">
          <div className="space-y-3 text-center">
            <RevealAnimation delay={0.1}>
              <BadgePrimary>{eyebrow}</BadgePrimary>
            </RevealAnimation>

            <TextReveal delay={0.2}>
              <h1 className="mx-auto max-w-[820px]">{title}</h1>
            </TextReveal>

            <TextReveal delay={0.3}>
              <p className="text-background-14/65 md:mx-auto md:max-w-[600px]">{subtitle}</p>
            </TextReveal>
          </div>

          <div className="grid grid-cols-12 items-center justify-center max-md:gap-y-10 md:gap-x-10 lg:items-end lg:gap-x-[90px]">
            <RevealAnimation
              asChild={false}
              delay={0.1}
              direction="left"
              offset={80}
              className="relative col-span-12 h-[500px] w-full overflow-hidden rounded-[20px] p-8 md:col-span-6 lg:col-span-4 lg:max-w-[380px]"
            >
              <figure className="absolute inset-0 size-full" aria-hidden="true">
                <Image
                  src={aboutHeroImg}
                  alt="MasterHRMS engineering and HR product team"
                  className="size-full object-cover"
                  priority
                />
              </figure>
              <div
                className="from-background-14/70 pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[180px] bg-linear-to-t to-transparent"
                aria-hidden="true"
              />
            </RevealAnimation>

            <RevealAnimation
              asChild={false}
              delay={0.2}
              offset={60}
              className="col-span-12 w-full space-y-6 text-left md:col-span-6 md:space-y-8 lg:col-span-4"
            >
              <h2>Platform Pillars</h2>

              <ul className="space-y-3.5">
                {pillars.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="bg-secondary mt-2 size-1.5 shrink-0 rounded-full" />
                    <p className="text-background-14/70">{item}</p>
                  </li>
                ))}
              </ul>
            </RevealAnimation>

            <RevealAnimation
              asChild={false}
              delay={0.3}
              direction="right"
              offset={80}
              className="bg-background-5 relative col-span-12 flex w-full flex-col justify-between overflow-hidden rounded-[20px] p-8 md:col-span-6 md:h-[300px] md:p-12 lg:col-span-4"
            >
              <div
                className="pointer-events-none absolute -top-28 left-[165px] z-0 h-[330px] w-[300px] rotate-60"
                aria-hidden="true"
              >
                <Image src={gradientImg} alt="" className="size-full object-cover blur-[10px]" />
              </div>

              <div className="ns-shape-47 text-[40px] text-white max-md:mb-2 md:text-[56px]" />

              <div className="relative z-10 space-y-2">
                <p className="text-tagline-2 text-white/85">Payroll &amp; statutory accuracy</p>
                <h3 className="text-heading-2 flex items-center text-white">
                  <CounterNumberOnScroll
                    value={99.9}
                    duration={1.4}
                    format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
                  />
                  <span>%</span>
                </h3>
              </div>
            </RevealAnimation>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AboutHero;
