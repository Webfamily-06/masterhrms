import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as Location from 'expo-location';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { getOrCreateStableDeviceUid } from '@/services/storage';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { asNum, asStr, formatCurrency, formatShortDate, statusTone } from './helpers';

type FieldTab = 'tasks' | 'routes' | 'collections' | 'targets';

export function EssFieldOpsPanel({ initialTab }: { initialTab?: string } = {}) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const resolvedTab: FieldTab =
    initialTab === 'routes' || initialTab === 'collections' || initialTab === 'targets'
      ? initialTab
      : 'tasks';

  const [tab, setTab] = useState<FieldTab>(resolvedTab);
  const [banner, setBanner] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  // Payment Collection form
  const [clientName, setClientName] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<'upi' | 'cash' | 'cheque' | 'bank_transfer'>('upi');
  const [referenceNo, setReferenceNo] = useState('');

  const tasksQuery = useQuery({
    queryKey: ['ess-field-tasks'],
    queryFn: () => hrmsApi.getFieldTasks(),
    enabled: tab === 'tasks',
  });

  const routesQuery = useQuery({
    queryKey: ['ess-journey-plans'],
    queryFn: () => hrmsApi.getJourneyPlans(),
    enabled: tab === 'routes',
  });

  const collectionsQuery = useQuery({
    queryKey: ['ess-field-collections'],
    queryFn: () => hrmsApi.getFieldCollections(),
    enabled: tab === 'collections',
  });

  const targetsQuery = useQuery({
    queryKey: ['ess-sales-targets'],
    queryFn: () => hrmsApi.getSalesTargets(),
    enabled: tab === 'targets',
  });

  const taskStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'in_progress' | 'completed' }) =>
      hrmsApi.updateFieldTaskStatus(id, status),
    onSuccess: async () => {
      void notifySuccess();
      setBanner({ tone: 'success', text: 'Field task status updated.' });
      await queryClient.invalidateQueries({ queryKey: ['ess-field-tasks'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({ tone: 'danger', text: err instanceof Error ? err.message : 'Unable to update task.' });
    },
  });

  const recordCollectionMutation = useMutation({
    mutationFn: () =>
      hrmsApi.recordFieldCollection({
        clientName: clientName.trim(),
        amount: Number(amount),
        paymentMode,
        referenceNo: referenceNo.trim() || undefined,
      }),
    onSuccess: async () => {
      void notifySuccess();
      setClientName('');
      setAmount('');
      setReferenceNo('');
      setBanner({ tone: 'success', text: 'Collection recorded and submitted for finance verification.' });
      await queryClient.invalidateQueries({ queryKey: ['ess-field-collections'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({ tone: 'danger', text: err instanceof Error ? err.message : 'Failed to record collection.' });
    },
  });

  const sosMutation = useMutation({
    mutationFn: async () => {
      let latitude: number | null = null;
      let longitude: number | null = null;
      try {
        if (Platform.OS !== 'web') {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (perm.status === 'granted') {
            const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            latitude = loc.coords.latitude;
            longitude = loc.coords.longitude;
          }
        }
      } catch {
        // Trigger SOS immediately even if GPS is unavailable
      }
      return hrmsApi.triggerSosAlert({
        latitude,
        longitude,
        message: 'Emergency SOS triggered from MasterHRMS Mobile App',
      });
    },
    onSuccess: () => {
      void notifySuccess();
      setBanner({ tone: 'success', text: 'Emergency SOS broadcasted to HQ Command Center.' });
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({ tone: 'danger', text: err instanceof Error ? err.message : 'Unable to send SOS alert.' });
    },
  });

  const bindDeviceMutation = useMutation({
    mutationFn: async () => {
      const deviceUid = await getOrCreateStableDeviceUid();
      return hrmsApi.registerEmployeeDevice({
        deviceUid,
        deviceName: Platform.OS === 'ios' ? 'iPhone' : Platform.OS === 'android' ? 'Android Handset' : 'Web Client',
        platform: Platform.OS,
        osVersion: String(Platform.Version),
        appVersion: '2.0.6',
      });
    },
    onSuccess: () => {
      void notifySuccess();
      setBanner({ tone: 'success', text: 'Device UID registered with workspace security.' });
    },
    onError: (err: unknown) => {
      void notifyError();
      setBanner({ tone: 'danger', text: err instanceof Error ? err.message : 'Device registration failed.' });
    },
  });

  return (
    <View style={styles.stack}>
      {banner ? (
        <AppCard
          style={[
            styles.bannerCard,
            {
              backgroundColor: banner.tone === 'success' ? theme.bgSuccessSoft : theme.bgDangerSoft,
              borderColor: banner.tone === 'success' ? theme.success : theme.danger,
            },
          ]}
        >
          <View style={styles.bannerRow}>
            <AppSymbol
              name={banner.tone === 'success' ? 'checkmark.circle.fill' : 'exclamationmark.triangle'}
              size={18}
              color={banner.tone === 'success' ? theme.success : theme.danger}
            />
            <AppText variant="caption" color={banner.tone === 'success' ? theme.success : theme.danger} style={styles.flex1}>
              {banner.text}
            </AppText>
          </View>
        </AppCard>
      ) : null}

      {/* Quick Safety & Device UID Bar */}
      <AppCard style={styles.actionCard}>
        <View style={styles.safetyRow}>
          <View style={styles.flex1}>
            <AppText variant="bodySemiBold">Field Safety &amp; Device Binding</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Broadcast emergency SOS with GPS or verify device UID
            </AppText>
          </View>
          <View style={styles.safetyBtns}>
            <Pressable
              onPress={() => {
                impactLight();
                bindDeviceMutation.mutate();
              }}
              style={({ pressed }) => [
                styles.pillBtn,
                { backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgInfoSoft },
              ]}
            >
              <AppSymbol name="shield.checkmark" size={14} color={theme.accentInfo} />
              <AppText variant="micro" color={theme.accentInfo}>
                Bind UID
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => {
                impactLight();
                sosMutation.mutate();
              }}
              style={({ pressed }) => [
                styles.pillBtn,
                { backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgDangerSoft },
              ]}
            >
              <AppSymbol name="shield.alert" size={14} color={theme.danger} />
              <AppText variant="micro" color={theme.danger}>
                {sosMutation.isPending ? 'Sending...' : 'SOS Alert'}
              </AppText>
            </Pressable>
          </View>
        </View>
      </AppCard>

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'tasks', label: 'Tasks' },
          { key: 'routes', label: 'Routes' },
          { key: 'collections', label: 'Collect' },
          { key: 'targets', label: 'Targets' },
        ]}
      />

      <SwipeTabView
        tabs={['tasks', 'routes', 'collections', 'targets'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
        {tab === 'tasks' ? (
          tasksQuery.isLoading ? (
            <ApprovalCardSkeleton count={3} />
          ) : tasksQuery.isError ? (
            <ErrorState message="Unable to load field tasks." onRetry={() => void tasksQuery.refetch()} />
          ) : (tasksQuery.data || []).length === 0 ? (
            <EmptyState
              illustration="assignments"
              title="No Field Tasks Assigned"
              message="Location-tagged tasks dispatched by your manager will appear here."
            />
          ) : (
            <GroupedSection header="Assigned Field Tasks">
              {(tasksQuery.data || []).map((t, idx) => {
                const id = asStr(t.id);
                const status = asStr(t.status, 'new').toLowerCase();
                return (
                  <GroupedRow
                    key={id || String(idx)}
                    title={asStr(t.title, 'Field Task')}
                    subtitle={`${asStr(t.clientName, 'General Site')} · Priority: ${asStr(t.priority, 'medium')}`}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                        <AppSymbol name="checklist" size={18} color={theme.brandPrimary} />
                      </View>
                    }
                    trailing={
                      <View style={styles.trailingRow}>
                        <AppBadge label={status.replace('_', ' ')} tone={statusTone(status)} />
                        {status === 'new' && id ? (
                          <Pressable
                            onPress={() => taskStatusMutation.mutate({ id, status: 'in_progress' })}
                            style={[styles.miniBtn, { backgroundColor: theme.bgInfoSoft }]}
                          >
                            <AppText variant="micro" color={theme.accentInfo}>
                              Start
                            </AppText>
                          </Pressable>
                        ) : null}
                        {status === 'in_progress' && id ? (
                          <Pressable
                            onPress={() => taskStatusMutation.mutate({ id, status: 'completed' })}
                            style={[styles.miniBtn, { backgroundColor: theme.bgSuccessSoft }]}
                          >
                            <AppText variant="micro" color={theme.success}>
                              Done
                            </AppText>
                          </Pressable>
                        ) : null}
                      </View>
                    }
                    isLast={idx === (tasksQuery.data || []).length - 1}
                  />
                );
              })}
            </GroupedSection>
          )
        ) : null}

        {tab === 'routes' ? (
          routesQuery.isLoading ? (
            <ApprovalCardSkeleton count={3} />
          ) : routesQuery.isError ? (
            <ErrorState message="Unable to load journey plans." onRetry={() => void routesQuery.refetch()} />
          ) : (routesQuery.data || []).length === 0 ? (
            <EmptyState
              illustration="pipelines"
              title="No Journey Plans Scheduled"
              message="Your daily sales beat routes and scheduled client stops will appear here."
            />
          ) : (
            <GroupedSection header="Beat Routes & Journey Plans">
              {(routesQuery.data || []).map((plan, idx) => {
                const stops = Array.isArray(plan.stopsJson) ? (plan.stopsJson as Record<string, unknown>[]) : [];
                const stopNames = stops.map((s) => asStr(s.name)).filter(Boolean).join(' -> ');
                return (
                  <GroupedRow
                    key={asStr(plan.id) || String(idx)}
                    title={asStr(plan.title, 'Journey Plan')}
                    subtitle={stopNames || `${stops.length} stop(s) scheduled`}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                        <AppSymbol name="map.fill" size={18} color={theme.accentInfo} />
                      </View>
                    }
                    trailing={<AppBadge label={formatShortDate(asStr(plan.planDate))} tone="info" />}
                    isLast={idx === (routesQuery.data || []).length - 1}
                  />
                );
              })}
            </GroupedSection>
          )
        ) : null}

        {tab === 'collections' ? (
          <View style={styles.stack}>
            <AppCard style={styles.formCard}>
              <AppText variant="bodySemiBold">Record Field Payment Collection</AppText>
              <TextInput
                value={clientName}
                onChangeText={setClientName}
                placeholder="Client / Customer Name"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="words"
                returnKeyType="next"
                style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
              />
              <View style={styles.rowGap}>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  placeholder="Amount (INR)"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="numeric"
                  returnKeyType="next"
                  style={[styles.input, styles.flex1, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
                />
                <TextInput
                  value={referenceNo}
                  onChangeText={setReferenceNo}
                  placeholder="UTR / Receipt #"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="characters"
                  returnKeyType="done"
                  style={[styles.input, styles.flex1, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
                />
              </View>
              <SegmentedControl
                value={paymentMode}
                onChange={setPaymentMode}
                options={[
                  { key: 'upi', label: 'UPI' },
                  { key: 'cash', label: 'Cash' },
                  { key: 'cheque', label: 'Cheque' },
                  { key: 'bank_transfer', label: 'Bank' },
                ]}
              />
              <AppButton
                label={recordCollectionMutation.isPending ? 'Recording...' : 'Record Collection'}
                disabled={!clientName.trim() || !(Number(amount) > 0) || recordCollectionMutation.isPending}
                onPress={() => recordCollectionMutation.mutate()}
              />
            </AppCard>

            {collectionsQuery.isLoading ? (
              <ApprovalCardSkeleton count={2} />
            ) : (collectionsQuery.data || []).length === 0 ? (
              <EmptyState
                illustration="wallet"
                title="No Collections Logged"
                message="Verified collections automatically sync to MasterHRMS Accounting."
              />
            ) : (
              <GroupedSection header="Recent Field Collections">
                {(collectionsQuery.data || []).map((col, idx) => (
                  <GroupedRow
                    key={asStr(col.id) || String(idx)}
                    title={asStr(col.clientName, 'Client Payment')}
                    subtitle={`${asStr(col.paymentMode, 'upi').toUpperCase()} ${asStr(col.referenceNo) ? `· ${asStr(col.referenceNo)}` : ''}`}
                    trailing={
                      <View style={styles.trailingCol}>
                        <AppText variant="bodySemiBold">{formatCurrency(asNum(col.amount, 0))}</AppText>
                        <AppBadge label={asStr(col.status, 'pending')} tone={statusTone(asStr(col.status, 'pending'))} />
                      </View>
                    }
                    isLast={idx === (collectionsQuery.data || []).length - 1}
                  />
                ))}
              </GroupedSection>
            )}
          </View>
        ) : null}

        {tab === 'targets' ? (
          targetsQuery.isLoading ? (
            <ApprovalCardSkeleton count={3} />
          ) : targetsQuery.isError ? (
            <ErrorState message="Unable to load sales targets." onRetry={() => void targetsQuery.refetch()} />
          ) : (targetsQuery.data || []).length === 0 ? (
            <EmptyState
              illustration="achievements"
              title="No Sales Targets Assigned"
              message="Your monthly revenue, order, visit, and collection quotas will appear here."
            />
          ) : (
            <GroupedSection header="Sales Targets & Achievement">
              {(targetsQuery.data || []).map((tgt, idx) => {
                const pct = Math.min(100, Math.max(0, asNum(tgt.achievementPct, 0)));
                const targetType = asStr(tgt.targetType, 'revenue');
                const isMoney = targetType === 'revenue' || targetType === 'collections';
                const subtitle = isMoney
                  ? `${formatCurrency(asNum(tgt.achievedValue, 0))} / ${formatCurrency(asNum(tgt.targetValue, 0))} · ${asStr(tgt.periodLabel)}`
                  : `${asNum(tgt.achievedValue, 0)} / ${asNum(tgt.targetValue, 0)} ${targetType} · ${asStr(tgt.periodLabel)}`;
                return (
                  <GroupedRow
                    key={asStr(tgt.id) || String(idx)}
                    title={`${targetType.toUpperCase()} Quota`}
                    subtitle={subtitle}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgSuccessSoft }]}>
                        <AppSymbol name="target" size={18} color={theme.success} />
                      </View>
                    }
                    trailing={<AppBadge label={`${pct}%`} tone={pct >= 100 ? 'success' : 'brand'} />}
                    isLast={idx === (targetsQuery.data || []).length - 1}
                  />
                );
              })}
            </GroupedSection>
          )
        ) : null}
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  flex1: { flex: 1 },
  bannerCard: { padding: 12, borderRadius: Radius.lg, borderCurve: 'continuous', borderWidth: 1 },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionCard: { padding: 14, borderRadius: Radius.lg, borderCurve: 'continuous' },
  safetyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  safetyBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trailingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trailingCol: { alignItems: 'flex-end', gap: 4 },
  miniBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.sm, borderCurve: 'continuous' },
  formCard: { padding: 14, gap: 10, borderRadius: Radius.lg, borderCurve: 'continuous' },
  rowGap: { flexDirection: 'row', gap: 10 },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    fontSize: 16,
  },
});
