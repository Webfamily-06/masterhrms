export type SupportedCurrencyCode =
  | 'INR'
  | 'USD'
  | 'IDR'
  | 'EUR'
  | 'GBP'
  | 'AED'
  | (string & {});

export interface CurrencyMetadata {
  code: string;
  symbol: string;
  locale: string;
  defaultDecimals: number;
  spaceAfterSymbol?: boolean;
  usesIndianScale?: boolean;
}

const CURRENCY_REGISTRY: Record<string, CurrencyMetadata> = {
  INR: {
    code: 'INR',
    symbol: '₹',
    locale: 'en-IN',
    defaultDecimals: 0,
    usesIndianScale: true,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    locale: 'en-US',
    defaultDecimals: 2,
  },
  IDR: {
    code: 'IDR',
    symbol: 'Rp',
    locale: 'id-ID',
    defaultDecimals: 0,
    spaceAfterSymbol: true,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    locale: 'en-IE',
    defaultDecimals: 2,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    locale: 'en-GB',
    defaultDecimals: 2,
  },
  AED: {
    code: 'AED',
    symbol: 'AED',
    locale: 'en-AE',
    defaultDecimals: 2,
    spaceAfterSymbol: true,
  },
};

export interface FormatCurrencyOptions {
  currency?: string | null;
  decimals?: number;
  showSign?: boolean;
  compact?: boolean;
  locale?: string;
}

export interface FormatCompactCurrencyOptions {
  currency?: string | null;
  showSign?: boolean;
  maxDecimals?: number;
}

export interface StatutoryLabels {
  countryCode: string;
  countryName: string;
  defaultCurrency: string;
  incomeTax: string;
  incomeTaxShort: string;
  socialSecurity: string;
  socialSecurityShort: string;
  healthInsurance: string;
  healthInsuranceShort: string;
  localTax: string;
  localTaxShort: string;
  taxIdLabel: string;
  bankRoutingLabel: string;
  paymentRails: {
    instant: string;
    sameDay: string;
    nextDay: string;
  };
  filingForms: string[];
}

export function normalizeCurrency(currency?: string | null): string {
  const clean = (currency ?? '').trim().toUpperCase();
  if (!clean) return 'INR';
  return clean;
}

export function getCurrencyMeta(currency?: string | null): CurrencyMetadata {
  const code = normalizeCurrency(currency);
  const hit = CURRENCY_REGISTRY[code];
  if (hit) return hit;
  return {
    code,
    symbol: code,
    locale: 'en-US',
    defaultDecimals: 2,
    spaceAfterSymbol: true,
  };
}

export function getCurrencySymbol(currency?: string | null): string {
  return getCurrencyMeta(currency).symbol;
}

function toSafeNumber(value: number | string | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^0-9.-]/g, '');
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function formatNumberFallback(value: number, decimals: number, usesIndianScale?: boolean): string {
  const fixed = value.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  let grouped = intPart;
  if (usesIndianScale && intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const rest = intPart.slice(0, -3);
    grouped = `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`;
  } else {
    grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  return decPart !== undefined ? `${grouped}.${decPart}` : grouped;
}

/**
 * Formats a monetary value according to the active tenant's currency.
 * Accepts either a currency code string (`formatCurrency(125000, 'INR')`)
 * or an options object (`formatCurrency(125000, { currency: 'USD', showSign: true })`).
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  currencyOrOptions?: string | null | FormatCurrencyOptions
): string {
  const opts: FormatCurrencyOptions =
    typeof currencyOrOptions === 'string' || currencyOrOptions === null || currencyOrOptions === undefined
      ? { currency: currencyOrOptions ?? undefined }
      : currencyOrOptions;

  if (opts.compact) {
    return formatCompactCurrency(amount, {
      currency: opts.currency,
      showSign: opts.showSign,
    });
  }

  const num = toSafeNumber(amount);
  const meta = getCurrencyMeta(opts.currency);
  const decimals = opts.decimals ?? meta.defaultDecimals;
  const sign = num < 0 ? '-' : opts.showSign && num > 0 ? '+' : '';
  const absVal = Math.abs(num);
  const gap = meta.spaceAfterSymbol ? ' ' : '';

  try {
    const formattedNumber = new Intl.NumberFormat(opts.locale ?? meta.locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(absVal);
    return `${sign}${meta.symbol}${gap}${formattedNumber}`;
  } catch {
    const fallback = formatNumberFallback(absVal, decimals, meta.usesIndianScale);
    return `${sign}${meta.symbol}${gap}${fallback}`;
  }
}

/**
 * Formats large payroll amounts compactly while preserving regional scale conventions:
 * - INR: Cr (1e7), L (1e5), K (1e3)
 * - IDR / USD / EUR / GBP / AED: T (1e12), B (1e9), M (1e6), K (1e3)
 */
export function formatCompactCurrency(
  amount: number | string | null | undefined,
  currencyOrOptions?: string | null | FormatCompactCurrencyOptions
): string {
  const opts: FormatCompactCurrencyOptions =
    typeof currencyOrOptions === 'string' || currencyOrOptions === null || currencyOrOptions === undefined
      ? { currency: currencyOrOptions ?? undefined }
      : currencyOrOptions;

  const num = toSafeNumber(amount);
  const meta = getCurrencyMeta(opts.currency);
  const sign = num < 0 ? '-' : opts.showSign && num > 0 ? '+' : '';
  const absVal = Math.abs(num);
  const gap = meta.spaceAfterSymbol ? ' ' : '';
  const maxDecimals = opts.maxDecimals ?? 2;

  const trimDecimal = (scaled: number, digits: number) => {
    const str = scaled.toFixed(digits);
    return str.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
  };

  if (meta.usesIndianScale) {
    if (absVal >= 1e7) {
      return `${sign}${meta.symbol}${gap}${trimDecimal(absVal / 1e7, maxDecimals)}Cr`;
    }
    if (absVal >= 1e5) {
      return `${sign}${meta.symbol}${gap}${trimDecimal(absVal / 1e5, maxDecimals)}L`;
    }
    if (absVal >= 1e3) {
      return `${sign}${meta.symbol}${gap}${trimDecimal(absVal / 1e3, Math.min(1, maxDecimals))}K`;
    }
    return `${sign}${meta.symbol}${gap}${Math.round(absVal)}`;
  }

  if (absVal >= 1e12) {
    return `${sign}${meta.symbol}${gap}${trimDecimal(absVal / 1e12, maxDecimals)}T`;
  }
  if (absVal >= 1e9) {
    return `${sign}${meta.symbol}${gap}${trimDecimal(absVal / 1e9, maxDecimals)}B`;
  }
  if (absVal >= 1e6) {
    return `${sign}${meta.symbol}${gap}${trimDecimal(absVal / 1e6, maxDecimals)}M`;
  }
  if (absVal >= 1e3) {
    return `${sign}${meta.symbol}${gap}${trimDecimal(absVal / 1e3, Math.min(1, maxDecimals))}K`;
  }

  return formatCurrency(num, {
    currency: meta.code,
    decimals: absVal < 100 && meta.defaultDecimals > 0 ? meta.defaultDecimals : 0,
    showSign: opts.showSign,
  });
}

export function formatSignedDelta(
  amount: number | string | null | undefined,
  currency?: string | null,
  compact = true
): string {
  return compact
    ? formatCompactCurrency(amount, { currency, showSign: true })
    : formatCurrency(amount, { currency, showSign: true });
}

const STATUTORY_PROFILES: Record<string, StatutoryLabels> = {
  IN: {
    countryCode: 'IN',
    countryName: 'India',
    defaultCurrency: 'INR',
    incomeTax: 'Income Tax (TDS)',
    incomeTaxShort: 'TDS',
    socialSecurity: 'Provident Fund (EPF)',
    socialSecurityShort: 'EPF',
    healthInsurance: 'State Insurance (ESIC)',
    healthInsuranceShort: 'ESIC',
    localTax: 'Professional Tax',
    localTaxShort: 'PT',
    taxIdLabel: 'PAN',
    bankRoutingLabel: 'IFSC Code',
    paymentRails: {
      instant: 'IMPS Instant',
      sameDay: 'NEFT Same-day',
      nextDay: 'RTGS / NACH',
    },
    filingForms: ['Form 16', 'Form 24Q', 'EPF ECR', 'ESIC Challan'],
  },
  ID: {
    countryCode: 'ID',
    countryName: 'Indonesia',
    defaultCurrency: 'IDR',
    incomeTax: 'Income Tax (PPh 21)',
    incomeTaxShort: 'PPh 21',
    socialSecurity: 'BPJS Ketenagakerjaan',
    socialSecurityShort: 'BPJS TK',
    healthInsurance: 'BPJS Kesehatan',
    healthInsuranceShort: 'BPJS Kes',
    localTax: 'JHT & JP Pension',
    localTaxShort: 'JHT/JP',
    taxIdLabel: 'NPWP / NIK',
    bankRoutingLabel: 'BI-FAST / Bank Code',
    paymentRails: {
      instant: 'BI-FAST Instant',
      sameDay: 'SKNBI Same-day',
      nextDay: 'BI-RTGS',
    },
    filingForms: ['SPT 1721-A1', 'e-Bupot 21', 'BPJS SIPP'],
  },
  US: {
    countryCode: 'US',
    countryName: 'United States',
    defaultCurrency: 'USD',
    incomeTax: 'Federal & State Tax',
    incomeTaxShort: 'FIT / SIT',
    socialSecurity: 'FICA (SS + Medicare)',
    socialSecurityShort: 'FICA',
    healthInsurance: 'Employer Benefits / ACA',
    healthInsuranceShort: 'Health',
    localTax: 'FUTA & SUTA',
    localTaxShort: 'SUTA',
    taxIdLabel: 'SSN / EIN',
    bankRoutingLabel: 'ABA Routing',
    paymentRails: {
      instant: 'RTP / FedNow',
      sameDay: 'Same-Day ACH',
      nextDay: 'Standard ACH',
    },
    filingForms: ['W-2', 'Form 941', 'Form 940', '1099-NEC'],
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    defaultCurrency: 'GBP',
    incomeTax: 'PAYE Income Tax',
    incomeTaxShort: 'PAYE',
    socialSecurity: 'National Insurance',
    socialSecurityShort: 'NIC',
    healthInsurance: 'Workplace Pension (AE)',
    healthInsuranceShort: 'Pension',
    localTax: 'Apprenticeship Levy',
    localTaxShort: 'Levy',
    taxIdLabel: 'NI Number',
    bankRoutingLabel: 'Sort Code',
    paymentRails: {
      instant: 'Faster Payments',
      sameDay: 'CHAPS Same-day',
      nextDay: 'BACS 3-Day',
    },
    filingForms: ['P60', 'P45', 'FPS (RTI)', 'EPS'],
  },
  EU: {
    countryCode: 'EU',
    countryName: 'European Union',
    defaultCurrency: 'EUR',
    incomeTax: 'Wage Tax (Withholding)',
    incomeTaxShort: 'Wage Tax',
    socialSecurity: 'Social Security',
    socialSecurityShort: 'Social Sec',
    healthInsurance: 'Statutory Health',
    healthInsuranceShort: 'Health',
    localTax: 'Solidarity / Local Levy',
    localTaxShort: 'Levy',
    taxIdLabel: 'Tax ID / TIN',
    bankRoutingLabel: 'IBAN / BIC',
    paymentRails: {
      instant: 'SEPA Instant',
      sameDay: 'TARGET2',
      nextDay: 'SEPA Credit Transfer',
    },
    filingForms: ['Annual Wage Statement', 'Social Filing', 'SEPA XML'],
  },
  AE: {
    countryCode: 'AE',
    countryName: 'United Arab Emirates',
    defaultCurrency: 'AED',
    incomeTax: 'Income Tax (0%)',
    incomeTaxShort: 'Tax',
    socialSecurity: 'GPSSA / Nationals Pension',
    socialSecurityShort: 'GPSSA',
    healthInsurance: 'Mandatory Health Cover',
    healthInsuranceShort: 'Health',
    localTax: 'End-of-Service Gratuity',
    localTaxShort: 'EOSB',
    taxIdLabel: 'Emirates ID',
    bankRoutingLabel: 'IBAN / Routing',
    paymentRails: {
      instant: 'WPS Instant',
      sameDay: 'UAEFTS Same-day',
      nextDay: 'SWIFT / SIF',
    },
    filingForms: ['WPS SIF File', 'GPSSA Return', 'EOSB Ledger'],
  },
};

export function getStatutoryLabels(countryCode?: string | null): StatutoryLabels {
  const code = (countryCode ?? 'IN').trim().toUpperCase();
  if (code === 'UK') return STATUTORY_PROFILES.GB;
  if (code === 'DE' || code === 'FR' || code === 'NL' || code === 'ES' || code === 'IE') {
    return STATUTORY_PROFILES.EU;
  }
  return STATUTORY_PROFILES[code] ?? STATUTORY_PROFILES.IN;
}
