'use client';

import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import CTA from '@/src/components/shared/cta';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { ButtonPrimary, ButtonWhite } from '@/src/components/shared/ui/button';
import { cn } from '@/src/utils/cn';
import {
  Field,
  FieldDescription,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from '@/components/coss';
import Link from 'next/link';
import { useMemo, useState } from 'react';

const INR_CURRENCY_FORMAT: Intl.NumberFormatOptions = {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
};

function formatINR(amount: number) {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function calcNewRegimeTax(taxableIncome: number): number {
  // FY 2025-26 New Tax Regime slabs + Sec 87A rebate up to ₹12,00,000 taxable
  if (taxableIncome <= 1200000) return 0;
  let tax = 0;
  const slabs: [number, number, number][] = [
    [400000, 800000, 0.05],
    [800000, 1200000, 0.1],
    [1200000, 1600000, 0.15],
    [1600000, 2000000, 0.2],
    [2000000, 2400000, 0.25],
    [2400000, Infinity, 0.3],
  ];
  for (const [low, high, rate] of slabs) {
    if (taxableIncome > low) {
      tax += (Math.min(taxableIncome, high) - low) * rate;
    }
  }
  return tax * 1.04; // 4% Health & Education Cess
}

function calcOldRegimeTax(taxableIncome: number): number {
  if (taxableIncome <= 500000) return 0;
  let tax = 0;
  if (taxableIncome > 250000) tax += (Math.min(taxableIncome, 500000) - 250000) * 0.05;
  if (taxableIncome > 500000) tax += (Math.min(taxableIncome, 1000000) - 500000) * 0.2;
  if (taxableIncome > 1000000) tax += (taxableIncome - 1000000) * 0.3;
  return tax * 1.04;
}

export default function CtcPayrollCalculatorPage() {
  const [annualCtc, setAnnualCtc] = useState(1200000);
  const [basicPercent, setBasicPercent] = useState(40);
  const [isMetro, setIsMetro] = useState(true);
  const [epfCapped, setEpfCapped] = useState(true);
  const [monthlyPt, setMonthlyPt] = useState(200);
  const [section80c, setSection80c] = useState(150000);

  const result = useMemo(() => {
    const basicAnnual = (annualCtc * basicPercent) / 100;
    const hraAnnual = basicAnnual * (isMetro ? 0.5 : 0.4);
    const employerPfAnnual = epfCapped ? Math.min(basicAnnual * 0.12, 21600) : basicAnnual * 0.12;
    const employeePfAnnual = employerPfAnnual;
    const grossAnnual = Math.max(0, annualCtc - employerPfAnnual);
    const specialAnnual = Math.max(0, grossAnnual - basicAnnual - hraAnnual);
    const annualPt = monthlyPt * 12;

    // New Regime (FY 2025-26: ₹75,000 standard deduction)
    const newTaxable = Math.max(0, grossAnnual - 75000);
    const newAnnualTax = calcNewRegimeTax(newTaxable);
    const newNetAnnual = Math.max(0, grossAnnual - employeePfAnnual - annualPt - newAnnualTax);

    // Old Regime (₹50,000 std deduction + PT + Sec 80C capped at 1.5L + est HRA exemption 20% of HRA)
    const estHraExemption = Math.min(hraAnnual, basicAnnual * 0.25);
    const oldTaxable = Math.max(
      0,
      grossAnnual - 50000 - annualPt - Math.min(section80c, 150000) - estHraExemption
    );
    const oldAnnualTax = calcOldRegimeTax(oldTaxable);
    const oldNetAnnual = Math.max(0, grossAnnual - employeePfAnnual - annualPt - oldAnnualTax);

    const recommended = newNetAnnual >= oldNetAnnual ? 'New Regime' : 'Old Regime';
    const annualSavings = Math.abs(oldAnnualTax - newAnnualTax);

    return {
      basicMonthly: basicAnnual / 12,
      hraMonthly: hraAnnual / 12,
      specialMonthly: specialAnnual / 12,
      grossMonthly: grossAnnual / 12,
      employerPfMonthly: employerPfAnnual / 12,
      employeePfMonthly: employeePfAnnual / 12,
      newMonthlyTax: newAnnualTax / 12,
      oldMonthlyTax: oldAnnualTax / 12,
      newNetMonthly: newNetAnnual / 12,
      oldNetMonthly: oldNetAnnual / 12,
      newAnnualTax,
      oldAnnualTax,
      recommended,
      annualSavings,
    };
  }, [annualCtc, basicPercent, isMetro, epfCapped, monthlyPt, section80c]);

  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Free India Payroll Tool · FY 2025–26</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                India CTC to In-Hand Salary &amp; Tax Regime Calculator
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Instantly compute monthly take-home pay, Basic/HRA/Special splits, EPF, Professional
                Tax, and Old vs New Income Tax Regime savings.
              </p>
            </TextReveal>
          </div>

          <div className="grid grid-cols-12 gap-6">
            {/* Left Controls */}
            <Fieldset className="border-stroke-1 col-span-12 space-y-6 rounded-[20px] border bg-white p-7 lg:col-span-5">
              <FieldsetLegend className="sr-only">CTC and Tax Parameters</FieldsetLegend>
              <Field className="w-full space-y-2">
                <div className="flex w-full items-center justify-between">
                  <FieldLabel htmlFor="annual-ctc" className="text-tagline-2 text-secondary font-medium">
                    Annual CTC (INR)
                  </FieldLabel>
                  <span className="text-heading-6 text-primary-700 font-semibold tabular-nums">
                    {formatINR(annualCtc)}
                  </span>
                </div>
                <input
                  aria-label="Annual CTC slider"
                  type="range"
                  min={300000}
                  max={6000000}
                  step={50000}
                  value={Math.min(6000000, Math.max(300000, annualCtc))}
                  onChange={(e) => setAnnualCtc(Number(e.target.value))}
                  className="accent-primary-500 min-h-11 w-full cursor-pointer"
                />
                <NumberField
                  id="annual-ctc"
                  locale="en-IN"
                  format={INR_CURRENCY_FORMAT}
                  min={100000}
                  max={50000000}
                  step={25000}
                  value={annualCtc}
                  onValueChange={(val) => {
                    if (val !== null) setAnnualCtc(Math.max(100000, Math.round(val)));
                  }}
                >
                  <NumberFieldGroup className="bg-background-4 border-stroke-1 rounded-xl">
                    <NumberFieldDecrement aria-label="Decrease Annual CTC" />
                    <NumberFieldInput aria-label="Annual CTC amount" />
                    <NumberFieldIncrement aria-label="Increase Annual CTC" />
                  </NumberFieldGroup>
                </NumberField>
              </Field>

              <Field className="w-full space-y-2">
                <div className="flex w-full items-center justify-between">
                  <FieldLabel htmlFor="basic-pct" className="text-tagline-2 text-secondary font-medium">
                    Basic Salary % of CTC
                  </FieldLabel>
                  <span className="text-tagline-2 text-secondary font-semibold tabular-nums">
                    {basicPercent}%
                  </span>
                </div>
                <input
                  id="basic-pct"
                  type="range"
                  min={30}
                  max={60}
                  step={5}
                  value={basicPercent}
                  onChange={(e) => setBasicPercent(Number(e.target.value))}
                  className="accent-primary-500 min-h-11 w-full cursor-pointer"
                />
                <FieldDescription className="text-tagline-3 text-background-14/65">
                  Tip: Under India’s Wage Code guidelines, 50% Basic aligns with statutory wage
                  compliance.
                </FieldDescription>
              </Field>

              {/* Toggles */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <p className="text-tagline-3 text-secondary/75 font-medium">City Type (HRA)</p>
                  <div className="flex gap-1.5">
                    {[
                      { label: 'Metro (50%)', val: true },
                      { label: 'Non-Metro', val: false },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setIsMetro(opt.val)}
                        className={cn(
                          'text-tagline-3 min-h-11 flex-1 cursor-pointer rounded-xl border px-2.5 py-2 transition-colors',
                          isMetro === opt.val
                            ? 'border-secondary bg-secondary text-white'
                            : 'border-stroke-1 text-secondary/75 bg-background-4'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-tagline-3 text-secondary/75 font-medium">EPF Contribution</p>
                  <div className="flex gap-1.5">
                    {[
                      { label: '₹1,800 Cap', val: true },
                      { label: '12% Basic', val: false },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setEpfCapped(opt.val)}
                        className={cn(
                          'text-tagline-3 min-h-11 flex-1 cursor-pointer rounded-xl border px-2.5 py-2 transition-colors',
                          epfCapped === opt.val
                            ? 'border-secondary bg-secondary text-white'
                            : 'border-stroke-1 text-secondary/75 bg-background-4'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field className="w-full">
                  <FieldLabel htmlFor="pt-input" className="text-tagline-3 text-secondary/75 font-medium">
                    Monthly Prof. Tax (₹)
                  </FieldLabel>
                  <NumberField
                    id="pt-input"
                    locale="en-IN"
                    format={INR_CURRENCY_FORMAT}
                    min={0}
                    max={300}
                    step={25}
                    value={monthlyPt}
                    onValueChange={(val) => {
                      if (val !== null) setMonthlyPt(Math.min(300, Math.max(0, Math.round(val))));
                    }}
                  >
                    <NumberFieldGroup className="bg-background-4 border-stroke-1 rounded-xl">
                      <NumberFieldDecrement aria-label="Decrease Monthly Professional Tax" />
                      <NumberFieldInput aria-label="Monthly Professional Tax" />
                      <NumberFieldIncrement aria-label="Increase Monthly Professional Tax" />
                    </NumberFieldGroup>
                  </NumberField>
                </Field>

                <Field className="w-full">
                  <FieldLabel htmlFor="sec80c" className="text-tagline-3 text-secondary/75 font-medium">
                    Old Regime 80C (₹)
                  </FieldLabel>
                  <NumberField
                    id="sec80c"
                    locale="en-IN"
                    format={INR_CURRENCY_FORMAT}
                    min={0}
                    max={150000}
                    step={10000}
                    value={section80c}
                    onValueChange={(val) => {
                      if (val !== null) setSection80c(Math.min(150000, Math.max(0, Math.round(val))));
                    }}
                  >
                    <NumberFieldGroup className="bg-background-4 border-stroke-1 rounded-xl">
                      <NumberFieldDecrement aria-label="Decrease Section 80C deduction" />
                      <NumberFieldInput aria-label="Section 80C deduction" />
                      <NumberFieldIncrement aria-label="Increase Section 80C deduction" />
                    </NumberFieldGroup>
                  </NumberField>
                </Field>
              </div>
            </Fieldset>

            {/* Right Results */}
            <div className="col-span-12 space-y-6 lg:col-span-7">
              {/* Side-by-Side Regime Comparison */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="border-stroke-1 bg-secondary space-y-2 rounded-[20px] border p-6 text-white">
                  <div className="flex items-center justify-between">
                    <span className="text-tagline-3 text-white/75">New Tax Regime (FY 25–26)</span>
                    {result.recommended === 'New Regime' && (
                      <span className="bg-primary-500 text-tagline-3 rounded-full px-2.5 py-0.5 font-medium text-white">
                        Better Take-Home
                      </span>
                    )}
                  </div>
                  <p className="text-heading-2 text-white">{formatINR(result.newNetMonthly)}</p>
                  <p className="text-tagline-3 text-white/75">
                    Estimated Monthly In-Hand · Annual Tax: {formatINR(result.newAnnualTax)}
                  </p>
                </div>

                <div className="border-stroke-1 space-y-2 rounded-[20px] border bg-white p-6">
                  <div className="flex items-center justify-between">
                    <span className="text-tagline-3 text-secondary/70">Old Tax Regime</span>
                    {result.recommended === 'Old Regime' && (
                      <span className="text-primary-700 text-tagline-3 rounded-full bg-primary-50 px-2.5 py-0.5 font-medium">
                        Better Take-Home
                      </span>
                    )}
                  </div>
                  <p className="text-heading-2 text-secondary">{formatINR(result.oldNetMonthly)}</p>
                  <p className="text-tagline-3 text-background-14/65">
                    Estimated Monthly In-Hand · Annual Tax: {formatINR(result.oldAnnualTax)}
                  </p>
                </div>
              </div>

              {/* Monthly Salary Breakup Table */}
              <div className="border-stroke-1 space-y-4 rounded-[20px] border bg-white p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-heading-5 text-secondary">Monthly Salary Breakup</h2>
                  <span className="text-tagline-3 text-primary-700 rounded-full bg-primary-50 px-3 py-1 font-medium">
                    {result.recommended} saves {formatINR(result.annualSavings)}/yr in tax
                  </span>
                </div>

                <div className="divide-stroke-1 divide-y">
                  {[
                    { label: 'Basic Salary', val: result.basicMonthly },
                    { label: `House Rent Allowance (${isMetro ? '50%' : '40%'})`, val: result.hraMonthly },
                    { label: 'Special Allowance', val: result.specialMonthly },
                    { label: 'Monthly Gross Salary', val: result.grossMonthly, bold: true },
                    { label: 'Employer EPF (Part of CTC)', val: result.employerPfMonthly },
                    { label: 'Employee EPF Deduction', val: -result.employeePfMonthly },
                    { label: 'Professional Tax Deduction', val: -monthlyPt },
                    { label: 'Monthly TDS (New Regime)', val: -result.newMonthlyTax },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between py-2.5 text-tagline-2"
                    >
                      <span className={row.bold ? 'text-secondary font-semibold' : 'text-background-14/75'}>
                        {row.label}
                      </span>
                      <span className={row.bold ? 'text-secondary font-semibold' : 'text-secondary'}>
                        {row.val < 0 ? `-${formatINR(Math.abs(row.val))}` : formatINR(row.val)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-background-4 p-4">
                  <p className="text-tagline-3 text-background-14/75">
                    Want automated CTC structures, IT declarations, and 1-click Form 16 for your whole
                    team?
                  </p>
                  <div className="flex gap-2">
                    <Link href="/tools/pf-esi-gratuity-calculator">
                      <ButtonWhite>PF/ESI/Gratuity Tool</ButtonWhite>
                    </Link>
                    <Link href="/book-demo">
                      <ButtonPrimary>Automate Payroll</ButtonPrimary>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <CTA />
    </>
  );
}
