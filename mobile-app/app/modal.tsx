import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { useAppTheme } from '@/hooks/use-app-theme';

export default function ModalScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  return (
    <View
      style={[
        styles.container,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: 'Workspace Info' }} />
      <HeaderToolbar
        placement="left"
        items={[
          { key: 'close', icon: 'xmark', accessibilityLabel: 'Close', onPress: () => router.back() },
        ]}
      />
      <AppText variant="h2">Workspace Info</AppText>
      <AppText variant="body" color={theme.textSecondary} style={styles.center}>
        Master HRMS Employee Mobile App v2.0 · Expo SDK 58
      </AppText>
      {Platform.OS === 'web' ? (
        <AppButton label="Close" variant="primary" onPress={() => router.back()} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  center: {
    textAlign: 'center',
  },
});
