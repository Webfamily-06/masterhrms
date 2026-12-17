'use client';

import { cn } from '@/src/utils/cn';
import NumberFlow from '@number-flow/react';
import {
  ArrowRight,
  Check,
  CreditCard,
  Receipt,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

interface PlanEntry {
  id: string;
  tierKey: 'starter' | 'growth' | 'sovereign';
  name: string;
  eyebrow?: string;
  description: string;
  monthlyInr: number;
  yearlyInr: number;
  perExtraEmpInr: number;
  includedEmployees: number;
  trialDays: number;
  isPopular?: boolean;
  priorTierLabel?: string;
  diffFeatures: string[];
  ctaLabel: string;
  ctaHref: string;
}

const DEFAULT_PLANS: PlanEntry[] = [
  {
    id: 'starter',
    tierKey: 'starter',
    name: 'Starter Cloud',
    description:
      'Essential HR records, attendance schedules, leave policies, and compliant India payroll for small teams.',
    monthlyInr: 199,
    yearlyInr: 1990,
    perExtraEmpInr: 49,
    includedEmployees: 10,
    trialDays: 3,
    diffFeatures: [
      'Up to 10 employees in one workspace',
      'Core employee directory & 5-step onboarding',
      'Shift rosters, leave sandwich rules & attendance logs',
      'Automated monthly payroll & PF/ESI/PT/TDS compliance',
    ],
    ctaLabel: 'Start 3-day free trial',
    ctaHref: '/contact',
  },
  {
    id: 'growth',
    tierKey: 'growth',
    name: 'Growth Enterprise',
    eyebrow: 'Recommended for growing teams',
    description:
      'Multi-branch hiring, biometric hardware sync, 360° performance cycles, and direct accounting exports.',
    monthlyInr: 399,
    yearlyInr: 3799,
    perExtraEmpInr: 59,
    includedEmployees: 50,
    trialDays: 3,
    isPopular: true,
    priorTierLabel: 'Starter Cloud',
    diffFeatures: [
      'Up to 50 employees across unlimited branches',
      'Recruitment ATS, career portal & pre-boarding KYC',
      'Biometric device sync (ZKTeco/eSSL), kiosk & 360° OKRs',
      'TallyPrime XML bridge, H2H bank payouts & WhatsApp ESS',
    ],
    ctaLabel: 'Choose Growth Enterprise',
    ctaHref: '/contact',
  },
  {
    id: 'sovereign',
    tierKey: 'sovereign',
    name: 'Enterprise Sovereign',
    description:
      'Multi-entity governance, factory floor operations, SAML SSO, REST API access, and a 99.9% uptime SLA.',
    monthlyInr: 799,
    yearlyInr: 7499,
    perExtraEmpInr: 69,
    includedEmployees: 250,
    trialDays: 3,
    priorTierLabel: 'Growth Enterprise',
    diffFeatures: [
      'Up to 250+ employees & multi-entity isolation',
      'Plant operations (gate pass, canteen, PPE) & CLRA compliance',
      'Earned Wage Access (EWA), ESOPs & 6-language worker mode',
      'SAML SSO / SCIM, public REST API & 99.9% SLA',
    ],
    ctaLabel: 'Schedule enterprise demo',
    ctaHref: '/book-demo',
  },
];

const USD_RATE = 84;

function computeSavingPct(monthly: number, yearly: number): number {
  const annualized = monthly * 12;
  if (annualized <= 0 || yearly >= annualized) return 0;
  return Math.round(((annualized - yearly) / annualized) * 100);
}

const Pricing = ({ asPageHeading = false }: { asPageHeading?: boolean }) => {
  const [plans, setPlans] = useState<PlanEntry[]>(DEFAULT_PLANS);
  const [isYearly, setIsYearly] = useState(true);
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [showEstimator, setShowEstimator] = useState(false);
  const [headcount, setHeadcount] = useState<number>(50);

  useEffect(() => {
    let mounted = true;
    const loadPlans = () => {
      fetch('/api/billing/public-plans', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!mounted || !data || !Array.isArray(data.plans) || data.plans.length === 0) return;
          if (data.currency === 'USD' || data.currency === 'INR') {
            setCurrency(data.currency);
          }

          const filtered = data.plans.filter(
            (p: any) => p?.name && p.id !== 'custom-flex' && p.planType !== 'custom'
          );

          const sourceList = filtered.length >= 3 ? filtered.slice(0, 3) : data.plans.slice(0, 3);
          const mapped: PlanEntry[] = sourceList.map((p: any, idx: number) => {
            const fallback = DEFAULT_PLANS[idx] || DEFAULT_PLANS[0];
            const monthly = Number(p.pricing?.['1_month']?.price ?? fallback.monthlyInr);
            const yearly = Number(
              p.pricing?.['1_year']?.price ?? (monthly > 0 ? monthly * 10 : fallback.yearlyInr)
            );
            const limit = Number(p.combinedUserLimit || fallback.includedEmployees);
            const trialDays = Number(p.trialDays ?? fallback.trialDays);

            const baseDiff = [...fallback.diffFeatures];
            if (limit > 0) {
              if (idx === 0) {
                baseDiff[0] = `Up to ${limit.toLocaleString()} employees in one workspace`;
              } else if (idx === 1) {
                baseDiff[0] = `Up to ${limit.toLocaleString()} employees across unlimited branches`;
              } else {
                baseDiff[0] = `Up to ${limit.toLocaleString()}+ employees & multi-entity governance`;
              }
            }

            return {
              id: p.id || fallback.id,
              tierKey: fallback.tierKey,
              name: p.name || fallback.name,
              eyebrow: p.isPopular ? 'Recommended for growing teams' : undefined,
              description:
                p.description && !String(p.description).toLowerCase().includes('bluetooth')
                  ? p.description
                  : fallback.description,
              monthlyInr: monthly > 0 ? monthly : fallback.monthlyInr,
              yearlyInr: yearly > 0 ? yearly : fallback.yearlyInr,
              perExtraEmpInr: Number(p.pricePerUser ?? fallback.perExtraEmpInr),
              includedEmployees: limit > 0 ? limit : fallback.includedEmployees,
              trialDays: trialDays > 0 ? trialDays : fallback.trialDays,
              isPopular: Boolean(p.isPopular ?? fallback.isPopular),
              priorTierLabel: idx === 0 ? undefined : sourceList[idx - 1]?.name || fallback.priorTierLabel,
              diffFeatures: baseDiff,
              ctaLabel:
                idx === 0
                  ? `Start ${trialDays > 0 ? trialDays : 3}-day free trial`
                  : idx === 1
                    ? `Choose ${p.name || 'Growth Enterprise'}`
                    : 'Schedule enterprise demo',
              ctaHref: idx === 2 ? '/book-demo' : '/contact',
            };
          });

          if (mapped.length > 0) {
            setPlans(mapped);
          }
        })
        .catch(() => {});
    };

    loadPlans();
    window.addEventListener('focus', loadPlans);
    return () => {
      mounted = false;
      window.removeEventListener('focus', loadPlans);
    };
  }, []);

  const maxYearlySavingPct = useMemo(
    () => Math.max(...plans.map((p) => computeSavingPct(p.monthlyInr, p.yearlyInr))),
    [plans]
  );

  const hasTrialPlan = useMemo(() => plans.some((p) => p.trialDays > 0), [plans]);
  const symbol = currency === 'INR' ? '₹' : '$';

  const formatAmount = (inr: number) =>
    currency === 'INR' ? inr : Math.max(1, Math.round(inr / USD_RATE));

  return (
    <section className="pt-8 pb-8 md:pt-12 lg:pt-14">
      <div className="main-container">
        <div className="space-y-7">
          {/* Header */}
          <div className="space-y-6 text-center">
            <div className="space-y-3">
              {asPageHeading ? (
                <h1 className="text-secondary text-4xl font-bold tracking-tight md:text-5xl">
                  Simple HRMS pricing built for your team size
                </h1>
              ) : (
                <h2 className="text-secondary text-3xl font-bold tracking-tight md:text-4xl">
                  Simple HRMS pricing built for your team size
                </h2>
              )}
              <p className="text-secondary/85 mx-auto max-w-[600px] text-base">
                Pick the tier that fits your stage today and add specialized enterprise modules only when you need them.
              </p>
            </div>

            {/* Clear Monthly / Yearly Switch + Currency Switch (Rule 1 >= 44px, Neutral accents) */}
            <div className="flex flex-wrap items-center justify-center gap-4">
              <div
                role="group"
                aria-label="Billing cycle"
                className="border-stroke-1 bg-background-4 inline-flex items-center rounded-xl border p-1"
              >
                <button
                  type="button"
                  onClick={() => setIsYearly(false)}
                  className={cn(
                    'min-h-11 cursor-pointer rounded-lg px-4 py-2 text-base font-medium transition-colors',
                    !isYearly ? 'bg-white text-secondary' : 'text-secondary/80 hover:text-secondary'
                  )}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setIsYearly(true)}
                  className={cn(
                    'min-h-11 flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-base font-medium transition-colors',
                    isYearly ? 'bg-white text-secondary' : 'text-secondary/80 hover:text-secondary'
                  )}
                >
                  <span>Yearly</span>
                  {maxYearlySavingPct > 0 && (
                    <span className="border-stroke-1 bg-background-4 text-secondary rounded-md border px-2 py-0.5 text-xs font-semibold">
                      Save up to {maxYearlySavingPct}%
                    </span>
                  )}
                </button>
              </div>

              <div
                role="group"
                aria-label="Currency"
                className="border-stroke-1 inline-flex rounded-xl border bg-white p-1"
              >
                {(['INR', 'USD'] as const).map((curr) => (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => setCurrency(curr)}
                    className={cn(
                      'min-h-11 cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                      currency === curr
                        ? 'bg-secondary text-white'
                        : 'text-secondary/80 hover:text-secondary'
                    )}
                  >
                    {curr === 'INR' ? '₹ INR' : '$ USD'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3-Column Flat Plan Comparison Cards (Von Restorff: ONLY Growth CTA button uses brand accent) */}
          <div className="mx-auto grid max-w-[1140px] grid-cols-1 items-stretch gap-7 lg:grid-cols-3">
            {plans.map((plan) => {
              const isHighlighted = Boolean(plan.isPopular);
              const extraEmployees = showEstimator
                ? Math.max(0, headcount - plan.includedEmployees)
                : 0;
              const extraCostPerMonth = extraEmployees * plan.perExtraEmpInr;
              const rawBilledInr = isYearly
                ? plan.yearlyInr + extraCostPerMonth * 12
                : plan.monthlyInr + extraCostPerMonth;
              const displayBilledPrice = formatAmount(rawBilledInr);
              const perMonthEquivalent = isYearly
                ? Math.round(displayBilledPrice / 12)
                : displayBilledPrice;
              const savingPct = computeSavingPct(plan.monthlyInr, plan.yearlyInr);
              const actionUrl = `${plan.ctaHref}?plan=${encodeURIComponent(plan.id)}&cycle=${isYearly ? 'yearly' : 'monthly'}`;

              return (
                <div
                  key={plan.id}
                  className={cn(
                    'flex flex-col justify-between rounded-2xl p-6 md:p-7',
                    isHighlighted
                      ? 'border-secondary border-2 bg-white'
                      : 'border-stroke-1 bg-background-4 border'
                  )}
                >
                  <div className="space-y-4">
                    {/* Tier Identity */}
                    <div className="space-y-1.5">
                      {isHighlighted && plan.eyebrow ? (
                        <p className="text-secondary text-xs font-semibold tracking-wide uppercase">
                          {plan.eyebrow}
                        </p>
                      ) : (
                        <p className="text-secondary/75 text-xs font-medium uppercase">
                          {plan.tierKey === 'starter' ? 'Core HRMS' : 'Multi-Entity'}
                        </p>
                      )}
                      <h3 className="text-secondary text-xl font-semibold">{plan.name}</h3>
                      <p className="text-secondary/80 min-h-[44px] text-sm leading-relaxed">
                        {plan.description}
                      </p>
                    </div>

                    {/* Hero Billed Price */}
                    <div className="border-stroke-1 space-y-1.5 border-y py-4">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-secondary text-4xl font-bold tracking-tight tabular-nums md:text-[42px]">
                          {symbol}
                          <NumberFlow
                            value={displayBilledPrice}
                            format={{
                              useGrouping: true,
                              maximumFractionDigits: 0,
                              minimumFractionDigits: 0,
                            }}
                            transformTiming={{ duration: 400, easing: 'ease-out' }}
                          />
                        </span>
                        <span className="text-secondary/80 text-base font-medium">
                          {isYearly ? '/year' : '/month'}
                        </span>
                        {isYearly && savingPct > 0 && (
                          <span className="border-stroke-1 bg-background-4 text-secondary ml-auto rounded-md border px-2 py-0.5 text-xs font-semibold">
                            Save {savingPct}%
                          </span>
                        )}
                      </div>
                      <p className="text-secondary/80 text-sm tabular-nums">
                        {isYearly
                          ? `${symbol}${perMonthEquivalent.toLocaleString()}/month billed annually`
                          : `Billed monthly · ${symbol}${formatAmount(plan.yearlyInr).toLocaleString()}/year if annual`}
                      </p>
                    </div>

                    {/* Incremental Differences Only */}
                    <div className="space-y-3">
                      <p className="text-secondary text-xs font-semibold tracking-wide uppercase">
                        {plan.priorTierLabel
                          ? `Everything in ${plan.priorTierLabel}, plus:`
                          : 'Included in Starter:'}
                      </p>
                      <ul className="space-y-2.5">
                        {plan.diffFeatures.map((item) => (
                          <li key={item} className="flex items-start gap-2.5">
                            <Check className="text-secondary mt-0.5 size-4 shrink-0" />
                            <span className="text-secondary/90 text-sm leading-snug">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Action Specific to Each Plan */}
                  <div className="mt-6 space-y-2">
                    <Link
                      href={actionUrl}
                      className={cn(
                        'flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-base font-semibold transition-colors',
                        isHighlighted
                          ? 'bg-primary-600 hover:bg-primary-700 text-white'
                          : 'border-stroke-1 text-secondary hover:bg-secondary border bg-white hover:text-white'
                      )}
                    >
                      <span>{plan.ctaLabel}</span>
                      <ArrowRight className="size-4" />
                    </Link>
                    {asPageHeading && (
                      <a
                        href="#compare-plans"
                        className="text-secondary/80 hover:text-secondary flex min-h-11 items-center justify-center text-sm underline-offset-2 hover:underline"
                      >
                        Compare full feature table
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Truthful Reassurance Bar */}
          <div className="border-stroke-1 mx-auto flex max-w-[920px] flex-wrap items-center justify-center gap-x-8 gap-y-3 border-t pt-6 text-sm">
            <span className="text-secondary/85 flex items-center gap-2">
              <ShieldCheck className="text-secondary size-4 shrink-0" />
              Cancel anytime before next billing cycle
            </span>
            {hasTrialPlan && (
              <span className="text-secondary/85 flex items-center gap-2">
                <CreditCard className="text-secondary size-4 shrink-0" />
                No credit card needed for {plans[0]?.trialDays || 3}-day trial
              </span>
            )}
            <span className="text-secondary/85 flex items-center gap-2">
              <Receipt className="text-secondary size-4 shrink-0" />
              GST tax invoice included (+18% in India)
            </span>
          </div>

          {/* Optional Compact Headcount Estimator */}
          <div className="mx-auto max-w-[760px] text-center">
            <button
              type="button"
              onClick={() => setShowEstimator((v) => !v)}
              className="border-stroke-1 text-secondary hover:bg-background-4 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium transition-colors"
            >
              <SlidersHorizontal className="size-3.5" />
              {showEstimator
                ? `Estimating for ${headcount.toLocaleString()} employees (click to reset base tier)`
                : 'Calculate price for a larger workforce headcount'}
            </button>

            {showEstimator && (
              <div className="border-stroke-1 mt-4 space-y-3 rounded-xl border bg-white p-5 text-left">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-secondary font-medium">Workforce Headcount</span>
                  <span className="text-primary-700 font-semibold tabular-nums">
                    {headcount.toLocaleString()} employees
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={1000}
                  step={10}
                  value={headcount}
                  onChange={(e) => setHeadcount(Number(e.target.value))}
                  aria-label="Workforce headcount estimator"
                  className="accent-primary-600 w-full cursor-pointer"
                />
                <div className="text-secondary/55 flex justify-between text-xs tabular-nums">
                  <span>10</span>
                  <span>250</span>
                  <span>500</span>
                  <span>1,000+</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default Pricing;
