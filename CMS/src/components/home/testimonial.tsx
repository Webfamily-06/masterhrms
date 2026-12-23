'use client';

import { useEffect, useState } from 'react';
import CounterNumberOnScroll from '@/src/components/animation/counter-number-on-scroll';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { HRMS_CUSTOMERS } from '@/src/data/hrms-site-data';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const DEFAULT_SLIDES = HRMS_CUSTOMERS.map((c, idx) => ({
  id: `hrms-cust-${idx + 1}`,
  name: c.headcount,
  role: c.industry,
  company: c.company,
  content: c.quote,
}));

const Testimonial = () => {
  const [slides, setSlides] = useState(DEFAULT_SLIDES);
  const [activeIndex, setActiveIndex] = useState(0);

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

  const current = slides[activeIndex % slides.length] || slides[0];
  const initials = (current?.company || current?.name || 'MH')
    .split(/\s+/)
    .slice(0, 2)
    .map((w: string) => w[0] || '')
    .join('')
    .toUpperCase();

  const handlePrev = () => setActiveIndex((i) => (i - 1 + slides.length) % slides.length);
  const handleNext = () => setActiveIndex((i) => (i + 1) % slides.length);

  return (
    <section id="testimonials" className="scroll-mt-24 py-24 lg:py-32">
      <div className="main-container">
        <div className="grid grid-cols-12 items-stretch gap-6 lg:gap-8">
          {/* Left Verified Outcome Metrics on the 12-Col Grid */}
          <div className="col-span-12 flex flex-col justify-between gap-6 lg:col-span-4">
            <RevealAnimation duration={0.7} delay={0.08}>
              <div className="border-stroke-1 rounded-2xl border bg-white p-6">
                <p className="text-sm font-medium text-slate-500">Customer Outcomes</p>
                <p className="mt-2 text-[28px] leading-tight font-semibold tracking-[-0.03em] text-slate-950 tabular-nums">
                  <CounterNumberOnScroll value={500} />+ Teams
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Running monthly India payroll, biometric shifts, and multi-branch ESS on MasterHRMS.
                </p>
              </div>
            </RevealAnimation>

            <RevealAnimation duration={0.7} delay={0.14}>
              <div className="grid grid-cols-2 gap-4">
                <div className="border-stroke-1 rounded-2xl border bg-white p-5">
                  <p className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-slate-950 tabular-nums">
                    <CounterNumberOnScroll value={70} duration={1.1} />%
                  </p>
                  <p className="mt-1 text-sm text-slate-500">Faster Pay Runs</p>
                </div>
                <div className="border-stroke-1 rounded-2xl border bg-white p-5">
                  <p className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-slate-950 tabular-nums">
                    <CounterNumberOnScroll value={80} duration={1.1} />%
                  </p>
                  <p className="mt-1 text-sm text-slate-500">Fewer HR Queries</p>
                </div>
              </div>
            </RevealAnimation>
          </div>

          {/* Right Real Customer Story Card (Zero Stock Portraits) */}
          <RevealAnimation duration={0.7} delay={0.18} className="col-span-12 lg:col-span-8">
            <div className="border-stroke-1 flex h-full flex-col justify-between gap-8 rounded-2xl border bg-white p-8 lg:p-10">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <span className="bg-secondary flex size-12 shrink-0 items-center justify-center rounded-xl text-base font-semibold text-white">
                    {initials}
                  </span>
                  <div>
                    <p className="text-base font-semibold text-slate-950">
                      {current?.company || current?.name}
                    </p>
                    <p className="text-sm text-slate-500">
                      {current?.role}
                      {current?.role && current?.name && current?.company ? ' · ' : ''}
                      {current?.company ? current?.name : ''}
                    </p>
                  </div>
                </div>

                <span className="text-sm font-medium text-slate-400 tabular-nums">
                  {String((activeIndex % slides.length) + 1).padStart(2, '0')} /{' '}
                  {String(slides.length).padStart(2, '0')}
                </span>
              </div>

              <blockquote className="text-[20px] leading-[1.5] font-medium tracking-[-0.02em] text-slate-900 md:text-[24px]">
                &ldquo;{current?.content}&rdquo;
              </blockquote>

              <div className="border-stroke-1 flex items-center justify-between border-t pt-6">
                <div className="flex items-center gap-2">
                  {slides.map((s, idx) => (
                    <button
                      key={s.id || idx}
                      type="button"
                      aria-label={`View story ${idx + 1}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-2 cursor-pointer rounded-full transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        idx === activeIndex % slides.length
                          ? 'bg-primary-600 w-7'
                          : 'w-2 bg-slate-200 hover:bg-slate-300'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous customer story"
                    className="border-stroke-1 hover:bg-background-4 inline-flex size-11 cursor-pointer items-center justify-center rounded-full border bg-white text-slate-900 transition-colors duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next customer story"
                    className="border-stroke-1 hover:bg-background-4 inline-flex size-11 cursor-pointer items-center justify-center rounded-full border bg-white text-slate-900 transition-colors duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default Testimonial;
