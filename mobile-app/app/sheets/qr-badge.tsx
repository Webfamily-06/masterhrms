import React from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

export default function QrBadgeSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);

  const fullName = user?.fullName || user?.email || 'Employee';

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: 'Employee Digital Badge' }} />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'close',
            icon: 'xmark',
            accessibilityLabel: 'Close badge',
            onPress: () => router.back(),
          },
        ]}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <View style={[styles.iconWrap, { backgroundColor: theme.bgBrandSoft }]}>
          <AppSymbol name="shield.checkmark" size={32} color={theme.brandPrimary} weight="semibold" filled />
        </View>
        <AppText variant="h2" style={styles.center}>
          {fullName}
        </AppText>
        <AppText variant="caption" color={theme.textSecondary} selectable style={styles.center}>
          {user?.employeeCode || user?.email || 'Employee'} · {tenant.name}
        </AppText>

        <View
          style={[
            styles.qrBox,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          <AppSymbol name="qrcode" size={120} color={theme.textPrimary} weight="regular" />
        </View>

        {Platform.OS === 'web' ? (
          <AppButton
            label="Done"
            variant="primary"
            onPress={() => router.back()}
            style={styles.doneBtn}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  qrBox: {
    width: 196,
    height: 196,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  doneBtn: {
    width: '100%',
    marginTop: 6,
  },
});
