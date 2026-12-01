import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AlertCircle, Inbox } from 'lucide-react-native';
import { AppButton } from './app-button';
import { AppCard } from './app-card';
import { AppText } from './app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';

export function LoadingState({ message = 'Loading live workspace data...' }: { message?: string }) {
  const theme = useAppTheme();
  return (
    <AppCard padding={24} style={styles.centerCard}>
      <ActivityIndicator size="large" color={theme.brandPrimary} />
      <AppText variant="bodyMedium" color={theme.textSecondary} style={styles.centerText}>
        {message}
      </AppText>
    </AppCard>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const theme = useAppTheme();
  return (
    <AppCard padding={20} style={styles.centerCard}>
      <View style={[styles.iconBox, { backgroundColor: theme.bgDangerSoft }]}>
        <AlertCircle size={26} color={theme.danger} />
      </View>
      <AppText variant="cardTitle" style={styles.centerText}>
        Unable to Load Data
      </AppText>
      <AppText variant="caption" color={theme.textSecondary} style={styles.centerText} selectable>
        {message}
      </AppText>
      {onRetry ? (
        <AppButton label="Retry" variant="primary" onPress={onRetry} style={styles.btn} />
      ) : null}
    </AppCard>
  );
}

export function EmptyState({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useAppTheme();
  return (
    <AppCard padding={24} style={styles.centerCard}>
      <View style={[styles.iconBox, { backgroundColor: theme.bgInfoSoft }]}>
        <Inbox size={26} color={theme.accentInfo} />
      </View>
      <AppText variant="cardTitle" style={styles.centerText}>
        {title}
      </AppText>
      <AppText variant="caption" color={theme.textSecondary} style={styles.centerText}>
        {message}
      </AppText>
      {actionLabel && onAction ? (
        <AppButton label={actionLabel} variant="soft" onPress={onAction} style={styles.btn} />
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  centerCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  btn: {
    minWidth: 140,
    marginTop: 4,
  },
});
