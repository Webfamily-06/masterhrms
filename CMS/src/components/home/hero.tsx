'use client';

import avatar1 from '@/public/images/ns-avatar-11.jpg';
import avatar2 from '@/public/images/ns-avatar-13.jpg';
import avatar3 from '@/public/images/ns-avatar-14.jpg';
import heroBanner from '@/public/images/ns-img-3.png';
import { useCmsPage } from '@/src/hooks/use-cms-page';
import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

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
      : 'Unify Core HR, India statutory payroll, biometric attendance, recruitment, and 360° appraisals in one flat workspace.';
  const primaryCtaText = heroData.primary_cta_text || 'Start free trial';
  const secondaryCtaText = heroData.secondary_cta_text || 'Book a demo';

  return (
    <section className="bg-[#F4F5F8] pt-36 pb-16 md:pt-44 md:pb-24">
      <div className="main-container">
        <div className="space-y-12 text-center md:space-y-14">
          {/* 1. Headline Block */}
          <div className="space-y-6">
            <div className="mx-auto flex max-w-[360px] items-center justify-center gap-x-3">
              <div className="flex items-center justify-center -space-x-3">
                {[avatar1, avatar2, avatar3].map((avatar, index) => (
                  <div
                    key={avatar.src}
                    className="border-white size-10 overflow-hidden rounded-full border-2"
                  >
                    <Image
                      src={avatar}
                      alt={`HR leader ${index + 1}`}
                      sizes="40px"
                      className="size-full rounded-full object-cover"
                    />
                  </div>
                ))}
              </div>
              <p className="text-secondary/85 text-left text-sm font-medium">
                Trusted by 500+ HR &amp; payroll teams across India.
              </p>
            </div>

            <div className="space-y-5">
              <h1 className="text-secondary mx-auto max-w-[940px] text-4xl leading-[1.08] font-bold tracking-tight md:text-6xl">
                {headline}
              </h1>
              <p className="text-secondary/80 mx-auto max-w-[660px] text-base leading-relaxed md:text-lg">
                {subtitle}
              </p>
            </div>
          </div>

          {/* 2. Single Accent Primary CTA Button (Von Restorff + Squint Test) */}
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
            <Link
              href="/contact"
              className="bg-primary-600 hover:bg-primary-700 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-8 text-base font-semibold text-white transition-colors sm:w-auto"
            >
              <span>{primaryCtaText}</span>
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/book-demo"
              className="border-stroke-1 text-secondary hover:bg-background-4 inline-flex min-h-12 w-full items-center justify-center rounded-full border bg-white px-7 text-base font-medium transition-colors sm:w-auto"
            >
              {secondaryCtaText}
            </Link>
          </div>

          {/* 3. Product Preview */}
          <div className="border-stroke-1 h-[340px] w-full overflow-hidden rounded-2xl border bg-white md:h-[620px] xl:h-[760px]">
            <Image
              src={heroBanner}
              alt="MasterHRMS Enterprise Workspace Dashboard"
              sizes="(max-width: 768px) 100vw, (max-width: 1280px) 92vw, 1290px"
              className="size-full object-cover object-top"
              priority
              fetchPriority="high"
            />
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
