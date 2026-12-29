import { safeJsonLd } from "@/lib/safe-json-ld";
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_COMPETITORS } from '@/src/data/hrms-site-data';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export function generateStaticParams() {
  return HRMS_COMPETITORS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const comp = HRMS_COMPETITORS.find((c) => c.slug === slug);
  if (!comp) return buildMeta('Comparison Not Found — MasterHRMS');
  return buildMeta(
    `MasterHRMS vs ${comp.name} — Detailed HRMS & Payroll Comparison`,
    comp.summary,
    `https://www.masterhrms.com/compare/${comp.slug}`
  );
}

export default async function CompetitorComparisonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const comp = HRMS_COMPETITORS.find((c) => c.slug === slug);
  if (!comp) notFound();

  const others = HRMS_COMPETITORS.filter((c) => c.slug !== comp.slug);

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.masterhrms.com' },
      { '@type': 'ListItem', position: 2, name: 'Compare', item: 'https://www.masterhrms.com/compare' },
      { '@type': 'ListItem', position: 3, name: `MasterHRMS vs ${comp.name}`, item: `https://www.masterhrms.com/compare/${comp.slug}` },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-14">
          {/* Breadcrumbs */}
          <nav aria-label="Breadcrumb" className="text-tagline-3 text-secondary/60 flex items-center gap-2">
            <Link href="/" className="hover:text-secondary">
              Home
            </Link>
            <span>/</span>
            <Link href="/compare" className="hover:text-secondary">
              Compare
            </Link>
            <span>/</span>
            <span className="text-secondary">MasterHRMS vs {comp.name}</span>
          </nav>

          {/* Hero */}
          <div className="space-y-5 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>MasterHRMS vs {comp.name}</BadgePrimary>
            </RevealAnimation>
            <TextReveal immediate>
              <h1 className="mx-auto max-w-[860px]">{comp.headline}</h1>
            </TextReveal>
            <TextReveal immediate>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[680px]">
                {comp.summary}
              </p>
            </TextReveal>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link href="/book-demo">
                <ButtonPrimary>Book Migration Walkthrough</ButtonPrimary>
              </Link>
              <Link href="/pricing">
                <ButtonWhite>Compare Transparent Pricing</ButtonWhite>
              </Link>
            </div>
          </div>

          {/* Platform Visual Preview */}
          <div className="border-stroke-1 relative h-56 w-full overflow-hidden rounded-[20px] border bg-white sm:h-72">
            <Image
              src="/images/hrms/banner-compare.svg"
              alt={`MasterHRMS vs ${comp.name} Enterprise HRMS Comparison`}
              fill
              className="object-cover object-top"
            />
          </div>

          {/* Feature-by-Feature Comparison Table */}
          <div className="border-stroke-1 overflow-hidden rounded-[20px] border bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-stroke-1 border-b bg-background-4">
                    <th className="text-tagline-2 text-secondary p-5 font-semibold">Capability</th>
                    <th className="text-tagline-2 text-primary-700 bg-primary-50/70 p-5 font-semibold">
                      MasterHRMS
                    </th>
                    <th className="text-tagline-2 text-secondary/75 p-5 font-semibold">
                      {comp.name}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-stroke-1 divide-y">
                  {comp.rows.map((row) => (
                    <tr key={row.feature} className="hover:bg-background-4/50 transition-colors">
                      <td className="text-tagline-2 text-secondary p-5 font-medium">
                        {row.feature}
                      </td>
                      <td className="text-tagline-2 text-secondary bg-primary-50/35 p-5 font-medium">
                        {row.masterhrms}
                      </td>
                      <td className="text-tagline-2 text-background-14/70 p-5">{row.competitor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Why Teams Switch */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="border-stroke-1 col-span-12 space-y-4 rounded-[20px] border bg-white p-7 lg:col-span-7">
              <BadgePrimary>Why Organizations Switch</BadgePrimary>
              <h2 className="text-heading-4 text-secondary">
                Top reasons HR &amp; Operations teams move from {comp.name}
              </h2>
              <ul className="space-y-3 pt-1">
                {comp.whySwitch.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background-4">
                      <CheckIcon className="stroke-secondary size-3" />
                    </span>
                    <span className="text-tagline-2 text-secondary/85">{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-secondary col-span-12 flex flex-col justify-between space-y-5 rounded-[20px] p-7 text-white lg:col-span-5">
              <div className="space-y-3">
                <span className="text-tagline-3 inline-block rounded-full bg-white/15 px-3 py-1 font-medium text-white">
                  Zero-Downtime Switch Guarantee
                </span>
                <h3 className="text-heading-4 text-white">
                  Migrate from {comp.name} in 5–15 business days
                </h3>
                <p className="text-tagline-2 text-white/80">
                  Our rollout engineers import your Employee Master, historical payslips, leave
                  ledgers, and verify 100% parallel payroll parity before switchover.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link href="/book-demo">
                  <ButtonWhite>Plan Your Switch</ButtonWhite>
                </Link>
                <Link href="/process">
                  <ButtonWhite>View Rollout Process</ButtonWhite>
                </Link>
              </div>
            </div>
          </div>

          {/* Other Comparisons */}
          <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-7">
            <h3 className="text-heading-5 text-secondary">Other HRMS Comparisons</h3>
            <div className="flex flex-wrap gap-3">
              {others.map((other) => (
                <Link key={other.slug} href={`/compare/${other.slug}`}>
                  <ButtonWhite>MasterHRMS vs {other.name}</ButtonWhite>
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
