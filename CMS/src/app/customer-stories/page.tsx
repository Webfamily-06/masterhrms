'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { CUSTOMER_MEDIA, HRMS_CUSTOMERS } from '@/src/data/hrms-site-data';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';

export default function CustomersPage() {
  const industries = useMemo(
    () => ['All', ...Array.from(new Set(HRMS_CUSTOMERS.map((c) => c.industry)))],
    []
  );
  const [selected, setSelected] = useState('All');

  const visibleCustomers = useMemo(() => {
    if (selected === 'All') return HRMS_CUSTOMERS;
    return HRMS_CUSTOMERS.filter((c) => c.industry === selected);
  }, [selected]);

  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Customer Stories &amp; Outcomes</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Trusted by manufacturing plants, IT teams, hospitals, and staffing leaders
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                See how organizations across India eliminate manual payroll reconciliation, unify
                biometrics, and scale compliance with MasterHRMS.
              </p>
            </TextReveal>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/book-demo">
                <ButtonPrimary>Book Your Tailored Demo</ButtonPrimary>
              </Link>
              <Link href="/industries">
                <ButtonWhite>Explore Industry Playbooks</ButtonWhite>
              </Link>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {industries.map((ind) => (
              <button
                key={ind}
                type="button"
                onClick={() => setSelected(ind)}
                className={cn(
                  'text-tagline-3 cursor-pointer rounded-full border px-4 py-2 transition-colors',
                  selected === ind
                    ? 'border-secondary bg-secondary text-white'
                    : 'border-stroke-1 text-secondary/75 hover:border-secondary/40 bg-white'
                )}
              >
                {ind}
              </button>
            ))}
          </div>

          {/* Case Study Cards */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {visibleCustomers.map((story) => {
              const media = CUSTOMER_MEDIA[story.company] || {
                cover: '/images/product/onboarding-company-setup.png',
                avatar: '/images/product/mobile-core-tabs.png',
              };
              return (
              <div
                key={story.company}
                className="border-stroke-1 flex flex-col justify-between rounded-[20px] border bg-white p-7 md:p-8"
              >
                <div className="space-y-4">
                  <div className="relative h-44 w-full overflow-hidden rounded-2xl bg-background-4">
                    <Image
                      src={media.cover}
                      alt={story.company}
                      fill
                      className="object-cover"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-3 py-1 font-medium">
                      {story.industry}
                    </span>
                    <div className="flex items-center gap-2">
                      <Image
                        src={media.avatar}
                        alt={story.company}
                        width={24}
                        height={24}
                        className="size-6 rounded-full object-cover"
                      />
                      <span className="text-tagline-3 text-secondary/65">{story.headcount}</span>
                    </div>
                  </div>
                  <h2 className="text-heading-4 text-secondary">{story.company}</h2>
                  <p className="text-tagline-1 text-primary-700 font-medium">{story.impact}</p>
                  <blockquote className="text-tagline-2 text-background-14/75 leading-relaxed">
                    &ldquo;{story.quote}&rdquo;
                  </blockquote>
                </div>

                <div className="border-stroke-1 mt-6 flex flex-wrap gap-2 border-t pt-4">
                  {story.modulesUsed.map((m) => (
                    <span
                      key={m}
                      className="border-stroke-1 text-tagline-3 text-secondary/80 rounded-full border bg-background-4 px-3 py-1"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
