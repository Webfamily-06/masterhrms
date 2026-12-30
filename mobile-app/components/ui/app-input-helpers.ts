export interface CountryDialOption {
  iso: string;
  name: string;
  dialCode: string;
}

/**
 * Standardized ISO country dial options (no raw UI emojis; compliant with mobile-ux-guards).
 */
export const COUNTRY_DIAL_CODES: readonly CountryDialOption[] = [
  { iso: 'IN', name: 'India', dialCode: '+91' },
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '+971' },
  { iso: 'SG', name: 'Singapore', dialCode: '+65' },
  { iso: 'US', name: 'United States', dialCode: '+1' },
  { iso: 'GB', name: 'United Kingdom', dialCode: '+44' },
  { iso: 'AU', name: 'Australia', dialCode: '+61' },
  { iso: 'CA', name: 'Canada', dialCode: '+1' },
  { iso: 'DE', name: 'Germany', dialCode: '+49' },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '+966' },
  { iso: 'QA', name: 'Qatar', dialCode: '+974' },
] as const;

export type InputCounterTone = 'muted' | 'warning' | 'danger';

/**
 * Determines semantic tone for live character counters (0/200, 0/500).
 */
export function getCounterTone(length: number, maxLength: number): InputCounterTone {
  if (maxLength <= 0) return 'muted';
  if (length >= maxLength) return 'danger';
  if (length / maxLength >= 0.9) return 'warning';
  return 'muted';
}

/**
 * Sanitizes and formats numeric text for Indian INR currency inputs while preserving decimal entry.
 */
export function formatInrInputValue(raw: string, allowDecimals = true): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  if (!allowDecimals) {
    return cleaned.replace(/\./g, '');
  }
  const dotIdx = cleaned.indexOf('.');
  if (dotIdx === -1) return cleaned;
  const intPart = cleaned.slice(0, dotIdx);
  const decPart = cleaned.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2);
  return `${intPart}.${decPart}`;
}

/**
 * Masks sensitive Indian statutory / banking identifiers (Account No., PAN, Aadhaar, UAN)
 * keeping only the last `visibleDigits` characters exposed until explicitly unmasked.
 */
export function maskSensitiveText(value: string, visibleDigits = 4): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length <= visibleDigits) {
    return '•'.repeat(trimmed.length);
  }
  const maskLen = Math.max(4, trimmed.length - visibleDigits);
  return `${'•'.repeat(maskLen)}${trimmed.slice(-visibleDigits)}`;
}

/**
 * Normalizes a phone number with its selected country dial code into clean E.164 format.
 */
export function normalizePhoneWithDialCode(dialCode: string, localNumber: string): string {
  const digits = localNumber.replace(/\D/g, '');
  const cleanDial = dialCode.startsWith('+') ? dialCode.replace(/[^\d+]/g, '') : `+${dialCode.replace(/\D/g, '')}`;
  if (!digits) return '';
  return `${cleanDial}${digits}`;
}
