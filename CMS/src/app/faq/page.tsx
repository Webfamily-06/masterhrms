'use client';

import { safeJsonLd } from "@/lib/safe-json-ld";
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import {
  Accordion,
  AccordionAction,
  AccordionContent,
  AccordionIcon,
  AccordionItem,
  AccordionTitle,
} from '@/src/components/shared/ui/accordion';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_FAQS } from '@/src/data/hrms-site-data';
import { cn } from '@/src/utils/cn';
import Link from 'next/link';
import { useMemo, useState } from 'react';

export default function FaqHubPage() {
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(HRMS_FAQS.map((f) => f.category)))],
    []
  );
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    return HRMS_FAQS.filter((item) => {
      const catOk = selectedCategory === 'All' || item.category === selectedCategory;
      const q = query.trim().toLowerCase();
      const qOk =
        !q ||
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [selectedCategory, query]);

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: HRMS_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema) }}
      />
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Knowledge &amp; Answers</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[780px]">Frequently Asked Questions</h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[640px]">
                Clear answers covering India statutory payroll, ZKTeco/eSSL biometric sync,
                WhatsApp ESS, multi-tenant security, migration timelines, and modular pricing.
              </p>
            </TextReveal>
          </div>

          {/* Search & Category Filter */}
          <div className="border-stroke-1 mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 rounded-[20px] border bg-white p-4 lg:flex-row">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    'text-tagline-3 cursor-pointer rounded-full border px-3.5 py-1.5 transition-colors',
                    selectedCategory === cat
                      ? 'border-secondary bg-secondary text-white'
                      : 'border-stroke-1 text-secondary/75 hover:border-secondary/40 bg-background-4'
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              id="faq-search"
              name="faqSearch"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search PF, Biometric, WhatsApp, RBAC..."
              aria-label="Search FAQs"
              className="border-stroke-1 text-tagline-2 text-secondary placeholder:text-secondary/50 w-full rounded-full border bg-background-4 px-4 py-2 focus:border-secondary/60 focus:outline-none lg:w-64"
            />
          </div>

          {/* Accordion List */}
          <div className="mx-auto max-w-4xl">
            {filtered.length > 0 ? (
              <Accordion
                key={`${selectedCategory}-${query}`}
                defaultOpen={filtered[0]?.value}
                className="space-y-4"
                aria-label="MasterHRMS FAQs"
              >
                {filtered.map((item) => (
                  <AccordionItem
                    key={item.value}
                    value={item.value}
                    className="border-stroke-1 group rounded-[20px] border bg-white px-5 md:px-7"
                  >
                    <AccordionAction
                      showIcon={false}
                      className="flex w-full cursor-pointer items-center justify-between gap-x-4 pt-6 transition-all duration-400 ease-in-out group-data-[state=closed]:pb-6 group-data-[state=open]:pb-4 md:pt-7 md:group-data-[state=closed]:pb-7"
                    >
                      <div className="space-y-1 text-left">
                        <span className="text-tagline-3 text-primary-700 font-medium">
                          {item.category}
                        </span>
                        <AccordionTitle>{item.question}</AccordionTitle>
                      </div>
                      <AccordionIcon className="shrink-0" />
                    </AccordionAction>
                    <AccordionContent contentClassName="text-tagline-2 font-inter-tight cursor-text pb-7 text-left text-background-14/75">
                      {item.answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            ) : (
              <div className="border-stroke-1 rounded-[20px] border bg-white p-10 text-center">
                <p className="text-heading-6 text-secondary">No questions match your search.</p>
                <p className="text-tagline-2 text-background-14/65 mt-2">
                  Ask our HR &amp; Payroll specialists directly for an immediate answer.
                </p>
              </div>
            )}
          </div>

          <div className="border-stroke-1 mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 rounded-[20px] border bg-white p-7 md:flex-row">
            <div>
              <h2 className="text-heading-5 text-secondary">Still have a specific requirement?</h2>
              <p className="text-tagline-2 text-background-14/65 mt-1">
                Explore our documentation or schedule a walkthrough tailored to your pay structure.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link href="/help-center">
                <ButtonWhite>Help Center</ButtonWhite>
              </Link>
              <Link href="/book-demo">
                <ButtonPrimary>Book Demo</ButtonPrimary>
              </Link>
            </div>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
