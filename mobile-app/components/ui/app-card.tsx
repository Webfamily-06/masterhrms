import React from 'react';
import { StyleSheet, View, ViewProps } from 'react-native';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius, Spacing } from '@/theme/tokens';

interface AppCardProps extends ViewProps {
  padding?: number;
  elevated?: boolean;
}

export function AppCard({
  padding = Spacing.lg,
  elevated: _elevated = false,
  style,
  children,
  ...rest
}: AppCardProps) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.bgSurface,
          padding,
        },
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
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
  },
});
