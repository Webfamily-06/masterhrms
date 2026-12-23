/**
 * MasterHRMS Remotion Pro Studio — Single Source of Brand Design Tokens
 * Grounded directly in CMS/src/styles/variable.css.
 */
import { loadFont as loadInterTight } from "@remotion/google-fonts/InterTight";
import { loadFont as loadPlusJakarta } from "@remotion/google-fonts/PlusJakartaSans";

const interTight = loadInterTight("normal", {
  weights: ["500", "600", "700", "800"],
  subsets: ["latin"],
});

const plusJakarta = loadPlusJakarta("normal", {
  weights: ["500", "600", "700", "800"],
  subsets: ["latin"],
});

export const THEME = {
  fonts: {
    display: `${interTight.fontFamily}, "Inter Tight", system-ui, sans-serif`,
    body: `${plusJakarta.fontFamily}, "Plus Jakarta Sans", system-ui, sans-serif`,
  },
  colors: {
    bgDeep: "#070b10",
    bgSurface: "#0f1217",
    bgCard: "#13171e",
    bgElevated: "#181d26",
    borderSubtle: "rgba(255, 255, 255, 0.11)",
    borderGlow: "rgba(134, 79, 254, 0.42)",
    primary: "#864ffe",
    primaryBright: "#a585ff",
    primaryDeep: "#6d1fe2",
    accentCyan: "#23eed6",
    accentMint: "#c6f56f",
    textPrimary: "#f8fafc",
    textSecondary: "#cbd5e1",
    textMuted: "#94a3b8",
    success: "#34d399",
  },
  springs: {
    camera: { damping: 24, stiffness: 120, mass: 0.9 },
    snappy: { damping: 20, stiffness: 260, mass: 0.65 },
    gentle: { damping: 26, stiffness: 105, mass: 1.0 },
    pop: { damping: 14, stiffness: 300, mass: 0.55 },
  },
  fps: 60,
} as const;
