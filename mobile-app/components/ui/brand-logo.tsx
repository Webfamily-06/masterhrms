import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

const LOGO_SOURCE = require('../../assets/my-app-icons/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png');

export function BrandLogo({ size = 56 }: { size?: number }) {
  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Image
        source={LOGO_SOURCE}
        style={{ width: size, height: size }}
        contentFit="contain"
        contentPosition="center"
        accessibilityLabel="Master HRMS Logo"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
