import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_INDUSTRIES, HRMS_ROLES } from '@/src/data/hrms-site-data';
import { generateMetadata } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  ...generateMetadata(
    'HRMS Solutions by Industry & Role — MasterHRMS',
    'Tailored MasterHRMS workforce, payroll, and compliance solutions for 10 industries and every HR, Finance, Plant Operations, and Employee persona.',
    'https://www.masterhrms.com/solutions'
  ),
};

export default function SolutionsPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-16">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Solutions Hub</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                HR &amp; Payroll engineered for your industry and role
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[620px]">
                Whether you run 24x7 factory shifts, multi-city retail outlets, hospital wards, or
                distributed software teams, MasterHRMS fits your exact compliance playbook.
              </p>
            </TextReveal>
          </div>

          {/* Role Solutions */}
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <BadgePrimary>By Role</BadgePrimary>
                <h2 className="text-heading-3 text-secondary">Built for every stakeholder</h2>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
              {HRMS_ROLES.map((role) => (
                <Link
                  key={role.slug}
                  href={`/solutions/${role.slug}`}
                  className="border-stroke-1 group flex flex-col justify-between rounded-[20px] border bg-white p-6 transition-all duration-300 hover:border-secondary/35"
                >
                  <div className="space-y-3">
                    <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                      {role.badge}
                    </span>
                    <h3 className="text-heading-5 text-secondary">{role.roleTitle}</h3>
                    <p className="text-tagline-2 text-background-14/65">{role.headline}</p>
                  </div>
                  <p className="text-tagline-2 text-primary-600 mt-6 font-medium group-hover:underline">
                    Explore role workflow →
                  </p>
                </Link>
              ))}
            </div>
          </div>

          {/* 10 Industries */}
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <BadgePrimary>By Industry</BadgePrimary>
                <h2 className="text-heading-3 text-secondary">10 Specialized Industry Playbooks</h2>
              </div>
              <Link href="/industries">
                <ButtonWhite>View Industry Directory</ButtonWhite>
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {HRMS_INDUSTRIES.map((ind) => (
                <Link
                  key={ind.slug}
                  href={`/industries/${ind.slug}`}
                  className="border-stroke-1 group flex flex-col justify-between rounded-[20px] border bg-white p-6 transition-all duration-300 hover:border-secondary/35"
                >
                  <div className="space-y-4">
                    <span className="border-stroke-3 text-tagline-3 text-secondary inline-block rounded-full border bg-background-4 px-3 py-1">
                      {ind.badge}
                    </span>
                    <h3 className="text-heading-5 text-secondary">{ind.name}</h3>
                    <p className="text-tagline-2 text-background-14/65">{ind.summary}</p>
                    <ul className="space-y-2 pt-1">
                      {ind.solutions.slice(0, 3).map((s) => (
                        <li key={s.title} className="flex items-start gap-2">
                          <CheckIcon className="stroke-secondary mt-0.5 size-4 shrink-0" />
                          <span className="text-tagline-3 text-secondary/80">{s.title}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <p className="text-tagline-2 text-primary-600 mt-6 font-medium group-hover:underline">
                    View {ind.name} playbook →
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
