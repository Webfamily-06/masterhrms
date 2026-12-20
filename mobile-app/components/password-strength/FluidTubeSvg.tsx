import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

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
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(280);
  const fillVal = useSharedValue(Math.max(0, Math.min(1, fill)));

  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, fill));
    fillVal.value = reduced
      ? clamped
      : withTiming(clamped, {
          duration: clamped >= 0.99 ? 420 : 300,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        });
  }, [fill, reduced, fillVal]);

  const barStyle = useAnimatedStyle(() => ({
    width: Math.max(0, Math.round(fillVal.value * width)),
  }));

  const r = height / 2;
  const tickColor = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(16,18,40,0.12)';

  return (
    <View
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 40) setWidth(w);
      }}
      style={[
        styles.track,
        {
          height,
          borderRadius: r,
          backgroundColor: isDark ? '#14141A' : '#ECEEF4',
        },
      ]}
    >
      {[0.25, 0.5, 0.75].map((p) => (
        <View
          key={p}
          pointerEvents="none"
          style={[
            styles.tick,
            {
              left: width * p - 0.75,
              top: height * 0.28,
              height: height * 0.44,
              backgroundColor: tickColor,
            },
          ]}
        />
      ))}
      <Animated.View
        style={[
          styles.fill,
          {
            height,
            borderRadius: r,
            backgroundColor: color,
          },
          barStyle,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  tick: {
    position: 'absolute',
    width: 1.5,
    borderRadius: 0.75,
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
