import React, { useCallback } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { getLiquidGlassStyle } from '@/components/ui/liquid-glass';
import { IOS26_MOTION } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius, Shadows } from '@/theme/tokens';
import { AppText } from './app-text';

export type ButtonVariant = 'primary' | 'info' | 'success' | 'danger' | 'outline' | 'soft';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  testID?: string;
  accessibilityLabel?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * iOS 26 Liquid Glass Reanimated Button:
 * - Spring compression (`scale: 1 → 0.962`) & elastic settle (`damping: 16, stiffness: 380`)
 * - Specular glass press sheen overlay + frosted glass fill for `outline` & `soft` variants
 */
export function AppButton({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  style,
  testID,
  accessibilityLabel,
}: AppButtonProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const sheen = useSharedValue(0);
  const isDisabled = disabled || loading;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheen.get(),
  }));

  const handlePressIn = useCallback(() => {
    if (isDisabled || reducedMotion) return;
    scale.set(
      withTiming(IOS26_MOTION.pressScale, {
        duration: IOS26_MOTION.pressDownDuration,
        easing: Easing.out(Easing.cubic),
      })
    );
    sheen.set(withTiming(1, { duration: 90 }));
  }, [isDisabled, reducedMotion, scale, sheen]);

  const handlePressOut = useCallback(() => {
    if (reducedMotion) return;
    scale.set(withSpring(1, IOS26_MOTION.pressSpring));
    sheen.set(
      withTiming(0, {
        duration: IOS26_MOTION.attentionRevealDuration,
        easing: IOS26_MOTION.easeOutCurve,
      })
    );
  }, [reducedMotion, scale, sheen]);

  const handlePress = useCallback(() => {
    if (isDisabled) return;
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  }, [isDisabled, onPress]);

  const glassPill = getLiquidGlassStyle(theme, 'pill');

  const palette = (() => {
    switch (variant) {
      case 'info':
        return { bg: theme.bgSurfaceAlt, fg: theme.textPrimary, glass: true, shadow: undefined };
      case 'success':
        return { bg: theme.success, fg: theme.textOnBrand, glass: false, shadow: undefined };
      case 'danger':
        return { bg: theme.danger, fg: theme.textOnBrand, glass: false, shadow: undefined };
      case 'outline':
        return { bg: undefined, fg: theme.textPrimary, glass: true, shadow: undefined };
      case 'soft':
        return { bg: theme.bgBrandSoft, fg: theme.brandPrimary, glass: true, shadow: undefined };
      case 'primary':
      default:
        return { bg: theme.brandPrimary, fg: theme.textOnBrand, glass: false, shadow: undefined };
    }
  })();

  const specularRim =
    Platform.OS === 'web' && !palette.glass
      ? ({
          boxShadow:
            theme.mode === 'dark'
              ? '0 8px 22px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.22)'
              : '0 8px 22px rgba(20,21,25,0.16), inset 0 1px 0 rgba(255,255,255,0.22)',
        } as ViewStyle)
      : undefined;

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      pressRetentionOffset={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={[
        styles.button,
        palette.glass ? glassPill : undefined,
        {
          backgroundColor: palette.bg ?? glassPill.backgroundColor,
          opacity: isDisabled ? 0.55 : 1,
        },
        palette.shadow,
        specularRim,
        animStyle,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} size="small" />
      ) : (
        <>
          {icon}
          <AppText
            variant="bodySemiBold"
            color={palette.fg}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.84}
          >
            {label}
          </AppText>
        </>
      )}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.sheenOverlay,
          {
            backgroundColor: palette.glass
              ? theme.mode === 'dark'
                ? 'rgba(255, 255, 255, 0.12)'
                : 'rgba(255, 255, 255, 0.42)'
              : 'rgba(255, 255, 255, 0.18)',
          },
          sheenStyle,
        ]}
      />
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 46,
    borderRadius: Radius.md + 2,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    overflow: 'hidden',
  },
  sheenOverlay: {
    borderRadius: Radius.md + 2,
  },
});
