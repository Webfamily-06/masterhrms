import { safeJsonLd } from "@/lib/safe-json-ld";
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_ROLES, ROLE_MEDIA } from '@/src/data/hrms-site-data';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export function generateStaticParams() {
  return HRMS_ROLES.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const role = HRMS_ROLES.find((r) => r.slug === slug);
  if (!role) return buildMeta('Solution Not Found — MasterHRMS');
  return buildMeta(
    `${role.roleTitle} — MasterHRMS`,
    role.summary,
    `https://www.masterhrms.com/solutions/${role.slug}`
  );
}

export default async function RoleSolutionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const role = HRMS_ROLES.find((r) => r.slug === slug);
  if (!role) notFound();

  const otherRoles = HRMS_ROLES.filter((r) => r.slug !== role.slug);

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.masterhrms.com' },
      { '@type': 'ListItem', position: 2, name: 'Solutions', item: 'https://www.masterhrms.com/solutions' },
      { '@type': 'ListItem', position: 3, name: role.roleTitle, item: `https://www.masterhrms.com/solutions/${role.slug}` },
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
            <Link href="/solutions" className="hover:text-secondary">
              Solutions
            </Link>
            <span>/</span>
            <span className="text-secondary">{role.roleTitle}</span>
          </nav>

          {/* Hero */}
          <div className="grid grid-cols-12 items-center gap-8">
            <div className="col-span-12 space-y-5 lg:col-span-7">
              <RevealAnimation delay={0.05}>
                <BadgePrimary>{role.badge}</BadgePrimary>
              </RevealAnimation>
              <TextReveal immediate>
                <h1>{role.headline}</h1>
              </TextReveal>
              <TextReveal immediate>
                <p className="text-tagline-1 text-background-14/65 max-w-[620px]">{role.summary}</p>
              </TextReveal>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/book-demo">
                  <ButtonPrimary>Book Role-Focused Demo</ButtonPrimary>
                </Link>
                <Link href="/pricing">
                  <ButtonWhite>Compare Plans</ButtonWhite>
                </Link>
              </div>
            </div>

            <div className="col-span-12 lg:col-span-5">
              <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-6 md:p-8">
                <div className="relative h-48 w-full overflow-hidden rounded-2xl bg-background-4">
                  <Image
                    src={ROLE_MEDIA[role.slug] || '/images/product/onboarding-company-setup.png'}
                    alt={role.roleTitle}
                    fill
                    className="object-cover object-top"
                  />
                </div>
                <p className="text-tagline-2 text-secondary font-medium">
                  Daily Bottlenecks Eliminated
                </p>
                <ul className="space-y-3">
                  {role.painPoints.map((pain) => (
                    <li key={pain} className="flex items-start gap-2.5">
                      <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border bg-background-4">
                        <CheckIcon className="stroke-secondary size-3" />
                      </span>
                      <span className="text-tagline-2 text-secondary/85">{pain}</span>
                    </li>
                  ))}
                </ul>
                <div className="grid grid-cols-3 gap-2.5 pt-2">
                  {role.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl bg-background-4 p-3 text-center">
                      <p className="text-heading-6 text-secondary font-medium">{metric.value}</p>
                      <p className="text-tagline-3 text-background-14/60 mt-0.5">{metric.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Key Outcomes */}
          <div className="space-y-8">
            <div className="space-y-2 text-center">
              <BadgePrimary>{role.roleTitle}</BadgePrimary>
              <h2>What changes from day one</h2>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {role.outcomes.map((out, idx) => (
                <RevealAnimation key={out.title} delay={0.08 * idx}>
                  <div className="border-stroke-1 h-full space-y-3 rounded-[20px] border bg-white p-7">
                    <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                      0{idx + 1}
                    </span>
                    <h3 className="text-heading-5 text-secondary">{out.title}</h3>
                    <p className="text-tagline-2 text-background-14/65">{out.detail}</p>
                  </div>
                </RevealAnimation>
              ))}
            </div>
          </div>

          {/* Dedicated Workspace Capabilities */}
          <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-heading-5 text-secondary">Included Role Capabilities</h3>
                <p className="text-tagline-2 text-background-14/65 mt-1">
                  Purpose-built workspaces pre-configured with strict role-based access control.
                </p>
              </div>
              <Link href="/book-demo">
                <ButtonWhite>See Live Walkthrough</ButtonWhite>
              </Link>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-1">
              {role.keyCapabilities.map((cap) => (
                <span
                  key={cap}
                  className="border-stroke-1 text-tagline-3 text-secondary rounded-full border bg-background-4 px-3.5 py-1.5 font-medium"
                >
                  {cap}
                </span>
              ))}
            </div>
          </div>

          {/* Other Role Solutions */}
          <div className="border-stroke-1 space-y-5 rounded-[20px] border bg-white p-7">
            <h3 className="text-heading-5 text-secondary">Solutions for Other Stakeholders</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {otherRoles.map((other) => (
                <Link
                  key={other.slug}
                  href={`/solutions/${other.slug}`}
                  className="border-stroke-1 hover:border-secondary/40 rounded-xl border bg-background-4 p-4 transition-colors"
                >
                  <p className="text-tagline-1 text-secondary font-medium">{other.roleTitle}</p>
                  <p className="text-tagline-3 text-background-14/60 mt-1 line-clamp-2">
                    {other.headline}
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
