import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { asNum, asStr, employeeDisplayName, formatShortDate, statusTone, todayIsoDate } from './helpers';

export function EssTimesheetPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'logs' | 'regularizations' | 'requests' | 'policies'>('logs');

  // Regularization form
  const [regDate, setRegDate] = useState(todayIsoDate);
  const [regIn, setRegIn] = useState('09:30');
  const [regOut, setRegOut] = useState('18:30');
  const [regReason, setRegReason] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  // WFH / OT / Shift Swap form
  const [reqType, setReqType] = useState<'WFH' | 'OVERTIME' | 'SHIFT_SWAP'>('WFH');
  const [reqDate, setReqDate] = useState(todayIsoDate);
  const [reqHours, setReqHours] = useState('2');
  const [reqReason, setReqReason] = useState('');
  const [reqError, setReqError] = useState<string | null>(null);

  const logsQuery = useQuery({
    queryKey: ['ess-timesheet'],
    queryFn: () => hrmsApi.getAttendanceRecords(),
    enabled: tab === 'logs',
  });

  const regQuery = useQuery({
    queryKey: ['ess-regularizations'],
    queryFn: () => hrmsApi.getMyRegularizations(),
    enabled: tab === 'regularizations',
  });

  const reqQuery = useQuery({
    queryKey: ['ess-attendance-requests'],
    queryFn: () => hrmsApi.getMyAttendanceRequests(),
    enabled: tab === 'requests',
  });

  const shiftsQuery = useQuery({
    queryKey: ['ess-shifts'],
    queryFn: () => hrmsApi.getMyShifts(),
    enabled: tab === 'policies',
  });

  const policiesQuery = useQuery({
    queryKey: ['ess-attendance-policies'],
    queryFn: () => hrmsApi.getMyAttendancePolicies(),
    enabled: tab === 'policies',
  });

  const createRegMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyRegularization({
        attendanceDate: regDate.trim(),
        proposedIn: regIn.trim() || undefined,
        proposedOut: regOut.trim() || undefined,
        reason: regReason.trim(),
      }),
    onSuccess: async () => {
      setRegReason('');
      setRegError(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-regularizations'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setRegError(err instanceof Error ? err.message : 'Unable to submit regularization.');
    },
  });

  const createReqMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyAttendanceRequest({
        type: reqType,
        date: reqDate.trim(),
        fromDate: reqDate.trim(),
        toDate: reqDate.trim(),
        hours: reqType === 'OVERTIME' ? Number(reqHours) || 1 : undefined,
        reason: reqReason.trim(),
      }),
    onSuccess: async () => {
      setReqReason('');
      setReqError(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-attendance-requests'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setReqError(err instanceof Error ? err.message : 'Unable to submit attendance request.');
    },
  });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'logs', label: 'Daily Logs' },
          { key: 'regularizations', label: 'Regularize' },
          { key: 'requests', label: 'WFH & OT' },
          { key: 'policies', label: 'Shift & Policy' },
        ]}
      />

      {tab === 'logs' ? (
        logsQuery.isLoading ? (
          <LoadingState message="Loading attendance logs..." />
        ) : logsQuery.isError ? (
          <ErrorState message="Unable to load attendance records." onRetry={() => void logsQuery.refetch()} />
        ) : (logsQuery.data || []).length === 0 ? (
          <EmptyState title="No Attendance Records" message="Clock in from Attendance to record your first log." />
        ) : (
          <GroupedSection header="Recent Attendance Logs">
            {(logsQuery.data || []).map((rec, idx) => {
              const dt = formatShortDate(rec.date || rec.attendanceDate, 'Log');
              const st = asStr(rec.status, 'PRESENT').toUpperCase();
              const hrs = rec.workHours ? `${asNum(rec.workHours).toFixed(1)}h` : asStr(rec.checkInTime || rec.checkIn, 'Recorded');
              return (
                <GroupedRow
                  key={asStr(rec.id) || String(idx)}
                  title={dt}
                  subtitle={hrs}
                  leading={
                    <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                      <AppSymbol name="clock" size={18} color={theme.accentInfo} weight="medium" />
                    </View>
                  }
                  trailing={<AppBadge label={st} tone={statusTone(st)} />}
                  isLast={idx === (logsQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'regularizations' ? (
        <>
          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">Request Attendance Regularization</AppText>
            <TextInput
              value={regDate}
              onChangeText={setRegDate}
              placeholder="Date (YYYY-MM-DD)"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <View style={styles.rowGap}>
              <TextInput
                value={regIn}
                onChangeText={setRegIn}
                placeholder="In (09:30)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numbers-and-punctuation"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={regOut}
                onChangeText={setRegOut}
                placeholder="Out (18:30)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numbers-and-punctuation"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
            <TextInput
              value={regReason}
              onChangeText={setRegReason}
              placeholder="Reason for missed punch or correction..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {regError ? (
              <AppText variant="caption" color={theme.danger}>
                {regError}
              </AppText>
            ) : null}
            <AppButton
              label={createRegMutation.isPending ? 'Submitting...' : 'Submit Regularization'}
              variant="primary"
              loading={createRegMutation.isPending}
              disabled={!regDate.trim() || !regReason.trim()}
              onPress={() => createRegMutation.mutate()}
            />
          </AppCard>

          {regQuery.isLoading ? (
            <LoadingState message="Loading regularizations..." />
          ) : (regQuery.data || []).length === 0 ? (
            <EmptyState title="No Regularization Requests" message="Your missed-punch corrections will appear here." />
          ) : (
            <GroupedSection header="My Regularization History">
              {(regQuery.data || []).map((item, idx) => {
                const st = asStr(item.status, 'PENDING').toUpperCase();
                return (
                  <GroupedRow
                    key={asStr(item.id) || String(idx)}
                    title={formatShortDate(item.attendanceDate || item.date)}
                    subtitle={asStr(item.reason, 'Attendance adjustment')}
                    trailing={<AppBadge label={st} tone={statusTone(st)} />}
                    isLast={idx === (regQuery.data || []).length - 1}
                  />
                );
              })}
            </GroupedSection>
          )}
        </>
      ) : null}

      {tab === 'requests' ? (
        <>
          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">WFH, Overtime & Shift Swap</AppText>
            <SegmentedControl
              value={reqType}
              onChange={setReqType}
              options={[
                { key: 'WFH', label: 'WFH' },
                { key: 'OVERTIME', label: 'Overtime' },
                { key: 'SHIFT_SWAP', label: 'Shift Swap' },
              ]}
            />
            <View style={styles.rowGap}>
              <TextInput
                value={reqDate}
                onChangeText={setReqDate}
                placeholder="Date (YYYY-MM-DD)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numbers-and-punctuation"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              {reqType === 'OVERTIME' ? (
                <TextInput
                  value={reqHours}
                  onChangeText={setReqHours}
                  placeholder="Hours"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="decimal-pad"
                  autoCapitalize="none"
                  returnKeyType="next"
                  style={[styles.input, { width: 92, backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
              ) : null}
            </View>
            <TextInput
              value={reqReason}
              onChangeText={setReqReason}
              placeholder="Reason or shift preference..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {reqError ? (
              <AppText variant="caption" color={theme.danger}>
                {reqError}
              </AppText>
            ) : null}
            <AppButton
              label={createReqMutation.isPending ? 'Submitting...' : `Submit ${reqType.replace('_', ' ')} Request`}
              variant="primary"
              loading={createReqMutation.isPending}
              disabled={!reqDate.trim() || !reqReason.trim()}
              onPress={() => createReqMutation.mutate()}
            />
          </AppCard>

          {reqQuery.isLoading ? (
            <LoadingState message="Loading WFH & overtime requests..." />
          ) : (reqQuery.data || []).length === 0 ? (
            <EmptyState title="No Attendance Requests" message="Submit a WFH, overtime, or shift swap request above." />
          ) : (
            <GroupedSection header="Submitted Requests">
              {(reqQuery.data || []).map((item, idx) => {
                const st = asStr(item.status, 'PENDING').toUpperCase();
                const cat = asStr(item.requestCategory || item.type, 'REQUEST').toUpperCase();
                return (
                  <GroupedRow
                    key={asStr(item.id) || String(idx)}
                    title={`${cat} · ${formatShortDate(item.date || item.fromDate || item.startDate)}`}
                    subtitle={asStr(item.reason, 'Attendance request')}
                    trailing={<AppBadge label={st} tone={statusTone(st)} />}
                    isLast={idx === (reqQuery.data || []).length - 1}
                  />
                );
              })}
            </GroupedSection>
          )}
        </>
      ) : null}

      {tab === 'policies' ? (
        shiftsQuery.isLoading || policiesQuery.isLoading ? (
          <LoadingState message="Loading shift & attendance policies..." />
        ) : (
          <>
            <AppCard padding={16} style={styles.formCard}>
              <AppText variant="cardTitle">Assigned Shift</AppText>
              <AppText variant="bodySemiBold" color={theme.brandPrimary}>
                {asStr((shiftsQuery.data?.currentShift as Record<string, unknown> | undefined)?.name) ||
                  asStr(shiftsQuery.data?.shiftName, 'Standard General Shift')}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {asStr((shiftsQuery.data?.currentShift as Record<string, unknown> | undefined)?.startTime, '09:30')} –{' '}
                {asStr((shiftsQuery.data?.currentShift as Record<string, unknown> | undefined)?.endTime, '18:30')}
              </AppText>
            </AppCard>

            {(policiesQuery.data || []).length === 0 ? (
              <EmptyState title="Standard Attendance Policy" message="Company attendance rules apply to your shift." />
            ) : (
              <GroupedSection header="Attendance Policies">
                {(policiesQuery.data || []).map((pol, idx) => (
                  <GroupedRow
                    key={asStr(pol.id) || String(idx)}
                    title={asStr(pol.name || pol.title, 'Attendance Policy')}
                    subtitle={asStr(pol.description, `Grace: ${asNum(pol.graceMinutes, 15)} mins`)}
                    trailing={<AppBadge label={asStr(pol.status, 'ACTIVE').toUpperCase()} tone="info" />}
                    isLast={idx === (policiesQuery.data || []).length - 1}
                  />
                ))}
              </GroupedSection>
            )}
          </>
        )
      ) : null}
    </View>
  );
}

export function EssLeavePanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'apply' | 'history' | 'calendar' | 'compoff'>('apply');
  const [selectedLeaveTypeId, setSelectedLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(todayIsoDate);
  const [endDate, setEndDate] = useState(todayIsoDate);
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveError, setLeaveError] = useState<string | null>(null);

  const leaveBalanceQuery = useQuery({
    queryKey: ['ess-leave-balance'],
    queryFn: () => hrmsApi.getLeaveBalance(),
  });

  const leaveCatalogQuery = useQuery({
    queryKey: ['ess-leave-catalog'],
    queryFn: () => hrmsApi.getLeaveCatalog(),
    enabled: tab === 'apply',
  });

  const leavesQuery = useQuery({
    queryKey: ['me-leaves'],
    queryFn: () => hrmsApi.getLeaves(),
    enabled: tab === 'history',
  });

  const teamCalQuery = useQuery({
    queryKey: ['ess-leave-team-calendar'],
    queryFn: () => hrmsApi.getMyTeamLeaveCalendar(),
    enabled: tab === 'calendar',
  });

  const compOffQuery = useQuery({
    queryKey: ['ess-leave-compoff'],
    queryFn: () => hrmsApi.getMyEncashmentCompOff(),
    enabled: tab === 'compoff',
  });

  const policiesQuery = useQuery({
    queryKey: ['ess-leave-policies'],
    queryFn: () => hrmsApi.getMyLeavePolicies(),
    enabled: tab === 'compoff',
  });

  const leaveBalances = useMemo(() => {
    const raw = leaveBalanceQuery.data;
    if (Array.isArray(raw)) return raw as Record<string, unknown>[];
    if (raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).balances)) {
      return (raw as Record<string, unknown>).balances as Record<string, unknown>[];
    }
    return [];
  }, [leaveBalanceQuery.data]);

  const leaveTypes = useMemo(() => {
    const cat = leaveCatalogQuery.data;
    if (Array.isArray(cat)) return cat as Record<string, unknown>[];
    if (cat && typeof cat === 'object') {
      const obj = cat as Record<string, unknown>;
      if (Array.isArray(obj.leaveTypes)) return obj.leaveTypes as Record<string, unknown>[];
      if (Array.isArray(obj.types)) return obj.types as Record<string, unknown>[];
    }
    return leaveBalances;
  }, [leaveCatalogQuery.data, leaveBalances]);

  useEffect(() => {
    if (!selectedLeaveTypeId && leaveTypes.length > 0) {
      const firstId = asStr(leaveTypes[0].id) || asStr(leaveTypes[0].leaveTypeId);
      if (firstId) setSelectedLeaveTypeId(firstId);
    }
  }, [selectedLeaveTypeId, leaveTypes]);

  const applyLeaveMutation = useMutation({
    mutationFn: () =>
      hrmsApi.applyLeave({
        leaveTypeId: selectedLeaveTypeId,
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        reason: leaveReason.trim(),
      }),
    onSuccess: async () => {
      setLeaveReason('');
      setLeaveError(null);
      void notifySuccess();
      setTab('history');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-leave-balance'] }),
        queryClient.invalidateQueries({ queryKey: ['me-leaves'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setLeaveError(err instanceof Error ? err.message : 'Unable to submit leave application.');
    },
  });

  const cancelLeaveMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.cancelMyLeaveApplication(id, 'Cancelled via mobile'),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-leave-balance'] }),
      ]);
    },
    onError: () => {
      void notifyError();
    },
  });

  const compOffRequests = useMemo(() => {
    const raw = compOffQuery.data || {};
    const list = (raw.requests || raw.compOffs || raw.encashments || []) as Record<string, unknown>[];
    return Array.isArray(list) ? list : [];
  }, [compOffQuery.data]);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'apply', label: 'Apply' },
          { key: 'history', label: 'My Leaves' },
          { key: 'calendar', label: 'Team Calendar' },
          { key: 'compoff', label: 'Comp-Off & Rules' },
        ]}
      />

      {tab === 'apply' ? (
        <>
          {leaveBalanceQuery.isLoading ? (
            <LoadingState message="Loading leave balances..." />
          ) : leaveBalanceQuery.isError ? (
            <ErrorState message="Unable to load leave balances." onRetry={() => void leaveBalanceQuery.refetch()} />
          ) : leaveBalances.length === 0 ? (
            <EmptyState title="No Leave Balances Allocated" message="Your leave quotas will appear once allocated." />
          ) : (
            <View style={styles.balanceWrap}>
              {leaveBalances.map((item, idx) => {
                const lbl = asStr(item.name) || asStr(item.leaveTypeName) || asStr(item.code, 'Leave');
                const avail = asNum(item.available ?? item.remaining ?? item.balance, 0);
                const accent = idx % 3 === 0 ? theme.brandPrimary : idx % 3 === 1 ? theme.accentInfo : theme.success;
                return (
                  <AppCard key={asStr(item.id) || String(idx)} padding={14} style={styles.stat3}>
                    <AppText variant="h1" color={accent} tabular>
                      {avail}
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.textSecondary} numberOfLines={1}>
                      {lbl}
                    </AppText>
                  </AppCard>
                );
              })}
            </View>
          )}

          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">Apply for Leave</AppText>
            {leaveTypes.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {leaveTypes.map((lt, idx) => {
                  const ltId = asStr(lt.id) || asStr(lt.leaveTypeId) || String(idx);
                  const ltName = asStr(lt.name) || asStr(lt.leaveTypeName) || asStr(lt.code, 'Leave');
                  const active = selectedLeaveTypeId === ltId;
                  return (
                    <Pressable
                      key={ltId}
                      onPress={() => setSelectedLeaveTypeId(ltId)}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {ltName}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            <View style={styles.rowGap}>
              <TextInput
                value={startDate}
                onChangeText={setStartDate}
                placeholder="Start YYYY-MM-DD"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numbers-and-punctuation"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={endDate}
                onChangeText={setEndDate}
                placeholder="End YYYY-MM-DD"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numbers-and-punctuation"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
            <TextInput
              value={leaveReason}
              onChangeText={setLeaveReason}
              placeholder="Reason for leave request..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {leaveError ? (
              <AppText variant="caption" color={theme.danger}>
                {leaveError}
              </AppText>
            ) : null}
            <AppButton
              label={applyLeaveMutation.isPending ? 'Submitting...' : 'Submit Leave Request'}
              variant="primary"
              loading={applyLeaveMutation.isPending}
              disabled={!selectedLeaveTypeId || !leaveReason.trim()}
              onPress={() => applyLeaveMutation.mutate()}
            />
          </AppCard>
        </>
      ) : null}

      {tab === 'history' ? (
        leavesQuery.isLoading ? (
          <LoadingState message="Loading leave history..." />
        ) : (leavesQuery.data || []).length === 0 ? (
          <EmptyState title="No Leave Applications" message="Your submitted leave requests will appear here." />
        ) : (
          <GroupedSection header="Leave Applications">
            {(leavesQuery.data || []).map((lv, idx) => {
              const id = asStr(lv.id);
              const st = asStr(lv.status, 'PENDING').toUpperCase();
              const isPending = st === 'PENDING';
              const range = `${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)}`;
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={asStr((lv.leaveType as Record<string, unknown> | undefined)?.name) || asStr(lv.leaveTypeName, 'Leave')}
                  subtitle={`${range} · ${asStr(lv.reason, 'Personal')}`}
                  trailing={
                    <View style={styles.trailingRow}>
                      <AppBadge label={st} tone={statusTone(st)} />
                      {isPending && id ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Cancel leave request"
                          onPress={() => cancelLeaveMutation.mutate(id)}
                          style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                        >
                          <AppText variant="micro" color={theme.danger}>
                            Cancel
                          </AppText>
                        </Pressable>
                      ) : null}
                    </View>
                  }
                  isLast={idx === (leavesQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'calendar' ? (
        teamCalQuery.isLoading ? (
          <LoadingState message="Loading team leave calendar..." />
        ) : (teamCalQuery.data || []).length === 0 ? (
          <EmptyState title="Team Available" message="No upcoming team member leaves scheduled." />
        ) : (
          <GroupedSection header="Team Leave Calendar">
            {(teamCalQuery.data || []).map((ev, idx) => (
              <GroupedRow
                key={asStr(ev.id) || String(idx)}
                title={employeeDisplayName(ev)}
                subtitle={`${formatShortDate(ev.startDate)} → ${formatShortDate(ev.endDate)}`}
                trailing={<AppBadge label={asStr(ev.status, 'APPROVED').toUpperCase()} tone={statusTone(ev.status)} />}
                isLast={idx === (teamCalQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'compoff' ? (
        compOffQuery.isLoading || policiesQuery.isLoading ? (
          <LoadingState message="Loading comp-off & leave policies..." />
        ) : (
          <>
            <AppCard padding={16} style={styles.formCard}>
              <AppText variant="cardTitle">Comp-Off & Encashment Summary</AppText>
              <View style={styles.rowGap}>
                <View style={styles.flex}>
                  <AppText variant="h2" color={theme.brandPrimary} tabular>
                    {asNum((compOffQuery.data?.summary as Record<string, unknown> | undefined)?.compOffBalance ?? compOffQuery.data?.compOffBalance, 0)}
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Comp-Off Days
                  </AppText>
                </View>
                <View style={styles.flex}>
                  <AppText variant="h2" color={theme.accentInfo} tabular>
                    {compOffRequests.length}
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Requests Logged
                  </AppText>
                </View>
              </View>
            </AppCard>

            {(policiesQuery.data || []).length > 0 ? (
              <GroupedSection header="Company Leave Policies">
                {(policiesQuery.data || []).map((pol, idx) => (
                  <GroupedRow
                    key={asStr(pol.id) || String(idx)}
                    title={asStr(pol.name || pol.title, 'Leave Policy')}
                    subtitle={asStr(pol.description, 'Active leave policy')}
                    trailing={<AppBadge label={asStr(pol.status, 'ACTIVE').toUpperCase()} tone="info" />}
                    isLast={idx === (policiesQuery.data || []).length - 1}
                  />
                ))}
              </GroupedSection>
            ) : (
              <EmptyState title="Standard Leave Policy" message="All leave allocations follow tenant HR policy." />
            )}
          </>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  flex: { flex: 1 },
  formCard: { gap: 12 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  trailingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  textArea: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 82,
    textAlignVertical: 'top',
    fontSize: 15,
  },
  balanceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat3: { minWidth: '30%', flexGrow: 1, alignItems: 'center', gap: 4 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  miniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
});
