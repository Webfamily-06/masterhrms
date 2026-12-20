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
import Svg, { G, Path, Rect } from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { darkenHex } from '../starloom/color';

const AnimatedPath = createAnimatedSvgComponent(Path);
const AnimatedG = createAnimatedSvgComponent(G);
const CHECK_LEN = 44;

export function LockSvg({
  color,
  locked,
  shudderSignal = 0,
  size = 76,
}: {
  color: string;
  locked: boolean;
  shudderSignal?: number;
  size?: number;
}) {
  const reduced = useReducedMotion();
  const height = size * 1.16;

  const shackleY = useSharedValue(locked ? 0 : -11);
  const popScale = useSharedValue(1);
  const wobble = useSharedValue(0);
  const checkOffset = useSharedValue(locked ? 0 : 1);
  const ringScale = useSharedValue(0.8);
  const ringOpacity = useSharedValue(0);

  useEffect(() => {
    if (locked) {
      shackleY.value = reduced ? 0 : withTiming(0, { duration: 220, easing: Easing.in(Easing.cubic) });
      checkOffset.value = reduced ? 0 : withTiming(0, { duration: 420, easing: Easing.inOut(Easing.cubic) });
      if (!reduced) {
        popScale.value = withSequence(
          withTiming(1.1, { duration: 150 }),
          withSpring(1, { damping: 14, stiffness: 250 }),
        );
        ringScale.value = 0.8;
        ringOpacity.value = 0.8;
        ringScale.value = withTiming(2.1, { duration: 750, easing: Easing.out(Easing.cubic) });
        ringOpacity.value = withTiming(0, { duration: 750, easing: Easing.out(Easing.quad) });
      }
    } else {
      shackleY.value = reduced ? -11 : withSpring(-11, { damping: 14, stiffness: 240 });
      checkOffset.value = reduced ? 1 : withTiming(1, { duration: 160 });
    }
  }, [locked, reduced, shackleY, checkOffset, popScale, ringScale, ringOpacity]);

  useEffect(() => {
    if (!shudderSignal || reduced) return;
    wobble.value = withSequence(
      withTiming(-8, { duration: 70 }),
      withTiming(7, { duration: 75 }),
      withTiming(-4, { duration: 75 }),
      withTiming(0, { duration: 70 }),
    );
  }, [shudderSignal, reduced, wobble]);

  const lo = darkenHex(color, 0.24);

  const popStyle = useAnimatedStyle(() => ({
    transform: [{ scale: popScale.value }, { rotate: `${wobble.value}deg` }],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
    opacity: ringOpacity.value,
  }));

  const shackleProps = useAnimatedProps(() => ({
    transform: [{ translateY: shackleY.value }],
  }));

  const checkProps = useAnimatedProps(() => ({
    strokeDashoffset: checkOffset.value * CHECK_LEN,
  }));

  return (
    <View style={{ width: size, height, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: size * 0.35,
            width: size * 0.85,
            height: size * 0.85,
            borderRadius: size * 0.425,
            borderWidth: 2.2,
            borderColor: '#22C55E',
          },
          ringStyle,
        ]}
      />
      <Animated.View style={popStyle}>
        <Svg width={size} height={height} viewBox="0 0 100 116">
          <AnimatedG animatedProps={shackleProps}>
            <Path d="M33 60V35.5a17 17 0 0 1 34 0V60" fill="none" stroke={lo} strokeWidth={10.5} strokeLinecap="round" />
          </AnimatedG>

          <Rect x={12} y={50} width={76} height={60} rx={19} fill={color} />

          {!locked && (
            <Path
              d="M50 69.5a6.6 6.6 0 0 1 3.6 12.1l1.3 7.6a2.4 2.4 0 0 1-2.4 2.8h-5a2.4 2.4 0 0 1-2.4-2.8l1.3-7.6A6.6 6.6 0 0 1 50 69.5Z"
              fill={lo}
              opacity={0.9}
            />
          )}

          <AnimatedPath
            d="M36.5 80.5L46 89.5L64.5 70.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={8.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`}
            animatedProps={checkProps}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}
