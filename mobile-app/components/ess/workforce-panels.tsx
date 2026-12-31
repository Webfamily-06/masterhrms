import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { MasterHrmsHeroBanner } from '@/components/ui/masterhrms-page-kit';
import { DatePickerField, TimePickerField } from '@/components/ui/picker-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SpringToggle } from '@/components/ui/motion-primitives';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import {
  ApprovalCardSkeleton,
  AttendanceLogSkeleton,
  CalendarSkeleton,
} from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import type { PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import {
  calculateCompOffDays,
  extractLeaveBalances,
  isLeavePending,
  summarizeLeaveBalances,
} from '@/utils/leave-helpers';
import { LeaveDetailAndCancelModal } from './attendance-break-leave-widgets';
import { AttendanceHistoryList } from './attendance-history-list';
import { asNum, asStr, employeeDisplayName, formatShortDate, statusTone, todayIsoDate } from './helpers';

const REGULARIZATION_TYPES = [
  { key: 'missed_check_in', label: 'Missed In' },
  { key: 'missed_check_out', label: 'Missed Out' },
  { key: 'missed_both', label: 'Missed Both' },
  { key: 'time_correction', label: 'Time Fix' },
] as const;

export function EssTimesheetPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'logs' | 'timesheets' | 'regularizations' | 'requests' | 'policies'>('logs');
  const nowDate = new Date();
  const currentMonth = nowDate.getMonth() + 1;
  const currentYear = nowDate.getFullYear();

  // Timesheet entry form
  const [tsDate, setTsDate] = useState(todayIsoDate);
  const [tsHours, setTsHours] = useState('8');
  const [tsProjectId, setTsProjectId] = useState('');
  const [tsTaskId, setTsTaskId] = useState('');
  const [tsBillable, setTsBillable] = useState(true);
  const [tsNotes, setTsNotes] = useState('');
  const [tsError, setTsError] = useState<string | null>(null);
  const [timerElapsedSec, setTimerElapsedSec] = useState(0);

  // Regularization form
  const [regType, setRegType] = useState<(typeof REGULARIZATION_TYPES)[number]['key']>('missed_check_in');
  const [regDate, setRegDate] = useState(todayIsoDate);
  const [regIn, setRegIn] = useState('09:30');
  const [regOut, setRegOut] = useState('18:30');
  const [regReason, setRegReason] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  // WFH / OT / Shift Swap form
  const user = useAppStore((s) => s.user);
  const [reqType, setReqType] = useState<'WFH' | 'OVERTIME' | 'SHIFT_SWAP'>('WFH');
  const [reqDate, setReqDate] = useState(todayIsoDate);
  const [reqHours, setReqHours] = useState('2');
  const [swapTargetEmployeeId, setSwapTargetEmployeeId] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [reqError, setReqError] = useState<string | null>(null);

  const logsQuery = useQuery({
    queryKey: ['ess-timesheet-history'],
    queryFn: () => hrmsApi.getAttendanceRecords({ scope: 'all', limit: 400 }),
    enabled: tab === 'logs',
  });

  const monthLabel = useMemo(() => {
    const d = new Date(currentYear, currentMonth - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }, [currentMonth, currentYear]);

  const monthSummary = useMemo(() => {
    const list = logsQuery.data || [];
    const thisMonthPrefix = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
    const thisMonthRows = list.filter((r) =>
      String(r.date || r.attendanceDate || r.createdAt || '').startsWith(thisMonthPrefix)
    );
    const source = thisMonthRows.length > 0 ? thisMonthRows : list;
    let present = 0;
    let late = 0;
    let totalHours = 0;
    for (const r of source) {
      const st = asStr(r.status).toUpperCase();
      if (st === 'PRESENT' || st === 'LATE' || st === 'HALF_DAY') present += 1;
      if (st === 'LATE') late += 1;
      totalHours += asNum(r.hours ?? r.workHours, 0);
    }
    const avg = present > 0 ? totalHours / present : 0;
    return { present, late, totalHours, avg };
  }, [currentMonth, currentYear, logsQuery.data]);

  const timesheetsQuery = useQuery({
    queryKey: ['ess-my-timesheets'],
    queryFn: () => hrmsApi.getMyTimesheets(),
    enabled: tab === 'timesheets',
  });

  const projectsPickerQuery = useQuery({
    queryKey: ['mobile-projects-picker'],
    queryFn: () => hrmsApi.getMobileProjects(),
    enabled: tab === 'timesheets',
  });

  const selectedProjectDetailQuery = useQuery({
    queryKey: ['mobile-project-detail', tsProjectId],
    queryFn: () => hrmsApi.getMobileProjectDetail(tsProjectId),
    enabled: tab === 'timesheets' && Boolean(tsProjectId && tsProjectId !== 'my-workspace-tasks'),
  });

  const activeTimerQuery = useQuery({
    queryKey: ['project-active-timer'],
    queryFn: () => hrmsApi.getActiveProjectTimer(),
    enabled: tab === 'timesheets',
  });

  useEffect(() => {
    const startedAt = activeTimerQuery.data?.startedAt;
    if (!startedAt) {
      setTimerElapsedSec(0);
      return;
    }
    const calc = () =>
      Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
    setTimerElapsedSec(calc());
    const id = setInterval(() => setTimerElapsedSec(calc()), 1000);
    return () => clearInterval(id);
  }, [activeTimerQuery.data?.startedAt]);

  const stopTimerMutation = useMutation({
    mutationFn: () => hrmsApi.stopProjectTimer(),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['project-active-timer'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-my-timesheets'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setTsError(err instanceof Error ? err.message : 'Unable to stop timer.');
    },
  });

  const deleteTimesheetMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.deleteTimesheet(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-my-timesheets'] });
    },
    onError: () => void notifyError(),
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

  const peerDirectoryQuery = useQuery({
    queryKey: ['ess-shift-swap-peers'],
    queryFn: () => hrmsApi.getDirectory(),
    enabled: tab === 'requests' && reqType === 'SHIFT_SWAP',
    staleTime: 60_000,
  });

  const shiftSwapPeers = useMemo(() => {
    const myEmail = String(user?.email || '').trim().toLowerCase();
    return (peerDirectoryQuery.data || []).filter((p) => {
      const pid = asStr(p.id);
      const pEmail = asStr(p.email).trim().toLowerCase();
      if (!pid) return false;
      if (myEmail && pEmail && pEmail === myEmail) return false;
      return true;
    });
  }, [peerDirectoryQuery.data, user?.email]);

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

  const submitTimesheetMutation = useMutation({
    mutationFn: () =>
      hrmsApi.submitMyTimesheet({
        workDate: tsDate.trim(),
        hours: Number(tsHours) || 0,
        projectId: tsProjectId && tsProjectId !== 'my-workspace-tasks' ? tsProjectId : undefined,
        taskId: tsTaskId || undefined,
        billable: tsBillable,
        notes: tsNotes.trim(),
      }),
    onSuccess: async () => {
      setTsNotes('');
      setTsTaskId('');
      setTsError(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-my-timesheets'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setTsError(err instanceof Error ? err.message : 'Unable to log timesheet entry.');
    },
  });

  const createRegMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyRegularization({
        attendanceDate: regDate.trim(),
        regularizationType: regType,
        proposedIn: regType === 'missed_check_out' ? undefined : regIn.trim() || undefined,
        proposedOut: regType === 'missed_check_in' ? undefined : regOut.trim() || undefined,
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

  const withdrawRegMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.withdrawMyRegularization(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-regularizations'] });
    },
    onError: () => void notifyError(),
  });

  const createReqMutation = useMutation({
    mutationFn: () => {
      if (reqType === 'SHIFT_SWAP') {
        if (!swapTargetEmployeeId) {
          return Promise.reject(new Error('Please select a peer colleague to swap shifts with.'));
        }
        return hrmsApi.createMyShiftSwap({
          shiftDate: reqDate.trim(),
          targetEmployeeId: swapTargetEmployeeId,
          reason: reqReason.trim(),
        });
      }
      return hrmsApi.createMyAttendanceRequest({
        type: reqType,
        date: reqDate.trim(),
        fromDate: reqDate.trim(),
        toDate: reqDate.trim(),
        hours: reqType === 'OVERTIME' ? Number(reqHours) || 1 : undefined,
        reason: reqReason.trim(),
      });
    },
    onSuccess: async () => {
      setReqReason('');
      setReqError(null);
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-attendance-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-shifts'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setReqError(err instanceof Error ? err.message : 'Unable to submit attendance request.');
    },
  });

  return (
    <View style={styles.stack}>
      <MasterHrmsHeroBanner
        asset="history"
        title="Attendance & Timesheets"
        subtitle={`${monthLabel} · Daily logs, WFH & regularization`}
        badgeLabel={`${monthSummary.present} PRESENT`}
        tone="info"
        stats={[
          { label: 'Present', value: String(monthSummary.present) },
          { label: 'Total Hours', value: `${monthSummary.totalHours.toFixed(1)}h` },
          { label: 'Late Days', value: String(monthSummary.late) },
        ]}
      />

      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'logs', label: 'Daily Logs' },
          { key: 'timesheets', label: 'Timesheet' },
          { key: 'regularizations', label: 'Regularize' },
          { key: 'requests', label: 'WFH & OT' },
          { key: 'policies', label: 'Shift & Policy' },
        ]}
      />

      <SwipeTabView
        tabs={['logs', 'timesheets', 'regularizations', 'requests', 'policies'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'logs' ? (
        logsQuery.isLoading ? (
          <AttendanceLogSkeleton count={5} />
        ) : logsQuery.isError ? (
          <ErrorState message="Unable to load attendance records." onRetry={() => void logsQuery.refetch()} />
        ) : (
          <AttendanceHistoryList
            records={logsQuery.data || []}
            showStatusFilter
            enableModeSwipe={false}
            emptyTitle="No Attendance Records"
            emptyMessage="Clock in from Attendance to record your first log."
          />
        )
      ) : null}

      {tab === 'timesheets' ? (
        <>
          {activeTimerQuery.data ? (
            <AppCard padding={14} style={{ borderColor: theme.brandPrimary, borderWidth: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="micro" color={theme.brandPrimary}>
                    ACTIVE PROJECT TIMER RUNNING
                  </AppText>
                  <AppText variant="bodySemiBold" numberOfLines={1}>
                    {activeTimerQuery.data.task?.title || activeTimerQuery.data.notes || 'Project Work'}
                  </AppText>
                  <AppText variant="captionSemiBold" tabular color={theme.textSecondary}>
                    {`${String(Math.floor(timerElapsedSec / 3600)).padStart(2, '0')}:${String(Math.floor((timerElapsedSec % 3600) / 60)).padStart(2, '0')}:${String(timerElapsedSec % 60).padStart(2, '0')}`}
                  </AppText>
                </View>
                <AppButton
                  label={stopTimerMutation.isPending ? 'Stopping...' : 'Stop & Log'}
                  variant="primary"
                  loading={stopTimerMutation.isPending}
                  onPress={() => stopTimerMutation.mutate()}
                  style={{ paddingHorizontal: 14, minHeight: 38 }}
                />
              </View>
            </AppCard>
          ) : null}

          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">Log Daily Work Hours</AppText>
            <View style={styles.rowGap}>
              <DatePickerField label="Work Date" value={tsDate} onChange={setTsDate} style={styles.flex} />
              <View style={{ width: 108 }}>
                <AppInput
                  label="Hours"
                  value={tsHours}
                  onChangeText={setTsHours}
                  placeholder="8"
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="decimal-pad"
                  autoCapitalize="none"
                  returnKeyType="next"
                />
              </View>
            </View>

            {(projectsPickerQuery.data || []).length > 0 ? (
              <View style={{ gap: 6 }}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Project (Optional)
                </AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  <Pressable
                    onPress={() => {
                      impactLight();
                      setTsProjectId('');
                      setTsTaskId('');
                    }}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: !tsProjectId ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: !tsProjectId ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={!tsProjectId ? theme.textOnBrand : theme.textSecondary}>
                      General Work
                    </AppText>
                  </Pressable>
                  {(projectsPickerQuery.data || [])
                    .filter((p) => p.id !== 'my-workspace-tasks' && !p.isArchived)
                    .map((p) => {
                      const active = tsProjectId === p.id;
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => {
                            impactLight();
                            setTsProjectId(p.id);
                            setTsTaskId('');
                          }}
                          style={[
                            styles.chipBtn,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                            {p.name}
                          </AppText>
                        </Pressable>
                      );
                    })}
                </ScrollView>
              </View>
            ) : null}

            {(selectedProjectDetailQuery.data?.tasks || []).length > 0 ? (
              <View style={{ gap: 6 }}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Project Task (Optional)
                </AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {(selectedProjectDetailQuery.data?.tasks || []).slice(0, 12).map((tk) => {
                    const active = tsTaskId === tk.id;
                    return (
                      <Pressable
                        key={tk.id}
                        onPress={() => {
                          impactLight();
                          setTsTaskId(active ? '' : tk.id);
                        }}
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                            borderColor: active ? theme.accentInfo : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {tk.taskKey ? `${tk.taskKey} · ${tk.title}` : tk.title}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View>
                <AppText variant="captionSemiBold">Billable Hours</AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  Include in client invoice billing batches
                </AppText>
              </View>
              <SpringToggle value={tsBillable} onValueChange={setTsBillable} accessibilityLabel="Billable Hours" />
            </View>

            <AppInput
              label="Work Summary"
              variant="multiline"
              value={tsNotes}
              onChangeText={setTsNotes}
              placeholder="Tasks completed or project work summary..."
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
            />
            {tsError ? (
              <AppText variant="caption" color={theme.danger}>
                {tsError}
              </AppText>
            ) : null}
            <AppButton
              label={submitTimesheetMutation.isPending ? 'Logging...' : 'Submit Timesheet Entry'}
              variant="primary"
              loading={submitTimesheetMutation.isPending}
              disabled={!tsDate.trim() || !(Number(tsHours) > 0)}
              onPress={() => submitTimesheetMutation.mutate()}
            />
          </AppCard>

          {timesheetsQuery.isLoading ? (
            <AttendanceLogSkeleton count={3} />
          ) : timesheetsQuery.isError ? (
            <ErrorState
              message="Unable to load your timesheet entries."
              onRetry={() => void timesheetsQuery.refetch()}
            />
          ) : (timesheetsQuery.data || []).length === 0 ? (
            <EmptyState
              illustration="hours-logged"
              title="No Timesheets Logged"
              message="Log your daily billable or project hours above."
            />
          ) : (
            <GroupedSection header="My Timesheet Entries">
              {(timesheetsQuery.data || []).map((entry, idx) => {
                const entryId = asStr(entry.id);
                const st = asStr(entry.status, 'PENDING').toUpperCase();
                const projName = asStr((entry.project as Record<string, unknown> | undefined)?.name);
                const taskTitle = asStr((entry.task as Record<string, unknown> | undefined)?.title);
                const isPending = st === 'PENDING';
                return (
                  <GroupedRow
                    key={entryId || String(idx)}
                    title={`${formatShortDate(entry.date)} · ${asNum(entry.hours ?? entry.hoursWorked, 0).toFixed(1)} hrs`}
                    subtitle={[projName, taskTitle, asStr(entry.description, 'Work hours logged')].filter(Boolean).join(' · ')}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                        <AppSymbol name="timer" size={18} color={theme.brandPrimary} weight="medium" />
                      </View>
                    }
                    trailing={
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <AppBadge label={st} tone={statusTone(st)} />
                        {isPending && entryId ? (
                          <Pressable
                            accessibilityLabel="Delete pending timesheet"
                            onPress={() => deleteTimesheetMutation.mutate(entryId)}
                            style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                          >
                            <AppSymbol name="trash" size={14} color={theme.danger} weight="semibold" />
                          </Pressable>
                        ) : null}
                      </View>
                    }
                    isLast={idx === (timesheetsQuery.data || []).length - 1}
                  />
                );
              })}
            </GroupedSection>
          )}
        </>
      ) : null}

      {tab === 'regularizations' ? (
        <>
          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">Request Attendance Regularization</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {REGULARIZATION_TYPES.map((rt) => {
                const active = regType === rt.key;
                return (
                  <Pressable
                    key={rt.key}
                    onPress={() => {
                      impactLight();
                      setRegType(rt.key);
                    }}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {rt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
            <DatePickerField label="Attendance Date" value={regDate} onChange={setRegDate} />
            <View style={styles.rowGap}>
              {regType !== 'missed_check_out' ? (
                <TimePickerField label="Check-In" value={regIn} onChange={setRegIn} style={styles.flex} />
              ) : null}
              {regType !== 'missed_check_in' ? (
                <TimePickerField label="Check-Out" value={regOut} onChange={setRegOut} style={styles.flex} />
              ) : null}
            </View>
            <AppInput
              label="Reason"
              required
              variant="multiline"
              value={regReason}
              onChangeText={setRegReason}
              placeholder="Reason for missed punch or correction..."
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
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
            <ApprovalCardSkeleton count={3} />
          ) : regQuery.isError ? (
            <ErrorState
              message="Unable to load your regularization requests."
              onRetry={() => void regQuery.refetch()}
            />
          ) : (regQuery.data || []).length === 0 ? (
            <EmptyState title="No Regularization Requests" message="Your missed-punch corrections will appear here." />
          ) : (
            <GroupedSection header="My Regularization History">
              {(regQuery.data || []).map((item, idx) => {
                const regId = asStr(item.id);
                const st = asStr(item.status, 'PENDING').toUpperCase();
                return (
                  <GroupedRow
                    key={regId || String(idx)}
                    title={formatShortDate(item.attendanceDate || item.date)}
                    subtitle={asStr(item.reason, 'Attendance adjustment')}
                    trailing={
                      <View style={styles.trailingRow}>
                        <AppBadge label={st} tone={statusTone(st)} />
                        {st === 'PENDING' && regId ? (
                          <Pressable
                            onPress={() => withdrawRegMutation.mutate(regId)}
                            style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                          >
                            <AppText variant="micro" color={theme.danger}>
                              Withdraw
                            </AppText>
                          </Pressable>
                        ) : null}
                      </View>
                    }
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
              <DatePickerField label="Date" value={reqDate} onChange={setReqDate} style={styles.flex} />
              {reqType === 'OVERTIME' ? (
                <View style={{ width: 108 }}>
                  <AppInput
                    label="Hours"
                    value={reqHours}
                    onChangeText={setReqHours}
                    placeholder="2"
                    autoComplete="off"
                    textContentType="none"
                    keyboardType="decimal-pad"
                    autoCapitalize="none"
                    returnKeyType="next"
                  />
                </View>
              ) : null}
            </View>
            {reqType === 'SHIFT_SWAP' ? (
              <View style={{ gap: 6 }}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Swap With Colleague (Required)
                </AppText>
                {peerDirectoryQuery.isLoading ? (
                  <AppText variant="caption" color={theme.textMuted}>
                    Loading colleagues...
                  </AppText>
                ) : shiftSwapPeers.length === 0 ? (
                  <AppText variant="caption" color={theme.textMuted}>
                    No peer colleagues available in directory.
                  </AppText>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {shiftSwapPeers.slice(0, 20).map((peer, idx) => {
                      const peerId = asStr(peer.id);
                      const active = swapTargetEmployeeId === peerId;
                      return (
                        <Pressable
                          key={peerId || String(idx)}
                          onPress={() => {
                            impactLight();
                            setSwapTargetEmployeeId(peerId);
                            setReqError(null);
                          }}
                          style={[
                            styles.chipBtn,
                            {
                              minHeight: 44,
                              justifyContent: 'center',
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                            {employeeDisplayName(peer)}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            ) : null}
            <AppInput
              label="Reason"
              required
              variant="multiline"
              value={reqReason}
              onChangeText={setReqReason}
              placeholder="Reason or shift preference..."
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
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
              disabled={
                !reqDate.trim() ||
                !reqReason.trim() ||
                (reqType === 'SHIFT_SWAP' && !swapTargetEmployeeId)
              }
              onPress={() => createReqMutation.mutate()}
            />
          </AppCard>

          {reqQuery.isLoading ? (
            <ApprovalCardSkeleton count={3} />
          ) : reqQuery.isError ? (
            <ErrorState
              message="Unable to load attendance requests."
              onRetry={() => void reqQuery.refetch()}
            />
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
                    title={`${cat} · ${formatShortDate(item.shiftDate || item.date || item.overtimeDate || item.fromDate || item.startDate)}`}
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
          <AttendanceLogSkeleton count={3} />
        ) : shiftsQuery.isError || policiesQuery.isError ? (
          <ErrorState
            message="Unable to load shift schedule or attendance policies."
            onRetry={() => {
              void shiftsQuery.refetch();
              void policiesQuery.refetch();
            }}
          />
        ) : (() => {
          const rosters = Array.isArray(shiftsQuery.data?.rosters)
            ? (shiftsQuery.data?.rosters as Record<string, unknown>[])
            : [];
          const swaps = Array.isArray(shiftsQuery.data?.swaps)
            ? (shiftsQuery.data?.swaps as Record<string, unknown>[])
            : [];
          const todayPrefix = todayIsoDate();
          const todayRoster =
            rosters.find((r) => asStr(r.rosterDate || r.date).startsWith(todayPrefix)) ||
            rosters[0] ||
            null;
          const activeShift =
            (todayRoster?.shift as Record<string, unknown> | undefined) ||
            (shiftsQuery.data?.currentShift as Record<string, unknown> | undefined) ||
            null;
          const activeShiftName =
            asStr(activeShift?.name) || asStr(shiftsQuery.data?.shiftName) || 'No Shift Roster Assigned';
          const activeShiftWindow = activeShift
            ? `${asStr(activeShift.startTime, '09:30')} – ${asStr(activeShift.endTime, '18:30')}`
            : 'Contact HR if your shift roster is pending assignment';

          return (
            <>
              <AppCard padding={16} style={styles.formCard}>
                <AppText variant="cardTitle">Current Assigned Shift</AppText>
                <AppText variant="bodySemiBold" color={theme.brandPrimary}>
                  {activeShiftName}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {activeShiftWindow}
                </AppText>
              </AppCard>

              {rosters.length > 0 ? (
                <GroupedSection header={`Upcoming Shift Roster (${rosters.length})`}>
                  {rosters.slice(0, 14).map((r, idx, arr) => {
                    const sh = (r.shift as Record<string, unknown> | undefined) || {};
                    return (
                      <GroupedRow
                        key={asStr(r.id) || String(idx)}
                        title={`${formatShortDate(r.rosterDate || r.date)} · ${asStr(sh.name, 'Shift')}`}
                        subtitle={`${asStr(sh.startTime, '09:30')} – ${asStr(sh.endTime, '18:30')}`}
                        trailing={
                          <AppBadge
                            label={asStr(r.rosterDate || r.date).startsWith(todayPrefix) ? 'TODAY' : asStr(r.status, 'ROSTERED').toUpperCase()}
                            tone={asStr(r.rosterDate || r.date).startsWith(todayPrefix) ? 'brand' : 'info'}
                          />
                        }
                        isLast={idx === arr.length - 1}
                      />
                    );
                  })}
                </GroupedSection>
              ) : null}

              {swaps.length > 0 ? (
                <GroupedSection header={`Shift Swap Requests (${swaps.length})`}>
                  {swaps.slice(0, 10).map((sw, idx, arr) => {
                    const st = asStr(sw.status, 'PENDING_PEER').toUpperCase();
                    const peerObj = (sw.targetEmployee as Record<string, unknown> | undefined) || {};
                    const peerName = employeeDisplayName(peerObj, 'Peer');
                    return (
                      <GroupedRow
                        key={asStr(sw.id) || String(idx)}
                        title={`${formatShortDate(sw.shiftDate || sw.date)} · With ${peerName}`}
                        subtitle={asStr(sw.reason, 'Shift swap request')}
                        trailing={<AppBadge label={st.replace(/_/g, ' ')} tone={statusTone(st)} />}
                        isLast={idx === arr.length - 1}
                      />
                    );
                  })}
                </GroupedSection>
              ) : null}

              {(policiesQuery.data || []).length === 0 ? (
                <EmptyState title="Standard Attendance Policy" message="Company attendance rules apply to your shift." />
              ) : (
                <GroupedSection header="Attendance Policies">
                  {(policiesQuery.data || []).map((pol, idx) => (
                    <GroupedRow
                      key={asStr(pol.id) || String(idx)}
                      title={asStr(pol.name || pol.title, 'Attendance Policy')}
                      subtitle={
                        asStr(pol.description) ||
                        `Grace: ${asNum(pol.graceMinutes, 15)}m · Half-day: ${asNum(pol.halfDayHours, 4)}h · Full-day: ${asNum(pol.fullDayHours, 8)}h`
                      }
                      trailing={<AppBadge label={asStr(pol.status, 'ACTIVE').toUpperCase()} tone="info" />}
                      isLast={idx === (policiesQuery.data || []).length - 1}
                    />
                  ))}
                </GroupedSection>
              )}
            </>
          );
        })()
      ) : null}
      </SwipeTabView>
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
  const [halfDay, setHalfDay] = useState(false);
  const [halfDaySession, setHalfDaySession] = useState<'first_half' | 'second_half'>('first_half');
  const [leaveReason, setLeaveReason] = useState('');
  const [travellingAbroad, setTravellingAbroad] = useState(false);
  const [abroadLocation, setAbroadLocation] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [proof, setProof] = useState<PickedProofAttachment | null>(null);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [selectedLeaveModal, setSelectedLeaveModal] = useState<Record<string, unknown> | null>(null);

  // Comp-Off Request state
  const [compWorkDate, setCompWorkDate] = useState(todayIsoDate);
  const [compWorkType, setCompWorkType] = useState<'WEEKEND' | 'HOLIDAY' | 'OVERTIME'>('WEEKEND');
  const [compHours, setCompHours] = useState('8');
  const [compReason, setCompReason] = useState('');
  const [compErr, setCompErr] = useState<string | null>(null);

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

  const leaveBalances = useMemo(
    () => extractLeaveBalances(leaveBalanceQuery.data),
    [leaveBalanceQuery.data]
  );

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

  const effectiveEndDate = halfDay ? startDate : endDate || startDate;

  const dryRunQuery = useQuery({
    queryKey: ['ess-leave-dry-run-panel', selectedLeaveTypeId, startDate, effectiveEndDate, halfDay, halfDaySession],
    queryFn: () =>
      hrmsApi.dryRunLeaveApplication({
        leaveTypeId: selectedLeaveTypeId,
        startDate,
        endDate: effectiveEndDate,
        halfDay,
        halfDaySession: halfDay ? halfDaySession : undefined,
      }),
    enabled: tab === 'apply' && Boolean(selectedLeaveTypeId && startDate && effectiveEndDate),
    retry: false,
    staleTime: 10_000,
  });

  const applyLeaveMutation = useMutation({
    mutationFn: async () => {
      const parts = [leaveReason.trim()];
      if (travellingAbroad && abroadLocation.trim()) parts.push(`Travel Abroad: ${abroadLocation.trim()}`);
      if (emergencyContact.trim() || emergencyPhone.trim()) {
        parts.push(`Emergency Contact: ${[emergencyContact.trim(), emergencyPhone.trim()].filter(Boolean).join(' · ')}`);
      }
      let uploadedAttachmentUrl: string | undefined;
      if (proof) {
        const uploaded = await hrmsApi.uploadProofAttachment(proof);
        uploadedAttachmentUrl = uploaded.fileUrl;
      }
      return hrmsApi.applyLeave({
        leaveTypeId: selectedLeaveTypeId,
        startDate: startDate.trim(),
        endDate: effectiveEndDate.trim(),
        halfDay,
        halfDaySession: halfDay ? halfDaySession : undefined,
        reason: parts.filter(Boolean).join(' | '),
        ...(uploadedAttachmentUrl ? { attachmentUrl: uploadedAttachmentUrl } : {}),
      });
    },
    onSuccess: async () => {
      setLeaveReason('');
      setAbroadLocation('');
      setEmergencyContact('');
      setEmergencyPhone('');
      setProof(null);
      setHalfDay(false);
      setTravellingAbroad(false);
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

  const computedCompOffDays = useMemo(() => calculateCompOffDays(compHours), [compHours]);

  const requestCompOffMutation = useMutation({
    mutationFn: () =>
      hrmsApi.requestMyCompOff({
        workedOnDate: compWorkDate.trim(),
        workType: compWorkType,
        actualHoursWorked: Number(compHours) || 8,
        requestedDays: computedCompOffDays || 0.5,
        reason: compReason.trim(),
      }),
    onSuccess: async () => {
      setCompReason('');
      setCompErr(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-leave-compoff'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setCompErr(err instanceof Error ? err.message : 'Unable to submit Comp-Off request.');
    },
  });

  const compOffRequests = useMemo(() => {
    const raw = compOffQuery.data || {};
    const list = (raw.requests || raw.compOffs || raw.encashments || []) as Record<string, unknown>[];
    return Array.isArray(list) ? list : [];
  }, [compOffQuery.data]);

  const previewDays = dryRunQuery.data
    ? asNum(dryRunQuery.data.workingDays ?? dryRunQuery.data.days ?? dryRunQuery.data.totalDays, 0)
    : null;

  const { totalAvailable: totalLeaveAvailable, totalUsed: totalLeaveUsed } = useMemo(
    () => summarizeLeaveBalances(leaveBalances),
    [leaveBalances]
  );
  const pendingLeaveCount = useMemo(
    () => (leavesQuery.data || []).filter((l) => isLeavePending(l.status)).length,
    [leavesQuery.data]
  );

  return (
    <View style={styles.stack}>
      <MasterHrmsHeroBanner
        asset="leave"
        title="Leave Balance & Plans"
        subtitle="Apply leaves, half-day requests & comp-off credits"
        badgeLabel={String(new Date().getFullYear())}
        tone="brand"
        highlightLabel="Total Available Balance"
        highlightValue={`${totalLeaveAvailable} Days`}
        highlightSub={`${leaveBalances.length} active leave type(s) allocated`}
        stats={[
          { label: 'Used', value: `${totalLeaveUsed}d` },
          { label: 'Pending', value: String(pendingLeaveCount) },
          { label: 'Requests', value: String((leavesQuery.data || []).length) },
        ]}
      />

      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'apply', label: 'Apply' },
          { key: 'history', label: 'Leaves' },
          { key: 'calendar', label: 'Calendar' },
          { key: 'compoff', label: 'Comp-Off' },
        ]}
      />

      <SwipeTabView
        tabs={['apply', 'history', 'calendar', 'compoff'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'apply' ? (
        <>
          {leaveBalanceQuery.isLoading ? (
            <ApprovalCardSkeleton count={3} />
          ) : leaveBalanceQuery.isError ? (
            <ErrorState message="Unable to load leave balances." onRetry={() => void leaveBalanceQuery.refetch()} />
          ) : leaveBalances.length === 0 ? (
            <EmptyState title="No Leave Balances Allocated" message="Your leave quotas will appear once allocated." />
          ) : (
            <View style={styles.balanceWrap}>
              {leaveBalances.map((item, idx) => {
                const lbl = asStr(item.name) || asStr(item.leaveTypeName) || asStr(item.code, 'Leave');
                const avail = asNum(item.available ?? item.remaining ?? item.balance, 0);
                const used = asNum(item.used ?? item.taken, 0);
                const total = Math.max(avail + used, asNum(item.total ?? item.entitled ?? item.quota, avail));
                const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
                const accent = idx % 3 === 0 ? theme.brandPrimary : idx % 3 === 1 ? theme.accentInfo : theme.success;
                return (
                  <AppCard key={asStr(item.id) || String(idx)} padding={14} style={styles.stat3}>
                    <AppText variant="h1" color={accent} tabular>
                      {avail}
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.textSecondary} numberOfLines={1}>
                      {lbl}
                    </AppText>
                    <AppText variant="micro" color={theme.textMuted} tabular>
                      Used {used} / {total}
                    </AppText>
                    <View style={[styles.progressTrack, { backgroundColor: theme.borderSubtle }]}>
                      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: accent }]} />
                    </View>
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

            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <AppText variant="bodySemiBold">Half-Day Leave</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  First half or second half of a single day
                </AppText>
              </View>
              <Switch
                value={halfDay}
                onValueChange={(next) => {
                  impactLight();
                  setHalfDay(next);
                  if (next) setEndDate(startDate);
                }}
                trackColor={{ false: theme.border, true: theme.brandPrimary }}
              />
            </View>

            {halfDay ? (
              <SegmentedControl
                value={halfDaySession}
                onChange={setHalfDaySession}
                options={[
                  { key: 'first_half', label: 'First Half (AM)' },
                  { key: 'second_half', label: 'Second Half (PM)' },
                ]}
              />
            ) : null}

            <View style={styles.rowGap}>
              <DatePickerField
                label={halfDay ? 'Leave Date' : 'Start Date'}
                value={startDate}
                onChange={(iso) => {
                  setStartDate(iso);
                  if (halfDay || !endDate || endDate < iso) setEndDate(iso);
                }}
                style={styles.flex}
              />
              {!halfDay ? (
                <DatePickerField
                  label="End Date"
                  value={endDate}
                  minDate={startDate}
                  onChange={setEndDate}
                  style={styles.flex}
                />
              ) : null}
            </View>

            {dryRunQuery.isError ? (
              <View style={[styles.infoPill, { backgroundColor: theme.bgDangerSoft }]}>
                <AppSymbol name="exclamationmark.triangle" size={14} color={theme.danger} weight="semibold" />
                <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex}>
                  {dryRunQuery.error instanceof Error
                    ? dryRunQuery.error.message
                    : 'Selected leave dates conflict with policy or existing leave.'}
                </AppText>
              </View>
            ) : previewDays !== null ? (
              <View style={[styles.infoPill, { backgroundColor: theme.bgInfoSoft }]}>
                <AppSymbol name="calendar" size={14} color={theme.accentInfo} weight="semibold" />
                <AppText variant="captionSemiBold" color={theme.accentInfo}>
                  Estimated Duration: {previewDays} {previewDays === 1 ? 'working day' : 'working days'}
                </AppText>
              </View>
            ) : null}

            <AppInput
              label="Reason for Leave"
              required
              variant="multiline"
              value={leaveReason}
              onChangeText={setLeaveReason}
              placeholder="Reason for leave request..."
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="next"
            />

            <AnimatedMobileFileUpload
              compact
              title="Supporting proof"
              subtitle="Medical note, approval or PDF"
              sources={['library', 'camera', 'document']}
              attachment={proof}
              disabled={applyLeaveMutation.isPending}
              onAttach={(picked) => {
                setLeaveError(null);
                setProof(picked);
              }}
              onRemove={() => setProof(null)}
              testID="leave-proof-upload"
            />

            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <AppText variant="captionSemiBold">Travelling Abroad</AppText>
                <AppText variant="micro" color={theme.textSecondary}>
                  Optional destination & emergency contact
                </AppText>
              </View>
              <Switch
                value={travellingAbroad}
                onValueChange={setTravellingAbroad}
                trackColor={{ false: theme.border, true: theme.brandPrimary }}
              />
            </View>

            {travellingAbroad ? (
              <AppInput
                label="Destination"
                value={abroadLocation}
                onChangeText={setAbroadLocation}
                placeholder="Destination country / city"
                autoComplete="off"
                textContentType="addressCity"
                autoCapitalize="words"
                returnKeyType="next"
              />
            ) : null}

            <View style={styles.rowGap}>
              <View style={styles.flex}>
                <AppInput
                  label="Emergency Contact"
                  value={emergencyContact}
                  onChangeText={setEmergencyContact}
                  placeholder="Optional"
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </View>
              <View style={{ width: 132 }}>
                <AppInput
                  label="Phone"
                  value={emergencyPhone}
                  onChangeText={setEmergencyPhone}
                  placeholder="+91..."
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  keyboardType="phone-pad"
                  returnKeyType="done"
                />
              </View>
            </View>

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
          <ApprovalCardSkeleton count={3} />
        ) : leavesQuery.isError ? (
          <ErrorState
            message="Unable to load your leave applications."
            onRetry={() => void leavesQuery.refetch()}
          />
        ) : (leavesQuery.data || []).length === 0 ? (
          <EmptyState title="No Leave Applications" message="Your submitted leave requests will appear here." />
        ) : (
          <>
            <GroupedSection header="Leave Applications">
              {(leavesQuery.data || []).map((lv, idx) => {
                const id = asStr(lv.id);
                const st = asStr(lv.status, 'PENDING').toUpperCase();
                const endIso = asStr(lv.endDate || lv.startDate).slice(0, 10);
                const canCancel =
                  st === 'PENDING' || (st === 'APPROVED' && Boolean(endIso) && endIso >= todayIsoDate());
                const range = `${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)}`;
                const halfLabel = lv.halfDay ? ' · Half-Day' : '';
                return (
                  <GroupedRow
                    key={id || String(idx)}
                    title={asStr((lv.leaveType as Record<string, unknown> | undefined)?.name) || asStr(lv.leaveTypeName, 'Leave')}
                    subtitle={`${range}${halfLabel} · ${asStr(lv.reason, 'Personal')}`}
                    onPress={() => setSelectedLeaveModal(lv)}
                    trailing={
                      <View style={styles.trailingRow}>
                        <AppBadge label={st} tone={statusTone(st)} />
                        {canCancel && id ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Cancel leave request"
                            onPress={() => setSelectedLeaveModal(lv)}
                            style={[styles.miniBtn, { minHeight: 44, justifyContent: 'center', backgroundColor: theme.bgDangerSoft }]}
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
            <LeaveDetailAndCancelModal
              leave={selectedLeaveModal}
              onClose={() => setSelectedLeaveModal(null)}
            />
          </>
        )
      ) : null}

      {tab === 'calendar' ? (
        teamCalQuery.isLoading ? (
          <CalendarSkeleton />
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
          <ApprovalCardSkeleton count={3} />
        ) : (
          <>
            <AppCard padding={16} style={styles.formCard}>
              <AppText variant="cardTitle">Comp-Off & Encashment Summary</AppText>
              <View style={styles.rowGap}>
                <View style={styles.flex}>
                  <AppText variant="h2" color={theme.brandPrimary} tabular>
                    {asNum(
                      (compOffQuery.data?.compOffBalance as Record<string, unknown> | undefined)?.availableDays ??
                        (compOffQuery.data?.summary as Record<string, unknown> | undefined)?.compOffBalance ??
                        compOffQuery.data?.compOffBalance,
                      0
                    )}
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Comp-Off Days Available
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

            <AppCard padding={16} style={styles.formCard}>
              <AppText variant="cardTitle">Request Compensatory Off</AppText>
              <SegmentedControl
                value={compWorkType}
                onChange={setCompWorkType}
                options={[
                  { key: 'WEEKEND', label: 'Weekend' },
                  { key: 'HOLIDAY', label: 'Holiday' },
                  { key: 'OVERTIME', label: 'Overtime' },
                ]}
              />
              <View style={styles.rowGap}>
                <DatePickerField label="Date Worked" value={compWorkDate} onChange={setCompWorkDate} style={styles.flex} />
                <View style={{ width: 112 }}>
                  <AppInput
                    label="Hours (4–24)"
                    value={compHours}
                    onChangeText={setCompHours}
                    placeholder="8"
                    autoComplete="off"
                    textContentType="none"
                    keyboardType="decimal-pad"
                    autoCapitalize="none"
                    returnKeyType="next"
                  />
                </View>
              </View>
              <View style={[styles.infoPill, { backgroundColor: theme.bgBrandSoft }]}>
                <AppSymbol name="clock" size={14} color={theme.brandPrimary} weight="semibold" />
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  Auto-Calculated Credit: {computedCompOffDays} {computedCompOffDays === 1 ? 'Full Day' : 'Half Day'} (4h = 0.5d, 8h+ = 1d)
                </AppText>
              </View>
              <AppInput
                label="Reason for Extra Hours"
                required
                variant="multiline"
                value={compReason}
                onChangeText={setCompReason}
                placeholder="Reason for extra hours worked..."
                autoComplete="off"
                textContentType="none"
                autoCapitalize="sentences"
                returnKeyType="done"
              />
              {compErr ? (
                <AppText variant="caption" color={theme.danger}>
                  {compErr}
                </AppText>
              ) : null}
              <AppButton
                label={requestCompOffMutation.isPending ? 'Submitting...' : 'Submit Comp-Off Request'}
                variant="primary"
                loading={requestCompOffMutation.isPending}
                disabled={computedCompOffDays <= 0 || !compReason.trim()}
                onPress={() => requestCompOffMutation.mutate()}
              />
            </AppCard>

            {compOffRequests.length > 0 ? (
              <GroupedSection header="Comp-Off & Encashment History">
                {compOffRequests.map((req, idx) => {
                  const st = asStr(req.status, 'PENDING').toUpperCase();
                  return (
                    <GroupedRow
                      key={asStr(req.id) || String(idx)}
                      title={`${asStr(req.requestType || req.type || 'COMP_OFF').replace(/_/g, ' ')} · ${asNum(req.requestedDays ?? req.days, 0)}d`}
                      subtitle={`${formatShortDate(req.workedOnDate || req.createdAt)} · ${asStr(req.reason, 'Comp-off credit')}`}
                      trailing={<AppBadge label={st} tone={statusTone(st)} />}
                      isLast={idx === compOffRequests.length - 1}
                    />
                  );
                })}
              </GroupedSection>
            ) : null}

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
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  flex: { flex: 1 },
  formCard: { gap: 12 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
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
    fontSize: 16,
  },
  textArea: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 82,
    textAlignVertical: 'top',
    fontSize: 16,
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
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthNavBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthStatsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  monthStatCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  progressTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
});
