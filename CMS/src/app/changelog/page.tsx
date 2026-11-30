import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_CHANGELOG } from '@/src/data/hrms-site-data';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = buildMeta(
  'Product Updates & Changelog — MasterHRMS',
  'Track every MasterHRMS platform release across India 4 Labour Codes, Enterprise Power Add-ons, Biometric Device Manager, and security hardening.',
  'https://www.masterhrms.com/changelog'
);

export default function ChangelogPage() {
  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Release Notes &amp; Roadmap</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[780px]">MasterHRMS Product Changelog</h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[640px]">
                Continuous engineering releases across statutory payroll, shop-floor operations,
                modular enterprise add-ons, and high-concurrency reliability.
              </p>
            </TextReveal>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link href="/enterprise-addons">
                <ButtonPrimary>Explore Enterprise Add-ons</ButtonPrimary>
              </Link>
              <Link href="/security">
                <ButtonWhite>Security &amp; Resilience</ButtonWhite>
              </Link>
            </div>
          </div>

          <div className="border-stroke-1 relative mx-auto h-56 max-w-4xl overflow-hidden rounded-[20px] border bg-white sm:h-72">
            <Image
              src="/images/hrms/banner-changelog.svg"
              alt="MasterHRMS Release Milestones & Platform Engineering"
              fill
              className="object-cover object-top"
            />
          </div>

          <div className="mx-auto max-w-4xl space-y-6">
            {HRMS_CHANGELOG.map((release, idx) => (
              <RevealAnimation key={release.version} delay={0.08 * idx}>
                <article className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-7 md:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-3 py-1 font-medium">
                      {release.tag}
                    </span>
                    <span className="border-stroke-1 text-tagline-3 text-secondary/70 rounded-full border bg-background-4 px-3 py-1">
                      {release.date}
                    </span>
                  </div>
                  <h2 className="text-heading-4 text-secondary">{release.version}</h2>
                  <ul className="space-y-3">
                    {release.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background-4">
                          <CheckIcon className="stroke-secondary size-3" />
                        </span>
                        <span className="text-tagline-2 text-secondary/85 leading-relaxed">
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>
                </article>
              </RevealAnimation>
            ))}
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
