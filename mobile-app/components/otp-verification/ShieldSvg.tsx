import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { darkenHex } from '../starloom/color';

const AnimatedPath = createAnimatedSvgComponent(Path);

const SHIELD_PATH =
  'M60 7C71 14.5 86.5 19.6 103.6 20.6C107.2 20.8 110 23.8 110 27.4V58.5C110 88.6 91.5 110.7 63.4 122.6C61.2 123.5 58.8 123.5 56.6 122.6C28.5 110.7 10 88.6 10 58.5V27.4C10 23.8 12.8 20.8 16.4 20.6C33.5 19.6 49 14.5 60 7Z';
const CHECK_LEN = 58;
const CROSS_LEN = 40;

export type ShieldStage = 'entry' | 'verifying' | 'success' | 'verified' | 'failure' | 'retry';

export function ShieldSvg({
  accent,
  stage,
  size = 86,
}: {
  accent: string;
  stage: ShieldStage;
  size?: number;
}) {
  const reduced = useReducedMotion();
  const height = (size * 132) / 120;

  const popScale = useSharedValue(1);
  const rot = useSharedValue(0);
  const checkOffset = useSharedValue(1);
  const crossAOffset = useSharedValue(1);
  const crossBOffset = useSharedValue(1);
  const ringScale = useSharedValue(0.7);
  const ringOpacity = useSharedValue(0);

  useEffect(() => {
    if (stage === 'verifying') {
      checkOffset.value = 1;
      crossAOffset.value = 1;
      crossBOffset.value = 1;
      popScale.value = withSpring(1);
    } else if (stage === 'success' || stage === 'verified') {
      crossAOffset.value = 1;
      crossBOffset.value = 1;
      checkOffset.value = reduced ? 0 : withTiming(0, { duration: 560, easing: Easing.inOut(Easing.cubic) });
      if (!reduced) {
        popScale.value = withSequence(
          withTiming(1.14, { duration: 180 }),
          withSpring(1, { damping: 14, stiffness: 240 }),
        );
        ringScale.value = 0.75;
        ringOpacity.value = 0.85;
        ringScale.value = withTiming(2.4, { duration: 950, easing: Easing.out(Easing.cubic) });
        ringOpacity.value = withTiming(0, { duration: 950, easing: Easing.out(Easing.quad) });
      }
    } else if (stage === 'failure') {
      checkOffset.value = 1;
      crossAOffset.value = reduced ? 0 : withTiming(0, { duration: 220, easing: Easing.out(Easing.quad) });
      crossBOffset.value = reduced ? 0 : withTiming(0, { duration: 300, easing: Easing.out(Easing.quad) });
      if (!reduced) {
        rot.value = withSequence(
          withTiming(-9, { duration: 80 }),
          withTiming(8, { duration: 90 }),
          withTiming(-5, { duration: 90 }),
          withTiming(3, { duration: 80 }),
          withTiming(0, { duration: 80 }),
        );
      }
    } else {
      popScale.value = withSpring(1);
      rot.value = withTiming(0, { duration: 200 });
      checkOffset.value = withTiming(1, { duration: 150 });
      crossAOffset.value = withTiming(1, { duration: 150 });
      crossBOffset.value = withTiming(1, { duration: 150 });
    }
  }, [stage, reduced, popScale, rot, checkOffset, crossAOffset, crossBOffset, ringScale, ringOpacity]);

  const baseColor =
    stage === 'success' || stage === 'verified'
      ? '#22C55E'
      : stage === 'failure'
        ? '#EF4444'
        : accent;

  const floatStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: popScale.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
    opacity: ringOpacity.value,
  }));

  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: checkOffset.value * CHECK_LEN }));
  const crossAProps = useAnimatedProps(() => ({ strokeDashoffset: crossAOffset.value * CROSS_LEN }));
  const crossBProps = useAnimatedProps(() => ({ strokeDashoffset: crossBOffset.value * CROSS_LEN }));

  const showLock = stage === 'entry' || stage === 'verifying' || stage === 'retry';

  return (
    <View style={{ width: size, height: height + 10, alignItems: 'center', justifyContent: 'center' }}>
      {/* Celebration Ripple Ring */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            width: size * 0.9,
            height: size * 0.9,
            borderRadius: size * 0.45,
            borderWidth: 2.5,
            borderColor: '#22C55E',
          },
          ringStyle,
        ]}
      />

      <Animated.View style={floatStyle}>
        <Svg width={size} height={height} viewBox="0 0 120 132">
          <Path d={SHIELD_PATH} fill={baseColor} />

          {/* Lock Glyph */}
          {showLock && (
            <G>
              <Path
                d="M48.5 62V55.5C48.5 49.2 53.6 44 60 44C66.4 44 71.5 49.2 71.5 55.5V62"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={6}
                strokeLinecap="round"
              />
              <Rect x={42} y={59} width={36} height={28} rx={8} fill="#FFFFFF" />
              <Circle cx={60} cy={71} r={3.6} fill={darkenHex(baseColor, 0.12)} />
              <Rect x={58.4} y={71} width={3.2} height={7} rx={1.6} fill={darkenHex(baseColor, 0.12)} />
            </G>
          )}

          {/* Drawn Checkmark */}
          <AnimatedPath
            d="M41.5 67.5L54.5 80L79.5 52.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={9}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`}
            animatedProps={checkProps}
          />

          {/* Drawn X Cross */}
          <AnimatedPath
            d="M47 53L73 79"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={9}
            strokeLinecap="round"
            strokeDasharray={`${CROSS_LEN} ${CROSS_LEN}`}
            animatedProps={crossAProps}
          />
          <AnimatedPath
            d="M73 53L47 79"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={9}
            strokeLinecap="round"
            strokeDasharray={`${CROSS_LEN} ${CROSS_LEN}`}
            animatedProps={crossBProps}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}
