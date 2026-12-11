import React, { type ReactNode, useId } from 'react';
import { type ColorValue, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { getLiquidGlassStyle } from '@/components/ui/liquid-glass';
import { SpringPressable, StaggerReveal } from '@/components/ui/motion-primitives';
import { OpenCoreAssetIcon } from '@/components/ui/opencore-asset-icon';
import { type OpenCoreAssetKey } from '@/constants/opencore-assets';
import { useAppTheme } from '@/hooks/use-app-theme';
import { BrandColors, CallSurfaceTokens, Radius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

export type OpenCoreHeroTone = 'brand' | 'info' | 'success' | 'violet' | 'warning' | 'danger';

export interface OpenCoreHeroStat {
  label: string;
  value: string;
}

export interface OpenCoreHeroBannerProps {
  asset: OpenCoreAssetKey;
  title: string;
  subtitle?: string;
  badgeLabel?: string;
  tone?: OpenCoreHeroTone;
  highlightLabel?: string;
  highlightValue?: string;
  highlightSub?: string;
  masked?: boolean;
  onToggleMask?: () => void;
  stats?: OpenCoreHeroStat[];
  rightSlot?: ReactNode;
  children?: ReactNode;
}

export function BrandGradientCard({
  colors,
  style,
  children,
}: {
  colors: readonly [string, string];
  style?: ViewStyle | (ViewStyle | null | false | undefined)[];
  children: ReactNode;
}) {
  const gradId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <View style={[styles.gradCardRoot, style]}>
      <Svg
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        preserveAspectRatio="none"
      >
        <Defs>
          <SvgLinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={colors[0]} />
            <Stop offset="100%" stopColor={colors[1]} />
          </SvgLinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
      </Svg>
      {children}
    </View>
  );
}

/**
 * Reusable Open Core Branded Hero Container merged with MasterHRMS Liquid Glass & Dark Mode tokens.
 * Powers consistent visual rhythm across Payroll, Attendance, Leave, Selfie, Profile, Digital ID, and ESS screens.
 */
export function OpenCoreHeroBanner({
  asset,
  title,
  subtitle,
  badgeLabel,
  tone = 'brand',
  highlightLabel,
  highlightValue,
  highlightSub,
  masked,
  onToggleMask,
  stats,
  rightSlot,
  children,
}: OpenCoreHeroBannerProps) {
  const theme = useAppTheme();
  const isDark = theme.mode === 'dark';

  const gradientColors: readonly [string, string] = (() => {
    if (isDark) {
      return [BrandColors.indigoSoftDark, BrandColors.violetSoftDark] as const;
    }
    switch (tone) {
      case 'info':
        return [BrandColors.blue, BrandColors.blueDark] as const;
      case 'violet':
        return [BrandColors.violet, BrandColors.indigoPressed] as const;
      case 'success':
      case 'warning':
      case 'danger':
      case 'brand':
      default:
        return [BrandColors.indigo, BrandColors.indigoPressed] as const;
    }
  })();

  const accentBadgeBg: ColorValue = (() => {
    switch (tone) {
      case 'success':
        return theme.bgSuccessSoft;
      case 'warning':
        return theme.bgWarningSoft;
      case 'danger':
        return theme.bgDangerSoft;
      case 'info':
        return theme.bgInfoSoft;
      case 'violet':
        return theme.bgVioletSoft;
      default:
        return theme.bgBrandSoft;
    }
  })();

  return (
    <StaggerReveal index={0}>
      <BrandGradientCard
        colors={gradientColors}
        style={[
          styles.heroGradient,
          isDark ? { borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth } : null,
        ]}
      >
        <View style={styles.heroHeader}>
          <OpenCoreAssetIcon
            name={asset}
            size={28}
            containerSize={46}
            backgroundColor={isDark ? accentBadgeBg : CallSurfaceTokens.onDark}
            radius={Radius.md}
          />
          <View style={styles.flex}>
            <AppText variant="h3" color={CallSurfaceTokens.onDark} numberOfLines={1}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" color={CallSurfaceTokens.onDarkMuted} numberOfLines={2}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
          {rightSlot ? (
            rightSlot
          ) : badgeLabel ? (
            <View style={styles.heroPill}>
              <AppText variant="micro" color={CallSurfaceTokens.onDark}>
                {badgeLabel}
              </AppText>
            </View>
          ) : null}
        </View>

        {highlightLabel && highlightValue !== undefined ? (
          <View style={styles.highlightBox}>
            <View style={styles.flex}>
              <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted}>
                {highlightLabel.toUpperCase()}
              </AppText>
              <AppText variant="h1" color={CallSurfaceTokens.onDark} tabular numberOfLines={1}>
                {highlightValue}
              </AppText>
              {highlightSub ? (
                <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={1}>
                  {highlightSub}
                </AppText>
              ) : null}
            </View>
            {onToggleMask ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={masked ? 'Show amount' : 'Hide amount'}
                onPress={() => {
                  impactLight();
                  onToggleMask();
                }}
                style={styles.eyeBtn}
              >
                <AppSymbol
                  name={masked ? 'eye' : 'eye.slash'}
                  size={17}
                  color={CallSurfaceTokens.onDark}
                  weight="semibold"
                />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {children}

        {stats && stats.length > 0 ? (
          <View style={styles.statsRow}>
            {stats.map((st) => (
              <View key={st.label} style={styles.statBox}>
                <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={1}>
                  {st.label}
                </AppText>
                <AppText variant="bodySemiBold" color={CallSurfaceTokens.onDark} tabular numberOfLines={1}>
                  {st.value}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}
      </BrandGradientCard>
    </StaggerReveal>
  );
}

export interface OpenCoreQuickAction {
  key: string;
  label: string;
  asset: OpenCoreAssetKey;
  bg?: ColorValue;
  onPress: () => void;
}

/**
 * Cloned Open Core Quick Actions Row (2 to 4 Liquid Glass tiles with 3D assets).
 */
export function OpenCoreQuickActionRow({ actions }: { actions: OpenCoreQuickAction[] }) {
  const theme = useAppTheme();
  return (
    <View style={styles.quickRow}>
      {actions.map((act, idx) => (
        <StaggerReveal key={act.key} index={idx + 1} style={styles.flex}>
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel={act.label}
            onPress={() => {
              impactLight();
              act.onPress();
            }}
            pressScale={0.94}
            style={[styles.quickTile, getLiquidGlassStyle(theme, 'card')]}
          >
            <OpenCoreAssetIcon
              name={act.asset}
              size={22}
              containerSize={38}
              backgroundColor={act.bg ?? theme.bgBrandSoft}
              radius={Radius.md}
            />
            <AppText
              variant="micro"
              color={theme.textPrimary}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              style={styles.centerText}
            >
              {act.label}
            </AppText>
          </SpringPressable>
        </StaggerReveal>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  gradCardRoot: {
    overflow: 'hidden',
  },
  heroGradient: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    padding: 16,
    gap: 14,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    flexShrink: 0,
  },
  highlightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  eyeBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.13)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    gap: 2,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickTile: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 7,
  },
  centerText: {
    textAlign: 'center',
  },
});
