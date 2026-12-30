import {
  BrandColors,
  DarkTheme,
  LightTheme,
  type ThemePalette,
} from "@/theme/tokens";
import type { ChartTheme } from "./theme";

/**
 * Resolves MasterHRMS's live light/dark mobile palette into Bklit native-chart
 * hex tokens (Skia cannot evaluate CSS variables, oklch(), or DynamicColorIOS).
 */
export function buildMasterHrmsChartTheme(
  appTheme: Pick<ThemePalette, "mode">
): Partial<ChartTheme> {
  const isDark = appTheme.mode === "dark";
  const palette = isDark ? DarkTheme : LightTheme;
  return {
    linePrimary: palette.brandPrimary || BrandColors.emerald,
    lineSecondary: "#0284C7",
    positive: BrandColors.emeraldLight,
    negative: "#EF4444",
    grid: isDark ? "rgba(148, 163, 184, 0.2)" : "rgba(15, 23, 42, 0.1)",
    crosshair: isDark ? "#94A3B8" : "#64748B",
    label: palette.textSecondary,
    foreground: palette.textPrimary,
    foregroundMuted: palette.textSecondary,
    tooltipBackground: palette.bgElevated,
    tooltipForeground: palette.textPrimary,
    tooltipMuted: palette.textSecondary,
    tooltipBorder: isDark ? "rgba(148, 163, 184, 0.24)" : "rgba(15, 23, 42, 0.12)",
    dotRing: palette.bgSurface,
    tickerBackground: isDark ? "#F8FAFC" : "#0F172A",
    tickerForeground: isDark ? "#0F172A" : "#FFFFFF",
  };
}
