'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_ADDONS, type HrmsAddonSpec } from '@/src/data/hrms-site-data';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';

const CATEGORIES = [
  'All',
  'Core HR',
  'Payroll & Benefits',
  'Attendance & Plant',
  'Compliance',
  'Talent & AI',
  'ERP & Integrations',
] as const;

export default function AddonsMarketplacePage() {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [search, setSearch] = useState('');

  const filtered: HrmsAddonSpec[] = useMemo(() => {
    return HRMS_ADDONS.filter((a) => {
      const catOk = category === 'All' || a.category === category;
      const q = search.trim().toLowerCase();
      const qOk =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.tier.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [category, search]);

  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Modular Enterprise Marketplace</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[840px]">
                Enterprise Power Add-ons &amp; Modular Business Extensions
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Activate specialized HR, Compliance, Shop-Floor, AI, and ERP modules per tenant
                without paying for shelfware or migrating platforms.
              </p>
            </TextReveal>
          </div>

          {/* Search & Category Filter Bar */}
          <div className="border-stroke-1 flex flex-col items-center justify-between gap-4 rounded-[20px] border bg-white p-4 lg:flex-row">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    'text-tagline-3 cursor-pointer rounded-full border px-3.5 py-1.5 transition-colors',
                    category === cat
                      ? 'border-secondary bg-secondary text-white'
                      : 'border-stroke-1 text-secondary/75 hover:border-secondary/40 bg-background-4'
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search WhatsApp ESS, CLRA, Tally, Appraisals, Kiosk..."
              aria-label="Search enterprise add-ons"
              className="border-stroke-1 text-tagline-2 text-secondary placeholder:text-secondary/50 w-full rounded-full border bg-background-4 px-4 py-2 focus:border-secondary/60 focus:outline-none lg:w-72"
            />
          </div>

          {/* Add-on Cards Grid */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((addon) => (
              <div
                key={addon.slug}
                className="border-stroke-1 flex flex-col justify-between rounded-[20px] border bg-white p-6 transition-all duration-300 hover:border-secondary/35"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Image
                        src={addon.icon}
                        alt={addon.name}
                        width={44}
                        height={44}
                        className="border-stroke-1 size-11 rounded-xl border bg-background-4 object-contain p-1.5"
                      />
                      <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-3 py-1 font-medium">
                        {addon.tier}
                      </span>
                    </div>
                    <span className="border-stroke-1 text-tagline-3 text-secondary/70 rounded-full border bg-background-4 px-2.5 py-0.5">
                      {addon.category}
                    </span>
                  </div>

                  <h2 className="text-heading-5 text-secondary">{addon.name}</h2>
                  <p className="text-tagline-2 text-background-14/65">{addon.summary}</p>

                  <ul className="space-y-2 pt-1">
                    {addon.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <CheckIcon className="stroke-secondary mt-0.5 size-4 shrink-0" />
                        <span className="text-tagline-3 text-secondary/80">{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border-stroke-1 mt-6 flex items-center justify-between border-t pt-4">
                  <span className="text-tagline-3 text-background-14/55">Per-tenant entitlement</span>
                  <Link
                    href="/book-demo"
                    className="text-tagline-2 text-primary-600 font-medium hover:underline"
                  >
                    Request Add-on →
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
            <Link href="/pricing">
              <ButtonPrimary>See Included Plan Tiers</ButtonPrimary>
            </Link>
            <Link href="/book-demo">
              <ButtonWhite>Request Custom Enterprise Bundle</ButtonWhite>
            </Link>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
