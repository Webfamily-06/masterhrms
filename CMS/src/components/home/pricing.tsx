'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import { ArrowRightIcon, CheckIcon, GradientCircleIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { cn } from '@/src/utils/cn';
import NumberFlow from '@number-flow/react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

interface PlanEntry {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  monthlyInr: number;
  yearlyInr: number;
  perExtraEmpInr: number;
  includedEmployees: number;
  isPopular?: boolean;
  features: string[];
}

const DEFAULT_PLANS: PlanEntry[] = [
  {
    id: 'starter-cloud',
    name: 'Starter Cloud',
    subtitle: 'Up to 50 employees · Core HRMS & India Payroll',
    description:
      'Built for startups and growing SMBs that want clean Employee Master, Attendance, Leave Sandwich Rules, India Statutory Payroll (PF/ESI/PT/TDS), and Employee Self-Service.',
    monthlyInr: 2999,
    yearlyInr: 29990,
    perExtraEmpInr: 49,
    includedEmployees: 50,
    features: [
      'Core HR, Multi-Branch Org Tree & 5-Step Onboarding',
      'Attendance, Shift Rosters, Regularizations & Timesheets',
      'Leave Policies, Sandwich Rule Engine & Balance Ledger',
      'Automated Payroll Runs, PDF Payslips & IT Declarations',
      'India Statutory Core (EPF ECR, ESIC, PT, LWF, Form 16)',
      'Complete Employee Self-Service Portal',
      'Built-In Team Chat, Announcements, Todo & Gantt',
      'Role-Based Access Control (RBAC) & TOTP 2FA',
    ],
  },
  {
    id: 'growth-enterprise',
    name: 'Growth Enterprise',
    subtitle: 'Up to 250 employees · Full Talent, Biometrics & Analytics',
    description:
      'Designed for scaling enterprises and multi-location teams needing Recruitment ATS, Pre-boarding KYC, 360° Appraisals, Biometric Device Sync, WhatsApp ESS, and Smart Reports.',
    monthlyInr: 7999,
    yearlyInr: 79990,
    perExtraEmpInr: 59,
    includedEmployees: 250,
    isPopular: true,
    features: [
      'Everything in Starter Cloud + Unlimited Branches',
      'Full Recruitment ATS, SEO Career Portal & Offer Templates',
      'Biometric Device Manager (ZKTeco / eSSL) + Smart Selfie & Kiosk',
      '360° Appraisal Cycles, OKRs, 9-Box Grid & Continuous Feedback',
      'LMS Training, Certifications & Public QR Verification',
      'Enterprise Asset Management, Depreciation & QR Handover',
      'WhatsApp ESS Bot, Engagement eNPS & POSH Statutory Calendar',
      'TallyPrime XML Bridge, Bank H2H Payouts & Custom Subdomain',
    ],
  },
  {
    id: 'enterprise-sovereign',
    name: 'Enterprise Sovereign',
    subtitle: 'Unlimited scale · Plant Ops, CLRA, AI & Dedicated SLA',
    description:
      'Complete multi-entity HR, Payroll, Plant Operations, CLRA Contract Labour, 6-Language Vernacular Mode, Predictive People AI, Public API/Webhooks, and 99.9% SLA governance.',
    monthlyInr: 18999,
    yearlyInr: 189990,
    perExtraEmpInr: 69,
    includedEmployees: 500,
    features: [
      'Everything in Growth Enterprise + Multi-Entity Governance',
      'All Enterprise Power Add-ons Included',
      'Plant Operations (Visitor Gate, Canteen Subsidy, PPE) & CLRA',
      'Blue-Collar Vernacular Worker Mode (6 Indian Languages)',
      'Earned Wage Access (EWA), Benefits (GMC/NPS/ESOP) & Exit 2.0',
      'People Analytics, Flight-Risk AI Copilot & Succession Matrix',
      'Enterprise SAML SSO / SCIM, Public REST API & Outbound Webhooks',
      'Dedicated Implementation Engineer & 99.9% Uptime SLA',
    ],
  },
];

const USD_RATE = 84;

const Pricing = ({ asPageHeading = false }: { asPageHeading?: boolean }) => {
  const [plans, setPlans] = useState<PlanEntry[]>(DEFAULT_PLANS);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_PLANS[1].id);
  const [isYearly, setIsYearly] = useState(true);
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [headcount, setHeadcount] = useState<number>(100);
  const [isLiveSynced, setIsLiveSynced] = useState(false);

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
          const mapped: PlanEntry[] = data.plans
            .filter((p: any) => p?.name)
            .map((p: any, idx: number) => {
              const fallback = DEFAULT_PLANS[idx % DEFAULT_PLANS.length] || DEFAULT_PLANS[0];
              const monthly = Number(p.pricing?.['1_month']?.price ?? 0);
              const yearly = Number(p.pricing?.['1_year']?.price ?? monthly * 10);
              const limit = Number(p.combinedUserLimit || fallback.includedEmployees);
              const rawFeatures = Array.isArray(p.features)
                ? p.features
                    .map((f: any) => (typeof f === 'string' ? f : f?.name || f?.label))
                    .filter(Boolean)
                : [];
              return {
                id: p.id || fallback.id,
                name: p.name,
                subtitle: p.isTrial
                  ? `${p.trialDays || 3}-Day Free Trial · Full Sandbox Access`
                  : limit > 0
                    ? `Up to ${limit.toLocaleString()} employees · ${p.isPopular ? 'Most Popular' : 'Enterprise Cloud'}`
                    : fallback.subtitle,
                description:
                  p.description && !String(p.description).toLowerCase().includes('bluetooth')
                    ? p.description
                    : fallback.description,
                monthlyInr: monthly >= 0 ? monthly : fallback.monthlyInr,
                yearlyInr: yearly >= 0 ? yearly : fallback.yearlyInr,
                perExtraEmpInr: Number(p.pricePerUser ?? fallback.perExtraEmpInr),
                includedEmployees: limit > 0 ? limit : fallback.includedEmployees,
                isPopular: Boolean(p.isPopular),
                features: rawFeatures.length > 0 ? rawFeatures.slice(0, 10) : fallback.features,
              };
            });
          if (mapped.length > 0) {
            setPlans(mapped);
            setIsLiveSynced(true);
            setSelectedId((prev) => {
              if (mapped.some((m) => m.id === prev)) return prev;
              const popular = mapped.find((m) => m.isPopular) || mapped[0];
              return popular.id;
            });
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

  const currentPlan = useMemo(
    () => plans.find((p) => p.id === selectedId) || plans[0],
    [plans, selectedId]
  );

  const extraEmployees = Math.max(0, headcount - currentPlan.includedEmployees);
  const rawBaseInr = isYearly ? Math.round(currentPlan.yearlyInr / 12) : currentPlan.monthlyInr;
  const rawTotalInr = rawBaseInr + extraEmployees * currentPlan.perExtraEmpInr;
  const displayMonthly =
    currency === 'INR' ? rawTotalInr : Math.max(19, Math.round(rawTotalInr / USD_RATE));
  const displayPrice = isYearly ? displayMonthly * 12 : displayMonthly;
  const symbol = currency === 'INR' ? '₹' : '$';

  return (
    <section className="pt-20 md:pt-25 lg:pt-39">
      <div className="main-container overflow-hidden">
        <div className="space-y-10 lg:space-y-14">
          <div className="space-y-6">
            <div className="space-y-5 text-center">
              <RevealAnimation delay={0.1}>
                <BadgePrimary>
                  {isLiveSynced ? 'Transparent Pricing · Live Plans Synced' : 'Transparent Pricing'}
                </BadgePrimary>
              </RevealAnimation>

              <div className="space-y-3">
                <TextReveal delay={0.2} immediate={asPageHeading}>
                  {asPageHeading ? (
                    <h1>Simple HRMS pricing that scales with your headcount</h1>
                  ) : (
                    <h2>Simple HRMS pricing that scales with your headcount</h2>
                  )}
                </TextReveal>
                <TextReveal delay={0.3} immediate={asPageHeading}>
                  <p className="text-background-14/60 mx-auto max-w-[620px]">
                    Start with Core HR &amp; India Statutory Payroll — activate modular Enterprise Add-ons only when your teams need them.
                  </p>
                </TextReveal>
              </div>
            </div>

            {/* Billing Cycle + Currency Controls */}
            <RevealAnimation delay={0.4}>
              <div className="flex flex-wrap items-center justify-center gap-6">
                <label className="inline-flex cursor-pointer items-center">
                  <span className="text-tagline-2 text-secondary me-2.5 font-normal select-none">
                    Monthly
                  </span>
                  <input
                    type="checkbox"
                    checked={isYearly}
                    onChange={(e) => setIsYearly(e.target.checked)}
                    className="peer sr-only"
                    aria-label="Toggle annual billing"
                  />
                  <div className="bg-secondary peer peer-checked:after:border-buffer after:shadow-16 relative h-6 w-11.5 rounded-full peer-focus:outline-0 after:absolute after:inset-s-[2px] after:top-1/2 after:size-5 after:-translate-y-1/2 after:rounded-full after:bg-(image:--color-gradient-14) after:transition-all after:content-[''] peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full" />
                  <span className="text-tagline-2 text-secondary ms-2.5 font-normal select-none">
                    Annual{' '}
                    <span className="text-primary-600 font-medium">(Save 2 Months)</span>
                  </span>
                </label>

                <div className="border-stroke-1 inline-flex rounded-full border bg-white p-1">
                  {(['INR', 'USD'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setCurrency(curr)}
                      className={cn(
                        'text-tagline-3 cursor-pointer rounded-full px-3.5 py-1 transition-colors',
                        currency === curr
                          ? 'bg-secondary text-white'
                          : 'text-secondary/70 hover:text-secondary'
                      )}
                    >
                      {curr === 'INR' ? '₹ INR' : '$ USD'}
                    </button>
                  ))}
                </div>
              </div>
            </RevealAnimation>
          </div>

          <div className="mx-auto grid max-w-[1060px] grid-cols-12 items-start justify-center gap-y-6 md:gap-x-8 lg:gap-x-10">
            {/* Left Selector + Headcount Estimator */}
            <RevealAnimation
              asChild={false}
              delay={0.45}
              direction="left"
              offset={50}
              className="col-span-12 space-y-6 md:col-span-5"
            >
              <div className="bg-background-4 space-y-2 rounded-[20px] p-2">
                {plans.map((plan) => {
                  const isActive = currentPlan.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedId(plan.id)}
                      data-active={isActive ? 'true' : 'false'}
                      className="group flex w-full cursor-pointer items-center justify-between gap-x-4 rounded-xl px-5 py-4 transition-colors hover:bg-white data-[active=true]:bg-white"
                    >
                      <div className="space-y-1 text-left">
                        <div className="flex items-center gap-2">
                          <span className="text-tagline-1 text-secondary font-medium">{plan.name}</span>
                          {plan.isPopular && (
                            <span className="text-tagline-3 rounded-full bg-primary-50 px-2.5 py-0.5 text-primary-700">
                              Popular
                            </span>
                          )}
                        </div>
                        <p className="text-tagline-3 text-background-14/60">{plan.subtitle}</p>
                      </div>

                      <span
                        className={cn(
                          'bg-secondary flex size-8 shrink-0 items-center justify-center rounded-full transition-all duration-500 ease-in-out',
                          isActive ? 'scale-100' : 'scale-0'
                        )}
                      >
                        <ArrowRightIcon className="size-4 stroke-white" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Interactive Employee Headcount Estimator */}
              <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-tagline-2 text-secondary font-medium">
                    Estimated Workforce Size
                  </span>
                  <span className="text-tagline-1 text-primary-600 font-medium">
                    {headcount.toLocaleString()} employees
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={2000}
                  step={10}
                  value={headcount}
                  onChange={(e) => setHeadcount(Number(e.target.value))}
                  aria-label="Employee headcount estimator"
                  className="accent-primary-500 w-full cursor-pointer"
                />
                <div className="text-tagline-3 text-background-14/60 flex justify-between">
                  <span>10</span>
                  <span>250</span>
                  <span>1,000</span>
                  <span>2,000+</span>
                </div>
                <p className="text-tagline-3 text-background-14/65">
                  {extraEmployees > 0
                    ? `Includes ${currentPlan.includedEmployees} employees + ${extraEmployees.toLocaleString()} additional seats.`
                    : `All ${headcount.toLocaleString()} employees fit within ${currentPlan.name} base allowance (${currentPlan.includedEmployees} seats).`}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
                <span className="flex items-center gap-x-1">
                  <GradientCircleIcon />
                  <span className="text-tagline-2 text-secondary font-inter-tight font-normal italic">
                    Free guided trial
                  </span>
                </span>
                <span className="flex items-center gap-x-1">
                  <GradientCircleIcon />
                  <span className="text-tagline-2 text-secondary font-inter-tight font-normal italic">
                    Zero hidden setup fee
                  </span>
                </span>
              </div>
            </RevealAnimation>

            {/* Right Pricing Detail Card */}
            <RevealAnimation
              asChild={false}
              delay={0.55}
              direction="right"
              offset={50}
              className="col-span-12 md:col-span-7"
            >
              <div className="border-stroke-1 space-y-10 rounded-[20px] border bg-white px-6 py-8 md:px-8">
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="border-stroke-3 text-tagline-2 text-secondary font-inter-tight rounded-full border px-3.5 py-1 font-normal">
                      {currentPlan.name}
                    </span>
                    <span className="text-tagline-3 text-background-14/60">
                      +18% GST applicable in India
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-heading-6 text-secondary">Estimated Plan Total</h3>
                      <div className="text-right">
                        <h3 className="text-heading-4 text-secondary font-medium">
                          {symbol}
                          <NumberFlow
                            value={displayPrice}
                            format={{
                              useGrouping: true,
                              maximumFractionDigits: 0,
                              minimumFractionDigits: 0,
                            }}
                            transformTiming={{ duration: 600, easing: 'ease-out' }}
                          />
                          <span className="text-tagline-2 text-secondary/60 font-inter-tight font-normal">
                            {isYearly ? '/year' : '/month'}
                          </span>
                        </h3>
                        {isYearly && (
                          <p className="text-tagline-3 text-background-14/60">
                            Equivalent to {symbol}
                            {displayMonthly.toLocaleString()}/month billed annually
                          </p>
                        )}
                      </div>
                    </div>
                    <p className="text-tagline-2 text-background-14/65">{currentPlan.description}</p>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <Link href="/signup" className="flex-1">
                      <ButtonPrimary
                        className="w-full"
                        textClassName="text-center flex-1 px-0! pr-8!"
                      >
                        Start Free Trial
                      </ButtonPrimary>
                    </Link>
                    <Link href="/book-demo" className="sm:w-auto">
                      <ButtonWhite className="w-full sm:w-auto">Book Custom Quote</ButtonWhite>
                    </Link>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="text-heading-6 text-secondary">What&apos;s included:</h4>
                  <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    {currentPlan.features.map((item) => (
                      <li key={item} className="flex items-start gap-x-2.5">
                        <span className="border-stroke-3 mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border p-0.5">
                          <CheckIcon className="stroke-secondary size-3.5" />
                        </span>
                        <span className="text-tagline-2 text-secondary font-inter-tight font-normal">
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </RevealAnimation>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Pricing;
