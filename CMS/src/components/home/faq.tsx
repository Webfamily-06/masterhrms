'use client';

import { useEffect, useState } from 'react';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import {
  Accordion,
  AccordionAction,
  AccordionContent,
  AccordionIcon,
  AccordionItem,
  AccordionTitle,
} from '@/src/components/shared/ui/accordion';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_FAQS } from '@/src/data/hrms-site-data';
import Link from 'next/link';

interface FaqItem {
  value: string;
  question: string;
  answer: string;
  category?: string;
  isActive?: boolean;
}

const FAQ = () => {
  const [items, setItems] = useState<FaqItem[]>(HRMS_FAQS.slice(0, 6));

  useEffect(() => {
    let isMounted = true;
    async function loadFaqs() {
      try {
        const res = await fetch('/api/cms/faqs');
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0 && isMounted) {
          const activeOnly = data
            .filter(
              (f: any) =>
                f.isActive !== false &&
                f.question &&
                !String(f.question).toLowerCase().includes('coding skills')
            )
            .map((f: any, idx: number) => ({
              value: f.id || `faq-${idx}`,
              question: f.question,
              answer: f.answer,
              category: f.category,
            }));
          if (activeOnly.length > 0) {
            setItems(activeOnly.slice(0, 6));
          }
        }
      } catch {
        // Fallback to HRMS_FAQS
      }
    }
    loadFaqs();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <section className="pt-20 md:pt-25 lg:pt-39">
      <div className="main-container">
        <div className="flex flex-col items-start justify-center gap-y-6 overflow-hidden lg:flex-row lg:gap-x-18 lg:gap-y-0">
          <RevealAnimation delay={0.1} direction="left" offset={100} className="w-full lg:w-1/2">
            <div className="space-y-10 text-center lg:text-left">
              <div className="space-y-5">
                <RevealAnimation delay={0.1}>
                  <BadgePrimary>Frequently Asked Questions</BadgePrimary>
                </RevealAnimation>

                <div className="space-y-3">
                  <TextReveal delay={0.2}>
                    <h2>Answers for HR, Payroll &amp; IT teams</h2>
                  </TextReveal>
                  <TextReveal delay={0.3}>
                    <p className="text-background-14/60 mx-auto max-w-[460px] lg:mx-0">
                      Everything you need to know about India statutory compliance, biometric
                      hardware sync, security architecture, pricing, and enterprise rollout.
                    </p>
                  </TextReveal>
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-3 lg:justify-start">
                <Link href="/faq">
                  <ButtonWhite>View all FAQs</ButtonWhite>
                </Link>
                <Link href="/book-demo">
                  <ButtonWhite>Talk to an HR specialist</ButtonWhite>
                </Link>
              </div>
            </div>
          </RevealAnimation>

          <RevealAnimation delay={0.2} direction="right" offset={100} className="w-full lg:w-1/2">
            <Accordion defaultOpen={items[0]?.value} className="space-y-4" aria-label="FAQ">
              {items.map((item) => (
                <AccordionItem
                  key={item.value}
                  value={item.value}
                  className="group rounded-[20px] bg-white px-4 md:px-6"
                >
                  <AccordionAction
                    showIcon={false}
                    className="flex w-full cursor-pointer items-center justify-between gap-x-4 pt-6 transition-all duration-400 ease-in-out group-data-[state=closed]:pb-6 group-data-[state=open]:pb-4 md:pt-8 md:group-data-[state=closed]:pb-8"
                  >
                    <AccordionTitle>{item.question}</AccordionTitle>
                    <AccordionIcon className="shrink-0" />
                  </AccordionAction>
                  <AccordionContent contentClassName="text-tagline-3 sm:text-tagline-2 font-inter-tight cursor-text pb-8 text-left">
                    {item.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default FAQ;
