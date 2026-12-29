import { safeJsonLd } from "@/lib/safe-json-ld";
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_ADDONS, HRMS_INDUSTRIES, HRMS_MODULES, INDUSTRY_MEDIA } from '@/src/data/hrms-site-data';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export function generateStaticParams() {
  return HRMS_INDUSTRIES.map((ind) => ({ slug: ind.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const industry = HRMS_INDUSTRIES.find((i) => i.slug === slug);
  if (!industry) return buildMeta('Industry Not Found — MasterHRMS');
  return buildMeta(
    `${industry.name} HRMS & Payroll — MasterHRMS`,
    industry.summary,
    `https://www.masterhrms.com/industries/${industry.slug}`
  );
}

export default async function IndustryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const industry = HRMS_INDUSTRIES.find((i) => i.slug === slug);
  if (!industry) notFound();

  const modules = HRMS_MODULES.filter((m) => industry.recommendedModules.includes(m.slug));
  const addons = HRMS_ADDONS.filter((a) => industry.recommendedAddons.includes(a.slug));
  const siblingIndustries = HRMS_INDUSTRIES.filter((i) => i.slug !== industry.slug).slice(0, 4);

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.masterhrms.com' },
      { '@type': 'ListItem', position: 2, name: 'Industries', item: 'https://www.masterhrms.com/industries' },
      { '@type': 'ListItem', position: 3, name: industry.name, item: `https://www.masterhrms.com/industries/${industry.slug}` },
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
            <Link href="/industries" className="hover:text-secondary">
              Industries
            </Link>
            <span>/</span>
            <span className="text-secondary">{industry.name}</span>
          </nav>

          {/* Hero */}
          <div className="grid grid-cols-12 items-center gap-8">
            <div className="col-span-12 space-y-5 lg:col-span-7">
              <RevealAnimation delay={0.05}>
                <BadgePrimary>{industry.badge}</BadgePrimary>
              </RevealAnimation>
              <TextReveal immediate>
                <h1>{industry.headline}</h1>
              </TextReveal>
              <TextReveal immediate>
                <p className="text-tagline-1 text-background-14/65 max-w-[620px]">
                  {industry.summary}
                </p>
              </TextReveal>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/book-demo">
                  <ButtonPrimary>Book {industry.name} Demo</ButtonPrimary>
                </Link>
                <Link href="/pricing">
                  <ButtonWhite>Estimate Plan Pricing</ButtonWhite>
                </Link>
              </div>
            </div>

            <div className="col-span-12 lg:col-span-5">
              <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-6 md:p-8">
                <div className="relative h-48 w-full overflow-hidden rounded-2xl bg-background-4">
                  <Image
                    src={INDUSTRY_MEDIA[industry.slug] || '/images/ns-img-16.jpg'}
                    alt={industry.name}
                    fill
                    className="object-cover"
                  />
                </div>
                <p className="text-tagline-2 text-secondary font-medium">
                  Key Challenges MasterHRMS Solves
                </p>
                <ul className="space-y-3">
                  {industry.challenges.map((challenge) => (
                    <li key={challenge} className="flex items-start gap-2.5">
                      <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background-4">
                        <CheckIcon className="stroke-secondary size-3" />
                      </span>
                      <span className="text-tagline-2 text-secondary/85">{challenge}</span>
                    </li>
                  ))}
                </ul>
                <div className="grid grid-cols-3 gap-2.5 pt-2">
                  {industry.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl bg-background-4 p-3 text-center">
                      <p className="text-heading-6 text-secondary font-medium">{metric.value}</p>
                      <p className="text-tagline-3 text-background-14/60 mt-0.5">{metric.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Sector Solutions */}
          <div className="space-y-8">
            <div className="space-y-2 text-center">
              <BadgePrimary>Tailored Capabilities</BadgePrimary>
              <h2>How MasterHRMS powers {industry.name}</h2>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {industry.solutions.map((sol, idx) => (
                <RevealAnimation key={sol.title} delay={0.07 * idx}>
                  <div className="border-stroke-1 h-full space-y-3 rounded-[20px] border bg-white p-7">
                    <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                      0{idx + 1}
                    </span>
                    <h3 className="text-heading-5 text-secondary">{sol.title}</h3>
                    <p className="text-tagline-2 text-background-14/65">{sol.description}</p>
                  </div>
                </RevealAnimation>
              ))}
            </div>
          </div>

          {/* Recommended Modules & Add-ons */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-7">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-heading-5 text-secondary">Recommended Core Modules</h3>
                <Link href="/product" className="text-tagline-3 text-primary-600 hover:underline">
                  All modules →
                </Link>
              </div>
              <div className="space-y-3">
                {modules.map((mod) => (
                  <Link
                    key={mod.slug}
                    href={`/modules/${mod.slug}`}
                    className="border-stroke-1 hover:border-secondary/40 block rounded-xl border bg-background-4 p-4 transition-colors"
                  >
                    <p className="text-tagline-1 text-secondary font-medium">{mod.name}</p>
                    <p className="text-tagline-3 text-background-14/60 mt-1">{mod.tagline}</p>
                  </Link>
                ))}
              </div>
            </div>

            <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-7">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-heading-5 text-secondary">Recommended Enterprise Add-ons</h3>
                <Link href="/enterprise-addons" className="text-tagline-3 text-primary-600 hover:underline">
                  Full add-on catalog →
                </Link>
              </div>
              <div className="space-y-3">
                {addons.map((addon) => (
                  <Link
                    key={addon.slug}
                    href="/enterprise-addons"
                    className="border-stroke-1 hover:border-secondary/40 block rounded-xl border bg-background-4 p-4 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-tagline-1 text-secondary font-medium">{addon.name}</p>
                      <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-2.5 py-0.5 font-medium">
                        {addon.tier}
                      </span>
                    </div>
                    <p className="text-tagline-3 text-background-14/60 mt-1">{addon.summary}</p>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* Sibling Sectors */}
          <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-7">
            <h3 className="text-heading-5 text-secondary">Explore Other Industries</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {siblingIndustries.map((sib) => (
                <Link
                  key={sib.slug}
                  href={`/industries/${sib.slug}`}
                  className="border-stroke-1 hover:border-secondary/40 rounded-xl border bg-background-4 p-4 transition-colors"
                >
                  <p className="text-tagline-1 text-secondary font-medium">{sib.name}</p>
                  <p className="text-tagline-3 text-background-14/60 mt-1 line-clamp-2">
                    {sib.headline}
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
