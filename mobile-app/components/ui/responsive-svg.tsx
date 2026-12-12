import React, { type ReactNode, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { type SvgProps } from 'react-native-svg';

export interface ResponsiveSvgProps extends Omit<SvgProps, 'width' | 'height' | 'style'> {
  /** Fixed height in logical px, or 'fill' to match container's measured height. */
  height: number | 'fill';
  /** Optional style applied to the outer measuring container. */
  containerStyle?: StyleProp<ViewStyle>;
  /** Optional style applied directly to the inner `<Svg>` element. */
  svgStyle?: StyleProp<ViewStyle>;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
  children: ReactNode;
}

/**
 * Cross-platform Fabric-safe `<Svg>` container.
 * Measures exact integer pixel bounds via `onLayout` so `react-native-svg` never falls back
 * to a 300x150 default canvas or clips percentage-sized charts/backdrops on Android & iOS.
 */
export function ResponsiveSvg({
  height,
  containerStyle,
  svgStyle,
  pointerEvents,
  children,
  ...svgProps
}: ResponsiveSvgProps) {
  const [box, setBox] = useState({ width: 0, height: typeof height === 'number' ? height : 0 });

  const resolvedH = typeof height === 'number' ? height : box.height;

  return (
    <View
      pointerEvents={pointerEvents}
      onLayout={(e) => {
        const w = Math.ceil(e.nativeEvent.layout.width);
        const h = typeof height === 'number' ? height : Math.ceil(e.nativeEvent.layout.height);
        if (w > 0 && h > 0) {
          setBox((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
        }
      }}
      style={[
        styles.wrap,
        typeof height === 'number' ? { height } : styles.fill,
        containerStyle,
      ]}
    >
      {box.width > 0 && resolvedH > 0 ? (
        <Svg width={box.width} height={resolvedH} style={svgStyle} {...svgProps}>
          {children}
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
});
