import { mobileEn, type MobileTranslationKey } from "./en";
import { mobileTa } from "./ta";
import { mobileHi } from "./hi";
import { mobileMl } from "./ml";
import { mobileTe } from "./te";
import { mobileKn } from "./kn";

export type MobileLocale = "en" | "ta" | "hi" | "ml" | "te" | "kn";
export type { MobileTranslationKey };

export interface MobileLanguageDefinition {
  code: MobileLocale;
  name: string;
  nativeName: string;
  bcp47: string;
  dir: "ltr" | "rtl";
}

export const MOBILE_LANGUAGE_REGISTRY: readonly MobileLanguageDefinition[] = [
  { code: "en", name: "English", nativeName: "English", bcp47: "en-IN", dir: "ltr" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்", bcp47: "ta-IN", dir: "ltr" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", bcp47: "hi-IN", dir: "ltr" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം", bcp47: "ml-IN", dir: "ltr" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు", bcp47: "te-IN", dir: "ltr" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ", bcp47: "kn-IN", dir: "ltr" },
] as const;

export const MOBILE_LOCALES: Record<MobileLocale, Record<MobileTranslationKey, string>> = {
  en: mobileEn,
  ta: mobileTa,
  hi: mobileHi,
  ml: mobileMl,
  te: mobileTe,
  kn: mobileKn,
};
