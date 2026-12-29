import type { SupportedLocaleCode } from "../registry";
import { LANGUAGE_REGISTRY } from "../registry";
import { en, type TranslationKey } from "./en";
import { ta } from "./ta";
import { hi } from "./hi";
import { ml } from "./ml";
import { te } from "./te";
import { kn } from "./kn";

export type { TranslationKey };

export const LOCALE_BUNDLES: Record<SupportedLocaleCode, Record<TranslationKey, string>> = {
  en,
  ta,
  hi,
  ml,
  te,
  kn,
};

export interface LocaleParityEntry {
  code: SupportedLocaleCode;
  name: string;
  nativeName: string;
  totalExpectedKeys: number;
  translatedKeys: number;
  coveragePct: number;
  missingKeys: string[];
  extraKeys: string[];
}

/**
 * Computes exact translation key parity across all registered locales against canonical English (`en`).
 */
export function auditLocaleParity(): {
  canonicalKeyCount: number;
  locales: LocaleParityEntry[];
  allAtFullParity: boolean;
} {
  const canonicalKeys = Object.keys(en) as TranslationKey[];
  const canonicalSet = new Set<string>(canonicalKeys);

  const locales: LocaleParityEntry[] = LANGUAGE_REGISTRY.map((lang) => {
    const bundle = LOCALE_BUNDLES[lang.code] as Record<string, string> | undefined;
    const bundleKeys = bundle ? Object.keys(bundle) : [];
    const missingKeys = canonicalKeys.filter((k) => !bundle || !String(bundle[k] || "").trim());
    const extraKeys = bundleKeys.filter((k) => !canonicalSet.has(k));
    const translatedKeys = canonicalKeys.length - missingKeys.length;
    const coveragePct =
      canonicalKeys.length > 0
        ? Math.round((translatedKeys / canonicalKeys.length) * 1000) / 10
        : 100;

    return {
      code: lang.code,
      name: lang.name,
      nativeName: lang.nativeName,
      totalExpectedKeys: canonicalKeys.length,
      translatedKeys,
      coveragePct,
      missingKeys,
      extraKeys,
    };
  });

  const allAtFullParity = locales.every((l) => l.missingKeys.length === 0 && l.extraKeys.length === 0);
  return { canonicalKeyCount: canonicalKeys.length, locales, allAtFullParity };
}
