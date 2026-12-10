import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AppSymbol } from '@/components/ui/app-symbol';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius, type ThemePalette } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

export type LiquidGlassVariant = 'card' | 'pill' | 'sheet' | 'chip' | 'tile';

export type ListViewMode = 'list' | 'grid';

/**
 * Returns unified iOS 26 Liquid Glass Morphism surface styles for Web, iOS & Android:
 * - Translucent frosted fill tuned for Light & Dark Mode
 * - Specular top highlight rim & subtle refractive border
 * - Native backdrop blur + saturation on Web; crisp translucent layering on Native
 */
export function getLiquidGlassStyle(
  theme: ThemePalette,
  variant: LiquidGlassVariant = 'card'
): ViewStyle {
  const isDark = theme.mode === 'dark';
  const isAndroid = Platform.OS === 'android';

  const bgMap: Record<LiquidGlassVariant, string> = isDark
    ? {
        card: isAndroid ? 'rgba(26, 30, 42, 0.82)' : 'rgba(26, 29, 39, 0.74)',
        pill: isAndroid ? 'rgba(28, 32, 46, 0.88)' : 'rgba(28, 31, 42, 0.80)',
        sheet: isAndroid ? 'rgba(20, 22, 32, 0.97)' : 'rgba(20, 22, 30, 0.88)',
        chip: isAndroid ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.08)',
        tile: isAndroid ? 'rgba(26, 30, 42, 0.78)' : 'rgba(26, 29, 39, 0.68)',
      }
    : {
        card: isAndroid ? 'rgba(255, 255, 255, 0.82)' : 'rgba(255, 255, 255, 0.74)',
        pill: isAndroid ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 255, 255, 0.80)',
        sheet: isAndroid ? 'rgba(252, 253, 255, 0.97)' : 'rgba(252, 253, 255, 0.88)',
        chip: isAndroid ? 'rgba(255, 255, 255, 0.74)' : 'rgba(255, 255, 255, 0.62)',
        tile: isAndroid ? 'rgba(255, 255, 255, 0.80)' : 'rgba(255, 255, 255, 0.70)',
      };

  const borderColor = isDark
    ? variant === 'sheet'
      ? 'rgba(255, 255, 255, 0.18)'
      : 'rgba(255, 255, 255, 0.15)'
    : isAndroid
      ? variant === 'sheet'
        ? 'rgba(15, 23, 42, 0.10)'
        : 'rgba(255, 255, 255, 0.96)'
      : variant === 'sheet'
        ? 'rgba(255, 255, 255, 0.94)'
        : 'rgba(255, 255, 255, 0.86)';

  const blurPx = variant === 'sheet' ? 30 : variant === 'pill' ? 24 : 20;

  const base: ViewStyle = {
    backgroundColor: bgMap[variant],
    borderColor,
    borderWidth: Platform.OS === 'web' || isAndroid ? 1 : StyleSheet.hairlineWidth + 0.35,
  };

  if (Platform.OS === 'web') {
    const shadow = isDark
      ? variant === 'sheet'
        ? '0 22px 60px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.18)'
        : variant === 'pill'
          ? '0 10px 26px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.15)'
          : '0 8px 26px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.13)'
      : variant === 'sheet'
        ? '0 22px 58px rgba(15, 23, 42, 0.20), inset 0 1.5px 0 rgba(255, 255, 255, 0.96)'
        : variant === 'pill'
          ? '0 8px 24px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.96)'
          : '0 6px 24px rgba(15, 23, 42, 0.055), inset 0 1px 0 rgba(255, 255, 255, 0.95)';

    return {
      ...base,
      backdropFilter: `blur(${blurPx}px) saturate(185%)`,
      WebkitBackdropFilter: `blur(${blurPx}px) saturate(185%)`,
      boxShadow: shadow,
    } as ViewStyle;
  }

  // Android: NEVER apply native `elevation > 0` to semi-transparent glass views,
  // because Material OutlineProvider draws a dark inner rectangle straight through the translucent fill.
  // Use RN 0.88 outset `boxShadow` + luminous glass rim instead for genuine Liquid Glass depth.
  if (isAndroid) {
    const androidBoxShadow = isDark
      ? variant === 'sheet'
        ? '0px 14px 36px rgba(0, 0, 0, 0.50)'
        : '0px 6px 18px rgba(0, 0, 0, 0.24)'
      : variant === 'sheet'
        ? '0px 14px 36px rgba(15, 23, 42, 0.16)'
        : '0px 4px 16px rgba(15, 23, 42, 0.05)';
    return {
      ...base,
      elevation: 0,
      shadowOpacity: 0,
      boxShadow: androidBoxShadow,
    } as ViewStyle;
  }

  return {
    ...base,
    shadowColor: isDark ? '#000000' : '#0F172A',
    shadowOffset: { width: 0, height: variant === 'sheet' ? 14 : 6 },
    shadowOpacity: isDark ? 0.34 : 0.06,
    shadowRadius: variant === 'sheet' ? 26 : 14,
  };
}

/**
 * Ambient pearl/aurora refractive canvas behind Liquid Glass surfaces.
 * Keeps copy 100% readable while giving frosted glass cards genuine depth & light refraction.
 */
export function LiquidGlassBackdrop() {
  const theme = useAppTheme();
  const isDark = theme.mode === 'dark';

  return (
    <View pointerEvents="none" style={styles.backdropWrap}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 860"
        preserveAspectRatio="xMidYMid slice"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <RadialGradient id="lgOrb1" cx="15%" cy="10%" r="55%">
            <Stop offset="0%" stopColor={isDark ? '#3B82F6' : '#93C5FD'} stopOpacity={isDark ? 0.16 : 0.24} />
            <Stop offset="100%" stopColor={isDark ? '#0E0F13' : '#F4F6FA'} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="lgOrb2" cx="88%" cy="32%" r="52%">
            <Stop offset="0%" stopColor={isDark ? '#8B5CF6' : '#DDD6FE'} stopOpacity={isDark ? 0.15 : 0.26} />
            <Stop offset="100%" stopColor={isDark ? '#0E0F13' : '#F4F6FA'} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="lgOrb3" cx="20%" cy="76%" r="54%">
            <Stop offset="0%" stopColor={isDark ? '#14B8A6' : '#A7F3D0'} stopOpacity={isDark ? 0.12 : 0.20} />
            <Stop offset="100%" stopColor={isDark ? '#0E0F13' : '#F4F6FA'} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="lgOrb4" cx="84%" cy="88%" r="48%">
            <Stop offset="0%" stopColor={isDark ? '#F59E0B' : '#FDE68A'} stopOpacity={isDark ? 0.09 : 0.18} />
            <Stop offset="100%" stopColor={isDark ? '#0E0F13' : '#F4F6FA'} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={400} height={860} fill={isDark ? '#0C0D12' : '#F2F4F8'} />
        <Rect x={0} y={0} width={400} height={860} fill="url(#lgOrb1)" />
        <Rect x={0} y={0} width={400} height={860} fill="url(#lgOrb2)" />
        <Rect x={0} y={0} width={400} height={860} fill="url(#lgOrb3)" />
        <Rect x={0} y={0} width={400} height={860} fill="url(#lgOrb4)" />
      </Svg>
    </View>
  );
}

const TOGGLE_SLOT = 32;
const TOGGLE_PAD = 3;

interface ViewModeToggleProps {
  value: ListViewMode;
  onChange: (next: ListViewMode) => void;
  testIDPrefix?: string;
}

/**
 * Tactile iOS 26 Liquid Glass Morphic List ↔ Grid Toggle Pill.
 * Uses a spring-animated sliding Obsidian Noir capsule indicator.
 */
export function ViewModeToggle({
  value,
  onChange,
  testIDPrefix = 'view-mode',
}: ViewModeToggleProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const glassStyle = getLiquidGlassStyle(theme, 'pill');
  const slideX = useSharedValue(value === 'grid' ? TOGGLE_SLOT : 0);
  const stretch = useSharedValue(0);

  useEffect(() => {
    const target = value === 'grid' ? TOGGLE_SLOT : 0;
    if (reducedMotion) {
      slideX.set(target);
      return;
    }
    slideX.set(withTiming(target, { duration: 170, easing: Easing.out(Easing.cubic) }));
    stretch.set(
      withSequence(
        withTiming(1, { duration: 85, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 120, easing: Easing.out(Easing.cubic) })
      )
    );
  }, [reducedMotion, slideX, stretch, value]);

  const pillAnim = useAnimatedStyle(() => ({
    transform: [
      { translateX: slideX.get() },
      { scaleX: interpolate(stretch.get(), [0, 1], [1, 1.16]) },
      { scaleY: interpolate(stretch.get(), [0, 1], [1, 1.05]) },
    ],
  }));

  const select = (next: ListViewMode) => {
    if (next === value) return;
    void impactLight();
    onChange(next);
  };

  return (
    <View
      testID={`${testIDPrefix}-toggle`}
      accessibilityRole="tablist"
      style={[styles.toggleWrap, glassStyle]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.toggleThumb,
          { backgroundColor: theme.brandPrimary },
          pillAnim,
        ]}
      />
      <Pressable
        testID={`${testIDPrefix}-list`}
        accessibilityRole="tab"
        accessibilityLabel="List view"
        accessibilityState={{ selected: value === 'list' }}
        onPress={() => select('list')}
        style={styles.toggleBtn}
      >
        <AppSymbol
          name="list.bullet"
          size={14}
          color={value === 'list' ? theme.textOnBrand : theme.textSecondary}
          weight={value === 'list' ? 'semibold' : 'medium'}
        />
      </Pressable>
      <Pressable
        testID={`${testIDPrefix}-grid`}
        accessibilityRole="tab"
        accessibilityLabel="Grid view"
        accessibilityState={{ selected: value === 'grid' }}
        onPress={() => select('grid')}
        style={styles.toggleBtn}
      >
        <AppSymbol
          name="square.grid.2x2"
          size={14}
          color={value === 'grid' ? theme.textOnBrand : theme.textSecondary}
          weight={value === 'grid' ? 'semibold' : 'medium'}
          filled={value === 'grid'}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  backdropWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 0,
  },
  toggleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: TOGGLE_PAD,
    borderRadius: Radius.full,
    position: 'relative',
  },
  toggleThumb: {
    position: 'absolute',
    left: TOGGLE_PAD,
    top: TOGGLE_PAD,
    width: TOGGLE_SLOT,
    height: 28,
    borderRadius: Radius.full,
  },
  toggleBtn: {
    width: TOGGLE_SLOT,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
});
