'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { CheckIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { HRMS_INTEGRATIONS, INTEGRATION_ICONS } from '@/src/data/hrms-site-data';
import { cn } from '@/src/utils/cn';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';

const INTEGRATION_CATEGORIES = [
  'All',
  'Hardware & Attendance',
  'Accounting & Finance',
  'Communication & ESS',
  'Security & Identity',
  'India Statutory',
  'Cloud & Storage',
  'Payments & Billing',
  'ERP & Commerce',
  'Developer Platform',
] as const;

export default function IntegrationsPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    return HRMS_INTEGRATIONS.filter((item) => {
      const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
      const q = query.trim().toLowerCase();
      const matchesQ =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [selectedCategory, query]);

  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          {/* Header */}
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Connected HR &amp; Finance Ecosystem</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                Connect biometrics, TallyPrime, banks, WhatsApp, and SSO effortlessly
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Every native integration inside MasterHRMS is built to eliminate manual CSV imports,
                double-entry accounting, and third-party middleware fees.
              </p>
            </TextReveal>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/book-demo">
                <ButtonPrimary>Request Custom Integration</ButtonPrimary>
              </Link>
              <Link href="/developer">
                <ButtonWhite>Explore REST API &amp; Webhooks</ButtonWhite>
              </Link>
            </div>
          </div>

          {/* Search & Category Filter */}
          <div className="border-stroke-1 flex flex-col items-center justify-between gap-4 rounded-[20px] border bg-white p-4 lg:flex-row">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {INTEGRATION_CATEGORIES.map((cat) => (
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
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter ZKTeco, Tally, WhatsApp, SSO..."
              aria-label="Filter integrations"
              className="border-stroke-1 text-tagline-2 text-secondary placeholder:text-secondary/50 w-full rounded-full border bg-background-4 px-4 py-2 focus:border-secondary/60 focus:outline-none lg:w-72"
            />
          </div>

          {/* Integrations Grid */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => (
              <div
                key={item.name}
                className="border-stroke-1 flex flex-col justify-between rounded-[20px] border bg-white p-6 transition-all duration-300 hover:border-secondary/35"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <Image
                      src={INTEGRATION_ICONS[item.name] || '/addons-icons/Webhook.png'}
                      alt={item.name}
                      width={44}
                      height={44}
                      className="border-stroke-1 size-11 rounded-xl border bg-background-4 object-contain p-1.5"
                    />
                    <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                      {item.category}
                    </span>
                  </div>
                  <h2 className="text-heading-5 text-secondary">{item.name}</h2>
                  <p className="text-tagline-2 text-background-14/65">{item.description}</p>
                </div>
                <div className="border-stroke-1 mt-6 flex items-center justify-between border-t pt-4">
                  <span className="text-tagline-3 text-secondary/70 flex items-center gap-1.5">
                    <CheckIcon className="stroke-secondary size-3.5" />
                    Tenant-Scoped &amp; Audited
                  </span>
                  <Link
                    href={
                      item.name.includes('Biometric')
                        ? '/downloads'
                        : item.category === 'Developer Platform'
                          ? '/developer'
                          : '/book-demo'
                    }
                    className="text-tagline-3 text-primary-600 font-medium hover:underline"
                  >
                    {item.name.includes('Biometric')
                      ? 'Download Sync →'
                      : item.category === 'Developer Platform'
                        ? 'API Docs →'
                        : 'Configure →'}
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {filtered.length === 0 && (
            <div className="border-stroke-1 rounded-[20px] border bg-white p-10 text-center">
              <p className="text-heading-6 text-secondary">No integrations match your filter.</p>
              <p className="text-tagline-2 text-background-14/65 mt-2">
                Need a custom ERP or legacy connector? Use our Public REST API &amp; signed Webhooks
                or talk to our solutions team.
              </p>
            </div>
          )}

          {/* Enterprise Hub Spotlight */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-7">
              <BadgePrimary>Hardware &amp; Shop-Floor</BadgePrimary>
              <h3 className="text-heading-4 text-secondary">
                Direct Biometric Device Manager (Zero Middleware Fees)
              </h3>
              <p className="text-tagline-2 text-background-14/65">
                Sync ZKTeco, eSSL, and ADMS attendance terminals directly into MasterHRMS over HTTPS
                with automatic punch de-duplication, multi-plant monitoring, and Windows/Linux
                installers.
              </p>
              <div className="pt-2">
                <Link href="/downloads">
                  <ButtonWhite>Go to Downloads Hub</ButtonWhite>
                </Link>
              </div>
            </div>

            <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-7">
              <BadgePrimary>Developer Platform</BadgePrimary>
              <h3 className="text-heading-4 text-secondary">
                Tenant-Scoped REST API, Signed Webhooks &amp; SAML SSO
              </h3>
              <p className="text-tagline-2 text-background-14/65">
                Generate rotated tenant API keys, subscribe to real-time employee/leave/payroll
                webhook events, and provision users automatically via SCIM and SAML 2.0.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/developer">
                  <ButtonWhite>Developer Reference</ButtonWhite>
                </Link>
                <Link href="/security">
                  <ButtonWhite>Security &amp; Trust Center</ButtonWhite>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
