'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { LEGAL_DOCUMENTS, resolveLegalDocument } from '@/src/data/legal-docs-data';
import { api } from '@/lib/api';
import { cn } from '@/src/utils/cn';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';

export default function LegalDocumentPage() {
  const params = useParams<{ slug?: string | string[] }>();
  const rawSlug = Array.isArray(params?.slug) ? params.slug[0] : params?.slug || 'privacy-policy';
  const staticDoc = resolveLegalDocument(rawSlug);
  const canonicalSlug = staticDoc?.slug || rawSlug;

  // Allow live CMS admin override via `/cms/pages/legal-${canonicalSlug}` when published
  const { data: cmsOverride } = useQuery({
    queryKey: ['cms-legal-page', canonicalSlug],
    queryFn: async () => {
      try {
        const res = await api.get(`/cms/pages/legal-${canonicalSlug}`);
        const payload = (res as any)?.data ?? res;
        return payload && payload.title ? payload : null;
      } catch {
        return null;
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const overrideBody =
    typeof (cmsOverride as any)?.content?.body === 'string' &&
    (cmsOverride as any).content.body.trim().length > 20
      ? ((cmsOverride as any).content.body as string)
      : null;

  if (!staticDoc && !cmsOverride) {
    return (
      <section className="pt-[175px] pb-24">
        <div className="main-container">
          <div className="border-stroke-1 mx-auto max-w-2xl space-y-5 rounded-[20px] border bg-white p-10 text-center">
            <BadgePrimary>Legal &amp; Compliance</BadgePrimary>
            <h1 className="text-heading-3 text-secondary">Legal document not found</h1>
            <p className="text-tagline-2 text-background-14/65">
              The document you requested does not exist. Select one of our official policies below.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {LEGAL_DOCUMENTS.slice(0, 5).map((doc) => (
                <Link key={doc.slug} href={`/legal/${doc.slug}`}>
                  <ButtonWhite>{doc.shortTitle}</ButtonWhite>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const title = (cmsOverride as any)?.title || staticDoc?.title || 'Legal Policy';
  const summary =
    (cmsOverride as any)?.meta_description ||
    (cmsOverride as any)?.metaDescription ||
    staticDoc?.summary ||
    '';

  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-10">
          {/* Breadcrumbs */}
          <nav aria-label="Breadcrumb" className="text-tagline-3 text-secondary/60 flex items-center gap-2">
            <Link href="/" className="hover:text-secondary">
              Home
            </Link>
            <span>/</span>
            <Link href="/legal" className="hover:text-secondary">
              Legal &amp; Trust
            </Link>
            <span>/</span>
            <span className="text-secondary">{title}</span>
          </nav>

          {/* Document Hero */}
          <div className="border-stroke-1 flex flex-col justify-between gap-6 rounded-[20px] border bg-white p-7 md:flex-row md:items-end md:p-9">
            <div className="space-y-4">
              <RevealAnimation delay={0.05}>
                <BadgePrimary>{staticDoc?.badge || 'Legal & Compliance'}</BadgePrimary>
              </RevealAnimation>
              <TextReveal delay={0.1}>
                <h1 className="text-heading-2 text-secondary">{title}</h1>
              </TextReveal>
              {summary && (
                <p className="text-tagline-1 text-background-14/65 max-w-[680px]">{summary}</p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {staticDoc?.effectiveDate && (
                  <span className="border-stroke-1 text-tagline-3 text-secondary/75 rounded-full border bg-background-4 px-3.5 py-1">
                    Effective: {staticDoc.effectiveDate}
                  </span>
                )}
                {staticDoc?.lastUpdated && (
                  <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-3.5 py-1 font-medium">
                    Last Updated: {staticDoc.lastUpdated}
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="border-stroke-1 text-tagline-2 text-secondary hover:border-secondary/40 cursor-pointer rounded-full border bg-background-4 px-5 py-2.5 font-medium transition-colors"
              >
                Print / Save PDF
              </button>
              <Link href="/security">
                <ButtonWhite>Security Center</ButtonWhite>
              </Link>
            </div>
          </div>

          {/* Sidebar + Main Legal Body */}
          <div className="grid grid-cols-12 items-start gap-8">
            {/* Left Sidebar: TOC + Legal Document Switcher */}
            <aside className="col-span-12 space-y-6 lg:sticky lg:top-28 lg:col-span-4 print:hidden">
              {staticDoc && !overrideBody && (
                <div className="border-stroke-1 space-y-3 rounded-[20px] border bg-white p-6">
                  <p className="text-tagline-3 text-secondary/60 font-medium uppercase tracking-wider">
                    On This Page
                  </p>
                  <ul className="space-y-2">
                    {staticDoc.sections.map((sec) => (
                      <li key={sec.id}>
                        <a
                          href={`#${sec.id}`}
                          className="text-tagline-2 text-secondary/80 hover:text-primary-600 block transition-colors"
                        >
                          {sec.heading}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="border-stroke-1 space-y-3 rounded-[20px] border bg-white p-6">
                <p className="text-tagline-3 text-secondary/60 font-medium uppercase tracking-wider">
                  All Legal &amp; Compliance Docs
                </p>
                <ul className="space-y-1.5">
                  {LEGAL_DOCUMENTS.map((doc) => {
                    const active = doc.slug === canonicalSlug;
                    return (
                      <li key={doc.slug}>
                        <Link
                          href={`/legal/${doc.slug}`}
                          className={cn(
                            'text-tagline-2 block rounded-xl px-3.5 py-2 transition-colors',
                            active
                              ? 'bg-secondary font-medium text-white'
                              : 'text-secondary/80 hover:bg-background-4 hover:text-secondary'
                          )}
                        >
                          {doc.shortTitle}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </aside>

            {/* Right Main Legal Content */}
            <article className="border-stroke-1 col-span-12 space-y-8 rounded-[20px] border bg-white p-7 md:p-10 lg:col-span-8">
              {overrideBody ? (
                <div className="text-tagline-1 text-secondary/85 whitespace-pre-line leading-relaxed">
                  {overrideBody}
                </div>
              ) : (
                staticDoc?.sections.map((section) => (
                  <section key={section.id} id={section.id} className="scroll-mt-28 space-y-4">
                    <h2 className="text-heading-4 text-secondary">{section.heading}</h2>
                    {section.paragraphs.map((para) => (
                      <p key={para} className="text-tagline-1 text-background-14/75 leading-relaxed">
                        {para}
                      </p>
                    ))}
                    {section.bullets && section.bullets.length > 0 && (
                      <ul className="space-y-2.5 rounded-2xl bg-background-4 p-5">
                        {section.bullets.map((bullet) => (
                          <li
                            key={bullet}
                            className="text-tagline-2 text-secondary/85 flex items-start gap-2.5 leading-relaxed"
                          >
                            <span className="bg-primary-500 mt-2 size-1.5 shrink-0 rounded-full" />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))
              )}

              <div className="border-stroke-1 rounded-2xl border bg-background-4 p-5">
                <p className="text-tagline-2 text-secondary font-medium">
                  Need a countersigned Enterprise MSA, DPA, or vendor security questionnaire?
                </p>
                <p className="text-tagline-3 text-background-14/65 mt-1">
                  Contact our legal &amp; compliance desk at{' '}
                  <a
                    href="mailto:legal@masterhrms.com"
                    className="text-primary-600 font-medium hover:underline"
                  >
                    legal@masterhrms.com
                  </a>{' '}
                  or submit a request via our{' '}
                  <Link href="/contact" className="text-primary-600 font-medium hover:underline">
                    Contact page
                  </Link>
                  .
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>
      <div className="print:hidden">
        <CTA />
      </div>
    </>
  );
}
