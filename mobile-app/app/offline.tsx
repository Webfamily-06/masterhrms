import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import NetInfo from '@react-native-community/netinfo';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { SpringPressable } from '@/components/ui/motion-primitives';
import { CompassOtterStage } from '@/components/ui/compass-otter-error-view';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { appQueryClient } from '@/services/query-client';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { reconcileOfflinePunchSyncWithCurrentQueue } from '@/utils/offline-punch-queue';

export default function OfflineScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const offlineQueue = useAppStore((s) => s.offlineQueue);
  const queueOfflinePunch = useAppStore((s) => s.queueOfflinePunch);
  const setOfflineQueue = useAppStore((s) => s.setOfflineQueue);
  const setOnline = useAppStore((s) => s.setOnline);
  const shiftState = useAppStore((s) => s.shiftState);
  const setShiftState = useAppStore((s) => s.setShiftState);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const handleRecordOfflinePunch = async () => {
    const nextType = shiftState.checkedIn ? 'check_out' : 'check_in';
    const nowIso = new Date().toISOString();

    let latitude: number | null = null;
    let longitude: number | null = null;
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
      }
    } catch {
      latitude = null;
      longitude = null;
    }

    await queueOfflinePunch({
      offlineClientUuid: Crypto.randomUUID(),
      punchType: nextType,
      captureMode: 'offline_sync',
      punchTime: nowIso,
      latitude,
      longitude,
      note: 'Recorded offline on device',
    });
    setShiftState({
      checkedIn: nextType === 'check_in',
      checkInTime: nextType === 'check_in' ? nowIso : shiftState.checkInTime,
      checkOutTime: nextType === 'check_out' ? nowIso : shiftState.checkOutTime,
    });
    setStatusMsg(
      `Offline ${nextType === 'check_in' ? 'Check-In' : 'Check-Out'} buffered locally. It will sync on reconnect.`
    );
  };

  const handleRetryConnection = async () => {
    setSyncing(true);
    setStatusMsg(null);
    try {
      const state = await NetInfo.fetch();
      const online = state.isConnected !== false;
      setOnline(online);
      if (online) {
        const snapshotQueue = useAppStore.getState().offlineQueue;
        if (snapshotQueue.length > 0) {
          const v2Result = await hrmsApi.syncOfflinePunchesV2(snapshotQueue);
          const reconciled = reconcileOfflinePunchSyncWithCurrentQueue(
            useAppStore.getState().offlineQueue,
            snapshotQueue,
            v2Result
          );
          await setOfflineQueue(reconciled.remainingQueue);
          await Promise.all([
            appQueryClient.invalidateQueries({ queryKey: ['me-attendance-records'] }),
            appQueryClient.invalidateQueries({ queryKey: ['me-attendance-status'] }),
            appQueryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
          ]);
          if (reconciled.remainingQueue.length > 0) {
            setStatusMsg(
              `${reconciled.syncedUuids.length + reconciled.duplicateUuids.length} punch(es) synced. ${reconciled.remainingQueue.length} pending retry.`
            );
            return;
          }
        }
        router.replace('/(tabs)/home');
      } else {
        setStatusMsg('Still offline. Your queued punches remain safely stored.');
      }
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to sync offline queue right now.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Offline Sync Dashboard' }} />

      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll}>
        <View style={[styles.topStrip, { backgroundColor: theme.bgWarningSoft }]}>
          <AppSymbol name="icloud.slash" size={16} color={theme.warning} weight="medium" />
          <AppText variant="captionSemiBold" color={theme.warning}>
            Offline Sync Dashboard · Local Punch Buffer
          </AppText>
        </View>
        <View style={styles.otterCard}>
          <CompassOtterStage code="OFF" height={210} />
        </View>
        <View style={styles.hero}>
          <AppText variant="h1" style={styles.centerText}>
            You&apos;re Sailing Offline
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.centerText}>
            Buffer attendance punches locally with GPS & view your Digital Employee ID anytime.
          </AppText>
        </View>

        {statusMsg ? (
          <View
            style={[
              styles.noticeBox,
              { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo },
            ]}
          >
            <AppText variant="captionSemiBold" color={theme.accentInfo} selectable>
              {statusMsg}
            </AppText>
          </View>
        ) : null}

        <View
          style={[
            styles.queueCard,
            { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo },
          ]}
        >
          <View style={[styles.qBadge, { backgroundColor: theme.accentInfo }]}>
            <AppText variant="h3" color={theme.textOnBrand} tabular>
              {offlineQueue.length}
            </AppText>
          </View>
          <View style={styles.qCopy}>
            <AppText variant="bodySemiBold">
              {offlineQueue.length} Offline Punch(es) Queued
            </AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Syncs automatically when your network connection is restored
            </AppText>
          </View>
        </View>

        <AppCard padding={14} style={styles.actionCard}>
          <View style={styles.rowItem}>
            <MasterHrmsAssetIcon
              name="time"
              size={24}
              containerSize={42}
              backgroundColor={theme.bgBrandSoft}
              radius={Radius.md}
            />
            <View style={styles.rowText}>
              <AppText variant="bodySemiBold">Offline Attendance Punch</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                UUID + device GPS timestamp buffered locally
              </AppText>
            </View>
            <AppBadge label={shiftState.checkedIn ? 'IN' : 'READY'} tone="brand" />
          </View>
          <AppButton
            label={shiftState.checkedIn ? 'Record Offline Check-Out' : 'Record Offline Check-In'}
            variant="soft"
            onPress={() => void handleRecordOfflinePunch()}
          />
        </AppCard>

        <SpringPressable onPress={() => router.push('/sheets/qr-badge')} pressScale={0.97}>
          <AppCard padding={14} style={styles.rowItem}>
            <MasterHrmsAssetIcon
              name="profile"
              size={24}
              containerSize={42}
              backgroundColor={theme.bgInfoSoft}
              radius={Radius.md}
            />
            <View style={styles.rowText}>
              <AppText variant="bodySemiBold">Digital Employee ID Card</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Tap to open verified QR ID badge offline
              </AppText>
            </View>
            <AppSymbol name="chevron.right" size={15} color={theme.textMuted} weight="semibold" />
          </AppCard>
        </SpringPressable>

        <AppCard padding={14} style={styles.rowItem}>
          <MasterHrmsAssetIcon
            name="mobile_security_lock"
            size={24}
            containerSize={42}
            backgroundColor={theme.bgSuccessSoft}
            radius={Radius.md}
          />
          <View style={styles.rowText}>
            <AppText variant="bodySemiBold">Cached Workspace Session</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Encrypted SecureStore queue syncs automatically when online
            </AppText>
          </View>
        </AppCard>

        <AppButton
          label="Retry Connection & Sync"
          variant="primary"
          loading={syncing}
          onPress={() => void handleRetryConnection()}
          icon={<AppSymbol name="arrow.clockwise" size={18} color={theme.textOnBrand} weight="medium" />}
        />
      </ScrollView>
      <LiquidGlassBackdrop />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingBottom: 32,
    gap: 14,
  },
  otterCard: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EAD5A6',
  },
  hero: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  offBox: {
    width: 72,
    height: 72,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: { textAlign: 'center' },
  noticeBox: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  queueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1.2,
  },
  qBadge: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qCopy: { flex: 1, gap: 2 },
  actionCard: { gap: 12 },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
});
