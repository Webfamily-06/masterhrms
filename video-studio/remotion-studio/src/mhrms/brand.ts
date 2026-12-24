/**
 * MasterHRMS Official Video Visual Identity (Skill v1.0 + motion-design-craft + motion-graphics)
 */
export const MHRMS_BRAND = {
  fps: 30,
  colors: {
    /** Primary background — Intro, outro, chapter cards */
    deepNavy: "#101B32",
    deepNavySurface: "#162442",
    deepNavyElevated: "#1D2E52",
    deepNavyDark: "#0A1222",
    /** Primary accent — Active labels, highlights, recurring light-line motif, click ripple */
    electricBlue: "#2563EB",
    electricBlueLight: "#60A5FA",
    /** Secondary accent — Light panels and supporting elements */
    softBlue: "#EAF1FC",
    /** Light neutral — Text and clean backgrounds */
    cleanWhite: "#F8FAFC",
    /** Secondary text — Supporting text on dark backgrounds */
    slate: "#CBD5E1",
    slateMuted: "#94A3B8",
    /** Success state — ONLY for genuine verified successful states */
    successGreen: "#16A34A",
    successSurface: "rgba(22, 163, 74, 0.16)",
    /** Warning state — Only for genuine warnings */
    warningAmber: "#D97706",
    borderSubtle: "rgba(203, 213, 225, 0.18)",
    borderAccent: "rgba(37, 99, 235, 0.52)",
  },
  /**
   * Critically-damped springs per `motion-design-craft` & `remotion-programmatic-video`:
   * damping: 200 -> smooth, fast enterprise settle with zero playful bounce.
   */
  springs: {
    criticallyDamped: { damping: 200, stiffness: 220, mass: 0.9 },
    restrained: { damping: 42, stiffness: 210, mass: 0.9 },
    camera: { damping: 48, stiffness: 120, mass: 1.05 },
    subtleSettle: { damping: 30, stiffness: 220, mass: 0.85 },
  },
} as const;
