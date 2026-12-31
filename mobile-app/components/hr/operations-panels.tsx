import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Color, Href, useRouter } from 'expo-router';
import {
  asNum,
  asStr,
  employeeDisplayName,
  formatCurrency,
  formatShortDate,
  statusTone,
} from '@/components/ess/helpers';
import { PayrollHomeHub } from '@/components/hr/payroll-home-hub';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  HatchedBar,
  OvertimeHeatmapGrid,
  type OvertimeHeatmapCell,
  type OvertimeHeatmapRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import {
  CanonicalFileIcon,
  DocFileIcon,
  resolveCanonicalFileKind,
} from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { getLiquidGlassStyle, type ListViewMode, ViewModeToggle } from '@/components/ui/liquid-glass';
import { AttendanceHistoryList } from '@/components/ess/attendance-history-list';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SharedElementSource,
  SpringDraggableCard,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import {
  ApprovalCardSkeleton,
  AttendanceLogSkeleton,
  EmployeeRowSkeleton,
  PayrollSkeleton,
  SkeletonCrossfade,
} from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { GroupStackedAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/services/api';
import { chatApi } from '@/services/chat-api';
import { hrmsApi } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { openMailComposer, openPhoneDialer } from '@/utils/external-links';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';

function ActionButtons({
  onApprove,
  onReject,
  disabled,
}: {
  onApprove: () => void;
  onReject: () => void;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  return (
    <View style={styles.actionRow}>
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="Approve"
        onPress={onApprove}
        style={[styles.actionBtn, { backgroundColor: theme.bgSuccessSoft }]}
      >
        <AppSymbol name="checkmark" size={15} color={theme.success} weight="semibold" />
      </Pressable>
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="Reject"
        onPress={onReject}
        style={[styles.actionBtn, { backgroundColor: theme.bgDangerSoft }]}
      >
        <AppSymbol name="xmark" size={15} color={theme.danger} weight="semibold" />
      </Pressable>
    </View>
  );
}

const APPROVAL_TABS: readonly {
  key: 'unified' | 'leaves' | 'regs' | 'profile' | 'expenses' | 'logs';
  label: string;
}[] = [
  { key: 'unified', label: 'Unified Queue' },
  { key: 'leaves', label: 'Leaves' },
  { key: 'regs', label: 'Regularize' },
  { key: 'profile', label: 'Profile Diff' },
  { key: 'expenses', label: 'Claims' },
  { key: 'logs', label: 'Decision Logs' },
];

const CHANGE_CHECKLIST_OPTIONS = [
  'Missing or unclear supporting documents',
  'Dates or shift hours need correction',
  'Provide clearer reason / business justification',
  'Review requested category or values',
] as const;

export function HrApprovalsPanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const setApprovalConfirm = useSheetStore((s) => s.setApprovalConfirm);
  const [tab, setTab] = useState<'unified' | 'leaves' | 'regs' | 'profile' | 'expenses' | 'logs'>('unified');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'ALL' | 'APPROVED' | 'REJECTED' | 'CHANGES'>('PENDING');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [decisionNotice, setDecisionNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  const [quickApproveState, setQuickApproveState] = useState<MorphButtonState>('idle');

  const unifiedQuery = useQuery({
    queryKey: ['hr-unified-inbox'],
    queryFn: () => hrmsApi.getUnifiedInbox(),
  });

  const leavesQuery = useQuery({
    queryKey: ['hr-leave-apps-pending'],
    queryFn: () => hrmsApi.getHrLeaveApplications('pending'),
    enabled: tab === 'leaves',
  });
  const regsQuery = useQuery({
    queryKey: ['hr-regs'],
    queryFn: () => hrmsApi.getHrRegularizations(),
    enabled: tab === 'regs',
  });
  const profileQuery = useQuery({
    queryKey: ['hr-profile-changes'],
    queryFn: () => hrmsApi.getHrProfileChangeRequests(),
    enabled: tab === 'profile',
  });
  const reimbQuery = useQuery({
    queryKey: ['hr-reimbursements'],
    queryFn: () => hrmsApi.getHrReimbursements(),
    enabled: tab === 'expenses',
  });

  const handleDecisionError = async (err: unknown, invalidateKey: string) => {
    if (err instanceof ApiError && (err.status === 409 || err.code === 'ALREADY_DECIDED')) {
      void notifySuccess();
      setDecisionNotice({
        tone: 'warning',
        text: 'This request was already decided by another approver. Queue refreshed.',
      });
      await queryClient.invalidateQueries({ queryKey: [invalidateKey] });
      return;
    }
    void notifyError();
    setDecisionNotice({
      tone: 'danger',
      text: err instanceof Error ? err.message : 'Unable to process approval decision.',
    });
  };

  const leaveMut = useMutation({
    mutationFn: ({ id, action, remarks }: { id: string; action: 'approve' | 'reject'; remarks?: string }) =>
      hrmsApi.actionHrLeaveApplication(id, action, remarks),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDecisionNotice({ tone: 'success', text: `Leave ${vars.action === 'approve' ? 'approved' : 'rejected'}.` });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-leave-apps-pending'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-leave-apps'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-leave-balances'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-unified-inbox'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-dashboard'] }),
      ]);
    },
    onError: (err) => void handleDecisionError(err, 'hr-leave-apps-pending'),
  });

  const regMut = useMutation({
    mutationFn: ({ id, action, remarks }: { id: string; action: 'approve' | 'reject'; remarks?: string }) =>
      hrmsApi.actionHrRegularization(id, action, remarks),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDecisionNotice({ tone: 'success', text: `Regularization ${vars.action === 'approve' ? 'approved' : 'rejected'}.` });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-regs'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-regularizations'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-unified-inbox'] }),
      ]);
    },
    onError: (err) => void handleDecisionError(err, 'hr-regs'),
  });

  const profMut = useMutation({
    mutationFn: ({
      id,
      action,
      remarks,
    }: {
      id: string;
      action: 'approve' | 'reject' | 'request_correction';
      remarks?: string;
    }) => hrmsApi.actionHrProfileChangeRequest(id, action, remarks),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDecisionNotice({
        tone: 'success',
        text:
          vars.action === 'approve'
            ? 'Profile change approved.'
            : vars.action === 'request_correction'
              ? 'Correction requested for profile change.'
              : 'Profile change rejected.',
      });
      await queryClient.invalidateQueries({ queryKey: ['hr-profile-changes'] });
    },
    onError: (err) => void handleDecisionError(err, 'hr-profile-changes'),
  });

  const reimbMut = useMutation({
    mutationFn: ({ id, status, remarks }: { id: string; status: 'approved' | 'rejected'; remarks?: string }) =>
      hrmsApi.actionHrReimbursement(id, status, remarks),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDecisionNotice({ tone: 'success', text: `Claim ${vars.status}.` });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-reimbursements'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-unified-inbox'] }),
      ]);
    },
    onError: (err) => void handleDecisionError(err, 'hr-reimbursements'),
  });

  const unifiedMut = useMutation({
    mutationFn: (vars: {
      source: string;
      id: string;
      action: 'approve' | 'reject' | 'changes';
      comment?: string;
      checklist?: string[];
    }) =>
      hrmsApi.actUnifiedInbox(vars.source, vars.id, {
        action: vars.action,
        comment: vars.comment,
        checklist: vars.checklist,
      }),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDecisionNotice({
        tone: 'success',
        text:
          vars.action === 'approve'
            ? 'Item approved and logged.'
            : vars.action === 'changes'
              ? 'Change request sent back and logged.'
              : 'Item rejected and logged.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-unified-inbox'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-leave-apps-pending'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-leave-apps'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-regs'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-regularizations'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-profile-changes'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-reimbursements'] }),
      ]);
    },
    onError: (err) => void handleDecisionError(err, 'hr-unified-inbox'),
  });

  const openApprovalPopup = (opts: {
    requesterName: string;
    requestType: string;
    summary: string;
    action: 'approve' | 'reject' | 'changes';
    profileDiff?: {
      oldValues?: Record<string, unknown>;
      newValues?: Record<string, unknown>;
    };
    onConfirm: (remarks: string, checklist?: string[]) => Promise<void>;
  }) => {
    void impactLight();
    setApprovalConfirm({
      title:
        opts.action === 'approve'
          ? `Approve ${opts.requestType}`
          : opts.action === 'changes'
            ? `Request Changes · ${opts.requestType}`
            : `Reject ${opts.requestType}`,
      requesterName: opts.requesterName,
      requestType: opts.requestType,
      summary: opts.summary,
      action: opts.action,
      requireRemarksOnReject: true,
      checklistOptions: CHANGE_CHECKLIST_OPTIONS,
      profileDiff: opts.profileDiff,
      onConfirm: opts.onConfirm,
    });
    router.push('/sheets/approval-confirm' as Href);
  };

  const pendingLeaves = useMemo(
    () => (leavesQuery.data || []).filter((lv) => asStr(lv.status, 'PENDING').toUpperCase() === 'PENDING' && Boolean(asStr(lv.id))),
    [leavesQuery.data]
  );

  const unifiedItems = useMemo(() => {
    const raw = unifiedQuery.data?.items || [];
    const q = searchQuery.trim().toLowerCase();
    return raw.filter((item) => {
      const st = asStr(item.status, 'PENDING').toUpperCase();
      if (statusFilter === 'PENDING' && !st.includes('PENDING') && !st.includes('SUBMITTED') && st !== 'ATTENTION') {
        return false;
      }
      if (statusFilter === 'APPROVED' && !st.includes('APPROV')) return false;
      if (statusFilter === 'REJECTED' && !st.includes('REJECT') && !st.includes('DECLIN')) return false;
      if (statusFilter === 'CHANGES' && !st.includes('CHANGE') && !st.includes('CORRECT')) return false;

      const dtStr = asStr(item.createdAt || item.decidedAt);
      if (yearFilter !== 'ALL' || monthFilter !== 'ALL') {
        const dt = dtStr ? new Date(dtStr) : null;
        if (!dt || Number.isNaN(dt.getTime())) return false;
        if (yearFilter !== 'ALL' && String(dt.getFullYear()) !== yearFilter) return false;
        if (monthFilter !== 'ALL' && String(dt.getMonth() + 1) !== monthFilter) return false;
      }

      if (q) {
        const hay = `${asStr(item.title)} ${asStr(item.subtitle)} ${asStr(item.module)} ${asStr(item.department)} ${asStr(item.reason)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [monthFilter, searchQuery, statusFilter, unifiedQuery.data?.items, yearFilter]);

  const filteredLogs = useMemo(() => {
    const raw = unifiedQuery.data?.decisionLogs || [];
    const q = searchQuery.trim().toLowerCase();
    return raw.filter((log) => {
      const dtStr = asStr(log.createdAt);
      if (yearFilter !== 'ALL' || monthFilter !== 'ALL') {
        const dt = dtStr ? new Date(dtStr) : null;
        if (!dt || Number.isNaN(dt.getTime())) return false;
        if (yearFilter !== 'ALL' && String(dt.getFullYear()) !== yearFilter) return false;
        if (monthFilter !== 'ALL' && String(dt.getMonth() + 1) !== monthFilter) return false;
      }
      if (q) {
        const hay = `${asStr(log.title)} ${asStr(log.actor)} ${asStr(log.comment)} ${asStr(log.status)} ${asStr(log.module)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [monthFilter, searchQuery, unifiedQuery.data?.decisionLogs, yearFilter]);

  const PAGE_SIZE = 15;
  const activePagedItems = tab === 'logs' ? filteredLogs : unifiedItems;
  const totalPages = Math.max(1, Math.ceil(activePagedItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedSlice = activePagedItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const currentYear = new Date().getFullYear();
  const yearChoices = ['ALL', String(currentYear), String(currentYear - 1)];

  const handleQuickApproveTopLeave = async () => {
    const first = pendingLeaves[0];
    if (!first) return;
    const id = asStr(first.id);
    if (!id) return;
    setQuickApproveState('loading');
    try {
      await leaveMut.mutateAsync({ id, action: 'approve' });
      setQuickApproveState('success');
      setTimeout(() => setQuickApproveState('idle'), 1400);
    } catch {
      setQuickApproveState('error');
      setTimeout(() => setQuickApproveState('idle'), 1800);
    }
  };

  return (
    <MotionLayoutView style={styles.stack}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      >
        {APPROVAL_TABS.map((opt) => {
          const active = tab === opt.key;
          return (
            <Pressable
              key={opt.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                void impactLight();
                setDecisionNotice(null);
                setPage(1);
                setTab(opt.key);
              }}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: Radius.full,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: active ? theme.brandPrimary : theme.border,
                backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                justifyContent: 'center',
              }}
            >
              <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textSecondary}>
                {opt.label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {(tab === 'unified' || tab === 'logs') ? (
        <AppCard padding={12} style={{ gap: 10 }}>
          <TextInput
            value={searchQuery}
            onChangeText={(txt) => {
              setSearchQuery(txt);
              setPage(1);
            }}
            placeholder={tab === 'logs' ? 'Search permanent decision logs...' : 'Search employee, module, or reason...'}
            placeholderTextColor={theme.textMuted}
            style={{
              minHeight: 44,
              borderRadius: Radius.md,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: theme.border,
              backgroundColor: theme.bgCanvas,
              color: theme.textPrimary,
              paddingHorizontal: 12,
              fontSize: 16,
            }}
          />
          {tab === 'unified' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(['PENDING', 'ALL', 'APPROVED', 'CHANGES', 'REJECTED'] as const).map((st) => {
                const active = statusFilter === st;
                return (
                  <Pressable
                    key={st}
                    onPress={() => {
                      setStatusFilter(st);
                      setPage(1);
                    }}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 12,
                      borderRadius: Radius.full,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: active ? theme.brandPrimary : theme.border,
                      backgroundColor: active ? theme.bgBrandSoft : theme.bgCanvas,
                      justifyContent: 'center',
                    }}
                  >
                    <AppText variant="micro" color={active ? theme.brandPrimary : theme.textSecondary}>
                      {st === 'CHANGES' ? 'CHANGES REQ.' : st}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {yearChoices.map((yr) => {
              const active = yearFilter === yr;
              return (
                <Pressable
                  key={`yr-${yr}`}
                  onPress={() => {
                    setYearFilter(yr);
                    setPage(1);
                  }}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 12,
                    borderRadius: Radius.full,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: active ? theme.accentInfo : theme.border,
                    backgroundColor: active ? theme.bgInfoSoft : theme.bgCanvas,
                    justifyContent: 'center',
                  }}
                >
                  <AppText variant="micro" color={active ? theme.accentInfo : theme.textSecondary}>
                    {yr === 'ALL' ? 'All Years' : yr}
                  </AppText>
                </Pressable>
              );
            })}
            {(['ALL', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const).map((m) => {
              const active = monthFilter === m;
              return (
                <Pressable
                  key={`mo-${m}`}
                  onPress={() => {
                    setMonthFilter(m);
                    setPage(1);
                  }}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 10,
                    borderRadius: Radius.full,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: active ? theme.accentInfo : theme.border,
                    backgroundColor: active ? theme.bgInfoSoft : theme.bgCanvas,
                    justifyContent: 'center',
                  }}
                >
                  <AppText variant="micro" color={active ? theme.accentInfo : theme.textSecondary}>
                    {m === 'ALL' ? 'All Months' : `M${m}`}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </AppCard>
      ) : null}

      <MotionPresence visible={Boolean(decisionNotice)}>
        {decisionNotice ? (
          <View
            style={[
              styles.noticeBanner,
              {
                backgroundColor:
                  decisionNotice.tone === 'success'
                    ? theme.bgSuccessSoft
                    : decisionNotice.tone === 'warning'
                      ? theme.bgWarningSoft
                      : theme.bgDangerSoft,
              },
            ]}
          >
            <AppText
              variant="captionSemiBold"
              color={
                decisionNotice.tone === 'success'
                  ? theme.success
                  : decisionNotice.tone === 'warning'
                    ? theme.warning
                    : theme.danger
              }
              style={styles.flex}
            >
              {decisionNotice.text}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss approval status"
              hitSlop={8}
              onPress={() => setDecisionNotice(null)}
            >
              <AppSymbol name="xmark" size={13} color={theme.textMuted} weight="semibold" />
            </Pressable>
          </View>
        ) : null}
      </MotionPresence>

      {tab === 'unified' ? (
        <SkeletonCrossfade isLoading={unifiedQuery.isLoading} skeleton={<ApprovalCardSkeleton count={4} />}>
          {unifiedQuery.isError ? (
            <ErrorState message="Unable to load unified approval inbox." onRetry={() => void unifiedQuery.refetch()} />
          ) : pagedSlice.length === 0 ? (
            <EmptyState
              illustration="leave-requests"
              title="No Unified Items Found"
              message="Try clearing status or month filters to view archived decisions."
            />
          ) : (
            <MotionLayoutView style={styles.stack}>
              {pagedSlice.map((item, idx) => {
                const id = asStr(item.id);
                const source = asStr(item.source, 'workflow');
                const st = asStr(item.status, 'PENDING').toUpperCase();
                const actionable =
                  (st.includes('PENDING') || st.includes('SUBMITTED') || st.includes('CHANGE') || st.includes('CORRECT')) &&
                  source !== 'alert' &&
                  Boolean(id);
                const pc = item.profileChange as
                  | {
                      employeeName?: string;
                      oldValues?: Record<string, unknown>;
                      newValues?: Record<string, unknown>;
                    }
                  | undefined;
                const diffKeys = pc?.newValues ? Object.keys(pc.newValues) : [];
                return (
                  <AppCard key={`${source}-${id || idx}`} padding={14} style={{ gap: 10 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <AppText variant="micro" color={theme.textMuted}>
                        {asStr(item.module || item.category, source).toUpperCase()} · {asStr(item.department, 'Org')}
                      </AppText>
                      <AppBadge label={st} tone={statusTone(st)} />
                    </View>
                    <AppText variant="bodySemiBold">{asStr(item.title, 'Approval Item')}</AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {asStr(item.subtitle)} {item.reason ? `· ${asStr(item.reason)}` : ''}
                    </AppText>
                    {diffKeys.length > 0 ? (
                      <View
                        style={{
                          padding: 10,
                          borderRadius: Radius.md,
                          backgroundColor: theme.bgCanvas,
                          gap: 4,
                        }}
                      >
                        {diffKeys.map((dk) => (
                          <AppText key={dk} variant="micro" color={theme.textSecondary}>
                            {dk}: {asStr(pc?.oldValues?.[dk], '(Empty)')} → {asStr(pc?.newValues?.[dk], '(Cleared)')}
                          </AppText>
                        ))}
                      </View>
                    ) : null}
                    {item.decidedBy || item.decisionComment ? (
                      <AppText variant="micro" color={theme.textMuted}>
                        {item.decidedBy ? `Reviewed by ${asStr(item.decidedBy)}` : ''}
                        {item.decisionComment ? ` · "${asStr(item.decisionComment)}"` : ''}
                      </AppText>
                    ) : null}
                    {actionable ? (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <AppButton
                          label="Approve"
                          variant="success"
                          style={styles.flex}
                          disabled={unifiedMut.isPending}
                          onPress={() =>
                            openApprovalPopup({
                              requesterName: asStr(pc?.employeeName || item.title, 'Employee'),
                              requestType: asStr(item.module, 'Request'),
                              summary: asStr(item.reason || item.subtitle || item.title),
                              action: 'approve',
                              profileDiff: pc ? { oldValues: pc.oldValues, newValues: pc.newValues } : undefined,
                              onConfirm: async (remarks) => {
                                await unifiedMut.mutateAsync({
                                  source,
                                  id,
                                  action: 'approve',
                                  comment: remarks,
                                });
                              },
                            })
                          }
                        />
                        <AppButton
                          label="Changes"
                          variant="soft"
                          style={styles.flex}
                          disabled={unifiedMut.isPending}
                          onPress={() =>
                            openApprovalPopup({
                              requesterName: asStr(pc?.employeeName || item.title, 'Employee'),
                              requestType: asStr(item.module, 'Request'),
                              summary: asStr(item.reason || item.subtitle || item.title),
                              action: 'changes',
                              profileDiff: pc ? { oldValues: pc.oldValues, newValues: pc.newValues } : undefined,
                              onConfirm: async (remarks, checklist) => {
                                await unifiedMut.mutateAsync({
                                  source,
                                  id,
                                  action: 'changes',
                                  comment: remarks,
                                  checklist,
                                });
                              },
                            })
                          }
                        />
                        <AppButton
                          label="Reject"
                          variant="danger"
                          style={styles.flex}
                          disabled={unifiedMut.isPending}
                          onPress={() =>
                            openApprovalPopup({
                              requesterName: asStr(pc?.employeeName || item.title, 'Employee'),
                              requestType: asStr(item.module, 'Request'),
                              summary: asStr(item.reason || item.subtitle || item.title),
                              action: 'reject',
                              profileDiff: pc ? { oldValues: pc.oldValues, newValues: pc.newValues } : undefined,
                              onConfirm: async (remarks) => {
                                await unifiedMut.mutateAsync({
                                  source,
                                  id,
                                  action: 'reject',
                                  comment: remarks,
                                });
                              },
                            })
                          }
                        />
                      </View>
                    ) : null}
                  </AppCard>
                );
              })}
              {totalPages > 1 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <AppButton
                    label="Prev"
                    variant="outline"
                    disabled={safePage <= 1}
                    onPress={() => setPage((p) => Math.max(1, p - 1))}
                  />
                  <AppText variant="captionSemiBold" tabular>
                    Page {safePage} / {totalPages}
                  </AppText>
                  <AppButton
                    label="Next"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                  />
                </View>
              ) : null}
            </MotionLayoutView>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'logs' ? (
        <SkeletonCrossfade isLoading={unifiedQuery.isLoading} skeleton={<ApprovalCardSkeleton count={4} />}>
          {pagedSlice.length === 0 ? (
            <EmptyState
              illustration="leave-requests"
              title="No Decision Logs"
              message="Approved, rejected, and change-requested decisions stay permanently logged here."
            />
          ) : (
            <MotionLayoutView style={styles.stack}>
              <GroupedSection header={`Permanent Decision Logs (${filteredLogs.length})`}>
                {pagedSlice.map((log, idx) => {
                  const st = asStr(log.status, 'UPDATED').toUpperCase();
                  return (
                    <GroupedRow
                      key={asStr(log.id) || String(idx)}
                      title={asStr(log.title, 'Approval Decision')}
                      subtitle={`${asStr(log.actor, 'Admin')} · ${formatShortDate(log.createdAt)}${
                        log.comment ? ` · "${asStr(log.comment)}"` : ''
                      }`}
                      trailing={<AppBadge label={st} tone={statusTone(st)} />}
                      isLast={idx === pagedSlice.length - 1}
                    />
                  );
                })}
              </GroupedSection>
              {totalPages > 1 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <AppButton
                    label="Prev"
                    variant="outline"
                    disabled={safePage <= 1}
                    onPress={() => setPage((p) => Math.max(1, p - 1))}
                  />
                  <AppText variant="captionSemiBold" tabular>
                    Page {safePage} / {totalPages}
                  </AppText>
                  <AppButton
                    label="Next"
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                  />
                </View>
              ) : null}
            </MotionLayoutView>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'leaves' ? (
        <SkeletonCrossfade isLoading={leavesQuery.isLoading} skeleton={<ApprovalCardSkeleton count={3} />}>
          {leavesQuery.isError ? (
            <ErrorState message="Unable to load leave approvals." onRetry={() => void leavesQuery.refetch()} />
          ) : (leavesQuery.data || []).length === 0 ? (
            <EmptyState illustration="leave-requests" title="No Pending Leaves" message="All employee leave applications are up to date." />
          ) : (
            <MotionLayoutView style={styles.stack}>
              {pendingLeaves.length > 0 ? (
                <StaggerReveal index={0}>
                  <AppCard padding={12} style={styles.quickActionCard}>
                    <View style={styles.quickActionHead}>
                      <View style={styles.flex}>
                        <AppText variant="captionSemiBold" color={theme.textPrimary}>
                          Swipe rows right to approve · left to reject
                        </AppText>
                        <View style={styles.inlineMetricRow}>
                          <RollingNumber value={pendingLeaves.length} variant="micro" color={theme.brandPrimary} />
                          <AppText variant="micro" color={theme.textSecondary}>
                            pending in queue
                          </AppText>
                        </View>
                      </View>
                    </View>
                    <MorphActionButton
                      testID="hr-approvals-quick-approve"
                      state={quickApproveState}
                      idleLabel={`Approve Next (${employeeDisplayName(pendingLeaves[0]).split(' ')[0]})`}
                      loadingLabel="Approving…"
                      successLabel="Approved"
                      errorLabel="Retry Approval"
                      icon="checkmark.circle"
                      onPress={() => void handleQuickApproveTopLeave()}
                    />
                  </AppCard>
                </StaggerReveal>
              ) : null}
              <GroupedSection header="Leave Approval Queue">
                {(leavesQuery.data || []).map((lv, idx) => {
                  const id = asStr(lv.id);
                  const st = asStr(lv.status, 'PENDING').toUpperCase();
                  const isPending = st === 'PENDING';
                  const triggerApprove = () =>
                    openApprovalPopup({
                      requesterName: employeeDisplayName(lv),
                      requestType: 'Leave Request',
                      summary: `${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)} · ${asStr(lv.reason, 'Leave')}`,
                      action: 'approve',
                      onConfirm: async (remarks) => {
                        await leaveMut.mutateAsync({ id, action: 'approve', remarks });
                      },
                    });
                  const triggerReject = () =>
                    openApprovalPopup({
                      requesterName: employeeDisplayName(lv),
                      requestType: 'Leave Request',
                      summary: `${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)} · ${asStr(lv.reason, 'Leave')}`,
                      action: 'reject',
                      onConfirm: async (remarks) => {
                        await leaveMut.mutateAsync({ id, action: 'reject', remarks });
                      },
                    });
                  return (
                    <StaggerReveal key={id || String(idx)} index={Math.min(idx, 7)} layout>
                      <SpringDraggableCard
                        onSwipeRight={isPending && id ? triggerApprove : undefined}
                        onSwipeLeft={isPending && id ? triggerReject : undefined}
                      >
                        <GroupedRow
                          title={employeeDisplayName(lv)}
                          subtitle={`${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)} · ${asStr(lv.reason, 'Leave')}`}
                          trailing={
                            isPending && id ? (
                              <ActionButtons
                                disabled={leaveMut.isPending}
                                onApprove={triggerApprove}
                                onReject={triggerReject}
                              />
                            ) : (
                              <AppBadge label={st} tone={statusTone(st)} />
                            )
                          }
                          isLast={idx === (leavesQuery.data || []).length - 1}
                        />
                      </SpringDraggableCard>
                    </StaggerReveal>
                  );
                })}
              </GroupedSection>
            </MotionLayoutView>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'regs' ? (
        <SkeletonCrossfade isLoading={regsQuery.isLoading} skeleton={<ApprovalCardSkeleton count={3} />}>
          {regsQuery.isError ? (
            <ErrorState message="Unable to load regularizations." onRetry={() => void regsQuery.refetch()} />
          ) : (regsQuery.data || []).length === 0 ? (
            <EmptyState illustration="shifts" title="No Regularizations" message="Attendance correction requests will appear here." />
          ) : (
            <GroupedSection header="Regularization Queue">
              {(regsQuery.data || []).map((r, idx) => {
                const id = asStr(r.id);
                const st = asStr(r.status, 'PENDING').toUpperCase();
                const isPending = st === 'PENDING';
                const triggerApprove = () =>
                  openApprovalPopup({
                    requesterName: employeeDisplayName(r),
                    requestType: 'Attendance Regularization',
                    summary: `${formatShortDate(r.attendanceDate || r.date)} · ${asStr(r.reason, 'Missed punch')}`,
                    action: 'approve',
                    onConfirm: async (remarks) => {
                      await regMut.mutateAsync({ id, action: 'approve', remarks });
                    },
                  });
                const triggerReject = () =>
                  openApprovalPopup({
                    requesterName: employeeDisplayName(r),
                    requestType: 'Attendance Regularization',
                    summary: `${formatShortDate(r.attendanceDate || r.date)} · ${asStr(r.reason, 'Missed punch')}`,
                    action: 'reject',
                    onConfirm: async (remarks) => {
                      await regMut.mutateAsync({ id, action: 'reject', remarks });
                    },
                  });
                return (
                  <StaggerReveal key={id || String(idx)} index={Math.min(idx, 7)} layout>
                    <SpringDraggableCard
                      onSwipeRight={isPending && id ? triggerApprove : undefined}
                      onSwipeLeft={isPending && id ? triggerReject : undefined}
                    >
                      <GroupedRow
                        title={employeeDisplayName(r)}
                        subtitle={`${formatShortDate(r.attendanceDate || r.date)} · ${asStr(r.reason, 'Missed punch')}`}
                        trailing={
                          isPending && id ? (
                            <ActionButtons
                              disabled={regMut.isPending}
                              onApprove={triggerApprove}
                              onReject={triggerReject}
                            />
                          ) : (
                            <AppBadge label={st} tone={statusTone(st)} />
                          )
                        }
                        isLast={idx === (regsQuery.data || []).length - 1}
                      />
                    </SpringDraggableCard>
                  </StaggerReveal>
                );
              })}
            </GroupedSection>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'profile' ? (
        <SkeletonCrossfade isLoading={profileQuery.isLoading} skeleton={<ApprovalCardSkeleton count={3} />}>
          {profileQuery.isError ? (
            <ErrorState message="Unable to load profile change requests." onRetry={() => void profileQuery.refetch()} />
          ) : (profileQuery.data || []).length === 0 ? (
            <EmptyState illustration="teams" title="No Profile Changes" message="Employee profile update requests will appear here." />
          ) : (
            <GroupedSection header="Profile Change Requests">
              {(profileQuery.data || []).map((p, idx) => {
                const id = asStr(p.id);
                const st = asStr(p.status, 'PENDING').toUpperCase();
                const isPending = st === 'PENDING';
                const triggerApprove = () =>
                  openApprovalPopup({
                    requesterName: employeeDisplayName(p),
                    requestType: `Profile Update (${asStr(p.fieldCategory, 'Profile')})`,
                    summary: asStr(p.reason, formatShortDate(p.createdAt)),
                    action: 'approve',
                    profileDiff: {
                      oldValues: (p.oldValues as Record<string, unknown>) || {},
                      newValues: (p.newValues as Record<string, unknown>) || {},
                    },
                    onConfirm: async (remarks) => {
                      await profMut.mutateAsync({ id, action: 'approve', remarks });
                    },
                  });
                const triggerReject = () =>
                  openApprovalPopup({
                    requesterName: employeeDisplayName(p),
                    requestType: `Profile Update (${asStr(p.fieldCategory, 'Profile')})`,
                    summary: asStr(p.reason, formatShortDate(p.createdAt)),
                    action: 'reject',
                    profileDiff: {
                      oldValues: (p.oldValues as Record<string, unknown>) || {},
                      newValues: (p.newValues as Record<string, unknown>) || {},
                    },
                    onConfirm: async (remarks) => {
                      await profMut.mutateAsync({ id, action: 'reject', remarks });
                    },
                  });
                return (
                  <StaggerReveal key={id || String(idx)} index={Math.min(idx, 7)} layout>
                    <SpringDraggableCard
                      onSwipeRight={isPending && id ? triggerApprove : undefined}
                      onSwipeLeft={isPending && id ? triggerReject : undefined}
                    >
                      <GroupedRow
                        title={`${employeeDisplayName(p)} · ${asStr(p.fieldCategory, 'Profile')}`}
                        subtitle={asStr(p.reason, formatShortDate(p.createdAt))}
                        trailing={
                          isPending && id ? (
                            <ActionButtons
                              disabled={profMut.isPending}
                              onApprove={triggerApprove}
                              onReject={triggerReject}
                            />
                          ) : (
                            <AppBadge label={st} tone={statusTone(st)} />
                          )
                        }
                        isLast={idx === (profileQuery.data || []).length - 1}
                      />
                    </SpringDraggableCard>
                  </StaggerReveal>
                );
              })}
            </GroupedSection>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'expenses' ? (
        <SkeletonCrossfade isLoading={reimbQuery.isLoading} skeleton={<ApprovalCardSkeleton count={3} />}>
          {reimbQuery.isError ? (
            <ErrorState message="Unable to load expense claims." onRetry={() => void reimbQuery.refetch()} />
          ) : (reimbQuery.data || []).length === 0 ? (
            <EmptyState illustration="expenses" title="No Pending Claims" message="Employee reimbursement claims will appear here." />
          ) : (
            <GroupedSection header="Reimbursement Claims">
              {(reimbQuery.data || []).map((c, idx) => {
                const id = asStr(c.id);
                const st = asStr(c.status, 'PENDING').toUpperCase();
                const isPending = st === 'PENDING' || st === 'SUBMITTED';
                const triggerApprove = () =>
                  openApprovalPopup({
                    requesterName: employeeDisplayName(c),
                    requestType: 'Reimbursement Claim',
                    summary: `${asStr(c.title, 'Claim')} · ${formatCurrency(asNum(c.amount, 0))} · ${formatShortDate(c.expenseDate || c.createdAt)}`,
                    action: 'approve',
                    onConfirm: async (remarks) => {
                      await reimbMut.mutateAsync({ id, status: 'approved', remarks });
                    },
                  });
                const triggerReject = () =>
                  openApprovalPopup({
                    requesterName: employeeDisplayName(c),
                    requestType: 'Reimbursement Claim',
                    summary: `${asStr(c.title, 'Claim')} · ${formatCurrency(asNum(c.amount, 0))} · ${formatShortDate(c.expenseDate || c.createdAt)}`,
                    action: 'reject',
                    onConfirm: async (remarks) => {
                      await reimbMut.mutateAsync({ id, status: 'rejected', remarks });
                    },
                  });
                return (
                  <StaggerReveal key={id || String(idx)} index={Math.min(idx, 7)} layout>
                    <SpringDraggableCard
                      onSwipeRight={isPending && id ? triggerApprove : undefined}
                      onSwipeLeft={isPending && id ? triggerReject : undefined}
                    >
                      <GroupedRow
                        title={`${employeeDisplayName(c)} · ${asStr(c.title, 'Claim')}`}
                        subtitle={`${formatCurrency(asNum(c.amount, 0))} · ${formatShortDate(c.expenseDate || c.createdAt)}`}
                        trailing={
                          isPending && id ? (
                            <ActionButtons
                              disabled={reimbMut.isPending}
                              onApprove={triggerApprove}
                              onReject={triggerReject}
                            />
                          ) : (
                            <AppBadge label={st} tone={statusTone(st)} />
                          )
                        }
                        isLast={idx === (reimbQuery.data || []).length - 1}
                      />
                    </SpringDraggableCard>
                  </StaggerReveal>
                );
              })}
            </GroupedSection>
          )}
        </SkeletonCrossfade>
      ) : null}
    </MotionLayoutView>
  );
}

export function HrEmployeesPanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentUser = useAppStore((s) => s.user);
  const [tab, setTab] = useState<'employees' | 'departments'>('employees');
  const [viewMode, setViewMode] = useState<ListViewMode>('list');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pageLimit, setPageLimit] = useState(25);
  const [openingChatKey, setOpeningChatKey] = useState<string | null>(null);
  const [chatNotice, setChatNotice] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPageLimit(25);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const employeesQuery = useQuery({
    queryKey: ['hr-employees', debouncedSearch, pageLimit],
    queryFn: () =>
      hrmsApi.getHrEmployees({
        search: debouncedSearch || undefined,
        page: 1,
        limit: pageLimit,
      }),
  });

  const chatContactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => chatApi.getContacts(),
    staleTime: 60_000,
  });

  const orgQuery = useQuery({
    queryKey: ['hr-org-structure'],
    queryFn: () => hrmsApi.getHrOrgStructure(),
    enabled: tab === 'departments',
  });

  const openChatMutation = useMutation({
    mutationFn: async (target: {
      rowKey: string;
      targetUserId: string;
      name: string;
      avatarUrl: string | null;
    }) => {
      setOpeningChatKey(target.rowKey);
      setChatNotice(null);
      const res = await chatApi.createDirectConversation(target.targetUserId);
      return { res, target };
    },
    onSuccess: ({ res, target }) => {
      setOpeningChatKey(null);
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      router.push({
        pathname: '/chat/[threadId]' as never,
        params: {
          threadId: res.threadId,
          name: res.name || target.name,
          type: 'direct',
          avatarUrl: res.avatarUrl || target.avatarUrl || '',
          targetUserId: res.targetUserId || target.targetUserId,
        },
      });
    },
    onError: (err) => {
      setOpeningChatKey(null);
      void notifyError();
      setChatNotice(err instanceof Error ? err.message : 'Unable to open direct chat.');
    },
  });

  const contactLookups = useMemo(() => {
    const byEmail = new Map<string, { userId: string; avatarUrl: string | null }>();
    const byName = new Map<string, { userId: string; avatarUrl: string | null }>();
    for (const c of chatContactsQuery.data || []) {
      if (!c.userId) continue;
      if (c.email) byEmail.set(c.email.trim().toLowerCase(), { userId: c.userId, avatarUrl: c.avatarUrl || null });
      if (c.name) byName.set(c.name.trim().toLowerCase(), { userId: c.userId, avatarUrl: c.avatarUrl || null });
    }
    return { byEmail, byName };
  }, [chatContactsQuery.data]);

  const list = employeesQuery.data || [];

  const deptGroups = useMemo(() => {
    const map = new Map<string, Record<string, unknown>[]>();
    list.slice(0, 50).forEach((emp) => {
      const dept =
        asStr((emp.department as Record<string, unknown> | undefined)?.name) ||
        asStr(emp.departmentName) ||
        'General';
      const arr = map.get(dept) || [];
      arr.push(emp);
      map.set(dept, arr);
    });
    return Array.from(map.entries());
  }, [list]);

  const orgDepts = Array.isArray(orgQuery.data?.departments)
    ? (orgQuery.data?.departments as Record<string, unknown>[])
    : [];

  const deptMemberPreviews = useMemo(() => {
    const map = new Map<string, { name: string; avatarUrl: string | null }[]>();
    deptGroups.forEach(([dept, members]) => {
      map.set(
        dept.toLowerCase(),
        members.slice(0, 2).map((m) => ({
          name: employeeDisplayName(m),
          avatarUrl: extractAvatarUrl(m),
        }))
      );
    });
    return map;
  }, [deptGroups]);

  return (
    <MotionLayoutView style={styles.stack}>
      <MorphSegmentedControl<'employees' | 'departments'>
        testID="hr-employees-segmented"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'employees', label: `Employees (${list.length})`, icon: 'person.2' },
          { value: 'departments', label: `Departments (${orgDepts.length || deptGroups.length})`, icon: 'building' },
        ]}
      />

      <SwipeTabView
        tabs={['employees', 'departments'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'employees' ? (
        <>
          <View style={styles.searchToolbar}>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search employees by name, code, or email..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="none"
              returnKeyType="search"
              style={[
                styles.input,
                styles.flex,
                getLiquidGlassStyle(theme, 'pill'),
                { color: theme.textPrimary },
              ]}
            />
            <ViewModeToggle
              value={viewMode}
              onChange={setViewMode}
              testIDPrefix="hr-employees-view"
            />
          </View>
          {chatNotice ? (
            <View style={[styles.noticeBanner, { backgroundColor: theme.bgWarningSoft }]}>
              <AppSymbol name="info.circle" size={14} color={theme.warning} />
              <AppText variant="caption" color={theme.warning} style={styles.flex}>
                {chatNotice}
              </AppText>
            </View>
          ) : null}
          <SkeletonCrossfade isLoading={employeesQuery.isLoading} skeleton={<EmployeeRowSkeleton count={6} />}>
            {employeesQuery.isError ? (
              <ErrorState message="Unable to load HR employee directory." onRetry={() => void employeesQuery.refetch()} />
            ) : deptGroups.length === 0 ? (
              <EmptyState illustration="teams" title="No Employees Found" message="Try clearing the search query." />
            ) : (
              <MotionLayoutView style={styles.stack}>
                {deptGroups.map(([dept, members], dIdx) => (
                  <StaggerReveal key={dept} index={Math.min(dIdx, 6)} layout>
                    <GroupedSection
                      header={`${dept} (${members.length})`}
                      viewMode={viewMode}
                      disableViewToggle
                    >
                      {members.map((emp, idx) => {
                        const rowKey = asStr(emp.id) || `${dIdx}-${idx}`;
                        const name = employeeDisplayName(emp);
                        const desig = asStr((emp.designation as Record<string, unknown> | undefined)?.name) || asStr(emp.designationName || emp.jobTitle || emp.position, 'Employee');
                        const phone = asStr(emp.phone || emp.mobile);
                        const email = asStr(emp.email);
                        const status = asStr(emp.status, 'ACTIVE').toUpperCase();
                        const directUserId =
                          asStr(emp.userId) ||
                          asStr((emp.user as Record<string, unknown> | undefined)?.id) ||
                          (email ? contactLookups.byEmail.get(email.toLowerCase())?.userId || '' : '') ||
                          contactLookups.byName.get(name.toLowerCase())?.userId ||
                          '';
                        const isSelf = Boolean(currentUser?.id && directUserId === currentUser.id);
                        const empAvatar =
                          extractAvatarUrl(emp) ||
                          (email ? contactLookups.byEmail.get(email.toLowerCase())?.avatarUrl || null : null);
                        const isOpeningThisChat = openingChatKey === rowKey;

                        const handlePressChat = () => {
                          impactLight();
                          if (!directUserId) {
                            void notifyError();
                            setChatNotice(`No active chat account linked for ${name} yet.`);
                            return;
                          }
                          openChatMutation.mutate({
                            rowKey,
                            targetUserId: directUserId,
                            name,
                            avatarUrl: empAvatar,
                          });
                        };

                        const empId = asStr(emp.id);
                        const openEmployeeDetail = () => {
                          if (!empId) return;
                          impactLight();
                          router.push({
                            pathname: '/hr/employees/[id]' as never,
                            params: { id: empId, name },
                          });
                        };

                        if (viewMode === 'grid') {
                          return (
                            <GroupedRow key={rowKey} isLast={idx === members.length - 1}>
                              <View style={styles.empGridCard}>
                                <View style={styles.empGridTop}>
                                  <AppBadge label={status} tone={statusTone(status)} />
                                </View>
                                <SharedElementSource
                                  tag={`employee-${empId || rowKey}`}
                                  accessibilityLabel={`View ${name} profile`}
                                  onPress={openEmployeeDetail}
                                  style={styles.empGridMain}
                                >
                                  <TalentoAvatar
                                    name={name}
                                    avatarUrl={empAvatar}
                                    index={dIdx * 5 + idx}
                                    size={54}
                                  />
                                  <AppText variant="bodySemiBold" numberOfLines={1} style={styles.empGridName}>
                                    {name}
                                  </AppText>
                                  <AppText variant="micro" color={theme.textSecondary} numberOfLines={1} style={styles.empGridSub}>
                                    {desig}
                                  </AppText>
                                  {asStr(emp.employeeCode) ? (
                                    <AppText variant="micro" color={theme.textMuted} numberOfLines={1}>
                                      {asStr(emp.employeeCode)}
                                    </AppText>
                                  ) : null}
                                </SharedElementSource>
                                <View style={[styles.empGridActions, { borderTopColor: theme.borderSubtle }]}>
                                  {phone ? (
                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Call ${name}`}
                                      onPress={() => {
                                        void openPhoneDialer(phone).then((res) => {
                                          if (!res.opened && res.fallbackMessage) setChatNotice(res.fallbackMessage);
                                        });
                                      }}
                                      style={[styles.gridActionBtn, { backgroundColor: theme.bgSuccessSoft }]}
                                    >
                                      <AppSymbol name="phone" size={14} color={theme.success} weight="medium" />
                                    </Pressable>
                                  ) : null}
                                  {email ? (
                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Email ${name}`}
                                      onPress={() => {
                                        void openMailComposer(email).then((res) => {
                                          if (!res.opened && res.fallbackMessage) setChatNotice(res.fallbackMessage);
                                        });
                                      }}
                                      style={[styles.gridActionBtn, { backgroundColor: theme.bgInfoSoft }]}
                                    >
                                      <AppSymbol name="envelope" size={14} color={theme.accentInfo} weight="medium" />
                                    </Pressable>
                                  ) : null}
                                  {!isSelf ? (
                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Chat with ${name}`}
                                      disabled={openChatMutation.isPending}
                                      onPress={handlePressChat}
                                      style={({ pressed }) => [
                                        styles.gridActionBtn,
                                        {
                                          backgroundColor: theme.bgBrandSoft,
                                          opacity: pressed || (openChatMutation.isPending && !isOpeningThisChat) ? 0.65 : 1,
                                        },
                                      ]}
                                    >
                                      {isOpeningThisChat ? (
                                        <ActivityIndicator size="small" color={theme.brandPrimary} />
                                      ) : (
                                        <AppSymbol name="bubble" size={14} color={theme.brandPrimary} weight="medium" />
                                      )}
                                    </Pressable>
                                  ) : null}
                                </View>
                              </View>
                            </GroupedRow>
                          );
                        }

                        return (
                          <GroupedRow
                            key={rowKey}
                            isLast={idx === members.length - 1}
                          >
                            <View style={styles.empRowWrap}>
                              <SharedElementSource
                                tag={`employee-${empId || rowKey}`}
                                accessibilityLabel={`View ${name} profile`}
                                onPress={openEmployeeDetail}
                                style={styles.empMainTap}
                              >
                                <TalentoAvatar
                                  name={name}
                                  avatarUrl={empAvatar}
                                  index={dIdx * 5 + idx}
                                  size={38}
                                />
                                <View style={styles.flex}>
                                  <AppText variant="bodySemiBold" numberOfLines={1}>
                                    {name}
                                  </AppText>
                                  <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                                    {[desig, asStr(emp.employeeCode)].filter(Boolean).join(' · ')}
                                  </AppText>
                                </View>
                              </SharedElementSource>
                              <View style={styles.actionRow}>
                                {phone ? (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Call ${name}`}
                                    onPress={() => {
                                      void openPhoneDialer(phone).then((res) => {
                                        if (!res.opened && res.fallbackMessage) setChatNotice(res.fallbackMessage);
                                      });
                                    }}
                                    style={[styles.actionBtn, { backgroundColor: theme.bgSuccessSoft }]}
                                  >
                                    <AppSymbol name="phone" size={14} color={theme.success} weight="medium" />
                                  </Pressable>
                                ) : null}
                                {email ? (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Email ${name}`}
                                    onPress={() => {
                                      void openMailComposer(email).then((res) => {
                                        if (!res.opened && res.fallbackMessage) setChatNotice(res.fallbackMessage);
                                      });
                                    }}
                                    style={[styles.actionBtn, { backgroundColor: theme.bgInfoSoft }]}
                                  >
                                    <AppSymbol name="envelope" size={14} color={theme.accentInfo} weight="medium" />
                                  </Pressable>
                                ) : null}
                                {!isSelf ? (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Chat with ${name}`}
                                    disabled={openChatMutation.isPending}
                                    onPress={handlePressChat}
                                    style={({ pressed }) => [
                                      styles.actionBtn,
                                      {
                                        backgroundColor: theme.bgBrandSoft,
                                        opacity: pressed || (openChatMutation.isPending && !isOpeningThisChat) ? 0.65 : 1,
                                      },
                                    ]}
                                  >
                                    {isOpeningThisChat ? (
                                      <ActivityIndicator size="small" color={theme.brandPrimary} />
                                    ) : (
                                      <AppSymbol name="bubble" size={14} color={theme.brandPrimary} weight="medium" />
                                    )}
                                  </Pressable>
                                ) : null}
                                <AppBadge label={status} tone={statusTone(status)} />
                              </View>
                            </View>
                          </GroupedRow>
                        );
                      })}
                    </GroupedSection>
                  </StaggerReveal>
                ))}
              </MotionLayoutView>
            )}
          </SkeletonCrossfade>
          {list.length >= pageLimit && !employeesQuery.isLoading ? (
            <AppButton
              label={employeesQuery.isFetching ? 'Loading more...' : 'Load More Employees'}
              variant="outline"
              loading={employeesQuery.isFetching}
              onPress={() => setPageLimit((prev) => prev + 25)}
            />
          ) : null}
        </>
      ) : orgQuery.isLoading ? (
        <EmployeeRowSkeleton count={5} />
      ) : orgDepts.length > 0 ? (
        <GroupedSection header={`Departments (${orgDepts.length})`}>
          {orgDepts.map((d, idx) => {
            const deptName = asStr(d.name, 'Department');
            const rawMembers = Array.isArray(d.members)
              ? (d.members as Record<string, unknown>[])
              : Array.isArray(d.employees)
                ? (d.employees as Record<string, unknown>[])
                : [];
            const previews =
              rawMembers.length > 0
                ? rawMembers.slice(0, 2).map((m) => ({
                    name: employeeDisplayName(m),
                    avatarUrl: extractAvatarUrl(m),
                  }))
                : deptMemberPreviews.get(deptName.toLowerCase()) || [];
            return (
              <GroupedRow
                key={asStr(d.id) || String(idx)}
                title={deptName}
                subtitle={asStr(d.headName, 'Active Organization Unit')}
                leading={
                  <GroupStackedAvatar
                    groupName={deptName}
                    groupAvatarUrl={extractAvatarUrl(d)}
                    memberPreviews={previews}
                    size={38}
                  />
                }
                trailing={<AppBadge label={`${asNum(d.employeeCount ?? d._count, 0)} staff`} tone="brand" />}
                isLast={idx === orgDepts.length - 1}
              />
            );
          })}
        </GroupedSection>
      ) : (
        <GroupedSection header={`Departments (${deptGroups.length})`}>
          {deptGroups.map(([dept, members], idx) => (
            <GroupedRow
              key={dept}
              title={dept}
              subtitle={`${members.length} team member${members.length === 1 ? '' : 's'}`}
              leading={
                <GroupStackedAvatar
                  groupName={dept}
                  memberPreviews={members.slice(0, 2).map((m) => ({
                    name: employeeDisplayName(m),
                    avatarUrl: extractAvatarUrl(m),
                  }))}
                  size={38}
                />
              }
              trailing={<AppBadge label={String(members.length)} tone="brand" />}
              isLast={idx === deptGroups.length - 1}
            />
          ))}
        </GroupedSection>
      )}
      </SwipeTabView>
    </MotionLayoutView>
  );
}

const PANEL_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function HrAttendancePanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;
  const now = new Date();
  const [tab, setTab] = useState<'live' | 'records' | 'overtime' | 'wfh' | 'shifts' | 'heatmap' | 'swaps' | 'daily-reports' | 'verification'>('live');
  const [heatmapMonth, setHeatmapMonth] = useState<number>(now.getMonth() + 1);
  const [heatmapYear, setHeatmapYear] = useState<number>(now.getFullYear());

  const liveQuery = useQuery({ queryKey: ['hr-att-live'], queryFn: () => hrmsApi.getHrLiveAttendance(), enabled: tab === 'live' });
  const recordsQuery = useQuery({ queryKey: ['hr-att-records'], queryFn: () => hrmsApi.getHrAttendanceRecords(), enabled: tab === 'records' });
  const otQuery = useQuery({ queryKey: ['hr-att-ot'], queryFn: () => hrmsApi.getHrOvertimeRequests(), enabled: tab === 'overtime' });
  const wfhQuery = useQuery({ queryKey: ['hr-att-wfh'], queryFn: () => hrmsApi.getHrWfhRequests(), enabled: tab === 'wfh' });
  const shiftsQuery = useQuery({ queryKey: ['hr-att-shifts'], queryFn: () => hrmsApi.getHrShifts(), enabled: tab === 'shifts' });
  const heatmapQuery = useQuery({
    queryKey: ['paydesk-attendance-heatmap', heatmapMonth, heatmapYear],
    queryFn: () => paydeskApi.getAttendanceHeatmap(heatmapMonth, heatmapYear),
    enabled: tab === 'heatmap',
    staleTime: 30_000,
  });
  const swapsQuery = useQuery({ queryKey: ['hr-att-swaps'], queryFn: () => hrmsApi.getMyShiftSwaps(), enabled: tab === 'swaps' });
  const dailyReportsQuery = useQuery({ queryKey: ['hr-att-daily-reports'], queryFn: () => hrmsApi.getHrDailyReports(), enabled: tab === 'daily-reports' });
  const verificationQuery = useQuery({ queryKey: ['hr-att-verification'], queryFn: () => hrmsApi.getHrAttendanceVerification(), enabled: tab === 'verification' });

  const swapMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) => hrmsApi.managerActShiftSwap(id, action),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-att-swaps'] });
    },
    onError: () => void notifyError(),
  });

  const otMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) => hrmsApi.actionHrOvertime(id, action),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-att-ot'] });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-attendance-heatmap'] });
    },
    onError: () => void notifyError(),
  });

  const wfhMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      hrmsApi.reviewHrWfhRequest(id, status),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-att-wfh'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-unified-inbox'] }),
      ]);
    },
    onError: () => void notifyError(),
  });

  const liveSummary = ((liveQuery.data?.summary || liveQuery.data || {}) as Record<string, unknown>);
  const livePresentCount = asNum(
    liveSummary.present ?? liveSummary.presentToday,
    asNum(liveSummary.checkedIn, 0) + asNum(liveSummary.checkedOut, 0)
  );
  const liveRows = (
    Array.isArray(liveQuery.data?.todayPunches)
      ? liveQuery.data.todayPunches
      : Array.isArray(liveQuery.data?.records)
        ? liveQuery.data.records
        : Array.isArray(liveQuery.data?.employees)
          ? liveQuery.data.employees
          : []
  ) as Record<string, unknown>[];

  const heatmapModel = useMemo(() => {
    const raw = (heatmapQuery.data || {}) as Record<string, unknown>;
    const rawRows = Array.isArray(raw.rows) ? (raw.rows as Array<Record<string, unknown>>) : [];
    const daysInMonth = asNum(raw.daysInMonth, 30);
    const peakOvertimeDay = (raw.peakOvertimeDay as Record<string, unknown> | undefined) || null;
    const peakAbsenceDay = (raw.peakAbsenceDay as Record<string, unknown> | undefined) || null;

    let totalOtHours = 0;
    const gridRows: OvertimeHeatmapRow[] = rawRows.slice(0, 25).map((r, idx) => {
      const rawCells = Array.isArray(r.cells) ? (r.cells as Array<Record<string, unknown>>) : [];
      const rowOt = asNum(r.overtimeHours, 0);
      totalOtHours += rowOt;

      const cells: OvertimeHeatmapCell[] = rawCells.map((c, cIdx) => {
        const dayNum = asNum(c.day, cIdx + 1);
        const code = asStr(c.code, 'P').toUpperCase();
        const otHrs = asNum(c.overtimeHours, 0);
        let cellStatus: OvertimeHeatmapCell['status'] = 'normal';
        if (code === 'A') cellStatus = 'absent';
        else if (code === 'L' || code === 'LOP') cellStatus = 'leave';
        else if (otHrs >= 4) cellStatus = 'excess';
        else if (otHrs > 0) cellStatus = 'overtime';

        return {
          key: `d-${dayNum}`,
          label: `${dayNum}`,
          hours: otHrs,
          status: cellStatus,
        };
      });

      return {
        id: asStr(r.employeeId, `emp-${idx}`),
        employeeName: asStr(r.employeeName, 'Employee'),
        department: asStr(r.departmentName, 'General'),
        totalHours: rowOt,
        cells,
      };
    });

    const columns = Array.from({ length: daysInMonth }, (_, i) => String(i + 1));

    return {
      gridRows,
      columns,
      employeeCount: asNum(raw.employeeCount, rawRows.length),
      totalOtHours,
      peakOvertimeDay,
      peakAbsenceDay,
    };
  }, [heatmapQuery.data]);

  const shiftHeatmapPeriod = (delta: -1 | 1) => {
    impactLight();
    let m = heatmapMonth + delta;
    let y = heatmapYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setHeatmapMonth(m);
    setHeatmapYear(y);
  };

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'live', label: 'Live Today' },
          { key: 'records', label: 'Records' },
          { key: 'overtime', label: 'Overtime' },
          { key: 'wfh', label: 'WFH Queue' },
          { key: 'shifts', label: 'Shifts' },
          { key: 'heatmap', label: 'OT Heatmap' },
          { key: 'swaps', label: 'Shift Swaps' },
          { key: 'daily-reports', label: 'Daily Reports' },
          { key: 'verification', label: 'Geo / QR Rules' },
        ]}
      />

      <SwipeTabView
        tabs={['live', 'records', 'overtime', 'wfh', 'shifts', 'heatmap', 'swaps', 'daily-reports', 'verification'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'live' ? (
        liveQuery.isLoading ? (
          <AttendanceLogSkeleton count={5} />
        ) : liveQuery.isError ? (
          <ErrorState
            message="Unable to load live attendance feed."
            onRetry={() => void liveQuery.refetch()}
          />
        ) : (
          <>
            <View style={styles.kpiRow}>
              <AppCard padding={14} style={styles.kpiCard}>
                <AppText variant="h1" color={theme.success} tabular>
                  {livePresentCount}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>Present</AppText>
              </AppCard>
              <AppCard padding={14} style={styles.kpiCard}>
                <AppText variant="h1" color={theme.warning} tabular>
                  {asNum(liveSummary.late ?? liveSummary.lateToday, 0)}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>Late</AppText>
              </AppCard>
              <AppCard padding={14} style={styles.kpiCard}>
                <AppText variant="h1" color={theme.accentInfo} tabular>
                  {asNum(liveSummary.onLeave ?? liveSummary.wfh, 0)}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>Leave / WFH</AppText>
              </AppCard>
            </View>
            {liveRows.length > 0 ? (
              <GroupedSection header="Today's Live Check-Ins">
                {liveRows.slice(0, 30).map((row, idx) => (
                  <GroupedRow
                    key={asStr(row.id) || String(idx)}
                    title={employeeDisplayName(row)}
                    subtitle={asStr(row.checkInTime || row.checkIn, 'Checked in')}
                    trailing={<AppBadge label={asStr(row.status, 'PRESENT').toUpperCase()} tone={statusTone(row.status)} />}
                    isLast={idx === Math.min(liveRows.length, 30) - 1}
                  />
                ))}
              </GroupedSection>
            ) : (
              <EmptyState title="Live Attendance Feed" message="Real-time employee punches will stream here today." />
            )}
          </>
        )
      ) : null}

      {tab === 'records' ? (
        recordsQuery.isLoading ? (
          <AttendanceLogSkeleton count={5} />
        ) : recordsQuery.isError ? (
          <ErrorState
            message="Unable to load attendance logs."
            onRetry={() => void recordsQuery.refetch()}
          />
        ) : (
          <AttendanceHistoryList
            records={recordsQuery.data || []}
            showEmployeeName
            showStatusFilter
            enableModeSwipe={false}
            emptyTitle="No Records"
            emptyMessage="Attendance logs will appear here."
          />
        )
      ) : null}

      {tab === 'overtime' ? (
        otQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : otQuery.isError ? (
          <ErrorState
            message="Unable to load overtime requests."
            onRetry={() => void otQuery.refetch()}
          />
        ) : (otQuery.data || []).length === 0 ? (
          <EmptyState title="No Overtime Requests" message="Employee overtime claims will appear here." />
        ) : (
          <GroupedSection header="Overtime Queue">
            {(otQuery.data || []).map((ot, idx) => {
              const id = asStr(ot.id);
              const st = asStr(ot.status, 'PENDING').toUpperCase();
              const otHours = asNum(ot.hoursRequested ?? ot.hours, 0);
              const otDateLabel = formatShortDate(ot.overtimeDate || ot.date);
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={`${employeeDisplayName(ot)} · ${otHours}h`}
                  subtitle={`${otDateLabel} · ${asStr(ot.reason, 'Overtime')}`}
                  trailing={
                    st === 'PENDING' && id ? (
                      <ActionButtons
                        disabled={otMut.isPending}
                        onApprove={() => otMut.mutate({ id, action: 'approve' })}
                        onReject={() => otMut.mutate({ id, action: 'reject' })}
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (otQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'wfh' ? (
        wfhQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : wfhQuery.isError ? (
          <ErrorState
            message="Unable to load WFH requests."
            onRetry={() => void wfhQuery.refetch()}
          />
        ) : (wfhQuery.data || []).length === 0 ? (
          <EmptyState title="No WFH Requests" message="Employee Work From Home requests appear here for HR review." />
        ) : (
          <GroupedSection header={`WFH Approval Queue (${(wfhQuery.data || []).length})`}>
            {(wfhQuery.data || []).map((wfh, idx) => {
              const id = asStr(wfh.id);
              const st = asStr(wfh.status, 'PENDING').toUpperCase();
              const range = `${formatShortDate(wfh.fromDate || wfh.startDate)} → ${formatShortDate(wfh.toDate || wfh.endDate || wfh.fromDate)}`;
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={employeeDisplayName(wfh)}
                  subtitle={`${range} · ${asStr(wfh.reason, 'Work From Home')}`}
                  trailing={
                    st === 'PENDING' && id ? (
                      <ActionButtons
                        disabled={wfhMut.isPending}
                        onApprove={() => wfhMut.mutate({ id, status: 'approved' })}
                        onReject={() => wfhMut.mutate({ id, status: 'rejected' })}
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (wfhQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'shifts' ? (
        shiftsQuery.isLoading ? (
          <AttendanceLogSkeleton count={3} />
        ) : shiftsQuery.isError ? (
          <ErrorState
            message="Unable to load shift definitions."
            onRetry={() => void shiftsQuery.refetch()}
          />
        ) : (shiftsQuery.data || []).length === 0 ? (
          <EmptyState title="No Shifts Configured" message="Work shifts configured in HR settings will appear here." />
        ) : (
          <GroupedSection header="Configured Shifts">
            {(shiftsQuery.data || []).map((sh, idx) => (
              <GroupedRow
                key={asStr(sh.id) || String(idx)}
                title={asStr(sh.name, 'Shift')}
                subtitle={`${asStr(sh.startTime, '09:00')} – ${asStr(sh.endTime, '18:00')}`}
                trailing={<AppBadge label={asStr(sh.status, 'ACTIVE').toUpperCase()} tone={statusTone(sh.status)} />}
                isLast={idx === (shiftsQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'heatmap' ? (
        heatmapQuery.isLoading ? (
          <AttendanceLogSkeleton count={5} />
        ) : heatmapQuery.isError ? (
          <ErrorState
            message="Unable to load overtime attendance heatmap."
            onRetry={() => void heatmapQuery.refetch()}
          />
        ) : (
          <View style={styles.stack}>
            <View
              style={[
                styles.periodBar,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={() => shiftHeatmapPeriod(-1)}
                style={({ pressed }) => [
                  styles.periodStepBtn,
                  { backgroundColor: pressed ? highlightColor : theme.bgSurfaceAlt },
                ]}
              >
                <AppSymbol name="arrow.left" size={14} color={theme.textPrimary} weight="semibold" />
              </Pressable>
              <View style={styles.periodLabelCol}>
                <AppText variant="bodySemiBold" color={theme.textPrimary}>
                  {PANEL_MONTH_NAMES[heatmapMonth - 1]} {heatmapYear}
                </AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  Monthly Overtime & Absence Heatmap
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                onPress={() => shiftHeatmapPeriod(1)}
                style={({ pressed }) => [
                  styles.periodStepBtn,
                  { backgroundColor: pressed ? highlightColor : theme.bgSurfaceAlt },
                ]}
              >
                <AppSymbol name="chevron.right" size={14} color={theme.textPrimary} weight="semibold" />
              </Pressable>
            </View>

            <View style={styles.kpiRow}>
              <PaydeskKpiTile
                label="Staff Tracked"
                value={String(heatmapModel.employeeCount)}
                icon="person.2"
                iconTone="pending"
              />
              <PaydeskKpiTile
                label="Total OT"
                value={`${heatmapModel.totalOtHours.toFixed(1)}h`}
                icon="flame"
                iconTone={heatmapModel.totalOtHours > 0 ? 'warning' : 'ready'}
              />
            </View>

            {heatmapModel.peakOvertimeDay ? (
              <ExplainabilityNote
                tone={asNum(heatmapModel.peakOvertimeDay.overtimeHours, 0) > 0 ? 'warning' : 'info'}
                icon="flame"
                title={`Peak OT Day: ${asStr(heatmapModel.peakOvertimeDay.weekday, 'Day')} ${formatShortDate(heatmapModel.peakOvertimeDay.date)}`}
                message={`${asNum(heatmapModel.peakOvertimeDay.overtimeHours, 0).toFixed(1)}h logged across teams.${
                  heatmapModel.peakAbsenceDay && asNum(heatmapModel.peakAbsenceDay.absent, 0) > 0
                    ? ` Highest absences on ${formatShortDate(heatmapModel.peakAbsenceDay.date)} (${asNum(heatmapModel.peakAbsenceDay.absent, 0)} absent).`
                    : ''
                }`}
              />
            ) : null}

            <PaydeskSectionCard
              title="Overtime Intensity Grid"
              subtitle="Tap any day cell to inspect employee hours and status"
              icon="flame"
            >
              {heatmapModel.gridRows.length === 0 ? (
                <EmptyState
                  compact
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="shifts"
                  title="No Heatmap Data"
                  message="Attendance logs and overtime requests for this period will appear here."
                />
              ) : (
                <OvertimeHeatmapGrid
                  rows={heatmapModel.gridRows}
                  columns={heatmapModel.columns}
                  maxHours={4}
                />
              )}
            </PaydeskSectionCard>

            <AppButton
              label="Open Variable Inputs"
              variant="primary"
              icon={<AppSymbol name="slider.horizontal.3" size={15} color={theme.textOnBrand} weight="semibold" />}
              onPress={() => {
                impactLight();
                router.push('/hr/payroll/variable-inputs' as Href);
              }}
            />
          </View>
        )
      ) : null}

      {tab === 'swaps' ? (
        swapsQuery.isLoading ? (
          <ApprovalCardSkeleton />
        ) : swapsQuery.isError ? (
          <ErrorState
            message="Unable to load shift swap requests."
            onRetry={() => void swapsQuery.refetch()}
          />
        ) : (swapsQuery.data || []).length === 0 ? (
          <EmptyState title="No Shift Swaps" message="Shift swap requests pending HR/manager review appear here." />
        ) : (
          <GroupedSection header={`Shift Swap Requests (${(swapsQuery.data || []).length})`}>
            {(swapsQuery.data || []).map((sw, idx) => {
              const rawStatus = asStr(sw.status, 'pending_peer').toLowerCase();
              const isPendingManager = rawStatus === 'pending_manager';
              const swapDateLabel = formatShortDate(sw.shiftDate || sw.swapDate || sw.date);
              return (
                <AppCard key={asStr(sw.id, `sw-${idx}`)} padding={12} style={{ marginBottom: 8, gap: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <AppText variant="bodySemiBold">{employeeDisplayName(sw)}</AppText>
                    <AppBadge label={rawStatus.replace(/_/g, ' ').toUpperCase()} tone={statusTone(sw.status)} />
                  </View>
                  <AppText variant="caption" color={theme.textSecondary}>{swapDateLabel} · {asStr(sw.reason, 'Shift Swap')}</AppText>
                  {isPendingManager ? (
                    <ActionButtons
                      disabled={swapMut.isPending}
                      onApprove={() => swapMut.mutate({ id: asStr(sw.id), action: 'approve' })}
                      onReject={() => swapMut.mutate({ id: asStr(sw.id), action: 'reject' })}
                    />
                  ) : null}
                </AppCard>
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'daily-reports' ? (
        dailyReportsQuery.isLoading ? (
          <ApprovalCardSkeleton />
        ) : dailyReportsQuery.isError ? (
          <ErrorState
            message="Unable to load daily work reports."
            onRetry={() => void dailyReportsQuery.refetch()}
          />
        ) : (dailyReportsQuery.data || []).length === 0 ? (
          <EmptyState title="No Daily Work Reports" message="Submitted employee daily work reports appear here." />
        ) : (
          <GroupedSection header={`Daily Reports (${(dailyReportsQuery.data || []).length})`}>
            {(dailyReportsQuery.data || []).map((dr, idx) => {
              const nestedDr = dr.dailyReport as Record<string, unknown> | undefined;
              const summaryText = asStr(dr.reportSummary || nestedDr?.summary || dr.summary, 'Daily Report');
              return (
                <GroupedRow
                  key={asStr(dr.id, `dr-${idx}`)}
                  icon="doc"
                  iconBg={theme.bgInfoSoft}
                  iconColor={theme.accentInfo}
                  title={employeeDisplayName(dr)}
                  subtitle={`${formatShortDate(dr.date)} · ${asNum(dr.hours, 0)}h · ${summaryText}`}
                  isLast={idx === (dailyReportsQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'verification' ? (
        verificationQuery.isLoading ? (
          <ApprovalCardSkeleton />
        ) : verificationQuery.isError ? (
          <ErrorState
            message="Unable to load attendance verification rules."
            onRetry={() => void verificationQuery.refetch()}
          />
        ) : (
          <View style={styles.stack}>
            <GroupedSection header={`Geofences (${verificationQuery.data?.geofences.length ?? 0}) · Office Sites (${verificationQuery.data?.sites.length ?? 0})`}>
              {[...(verificationQuery.data?.geofences || []), ...(verificationQuery.data?.sites || [])].slice(0, 15).map((g, idx, arr) => (
                <GroupedRow
                  key={asStr(g.id, `gf-${idx}`)}
                  icon="mappin.and.ellipse"
                  iconBg={theme.bgBrandSoft}
                  iconColor={theme.brandPrimary}
                  title={asStr(g.name || g.siteName, 'Work Zone')}
                  subtitle={`Radius: ${asNum(g.radiusMeters ?? g.radius, 150)}m`}
                  isLast={idx === arr.length - 1}
                />
              ))}
            </GroupedSection>
            <GroupedSection header={`IP Groups (${verificationQuery.data?.ipGroups.length ?? 0}) · QR Checkpoints (${verificationQuery.data?.qrGroups.length ?? 0})`}>
              {[...(verificationQuery.data?.ipGroups || []), ...(verificationQuery.data?.qrGroups || [])].slice(0, 15).map((q, idx, arr) => (
                <GroupedRow
                  key={asStr(q.id, `qr-${idx}`)}
                  icon="qrcode"
                  iconBg={theme.bgSuccessSoft}
                  iconColor={theme.success}
                  title={asStr(q.name || q.label, 'Checkpoint Rule')}
                  subtitle={asStr(q.cidr || q.ipRange || q.code || 'Verified Group')}
                  isLast={idx === arr.length - 1}
                />
              ))}
            </GroupedSection>
          </View>
        )
      ) : null}
      </SwipeTabView>
    </View>
  );
}

export function HrLeavePanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'apps' | 'compoff' | 'balances' | 'types'>('apps');
  const [reverseTarget, setReverseTarget] = useState<{ id: string; employeeName: string; mode: 'reverse' | 'cancel' } | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [leaveFeedback, setLeaveFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const appsQuery = useQuery({ queryKey: ['hr-leave-apps'], queryFn: () => hrmsApi.getHrLeaveApplications(), enabled: tab === 'apps' });
  const compOffQuery = useQuery({
    queryKey: ['hr-leave-compoff-encash'],
    queryFn: () => hrmsApi.getHrLeaveEncashmentCompOffs(),
    enabled: tab === 'compoff',
  });
  const balQuery = useQuery({ queryKey: ['hr-leave-balances'], queryFn: () => hrmsApi.getHrLeaveBalances(), enabled: tab === 'balances' });
  const typesQuery = useQuery({ queryKey: ['hr-leave-types'], queryFn: () => hrmsApi.getHrLeaveTypes(), enabled: tab === 'types' });

  const actionMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) => hrmsApi.actionHrLeaveApplication(id, action),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setLeaveFeedback({ tone: 'success', text: `Leave application ${vars.action === 'approve' ? 'approved' : 'rejected'}.` });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-leave-apps'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-leave-apps-pending'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-leave-balances'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-unified-inbox'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setLeaveFeedback({ tone: 'danger', text: err instanceof Error ? err.message : 'Unable to process leave action.' });
    },
  });

  const reverseLeaveMut = useMutation({
    mutationFn: ({ id, reason, mode }: { id: string; reason: string; mode: 'reverse' | 'cancel' }) =>
      mode === 'reverse'
        ? hrmsApi.reverseHrLeaveApplication(id, reason)
        : hrmsApi.cancelHrLeaveApplication(id, reason),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setReverseTarget(null);
      setReverseReason('');
      setLeaveFeedback({
        tone: 'success',
        text: vars.mode === 'reverse' ? 'Leave decision reversed and balance restored.' : 'Leave application cancelled.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-leave-apps'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-leave-apps-pending'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-leave-balances'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-unified-inbox'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setLeaveFeedback({ tone: 'danger', text: err instanceof Error ? err.message : 'Unable to reverse or cancel leave.' });
    },
  });

  const compOffMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      hrmsApi.actionHrLeaveEncashmentCompOff(id, action),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-leave-compoff-encash'] });
    },
    onError: () => void notifyError(),
  });

  const flattenedBalances = useMemo(() => {
    const rawList = balQuery.data || [];
    const rows: Array<{
      key: string;
      employeeName: string;
      leaveTypeName: string;
      available: number;
      used: number;
      allocated: number;
    }> = [];
    for (let i = 0; i < rawList.length; i += 1) {
      const empRow = rawList[i];
      const empName = employeeDisplayName(empRow);
      const nested = Array.isArray(empRow.balances)
        ? (empRow.balances as Record<string, unknown>[])
        : null;
      if (nested && nested.length > 0) {
        nested.forEach((entry, j) => {
          const ltObj = entry.leaveType as Record<string, unknown> | undefined;
          const avail = asNum(entry.available ?? entry.remaining ?? entry.balance, 0);
          const used = asNum(entry.used ?? entry.taken, 0);
          const alloc = asNum(entry.allocated ?? entry.entitled ?? entry.total, avail + used);
          rows.push({
            key: `${asStr(empRow.employeeId || empRow.id, String(i))}-${asStr(entry.leaveTypeId || entry.id, String(j))}`,
            employeeName: empName,
            leaveTypeName: asStr(entry.leaveTypeName || ltObj?.name || entry.name, 'Leave'),
            available: avail,
            used,
            allocated: alloc,
          });
        });
      } else {
        const ltObj = empRow.leaveType as Record<string, unknown> | undefined;
        const avail = asNum(empRow.available ?? empRow.remaining ?? empRow.balance, 0);
        const used = asNum(empRow.used ?? empRow.taken, 0);
        const alloc = asNum(empRow.allocated ?? empRow.entitled ?? empRow.total, avail + used);
        rows.push({
          key: asStr(empRow.id || empRow.employeeId, String(i)),
          employeeName: empName,
          leaveTypeName: asStr(ltObj?.name || empRow.leaveTypeName, 'Leave Quota'),
          available: avail,
          used,
          allocated: alloc,
        });
      }
    }
    return rows;
  }, [balQuery.data]);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'apps', label: 'Leaves' },
          { key: 'compoff', label: 'Comp-Off' },
          { key: 'balances', label: 'Balances' },
          { key: 'types', label: 'Types' },
        ]}
      />

      <SwipeTabView
        tabs={['apps', 'compoff', 'balances', 'types'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'compoff' ? (
        compOffQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : compOffQuery.isError ? (
          <ErrorState
            message="Unable to load comp-off & encashment requests."
            onRetry={() => void compOffQuery.refetch()}
          />
        ) : (compOffQuery.data || []).length === 0 ? (
          <EmptyState title="No Comp-Off or Encashment Requests" message="Employee comp-off credits and leave encashment claims appear here." />
        ) : (
          <GroupedSection header="Comp-Off & Encashment Queue">
            {(compOffQuery.data || []).slice(0, 40).map((item, idx) => {
              const id = asStr(item.id);
              const st = asStr(item.status, 'PENDING').toUpperCase();
              const isPending = st === 'PENDING' || st === 'SUBMITTED' || st === 'MANAGER_APPROVED';
              const reqType = asStr(item.type, 'ENCASHMENT').toUpperCase();
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={`${employeeDisplayName(item)} · ${reqType.replace(/_/g, ' ')}`}
                  subtitle={`${asNum(item.days ?? item.requestedDays, 0)} day(s) · ${asStr(item.reason, formatShortDate(item.createdAt))}`}
                  trailing={
                    isPending && id ? (
                      <ActionButtons
                        disabled={compOffMut.isPending}
                        onApprove={() => compOffMut.mutate({ id, action: 'approve' })}
                        onReject={() => compOffMut.mutate({ id, action: 'reject' })}
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === Math.min((compOffQuery.data || []).length, 40) - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'apps' ? (
        appsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : appsQuery.isError ? (
          <ErrorState
            message="Unable to load leave applications."
            onRetry={() => void appsQuery.refetch()}
          />
        ) : (appsQuery.data || []).length === 0 ? (
          <EmptyState title="No Leave Applications" message="Employee leave requests will appear here." />
        ) : (
          <View style={styles.stack}>
            {leaveFeedback ? (
              <AppCard
                padding={12}
                style={{
                  backgroundColor: leaveFeedback.tone === 'success' ? theme.bgSuccessSoft : theme.bgDangerSoft,
                }}
              >
                <AppText
                  variant="captionSemiBold"
                  color={leaveFeedback.tone === 'success' ? theme.success : theme.danger}
                >
                  {leaveFeedback.text}
                </AppText>
              </AppCard>
            ) : null}

            {reverseTarget ? (
              <AppCard padding={14} style={{ gap: 10, borderColor: theme.danger, borderWidth: 1 }}>
                <AppText variant="cardTitle" color={theme.danger}>
                  {reverseTarget.mode === 'reverse' ? 'Reverse Leave Decision' : 'Cancel Leave Application'}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  {`Provide a reason for ${reverseTarget.mode === 'reverse' ? 'reversing' : 'cancelling'} ${reverseTarget.employeeName}'s leave:`}
                </AppText>
                <AppInput
                  testID="hr-leave-reverse-reason-input"
                  label="Reversal / Cancellation Reason"
                  required
                  variant="multiline"
                  value={reverseReason}
                  onChangeText={setReverseReason}
                  placeholder="Reason for HR reversal or cancellation..."
                  maxLength={250}
                  showCounter
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      label="Dismiss"
                      variant="outline"
                      onPress={() => {
                        setReverseTarget(null);
                        setReverseReason('');
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      testID="hr-leave-reverse-confirm-btn"
                      label={reverseLeaveMut.isPending ? 'Processing...' : 'Confirm'}
                      variant="danger"
                      loading={reverseLeaveMut.isPending}
                      disabled={reverseReason.trim().length < 3 || reverseLeaveMut.isPending}
                      onPress={() =>
                        reverseLeaveMut.mutate({
                          id: reverseTarget.id,
                          reason: reverseReason.trim(),
                          mode: reverseTarget.mode,
                        })
                      }
                    />
                  </View>
                </View>
              </AppCard>
            ) : null}

            <GroupedSection header="All Leave Applications">
              {(appsQuery.data || []).slice(0, 40).map((lv, idx) => {
                const id = asStr(lv.id);
                const st = asStr(lv.status, 'PENDING').toUpperCase();
                const empName = employeeDisplayName(lv);
                const canReverse = st === 'APPROVED' || st === 'REJECTED';
                return (
                  <GroupedRow
                    key={id || String(idx)}
                    title={empName}
                    subtitle={`${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)} · ${asStr((lv.leaveType as Record<string, unknown> | undefined)?.name || lv.leaveTypeName, 'Leave')}`}
                    trailing={
                      st === 'PENDING' && id ? (
                        <ActionButtons
                          disabled={actionMut.isPending}
                          onApprove={() => actionMut.mutate({ id, action: 'approve' })}
                          onReject={() => actionMut.mutate({ id, action: 'reject' })}
                        />
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <AppBadge label={st} tone={statusTone(st)} />
                          {canReverse && id ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Reverse leave for ${empName}`}
                              onPress={() => {
                                setLeaveFeedback(null);
                                setReverseReason('');
                                setReverseTarget({ id, employeeName: empName, mode: 'reverse' });
                              }}
                              style={{
                                minHeight: 44,
                                minWidth: 44,
                                paddingHorizontal: 10,
                                borderRadius: Radius.sm,
                                backgroundColor: theme.bgDangerSoft,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <AppText variant="micro" color={theme.danger}>
                                Reverse
                              </AppText>
                            </Pressable>
                          ) : null}
                        </View>
                      )
                    }
                    isLast={idx === Math.min((appsQuery.data || []).length, 40) - 1}
                  />
                );
              })}
            </GroupedSection>
          </View>
        )
      ) : null}

      {tab === 'balances' ? (
        balQuery.isLoading ? (
          <EmployeeRowSkeleton count={5} />
        ) : balQuery.isError ? (
          <ErrorState
            message="Unable to load employee leave balances."
            onRetry={() => void balQuery.refetch()}
          />
        ) : flattenedBalances.length === 0 ? (
          <EmptyState title="No Balances" message="Employee leave allocations will appear here." />
        ) : (
          <GroupedSection header={`Employee Leave Balances (${flattenedBalances.length})`}>
            {flattenedBalances.slice(0, 60).map((b, idx, arr) => (
              <GroupedRow
                key={b.key}
                title={b.employeeName}
                subtitle={`${b.leaveTypeName} · Used ${b.used} / ${b.allocated} d`}
                trailing={<AppBadge label={`${b.available} d`} tone={b.available > 0 ? 'info' : 'warning'} />}
                isLast={idx === arr.length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'types' ? (
        typesQuery.isLoading ? (
          <EmployeeRowSkeleton count={4} />
        ) : typesQuery.isError ? (
          <ErrorState
            message="Unable to load leave types."
            onRetry={() => void typesQuery.refetch()}
          />
        ) : (typesQuery.data || []).length === 0 ? (
          <EmptyState title="No Leave Types" message="Configure leave types in HR settings." />
        ) : (
          <GroupedSection header="Leave Types">
            {(typesQuery.data || []).map((t, idx) => (
              <GroupedRow
                key={asStr(t.id) || String(idx)}
                title={asStr(t.name, 'Leave Type')}
                subtitle={`${asNum(t.daysPerYear ?? t.annualQuota, 0)} days/year`}
                trailing={<AppBadge label={asStr(t.code || t.status, 'ACTIVE').toUpperCase()} tone="brand" />}
                isLast={idx === (typesQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}
      </SwipeTabView>
    </View>
  );
}

function payrollStatusTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s.includes('paid') || s.includes('approv') || s.includes('publish') || s.includes('active')) {
    return 'ready';
  }
  if (s.includes('reject') || s.includes('fail') || s.includes('cancel')) {
    return 'blocked';
  }
  if (s.includes('pend') || s.includes('draft') || s.includes('review') || s.includes('submit')) {
    return 'warning';
  }
  return 'pending';
}

function resolveEmployeeId(record: Record<string, unknown>): string {
  const direct = asStr(record.employeeId);
  if (direct) return direct;
  const emp = record.employee as Record<string, unknown> | undefined;
  return emp && typeof emp === 'object' ? asStr(emp.id) : '';
}

function inferPolicyCap(categoryRaw: string): number {
  const cat = categoryRaw.toLowerCase();
  if (cat.includes('travel') || cat.includes('flight') || cat.includes('hotel')) return 25000;
  if (cat.includes('meal') || cat.includes('food')) return 5000;
  if (cat.includes('internet') || cat.includes('phone') || cat.includes('telecom')) return 3000;
  if (cat.includes('equip') || cat.includes('laptop') || cat.includes('hardware')) return 40000;
  return 15000;
}

export function HrPayrollPanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const [tab, setTab] = useState<'home' | 'runs' | 'claims' | 'loans' | 'ewa'>('home');
  const [expandedClaimId, setExpandedClaimId] = useState<string | null>(null);
  const [expandedAdvanceId, setExpandedAdvanceId] = useState<string | null>(null);
  const [showRunComposer, setShowRunComposer] = useState(false);
  const [runMode, setRunMode] = useState<'regular' | 'off_cycle'>('regular');
  const [runNotes, setRunNotes] = useState('');
  const [panelNotice, setPanelNotice] = useState<{
    tone: 'success' | 'warning' | 'danger';
    text: string;
  } | null>(null);

  const runsQuery = useQuery({
    queryKey: ['hr-payroll-runs'],
    queryFn: () => hrmsApi.getHrPayrollRuns(),
    enabled: tab === 'runs',
    staleTime: 0,
    gcTime: 60_000,
  });
  const claimsQuery = useQuery({
    queryKey: ['hr-reimbursements'],
    queryFn: () => hrmsApi.getHrReimbursements(),
    enabled: tab === 'claims',
    staleTime: 0,
    gcTime: 60_000,
  });
  const loansQuery = useQuery({
    queryKey: ['hr-loans'],
    queryFn: () => hrmsApi.getHrLoans(),
    enabled: tab === 'loans',
    staleTime: 0,
    gcTime: 60_000,
  });
  const ewaQuery = useQuery({
    queryKey: ['hr-ewa'],
    queryFn: () => hrmsApi.getHrEwaOverview(),
    enabled: tab === 'ewa',
    staleTime: 0,
    gcTime: 60_000,
  });

  const createRunMut = useMutation({
    mutationFn: async () => {
      const now = new Date();
      const periodMonth = now.getMonth() + 1;
      const periodYear = now.getFullYear();
      const label = `${PANEL_MONTH_NAMES[periodMonth - 1]} ${periodYear}`;
      if (runMode === 'off_cycle') {
        return paydeskApi.createOffCycleRun({
          periodMonth,
          periodYear,
          runType: 'off_cycle',
          notes: runNotes.trim() || `Off-cycle adjustment run (${label})`,
          items: [],
        });
      }
      return paydeskApi.createHrPayrollRun({
        title: runNotes.trim() || `${label} Regular Payroll`,
        periodMonth,
        periodYear,
        frequency: 'monthly',
        notes: runNotes.trim() || undefined,
      });
    },
    onSuccess: async (res) => {
      notifySuccess();
      setShowRunComposer(false);
      setRunNotes('');
      setPanelNotice({
        tone: 'success',
        text:
          runMode === 'off_cycle'
            ? 'Off-cycle payroll run created.'
            : 'Monthly payroll run initialized.',
      });
      await queryClient.invalidateQueries({ queryKey: ['hr-payroll-runs'] });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-payroll-home'] });
      const createdId = asStr(res.id || (res.run as Record<string, unknown> | undefined)?.id);
      if (createdId) {
        router.push(`/hr/payroll/runs/${createdId}` as Href);
      }
    },
    onError: (err: unknown) => {
      notifyError();
      setPanelNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to start payroll run.',
      });
    },
  });

  const claimMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      hrmsApi.actionHrReimbursement(id, status),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setPanelNotice({
        tone: 'success',
        text: `Expense claim ${vars.status}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['hr-reimbursements'] });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-payroll-home'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setPanelNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to update claim status.',
      });
    },
  });

  const loanMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      hrmsApi.actionHrLoan(id, status),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setPanelNotice({
        tone: 'success',
        text: `Loan request ${vars.status}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['hr-loans'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setPanelNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to update loan request.',
      });
    },
  });

  const ewaMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      hrmsApi.actionHrEwaRequest(id, action),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setPanelNotice({
        tone: 'success',
        text: `Salary advance ${vars.action === 'approve' ? 'approved' : 'rejected'}.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['hr-ewa'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setPanelNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to process advance request.',
      });
    },
  });

  const ewaRequests = useMemo(() => {
    const raw = ewaQuery.data || {};
    return Array.isArray(raw.requests) ? (raw.requests as Record<string, unknown>[]) : [];
  }, [ewaQuery.data]);

  const loansByTypeSummary = useMemo(() => {
    const list = loansQuery.data || [];
    const grouped = new Map<
      string,
      { type: string; count: number; totalPrincipal: number; totalOutstanding: number }
    >();
    let grandPrincipal = 0;

    for (const ln of list) {
      const type = asStr(ln.loanType, 'General Loan');
      const principal = asNum(ln.principal ?? ln.amount, 0);
      const outstanding = asNum(
        ln.outstandingBalance ?? ln.remainingBalance ?? ln.remainingAmount,
        principal
      );
      grandPrincipal += principal;
      const cur = grouped.get(type) || {
        type,
        count: 0,
        totalPrincipal: 0,
        totalOutstanding: 0,
      };
      cur.count += 1;
      cur.totalPrincipal += principal;
      cur.totalOutstanding += outstanding;
      grouped.set(type, cur);
    }

    return {
      grandPrincipal,
      rows: Array.from(grouped.values()).sort((a, b) => b.totalPrincipal - a.totalPrincipal),
    };
  }, [loansQuery.data]);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={(next) => {
          setPanelNotice(null);
          setTab(next);
        }}
        options={[
          { key: 'home', label: 'Home' },
          { key: 'runs', label: 'Runs' },
          { key: 'claims', label: 'Claims' },
          { key: 'loans', label: 'Loans' },
          { key: 'ewa', label: 'Advances' },
        ]}
      />

      {panelNotice ? (
        <ExplainabilityNote tone={panelNotice.tone} message={panelNotice.text} />
      ) : null}

      <SwipeTabView
        tabs={['home', 'runs', 'claims', 'loans', 'ewa'] as const}
        value={tab}
        onChange={(next) => {
          setPanelNotice(null);
          setTab(next);
        }}
        style={styles.stack}
      >
        {tab === 'home' ? <PayrollHomeHub onSelectPayrollTab={setTab} /> : null}

        {tab === 'runs' ? (
          <View style={styles.stack}>
            <View style={styles.runActionRow}>
              <AppButton
                label={showRunComposer ? 'Cancel New Run' : 'Start / Off-Cycle Run'}
                variant={showRunComposer ? 'outline' : 'primary'}
                icon={
                  <AppSymbol
                    name={showRunComposer ? 'xmark' : 'plus'}
                    size={15}
                    color={showRunComposer ? theme.textPrimary : theme.textOnBrand}
                    weight="semibold"
                  />
                }
                onPress={() => {
                  impactLight();
                  setPanelNotice(null);
                  setShowRunComposer((prev) => !prev);
                }}
                style={styles.flex}
              />
            </View>

            {showRunComposer ? (
              <PaydeskSectionCard
                title="Create Payroll Run"
                subtitle="Launch a regular monthly cycle or ad-hoc off-cycle payout"
                icon="banknote"
              >
                <View style={styles.chipRow}>
                  {(
                    [
                      { key: 'regular', label: 'Regular Monthly' },
                      { key: 'off_cycle', label: 'Off-Cycle Run' },
                    ] as const
                  ).map((opt) => {
                    const active = runMode === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          impactLight();
                          setRunMode(opt.key);
                        }}
                        style={({ pressed }) => [
                          styles.modePill,
                          {
                            backgroundColor: active
                              ? theme.brandPrimary
                              : pressed
                                ? highlightColor
                                : theme.bgSurfaceAlt,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          color={active ? theme.textOnBrand : theme.textPrimary}
                        >
                          {opt.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  value={runNotes}
                  onChangeText={setRunNotes}
                  placeholder={
                    runMode === 'off_cycle'
                      ? 'Off-cycle note (e.g. Q4 Performance Bonus)'
                      : 'Optional cycle label or notes'
                  }
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="default"
                  autoCapitalize="sentences"
                  returnKeyType="done"
                  style={[
                    styles.panelInput,
                    {
                      backgroundColor: theme.bgSurfaceAlt,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />

                <AppButton
                  label={runMode === 'off_cycle' ? 'Create Off-Cycle Run' : 'Start Regular Run'}
                  variant="primary"
                  loading={createRunMut.isPending}
                  icon={<AppSymbol name="checkmark" size={15} color={theme.textOnBrand} weight="semibold" />}
                  onPress={() => createRunMut.mutate()}
                />
              </PaydeskSectionCard>
            ) : null}

            {runsQuery.isLoading ? (
              <PayrollSkeleton />
            ) : (runsQuery.data || []).length === 0 ? (
              <EmptyState
                appearance="filled"
                accent="primary"
                backdrop="floor"
                illustration="receipts"
                title="No Payroll Runs"
                message="Monthly and off-cycle payroll runs will appear here."
              />
            ) : (
              <GroupedSection header="Payroll Runs" disableViewToggle>
                {(runsQuery.data || []).map((run, idx) => {
                  const runId = asStr(run.id);
                  const periodMonth = asNum(run.periodMonth, 0);
                  const periodYear = asNum(run.periodYear, 0);
                  const fallbackLabel =
                    periodMonth >= 1 && periodMonth <= 12 && periodYear > 2000
                      ? `${PANEL_MONTH_NAMES[periodMonth - 1]} ${periodYear} Payroll`
                      : 'Payroll Run';
                  const title = asStr(run.title || run.periodLabel, fallbackLabel);
                  const runType = asStr(run.runType, 'regular');
                  const statusStr = asStr(run.approvalStatus || run.status, 'DRAFT').toUpperCase();
                  const totalNet = asNum(run.totalNet ?? run.totalNetPay, 0);
                  const empCount = asNum(run.employeeCount, 0);

                  return (
                    <GroupedRow
                      key={runId || String(idx)}
                      title={title}
                      subtitle={`Net ${formatCurrency(totalNet)} · ${empCount} staff${runType !== 'regular' ? ` · ${runType.replace(/_/g, ' ').toUpperCase()}` : ''}`}
                      showChevron
                      onPress={() => {
                        if (!runId) return;
                        impactLight();
                        router.push(`/hr/payroll/runs/${runId}` as Href);
                      }}
                      trailing={
                        <PaydeskStatusPill
                          label={statusStr.replace(/_/g, ' ')}
                          tone={payrollStatusTone(statusStr)}
                        />
                      }
                      isLast={idx === (runsQuery.data || []).length - 1}
                    />
                  );
                })}
              </GroupedSection>
            )}
          </View>
        ) : null}

        {tab === 'claims' ? (
          claimsQuery.isLoading ? (
            <PayrollSkeleton />
          ) : (claimsQuery.data || []).length === 0 ? (
            <EmptyState
              appearance="filled"
              accent="primary"
              backdrop="floor"
              illustration="expenses"
              title="No Expense Claims"
              message="Employee reimbursement claims and OCR receipts will appear here."
            />
          ) : (
            <PaydeskSectionCard
              title="Expense Reimbursements"
              subtitle="Tap any claim to inspect OCR receipt & policy cap"
              icon="receipt"
              noPadding
            >
              {(claimsQuery.data || []).map((c, idx) => {
                const id = asStr(c.id) || `claim-${idx}`;
                const st = asStr(c.status, 'PENDING').toUpperCase();
                const isPending = st === 'PENDING' || st === 'SUBMITTED';
                const amount = asNum(c.amount, 0);
                const category = asStr(
                  (c.category as Record<string, unknown> | undefined)?.name || c.categoryName || c.category,
                  'General'
                );
                const merchant = asStr(c.merchant || c.vendorName, 'Submitted Receipt');
                const receiptUrl = asStr(c.receiptUrl || c.attachmentUrl || c.proofUrl);
                const ocrConfidence = asNum(c.ocrConfidence, receiptUrl ? 96 : 0);
                const policyCap = asNum(
                  c.policyCap ?? c.policyLimit ?? c.maxLimit ?? c.categoryLimit,
                  inferPolicyCap(category)
                );
                const capPct = policyCap > 0 ? Math.min(100, Math.round((amount / policyCap) * 100)) : 0;
                const overCap = policyCap > 0 && amount > policyCap;
                const isExpanded = expandedClaimId === id;
                const isLast = idx === (claimsQuery.data || []).length - 1;

                return (
                  <View
                    key={id}
                    style={[
                      !isLast
                        ? {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: theme.borderSubtle,
                          }
                        : undefined,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Toggle OCR and policy details for ${employeeDisplayName(c)}`}
                      onPress={() => {
                        impactLight();
                        setExpandedClaimId((prev) => (prev === id ? null : id));
                      }}
                      style={({ pressed }) => [
                        styles.richListRow,
                        pressed ? { backgroundColor: highlightColor } : undefined,
                      ]}
                    >
                      <View style={styles.richRowHeader}>
                        <View style={styles.flex}>
                          <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                            {employeeDisplayName(c)} · {asStr(c.title, 'Expense')}
                          </AppText>
                          <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                            {formatCurrency(amount)} · {category} · {formatShortDate(c.expenseDate || c.createdAt)}
                          </AppText>
                        </View>

                        <View style={styles.richRightGroup}>
                          {isPending && asStr(c.id) ? (
                            <ActionButtons
                              disabled={claimMut.isPending}
                              onApprove={() => claimMut.mutate({ id: asStr(c.id), status: 'approved' })}
                              onReject={() => claimMut.mutate({ id: asStr(c.id), status: 'rejected' })}
                            />
                          ) : (
                            <AppBadge label={st} tone={statusTone(st)} />
                          )}
                          <AppSymbol
                            name={isExpanded ? 'chevron.up' : 'chevron.down'}
                            size={13}
                            color={theme.textMuted}
                            weight="semibold"
                          />
                        </View>
                      </View>

                      <View style={styles.inlinePillStrip}>
                        <PaydeskStatusPill
                          icon={receiptUrl ? undefined : 'doc'}
                          iconNode={
                            receiptUrl ? (
                              (() => {
                                const receiptKind = resolveCanonicalFileKind(receiptUrl);
                                return receiptKind ? (
                                  <CanonicalFileIcon kind={receiptKind} size={13} />
                                ) : (
                                  <DocFileIcon size={13} />
                                );
                              })()
                            ) : undefined
                          }
                          label={
                            receiptUrl
                              ? ocrConfidence > 0
                                ? `OCR ${ocrConfidence}% Match`
                                : 'Receipt Attached'
                              : 'No Receipt'
                          }
                          tone={receiptUrl ? 'ready' : 'warning'}
                        />
                        <PaydeskStatusPill
                          icon="shield.checkmark"
                          label={overCap ? 'Over Policy Cap' : 'Within Cap'}
                          tone={overCap ? 'blocked' : 'ready'}
                        />
                      </View>
                    </Pressable>

                    {isExpanded ? (
                      <View
                        style={[
                          styles.expandedDetailBox,
                          { backgroundColor: theme.bgSurfaceAlt, borderTopColor: theme.borderSubtle },
                        ]}
                      >
                        <View style={styles.detailKvRow}>
                          <AppText variant="micro" color={theme.textMuted}>
                            MERCHANT & RECEIPT
                          </AppText>
                          <AppText variant="captionSemiBold" color={theme.textPrimary}>
                            {merchant}
                          </AppText>
                        </View>
                        <View style={styles.detailKvRow}>
                          <AppText variant="micro" color={theme.textMuted}>
                            POLICY CAP USAGE
                          </AppText>
                          <AppText
                            variant="captionSemiBold"
                            color={overCap ? theme.danger : theme.success}
                            tabular
                          >
                            {formatCurrency(amount)} / {formatCurrency(policyCap)} ({capPct}%)
                          </AppText>
                        </View>
                        <HatchedBar
                          value={capPct}
                          max={100}
                          tone={overCap ? 'danger' : capPct > 80 ? 'amber' : 'success'}
                          height={7}
                        />
                        {asStr(c.description || c.notes) ? (
                          <AppText variant="caption" color={theme.textSecondary}>
                            {asStr(c.description || c.notes)}
                          </AppText>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </PaydeskSectionCard>
          )
        ) : null}

        {tab === 'loans' ? (
          loansQuery.isLoading ? (
            <PayrollSkeleton />
          ) : (loansQuery.data || []).length === 0 ? (
            <EmptyState
              appearance="filled"
              accent="primary"
              backdrop="floor"
              illustration="bank-accounts"
              title="No Loan Requests"
              message="Employee loans and repayment trackers will appear here."
            />
          ) : (
            <View style={styles.stack}>
              {/* By-Type Summary Card */}
              <PaydeskSectionCard
                title="Loans by Type"
                subtitle={`${(loansQuery.data || []).length} total · Principal ${formatCompactCurrency(loansByTypeSummary.grandPrincipal, 'INR')}`}
                icon="chart.bar"
              >
                <View style={styles.loanTypeList}>
                  {loansByTypeSummary.rows.map((row) => {
                    const sharePct =
                      loansByTypeSummary.grandPrincipal > 0
                        ? Math.round((row.totalPrincipal / loansByTypeSummary.grandPrincipal) * 100)
                        : 0;
                    return (
                      <View key={row.type} style={styles.loanTypeItem}>
                        <View style={styles.detailKvRow}>
                          <AppText variant="captionSemiBold" color={theme.textPrimary}>
                            {row.type} ({row.count})
                          </AppText>
                          <AppText variant="micro" color={theme.textSecondary} tabular>
                            Out. {formatCompactCurrency(row.totalOutstanding, 'INR')} /{' '}
                            {formatCompactCurrency(row.totalPrincipal, 'INR')}
                          </AppText>
                        </View>
                        <HatchedBar value={sharePct} max={100} tone="primary" height={7} />
                      </View>
                    );
                  })}
                </View>
              </PaydeskSectionCard>

              {/* Individual Employee Loans with Repayment Bar & Profile Tap */}
              <PaydeskSectionCard
                title="Employee Loans"
                subtitle="Tap employee to open profile"
                icon="creditcard"
                noPadding
              >
                {(loansQuery.data || []).map((ln, idx) => {
                  const id = asStr(ln.id);
                  const st = asStr(ln.status, 'PENDING').toUpperCase();
                  const empId = resolveEmployeeId(ln);
                  const empName = employeeDisplayName(ln);
                  const principal = asNum(ln.principal ?? ln.amount, 0);
                  const outstanding = asNum(
                    ln.outstandingBalance ?? ln.remainingBalance ?? ln.remainingAmount,
                    st === 'PENDING' ? principal : Math.max(0, principal - asNum(ln.repaidAmount, 0))
                  );
                  const paid = Math.max(0, Math.min(principal, asNum(ln.repaidAmount, principal - outstanding)));
                  const paidPct = principal > 0 ? Math.round((paid / principal) * 100) : 0;
                  const tenure = asNum(ln.tenureMonths, 12);
                  const emi = asNum(ln.monthlyEmi ?? ln.emiAmount, tenure > 0 ? principal / tenure : 0);
                  const isLast = idx === (loansQuery.data || []).length - 1;

                  return (
                    <View
                      key={id || String(idx)}
                      style={[
                        styles.richListRow,
                        !isLast
                          ? {
                              borderBottomWidth: StyleSheet.hairlineWidth,
                              borderBottomColor: theme.borderSubtle,
                            }
                          : undefined,
                      ]}
                    >
                      <View style={styles.richRowHeader}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`View ${empName} employee profile`}
                          disabled={!empId}
                          onPress={() => {
                            if (!empId) return;
                            impactLight();
                            router.push({
                              pathname: '/hr/employees/[id]' as never,
                              params: { id: empId, name: empName },
                            });
                          }}
                          style={({ pressed }) => [
                            styles.profileLinkTap,
                            pressed && empId ? { opacity: 0.7 } : undefined,
                          ]}
                        >
                          <View style={styles.flex}>
                            <View style={styles.nameChevronRow}>
                              <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                                {empName}
                              </AppText>
                              {empId ? (
                                <AppSymbol
                                  name="chevron.right"
                                  size={12}
                                  color={theme.textMuted}
                                  weight="semibold"
                                />
                              ) : null}
                            </View>
                            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                              {asStr(ln.loanType, 'Loan')} · {tenure} mos · EMI {formatCurrency(emi)}
                            </AppText>
                          </View>
                        </Pressable>

                        {st === 'PENDING' && id ? (
                          <ActionButtons
                            disabled={loanMut.isPending}
                            onApprove={() => loanMut.mutate({ id, status: 'approved' })}
                            onReject={() => loanMut.mutate({ id, status: 'rejected' })}
                          />
                        ) : (
                          <AppBadge label={st} tone={statusTone(st)} />
                        )}
                      </View>

                      <View style={styles.repaymentWrap}>
                        <View style={styles.detailKvRow}>
                          <AppText variant="micro" color={theme.textMuted}>
                            REPAYMENT PROGRESS
                          </AppText>
                          <AppText variant="micro" color={theme.textPrimary} tabular>
                            {formatCompactCurrency(paid, 'INR')} / {formatCompactCurrency(principal, 'INR')} ({paidPct}%)
                          </AppText>
                        </View>
                        <HatchedBar
                          value={paid}
                          max={Math.max(1, principal)}
                          tone={paidPct >= 100 ? 'success' : paidPct > 0 ? 'primary' : 'amber'}
                          height={8}
                        />
                      </View>
                    </View>
                  );
                })}
              </PaydeskSectionCard>
            </View>
          )
        ) : null}

        {tab === 'ewa' ? (
          ewaQuery.isLoading ? (
            <PayrollSkeleton />
          ) : ewaRequests.length === 0 ? (
            <EmptyState
              appearance="filled"
              accent="primary"
              backdrop="floor"
              illustration="wallet"
              title="No Salary Advances"
              message="Earned Wage Access and salary advance recoveries will appear here."
            />
          ) : (
            <PaydeskSectionCard
              title="Salary Advances & EWA"
              subtitle="Installment tracking & payroll auto-recovery schedule"
              icon="wallet"
              noPadding
            >
              {ewaRequests.map((req, idx) => {
                const id = asStr(req.id) || `ewa-${idx}`;
                const st = asStr(req.status, 'PENDING').toUpperCase();
                const amount = asNum(req.requestedAmountInr ?? req.amount, 0);
                const totalInst = Math.max(
                  1,
                  asNum(req.totalInstallments ?? req.installments ?? req.repaymentInstallments ?? req.tenureMonths, 3)
                );
                const paidInst = Math.min(
                  totalInst,
                  asNum(
                    req.paidInstallments ?? req.installmentsPaid,
                    st === 'PAID' || st === 'SETTLED' ? totalInst : st === 'APPROVED' ? Math.min(2, totalInst) : 0
                  )
                );
                const perInstAmount = totalInst > 0 ? amount / totalInst : amount;
                const remainingBalance = Math.max(0, amount - perInstAmount * paidInst);
                const autoRecover = req.autoRecover !== false && req.autoDeduct !== false;
                const nextRecoveryDate = formatShortDate(
                  req.nextRecoveryDate ?? req.repaymentDate ?? req.deductionDate,
                  'Next Pay Cycle'
                );
                const isExpanded = expandedAdvanceId === id;
                const isLast = idx === ewaRequests.length - 1;

                return (
                  <View
                    key={id}
                    style={[
                      !isLast
                        ? {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: theme.borderSubtle,
                          }
                        : undefined,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Toggle repayment schedule for ${employeeDisplayName(req)}`}
                      onPress={() => {
                        impactLight();
                        setExpandedAdvanceId((prev) => (prev === id ? null : id));
                      }}
                      style={({ pressed }) => [
                        styles.richListRow,
                        pressed ? { backgroundColor: highlightColor } : undefined,
                      ]}
                    >
                      <View style={styles.richRowHeader}>
                        <View style={styles.flex}>
                          <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                            {employeeDisplayName(req)} · {formatCurrency(amount)}
                          </AppText>
                          <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                            Requested {formatShortDate(req.createdAt)} · Recovery {nextRecoveryDate}
                          </AppText>
                        </View>

                        <View style={styles.richRightGroup}>
                          {st === 'PENDING' && asStr(req.id) ? (
                            <ActionButtons
                              disabled={ewaMut.isPending}
                              onApprove={() => ewaMut.mutate({ id: asStr(req.id), action: 'approve' })}
                              onReject={() => ewaMut.mutate({ id: asStr(req.id), action: 'reject' })}
                            />
                          ) : (
                            <AppBadge label={st} tone={statusTone(st)} />
                          )}
                          <AppSymbol
                            name={isExpanded ? 'chevron.up' : 'chevron.down'}
                            size={13}
                            color={theme.textMuted}
                            weight="semibold"
                          />
                        </View>
                      </View>

                      <View style={styles.inlinePillStrip}>
                        <PaydeskStatusPill
                          label={`${paidInst}/${totalInst} Paid`}
                          tone={paidInst >= totalInst ? 'ready' : paidInst > 0 ? 'pending' : 'warning'}
                        />
                        <PaydeskStatusPill
                          icon="arrow.triangle.2.circlepath"
                          label={autoRecover ? 'Auto-Recovery' : 'Manual Recovery'}
                          tone={autoRecover ? 'ready' : 'neutral'}
                        />
                      </View>
                    </Pressable>

                    {isExpanded ? (
                      <View
                        style={[
                          styles.expandedDetailBox,
                          { backgroundColor: theme.bgSurfaceAlt, borderTopColor: theme.borderSubtle },
                        ]}
                      >
                        <View style={styles.detailKvRow}>
                          <AppText variant="micro" color={theme.textMuted}>
                            REPAYMENT SCHEDULE
                          </AppText>
                          <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                            {formatCurrency(perInstAmount)} / cycle × {totalInst}
                          </AppText>
                        </View>
                        <View style={styles.detailKvRow}>
                          <AppText variant="micro" color={theme.textMuted}>
                            REMAINING BALANCE
                          </AppText>
                          <AppText variant="captionSemiBold" color={theme.accentInfo} tabular>
                            {formatCurrency(remainingBalance)}
                          </AppText>
                        </View>
                        <HatchedBar
                          value={paidInst}
                          max={totalInst}
                          tone={paidInst >= totalInst ? 'success' : 'primary'}
                          height={7}
                        />
                        <AppText variant="caption" color={theme.textSecondary}>
                          {autoRecover
                            ? `Automatically deducted on ${nextRecoveryDate} via regular payroll.`
                            : 'Scheduled for manual settlement confirmation by HR Finance.'}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </PaydeskSectionCard>
          )
        ) : null}
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, alignItems: 'center', gap: 4 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderRadius: Radius.full,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    fontSize: 16,
  },
  searchToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flex: { flex: 1 },
  empRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  empMainTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  empGridCard: {
    flex: 1,
    gap: 10,
    justifyContent: 'space-between',
  },
  empGridTop: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  empGridMain: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  empGridName: {
    textAlign: 'center',
    marginTop: 4,
  },
  empGridSub: {
    textAlign: 'center',
  },
  empGridActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  gridActionBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  periodBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  periodStepBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodLabelCol: {
    alignItems: 'center',
    gap: 1,
  },
  runActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modePill: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelInput: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  richListRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  richRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  richRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlinePillStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  expandedDetailBox: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  detailKvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  loanTypeList: {
    gap: 10,
  },
  loanTypeItem: {
    gap: 5,
  },
  profileLinkTap: {
    flex: 1,
    minWidth: 0,
  },
  nameChevronRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  repaymentWrap: {
    gap: 5,
  },
  quickActionCard: {
    gap: 10,
  },
  quickActionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inlineMetricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
});
