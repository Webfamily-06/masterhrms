'use client';

import bottomGradient from '@/public/images/bottom-gradient.svg';
import avatar1 from '@/public/images/ns-avatar-11.jpg';
import avatar2 from '@/public/images/ns-avatar-13.jpg';
import avatar3 from '@/public/images/ns-avatar-14.jpg';
import leftElement from '@/public/images/ns-img-27.svg';
import rightElement from '@/public/images/ns-img-28.svg';
import heroBanner from '@/public/images/ns-img-3.png';
import CounterNumberOnScroll from '@/src/components/animation/counter-number-on-scroll';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import AvatarItem from '@/src/components/shared/ui/avatar-reveal/avatar-item';
import AvatarReveal from '@/src/components/shared/ui/avatar-reveal/avatar-reveal';
import { ButtonPrimary, ButtonSecondary } from '@/src/components/shared/ui/button';
import { useSlightlyMoveOnMouseMove } from '@/src/hooks/use-slightly-move-on-mouse-move';
import { useCmsPage } from '@/src/hooks/use-cms-page';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

const TRUST_BADGES = [
  'India 4 Labour Codes Ready',
  'EPF · ESIC · PT · TDS · Form 16',
  'DPDP Act 2023 Aligned',
  'ZKTeco & eSSL Biometric Sync',
  'RBAC + 2FA + Audit Trails',
  '99.9% Enterprise SLA',
];

const Hero = () => {
  const { content } = useCmsPage('home');
  const heroData = content?.hero || {};

  const headline =
    heroData.title && !heroData.title.toLowerCase().includes('automate your workflows')
      ? heroData.title
      : 'One Enterprise HRMS for Payroll, Attendance, Compliance & People.';
  const subtitle =
    heroData.subtitle && !heroData.subtitle.toLowerCase().includes('runs on autopilot')
      ? heroData.subtitle
      : 'Unify Core HR, India Statutory Payroll, Biometric & Smart Attendance, Recruitment, 360° Appraisals, WhatsApp ESS, and 17 modular Enterprise Add-ons — built for modern Indian & global teams.';
  const primaryCtaText = heroData.primary_cta_text || 'Start free trial';
  const primaryCtaUrl = heroData.primary_cta_url || '/signup';
  const secondaryCtaText = heroData.secondary_cta_text || 'Book a demo';

  const rootRef = useRef<HTMLElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const [loadVideo, setLoadVideo] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') return;

    const enableVideo = () => setLoadVideo(true);
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(enableVideo, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = globalThis.setTimeout(enableVideo, 1500);
    return () => globalThis.clearTimeout(timer);
  }, []);

  useSlightlyMoveOnMouseMove(rootRef, [
    { ref: leftRef, shift: 12 },
    { ref: rightRef, shift: 10 },
  ]);

  return (
    <section ref={rootRef} className="relative isolate overflow-hidden bg-gradient-to-b from-[#eef2ff] via-[#f2f5fa] to-[#f2f5fa] pt-[175px]">
      {loadVideo && (
        <video
          className="2k:h-[104%] absolute inset-0 z-0 size-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
        >
          <source src="/videos/hero-video.mp4" type="video/mp4" />
        </video>
      )}

      <div className="main-container relative z-10">
        <div className="space-y-9 text-center md:space-y-16">
          <div className="space-y-8 md:space-y-[56px]">
            <div className="space-y-6">
              <div className="mx-auto flex max-w-[320px] items-center justify-center gap-x-3">
                <AvatarReveal
                  className="flex items-center justify-center -space-x-3.5"
                  direction="left"
                  offset={50}
                  stagger={0.1}
                  markers={false}
                >
                  {[avatar1, avatar2, avatar3].map((avatar, index) => (
                    <AvatarItem
                      key={avatar.src}
                      className="outline-background-2 size-11 overflow-hidden rounded-full outline-2"
                    >
                      <Image
                        src={avatar}
                        alt={`HR leader ${index + 1}`}
                        sizes="44px"
                        className="size-full rounded-full object-cover"
                      />
                    </AvatarItem>
                  ))}
                </AvatarReveal>
                <p className="text-tagline-2 text-background-14/80 max-w-[190px] shrink-0 text-left">
                  Trusted by <CounterNumberOnScroll value={500} delay={0.2} />+ HR &amp; payroll
                  teams across India.
                </p>
              </div>
              <div className="space-y-4">
                <TextReveal immediate>
                  <h1 className="mx-auto max-w-[980px]">{headline}</h1>
                </TextReveal>
                <TextReveal immediate>
                  <p className="mx-auto max-w-[660px] text-background-14/75">{subtitle}</p>
                </TextReveal>
              </div>
            </div>

            <div className="space-y-6">
              <div className="flex flex-col items-center justify-center gap-y-3 md:flex-row md:gap-x-5">
                <Link href={primaryCtaUrl} className="w-[75%] md:w-auto">
                  <ButtonPrimary
                    className="w-full md:w-auto"
                    textClassName="text-center text-nowrap max-sm:flex-1 max-sm:pr-8!"
                  >
                    {primaryCtaText}
                  </ButtonPrimary>
                </Link>
                <Link href="/book-demo" className="w-[75%] md:w-auto">
                  <ButtonSecondary
                    className="w-full outline-0! md:w-auto"
                    textClassName="text-center text-nowrap max-sm:flex-1 max-sm:pr-8!"
                  >
                    {secondaryCtaText}
                  </ButtonSecondary>
                </Link>
              </div>

              {/* India Statutory & Enterprise Trust Strip */}
              <div className="mx-auto flex max-w-[920px] flex-wrap items-center justify-center gap-2.5 pt-2">
                {TRUST_BADGES.map((badge) => (
                  <span
                    key={badge}
                    className="border-stroke-1 text-tagline-3 text-secondary/80 rounded-full border bg-white/85 px-3.5 py-1.5 backdrop-blur-sm"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="h-[350px] w-full overflow-hidden rounded-[20px] backdrop-blur-[20px] md:h-[650px] xl:h-[825px]">
            <Image
              src={heroBanner}
              alt="MasterHRMS Enterprise Workspace Dashboard"
              sizes="(max-width: 768px) 100vw, (max-width: 1280px) 92vw, 1290px"
              className="size-full object-cover"
              priority
              fetchPriority="high"
            />
          </div>
        </div>

        <div
          ref={leftRef}
          aria-hidden="true"
          className="absolute top-[57%] left-[2%] z-30 hidden h-14 will-change-transform md:block xl:top-[50%] xl:left-[-5%] 2xl:left-[-8%]"
        >
          <RevealAnimation delay={0.3} direction="left" offset={50}>
            <div className="size-full">
              <Image src={leftElement} alt="" aria-hidden="true" className="size-full object-cover" />
            </div>
          </RevealAnimation>
        </div>

        <div
          ref={rightRef}
          aria-hidden="true"
          className="absolute top-[59%] right-[8%] z-30 hidden h-14 will-change-transform md:block xl:top-[42%] xl:right-[-3%] 2xl:right-[-5%]"
        >
          <RevealAnimation delay={0.4} direction="right" offset={50}>
            <div className="size-full">
              <Image src={rightElement} alt="" aria-hidden="true" className="size-full object-cover" />
            </div>
          </RevealAnimation>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-1 left-0 z-20 h-[500px] w-full md:h-[600px] xl:h-[700px]"
      >
        <Image src={bottomGradient} alt="" aria-hidden="true" className="size-full object-cover" />
      </div>
    </section>
  );
};

export default Hero;
