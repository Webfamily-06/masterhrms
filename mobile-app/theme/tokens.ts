import { Platform, TextStyle } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'system';

export const BrandColors = {
  orange: '#FF6B00',
  orangePressed: '#E05A00',
  orangeSoftLight: '#FFF4ED',
  orangeSoftDark: '#2D1609',
  blue: '#0D6EFD',
  blueDark: '#0A58CA',
  blueSoftLight: '#EFF6FF',
  blueSoftDark: '#0B1E3D',
  violet: '#7C3AED',
  violetSoftLight: '#F5F3FF',
  violetSoftDark: '#221144',
} as const;

export interface ThemePalette {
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

export const LightTheme: ThemePalette = {
  mode: 'light',
  bgCanvas: '#F8FAFC',
  bgSurface: '#FFFFFF',
  bgSurfaceAlt: '#F1F5F9',
  bgElevated: '#FFFFFF',
  bgBrandSoft: '#FFF4ED',
  bgInfoSoft: '#EFF6FF',
  bgSuccessSoft: '#ECFDF5',
  bgWarningSoft: '#FFFBEB',
  bgDangerSoft: '#FFF1F2',
  bgVioletSoft: '#F5F3FF',
  brandPrimary: '#FF6B00',
  brandPressed: '#E05A00',
  accentInfo: '#0D6EFD',
  accentViolet: '#7C3AED',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#E11D48',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  textOnBrand: '#FFFFFF',
  border: '#E2E8F0',
  borderSubtle: '#F1F5F9',
  icon: '#475569',
  tabBarBg: '#FFFFFF',
  scrim: 'rgba(15, 23, 42, 0.45)',
};

export const DarkTheme: ThemePalette = {
  mode: 'dark',
  bgCanvas: '#090E1A',
  bgSurface: '#0F172A',
  bgSurfaceAlt: '#1E293B',
  bgElevated: '#1E293B',
  bgBrandSoft: '#2D1609',
  bgInfoSoft: '#0B1E3D',
  bgSuccessSoft: '#072A1E',
  bgWarningSoft: '#2F1E05',
  bgDangerSoft: '#330C15',
  bgVioletSoft: '#221144',
  brandPrimary: '#FF6B00',
  brandPressed: '#E05A00',
  accentInfo: '#3B82F6',
  accentViolet: '#8B5CF6',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#F43F5E',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textOnBrand: '#FFFFFF',
  border: '#334155',
  borderSubtle: '#1E293B',
  icon: '#CBD5E1',
  tabBarBg: '#0F172A',
  scrim: 'rgba(2, 6, 23, 0.72)',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 999,
} as const;

export const FontFamily = {
  regular: Platform.select({ web: 'PublicSans_400Regular, "Public Sans", system-ui, sans-serif', default: 'PublicSans_400Regular' }),
  medium: Platform.select({ web: 'PublicSans_500Medium, "Public Sans", system-ui, sans-serif', default: 'PublicSans_500Medium' }),
  semiBold: Platform.select({ web: 'PublicSans_600SemiBold, "Public Sans", system-ui, sans-serif', default: 'PublicSans_600SemiBold' }),
  bold: Platform.select({ web: 'PublicSans_700Bold, "Public Sans", system-ui, sans-serif', default: 'PublicSans_700Bold' }),
  extraBold: Platform.select({ web: 'PublicSans_800ExtraBold, "Public Sans", system-ui, sans-serif', default: 'PublicSans_800ExtraBold' }),
} as const;

export const Typography: Record<string, TextStyle> = {
  display: { fontFamily: FontFamily.extraBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  h1: { fontFamily: FontFamily.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  h2: { fontFamily: FontFamily.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  h3: { fontFamily: FontFamily.bold, fontSize: 17, lineHeight: 23, letterSpacing: -0.2 },
  cardTitle: { fontFamily: FontFamily.semiBold, fontSize: 15, lineHeight: 21 },
  body: { fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  bodyMedium: { fontFamily: FontFamily.medium, fontSize: 14, lineHeight: 20 },
  bodySemiBold: { fontFamily: FontFamily.semiBold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: FontFamily.regular, fontSize: 12, lineHeight: 16 },
  captionSemiBold: { fontFamily: FontFamily.semiBold, fontSize: 12, lineHeight: 16 },
  micro: { fontFamily: FontFamily.semiBold, fontSize: 11, lineHeight: 14, letterSpacing: 0.2 },
};

export const Shadows = {
  cardSm: Platform.select({
    web: { boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)' },
    default: { boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)' },
  }),
  elevatedMd: Platform.select({
    web: { boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)' },
    default: { boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)' },
  }),
  orangeGlow: Platform.select({
    web: { boxShadow: '0 8px 20px rgba(255, 107, 0, 0.28)' },
    default: { boxShadow: '0 8px 20px rgba(255, 107, 0, 0.28)' },
  }),
  blueGlow: Platform.select({
    web: { boxShadow: '0 8px 20px rgba(13, 110, 253, 0.24)' },
    default: { boxShadow: '0 8px 20px rgba(13, 110, 253, 0.24)' },
  }),
} as const;

export const Motion = {
  pressScale: 0.97,
  pressDuration: 120,
  springSettle: { duration: 380, dampingRatio: 1 },
  springBounce: { duration: 400, dampingRatio: 0.78 },
} as const;
