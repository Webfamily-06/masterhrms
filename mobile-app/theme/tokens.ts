import { ColorValue, DynamicColorIOS, Platform, TextStyle } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'system';

// Talento 1:1 Primary & Accent Palette (sampled directly from Talento Figma renders)
export const BrandColors = {
  indigo: '#6C61FE',
  indigoLight: '#7E73FF',
  indigoPressed: '#5A4EEB',
  indigoSoftLight: '#F1EFFF',
  indigoSoftDark: '#232046',
  orange: '#6C61FE',
  orangePressed: '#5A4EEB',
  orangeSoftLight: '#F1EFFF',
  orangeSoftDark: '#232046',
  blue: '#246BFD',
  blueDark: '#1D58D6',
  blueSoftLight: '#EEF4FF',
  blueSoftDark: '#122244',
  violet: '#7E73FF',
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
  bgCanvas: '#F8F9FB',
  bgSurface: '#FFFFFF',
  bgSurfaceAlt: '#F1F2F6',
  bgElevated: '#FFFFFF',
  bgBrandSoft: '#F1EFFF',
  bgInfoSoft: '#EEF4FF',
  bgSuccessSoft: '#ECFDF3',
  bgWarningSoft: '#FFF7EB',
  bgDangerSoft: '#FFF0F0',
  bgVioletSoft: '#F3F1FF',
  brandPrimary: '#6C61FE',
  brandPressed: '#5A4EEB',
  accentInfo: '#246BFD',
  accentViolet: '#7E73FF',
  success: '#12B76A',
  warning: '#FF981F',
  danger: '#F75555',
  textPrimary: '#212121',
  textSecondary: '#616161',
  textMuted: '#9E9E9E',
  textOnBrand: '#FFFFFF',
  border: '#E8EAF0',
  borderSubtle: '#F1F2F6',
  icon: '#616161',
  tabBarBg: '#FFFFFF',
  scrim: 'rgba(18, 20, 28, 0.45)',
};

export const DarkTheme: StringThemePalette = {
  mode: 'dark',
  bgCanvas: '#191A1F',
  bgSurface: '#1F222B',
  bgSurfaceAlt: '#272B36',
  bgElevated: '#262A35',
  bgBrandSoft: '#252246',
  bgInfoSoft: '#162442',
  bgSuccessSoft: '#112E22',
  bgWarningSoft: '#332411',
  bgDangerSoft: '#361A1E',
  bgVioletSoft: '#27224B',
  brandPrimary: '#7B70FF',
  brandPressed: '#6C61FE',
  accentInfo: '#3B82F6',
  accentViolet: '#9187FF',
  success: '#22C55E',
  warning: '#FFB020',
  danger: '#FF6464',
  textPrimary: '#FFFFFF',
  textSecondary: '#B5B9C6',
  textMuted: '#7E8394',
  textOnBrand: '#FFFFFF',
  border: '#2E3240',
  borderSubtle: '#252935',
  icon: '#B5B9C6',
  tabBarBg: '#1F222B',
  scrim: 'rgba(9, 10, 15, 0.72)',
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

export const Typography: Record<string, TextStyle> = {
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
    fontSize: 14,
    lineHeight: 20,
  },
  bodySemiBold: {
    fontFamily: FontFamily.semiBold,
    fontSize: 14,
    lineHeight: 20,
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
};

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
  xl: 22,
  xxl: 28,
  full: 999,
} as const;

export const Shadows = {
  soft: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  elevatedMd: {
    shadowColor: '#6C61FE',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 6,
  },
  orangeGlow: {
    shadowColor: '#6C61FE',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
    elevation: 5,
  },
  blueGlow: {
    shadowColor: '#246BFD',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 5,
  },
} as const;

export const Motion = {
  pressScale: 0.97,
  pressDuration: 110,
  springSettle: { damping: 22, stiffness: 260, mass: 0.9 },
  springBounce: { damping: 16, stiffness: 240, mass: 0.85 },
} as const;
