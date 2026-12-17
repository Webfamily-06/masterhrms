import React, { useEffect, useId } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withRepeat,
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
import { darkenHex, lightenHex, mixHex } from '../starloom/color';

const AnimatedPath = createAnimatedSvgComponent(Path);
const AnimatedRect = createAnimatedSvgComponent(Rect);

const CLOUD_W = 170;
const CLOUD_H = 112;
const CLOUD_TOP = 10;
const CLOUD_BOTTOM = 110;
const CLOUD_PATH =
  'M42 110 A30 30 0 0 1 46.15 50.29 A42 42 0 0 1 124.21 42.01 A34 34 0 0 1 124 110 Z';
const CLOUD_RIM =
  'M12 80 A30 30 0 0 1 46.15 50.29 A42 42 0 0 1 124.21 42.01 A34 34 0 0 1 158 76';
const ARROW_SHAFT = 'M85 85 L85 50';
const ARROW_HEAD = 'M71.5 63 L85 49.5 L98.5 63';
const CHECK_PATH = 'M68.5 68 L80 79.5 L102 56.5';
const SHAFT_LEN = 38;
const HEAD_LEN = 42;
const CHECK_LEN = 52;
const OK_GREEN = '#22C55E';

export interface CloudSvgProps {
  accent: string;
  /** Upload progress 0..1 */
  progress: number;
  phase: 'idle' | 'uploading' | 'processing' | 'done' | 'error';
  width?: number;
}

export function CloudSvg({ accent, progress, phase, width = 128 }: CloudSvgProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useReducedMotion();
  const height = (width * CLOUD_H) / CLOUD_W;

  const fillVal = useSharedValue(progress);
  const wavePhase = useSharedValue(0);
  const squashX = useSharedValue(1);
  const squashY = useSharedValue(1);
  const floatY = useSharedValue(0);
  const checkOffset = useSharedValue(phase === 'done' ? 0 : 1);
  const arrowOffset = useSharedValue(phase === 'done' ? -1 : 0);

  useEffect(() => {
    const target = phase === 'done' || phase === 'processing' ? 1 : Math.max(0, Math.min(1, progress));
    fillVal.value = reduced
      ? target
      : withTiming(target, { duration: 420, easing: Easing.bezier(0.22, 1, 0.36, 1) });
  }, [progress, phase, reduced, fillVal]);

  useEffect(() => {
    if (reduced) {
      floatY.value = 0;
      wavePhase.value = 0;
      return;
    }
    if (phase === 'uploading' || phase === 'processing') {
      wavePhase.value = withRepeat(withTiming(Math.PI * 2, { duration: 1100, easing: Easing.linear }), -1, false);
    } else {
      wavePhase.value = withTiming(0, { duration: 300 });
    }

    if (phase === 'idle') {
      floatY.value = withRepeat(
        withSequence(
          withTiming(-3.5, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      );
    } else {
      floatY.value = withSpring(0, { damping: 18, stiffness: 260 });
    }
  }, [phase, reduced, floatY, wavePhase]);

  useEffect(() => {
    if (phase === 'done') {
      arrowOffset.value = reduced ? -1 : withTiming(-1, { duration: 180, easing: Easing.in(Easing.quad) });
      checkOffset.value = reduced ? 0 : withTiming(0, { duration: 540, easing: Easing.out(Easing.cubic) });
      if (!reduced) {
        squashX.value = withSequence(
          withTiming(1.09, { duration: 120 }),
          withTiming(0.95, { duration: 140 }),
          withSpring(1, { damping: 16, stiffness: 280 }),
        );
        squashY.value = withSequence(
          withTiming(0.88, { duration: 120 }),
          withTiming(1.06, { duration: 140 }),
          withSpring(1, { damping: 16, stiffness: 280 }),
        );
      }
    } else {
      arrowOffset.value = reduced ? 0 : withTiming(0, { duration: 240 });
      checkOffset.value = reduced ? 1 : withTiming(1, { duration: 160 });
    }
  }, [phase, reduced, arrowOffset, checkOffset, squashX, squashY]);

  const liquidY = useDerivedValue(() => {
    return CLOUD_BOTTOM + 3 - fillVal.value * (CLOUD_BOTTOM - CLOUD_TOP + 9);
  });

  const liquidPathProps = useAnimatedProps(() => {
    const y = liquidY.value;
    const amp = fillVal.value > 0.02 && fillVal.value < 0.98 ? 3.2 : 0;
    const ph = wavePhase.value;
    const pts: string[] = [];
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const x = -6 + (182 * i) / steps;
      const yy = y + amp * Math.sin(i * 0.95 + ph);
      pts.push(`${x.toFixed(1)} ${yy.toFixed(1)}`);
    }
    return { d: `M${pts.join(' L')} L176 130 L-6 130 Z` };
  });

  const linePathProps = useAnimatedProps(() => {
    const y = liquidY.value;
    const amp = fillVal.value > 0.02 && fillVal.value < 0.98 ? 3.2 : 0;
    const ph = wavePhase.value;
    const pts: string[] = [];
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const x = -6 + (182 * i) / steps;
      const yy = y + amp * Math.sin(i * 0.95 + ph);
      pts.push(`${x.toFixed(1)} ${yy.toFixed(1)}`);
    }
    return {
      d: `M${pts.join(' L')}`,
      strokeOpacity: fillVal.value > 0.02 && fillVal.value < 0.98 ? 0.72 : 0,
    };
  });

  const aboveClipProps = useAnimatedProps(() => ({
    height: Math.max(0, liquidY.value + 10),
  }));

  const belowClipProps = useAnimatedProps(() => ({
    y: liquidY.value,
  }));

  const arrowShaftProps = useAnimatedProps(() => ({
    strokeDashoffset: arrowOffset.value * SHAFT_LEN,
  }));

  const arrowHeadProps = useAnimatedProps(() => ({
    strokeDashoffset: arrowOffset.value * HEAD_LEN,
  }));

  const checkProps = useAnimatedProps(() => ({
    strokeDashoffset: checkOffset.value * CHECK_LEN,
  }));

  const wrapStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: floatY.value },
      { scaleX: squashX.value },
      { scaleY: squashY.value },
    ],
  }));

  const liqColor = phase === 'done' ? OK_GREEN : phase === 'error' ? '#EF4444' : accent;
  const liqTop = lightenHex(liqColor, 0.3);
  const liqBottom = darkenHex(liqColor, 0.22);
  const cloudMid = mixHex(accent, '#F3F5FB', 0.06);
  const cloudBottom = mixHex(accent, '#D3D9E8', 0.22);

  return (
    <Animated.View style={wrapStyle}>
      <View style={{ width, height }}>
        <Svg width={width} height={height} viewBox={`0 0 ${CLOUD_W} ${CLOUD_H}`}>
          <Defs>
            <ClipPath id={`${uid}-clip`}>
              <Path d={CLOUD_PATH} />
            </ClipPath>
            <ClipPath id={`${uid}-above`}>
              <AnimatedRect x={-10} y={-10} width={CLOUD_W + 20} animatedProps={aboveClipProps} />
            </ClipPath>
            <ClipPath id={`${uid}-below`}>
              <AnimatedRect x={-10} width={CLOUD_W + 20} height={140} animatedProps={belowClipProps} />
            </ClipPath>
            <LinearGradient id={`${uid}-body`} x1="0" y1="0" x2="0.25" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset="0.55" stopColor={cloudMid} />
              <Stop offset="1" stopColor={cloudBottom} />
            </LinearGradient>
            <LinearGradient id={`${uid}-liquid`} x1="0" y1="8" x2="0" y2={CLOUD_H} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={liqTop} />
              <Stop offset="0.5" stopColor={liqColor} />
              <Stop offset="1" stopColor={liqBottom} />
            </LinearGradient>
            <RadialGradient id={`${uid}-shade`} cx="36%" cy="18%" r="102%">
              <Stop offset="0.42" stopColor="#0A1446" stopOpacity={0} />
              <Stop offset="1" stopColor="#0A1446" stopOpacity={0.32} />
            </RadialGradient>
            <LinearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.78} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={`${uid}-rim`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
              <Stop offset="0.75" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
          </Defs>

          <G clipPath={`url(#${uid}-clip)`}>
            <Rect x={-6} y={-6} width={CLOUD_W + 12} height={CLOUD_H + 12} fill={`url(#${uid}-body)`} />
            <AnimatedPath animatedProps={liquidPathProps} fill={`url(#${uid}-liquid)`} />
            <AnimatedPath animatedProps={linePathProps} fill="none" stroke="#FFFFFF" strokeWidth={2} />
            <Rect x={-6} y={-6} width={CLOUD_W + 12} height={CLOUD_H + 12} fill={`url(#${uid}-shade)`} />
            <Ellipse cx={82} cy={26} rx={60} ry={23} fill={`url(#${uid}-sheen)`} opacity={0.85} />
            <Ellipse cx={51} cy={32} rx={10.5} ry={4.6} fill="#FFFFFF" opacity={0.92} transform="rotate(-26 51 32)" />
            <Ellipse cx={129} cy={57} rx={9} ry={3.8} fill="#FFFFFF" opacity={0.55} transform="rotate(30 129 57)" />
          </G>

          <Path d={CLOUD_PATH} fill="none" stroke="#141C50" strokeOpacity={0.09} strokeWidth={1} />
          <Path d={CLOUD_RIM} fill="none" stroke={`url(#${uid}-rim)`} strokeWidth={2.2} strokeLinecap="round" />

          {/* Dual-clipped arrow & check glyph */}
          <G clipPath={`url(#${uid}-above)`} fill="none" stroke={accent} strokeWidth={7.5} strokeLinecap="round" strokeLinejoin="round">
            <AnimatedPath d={ARROW_SHAFT} strokeDasharray={`${SHAFT_LEN} ${SHAFT_LEN}`} animatedProps={arrowShaftProps} />
            <AnimatedPath d={ARROW_HEAD} strokeDasharray={`${HEAD_LEN} ${HEAD_LEN}`} animatedProps={arrowHeadProps} />
            <AnimatedPath d={CHECK_PATH} strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`} animatedProps={checkProps} />
          </G>
          <G clipPath={`url(#${uid}-below)`} fill="none" stroke="#FFFFFF" strokeWidth={7.5} strokeLinecap="round" strokeLinejoin="round">
            <AnimatedPath d={ARROW_SHAFT} strokeDasharray={`${SHAFT_LEN} ${SHAFT_LEN}`} animatedProps={arrowShaftProps} />
            <AnimatedPath d={ARROW_HEAD} strokeDasharray={`${HEAD_LEN} ${HEAD_LEN}`} animatedProps={arrowHeadProps} />
            <AnimatedPath d={CHECK_PATH} strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`} animatedProps={checkProps} />
          </G>
        </Svg>
      </View>
    </Animated.View>
  );
}
