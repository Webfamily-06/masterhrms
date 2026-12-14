import React, { type ReactNode, useId, useState } from 'react';
import {
  type ColorValue,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { getLiquidGlassStyle } from '@/components/ui/liquid-glass';
import { SpringPressable, StaggerReveal } from '@/components/ui/motion-primitives';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { type MasterHrmsAssetKey } from '@/constants/masterhrms-assets';
import { useAppTheme } from '@/hooks/use-app-theme';
import { BrandColors, CallSurfaceTokens, Radius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

export type MasterHrmsHeroTone = 'brand' | 'info' | 'success' | 'violet' | 'warning' | 'danger';

export interface MasterHrmsHeroStat {
  label: string;
  value: string;
}

export interface MasterHrmsHeroBannerProps {
  asset: MasterHrmsAssetKey;
  iconNode?: ReactNode;
  title: string;
  subtitle?: string;
  badgeLabel?: string;
  tone?: MasterHrmsHeroTone;
  highlightLabel?: string;
  highlightValue?: string;
  highlightSub?: string;
  masked?: boolean;
  onToggleMask?: () => void;
  stats?: MasterHrmsHeroStat[];
  rightSlot?: ReactNode;
  children?: ReactNode;
}

export function BrandGradientCard({
  colors,
  style,
  children,
}: {
  colors: readonly [string, string];
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const gradId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [box, setBox] = useState({ width: 0, height: 0 });
  const flatStyle = (StyleSheet.flatten(style) || {}) as ViewStyle;
  const {
    padding,
    paddingHorizontal,
    paddingVertical,
    paddingTop,
    paddingBottom,
    paddingLeft,
    paddingRight,
    paddingStart,
    paddingEnd,
    gap,
    rowGap,
    columnGap,
    alignItems,
    justifyContent,
    flexDirection,
    ...outerStyle
  } = flatStyle;

  const innerStyle: ViewStyle = {
    padding,
    paddingHorizontal,
    paddingVertical,
    paddingTop,
    paddingBottom,
    paddingLeft,
    paddingRight,
    paddingStart,
    paddingEnd,
    gap,
    rowGap,
    columnGap,
    alignItems,
    justifyContent,
    flexDirection,
  };

  return (
    <View
      onLayout={(e) => {
        const w = Math.ceil(e.nativeEvent.layout.width);
        const h = Math.ceil(e.nativeEvent.layout.height);
        if (w > 0 && h > 0) {
          setBox((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
        }
      }}
      style={[styles.gradCardRoot, { backgroundColor: colors[0] }, outerStyle]}
    >
      {Platform.OS === 'web' ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              // Web CSS linear-gradient covers 100% of the rounded border box cleanly
              backgroundImage: `linear-gradient(135deg, ${colors[0]} 0%, ${colors[1]} 100%)`,
            } as ViewStyle,
          ]}
        />
      ) : box.width > 0 && box.height > 0 ? (
        <View pointerEvents="none" style={styles.gradBackdropWrap}>
          <Svg
            width={box.width}
            height={box.height}
            viewBox={`0 0 ${box.width} ${box.height}`}
            preserveAspectRatio="none"
          >
            <Defs>
              <SvgLinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor={colors[0]} />
                <Stop offset="100%" stopColor={colors[1]} />
              </SvgLinearGradient>
            </Defs>
            <Rect x={0} y={0} width={box.width} height={box.height} fill={`url(#${gradId})`} />
          </Svg>
        </View>
      ) : null}
      <View style={[styles.gradContent, innerStyle]}>{children}</View>
    </View>
  );
}

/**
 * Reusable MasterHRMS Branded Hero Container merged with MasterHRMS Liquid Glass & Dark Mode tokens.
 * Powers consistent visual rhythm across Payroll, Attendance, Leave, Selfie, Profile, Digital ID, and ESS screens.
 */
export function MasterHrmsHeroBanner({
  asset,
  iconNode,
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
}: MasterHrmsHeroBannerProps) {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const isCompact = width < 390;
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
          isCompact ? styles.heroGradientCompact : null,
          isDark ? { borderColor: theme.border, borderWidth: StyleSheet.hairlineWidth } : null,
        ]}
      >
        <View style={[styles.heroHeader, isCompact ? styles.heroHeaderCompact : null]}>
          {iconNode ? (
            <View
              style={[
                styles.heroCustomIconBox,
                {
                  width: isCompact ? 40 : 46,
                  height: isCompact ? 40 : 46,
                  borderRadius: Radius.md,
                  backgroundColor: isDark ? accentBadgeBg : CallSurfaceTokens.onDark,
                },
              ]}
            >
              {iconNode}
            </View>
          ) : (
            <MasterHrmsAssetIcon
              name={asset}
              size={isCompact ? 24 : 28}
              containerSize={isCompact ? 40 : 46}
              backgroundColor={isDark ? accentBadgeBg : CallSurfaceTokens.onDark}
              radius={Radius.md}
            />
          )}
          <View style={styles.flex}>
            <AppText
              variant={isCompact ? 'cardTitle' : 'h3'}
              color={CallSurfaceTokens.onDark}
              numberOfLines={2}
            >
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={2}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
          {rightSlot ? (
            rightSlot
          ) : badgeLabel ? (
            <View style={styles.heroPill}>
              <AppText variant="micro" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                {badgeLabel}
              </AppText>
            </View>
          ) : null}
        </View>

        {highlightLabel && highlightValue !== undefined ? (
          <View style={[styles.highlightBox, isCompact ? styles.highlightBoxCompact : null]}>
            <View style={styles.flex}>
              <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted}>
                {highlightLabel.toUpperCase()}
              </AppText>
              <AppText
                variant={isCompact ? 'h2' : 'h1'}
                color={CallSurfaceTokens.onDark}
                tabular
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {highlightValue}
              </AppText>
              {highlightSub ? (
                <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={2}>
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
          <View style={[styles.statsRow, isCompact ? styles.statsRowCompact : null]}>
            {stats.map((st) => (
              <View key={st.label} style={[styles.statBox, isCompact ? styles.statBoxCompact : null]}>
                <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={1}>
                  {st.label}
                </AppText>
                <AppText
                  variant={isCompact ? 'captionSemiBold' : 'bodySemiBold'}
                  color={CallSurfaceTokens.onDark}
                  tabular
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                >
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

export interface MasterHrmsQuickAction {
  key: string;
  label: string;
  asset: MasterHrmsAssetKey;
  iconNode?: ReactNode;
  bg?: ColorValue;
  onPress: () => void;
}

/**
 * Cloned MasterHRMS Quick Actions Row (2 to 4 Liquid Glass tiles with 3D assets).
 */
export function MasterHrmsQuickActionRow({ actions }: { actions: MasterHrmsQuickAction[] }) {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const isCompact = width < 390;

  return (
    <View style={[styles.quickRow, isCompact ? styles.quickRowCompact : null]}>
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
            style={[
              styles.quickTile,
              isCompact ? styles.quickTileCompact : null,
              getLiquidGlassStyle(theme, 'card'),
            ]}
          >
            {act.iconNode ? (
              <View
                style={[
                  styles.heroCustomIconBox,
                  {
                    width: isCompact ? 34 : 38,
                    height: isCompact ? 34 : 38,
                    borderRadius: Radius.md,
                    backgroundColor: act.bg ?? theme.bgBrandSoft,
                  },
                ]}
              >
                {act.iconNode}
              </View>
            ) : (
              <MasterHrmsAssetIcon
                name={act.asset}
                size={isCompact ? 20 : 22}
                containerSize={isCompact ? 34 : 38}
                backgroundColor={act.bg ?? theme.bgBrandSoft}
                radius={Radius.md}
              />
            )}
            <AppText
              variant="micro"
              color={theme.textPrimary}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[styles.centerText, isCompact ? styles.compactLabel : null]}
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
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  gradBackdropWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  gradContent: {
    width: '100%',
  },
  heroGradient: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    padding: 15,
    gap: 12,
  },
  heroGradientCompact: {
    padding: 13,
    gap: 10,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  heroHeaderCompact: {
    gap: 9,
  },
  heroCustomIconBox: {
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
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
    padding: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  highlightBoxCompact: {
    padding: 10,
  },
  eyeBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statsRowCompact: {
    gap: 6,
  },
  statBox: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    paddingHorizontal: 9,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.13)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    gap: 2,
  },
  statBoxCompact: {
    paddingVertical: 7,
    paddingHorizontal: 7,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickRowCompact: {
    gap: 6,
  },
  quickTile: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
    minWidth: 0,
  },
  quickTileCompact: {
    paddingVertical: 9,
    paddingHorizontal: 3,
    gap: 5,
  },
  compactLabel: {
    fontSize: 10.5,
  },
  centerText: {
    textAlign: 'center',
  },
});
