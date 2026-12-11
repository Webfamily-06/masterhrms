import React from 'react';
import { type ColorValue, StyleSheet, View, type ViewStyle } from 'react-native';
import { Image, type ImageStyle } from 'expo-image';
import { MASTERHRMS_ASSETS, type MasterHrmsAssetKey } from '@/constants/masterhrms-assets';
import { Radius } from '@/theme/tokens';

interface MasterHrmsAssetIconProps {
  name: MasterHrmsAssetKey;
  size?: number;
  containerSize?: number;
  backgroundColor?: ColorValue;
  borderColor?: ColorValue;
  radius?: number;
  style?: ViewStyle;
  imageStyle?: ImageStyle;
}

export function MasterHrmsAssetIcon({
  name,
  size = 24,
  containerSize,
  backgroundColor,
  borderColor,
  radius = Radius.md,
  style,
  imageStyle,
}: MasterHrmsAssetIconProps) {
  const source = MASTERHRMS_ASSETS[name];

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
