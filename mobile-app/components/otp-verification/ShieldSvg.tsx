import React, { useEffect, useId } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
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
const AnimatedRect = createAnimatedSvgComponent(Rect);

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
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useReducedMotion();
  const height = (size * 132) / 120;

  const floatY = useSharedValue(0);
  const popScale = useSharedValue(1);
  const rot = useSharedValue(0);
  const sheenX = useSharedValue(-65);
  const checkOffset = useSharedValue(1);
  const crossAOffset = useSharedValue(1);
  const crossBOffset = useSharedValue(1);
  const ringScale = useSharedValue(0.7);
  const ringOpacity = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      floatY.value = 0;
      return;
    }
    floatY.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
  }, [reduced, floatY]);

  useEffect(() => {
    if (stage === 'verifying') {
      checkOffset.value = 1;
      crossAOffset.value = 1;
      crossBOffset.value = 1;
      if (!reduced) {
        sheenX.value = withRepeat(withTiming(180, { duration: 850, easing: Easing.inOut(Easing.quad) }), -1, false);
        popScale.value = withRepeat(
          withSequence(withTiming(1.04, { duration: 420 }), withTiming(1, { duration: 420 })),
          -1,
          false,
        );
      }
    } else if (stage === 'success' || stage === 'verified') {
      sheenX.value = -65;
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
      sheenX.value = -65;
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
      sheenX.value = -65;
      popScale.value = withSpring(1);
      rot.value = withTiming(0, { duration: 200 });
      checkOffset.value = withTiming(1, { duration: 150 });
      crossAOffset.value = withTiming(1, { duration: 150 });
      crossBOffset.value = withTiming(1, { duration: 150 });
    }
  }, [stage, reduced, sheenX, popScale, rot, checkOffset, crossAOffset, crossBOffset, ringScale, ringOpacity]);

  const baseColor =
    stage === 'success' || stage === 'verified'
      ? '#22C55E'
      : stage === 'failure'
        ? '#EF4444'
        : accent;

  const topColor = lightenHex(baseColor, 0.42);
  const lowColor = darkenHex(baseColor, 0.28);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: floatY.value },
      { scale: popScale.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
    opacity: ringOpacity.value,
  }));

  const sheenProps = useAnimatedProps(() => ({
    x: sheenX.value,
    opacity: stage === 'verifying' ? 0.65 : 0,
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
      {/* Soft Floor Shadow */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: 0,
          width: size * 0.64,
          height: 10,
          borderRadius: 999,
          backgroundColor: alphaHex(baseColor, 0.35),
        }}
      />

      <Animated.View style={floatStyle}>
        <Svg width={size} height={height} viewBox="0 0 120 132">
          <Defs>
            <ClipPath id={`${uid}-clip`}>
              <Path d={SHIELD_PATH} />
            </ClipPath>
            <LinearGradient id={`${uid}-body`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={topColor} />
              <Stop offset="0.55" stopColor={baseColor} />
              <Stop offset="1" stopColor={lowColor} />
            </LinearGradient>
            <RadialGradient id={`${uid}-vol`} cx="72%" cy="78%" r="75%">
              <Stop offset="0" stopColor={darkenHex(baseColor, 0.35)} stopOpacity={0.55} />
              <Stop offset="1" stopColor={darkenHex(baseColor, 0.35)} stopOpacity={0} />
            </RadialGradient>
            <LinearGradient id={`${uid}-gloss`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.85} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={`${uid}-rim`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} />
              <Stop offset="0.35" stopColor="#FFFFFF" stopOpacity={0.15} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.35} />
            </LinearGradient>
            <LinearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0.6} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
          </Defs>

          <Path d={SHIELD_PATH} fill={`url(#${uid}-body)`} />
          <Path d={SHIELD_PATH} fill={`url(#${uid}-vol)`} />
          <G clipPath={`url(#${uid}-clip)`}>
            <Ellipse cx={50} cy={30} rx={46} ry={26} fill={`url(#${uid}-gloss)`} opacity={0.55} />
            <G transform="rotate(18 60 66)">
              <AnimatedRect y={-30} width={44} height={200} fill={`url(#${uid}-sheen)`} animatedProps={sheenProps} />
            </G>
          </G>
          <Path d={SHIELD_PATH} fill="none" stroke={`url(#${uid}-rim)`} strokeWidth={1.6} />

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
