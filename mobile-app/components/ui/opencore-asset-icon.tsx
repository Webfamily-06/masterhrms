import React from 'react';
import { type ColorValue, StyleSheet, View, type ViewStyle } from 'react-native';
import { Image, type ImageStyle } from 'expo-image';
import { OPENCORE_ASSETS, type OpenCoreAssetKey } from '@/constants/opencore-assets';
import { Radius } from '@/theme/tokens';

interface OpenCoreAssetIconProps {
  name: OpenCoreAssetKey;
  size?: number;
  containerSize?: number;
  backgroundColor?: ColorValue;
  borderColor?: ColorValue;
  radius?: number;
  style?: ViewStyle;
  imageStyle?: ImageStyle;
}

export function OpenCoreAssetIcon({
  name,
  size = 24,
  containerSize,
  backgroundColor,
  borderColor,
  radius = Radius.md,
  style,
  imageStyle,
}: OpenCoreAssetIconProps) {
  const source = OPENCORE_ASSETS[name];

  if (!containerSize && !backgroundColor) {
    return (
      <Image
        source={source}
        contentFit="contain"
        transition={120}
        style={[{ width: size, height: size }, imageStyle]}
      />
    );
  }

  const boxSize = containerSize ?? size + 16;
  return (
    <View
      style={[
        styles.container,
        {
          width: boxSize,
          height: boxSize,
          borderRadius: radius,
          backgroundColor,
          borderColor,
          borderWidth: borderColor ? StyleSheet.hairlineWidth : 0,
        },
        style,
      ]}
    >
      <Image
        source={source}
        contentFit="contain"
        transition={120}
        style={{ width: size, height: size }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
