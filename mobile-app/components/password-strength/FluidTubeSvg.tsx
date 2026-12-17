import React, { useEffect, useId, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { darkenHex, lightenHex } from '../starloom/color';

const AnimatedPath = createAnimatedSvgComponent(Path);

export function FluidTubeSvg({
  fill,
  color,
  isDark,
  height = 18,
}: {
  fill: number;
  color: string;
  isDark: boolean;
  height?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(280);

  const fillVal = useSharedValue(fill);
  const phase = useSharedValue(0);
  const ampVal = useSharedValue(0);

  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, fill));
    const delta = Math.abs(clamped - fillVal.value);
    fillVal.value = reduced
      ? clamped
      : withTiming(clamped, { duration: clamped >= 0.99 ? 500 : 340, easing: Easing.bezier(0.22, 1, 0.36, 1) });
    if (!reduced && delta > 0.01) {
      ampVal.value = 3.2;
      ampVal.value = withTiming(0, { duration: 600, easing: Easing.out(Easing.quad) });
    }
  }, [fill, reduced, fillVal, ampVal]);

  useEffect(() => {
    if (reduced) return;
    phase.value = withRepeat(withTiming(Math.PI * 2, { duration: 1600, easing: Easing.linear }), -1, false);
  }, [reduced, phase]);

  const frontProps = useAnimatedProps(() => {
    const xe = fillVal.value * width;
    if (xe <= 0.5) return { d: 'M0 0Z' };
    const a = Math.min(ampVal.value, xe * 0.4);
    const steps = 8;
    let d = 'M-6 0';
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = t * height;
      const x = xe + a * Math.sin(t * Math.PI * 1.8 + phase.value) + (a * 0.5 + 1.4) * Math.sin(t * Math.PI);
      d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return { d: `${d} L-6 ${height} Z` };
  });

  const backProps = useAnimatedProps(() => {
    const xe = fillVal.value * width;
    if (xe <= 0.5) return { d: 'M0 0Z' };
    const a = Math.min(ampVal.value * 0.85, xe * 0.4);
    const steps = 8;
    let d = 'M-6 0';
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = t * height;
      const x = xe + 3 + a * Math.sin(t * Math.PI * 1.8 - phase.value * 1.3 + 2.1) + 1.4 * Math.sin(t * Math.PI);
      d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return { d: `${d} L-6 ${height} Z` };
  });

  const hi = lightenHex(color, 0.4);
  const lo = darkenHex(color, 0.24);
  const r = height / 2;

  return (
    <View
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 40) setWidth(w);
      }}
      style={{
        width: '100%',
        height,
        borderRadius: r,
        backgroundColor: isDark ? '#14141A' : '#ECEEF4',
        overflow: 'hidden',
      }}
    >
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <ClipPath id={`${uid}-clip`}>
            <Rect x={0} y={0} width={width} height={height} rx={r} />
          </ClipPath>
          <LinearGradient id={`${uid}-liq`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={hi} />
            <Stop offset="0.48" stopColor={color} />
            <Stop offset="1" stopColor={lo} />
          </LinearGradient>
          <LinearGradient id={`${uid}-glass`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={isDark ? 0.25 : 0.72} />
            <Stop offset="0.6" stopColor="#FFFFFF" stopOpacity={0.05} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>

        <G clipPath={`url(#${uid}-clip)`}>
          {[0.25, 0.5, 0.75].map((p) => (
            <Rect
              key={p}
              x={width * p - 0.75}
              y={height * 0.28}
              width={1.5}
              height={height * 0.44}
              rx={0.75}
              fill={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(16,18,40,0.12)'}
            />
          ))}
          <AnimatedPath animatedProps={backProps} fill={hi} opacity={0.55} />
          <AnimatedPath animatedProps={frontProps} fill={`url(#${uid}-liq)`} />
          <Rect x={r * 0.5} y={1.5} width={Math.max(0, width - r)} height={height * 0.42} rx={height * 0.21} fill={`url(#${uid}-glass)`} />
        </G>
      </Svg>
    </View>
  );
}
