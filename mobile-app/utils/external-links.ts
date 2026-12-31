import { Linking, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { getApiBaseUrl } from '@/services/env';
import { downloadAuthenticatedFile } from '@/utils/file-download';
import { impactLight, notifySuccess } from '@/utils/haptics';

export interface ExternalLinkResult {
  opened: boolean;
  copied?: boolean;
  fallbackMessage?: string;
}

/**
 * Safely opens the native Phone dialer (`tel:`).
 * Never throws an uncaught promise rejection on iOS Simulator or devices without the Phone app;
 * instead copies the phone number to the clipboard cleanly.
 */
export async function openPhoneDialer(rawPhone?: string | null): Promise<ExternalLinkResult> {
  const cleaned = (rawPhone || '').trim().replace(/[^\d+]/g, '');
  if (!cleaned) {
    return { opened: false, fallbackMessage: 'No phone number available.' };
  }

  const url = `tel:${cleaned}`;
  try {
    const supported = await Linking.canOpenURL(url).catch(() => false);
    if (supported) {
      await Linking.openURL(url);
      return { opened: true };
    }
  } catch {
    // Fall through to clipboard copy fallback (e.g. iOS Simulator / iPad without Phone app)
  }

  try {
    await Clipboard.setStringAsync(cleaned);
    void impactLight();
    return {
      opened: false,
      copied: true,
      fallbackMessage: `Phone dialer unavailable on this device. Copied ${cleaned} to clipboard.`,
    };
  } catch {
    return { opened: false, fallbackMessage: 'Phone dialer unavailable on this device.' };
  }
}

/**
 * Safely opens the native Mail composer (`mailto:`) — and on iOS dynamically falls back
 * to installed third-party Mail apps (Gmail / Outlook) if Apple Mail is unconfigured.
 * Never throws an uncaught promise rejection on iOS Simulator or devices without a mail client;
 * instead copies the email address to the clipboard cleanly.
 */
export async function openMailComposer(
  rawEmail?: string | null,
  subject?: string
): Promise<ExternalLinkResult> {
  const cleaned = (rawEmail || '').trim();
  if (!cleaned) {
    return { opened: false, fallbackMessage: 'No email address available.' };
  }

  const qs = subject ? `?subject=${encodeURIComponent(subject)}` : '';
  const candidates: string[] = [`mailto:${cleaned}${qs}`];
  if (Platform.OS === 'ios') {
    const subjParam = subject ? `&subject=${encodeURIComponent(subject)}` : '';
    candidates.push(
      `googlegmail:///co?to=${encodeURIComponent(cleaned)}${subjParam}`,
      `ms-outlook://compose?to=${encodeURIComponent(cleaned)}${subjParam}`
    );
  }

  for (const url of candidates) {
    try {
      const supported = await Linking.canOpenURL(url).catch(() => false);
      if (supported) {
        await Linking.openURL(url);
        return { opened: true };
      }
    } catch {
      // Try next mail client or fall through to clipboard copy fallback
    }
  }

  try {
    await Clipboard.setStringAsync(cleaned);
    void notifySuccess();
    return {
      opened: false,
      copied: true,
      fallbackMessage: `Mail app unavailable on this device. Copied ${cleaned} to clipboard.`,
    };
  } catch {
    return { opened: false, fallbackMessage: 'Mail app unavailable on this device.' };
  }
}

/**
 * Safely opens the user's Mail inbox app (e.g. after sending a password reset link).
 */
export async function openMailInbox(): Promise<ExternalLinkResult> {
  const candidates =
    Platform.OS === 'ios'
      ? ['message://', 'googlegmail://', 'ms-outlook://', 'mailto:']
      : ['mailto:'];
  for (const url of candidates) {
    try {
      const supported = await Linking.canOpenURL(url).catch(() => false);
      if (supported) {
        await Linking.openURL(url);
        return { opened: true };
      }
    } catch {
      // Try next candidate
    }
  }
  return { opened: false, fallbackMessage: 'No Mail app is configured on this device.' };
}

/**
 * Opens coordinates in native Maps:
 * - iOS: opens Apple Maps directly (`maps://` -> `https://maps.apple.com/`) so it works on both
 *   physical iPhones and iOS Simulator without requiring third-party map apps.
 * - Android: opens `geo:` intent, falling back to Google Maps web.
 * - Web: opens Google Maps in a new browser tab.
 */
export async function openNativeMaps(
  lat: number,
  lng: number,
  label?: string
): Promise<ExternalLinkResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { opened: false, fallbackMessage: 'Invalid location coordinates.' };
  }

  const encoded = encodeURIComponent(label || 'Shared Location');
  const webGoogleUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  if (Platform.OS === 'web') {
    try {
      const opened = globalThis.window?.open?.(webGoogleUrl, '_blank', 'noopener,noreferrer');
      if (opened) return { opened: true };
    } catch {
      // fall through
    }
    try {
      await Linking.openURL(webGoogleUrl);
      return { opened: true };
    } catch {
      return { opened: false, fallbackMessage: 'Unable to open Maps.' };
    }
  }

  if (Platform.OS === 'ios') {
    // Direct Apple Maps deep links first — native on every iOS device & Simulator
    const iosCandidates = [
      `maps://?ll=${lat},${lng}&q=${encoded}`,
      `https://maps.apple.com/?ll=${lat},${lng}&q=${encoded}`,
      `comgooglemaps://?q=${lat},${lng}&center=${lat},${lng}`,
      webGoogleUrl,
    ];
    for (const candidate of iosCandidates) {
      try {
        await Linking.openURL(candidate);
        return { opened: true };
      } catch {
        // try next candidate
      }
    }
    return { opened: false, fallbackMessage: 'Unable to open Apple Maps on this device.' };
  }

  // Android
  const geoUrl = `geo:${lat},${lng}?q=${lat},${lng}(${encoded})`;
  try {
    if (await Linking.canOpenURL(geoUrl).catch(() => false)) {
      await Linking.openURL(geoUrl);
      return { opened: true };
    }
  } catch {
    // fallback to web URL
  }
  try {
    await Linking.openURL(webGoogleUrl);
    return { opened: true };
  } catch {
    return { opened: false, fallbackMessage: 'Unable to open Maps.' };
  }
}

export function isSafeHttpUrl(rawUrl?: string | null): boolean {
  const url = String(rawUrl || '').trim();
  if (!url || !/^https?:\/\//i.test(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isProtectedApiUrl(rawUrl?: string | null, apiBaseUrl: string = getApiBaseUrl()): boolean {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  if (url.startsWith('/api/') || url.startsWith('/uploads/')) return true;
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    const parsedTarget = new URL(url);
    const parsedBase = new URL(apiBaseUrl);
    if (
      parsedTarget.origin === parsedBase.origin &&
      (parsedTarget.pathname.startsWith('/api/') || parsedTarget.pathname.startsWith('/uploads/'))
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function extractProtectedApiPath(rawUrl: string, apiBaseUrl: string = getApiBaseUrl()): string {
  const url = rawUrl.trim();
  if (url.startsWith('/')) return url;
  try {
    const parsedTarget = new URL(url);
    const parsedBase = new URL(apiBaseUrl);
    if (parsedTarget.origin === parsedBase.origin) {
      return `${parsedTarget.pathname}${parsedTarget.search}`;
    }
  } catch {
    // fallback
  }
  return url;
}

function inferDownloadFilename(rawUrl: string, suggestedFileName?: string): string {
  const cleanSuggested = String(suggestedFileName || '').trim();
  if (cleanSuggested) return cleanSuggested;
  try {
    const cleanPath = rawUrl.split('?')[0].split('#')[0];
    const segs = cleanPath.split('/').filter(Boolean);
    const last = segs[segs.length - 1] || '';
    const prev = segs[segs.length - 2] || '';
    const candidate = last === 'download' || last === 'stream' ? prev : last;
    const decoded = decodeURIComponent(candidate || 'attachment');
    if (decoded && decoded !== 'api') return decoded;
  } catch {
    // fallback
  }
  return `attachment-${Date.now()}`;
}

export async function openProtectedOrExternalUrl(
  rawUrl?: string | null,
  suggestedFileName?: string
): Promise<ExternalLinkResult> {
  const url = String(rawUrl || '').trim();
  if (!url) {
    return { opened: false, fallbackMessage: 'No document or attachment URL is available.' };
  }
  if (isProtectedApiUrl(url)) {
    const apiPath = extractProtectedApiPath(url);
    const fileName = inferDownloadFilename(apiPath, suggestedFileName);
    const res = await downloadAuthenticatedFile(apiPath, fileName);
    if (res.ok) {
      return { opened: true };
    }
    return {
      opened: false,
      fallbackMessage: res.error || 'Unable to download protected file. Please try again.',
    };
  }
  return openSafeUrl(url);
}

export async function openSafeUrl(rawUrl?: string | null): Promise<ExternalLinkResult> {
  const url = (rawUrl || '').trim();
  if (!isSafeHttpUrl(url)) {
    return { opened: false, fallbackMessage: 'Blocked unsafe or unsupported URL scheme.' };
  }
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (opened) return { opened: true };
    }
    await Linking.openURL(url);
    return { opened: true };
  } catch {
    return { opened: false, fallbackMessage: `Unable to open ${url}` };
  }
}
