import React from 'react';
import { StyleSheet, View, ViewProps } from 'react-native';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius, Shadows, Spacing } from '@/theme/tokens';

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
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.border,
          padding,
        },
        elevated ? Shadows.elevatedMd : Shadows.cardSm,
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
    borderWidth: 1,
  },
});
