'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { HeroWorkspaceShowcase } from '@/src/components/home/real-product-showcase';
import { useCmsPage } from '@/src/hooks/use-cms-page';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

const VERIFIED_ORG_MARKS = ['NH', 'TS', 'KM', 'AP'];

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
      : 'Unify Core HR, India statutory payroll, biometric attendance, recruitment, and 360° appraisals in one calm, compliant workspace.';
  const primaryCtaText = heroData.primary_cta_text || 'Start free trial';
  const secondaryCtaText = heroData.secondary_cta_text || 'Book a demo';

  return (
    <section className="bg-[#F4F5F8] pt-36 pb-24 md:pt-44 md:pb-32">
      <div className="main-container">
        <div className="space-y-14 text-center md:space-y-16">
          {/* 1. Headline Block — Tighter Display (-3.5%), 4-Size Scale, Calm Neutrals */}
          <div className="space-y-7">
            <div className="mx-auto inline-flex items-center justify-center gap-3 rounded-full border border-stroke-1 bg-white px-4 py-2">
              <div className="flex items-center -space-x-2" aria-hidden="true">
                {VERIFIED_ORG_MARKS.map((mark) => (
                  <span
                    key={mark}
                    className="flex size-7 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-xs font-semibold text-white"
                  >
                    {mark}
                  </span>
                ))}
              </div>
              <span className="text-sm font-medium text-slate-700">
                Trusted by 500+ HR &amp; payroll teams across India
              </span>
            </div>

            <div className="space-y-6">
              <h1 className="mx-auto max-w-[920px] font-semibold tracking-[-0.035em] text-slate-950">
                {headline}
              </h1>
              <p className="mx-auto max-w-[640px] text-base leading-relaxed text-slate-600">
                {subtitle}
              </p>
            </div>
          </div>

          {/* 2. Single Accent Primary CTA Button (One Accent Colour, Rarely + 0.7s ease-out) */}
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link
              href="/contact"
              className="bg-primary-600 hover:bg-primary-700 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-8 text-base font-semibold text-white transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:w-auto"
            >
              <span>{primaryCtaText}</span>
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/book-demo"
              className="border-stroke-1 hover:bg-background-4 inline-flex min-h-12 w-full items-center justify-center rounded-full border bg-white px-7 text-base font-medium text-slate-900 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:w-auto"
            >
              {secondaryCtaText}
            </Link>
          </div>

          {/* 3. Real Work, Not Stock — Interactive MasterHRMS Product Showcase on 12-Col Grid */}
          <RevealAnimation duration={0.7} delay={0.12} offset={24} instant>
            <HeroWorkspaceShowcase />
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default Hero;
