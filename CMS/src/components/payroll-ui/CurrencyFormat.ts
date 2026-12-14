// Dynamic tenant currency formatting & pluggable statutory pack labels for Master HRMS Paydesk UI

export type PayrollCurrencyCode = "INR" | "USD" | "IDR" | "EUR" | "GBP" | "AED" | (string & {});

export interface CurrencyMeta {
  code: string;
  symbol: string;
  locale: string;
  spaceAfterSymbol: boolean;
  defaultDecimals: number;
  compactSystem: "indian" | "western";
}

export const SUPPORTED_PAYROLL_CURRENCIES: Record<string, CurrencyMeta> = {
  INR: {
    code: "INR",
    symbol: "₹",
    locale: "en-IN",
    spaceAfterSymbol: false,
    defaultDecimals: 0,
    compactSystem: "indian",
  },
  USD: {
    code: "USD",
    symbol: "$",
    locale: "en-US",
    spaceAfterSymbol: false,
    defaultDecimals: 0,
    compactSystem: "western",
  },
  IDR: {
    code: "IDR",
    symbol: "Rp",
    locale: "id-ID",
    spaceAfterSymbol: true,
    defaultDecimals: 0,
    compactSystem: "western",
  },
  EUR: {
    code: "EUR",
    symbol: "€",
    locale: "en-IE",
    spaceAfterSymbol: false,
    defaultDecimals: 0,
    compactSystem: "western",
  },
  GBP: {
    code: "GBP",
    symbol: "£",
    locale: "en-GB",
    spaceAfterSymbol: false,
    defaultDecimals: 0,
    compactSystem: "western",
  },
  AED: {
    code: "AED",
    symbol: "AED",
    locale: "en-AE",
    spaceAfterSymbol: true,
    defaultDecimals: 0,
    compactSystem: "western",
  },
  SGD: {
    code: "SGD",
    symbol: "S$",
    locale: "en-SG",
    spaceAfterSymbol: false,
    defaultDecimals: 0,
    compactSystem: "western",
  },
  AUD: {
    code: "AUD",
    symbol: "A$",
    locale: "en-AU",
    spaceAfterSymbol: false,
    defaultDecimals: 0,
    compactSystem: "western",
  },
  CAD: {
    code: "CAD",
    symbol: "CA$",
    locale: "en-CA",
    spaceAfterSymbol: false,
    defaultDecimals: 0,
    compactSystem: "western",
  },
  SAR: {
    code: "SAR",
    symbol: "SAR",
    locale: "en-SA",
    spaceAfterSymbol: true,
    defaultDecimals: 0,
    compactSystem: "western",
  },
  JPY: {
    code: "JPY",
    symbol: "¥",
    locale: "ja-JP",
    spaceAfterSymbol: false,
    defaultDecimals: 0,
    compactSystem: "western",
  },
};

export function getCurrencyMeta(currency: string = "INR"): CurrencyMeta {
  const code = String(currency || "INR").trim().toUpperCase();
  if (SUPPORTED_PAYROLL_CURRENCIES[code]) {
    return SUPPORTED_PAYROLL_CURRENCIES[code];
  }
  return {
    code: code || "INR",
    symbol: code || "₹",
    locale: "en-US",
    spaceAfterSymbol: true,
    defaultDecimals: 0,
    compactSystem: "western",
  };
}

export interface FormatCurrencyOptions {
  /** Fixed decimal precision. Omit to display 0 decimals for whole amounts (and 2 for non-whole non-zero-decimal currencies). */
  decimals?: number;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  /** Prefix positive amounts with `+` and negative amounts with typographic minus `−`. */
  signed?: boolean;
  /** Show an em-dash `—` when the amount is 0. */
  showZeroAsDash?: boolean;
  /** Override whether a space separates currency symbol and digits. */
  spaceAfterSymbol?: boolean;
  /** Use compact unit suffix (Cr/L/K or B/M/K). */
  compact?: boolean;
}

const MINUS_SIGN = "\u2212";

function safeNumber(value: number | string | null | undefined): number {
  const n = typeof value === "string" ? Number(value) : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function formatSign(amount: number, signed?: boolean): string {
  if (amount < 0) return MINUS_SIGN;
  if (signed && amount > 0) return "+";
  return "";
}

/**
 * Formats a monetary value cleanly for payroll tables, tiles, and tooltips.
 * Supports INR (Indian 2-2-3 grouping), USD, IDR, EUR, GBP, AED, and generic ISO-4217 codes.
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  currency: PayrollCurrencyCode = "INR",
  opts: FormatCurrencyOptions = {},
): string {
  if (opts.compact) {
    return formatCompactCurrency(amount, currency, {
      decimals: opts.decimals,
      signed: opts.signed,
      showZeroAsDash: opts.showZeroAsDash,
    });
  }

  const num = safeNumber(amount);
  if (opts.showZeroAsDash && num === 0) return "—";

  const meta = getCurrencyMeta(currency);
  const abs = Math.abs(num);
  const hasFraction = Math.abs(abs - Math.round(abs)) > 0.004;
  const isZeroDecimalByDefault = meta.code === "IDR" || meta.code === "JPY";

  const minDigits =
    opts.decimals ??
    opts.minimumFractionDigits ??
    (hasFraction && !isZeroDecimalByDefault ? 2 : meta.defaultDecimals);
  const maxDigits =
    opts.decimals ??
    opts.maximumFractionDigits ??
    (hasFraction && !isZeroDecimalByDefault ? 2 : Math.max(minDigits, meta.defaultDecimals));

  let formattedDigits: string;
  try {
    formattedDigits = new Intl.NumberFormat(meta.locale, {
      minimumFractionDigits: minDigits,
      maximumFractionDigits: maxDigits,
    }).format(abs);
  } catch {
    formattedDigits = abs.toFixed(maxDigits);
  }

  const space = (opts.spaceAfterSymbol ?? meta.spaceAfterSymbol) ? " " : "";
  const sign = formatSign(num, opts.signed);
  return `${sign}${meta.symbol}${space}${formattedDigits}`;
}

export interface FormatCompactCurrencyOptions {
  /** Override decimal digits for scaled values (defaults to 1-2 trimmed cleanly). */
  decimals?: number;
  signed?: boolean;
  showZeroAsDash?: boolean;
}

function formatScaledValue(value: number, explicitDecimals?: number): string {
  if (typeof explicitDecimals === "number") {
    return value.toFixed(explicitDecimals);
  }
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return Number(value.toFixed(1)).toString();
  return Number(value.toFixed(2)).toString();
}

/**
 * Formats large payroll totals in compact human-readable notation:
 * - INR: ₹1.25 Cr, ₹11.4 L, ₹45.2 K
 * - USD: $1.2 B, $4.5 M, $85 K
 * - IDR: Rp 1.2 B, Rp 245 M, Rp 85 K
 * - EUR / GBP / AED: standard B / M / K suffixes
 */
export function formatCompactCurrency(
  amount: number | string | null | undefined,
  currency: PayrollCurrencyCode = "INR",
  opts: FormatCompactCurrencyOptions = {},
): string {
  const num = safeNumber(amount);
  if (opts.showZeroAsDash && num === 0) return "—";

  const meta = getCurrencyMeta(currency);
  const abs = Math.abs(num);
  const sign = formatSign(num, opts.signed);
  const space = meta.spaceAfterSymbol ? " " : "";

  if (meta.compactSystem === "indian") {
    if (abs >= 1e7) {
      return `${sign}${meta.symbol}${space}${formatScaledValue(abs / 1e7, opts.decimals)} Cr`;
    }
    if (abs >= 1e5) {
      return `${sign}${meta.symbol}${space}${formatScaledValue(abs / 1e5, opts.decimals)} L`;
    }
    if (abs >= 1e3) {
      return `${sign}${meta.symbol}${space}${formatScaledValue(abs / 1e3, opts.decimals)} K`;
    }
    return formatCurrency(num, currency, {
      decimals: 0,
      signed: opts.signed,
      showZeroAsDash: opts.showZeroAsDash,
    });
  }

  if (abs >= 1e9) {
    return `${sign}${meta.symbol}${space}${formatScaledValue(abs / 1e9, opts.decimals)} B`;
  }
  if (abs >= 1e6) {
    return `${sign}${meta.symbol}${space}${formatScaledValue(abs / 1e6, opts.decimals)} M`;
  }
  if (abs >= 1e3) {
    return `${sign}${meta.symbol}${space}${formatScaledValue(abs / 1e3, opts.decimals)} K`;
  }
  return formatCurrency(num, currency, {
    decimals: 0,
    signed: opts.signed,
    showZeroAsDash: opts.showZeroAsDash,
  });
}

// ─── Pluggable Statutory Pack Labels ──────────────────────────────────────────

export interface StatutoryComponentMeta {
  key: string;
  code: string;
  label: string;
  category: "tax" | "pension" | "health" | "local";
}

export interface StatutoryPackLabels {
  countryCode: string;
  countryName: string;
  defaultCurrency: PayrollCurrencyCode;
  incomeTax: string;
  incomeTaxFull: string;
  pension: string;
  pensionFull: string;
  healthInsurance: string;
  healthInsuranceFull: string;
  localTax?: string;
  localTaxFull?: string;
  annualCertificate: string;
  periodicReturn: string;
  taxIdLabel: string;
  socialSecurityIdLabel: string;
  filingCadence: string;
  components: StatutoryComponentMeta[];
}

const STATUTORY_PACKS: Record<string, StatutoryPackLabels> = {
  IN: {
    countryCode: "IN",
    countryName: "India",
    defaultCurrency: "INR",
    incomeTax: "TDS",
    incomeTaxFull: "Tax Deducted at Source (Sec 192)",
    pension: "EPF",
    pensionFull: "Employees' Provident Fund",
    healthInsurance: "ESIC",
    healthInsuranceFull: "Employees' State Insurance",
    localTax: "PT",
    localTaxFull: "Professional Tax",
    annualCertificate: "Form 16 / 130",
    periodicReturn: "24Q / 138",
    taxIdLabel: "PAN",
    socialSecurityIdLabel: "UAN / ESIC IP",
    filingCadence: "Monthly ECR & challans · Quarterly 24Q",
    components: [
      { key: "tds", code: "TDS", label: "Income Tax (TDS)", category: "tax" },
      { key: "epf", code: "EPF", label: "Provident Fund (EPF)", category: "pension" },
      { key: "esic", code: "ESIC", label: "State Insurance (ESIC)", category: "health" },
      { key: "pt", code: "PT", label: "Professional Tax (PT)", category: "local" },
    ],
  },
  ID: {
    countryCode: "ID",
    countryName: "Indonesia",
    defaultCurrency: "IDR",
    incomeTax: "PPh 21",
    incomeTaxFull: "Pajak Penghasilan Pasal 21",
    pension: "BPJS TK",
    pensionFull: "BPJS Ketenagakerjaan (JHT / JP / JKK / JKM)",
    healthInsurance: "BPJS Kesehatan",
    healthInsuranceFull: "BPJS Kesehatan (National Health)",
    annualCertificate: "1721-A1",
    periodicReturn: "SPT Masa",
    taxIdLabel: "NPWP / NIK",
    socialSecurityIdLabel: "KPJ / BPJS ID",
    filingCadence: "Monthly SPT Masa PPh 21 · Annual 1721-A1",
    components: [
      { key: "pph21", code: "PPh 21", label: "Income Tax (PPh 21)", category: "tax" },
      { key: "bpjs_tk", code: "BPJS TK", label: "Social Security (BPJS TK)", category: "pension" },
      { key: "bpjs_kes", code: "BPJS Kesehatan", label: "Health Insurance (BPJS Kesehatan)", category: "health" },
    ],
  },
  US: {
    countryCode: "US",
    countryName: "United States",
    defaultCurrency: "USD",
    incomeTax: "Federal Tax",
    incomeTaxFull: "Federal Income Tax Withholding",
    pension: "FICA",
    pensionFull: "Social Security & Medicare (OASDI / HI)",
    healthInsurance: "Medicare / Health",
    healthInsuranceFull: "Medicare & Pre-tax Benefits",
    localTax: "SUTA",
    localTaxFull: "State Unemployment & State Withholding",
    annualCertificate: "W-2",
    periodicReturn: "941",
    taxIdLabel: "SSN / EIN",
    socialSecurityIdLabel: "SSN",
    filingCadence: "Quarterly Form 941 · Annual W-2 / W-3",
    components: [
      { key: "fit", code: "Federal Tax", label: "Federal Withholding", category: "tax" },
      { key: "fica", code: "FICA", label: "Social Security & Medicare (FICA)", category: "pension" },
      { key: "suta", code: "SUTA", label: "State Unemployment (SUTA)", category: "local" },
    ],
  },
  GB: {
    countryCode: "GB",
    countryName: "United Kingdom",
    defaultCurrency: "GBP",
    incomeTax: "PAYE",
    incomeTaxFull: "Pay As You Earn Income Tax",
    pension: "NIC",
    pensionFull: "National Insurance Contributions",
    healthInsurance: "Auto-Enrolment",
    healthInsuranceFull: "Workplace Pension & Statutory Pay",
    annualCertificate: "P60",
    periodicReturn: "RTI",
    taxIdLabel: "Tax Code / UTR",
    socialSecurityIdLabel: "NI Number",
    filingCadence: "Per-run RTI (FPS / EPS) · Annual P60",
    components: [
      { key: "paye", code: "PAYE", label: "Income Tax (PAYE)", category: "tax" },
      { key: "nic", code: "NIC", label: "National Insurance (NIC)", category: "pension" },
    ],
  },
  AE: {
    countryCode: "AE",
    countryName: "United Arab Emirates",
    defaultCurrency: "AED",
    incomeTax: "Zero PIT",
    incomeTaxFull: "Personal Income Tax Exempt",
    pension: "GPSSA",
    pensionFull: "General Pension & Social Security Authority",
    healthInsurance: "Health Plan",
    healthInsuranceFull: "Mandatory Employer Health Coverage",
    localTax: "WPS",
    localTaxFull: "Wage Protection System SIF",
    annualCertificate: "EOSB Statement",
    periodicReturn: "WPS SIF",
    taxIdLabel: "Emirates ID",
    socialSecurityIdLabel: "MOL Person ID",
    filingCadence: "Monthly WPS SIF · End-of-Service Gratuity accrual",
    components: [
      { key: "wps", code: "WPS", label: "WPS Salary File", category: "local" },
      { key: "gpssa", code: "GPSSA", label: "GPSSA Pension (Nationals)", category: "pension" },
    ],
  },
};

export function getStatutoryLabels(countryCode: string = "IN"): StatutoryPackLabels {
  const normalized = String(countryCode || "IN").trim().toUpperCase();
  if (normalized === "UK") return STATUTORY_PACKS.GB;
  if (STATUTORY_PACKS[normalized]) return STATUTORY_PACKS[normalized];

  return {
    countryCode: normalized || "IN",
    countryName: normalized || "International",
    defaultCurrency: "INR",
    incomeTax: "Income Tax",
    incomeTaxFull: "Statutory Income Tax Withholding",
    pension: "Pension / Social",
    pensionFull: "Statutory Retirement & Social Security",
    healthInsurance: "Health Insurance",
    healthInsuranceFull: "Statutory Health Contribution",
    annualCertificate: "Annual Tax Certificate",
    periodicReturn: "Statutory Return",
    taxIdLabel: "Tax ID",
    socialSecurityIdLabel: "Social Security ID",
    filingCadence: "Monthly remittance · Annual tax statement",
    components: [
      { key: "tax", code: "Income Tax", label: "Income Tax Withholding", category: "tax" },
      { key: "pension", code: "Pension", label: "Social / Retirement", category: "pension" },
      { key: "health", code: "Health", label: "Health Contribution", category: "health" },
    ],
  };
}
