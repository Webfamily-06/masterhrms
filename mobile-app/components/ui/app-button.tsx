import React, { useCallback } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Motion, Radius, Shadows } from '@/theme/tokens';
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
  const scale = useSharedValue(1);
  const isDisabled = disabled || loading;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = useCallback(() => {
    if (isDisabled) return;
    scale.set(
      withTiming(Motion.pressScale, {
        duration: Motion.pressDuration,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
      })
    );
  }, [isDisabled, scale]);

  const handlePressOut = useCallback(() => {
    scale.set(
      withTiming(1, {
        duration: Motion.pressDuration,
        easing: Easing.bezier(0.23, 1, 0.32, 1),
      })
    );
  }, [scale]);

  const handlePress = useCallback(() => {
    if (isDisabled) return;
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  }, [isDisabled, onPress]);

  const palette = (() => {
    switch (variant) {
      case 'info':
        return { bg: theme.accentInfo, fg: theme.textOnBrand, border: 'transparent', shadow: Shadows.blueGlow };
      case 'success':
        return { bg: theme.success, fg: theme.textOnBrand, border: 'transparent', shadow: undefined };
      case 'danger':
        return { bg: theme.danger, fg: theme.textOnBrand, border: 'transparent', shadow: undefined };
      case 'outline':
        return { bg: theme.bgSurface, fg: theme.textPrimary, border: theme.border, shadow: undefined };
      case 'soft':
        return { bg: theme.bgBrandSoft, fg: theme.brandPrimary, border: 'transparent', shadow: undefined };
      case 'primary':
      default:
        return { bg: theme.brandPrimary, fg: theme.textOnBrand, border: 'transparent', shadow: Shadows.orangeGlow };
    }
  })();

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
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: variant === 'outline' ? 1.2 : 0,
          opacity: isDisabled ? 0.55 : 1,
        },
        palette.shadow,
        animStyle,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} size="small" />
      ) : (
        <>
          {icon}
          <AppText variant="bodySemiBold" color={palette.fg}>
            {label}
          </AppText>
        </>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: Radius.md + 2,
    borderCurve: 'continuous',
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
