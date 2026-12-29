/**
 * FIX-047: Expo Mobile Scalable 6-Language Localization (`en`, `ta`, `hi`, `ml`, `te`, `kn`)
 * backed by centralized `MOBILE_LANGUAGE_REGISTRY` and separated per-locale resource files
 * with automatic fallback to English (`en`).
 */

import {
  MOBILE_LANGUAGE_REGISTRY,
  MOBILE_LOCALES,
  type MobileLanguageDefinition,
  type MobileLocale,
  type MobileTranslationKey,
} from "./locales";

export { MOBILE_LANGUAGE_REGISTRY, MOBILE_LOCALES };
export type { MobileLanguageDefinition, MobileLocale, MobileTranslationKey };

const SUPPORTED_MOBILE_CODES = new Set<string>(MOBILE_LANGUAGE_REGISTRY.map((l) => l.code));

export function resolveMobileLocale(locale: string | null | undefined): MobileLocale {
  if (!locale) return "en";
  const raw = String(locale).trim().toLowerCase();
  if (SUPPORTED_MOBILE_CODES.has(raw)) return raw as MobileLocale;
  const base = raw.split(/[-_]/)[0];
  if (SUPPORTED_MOBILE_CODES.has(base)) return base as MobileLocale;
  return "en";
}

export function translateMobile(
  locale: string | null | undefined,
  key: string,
  fallback?: string,
  vars?: Record<string, string | number>
): string {
  const resolved = resolveMobileLocale(locale);
  const bundle = MOBILE_LOCALES[resolved] as Record<string, string> | undefined;
  const english = MOBILE_LOCALES.en as Record<string, string>;
  let text = (bundle && bundle[key]) || english[key] || fallback || key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, "g"), String(v));
    }
  }
  return text;
}

export function auditMobileLocaleParity() {
  const canonicalKeys = Object.keys(MOBILE_LOCALES.en) as MobileTranslationKey[];
  const locales = MOBILE_LANGUAGE_REGISTRY.map((lang) => {
    const bundle = MOBILE_LOCALES[lang.code] as Record<string, string>;
    const missingKeys = canonicalKeys.filter((k) => !bundle || !String(bundle[k] || "").trim());
    const translatedKeys = canonicalKeys.length - missingKeys.length;
    return {
      code: lang.code,
      name: lang.name,
      nativeName: lang.nativeName,
      totalExpectedKeys: canonicalKeys.length,
      translatedKeys,
      coveragePct: Math.round((translatedKeys / canonicalKeys.length) * 1000) / 10,
      missingKeys,
    };
  });
  return {
    canonicalKeyCount: canonicalKeys.length,
    locales,
    allAtFullParity: locales.every((l) => l.missingKeys.length === 0),
  };
}
