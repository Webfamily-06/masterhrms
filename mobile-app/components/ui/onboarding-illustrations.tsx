import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LottiePlayer } from '@/components/ui/lottie-player';
import { Motion } from '@/theme/tokens';

const LOTTIE_SOURCES = [
  require('../../assets/lottie/isometric_data_analysis.json'),
  require('../../assets/lottie/profile_user_card.json'),
  require('../../assets/lottie/city_skyline_building.json'),
] as const;

export function OnboardingIllustration({ index }: { index: number }) {
  const { width, height } = useWindowDimensions();
  const stageWidth = Math.max(260, width - 32);
  const stageHeight = Math.min(410, Math.max(250, Math.round(height * 0.44)));

  const translateX = useSharedValue(26);
  const opacity = useSharedValue(0);

  useEffect(() => {
    translateX.set(26);
    opacity.set(0);
    translateX.set(withSpring(0, Motion.springSettle));
    opacity.set(withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) }));
  }, [index, opacity, translateX]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: translateX.get() }],
  }));

  const activeSource = LOTTIE_SOURCES[index] || LOTTIE_SOURCES[0];

  return (
    <Animated.View
      style={[
        styles.wrap,
        { width: stageWidth, height: stageHeight },
        animStyle,
      ]}
    >
      <LottiePlayer
        key={index}
        source={activeSource}
        style={{ width: stageWidth, height: stageHeight }}
        autoPlay
        loop
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
