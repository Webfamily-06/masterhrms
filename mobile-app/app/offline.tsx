import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import NetInfo from '@react-native-community/netinfo';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CloudOff, CreditCard, FileText, Fingerprint, RefreshCw } from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { ScreenHeader } from '@/components/ui/screen-header';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

export default function OfflineScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const offlineQueue = useAppStore((s) => s.offlineQueue);
  const queueOfflinePunch = useAppStore((s) => s.queueOfflinePunch);
  const clearOfflineQueue = useAppStore((s) => s.clearOfflineQueue);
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
        if (offlineQueue.length > 0) {
          await hrmsApi.syncOfflinePunches(offlineQueue);
          await clearOfflineQueue();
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
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <View style={[styles.topStrip, { backgroundColor: theme.bgWarningSoft }]}>
        <CloudOff size={16} color={theme.warning} />
        <AppText variant="captionSemiBold" color={theme.warning}>
          Offline Mode · Local Punch Buffer
        </AppText>
      </View>

      <ScreenHeader title="Offline Workspace" subtitle="Local Buffer & Saved Access" />

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <View
            style={[
              styles.offBox,
              { backgroundColor: theme.bgSurface, borderColor: theme.warning },
            ]}
          >
            <CloudOff size={34} color={theme.warning} />
          </View>
          <AppText variant="h1" style={styles.centerText}>
            You&apos;re Offline
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.centerText}>
            You can still buffer attendance punches locally and view your Digital Employee ID.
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
            <AppText variant="h3" color="#FFFFFF" tabular>
              {offlineQueue.length}
            </AppText>
          </View>
          <View style={styles.qCopy}>
            <AppText variant="bodySemiBold">
              {offlineQueue.length} Offline Punch(es) Queued
            </AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Syncs via /api/v1/me/smart-attendance/offline-sync
            </AppText>
          </View>
        </View>

        <AppCard padding={14} style={styles.actionCard}>
          <View style={styles.rowItem}>
            <View style={[styles.rowIcon, { backgroundColor: theme.bgBrandSoft }]}>
              <Fingerprint size={20} color={theme.brandPrimary} />
            </View>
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

        <AppCard padding={14} style={styles.rowItem}>
          <View style={[styles.rowIcon, { backgroundColor: theme.bgInfoSoft }]}>
            <CreditCard size={20} color={theme.accentInfo} />
          </View>
          <View style={styles.rowText}>
            <AppText variant="bodySemiBold">Digital Employee ID Card</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Available in Profile tab from SecureStore
            </AppText>
          </View>
        </AppCard>

        <AppCard padding={14} style={styles.rowItem}>
          <View style={[styles.rowIcon, { backgroundColor: theme.bgSuccessSoft }]}>
            <FileText size={20} color={theme.success} />
          </View>
          <View style={styles.rowText}>
            <AppText variant="bodySemiBold">Cached Workspace Session</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Re-syncs automatically when online
            </AppText>
          </View>
        </AppCard>

        <AppButton
          label="Retry Connection & Sync"
          variant="primary"
          loading={syncing}
          onPress={() => void handleRetryConnection()}
          icon={<RefreshCw size={18} color="#FFFFFF" />}
        />
      </ScrollView>
    </SafeAreaView>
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
  hero: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  offBox: {
    width: 72,
    height: 72,
    borderRadius: Radius.xl,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: { textAlign: 'center' },
  noticeBox: {
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  queueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: 1.2,
  },
  qBadge: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
});
