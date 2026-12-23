'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_MODULES } from '@/src/data/hrms-site-data';
import { cn } from '@/src/utils/cn';
import Link from 'next/link';
import { useState } from 'react';

const Features = () => {
  const [activeSlug, setActiveSlug] = useState(HRMS_MODULES[0].slug);
  const activeModule = HRMS_MODULES.find((m) => m.slug === activeSlug) || HRMS_MODULES[0];

  return (
    <section className="py-24 lg:py-32">
      <div className="main-container">
        <div className="space-y-14 lg:space-y-16">
          <div className="space-y-6 text-center">
            <RevealAnimation delay={0.1}>
              <BadgePrimary>Interactive Product Explorer</BadgePrimary>
            </RevealAnimation>

            <div className="space-y-3">
              <TextReveal delay={0.2}>
                <h2 className="mx-auto max-w-[780px]">
                  Every HR, Payroll &amp; Workforce Module in One Platform
                </h2>
              </TextReveal>
              <TextReveal delay={0.3}>
                <p className="text-background-14/60 mx-auto max-w-[600px]">
                  Explore all 8 deeply integrated MasterHRMS pillars — powered by one shared
                  PostgreSQL workspace with live permissions and zero manual data sync.
                </p>
              </TextReveal>
            </div>

            {/* Interactive Module Pill Switcher */}
            <RevealAnimation delay={0.35}>
              <div className="mx-auto flex max-w-[1040px] flex-wrap items-center justify-center gap-2 pt-2">
                {HRMS_MODULES.map((mod) => {
                  const isActive = mod.slug === activeModule.slug;
                  return (
                    <button
                      key={mod.slug}
                      type="button"
                      onClick={() => setActiveSlug(mod.slug)}
                      className={cn(
                        'text-tagline-2 cursor-pointer rounded-full border px-4 py-2 font-medium transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
                        isActive
                          ? 'border-secondary bg-secondary text-white'
                          : 'border-stroke-1 text-secondary/75 hover:border-secondary/40 hover:text-secondary bg-white'
                      )}
                    >
                      {mod.shortName}
                    </button>
                  );
                })}
              </div>
            </RevealAnimation>
          </div>

          {/* Active Module Spotlight Panel */}
          <RevealAnimation delay={0.4}>
            <div className="border-stroke-1 grid grid-cols-12 items-stretch gap-6 rounded-[20px] border bg-white p-6 md:p-10">
              <div className="col-span-12 flex flex-col justify-between space-y-6 lg:col-span-6">
                <div className="space-y-4">
                  <span className="border-stroke-3 text-tagline-3 text-secondary inline-block rounded-full border bg-background-4 px-3.5 py-1">
                    {activeModule.badge}
                  </span>
                  <h3 className="text-heading-4 text-secondary">{activeModule.name}</h3>
                  <p className="text-tagline-1 text-background-14/65">{activeModule.summary}</p>
                </div>

                <ul className="space-y-3">
                  {activeModule.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span className="border-stroke-3 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border bg-background-4">
                        <CheckIcon className="stroke-secondary size-3.5" />
                      </span>
                      <span className="text-tagline-2 text-secondary/85">{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link href={`/modules/${activeModule.slug}`}>
                    <ButtonPrimary>Explore {activeModule.shortName}</ButtonPrimary>
                  </Link>
                  <Link href="/features">
                    <ButtonWhite>Full Feature Matrix</ButtonWhite>
                  </Link>
                </div>
              </div>

              <div className="col-span-12 flex flex-col justify-between gap-4 lg:col-span-6">
                <div className="grid grid-cols-3 gap-3">
                  {activeModule.metrics.map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-2xl bg-background-4 p-4 text-center"
                    >
                      <p className="text-heading-5 text-secondary font-medium">{metric.value}</p>
                      <p className="text-tagline-3 text-background-14/60 mt-1">{metric.label}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {activeModule.capabilities.map((cap) => (
                    <div
                      key={cap.title}
                      className="border-stroke-1 rounded-2xl border bg-background-1 p-4"
                    >
                      <p className="text-tagline-1 text-secondary font-medium">{cap.title}</p>
                      <p className="text-tagline-3 text-background-14/60 mt-1.5 leading-relaxed">
                        {cap.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default Features;
