import React from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppButton } from './app-button';
import { AppCard } from './app-card';
import { AppSymbol } from './app-symbol';
import { AppText } from './app-text';
import {
  AnimatedEmptyIllustration,
  type EmptyAccent,
  type EmptyAppearance,
  type EmptyBackdrop,
} from '@/components/empty-states/animated-empty-illustration';
import type { MobileEmptyIllustrationName } from '@/components/empty-states/illustrations-data';
import { resolveMobileEmptyIllustration } from '@/components/empty-states/resolve-illustration';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';

export function LoadingState({ message = 'Loading live workspace data...' }: { message?: string }) {
  const theme = useAppTheme();
  return (
    <AppCard padding={24} style={styles.centerCard}>
      <ActivityIndicator size="large" color={theme.brandPrimary} />
      <AppText variant="bodySemiBold" color={theme.textSecondary} style={styles.centerText}>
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
        <AppSymbol name="exclamationmark.circle" size={26} color={theme.danger} weight="semibold" filled />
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
  illustration,
  appearance = 'filled',
  accent = 'primary',
  backdrop = 'floor',
  compact = false,
  actionLabel,
  onAction,
}: {
  title: string;
  message: string;
  /** Explicit illustration key from the Master HRMS animated empty state library; auto-matched from title/message when omitted. */
  illustration?: MobileEmptyIllustrationName;
  appearance?: EmptyAppearance;
  accent?: EmptyAccent;
  backdrop?: EmptyBackdrop;
  compact?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useAppTheme();
  const { height: windowHeight } = useWindowDimensions();
  const resolvedName = resolveMobileEmptyIllustration({
    illustration,
    title,
    message,
  });

  const fullMinHeight = Math.max(360, Math.round(windowHeight * 0.52));

  return (
    <View
      style={[
        styles.emptyContainer,
        compact
          ? styles.emptyCompact
          : [styles.emptyFullPage, { minHeight: fullMinHeight }],
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.borderSubtle,
        },
      ]}
    >
      <View style={styles.emptyContent}>
        <AnimatedEmptyIllustration
          name={resolvedName}
          appearance={appearance}
          accent={accent}
          backdrop={backdrop}
          size={compact ? 96 : 132}
        />
        <AppText variant={compact ? 'bodySemiBold' : 'h3'} style={styles.centerText}>
          {title}
        </AppText>
        <AppText variant="caption" color={theme.textSecondary} style={[styles.centerText, styles.messageText]}>
          {message}
        </AppText>
        {actionLabel && onAction ? (
          <AppButton label={actionLabel} variant="soft" onPress={onAction} style={styles.btn} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centerCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  emptyContainer: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  emptyFullPage: {
    flex: 1,
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  emptyCompact: {
    minHeight: 220,
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  emptyContent: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  messageText: {
    maxWidth: 300,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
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
