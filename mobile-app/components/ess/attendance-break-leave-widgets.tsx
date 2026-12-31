import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ApprovalStepper, type ApprovalStepItem } from '@/components/ui/approval-stepper';
import { AppBadge } from '@/components/ui/badge';
import { CircularProgress } from '@/components/ui/circular-progress';
import { FilterChipBar, type FilterChipOption } from '@/components/ui/filter-chip-bar';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { DarkTheme, LightTheme, Radius } from '@/theme/tokens';
import { openProtectedOrExternalUrl } from '@/utils/external-links';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { extractLeaveBalances, summarizeLeaveBalances } from '@/utils/leave-helpers';
import { asNum, asStr, formatShortDate, statusTone } from './helpers';

const BREAK_TYPES: readonly FilterChipOption<'lunch' | 'tea' | 'personal'>[] = [
  { value: 'lunch', label: 'Lunch', icon: 'cup.and.saucer' },
  { value: 'tea', label: 'Tea / Coffee', icon: 'cup.and.saucer' },
  { value: 'personal', label: 'Personal', icon: 'clock' },
];

export function formatStopwatchSeconds(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function buildLeaveApprovalSteps(req: Record<string, unknown>): ApprovalStepItem[] {
  const rawStatus = asStr(req.status, 'PENDING').toUpperCase();
  const isApproved = rawStatus.includes('APPROV');
  const isRejected = rawStatus.includes('REJECT') || rawStatus.includes('DECLIN');
  const isCancelled = rawStatus.includes('CANCEL');
  const submittedAt = formatShortDate(req.createdAt || req.appliedAt);
  const reviewedAt = req.reviewedAt || req.approvedAt ? formatShortDate(req.reviewedAt || req.approvedAt) : undefined;
  const reviewerName = asStr(req.approverName || req.reviewedByName, 'Reporting Manager');

  return [
    {
      id: 'submitted',
      title: 'Application Submitted',
      subtitle: `${formatShortDate(req.startDate)} → ${formatShortDate(req.endDate)}`,
      timestamp: submittedAt || undefined,
      status: 'completed',
    },
    {
      id: 'manager',
      title: isCancelled ? 'Cancelled by Employee' : 'Manager Review',
      actorName: isCancelled ? 'Self-Service' : reviewerName,
      timestamp: reviewedAt,
      remarks: asStr(req.approverRemarks || req.rejectionReason || req.cancellationReason) || undefined,
      status: isApproved
        ? 'completed'
        : isRejected || isCancelled
          ? 'rejected'
          : 'current',
    },
    {
      id: 'ledger',
      title: 'Balance & Calendar Sync',
      subtitle: isApproved
        ? 'Leave ledger and team calendar updated'
        : isRejected || isCancelled
          ? 'No leave days deducted'
          : 'Pending final approval',
      status: isApproved ? 'completed' : isRejected || isCancelled ? 'skipped' : 'pending',
    },
  ];
}

export function BreakStopwatchCard({
  breakState,
  onBreakChanged,
}: {
  breakState?: Record<string, unknown> | null;
  onBreakChanged: () => Promise<unknown>;
}) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const [breakType, setBreakType] = useState<'lunch' | 'tea' | 'personal'>('lunch');
  const [busy, setBusy] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const activeBreak = (breakState?.activeBreak as Record<string, unknown> | null | undefined) || null;
  const startedAtIso = asStr(breakState?.breakStartedAt || activeBreak?.startTime);
  const onBreak = Boolean(breakState?.onBreak || startedAtIso || activeBreak);
  const baseTotalSec =
    breakState?.totalBreakSeconds !== undefined
      ? asNum(breakState.totalBreakSeconds, 0)
      : Math.max(0, Math.round(asNum(breakState?.totalMinutesToday, 0) * 60));

  useEffect(() => {
    if (!startedAtIso) {
      setElapsedSec(baseTotalSec);
      return;
    }
    const compute = () => {
      const startedMs = new Date(startedAtIso).getTime();
      const liveDelta = Number.isNaN(startedMs) ? 0 : Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
      setElapsedSec(baseTotalSec + liveDelta);
    };
    compute();
    const timer = setInterval(compute, 1000);
    return () => clearInterval(timer);
  }, [baseTotalSec, startedAtIso]);

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (onBreak) {
        await hrmsApi.endBreak();
        notifySuccess();
        showSuccessToast('Break ended', `Total break today: ${formatStopwatchSeconds(elapsedSec)}`);
      } else {
        await hrmsApi.startBreak(breakType, false);
        notifySuccess();
        showSuccessToast('Break started', `${breakType.toUpperCase()} stopwatch running.`);
      }
      await onBreakChanged();
    } catch (err: unknown) {
      notifyError();
      showErrorToast('Break update failed', err instanceof Error ? err.message : 'Unable to update break.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppCard padding={16} style={styles.cardGap}>
      <View style={styles.rowBetween}>
        <View style={styles.rowAlign}>
          <View style={[styles.iconTile, { backgroundColor: onBreak ? resolved.bgWarningSoft : resolved.bgSurfaceAlt }]}>
            <AppSymbol name="cup.and.saucer" size={18} color={onBreak ? resolved.warning : resolved.icon} />
          </View>
          <View>
            <AppText variant="cardTitle" color={theme.textPrimary}>
              Break Management
            </AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              {onBreak ? 'Live break stopwatch active' : 'Track lunch, tea, or personal breaks'}
            </AppText>
          </View>
        </View>
        <AppBadge label={onBreak ? 'ON BREAK' : 'READY'} tone={onBreak ? 'warning' : 'neutral'} />
      </View>

      <View style={[styles.stopwatchBox, { backgroundColor: resolved.bgSurfaceAlt, borderColor: resolved.borderSubtle }]}>
        <AppText variant="display" color={onBreak ? resolved.warning : theme.textPrimary} tabular>
          {formatStopwatchSeconds(elapsedSec)}
        </AppText>
        <AppText variant="caption" color={theme.textSecondary}>
          {onBreak ? 'Tap End Break when you resume duty' : 'Total break duration logged today'}
        </AppText>
      </View>

      {!onBreak ? (
        <FilterChipBar options={BREAK_TYPES} value={breakType} onChange={setBreakType} />
      ) : null}

      <AppButton
        testID="break-stopwatch-cta"
        label={onBreak ? 'End Break' : `Start ${breakType === 'tea' ? 'Tea' : breakType === 'personal' ? 'Personal' : 'Lunch'} Break`}
        variant={onBreak ? 'danger' : 'soft'}
        loading={busy}
        onPress={() => void handleToggle()}
      />
    </AppCard>
  );
}

export function MonthlyAttendanceSummaryCard({
  records,
}: {
  records: readonly Record<string, unknown>[];
}) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;

  const stats = useMemo(() => {
    const now = new Date();
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const currentMonthRows = records.filter((r) =>
      asStr(r.date || r.attendanceDate || r.createdAt).startsWith(prefix)
    );
    const source = currentMonthRows.length > 0 ? currentMonthRows : records;

    let present = 0;
    let late = 0;
    let halfDay = 0;
    let leave = 0;
    let absent = 0;
    let totalHours = 0;

    for (const r of source) {
      const s = asStr(r.status).toLowerCase();
      if (s === 'present') present += 1;
      else if (s === 'late') late += 1;
      else if (s === 'half_day') halfDay += 1;
      else if (s === 'on_leave' || s === 'leave') leave += 1;
      else if (s === 'absent') absent += 1;
      totalHours += asNum(r.workHours ?? r.totalHours ?? r.hours, 0);
    }

    const attended = present + late + halfDay;
    const denom = attended + absent + leave;
    const ratePct = denom > 0 ? Math.round(((present + late + halfDay * 0.5) / denom) * 100) : 0;
    const avgHours = attended > 0 ? Math.round((totalHours / attended) * 10) / 10 : 0;
    const monthLabel = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    return {
      monthLabel,
      present,
      late,
      halfDay,
      leave,
      ratePct,
      totalHours: Math.round(totalHours * 10) / 10,
      avgHours,
      count: source.length,
    };
  }, [records]);

  return (
    <View style={styles.cardGap}>
      {/* Reference 6.20.36 PM: 4 Colored Pastel KPI Tiles (Present | Absent | Late | Leave) */}
      <View style={styles.kpi4Strip}>
        <View style={[styles.kpi4Tile, { backgroundColor: resolved.bgSuccessSoft }]}>
          <AppSymbol name="checkmark.circle" size={18} color={resolved.success} filled />
          <AppText variant="micro" color={resolved.success}>Present</AppText>
          <AppText variant="h2" color={theme.textPrimary} tabular>{String(stats.present)}</AppText>
          <AppText variant="micro" color={theme.textMuted}>Days</AppText>
        </View>
        <View style={[styles.kpi4Tile, { backgroundColor: resolved.bgDangerSoft }]}>
          <AppSymbol name="xmark.circle" size={18} color={resolved.danger} filled />
          <AppText variant="micro" color={resolved.danger}>Leave</AppText>
          <AppText variant="h2" color={theme.textPrimary} tabular>{String(stats.leave)}</AppText>
          <AppText variant="micro" color={theme.textMuted}>Days</AppText>
        </View>
        <View style={[styles.kpi4Tile, { backgroundColor: resolved.bgWarningSoft }]}>
          <AppSymbol name="clock" size={18} color={resolved.warning} filled />
          <AppText variant="micro" color={resolved.warning}>Late</AppText>
          <AppText variant="h2" color={theme.textPrimary} tabular>{String(stats.late)}</AppText>
          <AppText variant="micro" color={theme.textMuted}>Days</AppText>
        </View>
        <View style={[styles.kpi4Tile, { backgroundColor: resolved.bgInfoSoft }]}>
          <AppSymbol name="calendar" size={18} color={resolved.accentInfo} />
          <AppText variant="micro" color={resolved.accentInfo}>Half Day</AppText>
          <AppText variant="h2" color={theme.textPrimary} tabular>{String(stats.halfDay)}</AppText>
          <AppText variant="micro" color={theme.textMuted}>Days</AppText>
        </View>
      </View>

      {/* Reference 6.20.36 PM: Attendance Overview Donut + Legend */}
      <AppCard padding={16} style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <View>
            <AppText variant="cardTitle" color={theme.textPrimary}>
              Attendance Overview
            </AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              {`${stats.monthLabel} · ${stats.count} logged days`}
            </AppText>
          </View>
          <AppBadge label={`${stats.avgHours}h avg`} tone="info" />
        </View>

        <View style={styles.donutRow}>
          <CircularProgress
            progress={stats.ratePct / 100}
            size={112}
            strokeWidth={11}
            showThumbDot
            color={resolved.brandPrimary}
            accessibilityLabel={`Attendance rate ${stats.ratePct} percent`}
          >
            <AppText variant="h2" color={theme.textPrimary} tabular>
              {`${stats.ratePct}%`}
            </AppText>
            <AppText variant="micro" color={theme.textSecondary}>
              Present Days
            </AppText>
          </CircularProgress>

          <View style={styles.legendList}>
            {[
              { label: 'Present', val: stats.present, color: resolved.success },
              { label: 'On Leave', val: stats.leave, color: resolved.danger },
              { label: 'Late', val: stats.late, color: resolved.warning },
              { label: 'Half Day', val: stats.halfDay, color: resolved.accentInfo },
            ].map((row) => (
              <View key={row.label} style={styles.rowBetween}>
                <View style={styles.legendDotLabel}>
                  <View style={[styles.legendDot, { backgroundColor: row.color }]} />
                  <AppText variant="caption" color={theme.textSecondary}>{row.label}</AppText>
                </View>
                <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                  {String(row.val)}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      </AppCard>

      {/* Reference 6.20.36 PM: Work Summary Breakdown Card */}
      <AppCard padding={16} style={styles.cardGap}>
        <AppText variant="cardTitle" color={theme.textPrimary}>
          Work Summary
        </AppText>
        <View style={styles.summaryTable}>
          <View style={styles.rowBetween}>
            <AppText variant="caption" color={theme.textSecondary}>Total Logged Days</AppText>
            <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>{`${stats.count} Days`}</AppText>
          </View>
          <View style={styles.rowBetween}>
            <AppText variant="caption" color={theme.textSecondary}>Total Work Hours</AppText>
            <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>{`${stats.totalHours} hrs`}</AppText>
          </View>
          <View style={styles.rowBetween}>
            <AppText variant="caption" color={theme.textSecondary}>Average Work Hours</AppText>
            <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>{`${stats.avgHours} hrs / day`}</AppText>
          </View>
        </View>
      </AppCard>
    </View>
  );
}

export function LeaveBalanceProgressCard() {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;

  const balanceQuery = useQuery({
    queryKey: ['ess-leave-balance'],
    queryFn: () => hrmsApi.getLeaveBalance(),
  });

  const rows = useMemo(() => extractLeaveBalances(balanceQuery.data), [balanceQuery.data]);
  const summary = useMemo(() => summarizeLeaveBalances(rows), [rows]);

  if (balanceQuery.isLoading || rows.length === 0) return null;

  const ratio = summary.totalAllocated > 0 ? summary.totalAvailable / summary.totalAllocated : 0;

  return (
    <AppCard padding={16} style={styles.cardGap}>
      <View style={styles.rowBetween}>
        <View style={styles.flexOne}>
          <AppText variant="cardTitle" color={theme.textPrimary}>
            Leave Balances
          </AppText>
          <AppText variant="caption" color={theme.textSecondary} tabular>
            {`${summary.totalAvailable} remaining of ${summary.totalAllocated} annual days`}
          </AppText>
        </View>
        <CircularProgress
          progress={ratio}
          size={58}
          strokeWidth={6}
          color={resolved.brandPrimary}
          accessibilityLabel={`Leave balance ${Math.round(ratio * 100)} percent remaining`}
        >
          <AppText variant="captionSemiBold" color={resolved.brandPrimary} tabular>
            {`${Math.round(ratio * 100)}%`}
          </AppText>
        </CircularProgress>
      </View>

      <View style={styles.balanceList}>
        {rows.slice(0, 6).map((b, idx) => {
          const rowId = asStr(b.id || b.leaveTypeId, String(idx));
          const ltObj = b.leaveType as Record<string, unknown> | undefined;
          const rowName = asStr(b.name || b.leaveTypeName || ltObj?.name, 'Leave');
          const remaining = asNum(b.available ?? b.remaining ?? b.balance, 0);
          const used = asNum(b.used ?? b.taken, 0);
          const total = asNum(b.allocated ?? b.entitled ?? b.total, remaining + used);
          const pct = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
          return (
            <View key={rowId} style={styles.balanceRow}>
              <View style={styles.rowBetween}>
                <AppText variant="captionSemiBold" color={theme.textPrimary}>
                  {rowName}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary} tabular>
                  {`${remaining} / ${total} days`}
                </AppText>
              </View>
              <View style={[styles.barTrack, { backgroundColor: resolved.bgSurfaceAlt }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.round(pct * 100)}%`,
                      backgroundColor: pct <= 0.15 ? resolved.danger : resolved.brandPrimary,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </AppCard>
  );
}

export function LeaveDetailAndCancelModal({
  leave,
  onClose,
}: {
  leave: Record<string, unknown> | null;
  onClose: () => void;
}) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const queryClient = useQueryClient();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    setConfirmingCancel(false);
    setCancelReason('');
  }, [leave]);

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      hrmsApi.cancelLeaveApplication(id, reason),
    onSuccess: async () => {
      notifySuccess();
      showSuccessToast('Leave request cancelled', 'Your leave balance has been updated.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['me-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-leave-balance'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-leave-catalog'] }),
      ]);
      onClose();
    },
    onError: (err: unknown) => {
      notifyError();
      showErrorToast(
        'Cannot cancel leave',
        err instanceof Error ? err.message : 'Unable to cancel this leave request.'
      );
    },
  });

  if (!leave) return null;

  const id = asStr(leave.id);
  const rawStatus = asStr(leave.status, 'PENDING').toUpperCase();
  const canCancel = rawStatus === 'PENDING' || rawStatus === 'APPROVED';
  const leaveName = asStr(
    (leave.leaveType as Record<string, unknown> | undefined)?.name || leave.leaveTypeName,
    'Leave Request'
  );
  const dateRange = `${formatShortDate(leave.startDate)} → ${formatShortDate(leave.endDate)}`;
  const attachmentUrl = asStr(leave.attachmentUrl || leave.documentUrl);
  const steps = buildLeaveApprovalSteps(leave);

  return (
    <Modal
      visible={Boolean(leave)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.modalRoot, { backgroundColor: resolved.bgCanvas }]}>
        <View style={[styles.modalHeader, { borderBottomColor: resolved.borderSubtle }]}>
          <AppText variant="cardTitle" color={theme.textPrimary} style={styles.flexOne}>
            Leave Details
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close leave details"
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: resolved.bgSurfaceAlt }]}
          >
            <AppSymbol name="xmark" size={16} color={resolved.textPrimary} weight="semibold" />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.modalBody} showsVerticalScrollIndicator={false}>
          <AppCard padding={16} style={styles.cardGap}>
            <View style={styles.rowBetween}>
              <AppText variant="h2" color={theme.textPrimary} style={styles.flexOne}>
                {leaveName}
              </AppText>
              <AppBadge label={rawStatus} tone={statusTone(leave.status)} />
            </View>
            <AppText variant="body" color={theme.textSecondary}>
              {dateRange}
            </AppText>
            {leave.reason ? (
              <AppText variant="caption" color={theme.textPrimary}>
                {asStr(leave.reason)}
              </AppText>
            ) : null}
          </AppCard>

          <AppCard padding={16}>
            <ApprovalStepper title="Approval Progress" steps={steps} />
          </AppCard>

          {attachmentUrl ? (
            <AppButton
              label="View Supporting Attachment"
              variant="outline"
              icon={<AppSymbol name="doc" size={16} color={resolved.brandPrimary} />}
              onPress={async () => {
                const res = await openProtectedOrExternalUrl(attachmentUrl, `${leaveName}-attachment`);
                if (!res.opened) {
                  notifyError();
                  showErrorToast('Unable to open attachment', res.fallbackMessage || 'Could not load file.');
                }
              }}
            />
          ) : null}

          {canCancel && id ? (
            confirmingCancel ? (
              <AppCard padding={16} style={styles.cardGap}>
                <AppText variant="cardTitle" color={resolved.danger}>
                  Cancel Leave Request?
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  This withdraws your application and notifies your reporting manager.
                </AppText>
                <AppInput
                  testID="cancel-leave-reason-input"
                  label="Cancellation Reason (Optional)"
                  variant="multiline"
                  value={cancelReason}
                  onChangeText={setCancelReason}
                  placeholder="Share why you are cancelling this leave..."
                  maxLength={200}
                  showCounter
                />
                <View style={styles.rowGap}>
                  <AppButton
                    label="Keep Leave"
                    variant="outline"
                    onPress={() => setConfirmingCancel(false)}
                    style={styles.flexOne}
                  />
                  <AppButton
                    testID="confirm-cancel-leave-btn"
                    label={cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancel'}
                    variant="danger"
                    loading={cancelMutation.isPending}
                    onPress={() => cancelMutation.mutate({ id, reason: cancelReason })}
                    style={styles.flexOne}
                  />
                </View>
              </AppCard>
            ) : (
              <AppButton
                testID="open-cancel-leave-btn"
                label="Cancel Leave Application"
                variant="danger"
                onPress={() => setConfirmingCancel(true)}
              />
            )
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  cardGap: {
    gap: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowAlign: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flexOne: {
    flex: 1,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopwatchBox: {
    paddingVertical: 16,
    paddingHorizontal: 14,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 4,
  },
  donutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  kpi4Strip: {
    flexDirection: 'row',
    gap: 8,
  },
  kpi4Tile: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 18,
    alignItems: 'center',
    gap: 3,
  },
  legendList: {
    flex: 1,
    gap: 10,
  },
  legendDotLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  summaryTable: {
    gap: 10,
  },
  kpiGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiTile: {
    width: '47%',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    gap: 2,
  },
  balanceList: {
    gap: 10,
  },
  balanceRow: {
    gap: 4,
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  modalRoot: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
});
