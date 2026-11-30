'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { BenefitCard, BenefitImageCard, BenefitRoiCard } from '@/src/components/shared/ui/card';
import { HRMS_ROLES } from '@/src/data/hrms-site-data';
import { cn } from '@/src/utils/cn';
import Link from 'next/link';
import { useState } from 'react';

const benefitCards = [
  { title: 'Close monthly payroll 70% faster', iconClass: 'ns-shape-1' },
  { title: 'Zero PF, ESIC, PT & TDS errors', iconClass: 'ns-shape-2' },
  { title: '80% fewer routine HR queries via ESS', iconClass: 'ns-shape-3' },
  { title: 'Instant exit security & PII protection', iconClass: 'ns-shape-4' },
  { title: 'Scale from 10 to 10,000+ staff', iconClass: 'ns-shape-5' },
];

const Benefits = () => {
  const [roleSlug, setRoleSlug] = useState(HRMS_ROLES[0].slug);
  const activeRole = HRMS_ROLES.find((r) => r.slug === roleSlug) || HRMS_ROLES[0];

  return (
    <section className="pt-20 md:pt-25 lg:pt-39">
      <div className="main-container">
        <div className="space-y-10 lg:space-y-18">
          <div className="space-y-8 text-center">
            <div className="space-y-5">
              <RevealAnimation delay={0.1}>
                <BadgePrimary>Measurable HR Impact</BadgePrimary>
              </RevealAnimation>

              <div className="space-y-3">
                <TextReveal delay={0.2}>
                  <h2>Outcomes every stakeholder feels from week one</h2>
                </TextReveal>
                <TextReveal delay={0.3}>
                  <p className="text-background-14/60 mx-auto max-w-[560px]">
                    From CHROs and finance controllers to plant supervisors and shop-floor workers,
                    MasterHRMS removes friction across the entire employee lifecycle.
                  </p>
                </TextReveal>
              </div>
            </div>

            {/* Role-Based Value Switcher */}
            <RevealAnimation delay={0.35}>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {HRMS_ROLES.map((role) => (
                  <button
                    key={role.slug}
                    type="button"
                    onClick={() => setRoleSlug(role.slug)}
                    className={cn(
                      'text-tagline-2 cursor-pointer rounded-full border px-4 py-2 transition-all duration-300',
                      role.slug === activeRole.slug
                        ? 'border-secondary bg-secondary text-white'
                        : 'border-stroke-1 text-secondary/75 hover:border-secondary/40 bg-white'
                    )}
                  >
                    {role.roleTitle}
                  </button>
                ))}
              </div>
            </RevealAnimation>

            <RevealAnimation delay={0.4}>
              <div className="border-stroke-1 mx-auto max-w-[980px] rounded-[20px] border bg-white p-6 text-left md:p-8">
                <div className="grid grid-cols-12 items-center gap-6">
                  <div className="col-span-12 space-y-3 lg:col-span-7">
                    <span className="text-tagline-3 text-primary-600 font-medium uppercase tracking-wider">
                      {activeRole.badge}
                    </span>
                    <h3 className="text-heading-5 text-secondary">{activeRole.headline}</h3>
                    <p className="text-tagline-2 text-background-14/65">{activeRole.summary}</p>
                    <div className="pt-2">
                      <Link href={`/solutions/${activeRole.slug}`}>
                        <ButtonWhite>Explore {activeRole.roleTitle}</ButtonWhite>
                      </Link>
                    </div>
                  </div>
                  <div className="col-span-12 space-y-3 lg:col-span-5">
                    {activeRole.outcomes.map((out) => (
                      <div key={out.title} className="rounded-xl bg-background-4 p-3.5">
                        <p className="text-tagline-2 text-secondary font-medium">{out.title}</p>
                        <p className="text-tagline-3 text-background-14/60 mt-0.5">{out.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </RevealAnimation>
          </div>

          <div className="grid grid-cols-12 items-center justify-center gap-y-5 md:gap-4">
            <RevealAnimation delay={0.1} className="col-span-12 md:col-span-6 lg:col-span-3">
              <BenefitCard title={benefitCards[0].title} iconClass={benefitCards[0].iconClass} />
            </RevealAnimation>

            <RevealAnimation delay={0.2} className="col-span-12 md:col-span-6 lg:col-span-3">
              <BenefitCard title={benefitCards[1].title} iconClass={benefitCards[1].iconClass} />
            </RevealAnimation>

            <RevealAnimation delay={0.3} className="col-span-12 md:col-span-6 lg:col-span-3">
              <BenefitCard title={benefitCards[2].title} iconClass={benefitCards[2].iconClass} />
            </RevealAnimation>

            <RevealAnimation
              delay={0.4}
              className="col-span-12 row-span-2 md:col-span-6 lg:col-span-3"
            >
              <BenefitRoiCard />
            </RevealAnimation>

            <RevealAnimation delay={0.4} className="col-span-12 md:col-span-6 lg:col-span-3">
              <BenefitCard title={benefitCards[3].title} iconClass={benefitCards[3].iconClass} />
            </RevealAnimation>

            <RevealAnimation delay={0.5} className="col-span-12 md:col-span-6 lg:col-span-3">
              <BenefitImageCard />
            </RevealAnimation>

            <RevealAnimation delay={0.6} className="col-span-12 md:col-span-6 lg:col-span-3">
              <BenefitCard title={benefitCards[4].title} iconClass={benefitCards[4].iconClass} />
            </RevealAnimation>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Benefits;
