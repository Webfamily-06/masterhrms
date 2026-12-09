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
  const [box, setBox] = useState({ w: 220, h: 54 });
  const pressScale = useSharedValue(1);
  const shimmerX = useSharedValue(-160);
  const arrowX = useSharedValue(0);

  useEffect(() => {
    shimmerX.set(
      withRepeat(
        withSequence(
          withTiming(280, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
          withTiming(-160, { duration: 0 })
        ),
        -1,
        false
      )
    );
    arrowX.set(
      withRepeat(
        withSequence(
          withTiming(4, { duration: 750, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 750, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      )
    );
  }, [arrowX, shimmerX]);

  const btnAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.get() }],
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shimmerX.get() }, { rotate: '18deg' }],
  }));

  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: loading ? 0 : arrowX.get() }],
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setBox({ w: Math.round(width), h: Math.round(height) });
    }
  };

  const handlePress = () => {
    if (isDisabled) return;
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  const gradColors =
    variant === 'brand-tri' || isFinal
      ? ['#0D6EFD', '#7C3AED', '#FF6B00']
      : ['#0D6EFD', '#2563EB', '#7C3AED'];

  const gradId = `ctaGrad-${variant}-${isFinal ? 'f' : 'n'}-${centerLabel ? 'c' : 'l'}`;

  return (
    <AnimatedPressable
      testID={testID}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      onLayout={handleLayout}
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
        centerLabel ? styles.buttonCentered : undefined,
        centerLabel ? Shadows.blueGlow : variant === 'brand-tri' || isFinal ? Shadows.orangeGlow : Shadows.blueGlow,
        isDisabled ? styles.disabled : undefined,
        btnAnimStyle,
        style,
      ]}
    >
      <Svg
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        width={box.w}
        height={box.h}
        viewBox={`0 0 ${box.w} ${box.h}`}
      >
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor={gradColors[0]} />
            <Stop offset="58%" stopColor={gradColors[1]} />
            <Stop offset="100%" stopColor={gradColors[2]} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={box.w} height={box.h} rx={box.h / 2} fill={`url(#${gradId})`} />
        {variant === 'brand-tri' ? (
          <Polygon
            points={`${Math.round(box.w * 0.7)},0 ${Math.round(box.w * 0.86)},0 ${Math.round(
              box.w * 0.78
            )},${box.h} ${Math.round(box.w * 0.62)},${box.h}`}
            fill="rgba(255, 255, 255, 0.14)"
          />
        ) : null}
      </Svg>

      <Animated.View pointerEvents="none" style={[styles.shimmer, shimmerStyle]} />

      {centerLabel ? (
        <View pointerEvents="none" style={styles.centeredInner}>
          <AppText variant="bodySemiBold" color={theme.textOnBrand} style={styles.centeredLabel}>
            {label}
          </AppText>
          <Animated.View style={[styles.iconCircle, styles.iconCircleRight, arrowStyle]}>
            {loading ? (
              <ActivityIndicator size="small" color={theme.textOnBrand} />
            ) : isFinal ? (
              <AppSymbol name="checkmark" size={16} color={theme.textOnBrand} weight="semibold" />
            ) : (
              <AppSymbol name="arrow.right" size={16} color={theme.textOnBrand} weight="semibold" />
            )}
          </Animated.View>
        </View>
      ) : (
        <View pointerEvents="none" style={styles.inner}>
          <AppText variant="bodySemiBold" color={theme.textOnBrand} style={styles.label}>
            {label}
          </AppText>
          <Animated.View style={[styles.iconCircle, arrowStyle]}>
            {loading ? (
              <ActivityIndicator size="small" color={theme.textOnBrand} />
            ) : isFinal ? (
              <AppSymbol name="checkmark" size={16} color={theme.textOnBrand} weight="semibold" />
            ) : (
              <AppSymbol name="arrow.right" size={16} color={theme.textOnBrand} weight="semibold" />
            )}
          </Animated.View>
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
