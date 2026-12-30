import { ColorValue, DynamicColorIOS, Platform, TextStyle } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'system';

// MasterHRMS Unified Single Brand Accent (Emerald — used rarely on primary actions & active indicators)
export const BrandColors = {
  emerald: '#059669',
  emeraldLight: '#10B981',
  emeraldPressed: '#047857',
  emeraldSoftLight: '#ECFDF5',
  emeraldSoftDark: '#0D2920',
  // Legacy aliases mapped cleanly onto WCAG AA >=4.5:1 Emerald ink (Rule 5 & Rule 6)
  indigo: '#047857',
  indigoLight: '#10B981',
  indigoPressed: '#047857',
  indigoSoftLight: '#ECFDF5',
  indigoSoftDark: '#0D2920',
  orange: '#059669',
  orangePressed: '#047857',
  orangeSoftLight: '#ECFDF5',
  orangeSoftDark: '#0D2920',
  blue: '#059669',
  blueDark: '#047857',
  blueSoftLight: '#ECFDF5',
  blueSoftDark: '#0D2920',
  violet: '#059669',
  violetSoftLight: '#ECFDF5',
  violetSoftDark: '#0D2920',
} as const;

// Talento 8-Card Attendance Status Border Colors (Screens 18–22)
export const TalentoStatusColors = {
  notClockedIn: '#F75555',
  clockIn: '#246BFD',
  leave: '#607D8B',
  break: '#4AAF57',
  afterBreak: '#FF981F',
  clockOut: '#9C27B0',
  overtimeIn: '#00BCD4',
  overtimeOut: '#795548',
  sparkPositive: '#12B76A',
  sparkNegative: '#F75555',
} as const;

export const TalentoAvatarTints = [
  '#FFE4E6',
  '#DBEAFE',
  '#FEF3C7',
  '#E0E7FF',
  '#D1FAE5',
  '#F3E8FF',
  '#FFEDD5',
  '#CFFAFE',
] as const;

/**
 * Semantic tokens for always-dark calling stages, video surfaces, and high-contrast
 * badge/hero strokes (replaces raw '#FFFFFF' / '#000000' literals in calling & hero views).
 */
export const CallSurfaceTokens = {
  stageBg: '#000000',
  onDark: '#FFFFFF',
  onDarkMuted: 'rgba(255, 255, 255, 0.72)',
  heroInk: '#212121',
} as const;

export interface StringThemePalette {
  mode: 'light' | 'dark';
  bgCanvas: string;
  bgSurface: string;
  bgSurfaceAlt: string;
  bgElevated: string;
  bgBrandSoft: string;
  bgInfoSoft: string;
  bgSuccessSoft: string;
  bgWarningSoft: string;
  bgDangerSoft: string;
  bgVioletSoft: string;
  bgAiSoft: string;
  brandPrimary: string;
  brandPressed: string;
  accentInfo: string;
  accentViolet: string;
  aiAccent: string;
  aiBorder: string;
  success: string;
  warning: string;
  danger: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnBrand: string;
  border: string;
  borderSubtle: string;
  icon: string;
  tabBarBg: string;
  scrim: string;
}

export interface ThemePalette {
  mode: 'light' | 'dark';
  bgCanvas: ColorValue;
  bgSurface: ColorValue;
  bgSurfaceAlt: ColorValue;
  bgElevated: ColorValue;
  bgBrandSoft: ColorValue;
  bgInfoSoft: ColorValue;
  bgSuccessSoft: ColorValue;
  bgWarningSoft: ColorValue;
  bgDangerSoft: ColorValue;
  bgVioletSoft: ColorValue;
  bgAiSoft: ColorValue;
  brandPrimary: ColorValue;
  brandPressed: ColorValue;
  accentInfo: ColorValue;
  accentViolet: ColorValue;
  aiAccent: ColorValue;
  aiBorder: ColorValue;
  success: ColorValue;
  warning: ColorValue;
  danger: ColorValue;
  textPrimary: ColorValue;
  textSecondary: ColorValue;
  textMuted: ColorValue;
  textOnBrand: ColorValue;
  border: ColorValue;
  borderSubtle: ColorValue;
  icon: ColorValue;
  tabBarBg: ColorValue;
  scrim: ColorValue;
}

export const LightTheme: StringThemePalette = {
  mode: 'light',
  bgCanvas: '#FAF8F4',
  bgSurface: '#FFFFFF',
  bgSurfaceAlt: '#F2EFE9',
  bgElevated: '#FFFFFF',
  bgBrandSoft: '#ECFDF5',
  bgInfoSoft: '#F2EFE9',
  bgSuccessSoft: '#ECFDF5',
  bgWarningSoft: '#FFF7E8',
  bgDangerSoft: '#FFF0F2',
  bgVioletSoft: '#F2EFE9',
  bgAiSoft: '#F3F0FF',
  brandPrimary: '#059669',
  brandPressed: '#047857',
  accentInfo: '#047857',
  accentViolet: '#047857',
  aiAccent: '#6D28D9',
  aiBorder: '#DDD6FE',
  success: '#047857',
  warning: '#B45309',
  danger: '#BE123C',
  textPrimary: '#171512',
  textSecondary: '#58534B',
  textMuted: '#6D675E',
  textOnBrand: '#FFFFFF',
  border: '#E8E4DC',
  borderSubtle: '#F2EFE8',
  icon: '#58534B',
  tabBarBg: '#FFFFFF',
  scrim: 'rgba(23, 21, 18, 0.42)',
};

/**
 * Sunlit White iOS 26 Liquid Glass PEEK tokens (capsule, blown-crystal lens, cobalt caustic tint).
 */
export const PeekGlassTokens = {
  cobalt: '#007AFF',
  cobaltInk: '#005EC4',
  cobaltSoftLight: 'rgba(0, 122, 255, 0.14)',
  cobaltSoftDark: 'rgba(56, 152, 255, 0.22)',
  cobaltFocusBgLight: '#F1F7FF',
  cobaltFocusBgDark: '#132542',
  alabaster: '#FAF8F4',
  obsidian: '#171512',
  capsuleBgLight: 'rgba(255, 255, 255, 0.78)',
  capsuleBgDark: 'rgba(24, 27, 36, 0.80)',
  lensBgLight: 'rgba(255, 255, 255, 0.90)',
  lensBgDark: 'rgba(42, 48, 66, 0.90)',
  splitLensBgLight: 'rgba(232, 244, 255, 0.90)',
  splitLensBgDark: 'rgba(26, 48, 78, 0.90)',
  specularRimLight: 'rgba(255, 255, 255, 0.96)',
  specularRimDark: 'rgba(255, 255, 255, 0.22)',
  sheetBgLight: 'rgba(255, 255, 255, 0.94)',
  sheetBgDark: 'rgba(24, 27, 36, 0.94)',
} as const;

export const DarkTheme: StringThemePalette = {
  mode: 'dark',
  bgCanvas: '#0E0F13',
  bgSurface: '#171920',
  bgSurfaceAlt: '#22252F',
  bgElevated: '#1F222C',
  bgBrandSoft: '#0D2920',
  bgInfoSoft: '#1E2430',
  bgSuccessSoft: '#0D2920',
  bgWarningSoft: '#322410',
  bgDangerSoft: '#351920',
  bgVioletSoft: '#1E2430',
  bgAiSoft: '#1F1A33',
  brandPrimary: '#10B981',
  brandPressed: '#059669',
  accentInfo: '#10B981',
  accentViolet: '#10B981',
  aiAccent: '#A78BFA',
  aiBorder: '#3B2F63',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#FB7185',
  textPrimary: '#F8FAFC',
  textSecondary: '#C2C7D6',
  textMuted: '#8E94A6',
  textOnBrand: '#FFFFFF',
  border: '#2A2D39',
  borderSubtle: '#1E212B',
  icon: '#A4A9B8',
  tabBarBg: '#171920',
  scrim: 'rgba(6, 7, 11, 0.72)',
};

function dyn(light: string, dark: string): ColorValue {
  if (Platform.OS === 'ios') {
    return DynamicColorIOS({ light, dark });
  }
  return light;
}

const IosDynamicBase: Omit<ThemePalette, 'mode'> = {
  bgCanvas: dyn(LightTheme.bgCanvas, DarkTheme.bgCanvas),
  bgSurface: dyn(LightTheme.bgSurface, DarkTheme.bgSurface),
  bgSurfaceAlt: dyn(LightTheme.bgSurfaceAlt, DarkTheme.bgSurfaceAlt),
  bgElevated: dyn(LightTheme.bgElevated, DarkTheme.bgElevated),
  bgBrandSoft: dyn(LightTheme.bgBrandSoft, DarkTheme.bgBrandSoft),
  bgInfoSoft: dyn(LightTheme.bgInfoSoft, DarkTheme.bgInfoSoft),
  bgSuccessSoft: dyn(LightTheme.bgSuccessSoft, DarkTheme.bgSuccessSoft),
  bgWarningSoft: dyn(LightTheme.bgWarningSoft, DarkTheme.bgWarningSoft),
  bgDangerSoft: dyn(LightTheme.bgDangerSoft, DarkTheme.bgDangerSoft),
  bgVioletSoft: dyn(LightTheme.bgVioletSoft, DarkTheme.bgVioletSoft),
  bgAiSoft: dyn(LightTheme.bgAiSoft, DarkTheme.bgAiSoft),
  brandPrimary: dyn(LightTheme.brandPrimary, DarkTheme.brandPrimary),
  brandPressed: dyn(LightTheme.brandPressed, DarkTheme.brandPressed),
  accentInfo: dyn(LightTheme.accentInfo, DarkTheme.accentInfo),
  accentViolet: dyn(LightTheme.accentViolet, DarkTheme.accentViolet),
  aiAccent: dyn(LightTheme.aiAccent, DarkTheme.aiAccent),
  aiBorder: dyn(LightTheme.aiBorder, DarkTheme.aiBorder),
  success: dyn(LightTheme.success, DarkTheme.success),
  warning: dyn(LightTheme.warning, DarkTheme.warning),
  danger: dyn(LightTheme.danger, DarkTheme.danger),
  textPrimary: dyn(LightTheme.textPrimary, DarkTheme.textPrimary),
  textSecondary: dyn(LightTheme.textSecondary, DarkTheme.textSecondary),
  textMuted: dyn(LightTheme.textMuted, DarkTheme.textMuted),
  textOnBrand: dyn(LightTheme.textOnBrand, DarkTheme.textOnBrand),
  border: dyn(LightTheme.border, DarkTheme.border),
  borderSubtle: dyn(LightTheme.borderSubtle, DarkTheme.borderSubtle),
  icon: dyn(LightTheme.icon, DarkTheme.icon),
  tabBarBg: dyn(LightTheme.tabBarBg, DarkTheme.tabBarBg),
  scrim: dyn(LightTheme.scrim, DarkTheme.scrim),
};

export const IosSystemLightTheme: ThemePalette = {
  mode: 'light',
  ...IosDynamicBase,
};

export const IosSystemDarkTheme: ThemePalette = {
  mode: 'dark',
  ...IosDynamicBase,
};

export const FontFamily = {
  regular: 'PublicSans_400Regular',
  medium: 'PublicSans_500Medium',
  semiBold: 'PublicSans_600SemiBold',
  bold: 'PublicSans_700Bold',
  extraBold: 'PublicSans_800ExtraBold',
} as const;

/**
 * Strict 4-Size Type Scale + Tighter Headings (-2% to -4%):
 * Tier 1: 28pt (Display, -3.5%)
 * Tier 2: 20pt (Headings h1/h2, -2.5% to -2.8%)
 * Tier 3: 16pt (Subheadings, Card Titles & Body)
 * Tier 4: 13pt (Captions & Metadata)
 */
export const Typography = {
  display: {
    fontFamily: FontFamily.extraBold,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.98,
  },
  h1: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.56,
  },
  h2: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.44,
  },
  h3: {
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.32,
  },
  cardTitle: {
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.32,
  },
  body: {
    fontFamily: FontFamily.regular,
    fontSize: 16,
    lineHeight: 24,
  },
  bodySemiBold: {
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
    lineHeight: 24,
  },
  caption: {
    fontFamily: FontFamily.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  captionSemiBold: {
    fontFamily: FontFamily.semiBold,
    fontSize: 13,
    lineHeight: 18,
  },
  micro: {
    fontFamily: FontFamily.semiBold,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.1,
  },
} as const satisfies Record<string, TextStyle>;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 28,
} as const;

/** Unified 8pt spatial grid for every mobile screen (Rule 4 & Rule 7) */
export const LayoutGrid = {
  unit: 8,
  gutter: 20,
  sectionGap: 28,
  cardPadding: 18,
  columnGap: 12,
  maxContentWidth: 680,
} as const;

export const Radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  xxl: 28,
  full: 999,
} as const;

/**
 * Apple HIG Concentric Corner Geometry helper:
 * Always computes R_inner = max(6, R_outer - padding) so nested icons,
 * thumbnails, and inner tiles nest optically inside their parent card.
 */
export function concentricRadius(outerRadius: number, padding: number): number {
  return Math.max(6, Math.round(outerRadius - padding));
}

export const TouchTarget = {
  minSize: 44,
} as const;

export const Shadows = {
  soft: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  elevatedMd: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 5,
  },
  orangeGlow: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 4,
  },
  blueGlow: {
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 4,
  },
} as const;

export const Motion = {
  revealDuration: 700,
  uiDuration: 280,
  easeOutBezier: [0.16, 1, 0.3, 1] as const,
  pressScale: 0.97,
  pressDuration: 140,
  springSettle: { damping: 24, stiffness: 220, mass: 0.95 },
  springBounce: { damping: 20, stiffness: 200, mass: 0.9 },
} as const;
