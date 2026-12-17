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
  const borderColor = variant === 'sheet' ? theme.border : theme.borderSubtle;
  return {
    backgroundColor: variant === 'chip' ? theme.bgSurfaceAlt : variant === 'sheet' ? theme.bgElevated : theme.bgSurface,
    borderColor,
    borderWidth: Platform.OS === 'web' ? 1 : StyleSheet.hairlineWidth + 0.35,
    elevation: 0,
    shadowOpacity: 0,
  } as ViewStyle;
}

/**
 * Clean flat palette canvas backdrop (no ambient radial gradients or glows).
 */
export function LiquidGlassBackdrop() {
  const theme = useAppTheme();
  return (
    <View
      pointerEvents="none"
      style={[styles.backdropWrap, { backgroundColor: theme.bgCanvas }]}
    />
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
