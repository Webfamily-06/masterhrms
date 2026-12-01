import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import { AppText } from './app-text';

export type BadgeTone = 'brand' | 'info' | 'success' | 'warning' | 'danger' | 'violet' | 'neutral';

export function AppBadge({
  label,
  tone = 'brand',
  style,
}: {
  label: string;
  tone?: BadgeTone;
  style?: ViewStyle;
}) {
  const theme = useAppTheme();

  const colors = (() => {
    switch (tone) {
      case 'info':
        return { bg: theme.bgInfoSoft, fg: theme.accentInfo };
      case 'success':
        return { bg: theme.bgSuccessSoft, fg: theme.success };
      case 'warning':
        return { bg: theme.bgWarningSoft, fg: theme.warning };
      case 'danger':
        return { bg: theme.bgDangerSoft, fg: theme.danger };
      case 'violet':
        return { bg: theme.bgVioletSoft, fg: theme.accentViolet };
      case 'neutral':
        return { bg: theme.bgSurfaceAlt, fg: theme.textSecondary };
      case 'brand':
      default:
        return { bg: theme.bgBrandSoft, fg: theme.brandPrimary };
    }
  })();

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }, style]}>
      <AppText variant="micro" color={colors.fg} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
  },
});
