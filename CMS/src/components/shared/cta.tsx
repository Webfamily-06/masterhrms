'use client';

import globeImg from '@/public/images/ns-img-26.svg';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { useCmsPage } from '@/src/hooks/use-cms-page';
import Image from 'next/image';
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
    <section className="pt-20 md:pt-25 lg:pt-39">
      <RevealAnimation delay={0.1}>
        <div className="main-container">
          <div className="relative overflow-hidden rounded-2xl bg-white px-5 pt-20 pb-20 md:px-16 md:pt-32 md:pb-32 lg:pt-48">
            <RevealAnimation
              delay={0.2}
              className="absolute top-15 left-1/2 z-10 size-[639px] -translate-x-1/2"
            >
              <figure>
                <Image src={globeImg} alt="" className="size-full object-cover" />
              </figure>
            </RevealAnimation>

            <div className="relative z-20 space-y-8">
              <div className="space-y-5 text-center">
                <RevealAnimation delay={0.3}>
                  <BadgePrimary>{eyebrow}</BadgePrimary>
                </RevealAnimation>

                <div className="space-y-3">
                  <TextReveal delay={0.4}>
                    <h2 className="mx-auto max-w-[700px]">{title}</h2>
                  </TextReveal>
                  <TextReveal delay={0.5}>
                    <p className="text-background-14/65 mx-auto max-w-[580px]">{description}</p>
                  </TextReveal>
                </div>
              </div>

              <RevealAnimation delay={0.6}>
                <div className="flex flex-wrap justify-center gap-4">
                  <Link href={buttonUrl}>
                    <ButtonPrimary
                      className="mx-auto md:mx-0 md:w-fit!"
                      textClassName="text-center text-nowrap max-sm:flex-1 max-sm:pr-8!"
                    >
                      {buttonText}
                    </ButtonPrimary>
                  </Link>
                  <Link href="/signup">
                    <ButtonWhite>Start free trial</ButtonWhite>
                  </Link>
                </div>
              </RevealAnimation>
            </div>

            <div
              className="absolute bottom-0 left-0 z-10 h-[300px] w-full rounded-b-[20px] lg:h-[390px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 255, 255, 0) -59.75%, rgba(255, 255, 255, 0.5) -10.1%, rgba(255, 255, 255, 0.8) 30.12%, #fff 70.98%)',
              }}
            />
          </div>
        </div>
      </RevealAnimation>
    </section>
  );
};

export default CTA;
