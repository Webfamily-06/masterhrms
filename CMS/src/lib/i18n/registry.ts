/**
 * FIX-047 (GAP-037): Centralized Scalable Language Registry
 *
 * Adding a new language in the future requires ONLY:
 *   1. Adding its locale file under `./locales/<code>.ts` implementing `Record<TranslationKey, string>`
 *   2. Registering its entry in `LANGUAGE_REGISTRY` below and exporting it from `./locales/index.ts`
 * No component rewrites or hardcoded language checks are needed anywhere in the application.
 */

export type SupportedLocaleCode = "en" | "ta" | "hi" | "ml" | "te" | "kn";

export interface LanguageDefinition {
  code: SupportedLocaleCode;
  name: string;
  nativeName: string;
  shortLabel: string;
  bcp47: string;
  dir: "ltr" | "rtl";
  script: string;
  enabled: boolean;
}

export const DEFAULT_LOCALE: SupportedLocaleCode = "en";

export const LANGUAGE_REGISTRY: readonly LanguageDefinition[] = [
  {
    code: "en",
    name: "English",
    nativeName: "English",
    shortLabel: "EN",
    bcp47: "en-IN",
    dir: "ltr",
    script: "Latin",
    enabled: true,
  },
  {
    code: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    shortLabel: "தமிழ்",
    bcp47: "ta-IN",
    dir: "ltr",
    script: "Tamil",
    enabled: true,
  },
  {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    shortLabel: "हिन्दी",
    bcp47: "hi-IN",
    dir: "ltr",
    script: "Devanagari",
    enabled: true,
  },
  {
    code: "ml",
    name: "Malayalam",
    nativeName: "മലയാളം",
    shortLabel: "മലയാളം",
    bcp47: "ml-IN",
    dir: "ltr",
    script: "Malayalam",
    enabled: true,
  },
  {
    code: "te",
    name: "Telugu",
    nativeName: "తెలుగు",
    shortLabel: "తెలుగు",
    bcp47: "te-IN",
    dir: "ltr",
    script: "Telugu",
    enabled: true,
  },
  {
    code: "kn",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    shortLabel: "ಕನ್ನಡ",
    bcp47: "kn-IN",
    dir: "ltr",
    script: "Kannada",
    enabled: true,
  },
] as const;

const REGISTERED_CODE_SET = new Set<string>(
  LANGUAGE_REGISTRY.filter((lang) => lang.enabled).map((lang) => lang.code)
);

export function getRegisteredLanguages(): readonly LanguageDefinition[] {
  return LANGUAGE_REGISTRY.filter((lang) => lang.enabled);
}

export function isSupportedLocale(value: string | null | undefined): value is SupportedLocaleCode {
  if (!value) return false;
  return REGISTERED_CODE_SET.has(String(value).trim().toLowerCase());
}

export function resolveLocaleCode(value: string | null | undefined): SupportedLocaleCode {
  if (!value) return DEFAULT_LOCALE;
  const raw = String(value).trim().toLowerCase();
  if (isSupportedLocale(raw)) return raw;
  const base = raw.split(/[-_]/)[0];
  if (isSupportedLocale(base)) return base;
  return DEFAULT_LOCALE;
}

export function getLanguageDefinition(code: string | null | undefined): LanguageDefinition {
  const resolved = resolveLocaleCode(code);
  return LANGUAGE_REGISTRY.find((l) => l.code === resolved) || LANGUAGE_REGISTRY[0];
}
