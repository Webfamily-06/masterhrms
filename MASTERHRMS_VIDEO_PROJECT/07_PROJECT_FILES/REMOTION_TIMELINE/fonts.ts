/**
 * MasterHRMS Official Video Typography (Skill v1.0 — Section 3.2)
 *  - Manrope: Large titles, chapter headings, hero statements
 *  - Inter: UI labels, editorial callouts, supporting copy, sentence-case captions
 */
import { loadFont as loadManrope } from "@remotion/google-fonts/Manrope";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";

const manrope = loadManrope("normal", {
  weights: ["600", "700", "800"],
  subsets: ["latin"],
});

const inter = loadInter("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

export const MHRMS_FONTS = {
  title: manrope.fontFamily,
  body: inter.fontFamily,
} as const;
