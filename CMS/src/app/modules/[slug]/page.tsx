import { safeJsonLd } from "@/lib/safe-json-ld";
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_ADDONS, HRMS_MODULES, MODULE_MEDIA } from '@/src/data/hrms-site-data';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export function generateStaticParams() {
  return HRMS_MODULES.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const mod = HRMS_MODULES.find((m) => m.slug === slug);
  if (!mod) return buildMeta('Module Not Found — MasterHRMS');
  return buildMeta(
    `${mod.name} — MasterHRMS`,
    mod.summary,
    `https://www.masterhrms.com/modules/${mod.slug}`
  );
}

export default async function ModuleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const mod = HRMS_MODULES.find((m) => m.slug === slug);
  if (!mod) notFound();

  const relatedAddons = HRMS_ADDONS.filter((a) => mod.relatedAddons.includes(a.slug));
  const otherModules = HRMS_MODULES.filter((m) => m.slug !== mod.slug).slice(0, 4);
  const media = MODULE_MEDIA[mod.slug] || {
    banner: '/images/ns-img-1.png',
    icon: '/addons-icons/SmartDashboardAnalytics.png',
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.masterhrms.com' },
      { '@type': 'ListItem', position: 2, name: 'Product', item: 'https://www.masterhrms.com/product' },
      { '@type': 'ListItem', position: 3, name: mod.name, item: `https://www.masterhrms.com/modules/${mod.slug}` },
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
            <Link href="/product" className="hover:text-secondary">
              Product
            </Link>
            <span>/</span>
            <span className="text-secondary">{mod.shortName}</span>
          </nav>

          {/* Hero */}
          <div className="grid grid-cols-12 items-center gap-8">
            <div className="col-span-12 space-y-5 lg:col-span-7">
              <RevealAnimation delay={0.05}>
                <BadgePrimary>{mod.badge}</BadgePrimary>
              </RevealAnimation>
              <TextReveal immediate>
                <h1>{mod.name}</h1>
              </TextReveal>
              <TextReveal immediate>
                <p className="text-tagline-1 text-background-14/65 max-w-[620px]">{mod.summary}</p>
              </TextReveal>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/book-demo">
                  <ButtonPrimary>Book {mod.shortName} Demo</ButtonPrimary>
                </Link>
                <Link href="/pricing">
                  <ButtonWhite>View Plans &amp; Pricing</ButtonWhite>
                </Link>
              </div>
            </div>

            <div className="col-span-12 lg:col-span-5">
              <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-6 md:p-8">
                <div className="border-stroke-1 relative h-48 w-full overflow-hidden rounded-2xl border bg-background-4">
                  <Image
                    src={media.banner}
                    alt={mod.name}
                    fill
                    className="object-cover object-top"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <Image
                    src={media.icon}
                    alt={mod.shortName}
                    width={36}
                    height={36}
                    className="border-stroke-1 size-9 rounded-lg border bg-background-4 object-contain p-1"
                  />
                  <p className="text-tagline-2 text-secondary font-medium">Key Module Highlights</p>
                </div>
                <ul className="space-y-3">
                  {mod.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2.5">
                      <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background-4">
                        <CheckIcon className="stroke-secondary size-3" />
                      </span>
                      <span className="text-tagline-2 text-secondary/85">{h}</span>
                    </li>
                  ))}
                </ul>
                <div className="grid grid-cols-3 gap-2.5 pt-3">
                  {mod.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl bg-background-4 p-3 text-center">
                      <p className="text-heading-6 text-secondary font-medium">{metric.value}</p>
                      <p className="text-tagline-3 text-background-14/60 mt-0.5">{metric.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Core Capabilities */}
          <div className="space-y-8">
            <div className="space-y-2 text-center">
              <BadgePrimary>Deep Capabilities</BadgePrimary>
              <h2>Everything built inside {mod.shortName}</h2>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {mod.capabilities.map((cap, idx) => (
                <RevealAnimation key={cap.title} delay={0.08 * idx}>
                  <div className="border-stroke-1 h-full space-y-3 rounded-[20px] border bg-white p-7">
                    <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                      0{idx + 1}
                    </span>
                    <h3 className="text-heading-5 text-secondary">{cap.title}</h3>
                    <p className="text-tagline-2 text-background-14/65">{cap.detail}</p>
                  </div>
                </RevealAnimation>
              ))}
            </div>
          </div>

          {/* Related Enterprise Add-ons */}
          {relatedAddons.length > 0 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-2">
                  <BadgePrimary>Modular Extensions</BadgePrimary>
                  <h2 className="text-heading-3 text-secondary">
                    Enterprise Add-ons that extend {mod.shortName}
                  </h2>
                </div>
                <Link href="/enterprise-addons">
                  <ButtonWhite>Explore All Enterprise Add-ons</ButtonWhite>
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
                {relatedAddons.map((addon) => (
                  <div
                    key={addon.slug}
                    className="border-stroke-1 space-y-3 rounded-[20px] border bg-white p-6"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Image
                        src={addon.icon}
                        alt={addon.name}
                        width={40}
                        height={40}
                        className="border-stroke-1 size-10 rounded-xl border bg-background-4 object-contain p-1.5"
                      />
                      <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-2.5 py-0.5 font-medium">
                        {addon.tier}
                      </span>
                    </div>
                    <h3 className="text-heading-6 text-secondary">{addon.name}</h3>
                    <p className="text-tagline-3 text-background-14/65">{addon.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cross-Links to Sibling Modules */}
          <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-7">
            <h3 className="text-heading-5 text-secondary">Explore Other MasterHRMS Modules</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {otherModules.map((other) => (
                <Link
                  key={other.slug}
                  href={`/modules/${other.slug}`}
                  className="border-stroke-1 hover:border-secondary/40 rounded-xl border bg-background-4 p-4 transition-colors"
                >
                  <p className="text-tagline-1 text-secondary font-medium">{other.shortName}</p>
                  <p className="text-tagline-3 text-background-14/60 mt-1 line-clamp-2">
                    {other.tagline}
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
