import React, { useEffect, useId } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { mixHex } from '../starloom/color';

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
  const squashX = useSharedValue(1);
  const squashY = useSharedValue(1);
  const checkOffset = useSharedValue(phase === 'done' ? 0 : 1);
  const arrowOffset = useSharedValue(phase === 'done' ? -1 : 0);

  useEffect(() => {
    const target = phase === 'done' || phase === 'processing' ? 1 : Math.max(0, Math.min(1, progress));
    fillVal.value = reduced
      ? target
      : withTiming(target, { duration: 420, easing: Easing.bezier(0.22, 1, 0.36, 1) });
  }, [progress, phase, reduced, fillVal]);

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

  const liquidRectProps = useAnimatedProps(() => ({
    y: liquidY.value,
  }));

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
      { scaleX: squashX.value },
      { scaleY: squashY.value },
    ],
  }));

  const liqColor = phase === 'done' ? OK_GREEN : phase === 'error' ? '#EF4444' : accent;
  const cloudBase = mixHex(accent, '#EEF2F8', 0.08);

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
          </Defs>

          <G clipPath={`url(#${uid}-clip)`}>
            <Rect x={-6} y={-6} width={CLOUD_W + 12} height={CLOUD_H + 12} fill={cloudBase} />
            <AnimatedRect
              x={-6}
              width={CLOUD_W + 12}
              height={CLOUD_H + 24}
              fill={liqColor}
              animatedProps={liquidRectProps}
            />
          </G>

          <Path d={CLOUD_PATH} fill="none" stroke="#141C50" strokeOpacity={0.12} strokeWidth={1.25} />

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
