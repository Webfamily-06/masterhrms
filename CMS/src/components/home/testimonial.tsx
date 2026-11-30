'use client';

import { useEffect, useState } from 'react';
import slideImg8 from '@/public/images/ns-avatar-10.jpg';
import avatar3 from '@/public/images/ns-avatar-14.jpg';
import slideImg2 from '@/public/images/ns-avatar-4.jpg';
import slideImg3 from '@/public/images/ns-avatar-5.jpg';
import slideImg4 from '@/public/images/ns-avatar-6.jpg';
import slideImg5 from '@/public/images/ns-avatar-7.jpg';
import { default as avatar1, default as slideImg6 } from '@/public/images/ns-avatar-8.jpg';
import { default as avatar2, default as slideImg7 } from '@/public/images/ns-avatar-9.jpg';
import slideImg1 from '@/public/images/ns-img-2.jpg';
import CounterNumberOnScroll from '@/src/components/animation/counter-number-on-scroll';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import {
  SlideContent,
  SlideImg,
  SlideItem,
  SlideNavigation,
  SlideNext,
  SlidePrev,
  SplitSlide,
} from '@/src/components/animation/split-slide';
import { ArrowDotLeftIcon, ArrowDotRightIcon, StarIcon } from '@/src/components/shared/icon';
import AvatarItem from '@/src/components/shared/ui/avatar-reveal/avatar-item';
import AvatarReveal from '@/src/components/shared/ui/avatar-reveal/avatar-reveal';
import { HRMS_CUSTOMERS } from '@/src/data/hrms-site-data';
import Image from 'next/image';

const DEFAULT_SLIDE_IMGS = [
  slideImg1,
  slideImg2,
  slideImg3,
  slideImg4,
  slideImg5,
  slideImg6,
  slideImg7,
  slideImg8,
];

const DEFAULT_SLIDES = HRMS_CUSTOMERS.map((c, idx) => ({
  id: `hrms-cust-${idx + 1}`,
  name: c.headcount,
  role: c.industry,
  company: c.company,
  content: c.quote,
}));

const Testimonial = () => {
  const [slides, setSlides] = useState(DEFAULT_SLIDES);

  useEffect(() => {
    let isMounted = true;
    async function loadTestimonials() {
      try {
        const res = await fetch('/api/cms/testimonials');
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0 && isMounted) {
          const activeOnly = data.filter(
            (t: any) =>
              t.isActive !== false &&
              t.content &&
              !String(t.content).toLowerCase().includes('batch job failed') &&
              !String(t.content).toLowerCase().includes('mrr, churn risk')
          );
          if (activeOnly.length > 0) {
            setSlides(activeOnly);
          }
        }
      } catch {
        // Fallback to DEFAULT_SLIDES
      }
    }
    loadTestimonials();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <section id="testimonials" className="scroll-mt-24 pt-20 md:pt-25 lg:pt-39">
      <div className="main-container">
        <div className="grid grid-cols-12 items-start justify-center gap-x-5 gap-y-5 lg:gap-y-0 xl:gap-x-14">
          <div className="col-span-12 lg:col-span-4">
            <div className="flex h-[300px] flex-col items-center justify-between lg:h-[355px]">
              <div className="flex flex-row items-center gap-x-4 gap-y-4 md:flex-col lg:flex-row lg:gap-y-0">
                <div className="flex items-center -space-x-4">
                  <AvatarReveal
                    className="flex items-center justify-center -space-x-3.5"
                    direction="left"
                    offset={50}
                    stagger={0.1}
                  >
                    {[avatar1, avatar2, avatar3].map((avatar, index) => (
                      <AvatarItem
                        key={avatar.src}
                        className="outline-background-2 size-11 overflow-hidden rounded-full outline-2"
                      >
                        <Image
                          src={avatar}
                          alt={`Enterprise customer ${index + 1}`}
                          className="size-full rounded-full object-cover"
                        />
                      </AvatarItem>
                    ))}
                    <AvatarItem className="font-inter-tight text-tagline-3 text-secondary flex size-11 items-center justify-center rounded-full bg-white font-normal">
                      +500
                    </AvatarItem>
                  </AvatarReveal>
                </div>

                <RevealAnimation delay={0.5} direction="right" offset={50}>
                  <div>
                    <span className="flex items-center justify-start gap-x-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <StarIcon key={i} className="fill-primary-500 size-4" />
                      ))}
                    </span>
                    <p className="text-background-14/60 text-tagline-2">
                      Trusted by <CounterNumberOnScroll value={500} />+ HR teams
                    </p>
                  </div>
                </RevealAnimation>
              </div>

              <div className="w-full space-y-4">
                <RevealAnimation
                  asChild={false}
                  delay={0.4}
                  className="w-full rounded-xl bg-white p-4 text-center"
                >
                  <p className="text-tagline-3 text-background-14/60">Payroll &amp; Statutory Accuracy</p>
                  <div className="text-secondary text-heading-6 font-medium">
                    <CounterNumberOnScroll
                      value={99.9}
                      duration={1.2}
                      format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
                    />
                    %
                  </div>
                </RevealAnimation>

                <div className="flex items-center gap-x-4">
                  <RevealAnimation
                    asChild={false}
                    delay={0.5}
                    className="w-1/2 rounded-xl bg-white p-4 text-center"
                  >
                    <p className="text-tagline-3 text-background-14/60">Faster Pay Runs</p>
                    <div className="text-secondary text-heading-6 font-medium">
                      <CounterNumberOnScroll value={70} duration={1.2} />%
                    </div>
                  </RevealAnimation>

                  <RevealAnimation
                    asChild={false}
                    delay={0.6}
                    className="w-1/2 rounded-xl bg-white p-4 text-center"
                  >
                    <p className="text-tagline-3 text-background-14/60">Fewer HR Queries</p>
                    <div className="text-secondary text-heading-6 font-medium">
                      <CounterNumberOnScroll value={80} duration={1.2} />%
                    </div>
                  </RevealAnimation>
                </div>
              </div>
            </div>
          </div>

          <RevealAnimation delay={0.6}>
            <div className="col-span-12 lg:col-span-8">
              <SplitSlide>
                {slides.map((slide, index) => {
                  const fallbackImg = DEFAULT_SLIDE_IMGS[index % DEFAULT_SLIDE_IMGS.length];
                  return (
                    <SlideItem key={slide.id || index}>
                      <SlideImg
                        src={fallbackImg}
                        alt={`${slide.company || 'MasterHRMS Customer'} — ${slide.role || 'Enterprise'}`}
                      />
                      <SlideContent>
                        <div className="space-y-4">
                          <p className="text-secondary">&ldquo;{slide.content}&rdquo;</p>
                          {(slide.company || slide.role || slide.name) && (
                            <div className="border-stroke-1 border-t pt-2.5">
                              <p className="text-tagline-1 text-secondary font-medium">
                                {slide.company || slide.name}
                              </p>
                              <p className="text-tagline-3 text-background-14/60">
                                {slide.role}
                                {slide.role && slide.name && slide.company ? ' · ' : ''}
                                {slide.company ? slide.name : ''}
                              </p>
                            </div>
                          )}
                        </div>
                      </SlideContent>
                    </SlideItem>
                  );
                })}

                <SlideNavigation className="absolute right-5 bottom-10 z-20 mx-auto mt-6 hidden w-full max-w-[180px] max-[376px]:max-w-[140px] md:flex md:max-w-[220px] lg:max-w-[300px] xl:max-w-[446px]">
                  <SlidePrev>
                    <button type="button" aria-label="Previous customer story">
                      <ArrowDotLeftIcon className="fill-secondary group-hover:fill-accent size-6 transition-colors duration-500" />
                    </button>
                  </SlidePrev>
                  <SlideNext>
                    <button type="button" aria-label="Next customer story">
                      <ArrowDotRightIcon className="fill-secondary group-hover:fill-accent size-6 transition-colors duration-500" />
                    </button>
                  </SlideNext>
                </SlideNavigation>

                <SlideNavigation className="mx-auto mt-6 flex w-[220px] md:hidden">
                  <SlidePrev>
                    <button type="button" aria-label="Previous customer story">
                      <ArrowDotLeftIcon className="fill-secondary group-hover:fill-accent size-6 transition-colors duration-500" />
                    </button>
                  </SlidePrev>
                  <SlideNext>
                    <button type="button" aria-label="Next customer story">
                      <ArrowDotRightIcon className="fill-secondary group-hover:fill-accent size-6 transition-colors duration-500" />
                    </button>
                  </SlideNext>
                </SlideNavigation>
              </SplitSlide>
            </div>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default Testimonial;
