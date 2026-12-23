'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { useCmsPage } from '@/src/hooks/use-cms-page';
import Link from 'next/link';

const CTA = () => {
  const { content } = useCmsPage('home');
  const cta = content?.cta || {};
  const eyebrow = cta.badge && cta.badge !== 'CTA' ? cta.badge : 'Get Started';
  const title =
    cta.title && !String(cta.title).toLowerCase().includes('start automating everything')
      ? cta.title
      : 'Ready to unify HR, Payroll & Compliance?';
  const description =
    cta.description && !String(cta.description).toLowerCase().includes('smart automation')
      ? cta.description
      : 'Launch your multi-tenant MasterHRMS workspace in minutes or book a live walkthrough tailored to your headcount, industry, and India statutory requirements.';
  const buttonText =
    cta.button_text && cta.button_text !== 'Create automation' ? cta.button_text : 'Book a live demo';
  const buttonUrl = cta.button_url && cta.button_url !== '/contact' ? cta.button_url : '/book-demo';

  return (
    <section className="py-24 lg:py-32">
      <RevealAnimation duration={0.7} delay={0.08}>
        <div className="main-container">
          <div className="border-stroke-1 relative overflow-hidden rounded-2xl border bg-white px-6 py-20 md:px-16 md:py-28">
            <div className="relative z-20 mx-auto max-w-[680px] space-y-8 text-center">
              <div className="space-y-5">
                <BadgePrimary>{eyebrow}</BadgePrimary>
                <div className="space-y-4">
                  <TextReveal delay={0.14}>
                    <h2>{title}</h2>
                  </TextReveal>
                  <TextReveal delay={0.2}>
                    <p className="mx-auto max-w-[560px] text-base leading-relaxed text-slate-600">
                      {description}
                    </p>
                  </TextReveal>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                <Link href={buttonUrl}>
                  <ButtonPrimary>{buttonText}</ButtonPrimary>
                </Link>
                <Link href="/login">
                  <ButtonWhite>Sign In</ButtonWhite>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </RevealAnimation>
    </section>
  );
};

export default CTA;
