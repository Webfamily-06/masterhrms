/**
 * FIX-047 (GAP-037): Scalable Multilingual Localization System
 *
 * Supports 6 initial languages (`en`, `ta`, `hi`, `ml`, `te`, `kn`) through a centralized
 * language registry (`./registry.ts`) and separated per-locale resource files (`./locales/*.ts`).
 * Future languages require only adding a locale resource file and registering it in `registry.ts`.
 */

import { useSyncExternalStore } from "react";
import {
  DEFAULT_LOCALE,
  LANGUAGE_REGISTRY,
  getLanguageDefinition,
  getRegisteredLanguages,
  isSupportedLocale,
  resolveLocaleCode,
  type LanguageDefinition,
  type SupportedLocaleCode,
} from "./registry";
import { LOCALE_BUNDLES, auditLocaleParity, type LocaleParityEntry, type TranslationKey } from "./locales";

export type SupportedIndianLocale = SupportedLocaleCode;
export type { LanguageDefinition, LocaleParityEntry, SupportedLocaleCode, TranslationKey };
export {
  DEFAULT_LOCALE,
  LANGUAGE_REGISTRY,
  LOCALE_BUNDLES,
  auditLocaleParity,
  getLanguageDefinition,
  getRegisteredLanguages,
  isSupportedLocale,
  resolveLocaleCode,
};

/**
 * Backward-compatible metadata array derived dynamically from `LANGUAGE_REGISTRY`.
 */
export const INDIAN_LOCALE_META: ReadonlyArray<{
  code: SupportedIndianLocale;
  label: string;
  nativeLabel: string;
  shortLabel: string;
  bcp47: string;
}> = getRegisteredLanguages().map((lang) => ({
  code: lang.code,
  label: lang.name,
  nativeLabel: lang.nativeName,
  shortLabel: lang.shortLabel,
  bcp47: lang.bcp47,
}));

/**
 * Backward-compatible locale dictionary map backed by separated locale files.
 */
export const INDIAN_LOCALES: Record<SupportedIndianLocale, Record<string, string>> = LOCALE_BUNDLES;

/**
 * Translates a key for any registered locale with automatic fallback to canonical English (`en`),
 * optional caller fallback, and `{{var}}` interpolation. Never throws or returns undefined.
 */
export function translateHr(
  locale: string | null | undefined,
  key: string,
  fallback?: string,
  vars?: Record<string, string | number>
): string {
  const resolved = resolveLocaleCode(locale);
  const bundle = LOCALE_BUNDLES[resolved] as Record<string, string> | undefined;
  const englishBundle = LOCALE_BUNDLES[DEFAULT_LOCALE] as Record<string, string>;
  let text =
    (bundle && bundle[key]) ||
    englishBundle[key] ||
    fallback ||
    key;

  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, "g"), String(v));
    }
  }
  return text;
}

const LOCALE_STORAGE_KEY = "masterhrms_indian_locale";
const LOCALE_EVENT_NAME = "masterhrms-indian-locale-changed";

export function readStoredIndianLocale(): SupportedIndianLocale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    const val = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isSupportedLocale(val)) return val;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCALE;
}

export function setStoredIndianLocale(locale: SupportedIndianLocale) {
  const safeLocale = resolveLocaleCode(locale);
  if (typeof window === "undefined") return;
  try {
    const def = getLanguageDefinition(safeLocale);
    window.localStorage.setItem(LOCALE_STORAGE_KEY, safeLocale);
    document.documentElement.lang = def.bcp47;
    document.documentElement.dir = def.dir;
    window.dispatchEvent(new CustomEvent(LOCALE_EVENT_NAME, { detail: safeLocale }));
  } catch {
    // ignore storage errors
  }
}

function subscribeIndianLocale(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(LOCALE_EVENT_NAME, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(LOCALE_EVENT_NAME, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function useIndianLocale() {
  const locale = useSyncExternalStore(
    subscribeIndianLocale,
    readStoredIndianLocale,
    () => DEFAULT_LOCALE
  );

  const setLocale = (next: SupportedIndianLocale) => {
    setStoredIndianLocale(resolveLocaleCode(next));
  };

  const t = (key: string, fallback?: string, vars?: Record<string, string | number>) =>
    translateHr(locale, key, fallback, vars);

  return {
    locale,
    setLocale,
    t,
    languages: getRegisteredLanguages(),
    activeLanguage: getLanguageDefinition(locale),
  };
}
