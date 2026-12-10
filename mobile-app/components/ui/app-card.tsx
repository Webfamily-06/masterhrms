import React from 'react';
import { StyleSheet, View, ViewProps } from 'react-native';
import { getLiquidGlassStyle } from '@/components/ui/liquid-glass';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius, Spacing } from '@/theme/tokens';

interface AppCardProps extends ViewProps {
  padding?: number;
  elevated?: boolean;
}

export function AppCard({
  padding = Spacing.lg,
  elevated = false,
  style,
  children,
  ...rest
}: AppCardProps) {
  const theme = useAppTheme();
  const glass = getLiquidGlassStyle(theme, elevated ? 'pill' : 'card');

  return (
    <View
      style={[
        styles.card,
        glass,
        { padding },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
