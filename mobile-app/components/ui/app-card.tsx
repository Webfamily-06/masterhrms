import React from 'react';
import { type ColorValue, StyleSheet, type ViewProps } from 'react-native';
import type { GlassEffectStyleConfig, GlassStyle } from 'expo-glass-effect';
import { LiquidGlassSurface } from '@/components/ui/liquid-glass';
import { concentricRadius, LayoutGrid, Radius } from '@/theme/tokens';

interface AppCardProps extends ViewProps {
  padding?: number;
  elevated?: boolean;
  /** Enables Apple iOS 26 `UIGlassEffect.isInteractive` touch refraction. */
  interactive?: boolean;
  tintColor?: ColorValue;
  glassEffectStyle?: GlassStyle | GlassEffectStyleConfig;
}

export function AppCard({
  padding = LayoutGrid.cardPadding,
  elevated = false,
  interactive = false,
  tintColor,
  glassEffectStyle = 'regular',
  style,
  children,
  ...rest
}: AppCardProps) {
  const outerRadius = Radius.xl;
  const innerGuide = concentricRadius(outerRadius, padding);
  void innerGuide;

  return (
    <LiquidGlassSurface
      variant={elevated ? 'pill' : 'card'}
      glassEffectStyle={glassEffectStyle}
      isInteractive={interactive}
      tintColor={tintColor}
      style={[
        styles.card,
        { padding, borderRadius: outerRadius },
        style,
      ]}
      {...rest}
    >
      {children}
    </LiquidGlassSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    minWidth: 0,
    maxWidth: '100%',
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
