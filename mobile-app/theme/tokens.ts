import { ColorValue, DynamicColorIOS, Platform, TextStyle } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'system';

// Talento 1:1 Primary & Accent Palette (sampled directly from Talento Figma renders)
export const BrandColors = {
  indigo: '#5B4EE6',
  indigoLight: '#7E73FF',
  indigoPressed: '#4C3FD4',
  indigoSoftLight: '#F1EFFF',
  indigoSoftDark: '#232046',
  orange: '#5B4EE6',
  orangePressed: '#4C3FD4',
  orangeSoftLight: '#F1EFFF',
  orangeSoftDark: '#232046',
  blue: '#246BFD',
  blueDark: '#1D58D6',
  blueSoftLight: '#EEF4FF',
  blueSoftDark: '#122244',
  violet: '#6D28D9',
  violetSoftLight: '#F3F1FF',
  violetSoftDark: '#241E4B',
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
  brandPrimary: string;
  brandPressed: string;
  accentInfo: string;
  accentViolet: string;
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
  brandPrimary: ColorValue;
  brandPressed: ColorValue;
  accentInfo: ColorValue;
  accentViolet: ColorValue;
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
  bgBrandSoft: '#EFECE6',
  bgInfoSoft: '#EDF4FF',
  bgSuccessSoft: '#EAFBF3',
  bgWarningSoft: '#FFF7E8',
  bgDangerSoft: '#FFF0F2',
  bgVioletSoft: '#F3EEFF',
  brandPrimary: '#171512',
  brandPressed: '#2B2824',
  accentInfo: '#005EC4',
  accentViolet: '#6D28D9',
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
  bgBrandSoft: '#252834',
  bgInfoSoft: '#162442',
  bgSuccessSoft: '#102C21',
  bgWarningSoft: '#322410',
  bgDangerSoft: '#351920',
  bgVioletSoft: '#261E42',
  brandPrimary: '#FFFFFF',
  brandPressed: '#E2E4EC',
  accentInfo: '#60A5FA',
  accentViolet: '#A78BFA',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#FB7185',
  textPrimary: '#F8FAFC',
  textSecondary: '#C2C7D6',
  textMuted: '#8E94A6',
  textOnBrand: '#141519',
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
  brandPrimary: dyn(LightTheme.brandPrimary, DarkTheme.brandPrimary),
  brandPressed: dyn(LightTheme.brandPressed, DarkTheme.brandPressed),
  accentInfo: dyn(LightTheme.accentInfo, DarkTheme.accentInfo),
  accentViolet: dyn(LightTheme.accentViolet, DarkTheme.accentViolet),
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

export const Typography = {
  display: {
    fontFamily: FontFamily.extraBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
  },
  h1: {
    fontFamily: FontFamily.bold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  h2: {
    fontFamily: FontFamily.bold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  h3: {
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  cardTitle: {
    fontFamily: FontFamily.semiBold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.1,
  },
  body: {
    fontFamily: FontFamily.regular,
    fontSize: 16,
    lineHeight: 22,
  },
  bodySemiBold: {
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
    lineHeight: 22,
  },
  caption: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  captionSemiBold: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12,
    lineHeight: 16,
  },
  micro: {
    fontFamily: FontFamily.semiBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.2,
  },
} as const satisfies Record<string, TextStyle>;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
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
  pressScale: 0.97,
  pressDuration: 110,
  springSettle: { damping: 22, stiffness: 260, mass: 0.9 },
  springBounce: { damping: 16, stiffness: 240, mass: 0.85 },
} as const;
