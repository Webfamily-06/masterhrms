import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Href, useRouter } from 'expo-router';
import {
  asNum,
  asStr,
  employeeDisplayName,
  formatCurrency,
  formatShortDate,
  statusTone,
} from '@/components/ess/helpers';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { getLiquidGlassStyle, type ListViewMode, ViewModeToggle } from '@/components/ui/liquid-glass';
import { AttendanceHistoryList } from '@/components/ess/attendance-history-list';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import {
  ApprovalCardSkeleton,
  AttendanceLogSkeleton,
  EmployeeRowSkeleton,
  PayrollSkeleton,
} from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { GroupStackedAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/services/api';
import { chatApi } from '@/services/chat-api';
import { hrmsApi } from '@/services/hrms-api';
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

export function HrApprovalsPanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const setApprovalConfirm = useSheetStore((s) => s.setApprovalConfirm);
  const [tab, setTab] = useState<'leaves' | 'regs' | 'profile' | 'expenses'>('leaves');
  const [decisionNotice, setDecisionNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);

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
      await queryClient.invalidateQueries({ queryKey: ['hr-leave-apps-pending'] });
      await queryClient.invalidateQueries({ queryKey: ['hr-dashboard'] });
    },
    onError: (err) => void handleDecisionError(err, 'hr-leave-apps-pending'),
  });

  const regMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      hrmsApi.actionHrRegularization(id, action),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDecisionNotice({ tone: 'success', text: `Regularization ${vars.action === 'approve' ? 'approved' : 'rejected'}.` });
      await queryClient.invalidateQueries({ queryKey: ['hr-regs'] });
    },
    onError: (err) => void handleDecisionError(err, 'hr-regs'),
  });

  const profMut = useMutation({
    mutationFn: ({ id, action, remarks }: { id: string; action: 'approve' | 'reject'; remarks?: string }) =>
      hrmsApi.actionHrProfileChangeRequest(id, action, remarks),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDecisionNotice({ tone: 'success', text: `Profile change ${vars.action === 'approve' ? 'approved' : 'rejected'}.` });
      await queryClient.invalidateQueries({ queryKey: ['hr-profile-changes'] });
    },
    onError: (err) => void handleDecisionError(err, 'hr-profile-changes'),
  });

  const reimbMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      hrmsApi.actionHrReimbursement(id, status),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDecisionNotice({ tone: 'success', text: `Claim ${vars.status}.` });
      await queryClient.invalidateQueries({ queryKey: ['hr-reimbursements'] });
    },
    onError: (err) => void handleDecisionError(err, 'hr-reimbursements'),
  });

  const openApprovalPopup = (opts: {
    requesterName: string;
    requestType: string;
    summary: string;
    action: 'approve' | 'reject';
    onConfirm: (remarks: string) => Promise<void>;
  }) => {
    void impactLight();
    setApprovalConfirm({
      title: opts.action === 'approve' ? `Approve ${opts.requestType}` : `Reject ${opts.requestType}`,
      requesterName: opts.requesterName,
      requestType: opts.requestType,
      summary: opts.summary,
      action: opts.action,
      onConfirm: opts.onConfirm,
    });
    router.push('/sheets/approval-confirm' as Href);
  };

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={(next) => {
          setDecisionNotice(null);
          setTab(next);
        }}
        options={[
          { key: 'leaves', label: 'Leaves' },
          { key: 'regs', label: 'Regularize' },
          { key: 'profile', label: 'Profile' },
          { key: 'expenses', label: 'Claims' },
        ]}
      />

      <SwipeTabView
        tabs={['leaves', 'regs', 'profile', 'expenses'] as const}
        value={tab}
        onChange={(next) => {
          setDecisionNotice(null);
          setTab(next);
        }}
        style={styles.stack}
      >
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
        </View>
      ) : null}

      {tab === 'leaves' ? (
        leavesQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : leavesQuery.isError ? (
          <ErrorState message="Unable to load leave approvals." onRetry={() => void leavesQuery.refetch()} />
        ) : (leavesQuery.data || []).length === 0 ? (
          <EmptyState illustration="leave-requests" title="No Pending Leaves" message="All employee leave applications are up to date." />
        ) : (
          <GroupedSection header="Leave Approval Queue">
            {(leavesQuery.data || []).map((lv, idx) => {
              const id = asStr(lv.id);
              const st = asStr(lv.status, 'PENDING').toUpperCase();
              const isPending = st === 'PENDING';
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={employeeDisplayName(lv)}
                  subtitle={`${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)} · ${asStr(lv.reason, 'Leave')}`}
                  trailing={
                    isPending && id ? (
                      <ActionButtons
                        disabled={leaveMut.isPending}
                        onApprove={() =>
                          openApprovalPopup({
                            requesterName: employeeDisplayName(lv),
                            requestType: 'Leave Request',
                            summary: `${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)} · ${asStr(lv.reason, 'Leave')}`,
                            action: 'approve',
                            onConfirm: async (remarks) => {
                              await leaveMut.mutateAsync({ id, action: 'approve', remarks });
                            },
                          })
                        }
                        onReject={() =>
                          openApprovalPopup({
                            requesterName: employeeDisplayName(lv),
                            requestType: 'Leave Request',
                            summary: `${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)} · ${asStr(lv.reason, 'Leave')}`,
                            action: 'reject',
                            onConfirm: async (remarks) => {
                              await leaveMut.mutateAsync({ id, action: 'reject', remarks });
                            },
                          })
                        }
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (leavesQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'regs' ? (
        regsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : regsQuery.isError ? (
          <ErrorState message="Unable to load regularizations." onRetry={() => void regsQuery.refetch()} />
        ) : (regsQuery.data || []).length === 0 ? (
          <EmptyState illustration="shifts" title="No Regularizations" message="Attendance correction requests will appear here." />
        ) : (
          <GroupedSection header="Regularization Queue">
            {(regsQuery.data || []).map((r, idx) => {
              const id = asStr(r.id);
              const st = asStr(r.status, 'PENDING').toUpperCase();
              const isPending = st === 'PENDING';
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={employeeDisplayName(r)}
                  subtitle={`${formatShortDate(r.attendanceDate || r.date)} · ${asStr(r.reason, 'Missed punch')}`}
                  trailing={
                    isPending && id ? (
                      <ActionButtons
                        disabled={regMut.isPending}
                        onApprove={() =>
                          openApprovalPopup({
                            requesterName: employeeDisplayName(r),
                            requestType: 'Attendance Regularization',
                            summary: `${formatShortDate(r.attendanceDate || r.date)} · ${asStr(r.reason, 'Missed punch')}`,
                            action: 'approve',
                            onConfirm: async () => {
                              await regMut.mutateAsync({ id, action: 'approve' });
                            },
                          })
                        }
                        onReject={() =>
                          openApprovalPopup({
                            requesterName: employeeDisplayName(r),
                            requestType: 'Attendance Regularization',
                            summary: `${formatShortDate(r.attendanceDate || r.date)} · ${asStr(r.reason, 'Missed punch')}`,
                            action: 'reject',
                            onConfirm: async () => {
                              await regMut.mutateAsync({ id, action: 'reject' });
                            },
                          })
                        }
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (regsQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'profile' ? (
        profileQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : profileQuery.isError ? (
          <ErrorState message="Unable to load profile change requests." onRetry={() => void profileQuery.refetch()} />
        ) : (profileQuery.data || []).length === 0 ? (
          <EmptyState illustration="teams" title="No Profile Changes" message="Employee profile update requests will appear here." />
        ) : (
          <GroupedSection header="Profile Change Requests">
            {(profileQuery.data || []).map((p, idx) => {
              const id = asStr(p.id);
              const st = asStr(p.status, 'PENDING').toUpperCase();
              const isPending = st === 'PENDING';
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={`${employeeDisplayName(p)} · ${asStr(p.fieldCategory, 'Profile')}`}
                  subtitle={asStr(p.reason, formatShortDate(p.createdAt))}
                  trailing={
                    isPending && id ? (
                      <ActionButtons
                        disabled={profMut.isPending}
                        onApprove={() =>
                          openApprovalPopup({
                            requesterName: employeeDisplayName(p),
                            requestType: `Profile Update (${asStr(p.fieldCategory, 'Profile')})`,
                            summary: asStr(p.reason, formatShortDate(p.createdAt)),
                            action: 'approve',
                            onConfirm: async (remarks) => {
                              await profMut.mutateAsync({ id, action: 'approve', remarks });
                            },
                          })
                        }
                        onReject={() =>
                          openApprovalPopup({
                            requesterName: employeeDisplayName(p),
                            requestType: `Profile Update (${asStr(p.fieldCategory, 'Profile')})`,
                            summary: asStr(p.reason, formatShortDate(p.createdAt)),
                            action: 'reject',
                            onConfirm: async (remarks) => {
                              await profMut.mutateAsync({ id, action: 'reject', remarks });
                            },
                          })
                        }
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (profileQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'expenses' ? (
        reimbQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : reimbQuery.isError ? (
          <ErrorState message="Unable to load expense claims." onRetry={() => void reimbQuery.refetch()} />
        ) : (reimbQuery.data || []).length === 0 ? (
          <EmptyState illustration="expenses" title="No Pending Claims" message="Employee reimbursement claims will appear here." />
        ) : (
          <GroupedSection header="Reimbursement Claims">
            {(reimbQuery.data || []).map((c, idx) => {
              const id = asStr(c.id);
              const st = asStr(c.status, 'PENDING').toUpperCase();
              const isPending = st === 'PENDING' || st === 'SUBMITTED';
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={`${employeeDisplayName(c)} · ${asStr(c.title, 'Claim')}`}
                  subtitle={`${formatCurrency(asNum(c.amount, 0))} · ${formatShortDate(c.expenseDate || c.createdAt)}`}
                  trailing={
                    isPending && id ? (
                      <ActionButtons
                        disabled={reimbMut.isPending}
                        onApprove={() =>
                          openApprovalPopup({
                            requesterName: employeeDisplayName(c),
                            requestType: 'Reimbursement Claim',
                            summary: `${asStr(c.title, 'Claim')} · ${formatCurrency(asNum(c.amount, 0))} · ${formatShortDate(c.expenseDate || c.createdAt)}`,
                            action: 'approve',
                            onConfirm: async () => {
                              await reimbMut.mutateAsync({ id, status: 'approved' });
                            },
                          })
                        }
                        onReject={() =>
                          openApprovalPopup({
                            requesterName: employeeDisplayName(c),
                            requestType: 'Reimbursement Claim',
                            summary: `${asStr(c.title, 'Claim')} · ${formatCurrency(asNum(c.amount, 0))} · ${formatShortDate(c.expenseDate || c.createdAt)}`,
                            action: 'reject',
                            onConfirm: async () => {
                              await reimbMut.mutateAsync({ id, status: 'rejected' });
                            },
                          })
                        }
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (reimbQuery.data || []).length - 1}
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
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'employees', label: 'Employees', count: list.length },
          { key: 'departments', label: 'Departments', count: orgDepts.length || deptGroups.length },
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
          {employeesQuery.isLoading ? (
            <EmployeeRowSkeleton count={6} />
          ) : employeesQuery.isError ? (
            <ErrorState message="Unable to load HR employee directory." onRetry={() => void employeesQuery.refetch()} />
          ) : deptGroups.length === 0 ? (
            <EmptyState illustration="teams" title="No Employees Found" message="Try clearing the search query." />
          ) : (
            deptGroups.map(([dept, members], dIdx) => (
              <GroupedSection
                key={dept}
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
                          <Pressable
                            accessibilityRole="button"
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
                          </Pressable>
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
                        <Pressable
                          accessibilityRole="button"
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
                        </Pressable>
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
            ))
          )}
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
    </View>
  );
}

export function HrAttendancePanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'live' | 'records' | 'overtime' | 'shifts'>('live');

  const liveQuery = useQuery({ queryKey: ['hr-att-live'], queryFn: () => hrmsApi.getHrLiveAttendance(), enabled: tab === 'live' });
  const recordsQuery = useQuery({ queryKey: ['hr-att-records'], queryFn: () => hrmsApi.getHrAttendanceRecords(), enabled: tab === 'records' });
  const otQuery = useQuery({ queryKey: ['hr-att-ot'], queryFn: () => hrmsApi.getHrOvertimeRequests(), enabled: tab === 'overtime' });
  const shiftsQuery = useQuery({ queryKey: ['hr-att-shifts'], queryFn: () => hrmsApi.getHrShifts(), enabled: tab === 'shifts' });

  const otMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) => hrmsApi.actionHrOvertime(id, action),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-att-ot'] });
    },
    onError: () => void notifyError(),
  });

  const liveSummary = (liveQuery.data?.summary as Record<string, unknown> | undefined) || liveQuery.data || {};
  const liveRows = (Array.isArray(liveQuery.data?.records) ? liveQuery.data.records : Array.isArray(liveQuery.data?.employees) ? liveQuery.data.employees : []) as Record<string, unknown>[];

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
          { key: 'shifts', label: 'Shifts' },
        ]}
      />

      <SwipeTabView
        tabs={['live', 'records', 'overtime', 'shifts'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'live' ? (
        liveQuery.isLoading ? (
          <AttendanceLogSkeleton count={5} />
        ) : (
          <>
            <View style={styles.kpiRow}>
              <AppCard padding={14} style={styles.kpiCard}>
                <AppText variant="h1" color={theme.success} tabular>
                  {asNum(liveSummary.present ?? liveSummary.presentToday, 0)}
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
        ) : (otQuery.data || []).length === 0 ? (
          <EmptyState title="No Overtime Requests" message="Employee overtime claims will appear here." />
        ) : (
          <GroupedSection header="Overtime Queue">
            {(otQuery.data || []).map((ot, idx) => {
              const id = asStr(ot.id);
              const st = asStr(ot.status, 'PENDING').toUpperCase();
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={`${employeeDisplayName(ot)} · ${asNum(ot.hours, 0)}h`}
                  subtitle={`${formatShortDate(ot.date)} · ${asStr(ot.reason, 'Overtime')}`}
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

      {tab === 'shifts' ? (
        shiftsQuery.isLoading ? (
          <AttendanceLogSkeleton count={3} />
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
      </SwipeTabView>
    </View>
  );
}

export function HrLeavePanel() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'apps' | 'balances' | 'types'>('apps');

  const appsQuery = useQuery({ queryKey: ['hr-leave-apps'], queryFn: () => hrmsApi.getHrLeaveApplications(), enabled: tab === 'apps' });
  const balQuery = useQuery({ queryKey: ['hr-leave-balances'], queryFn: () => hrmsApi.getHrLeaveBalances(), enabled: tab === 'balances' });
  const typesQuery = useQuery({ queryKey: ['hr-leave-types'], queryFn: () => hrmsApi.getHrLeaveTypes(), enabled: tab === 'types' });

  const actionMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) => hrmsApi.actionHrLeaveApplication(id, action),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-leave-apps'] });
    },
    onError: () => void notifyError(),
  });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'apps', label: 'Applications' },
          { key: 'balances', label: 'Balances' },
          { key: 'types', label: 'Leave Types' },
        ]}
      />

      <SwipeTabView
        tabs={['apps', 'balances', 'types'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'apps' ? (
        appsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (appsQuery.data || []).length === 0 ? (
          <EmptyState title="No Leave Applications" message="Employee leave requests will appear here." />
        ) : (
          <GroupedSection header="All Leave Applications">
            {(appsQuery.data || []).slice(0, 40).map((lv, idx) => {
              const id = asStr(lv.id);
              const st = asStr(lv.status, 'PENDING').toUpperCase();
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={employeeDisplayName(lv)}
                  subtitle={`${formatShortDate(lv.startDate)} → ${formatShortDate(lv.endDate)} · ${asStr((lv.leaveType as Record<string, unknown> | undefined)?.name || lv.leaveTypeName, 'Leave')}`}
                  trailing={
                    st === 'PENDING' && id ? (
                      <ActionButtons
                        disabled={actionMut.isPending}
                        onApprove={() => actionMut.mutate({ id, action: 'approve' })}
                        onReject={() => actionMut.mutate({ id, action: 'reject' })}
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === Math.min((appsQuery.data || []).length, 40) - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'balances' ? (
        balQuery.isLoading ? (
          <EmployeeRowSkeleton count={5} />
        ) : (balQuery.data || []).length === 0 ? (
          <EmptyState title="No Balances" message="Employee leave allocations will appear here." />
        ) : (
          <GroupedSection header="Employee Leave Balances">
            {(balQuery.data || []).slice(0, 40).map((b, idx) => (
              <GroupedRow
                key={asStr(b.id) || String(idx)}
                title={employeeDisplayName(b)}
                subtitle={asStr((b.leaveType as Record<string, unknown> | undefined)?.name || b.leaveTypeName, 'Leave Quota')}
                trailing={<AppBadge label={`${asNum(b.available ?? b.remaining ?? b.balance, 0)} d`} tone="info" />}
                isLast={idx === Math.min((balQuery.data || []).length, 40) - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'types' ? (
        typesQuery.isLoading ? (
          <EmployeeRowSkeleton count={4} />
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

export function HrPayrollPanel() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'runs' | 'claims' | 'loans' | 'ewa'>('runs');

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

  const claimMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) => hrmsApi.actionHrReimbursement(id, status),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-reimbursements'] });
    },
    onError: () => void notifyError(),
  });

  const loanMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) => hrmsApi.actionHrLoan(id, status),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-loans'] });
    },
    onError: () => void notifyError(),
  });

  const ewaMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) => hrmsApi.actionHrEwaRequest(id, action),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-ewa'] });
    },
    onError: () => void notifyError(),
  });

  const ewaRequests = useMemo(() => {
    const raw = ewaQuery.data || {};
    return Array.isArray(raw.requests) ? (raw.requests as Record<string, unknown>[]) : [];
  }, [ewaQuery.data]);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'runs', label: 'Payroll Runs' },
          { key: 'claims', label: 'Claims' },
          { key: 'loans', label: 'Loans' },
          { key: 'ewa', label: 'EWA' },
        ]}
      />

      <SwipeTabView
        tabs={['runs', 'claims', 'loans', 'ewa'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'runs' ? (
        runsQuery.isLoading ? (
          <PayrollSkeleton />
        ) : (runsQuery.data || []).length === 0 ? (
          <EmptyState title="No Payroll Runs" message="Monthly payroll cycles will appear here." />
        ) : (
          <GroupedSection header="Payroll Runs">
            {(runsQuery.data || []).map((run, idx) => (
              <GroupedRow
                key={asStr(run.id) || String(idx)}
                title={asStr(run.title || run.periodLabel, 'Payroll Run')}
                subtitle={`Net: ${formatCurrency(asNum(run.totalNet ?? run.totalNetPay, 0))} · ${asNum(run.employeeCount, 0)} staff`}
                trailing={<AppBadge label={asStr(run.status, 'DRAFT').toUpperCase()} tone={statusTone(run.status)} />}
                isLast={idx === (runsQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'claims' ? (
        claimsQuery.isLoading ? (
          <PayrollSkeleton />
        ) : (claimsQuery.data || []).length === 0 ? (
          <EmptyState title="No Claims" message="Employee reimbursements will appear here." />
        ) : (
          <GroupedSection header="Expense Reimbursements">
            {(claimsQuery.data || []).map((c, idx) => {
              const id = asStr(c.id);
              const st = asStr(c.status, 'PENDING').toUpperCase();
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={`${employeeDisplayName(c)} · ${asStr(c.title, 'Expense')}`}
                  subtitle={formatCurrency(asNum(c.amount, 0))}
                  trailing={
                    (st === 'PENDING' || st === 'SUBMITTED') && id ? (
                      <ActionButtons
                        disabled={claimMut.isPending}
                        onApprove={() => claimMut.mutate({ id, status: 'approved' })}
                        onReject={() => claimMut.mutate({ id, status: 'rejected' })}
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (claimsQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'loans' ? (
        loansQuery.isLoading ? (
          <PayrollSkeleton />
        ) : (loansQuery.data || []).length === 0 ? (
          <EmptyState title="No Loan Requests" message="Salary advances and loans will appear here." />
        ) : (
          <GroupedSection header="Employee Loans">
            {(loansQuery.data || []).map((ln, idx) => {
              const id = asStr(ln.id);
              const st = asStr(ln.status, 'PENDING').toUpperCase();
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={`${employeeDisplayName(ln)} · ${formatCurrency(asNum(ln.principal ?? ln.amount, 0))}`}
                  subtitle={`${asNum(ln.tenureMonths, 12)} mos · ${asStr(ln.loanType, 'Loan')}`}
                  trailing={
                    st === 'PENDING' && id ? (
                      <ActionButtons
                        disabled={loanMut.isPending}
                        onApprove={() => loanMut.mutate({ id, status: 'approved' })}
                        onReject={() => loanMut.mutate({ id, status: 'rejected' })}
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (loansQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'ewa' ? (
        ewaQuery.isLoading ? (
          <PayrollSkeleton />
        ) : ewaRequests.length === 0 ? (
          <EmptyState title="No EWA Requests" message="Earned Wage Access drawdowns will appear here." />
        ) : (
          <GroupedSection header="EWA Drawdown Requests">
            {ewaRequests.map((req, idx) => {
              const id = asStr(req.id);
              const st = asStr(req.status, 'PENDING').toUpperCase();
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={`${employeeDisplayName(req)} · ${formatCurrency(asNum(req.requestedAmountInr ?? req.amount, 0))}`}
                  subtitle={formatShortDate(req.createdAt)}
                  trailing={
                    st === 'PENDING' && id ? (
                      <ActionButtons
                        disabled={ewaMut.isPending}
                        onApprove={() => ewaMut.mutate({ id, action: 'approve' })}
                        onReject={() => ewaMut.mutate({ id, action: 'reject' })}
                      />
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === ewaRequests.length - 1}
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
  stack: { gap: 12 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, alignItems: 'center', gap: 4 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionBtn: {
    width: 32,
    height: 32,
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
    fontSize: 14,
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
    width: 32,
    height: 32,
    borderRadius: 16,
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
});
