import { safeJsonLd } from "@/lib/safe-json-ld";
import ServiceDetailsMarkdown from '@/src/components/service-details/service-details-markdown';
import WhyUse from '@/src/components/service-details/why-use';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ServiceData } from '@/src/interface/interface';
import { generateMetadata as buildMeta } from '@/src/utils/generateMetaData';
import getMarkDownContent from '@/src/utils/getMarkDownContent';
import getMarkDownData from '@/src/utils/getMarkDownData';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export function generateStaticParams() {
  const services = getMarkDownData<ServiceData>('src/data/services', false);
  return services.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const doc = getMarkDownContent('src/data/services/', slug);
    const title = (doc.data?.title as string) || slug.replace(/-/g, ' ');
    const description =
      (doc.data?.description as string) ||
      `Explore ${title} enterprise implementation and HR rollout services from MasterHRMS.`;
    return buildMeta(
      `${title} — MasterHRMS Implementation Services`,
      description,
      `https://www.masterhrms.com/services/${slug}`
    );
  } catch {
    return buildMeta('Service Not Found — MasterHRMS', undefined, undefined, undefined, { noIndex: true });
  }
}

const Page = async ({ params }: { params: Promise<{ slug: string }> }) => {
  const { slug } = await params;
  let doc;
  try {
    doc = getMarkDownContent('src/data/services/', slug);
  } catch {
    notFound();
  }

  const title = (doc.data?.title as string) || slug.replace(/-/g, ' ');
  const description = (doc.data?.description as string) || '';

  const serviceJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Service',
        name: title,
        description,
        provider: {
          '@type': 'Organization',
          name: 'MasterHRMS',
          url: 'https://www.masterhrms.com',
        },
        url: `https://www.masterhrms.com/services/${slug}`,
        areaServed: 'IN',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.masterhrms.com' },
          { '@type': 'ListItem', position: 2, name: 'Services', item: 'https://www.masterhrms.com/services' },
          { '@type': 'ListItem', position: 3, name: title, item: `https://www.masterhrms.com/services/${slug}` },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(serviceJsonLd) }}
      />
      <section className="pt-[165px] pb-4">
        <div className="main-container space-y-6">
          <nav aria-label="Breadcrumb" className="text-tagline-3 text-secondary/60 flex items-center gap-2">
            <Link href="/" className="hover:text-secondary">
              Home
            </Link>
            <span>/</span>
            <Link href="/services" className="hover:text-secondary">
              Services
            </Link>
            <span>/</span>
            <span className="text-secondary">{title}</span>
          </nav>
          <div className="space-y-4 max-w-[820px]">
            <BadgePrimary>Implementation Service</BadgePrimary>
            <h1>{title}</h1>
            {description && (
              <p className="text-tagline-1 text-background-14/65">{description}</p>
            )}
          </div>
        </div>
      </section>
      <ServiceDetailsMarkdown content={doc.content} />
      <WhyUse />
      <CTA />
    </>
  );
};

export default Page;
