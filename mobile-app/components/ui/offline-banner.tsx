import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { AppSymbol } from './app-symbol';
import { AppText } from './app-text';

export function OfflineBanner() {
  const theme = useAppTheme();
  const router = useRouter();
  const isOnline = useAppStore((s) => s.isOnline);
  const offlineQueue = useAppStore((s) => s.offlineQueue);

  if (isOnline && offlineQueue.length === 0) return null;

  return (
    <Pressable
      onPress={() => router.push('/offline')}
      style={[
        styles.banner,
        {
          backgroundColor: isOnline ? theme.bgInfoSoft : theme.bgWarningSoft,
          borderColor: isOnline ? theme.accentInfo : theme.warning,
        },
      ]}
    >
      <View style={styles.left}>
        {isOnline ? (
          <AppSymbol name="arrow.clockwise" size={16} color={theme.accentInfo} weight="semibold" />
        ) : (
          <AppSymbol name="icloud.slash" size={16} color={theme.warning} weight="semibold" />
        )}
        <AppText
          variant="captionSemiBold"
          color={isOnline ? theme.accentInfo : theme.warning}
          numberOfLines={1}
        >
          {isOnline
            ? `${offlineQueue.length} offline punch(es) ready to sync`
            : `Offline Mode · ${offlineQueue.length} punch(es) queued`}
        </AppText>
      </View>
      <AppText variant="micro" color={isOnline ? theme.accentInfo : theme.warning}>
        Open
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    marginHorizontal: 16,
    marginTop: 8,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
});
