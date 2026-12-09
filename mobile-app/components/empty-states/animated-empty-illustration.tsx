import React, { useEffect, useId, useMemo, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  Path,
  Pattern,
  Polygon,
  Polyline,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme } from '@/theme/tokens';
import {
  MOBILE_EMPTY_ILLUSTRATIONS,
  type EmptySvgShape,
  type MobileEmptyIllustrationName,
} from './illustrations-data';

export type EmptyAppearance = 'filled' | 'outlined';
export type EmptyAccent = 'primary' | 'default';
export type EmptyBackdrop = 'floor' | 'none';

const FLOOR_TILE = 28;
const FLOOR_A = FLOOR_TILE;
const FLOOR_B = FLOOR_TILE / 2;

function scatterFloorTiles(count: number, span: number, rows: number, seed: number) {
  let s = seed;
  const next = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  return Array.from({ length: count }, () => ({
    c: Math.floor(next() * span) - span / 2,
    r: Math.floor(next() * rows) - rows / 2,
    odd: next() < 0.5,
    opacity: 0.35 + next() * 0.55,
  }));
}

const FLOOR_TILES = scatterFloorTiles(52, 14, 10, 11);

/** Mixes a hex color with another hex color (ratio 0..1 of `fg`). */
function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function mixHex(fgHex: string, bgHex: string, fgWeight: number): string {
  const fg = parseHexRgb(fgHex);
  const bg = parseHexRgb(bgHex);
  if (!fg || !bg) return fgHex;
  const r = Math.round(fg[0] * fgWeight + bg[0] * (1 - fgWeight));
  const g = Math.round(fg[1] * fgWeight + bg[1] * (1 - fgWeight));
  const b = Math.round(fg[2] * fgWeight + bg[2] * (1 - fgWeight));
  return `rgb(${r},${g},${b})`;
}

interface ResolvedPalette {
  plate: string;
  fill1: string;
  fill2: string;
  fill3: string;
  inkStrong: string;
  edge: string;
  mid: string;
  lo: string;
  floorLine: string;
  floorCell: string;
}

function renderShape(
  shape: EmptySvgShape,
  idx: number,
  palette: ResolvedPalette,
  baseStrokeWidth: number
) {
  const tokens = shape.cls ? shape.cls.split(/\s+/) : [];
  const has = (t: string) => tokens.includes(t);

  // Resolve fill matching react.zip EmptyImage CSS rules (appearance="filled")
  let fill: string = palette.fill1;
  if (has('ei-nf')) fill = 'none';
  else if (has('ei-dot')) fill = palette.lo;
  else if (has('ei-tint3')) fill = palette.fill3;
  else if (has('ei-tint2')) fill = palette.fill2;

  // Resolve stroke matching react.zip EmptyImage CSS rules (accent="primary")
  let stroke: string = palette.mid;
  if (has('ei-fo') || has('ei-dot')) stroke = 'none';
  else if (has('ei-accent')) stroke = palette.inkStrong;
  else if (has('ei-sil')) stroke = palette.edge;
  else if (has('ei-lo')) stroke = palette.lo;

  const strokeDasharray = has('ei-dash')
    ? '3 3'
    : has('ei-dotted')
      ? '1 3'
      : undefined;

  const opacity = shape.fade ? 0.35 : 1;

  const common = {
    fill,
    stroke,
    strokeWidth: stroke === 'none' ? 0 : baseStrokeWidth,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
    strokeDasharray,
    opacity,
    transform: shape.tr,
  };

  switch (shape.t) {
    case 'p':
      return shape.d ? <Path key={idx} d={shape.d} {...common} /> : null;
    case 'e':
      return (
        <Ellipse
          key={idx}
          cx={shape.cx}
          cy={shape.cy}
          rx={shape.rx}
          ry={shape.ry}
          {...common}
        />
      );
    case 'c':
      return <Circle key={idx} cx={shape.cx} cy={shape.cy} r={shape.r} {...common} />;
    case 'r':
      return (
        <Rect
          key={idx}
          x={shape.x}
          y={shape.y}
          width={shape.w}
          height={shape.h}
          rx={shape.rx}
          {...common}
        />
      );
    case 'l':
      return (
        <Line
          key={idx}
          x1={shape.x1}
          y1={shape.y1}
          x2={shape.x2}
          y2={shape.y2}
          {...common}
        />
      );
    case 'g':
      return shape.pts ? <Polygon key={idx} points={shape.pts} {...common} /> : null;
    case 'y':
      return shape.pts ? <Polyline key={idx} points={shape.pts} {...common} /> : null;
    default:
      return null;
  }
}

export function AnimatedEmptyIllustration({
  name,
  appearance = 'filled',
  accent = 'primary',
  backdrop = 'floor',
  size = 128,
}: {
  name: MobileEmptyIllustrationName;
  appearance?: EmptyAppearance;
  accent?: EmptyAccent;
  backdrop?: EmptyBackdrop;
  size?: number;
}) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const uid = useId().replace(/[^\w-]/g, '');
  const [measuredWidth, setMeasuredWidth] = useState(0);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextW = Math.round(event.nativeEvent.layout.width);
    if (nextW > 0 && Math.abs(nextW - measuredWidth) > 2) {
      setMeasuredWidth(nextW);
    }
  };

  const spec = MOBILE_EMPTY_ILLUSTRATIONS[name] || MOBILE_EMPTY_ILLUSTRATIONS.default;

  const palette = useMemo<ResolvedPalette>(() => {
    const isDark = theme.mode === 'dark';
    const stringTokens = isDark ? DarkTheme : LightTheme;
    const plate = stringTokens.bgSurface;
    const ink = stringTokens.textPrimary;
    const primary = stringTokens.brandPrimary;
    const isPrimary = accent === 'primary';
    const isFilled = appearance === 'filled';

    const baseAccent = isPrimary ? primary : ink;
    return {
      plate,
      fill1: isFilled ? mixHex(baseAccent, plate, isPrimary ? (isDark ? 0.1 : 0.05) : 0.03) : plate,
      fill2: isFilled ? mixHex(baseAccent, plate, isPrimary ? (isDark ? 0.16 : 0.09) : 0.06) : plate,
      fill3: isFilled ? mixHex(baseAccent, plate, isPrimary ? (isDark ? 0.24 : 0.14) : 0.09) : plate,
      inkStrong: isPrimary ? primary : mixHex(ink, plate, 0.8),
      edge: mixHex(baseAccent, plate, isPrimary ? 0.62 : 0.36),
      mid: mixHex(baseAccent, plate, isPrimary ? 0.42 : 0.24),
      lo: mixHex(baseAccent, plate, isPrimary ? 0.22 : 0.13),
      floorLine: mixHex(ink, plate, isDark ? 0.12 : 0.08),
      floorCell: mixHex(baseAccent, plate, isDark ? 0.14 : 0.06),
    };
  }, [theme.mode, accent, appearance]);

  const { vbWidth, vbHeight, strokeWidth } = useMemo(() => {
    const parts = spec.vb.split(/\s+/).map(Number);
    const w = parts[2] || 160;
    const h = parts[3] || 160;
    // Scale stroke width proportionally so lines stay crisp ~1.1px on screen (matching vector-effect: non-scaling-stroke)
    const scale = Math.max(w, h) / Math.max(60, size);
    return { vbWidth: w, vbHeight: h, strokeWidth: Math.max(0.85, Math.min(2.6, 1.05 * scale)) };
  }, [spec.vb, size]);

  const aspect = vbWidth / vbHeight;
  const imgHeight = size;
  const imgWidth = Math.min(260, Math.max(96, Math.round(size * aspect)));
  const stageWidth = Math.max(measuredWidth, imgWidth + 120, 320);
  const stageHeight = imgHeight + 56;

  const floatY = useSharedValue(0);
  const floorPulse = useSharedValue(0.55);

  useEffect(() => {
    if (reducedMotion) {
      floatY.set(0);
      floorPulse.set(0.6);
      return;
    }
    floatY.set(
      withRepeat(
        withSequence(
          withTiming(-4, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 1900, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      )
    );
    floorPulse.set(
      withDelay(
        200,
        withRepeat(
          withSequence(
            withTiming(0.95, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
            withTiming(0.35, { duration: 2400, easing: Easing.inOut(Easing.sin) })
          ),
          -1,
          false
        )
      )
    );
  }, [floatY, floorPulse, reducedMotion]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.get() }],
  }));

  const floorCellAnimStyle = useAnimatedStyle(() => ({
    opacity: floorPulse.get(),
  }));

  const staticShapes = useMemo(() => spec.s.filter((sh) => !sh.lift), [spec.s]);
  const liftShapes = useMemo(() => spec.s.filter((sh) => Boolean(sh.lift)), [spec.s]);

  return (
    <View
      testID={`empty-illustration-${name}`}
      onLayout={handleLayout}
      style={[styles.stage, { width: '100%', height: stageHeight }]}
      pointerEvents="none"
    >
      {/* Floor Backdrop: 2:1 Isometric Diamond Tile Grid filling the full stage width */}
      {backdrop === 'floor' ? (
        <View style={styles.backdropLayer}>
          <Svg
            width={stageWidth}
            height={stageHeight}
            viewBox={`${-stageWidth / 2} ${-stageHeight / 2} ${stageWidth} ${stageHeight}`}
          >
            <Defs>
              <Pattern
                id={`fl-${uid}`}
                width={2 * FLOOR_A}
                height={2 * FLOOR_B}
                x={-FLOOR_A}
                y={-FLOOR_B}
                patternUnits="userSpaceOnUse"
              >
                <Path
                  d={`M0 ${FLOOR_B}L${FLOOR_A} 0L${2 * FLOOR_A} ${FLOOR_B}L${FLOOR_A} ${2 * FLOOR_B}Z`}
                  fill="none"
                  stroke={palette.floorLine}
                  strokeWidth={0.85}
                />
              </Pattern>
              <RadialGradient id={`fmask-${uid}`} cx="50%" cy="52%" rx="50%" ry="48%">
                <Stop offset="0%" stopColor={palette.plate} stopOpacity={0} />
                <Stop offset="62%" stopColor={palette.plate} stopOpacity={0.14} />
                <Stop offset="100%" stopColor={palette.plate} stopOpacity={1} />
              </RadialGradient>
              <RadialGradient id={`plinth-${uid}`} cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0%" stopColor={palette.plate} stopOpacity={0.88} />
                <Stop offset="60%" stopColor={palette.plate} stopOpacity={0.55} />
                <Stop offset="100%" stopColor={palette.plate} stopOpacity={0} />
              </RadialGradient>
            </Defs>

            <Rect
              x={-stageWidth / 2}
              y={-stageHeight / 2}
              width={stageWidth}
              height={stageHeight}
              fill={`url(#fl-${uid})`}
            />
            <Ellipse cx={0} cy={16} rx={Math.max(82, imgWidth * 0.56)} ry={38} fill={`url(#plinth-${uid})`} />
            <Rect
              x={-stageWidth / 2}
              y={-stageHeight / 2}
              width={stageWidth}
              height={stageHeight}
              fill={`url(#fmask-${uid})`}
            />
          </Svg>

          {/* Softly pulsing shaded floor tiles matching empty.css empty-backdrop-blink */}
          <Animated.View style={[styles.backdropLayer, floorCellAnimStyle]}>
            <Svg
              width={stageWidth}
              height={stageHeight}
              viewBox={`${-stageWidth / 2} ${-stageHeight / 2} ${stageWidth} ${stageHeight}`}
            >
              <G>
                {FLOOR_TILES.map((t, i) => {
                  const cx = (t.odd ? FLOOR_A : 0) + 2 * FLOOR_A * t.c;
                  const cy = (t.odd ? FLOOR_B : 0) + 2 * FLOOR_B * t.r;
                  if (Math.abs(cx) > stageWidth * 0.45 || Math.abs(cy) > stageHeight * 0.44) {
                    return null;
                  }
                  return (
                    <Path
                      key={i}
                      d={`M${cx} ${cy - FLOOR_B}l${FLOOR_A} ${FLOOR_B}l${-FLOOR_A} ${FLOOR_B}l${-FLOOR_A} ${-FLOOR_B}Z`}
                      fill={palette.floorCell}
                      opacity={t.opacity}
                    />
                  );
                })}
              </G>
            </Svg>
          </Animated.View>
        </View>
      ) : null}

      {/* Base Plinth & Static Vector Layer */}
      <View style={[styles.svgBox, { width: imgWidth, height: imgHeight }]}>
        <Svg width={imgWidth} height={imgHeight} viewBox={spec.vb}>
          {staticShapes.map((sh, i) => renderShape(sh, i, palette, strokeWidth))}
        </Svg>

        {/* Animated Foreground Layer (Floating/Lifting Elements) */}
        {liftShapes.length > 0 ? (
          <Animated.View style={[StyleSheet.absoluteFill, floatStyle]}>
            <Svg width={imgWidth} height={imgHeight} viewBox={spec.vb}>
              {liftShapes.map((sh, i) => renderShape(sh, i, palette, strokeWidth))}
            </Svg>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  backdropLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  svgBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
