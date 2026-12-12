import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  type ColorValue,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import {
  GlassContainer,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
  type GlassEffectStyleConfig,
  type GlassStyle,
} from 'expo-glass-effect';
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

let cachedNativeGlassAvailable: boolean | null = null;

/**
 * Runtime check for Apple iOS 26+ UIKit `UIGlassEffect` & `UIGlassContainerEffect`
 * via `expo-glass-effect`. Safe on Android, Web, Expo Go, and iOS < 26.
 */
export function canUseNativeLiquidGlass(): boolean {
  if (Platform.OS !== 'ios') return false;
  if (cachedNativeGlassAvailable !== null) return cachedNativeGlassAvailable;
  try {
    cachedNativeGlassAvailable = Boolean(isLiquidGlassAvailable() && isGlassEffectAPIAvailable());
  } catch {
    cachedNativeGlassAvailable = false;
  }
  return cachedNativeGlassAvailable;
}

/**
 * Tracks iOS Accessibility "Reduce Transparency" setting so Liquid Glass gracefully
 * falls back to high-contrast translucent surfaces when requested by the user.
 */
export function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    void AccessibilityInfo.isReduceTransparencyEnabled()
      .then((val) => {
        if (active) setReduced(Boolean(val));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', (val) => {
      setReduced(Boolean(val));
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  return reduced;
}

export interface LiquidGlassContainerProps extends ViewProps {
  /**
   * Proximity merge threshold (in points) for Apple `UIGlassContainerEffect.spacing`.
   * Child `LiquidGlassSurface` views closer than `spacing` fluidly morph & merge together on iOS 26+.
   */
  spacing?: number;
  disableNativeGlass?: boolean;
  children?: React.ReactNode;
}

/**
 * Native Apple `UIGlassContainerEffect` container (via `expo-glass-effect` `GlassContainer`).
 * Wrap sibling glass pills, footer dock items, popup buttons, or grid tiles so iOS 26+
 * composites them in a single refractive pass and merges adjacent glass shapes smoothly.
 */
export function LiquidGlassContainer({
  spacing = 16,
  disableNativeGlass = false,
  style,
  children,
  ...rest
}: LiquidGlassContainerProps) {
  const reduceTransparency = useReduceTransparency();
  const useNative = !disableNativeGlass && !reduceTransparency && canUseNativeLiquidGlass();

  if (useNative) {
    return (
      <GlassContainer spacing={spacing} style={style} {...rest}>
        {children}
      </GlassContainer>
    );
  }

  return (
    <View style={style} {...rest}>
      {children}
    </View>
  );
}

export interface LiquidGlassSurfaceProps extends ViewProps {
  variant?: LiquidGlassVariant;
  /** Apple `UIGlassEffect.Style` ('regular' | 'clear' | 'none') or animated config object. */
  glassEffectStyle?: GlassStyle | GlassEffectStyleConfig;
  /** Opts into iOS 26 interactive touch/pointer glass refraction & specular expansion. */
  isInteractive?: boolean;
  /** Optional semantic tint color applied to the refractive glass material. */
  tintColor?: ColorValue;
  /** Disable native UIKit glass effect (forces cross-platform translucent fallback). */
  disableNativeGlass?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/**
 * Native Apple `UIGlassEffect` surface (via `expo-glass-effect` `GlassView`) for iOS 26+,
 * with seamless frosted fallback on Android, Web, older iOS, and Reduce Transparency mode.
 * Use for footer docks, popups, floating pills, sheets, and grouped box containers.
 */
export function LiquidGlassSurface({
  variant = 'card',
  glassEffectStyle = 'regular',
  isInteractive = false,
  tintColor,
  disableNativeGlass = false,
  style,
  children,
  ...rest
}: LiquidGlassSurfaceProps) {
  const theme = useAppTheme();
  const reduceTransparency = useReduceTransparency();
  const useNative = !disableNativeGlass && !reduceTransparency && canUseNativeLiquidGlass();

  if (useNative) {
    const isDark = theme.mode === 'dark';
    // Apple iOS 26+ UIGlassEffect renders its own GPU-accelerated optical shadow & specular edge.
    // Never attach CoreAnimation shadowOpacity to GlassView (avoids offscreen shadow rasterization warnings).
    return (
      <GlassView
        glassEffectStyle={glassEffectStyle}
        isInteractive={isInteractive}
        tintColor={tintColor}
        colorScheme={isDark ? 'dark' : 'light'}
        style={[{ borderCurve: 'continuous' }, style, { shadowOpacity: 0 }]}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }

  const fallbackGlass = getLiquidGlassStyle(theme, variant);
  return (
    <View style={[fallbackGlass, { borderCurve: 'continuous' }, style]} {...rest}>
      {children}
    </View>
  );
}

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

  // Native iOS & Android: NEVER apply CoreAnimation `shadowOpacity` or Android `elevation > 0`
  // to semi-transparent glass views — on iOS Fabric it triggers offscreen alpha shadow rasterization
  // warnings, and on Android it draws a dark Material shadow through the translucent fill.
  // Use RN 0.88 geometry-based `boxShadow` instead for zero-overhead 120fps Liquid Glass depth.
  const nativeBoxShadow = isDark
    ? variant === 'sheet'
      ? '0px 14px 36px rgba(0, 0, 0, 0.50)'
      : '0px 6px 18px rgba(0, 0, 0, 0.24)'
    : variant === 'sheet'
      ? '0px 14px 36px rgba(15, 23, 42, 0.16)'
      : '0px 4px 16px rgba(15, 23, 42, 0.06)';
  return {
    ...base,
    elevation: 0,
    shadowOpacity: 0,
    boxShadow: nativeBoxShadow,
  } as ViewStyle;
}

/**
 * Ambient pearl/aurora refractive canvas behind Liquid Glass surfaces.
 * Keeps copy 100% readable while giving frosted glass cards genuine depth & light refraction.
 */
export function LiquidGlassBackdrop() {
  const theme = useAppTheme();
  const isDark = theme.mode === 'dark';
  const { width, height } = useWindowDimensions();
  const svgW = Math.max(1, Math.ceil(width));
  const svgH = Math.max(1, Math.ceil(height));

  return (
    <View
      pointerEvents="none"
      style={[styles.backdropWrap, { backgroundColor: isDark ? '#0C0D12' : '#F2F4F8' }]}
    >
      <Svg
        width={svgW}
        height={svgH}
        viewBox="0 0 400 860"
        preserveAspectRatio="none"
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
    <LiquidGlassSurface
      testID={`${testIDPrefix}-toggle`}
      variant="pill"
      glassEffectStyle="regular"
      isInteractive
      accessibilityRole="tablist"
      style={styles.toggleWrap}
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
    </LiquidGlassSurface>
  );
}

const styles = StyleSheet.create({
  backdropWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: -1,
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
