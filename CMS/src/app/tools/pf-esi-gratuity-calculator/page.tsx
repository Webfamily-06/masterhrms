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

type CalcTab = 'epf' | 'esic' | 'gratuity';

function formatINR(amount: number) {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export default function PfEsiGratuityCalculatorPage() {
  const [tab, setTab] = useState<CalcTab>('epf');

  // EPF state
  const [epfBasic, setEpfBasic] = useState(25000);
  const [restrictPfWage, setRestrictPfWage] = useState(true);

  // ESIC state
  const [esicGross, setEsicGross] = useState(18500);
  const [isPwd, setIsPwd] = useState(false);

  // Gratuity state
  const [gratuityBasic, setGratuityBasic] = useState(45000);
  const [yearsOfService, setYearsOfService] = useState(6);

  const epfResult = useMemo(() => {
    const pfWage = restrictPfWage ? Math.min(epfBasic, 15000) : epfBasic;
    const empPf = pfWage * 0.12;
    const epsWage = Math.min(pfWage, 15000);
    const emprEps = epsWage * 0.0833;
    const emprPf = Math.max(0, empPf - emprEps);
    const edliAdmin = epsWage * 0.01; // 0.5% EDLI + 0.5% Admin
    return {
      pfWage,
      empPf,
      emprEps,
      emprPf,
      edliAdmin,
      totalMonthlyDeposit: empPf + emprEps + emprPf + edliAdmin,
    };
  }, [epfBasic, restrictPfWage]);

  const esicResult = useMemo(() => {
    const ceiling = isPwd ? 25000 : 21000;
    const eligible = esicGross <= ceiling && esicGross > 0;
    const employeeShare = eligible ? Math.ceil(esicGross * 0.0075) : 0;
    const employerShare = eligible ? Math.ceil(esicGross * 0.0325) : 0;
    return {
      ceiling,
      eligible,
      employeeShare,
      employerShare,
      total: employeeShare + employerShare,
    };
  }, [esicGross, isPwd]);

  const gratuityResult = useMemo(() => {
    const rawAmount = (15 * gratuityBasic * yearsOfService) / 26;
    const eligible = yearsOfService >= 5;
    const taxExemptCap = 2000000;
    const taxExemptAmount = Math.min(rawAmount, taxExemptCap);
    return {
      rawAmount,
      eligible,
      taxExemptAmount,
    };
  }, [gratuityBasic, yearsOfService]);

  return (
    <>
      <section className="pt-[175px] pb-16">
        <div className="main-container space-y-12">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>India Statutory Math</BadgePrimary>
            </RevealAnimation>
            <TextReveal delay={0.1}>
              <h1 className="mx-auto max-w-[820px]">
                EPF, ESIC &amp; Gratuity Statutory Calculator
              </h1>
            </TextReveal>
            <TextReveal delay={0.2}>
              <p className="text-tagline-1 text-background-14/65 mx-auto max-w-[660px]">
                Verify monthly EPF/EPS splits, ESIC eligibility under ₹21,000 gross wages, and
                Payment of Gratuity Act payouts accurately.
              </p>
            </TextReveal>
          </div>

          {/* Tab Switcher */}
          <div className="flex flex-wrap justify-center gap-2.5">
            {(
              [
                { id: 'epf', label: 'EPF & EPS Calculator' },
                { id: 'esic', label: 'ESIC Contribution Calculator' },
                { id: 'gratuity', label: 'Gratuity Payout Calculator' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'text-tagline-2 cursor-pointer rounded-full border px-5 py-2.5 font-medium transition-colors',
                  tab === item.id
                    ? 'border-secondary bg-secondary text-white'
                    : 'border-stroke-1 text-secondary/75 hover:border-secondary/40 bg-white'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Calculator Panel */}
          <div className="border-stroke-1 mx-auto max-w-4xl rounded-[20px] border bg-white p-7 md:p-9">
            {tab === 'epf' && (
              <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
                <div className="space-y-5">
                  <h2 className="text-heading-4 text-secondary">Monthly EPF &amp; EPS Split</h2>
                  <Field className="w-full">
                    <FieldLabel htmlFor="epf-basic" className="text-tagline-2 text-secondary font-medium">
                      Monthly Basic + DA (₹)
                    </FieldLabel>
                    <NumberField
                      id="epf-basic"
                      locale="en-IN"
                      format={INR_CURRENCY_FORMAT}
                      min={1000}
                      max={500000}
                      step={500}
                      value={epfBasic}
                      onValueChange={(val) => {
                        if (val !== null) setEpfBasic(Math.max(0, Math.round(val)));
                      }}
                    >
                      <NumberFieldGroup className="bg-background-4 border-stroke-1 rounded-xl">
                        <NumberFieldDecrement aria-label="Decrease Monthly Basic + DA" />
                        <NumberFieldInput aria-label="Monthly Basic + DA amount" />
                        <NumberFieldIncrement aria-label="Increase Monthly Basic + DA" />
                      </NumberFieldGroup>
                    </NumberField>
                  </Field>
                  <div className="flex items-center justify-between rounded-xl bg-background-4 p-4">
                    <div>
                      <p className="text-tagline-2 text-secondary font-medium">
                        Apply Statutory ₹15,000 Wage Cap
                      </p>
                      <p className="text-tagline-3 text-background-14/65">
                        Caps PF contribution at ₹1,800/month
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRestrictPfWage((v) => !v)}
                      className={cn(
                        'text-tagline-3 cursor-pointer rounded-full px-3.5 py-1.5 font-medium',
                        restrictPfWage ? 'bg-secondary text-white' : 'bg-white text-secondary'
                      )}
                    >
                      {restrictPfWage ? 'Capped' : 'Actual 12%'}
                    </button>
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl bg-background-4 p-6">
                  <p className="text-tagline-3 text-secondary/70 font-medium uppercase tracking-wider">
                    Monthly ECR Breakdown
                  </p>
                  <div className="divide-stroke-1 divide-y">
                    {[
                      { label: 'PF Eligible Wage', val: epfResult.pfWage },
                      { label: 'Employee EPF (12%)', val: epfResult.empPf },
                      { label: 'Employer EPS Pension (8.33%)', val: epfResult.emprEps },
                      { label: 'Employer EPF Balance (3.67%+)', val: epfResult.emprPf },
                      { label: 'EDLI (0.5%) + Admin (0.5%)', val: epfResult.edliAdmin },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between py-2.5 text-tagline-2"
                      >
                        <span className="text-background-14/75">{row.label}</span>
                        <span className="text-secondary font-medium">{formatINR(row.val)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="bg-secondary mt-3 rounded-xl p-4 text-white">
                    <p className="text-tagline-3 text-white/75">Total Monthly EPFO Outflow</p>
                    <p className="text-heading-4 text-white">
                      {formatINR(epfResult.totalMonthlyDeposit)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {tab === 'esic' && (
              <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
                <div className="space-y-5">
                  <h2 className="text-heading-4 text-secondary">ESIC Statutory Contributions</h2>
                  <Field className="w-full">
                    <FieldLabel htmlFor="esic-gross" className="text-tagline-2 text-secondary font-medium">
                      Monthly Gross Wages (₹)
                    </FieldLabel>
                    <NumberField
                      id="esic-gross"
                      locale="en-IN"
                      format={INR_CURRENCY_FORMAT}
                      min={1000}
                      max={100000}
                      step={500}
                      value={esicGross}
                      onValueChange={(val) => {
                        if (val !== null) setEsicGross(Math.max(0, Math.round(val)));
                      }}
                    >
                      <NumberFieldGroup className="bg-background-4 border-stroke-1 rounded-xl">
                        <NumberFieldDecrement aria-label="Decrease Monthly Gross Wages" />
                        <NumberFieldInput aria-label="Monthly Gross Wages amount" />
                        <NumberFieldIncrement aria-label="Increase Monthly Gross Wages" />
                      </NumberFieldGroup>
                    </NumberField>
                  </Field>
                  <div className="flex items-center justify-between rounded-xl bg-background-4 p-4">
                    <div>
                      <p className="text-tagline-2 text-secondary font-medium">
                        Person with Disability (PwD) Ceiling
                      </p>
                      <p className="text-tagline-3 text-background-14/65">
                        Raises ESIC wage ceiling from ₹21,000 to ₹25,000
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsPwd((v) => !v)}
                      className={cn(
                        'text-tagline-3 cursor-pointer rounded-full px-3.5 py-1.5 font-medium',
                        isPwd ? 'bg-secondary text-white' : 'bg-white text-secondary'
                      )}
                    >
                      {isPwd ? '₹25,000' : '₹21,000'}
                    </button>
                  </div>
                </div>

                <div className="space-y-4 rounded-2xl bg-background-4 p-6">
                  <span
                    className={cn(
                      'text-tagline-3 inline-block rounded-full px-3 py-1 font-medium',
                      esicResult.eligible
                        ? 'bg-primary-50 text-primary-700'
                        : 'bg-white text-secondary/70'
                    )}
                  >
                    {esicResult.eligible
                      ? `ESIC Applicable (Gross ≤ ${formatINR(esicResult.ceiling)})`
                      : `Not Applicable (Gross > ${formatINR(esicResult.ceiling)})`}
                  </span>
                  <div className="divide-stroke-1 divide-y">
                    <div className="flex items-center justify-between py-2.5 text-tagline-2">
                      <span className="text-background-14/75">Employee Share (0.75%)</span>
                      <span className="text-secondary font-medium">
                        {formatINR(esicResult.employeeShare)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2.5 text-tagline-2">
                      <span className="text-background-14/75">Employer Share (3.25%)</span>
                      <span className="text-secondary font-medium">
                        {formatINR(esicResult.employerShare)}
                      </span>
                    </div>
                  </div>
                  <div className="bg-secondary rounded-xl p-4 text-white">
                    <p className="text-tagline-3 text-white/75">Total Monthly ESIC Challan (4%)</p>
                    <p className="text-heading-4 text-white">{formatINR(esicResult.total)}</p>
                  </div>
                </div>
              </div>
            )}

            {tab === 'gratuity' && (
              <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
                <div className="space-y-5">
                  <h2 className="text-heading-4 text-secondary">
                    Payment of Gratuity Act Calculator
                  </h2>
                  <Field className="w-full">
                    <FieldLabel
                      htmlFor="grat-basic"
                      className="text-tagline-2 text-secondary font-medium"
                    >
                      Last Drawn Monthly Basic + DA (₹)
                    </FieldLabel>
                    <NumberField
                      id="grat-basic"
                      locale="en-IN"
                      format={INR_CURRENCY_FORMAT}
                      min={5000}
                      max={1000000}
                      step={1000}
                      value={gratuityBasic}
                      onValueChange={(val) => {
                        if (val !== null) setGratuityBasic(Math.max(0, Math.round(val)));
                      }}
                    >
                      <NumberFieldGroup className="bg-background-4 border-stroke-1 rounded-xl">
                        <NumberFieldDecrement aria-label="Decrease Last Drawn Basic + DA" />
                        <NumberFieldInput aria-label="Last Drawn Basic + DA amount" />
                        <NumberFieldIncrement aria-label="Increase Last Drawn Basic + DA" />
                      </NumberFieldGroup>
                    </NumberField>
                  </Field>
                  <Field className="w-full space-y-2">
                    <div className="flex w-full items-center justify-between">
                      <FieldLabel htmlFor="grat-yrs" className="text-tagline-2 text-secondary font-medium">
                        Completed Years of Service
                      </FieldLabel>
                      <span className="text-tagline-2 text-primary-700 font-semibold tabular-nums">
                        {yearsOfService} years
                      </span>
                    </div>
                    <NumberField
                      id="grat-yrs"
                      min={1}
                      max={35}
                      step={1}
                      value={yearsOfService}
                      onValueChange={(val) => {
                        if (val !== null) setYearsOfService(Math.min(35, Math.max(1, Math.round(val))));
                      }}
                    >
                      <NumberFieldGroup className="bg-background-4 border-stroke-1 rounded-xl">
                        <NumberFieldDecrement aria-label="Decrease years of service" />
                        <NumberFieldInput aria-label="Completed years of service" />
                        <NumberFieldIncrement aria-label="Increase years of service" />
                      </NumberFieldGroup>
                    </NumberField>
                    <FieldDescription className="text-tagline-3 text-background-14/65">
                      Formula: (15 × Last Drawn Basic+DA × Completed Years) ÷ 26. Fixed-Term
                      Employment (FTE) rules under India’s Social Security Code allow pro-rata
                      eligibility after 1 year.
                    </FieldDescription>
                  </Field>
                </div>

                <div className="space-y-4 rounded-2xl bg-background-4 p-6">
                  <span className="text-tagline-3 text-primary-700 inline-block rounded-full bg-primary-50 px-3 py-1 font-medium">
                    {gratuityResult.eligible
                      ? 'Standard 5-Year Eligibility Met'
                      : 'Under 5 Years (Eligible for FTE / Pro-Rata Rules)'}
                  </span>
                  <div className="bg-secondary rounded-xl p-5 text-white">
                    <p className="text-tagline-3 text-white/75">Estimated Gratuity Payable</p>
                    <p className="text-heading-2 text-white">
                      {formatINR(gratuityResult.rawAmount)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-tagline-2">
                    <span className="text-background-14/75">Tax-Exempt Limit (up to ₹20L)</span>
                    <span className="text-secondary font-medium">
                      {formatINR(gratuityResult.taxExemptAmount)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="border-stroke-1 mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
              <p className="text-tagline-2 text-background-14/70">
                Automate EPF ECR files, ESIC returns, FTE gratuity accruals, and F&amp;F settlements
                natively in MasterHRMS.
              </p>
              <div className="flex gap-2.5">
                <Link href="/tools/ctc-payroll-calculator">
                  <ButtonWhite>CTC Calculator</ButtonWhite>
                </Link>
                <Link href="/book-demo">
                  <ButtonPrimary>Book Payroll Demo</ButtonPrimary>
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
