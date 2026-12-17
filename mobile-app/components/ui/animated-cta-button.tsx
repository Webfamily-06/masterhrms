import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { AppSymbol } from './app-symbol';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Motion, Radius, Shadows } from '@/theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface AnimatedCtaButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'blue-violet' | 'brand-tri';
  isFinal?: boolean;
  disabled?: boolean;
  loading?: boolean;
  centerLabel?: boolean;
  style?: ViewStyle;
  testID?: string;
}

export function AnimatedCtaButton({
  label,
  onPress,
  variant = 'blue-violet',
  isFinal = false,
  disabled = false,
  loading = false,
  centerLabel = false,
  style,
  testID,
}: AnimatedCtaButtonProps) {
  const theme = useAppTheme();
  const isDisabled = disabled || loading;
  const pressScale = useSharedValue(1);

  const btnAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.get() }],
  }));

  const handlePress = () => {
    if (isDisabled) return;
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  const bgColor = isFinal ? theme.success : theme.brandPrimary;

  return (
    <AnimatedPressable
      testID={testID}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      onPress={handlePress}
      onPressIn={() => {
        if (!isDisabled) {
          pressScale.set(withTiming(Motion.pressScale, { duration: Motion.pressDuration }));
        }
      }}
      onPressOut={() => {
        pressScale.set(withTiming(1, { duration: Motion.pressDuration }));
      }}
      style={[
        styles.button,
        { backgroundColor: bgColor },
        centerLabel ? styles.buttonCentered : undefined,
        isDisabled ? styles.disabled : undefined,
        btnAnimStyle,
        style,
      ]}
    >
      {centerLabel ? (
        <View pointerEvents="none" style={styles.centeredInner}>
          <AppText variant="bodySemiBold" color={theme.textOnBrand} style={styles.centeredLabel}>
            {label}
          </AppText>
          <View style={[styles.iconCircle, styles.iconCircleRight]}>
            {loading ? (
              <ActivityIndicator size="small" color={theme.textOnBrand} />
            ) : isFinal ? (
              <AppSymbol name="checkmark" size={16} color={theme.textOnBrand} weight="semibold" />
            ) : (
              <AppSymbol name="arrow.right" size={16} color={theme.textOnBrand} weight="semibold" />
            )}
          </View>
        </View>
      ) : (
        <View pointerEvents="none" style={styles.inner}>
          <AppText variant="bodySemiBold" color={theme.textOnBrand} style={styles.label}>
            {label}
          </AppText>
          <View style={styles.iconCircle}>
            {loading ? (
              <ActivityIndicator size="small" color={theme.textOnBrand} />
            ) : isFinal ? (
              <AppSymbol name="checkmark" size={16} color={theme.textOnBrand} weight="semibold" />
            ) : (
              <AppSymbol name="arrow.right" size={16} color={theme.textOnBrand} weight="semibold" />
            )}
          </View>
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 54,
    borderRadius: Radius.full,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingLeft: 22,
    paddingRight: 8,
  },
  buttonCentered: {
    paddingLeft: 8,
    paddingRight: 8,
  },
  disabled: {
    opacity: 0.78,
  },
  shimmer: {
    position: 'absolute',
    top: -16,
    bottom: -16,
    width: 54,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  centeredInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  centeredLabel: {
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleRight: {
    position: 'absolute',
    right: 0,
  },
});
