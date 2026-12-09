import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EssBenefitsPanel,
  EssExpensesPanel,
  EssPayrollPanel,
} from '@/components/ess/finance-panels';
import {
  EssLifecyclePanel,
  EssPerformancePanel,
  EssRecruitmentPanel,
  EssTrainingPanel,
} from '@/components/ess/growth-panels';
import { asNum, asStr, formatCurrency, statusTone } from '@/components/ess/helpers';
import { EssLeavePanel, EssTimesheetPanel } from '@/components/ess/workforce-panels';
import {
  EssAssetsPanel,
  EssDocumentsPanel,
  EssPeoplePanel,
  EssProfileRequestsPanel,
  EssSupportPanel,
} from '@/components/ess/workspace-panels';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

const MODULE_META: Record<string, { title: string; subtitle: string }> = {
  'smart-punch': { title: 'Smart Selfie & Field Punch', subtitle: 'GPS Verification · Field Visit' },
  timesheet: { title: 'Timesheet & Regularization', subtitle: 'Logs · Regularize · WFH · Shift' },
  leave: { title: 'Leave Management', subtitle: 'Balances · Apply · Team Calendar · Comp-Off' },
  payroll: { title: 'Payroll, Salary & Tax', subtitle: 'Payslips · CTC · Tax · Form 16' },
  ewa: { title: 'Earned Wage Access (EWA)', subtitle: 'Accrued Salary & Drawdown Requests' },
  expenses: { title: 'Reimbursements & Loans', subtitle: 'Expense Claims & Salary Advances' },
  benefits: { title: 'Benefits & ESOPs', subtitle: 'Insurance Plans & Equity Grants' },
  performance: { title: 'Performance & OKRs', subtitle: 'Goals · Appraisals · Cycles' },
  training: { title: 'Training & LMS', subtitle: 'Courses · Sessions · Certificates' },
  documents: { title: 'Documents, Letters & Policies', subtitle: 'Vault · NOC · Contracts · Policies' },
  assets: { title: 'My Assets & Requests', subtitle: 'Assigned Equipment & IT Requests' },
  people: { title: 'People, News & Kudos', subtitle: 'Directory · Announcements · Holidays · Kudos' },
  support: { title: 'Helpdesk & POSH Safe Space', subtitle: 'IT/HR Tickets & Confidential ICC' },
  lifecycle: { title: 'Career & Lifecycle', subtitle: 'Awards · Trips · Warnings · Separation' },
  recruitment: { title: 'Internal Careers & Onboarding', subtitle: 'Jobs · Interviews · Onboarding' },
  'profile-requests': { title: 'Profile Change Requests', subtitle: 'Update Personal & Bank Info' },
  notifications: { title: 'Notifications Center', subtitle: 'Workspace Alerts & Updates' },
};

export default function EssModuleScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const { module } = useLocalSearchParams<{ module: string }>();
  const key = String(module || 'leave');
  const meta = MODULE_META[key] || { title: 'Employee Service', subtitle: 'Master HRMS ESS' };

  const setShiftState = useAppStore((s) => s.setShiftState);

  // EWA state
  const [ewaInput, setEwaInput] = useState('');
  const [ewaError, setEwaError] = useState<string | null>(null);

  // Smart punch state
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Acquire GPS coordinates before punching');
  const [punchError, setPunchError] = useState<string | null>(null);
  const [notifTab, setNotifTab] = useState<'general' | 'leave' | 'overtime'>('general');

  const ewaQuery = useQuery({
    queryKey: ['ess-ewa'],
    queryFn: () => hrmsApi.getMyEwa(),
    enabled: key === 'ewa',
  });

  const notificationsQuery = useQuery({
    queryKey: ['ess-notifications'],
    queryFn: () => hrmsApi.getNotifications(),
    enabled: key === 'notifications',
  });

  const ewaInfo = useMemo(() => {
    const raw = ewaQuery.data || {};
    const eligibility = (raw.eligibility as Record<string, unknown>) || raw;
    const eligibleAmount = asNum(
      eligibility.maxEligibleInr ??
        eligibility.earnedWageAccruedInr ??
        eligibility.availableAmount ??
        eligibility.eligibleAmount ??
        eligibility.accruedAmount,
      0
    );
    const isEligible =
      typeof eligibility.eligible === 'boolean' ? eligibility.eligible : eligibleAmount > 0;
    const requests = Array.isArray(raw.requests) ? (raw.requests as Record<string, unknown>[]) : [];
    return { eligibleAmount, isEligible, requests };
  }, [ewaQuery.data]);

  const ewaDrawdownMutation = useMutation({
    mutationFn: (amount: number) => hrmsApi.requestEwaDrawdown(amount),
    onSuccess: async () => {
      setEwaInput('');
      setEwaError(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-ewa'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setEwaError(err instanceof Error ? err.message : 'Unable to process EWA drawdown.');
    },
  });

  const handleAcquireGps = async () => {
    setPunchError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatus('Location permission denied');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = Number(loc.coords.latitude.toFixed(4));
      const lng = Number(loc.coords.longitude.toFixed(4));
      setCoords({ lat, lng });
      setGpsStatus(`GPS Locked: ${lat}, ${lng}`);
    } catch {
      setGpsStatus('Unable to read GPS coordinates');
    }
  };

  const smartPunchMutation = useMutation({
    mutationFn: (captureMode: 'selfie_mobile' | 'field_gps') =>
      hrmsApi.punchAttendance({
        punchType: 'check_in',
        captureMode,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      }),
    onSuccess: async (_res, captureMode) => {
      setShiftState({
        checkedIn: true,
        checkInTime: new Date().toISOString(),
        checkOutTime: null,
        mode: captureMode === 'selfie_mobile' ? 'selfie_smart' : 'field_visit',
      });
      setPunchError(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['me-attendance-records'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setPunchError(err instanceof Error ? err.message : 'Unable to record attendance punch.');
    },
  });

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: meta.title }} />
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        {key === 'timesheet' ? <EssTimesheetPanel /> : null}
        {key === 'leave' ? <EssLeavePanel /> : null}
        {key === 'payroll' ? <EssPayrollPanel /> : null}
        {key === 'expenses' ? <EssExpensesPanel /> : null}
        {key === 'benefits' ? <EssBenefitsPanel /> : null}
        {key === 'performance' ? <EssPerformancePanel /> : null}
        {key === 'training' ? <EssTrainingPanel /> : null}
        {key === 'lifecycle' ? <EssLifecyclePanel /> : null}
        {key === 'recruitment' ? <EssRecruitmentPanel /> : null}
        {key === 'documents' ? <EssDocumentsPanel /> : null}
        {key === 'assets' ? <EssAssetsPanel /> : null}
        {key === 'people' ? <EssPeoplePanel /> : null}
        {key === 'support' ? <EssSupportPanel /> : null}
        {key === 'profile-requests' ? <EssProfileRequestsPanel /> : null}

        {key === 'ewa' ? (
          ewaQuery.isLoading ? (
            <LoadingState message="Checking accrued EWA eligibility..." />
          ) : ewaQuery.isError ? (
            <ErrorState message="Unable to load EWA eligibility." onRetry={() => void ewaQuery.refetch()} />
          ) : (
            <>
              <AppCard padding={18} style={styles.card}>
                <AppBadge label="Earned Wage Access" tone="violet" />
                <AppText variant="display" color={theme.brandPrimary} tabular>
                  {formatCurrency(ewaInfo.eligibleAmount)}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {ewaInfo.isEligible
                    ? 'Available accrued wage balance eligible for drawdown'
                    : 'No accrued EWA balance eligible for drawdown right now.'}
                </AppText>
                {ewaInfo.eligibleAmount > 0 ? (
                  <View style={styles.row3}>
                    {[0.25, 0.5, 0.75].map((pct) => {
                      const amt = Math.max(100, Math.floor((ewaInfo.eligibleAmount * pct) / 100) * 100);
                      const active = ewaInput === String(amt);
                      return (
                        <Pressable
                          key={pct}
                          onPress={() => setEwaInput(String(amt))}
                          style={[
                            styles.amtChip,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionSemiBold"
                            color={active ? theme.textOnBrand : theme.textPrimary}
                            tabular
                          >
                            {formatCurrency(amt)}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
                <TextInput
                  value={ewaInput}
                  onChangeText={setEwaInput}
                  placeholder="Enter drawdown amount (INR)"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="numeric"
                  autoCapitalize="none"
                  returnKeyType="done"
                  style={[
                    styles.input,
                    { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border },
                  ]}
                />
                {ewaError ? <AppText variant="caption" color={theme.danger}>{ewaError}</AppText> : null}
                <AppButton
                  label={ewaDrawdownMutation.isPending ? 'Submitting...' : 'Request Drawdown'}
                  variant="primary"
                  loading={ewaDrawdownMutation.isPending}
                  disabled={!ewaInfo.isEligible || !(Number(ewaInput) > 0)}
                  onPress={() => ewaDrawdownMutation.mutate(Number(ewaInput))}
                />
              </AppCard>

              {ewaInfo.requests.length > 0 ? (
                <GroupedSection header="Recent Drawdown Requests">
                  {ewaInfo.requests.map((req, idx) => (
                    <GroupedRow
                      key={asStr(req.id) || String(idx)}
                      title={formatCurrency(asNum(req.requestedAmountInr ?? req.amount, 0))}
                      subtitle={asStr(req.createdAt, 'Submitted').slice(0, 10)}
                      trailing={<AppBadge label={asStr(req.status, 'PENDING').toUpperCase()} tone={statusTone(req.status)} />}
                      isLast={idx === ewaInfo.requests.length - 1}
                    />
                  ))}
                </GroupedSection>
              ) : null}
            </>
          )
        ) : null}

        {key === 'smart-punch' ? (
          <AppCard padding={18} style={styles.card}>
            <View style={styles.rowGap}>
              <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                <AppSymbol name="camera" size={20} color={theme.brandPrimary} weight="medium" />
              </View>
              <View style={styles.flex}>
                <AppText variant="cardTitle">Smart GPS & Field Verification</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {gpsStatus}
                </AppText>
              </View>
            </View>
            <AppButton
              label="Acquire Live GPS"
              variant="outline"
              onPress={() => void handleAcquireGps()}
              icon={<AppSymbol name="mappin.and.ellipse" size={16} color={theme.textPrimary} weight="medium" />}
            />
            {punchError ? <AppText variant="caption" color={theme.danger}>{punchError}</AppText> : null}
            <View style={styles.rowGap}>
              <AppButton
                label="Smart Selfie Punch"
                variant="primary"
                loading={smartPunchMutation.isPending}
                onPress={() => smartPunchMutation.mutate('selfie_mobile')}
                style={styles.flex}
              />
              <AppButton
                label="Field Visit"
                variant="info"
                loading={smartPunchMutation.isPending}
                onPress={() => smartPunchMutation.mutate('field_gps')}
                style={styles.flex}
              />
            </View>
          </AppCard>
        ) : null}

        {key === 'notifications' ? (
          <View style={styles.card}>
            <SegmentedControl
              value={notifTab}
              onChange={setNotifTab}
              options={[
                { key: 'general', label: 'General' },
                { key: 'leave', label: 'Leave' },
                { key: 'overtime', label: 'Overtime' },
              ]}
            />
            {notificationsQuery.isLoading ? (
              <LoadingState message="Loading notifications..." />
            ) : notificationsQuery.isError ? (
              <ErrorState message="Unable to load notifications." onRetry={() => void notificationsQuery.refetch()} />
            ) : (() => {
              const allNotifs = notificationsQuery.data || [];
              const filtered = allNotifs.filter((n) => {
                const hay = `${asStr(n.category)} ${asStr(n.type)} ${asStr(n.title)} ${asStr(n.body || n.message)}`.toLowerCase();
                if (notifTab === 'leave') return hay.includes('leave');
                if (notifTab === 'overtime') return hay.includes('overtime') || hay.includes('ot') || hay.includes('shift');
                return true;
              });
              if (filtered.length === 0) {
                return (
                  <EmptyState
                    title={`No ${notifTab === 'general' ? '' : notifTab.toUpperCase() + ' '}Notifications`}
                    message="Workspace alerts and approvals will appear here."
                  />
                );
              }
              return (
                <GroupedSection header={`${notifTab.toUpperCase()} NOTIFICATIONS (${filtered.length})`}>
                  {filtered.map((n, idx) => (
                    <GroupedRow
                      key={asStr(n.id) || String(idx)}
                      title={asStr(n.title, 'Notification')}
                      subtitle={asStr(n.body || n.message, 'Workspace update')}
                      leading={
                        <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                          <AppSymbol name="bell" size={18} color={theme.brandPrimary} weight="medium" />
                        </View>
                      }
                      isLast={idx === filtered.length - 1}
                    />
                  ))}
                </GroupedSection>
              );
            })()}
          </View>
        ) : null}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32, gap: 12 },
  card: { gap: 12 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row3: { flexDirection: 'row', gap: 8 },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  amtChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  input: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
});
