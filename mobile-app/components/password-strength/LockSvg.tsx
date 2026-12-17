import React, { useEffect, useId } from 'react';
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
import Svg, {
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { alphaHex, darkenHex, lightenHex } from '../starloom/color';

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
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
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

  const hi = lightenHex(color, 0.42);
  const lo = darkenHex(color, 0.26);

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
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: -2,
          width: size * 0.66,
          height: Math.max(6, size * 0.12),
          borderRadius: 999,
          backgroundColor: alphaHex(color, 0.35),
        }}
      />

      <Animated.View style={popStyle}>
        <Svg width={size} height={height} viewBox="0 0 100 116">
          <Defs>
            <LinearGradient id={`${uid}-shackle`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={hi} />
              <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0.95} />
              <Stop offset="1" stopColor={lo} />
            </LinearGradient>
            <LinearGradient id={`${uid}-body`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={hi} />
              <Stop offset="0.55" stopColor={color} />
              <Stop offset="1" stopColor={lo} />
            </LinearGradient>
            <RadialGradient id={`${uid}-vol`} cx="75%" cy="85%" r="80%">
              <Stop offset="0" stopColor={lo} stopOpacity={0.6} />
              <Stop offset="1" stopColor={lo} stopOpacity={0} />
            </RadialGradient>
            <LinearGradient id={`${uid}-gloss`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={`${uid}-rim`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.95} />
              <Stop offset="0.4" stopColor="#FFFFFF" stopOpacity={0.12} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.4} />
            </LinearGradient>
            <ClipPath id={`${uid}-clip`}>
              <Rect x={12} y={50} width={76} height={60} rx={19} />
            </ClipPath>
          </Defs>

          <AnimatedG animatedProps={shackleProps}>
            <Path d="M33 60V35.5a17 17 0 0 1 34 0V60" fill="none" stroke={`url(#${uid}-shackle)`} strokeWidth={10.5} strokeLinecap="round" />
            <Path d="M30.6 56V35.5a19.4 19.4 0 0 1 9-16.4" fill="none" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={2} strokeLinecap="round" />
          </AnimatedG>

          <Rect x={12} y={50} width={76} height={60} rx={19} fill={`url(#${uid}-body)`} />
          <Rect x={12} y={50} width={76} height={60} rx={19} fill={`url(#${uid}-vol)`} />
          <G clipPath={`url(#${uid}-clip)`}>
            <Ellipse cx={44} cy={55} rx={40} ry={17} fill={`url(#${uid}-gloss)`} opacity={0.6} />
          </G>
          <Rect x={12.8} y={50.8} width={74.4} height={58.4} rx={18.2} fill="none" stroke={`url(#${uid}-rim)`} strokeWidth={1.6} />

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
