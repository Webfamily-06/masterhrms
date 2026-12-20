import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, employeeDisplayName, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  formatSignedDelta,
  getStatutoryLabels,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
  type PaydeskStatusTone,
  PayRunStagePillBar,
  type PayRunStageKey,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import {
  CanonicalFileIcon,
  ExcelFileIcon,
  FolderFileIcon,
  PdfFileIcon,
  resolveCanonicalFileKind,
} from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  SharedElementDestination,
  SharedElementSource,
  SpringPressable,
  SpringToggle,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { DetailHeroSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { downloadAuthenticatedFile, downloadAuthenticatedPdf } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type RegisterFilter = 'all' | 'ready' | 'flagged' | 'on_hold';

interface RegisterEntry {
  id: string;
  payslipId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designation: string;
  basicSalary: number;
  variableAndOt: number;
  grossPay: number;
  deductions: number;
  netPay: number;
  lopDays: number;
  otHours: number;
  isOnHold: boolean;
  isFlagged: boolean;
  flagReasons: string[];
  prevNet: number | null;
  deltaNet: number | null;
  deltaPct: number | null;
  overrideCount: number;
  lastOverrideNote: string | null;
}

const MONTH_NAMES = [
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

function resolveRunStatusTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s.includes('paid') || s.includes('closed') || s.includes('publish') || s.includes('output')) {
    return 'ready';
  }
  if (s.includes('approv')) return 'ready';
  if (s.includes('review') || s.includes('calc') || s.includes('process')) return 'pending';
  if (s.includes('hold') || s.includes('flag') || s.includes('fail')) return 'blocked';
  return 'warning';
}

function isRunFinalizedOrPaid(status: string, approvalStatus: string, isPublished: boolean): boolean {
  const combined = `${status} ${approvalStatus}`.toLowerCase();
  return (
    isPublished ||
    combined.includes('paid') ||
    combined.includes('closed') ||
    combined.includes('completed') ||
    combined.includes('outputs_generated') ||
    combined.includes('approved')
  );
}

export default function PayrollRunReviewScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [filter, setFilter] = useState<RegisterFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedEmployeeId, setExpandedEmployeeId] = useState<string | null>(null);

  // Inline override editor state per expanded employee
  const [bonusInput, setBonusInput] = useState('');
  const [deductionInput, setDeductionInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [holdDraft, setHoldDraft] = useState(false);

  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );
  const lastNoticeRef = useRef<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;
  const [overrideBtnState, setOverrideBtnState] = useState<MorphButtonState>('idle');
  const overrideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
    };
  }, []);

  // Resolve "latest" / missing id gracefully
  const latestRunsQuery = useQuery({
    queryKey: ['paydesk-hr-runs-list'],
    queryFn: () => paydeskApi.getHrPayrollRuns(),
    enabled: !rawId || rawId === 'latest' || rawId === 'current',
    staleTime: 20_000,
  });

  const resolvedRunId = useMemo(() => {
    if (rawId && rawId !== 'latest' && rawId !== 'current') return rawId;
    const first = latestRunsQuery.data?.[0];
    return asStr(first?.id);
  }, [latestRunsQuery.data, rawId]);

  const runQuery = useQuery({
    queryKey: ['paydesk-run-detail', resolvedRunId],
    queryFn: () => paydeskApi.getHrPayrollRun(resolvedRunId),
    enabled: Boolean(resolvedRunId),
    staleTime: 15_000,
  });

  const bridgeQuery = useQuery({
    queryKey: ['paydesk-run-bridge', resolvedRunId],
    queryFn: () => paydeskApi.getRunBridge(resolvedRunId),
    enabled: Boolean(resolvedRunId),
    staleTime: 30_000,
  });

  const approvalChainQuery = useQuery({
    queryKey: ['paydesk-run-approval-chain', resolvedRunId],
    queryFn: () => paydeskApi.getRunApprovalChain(resolvedRunId),
    enabled: Boolean(resolvedRunId),
    staleTime: 30_000,
  });

  const commentsQuery = useQuery({
    queryKey: ['paydesk-run-comments', resolvedRunId],
    queryFn: () => paydeskApi.getRunComments(resolvedRunId),
    enabled: Boolean(resolvedRunId),
    staleTime: 30_000,
  });

  const runObj = useMemo(() => {
    const raw = (runQuery.data || {}) as Record<string, unknown>;
    return ((raw.run as Record<string, unknown> | undefined) || raw) as Record<string, unknown>;
  }, [runQuery.data]);

  const currency = asStr(runObj.currency, 'INR');
  const countryCode = asStr(runObj.countryCode, 'IN');
  const statutory = getStatutoryLabels(countryCode);
  const periodMonth = asNum(runObj.periodMonth, new Date().getMonth() + 1);
  const periodYear = asNum(runObj.periodYear, new Date().getFullYear());
  const periodLabel = `${MONTH_NAMES[Math.max(0, Math.min(11, periodMonth - 1))]} ${periodYear}`;
  const runStatus = asStr(runObj.status, 'draft');
  const approvalStatus = asStr(runObj.approvalStatus, runStatus);
  const isPublished = Boolean(runObj.isPublished);
  const isCompletedMode = isRunFinalizedOrPaid(runStatus, approvalStatus, isPublished);
  const isImmutable = ['closed', 'outputs_generated', 'finalizing'].includes(
    approvalStatus.toLowerCase()
  );

  // Build map from raw payslips for status/breakdown metadata and from bridge movers for MoM variance
  const rawPayslipByEmp = useMemo(() => {
    const map = new Map<string, Record<string, unknown>>();
    const slips = Array.isArray(runObj.payslips)
      ? (runObj.payslips as Array<Record<string, unknown>>)
      : [];
    for (const s of slips) {
      const empId = asStr(s.employeeId);
      if (empId) map.set(empId, s);
    }
    return map;
  }, [runObj.payslips]);

  const moverByEmp = useMemo(() => {
    const map = new Map<string, Record<string, unknown>>();
    const bridge = (bridgeQuery.data || {}) as Record<string, unknown>;
    const movers = Array.isArray(bridge.biggestMovers)
      ? (bridge.biggestMovers as Array<Record<string, unknown>>)
      : [];
    for (const m of movers) {
      const empId = asStr(m.employeeId);
      if (empId) map.set(empId, m);
    }
    return map;
  }, [bridgeQuery.data]);

  const entries = useMemo<RegisterEntry[]>(() => {
    const raw = (runQuery.data || {}) as Record<string, unknown>;
    const rawEntries = Array.isArray(raw.entries)
      ? (raw.entries as Array<Record<string, unknown>>)
      : Array.isArray(runObj.payslips)
        ? (runObj.payslips as Array<Record<string, unknown>>)
        : [];

    return rawEntries.map((item, idx) => {
      const empId = asStr(item.employeeId, asStr((item.employee as Record<string, unknown>)?.id, String(idx)));
      const emp = (item.employee as Record<string, unknown> | undefined) || {};
      const slip = rawPayslipByEmp.get(empId) || item;
      const bd = (slip.breakdown as Record<string, unknown> | undefined) || {};
      const overrides = Array.isArray(bd.manualOverrides)
        ? (bd.manualOverrides as Array<Record<string, unknown>>)
        : [];
      const lastOv = overrides.length > 0 ? overrides[overrides.length - 1] : null;
      const mover = moverByEmp.get(empId);

      const grossPay = asNum(item.grossPay ?? item.grossSalary ?? slip.grossSalary, 0);
      const deductions = asNum(item.deductions ?? slip.deductions, 0);
      const netPay = asNum(item.netPay ?? item.netSalary ?? slip.netSalary, 0);
      const basicSalary = asNum(item.basicSalary ?? (bd.earnings as Record<string, unknown> | undefined)?.basic, 0);
      const otAmount = asNum(item.otAmount ?? bd.overtimeAmount, 0);
      const variableEarnings = asNum(bd.variableEarnings, 0);
      const variableAndOt = Math.max(0, otAmount + variableEarnings || Math.max(0, grossPay - basicSalary));
      const lopDays = asNum(item.lopDays, 0);
      const otHours = asNum(item.otHours, 0);

      const slipStatus = asStr(slip.status, 'draft').toLowerCase();
      const isOnHold = slipStatus === 'on_hold' || Boolean(bd.holdPayout);

      const prevNet = mover ? asNum(mover.previousNet, 0) : null;
      const deltaNet = mover ? asNum(mover.delta, 0) : null;
      const deltaPct = mover ? asNum(mover.deltaPct, 0) : null;

      const flagReasons: string[] = [];
      if (netPay <= 0) flagReasons.push('Zero or negative net salary');
      if (!asStr(emp.bankAccount) && emp.bankAccount !== undefined) {
        flagReasons.push('Missing bank account');
      }
      if (lopDays > 0) flagReasons.push(`${lopDays} LOP day${lopDays === 1 ? '' : 's'} deducted`);
      if (deltaPct !== null && Math.abs(deltaPct) >= 15) {
        flagReasons.push(`MoM variance ${deltaPct > 0 ? '+' : ''}${deltaPct.toFixed(1)}%`);
      }

      const deptObj = emp.department as Record<string, unknown> | undefined;

      return {
        id: asStr(item.id, `${empId}-${idx}`),
        payslipId: asStr(item.payslipId ?? item.id ?? slip.id),
        employeeId: empId,
        employeeCode: asStr(emp.employeeCode, '—'),
        employeeName: employeeDisplayName(item, employeeDisplayName(emp, 'Employee')),
        departmentName: asStr(deptObj?.name ?? emp.departmentName, 'General'),
        designation: asStr(emp.position ?? emp.designation, 'Staff'),
        basicSalary,
        variableAndOt,
        grossPay,
        deductions,
        netPay,
        lopDays,
        otHours,
        isOnHold,
        isFlagged: !isOnHold && flagReasons.length > 0,
        flagReasons,
        prevNet,
        deltaNet,
        deltaPct,
        overrideCount: overrides.length,
        lastOverrideNote: lastOv ? asStr(lastOv.reason) || null : null,
      };
    });
  }, [moverByEmp, rawPayslipByEmp, runObj.payslips, runQuery.data]);

  const overrideMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      paydeskApi.overrideRunEmployee(resolvedRunId, payload),
    onMutate: () => {
      if (overrideTimerRef.current) clearTimeout(overrideTimerRef.current);
      setOverrideBtnState('loading');
    },
    onSuccess: async (_res, vars) => {
      setOverrideBtnState('success');
      overrideTimerRef.current = setTimeout(() => setOverrideBtnState('idle'), 2000);
      const held = vars.holdPayout;
      setNotice({
        tone: 'success',
        text:
          typeof held === 'boolean' && !vars.bonusDelta && !vars.deductionDelta
            ? held
              ? 'Employee payout placed on hold.'
              : 'Employee payout released from hold.'
            : 'Override applied and payroll run totals recalculated.',
      });
      setBonusInput('');
      setDeductionInput('');
      setReasonInput('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['paydesk-run-detail', resolvedRunId] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-run-bridge', resolvedRunId] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-pre-approval', resolvedRunId] }),
      ]);
    },
    onError: (err: unknown) => {
      setOverrideBtnState('error');
      overrideTimerRef.current = setTimeout(() => setOverrideBtnState('idle'), 2400);
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to apply override.',
      });
    },
  });

  const totals = useMemo(() => {
    const netFromEntries = entries.reduce((acc, e) => acc + e.netPay, 0);
    const grossFromEntries = entries.reduce((acc, e) => acc + e.grossPay, 0);
    const dedFromEntries = entries.reduce((acc, e) => acc + e.deductions, 0);
    return {
      net: asNum(runObj.totalNet, netFromEntries),
      gross: asNum(runObj.totalAmount ?? runObj.totalGross, grossFromEntries),
      deductions: asNum(runObj.totalDeductions, dedFromEntries),
      headcount: asNum(runObj.employeeCount, entries.length),
    };
  }, [entries, runObj.employeeCount, runObj.totalAmount, runObj.totalDeductions, runObj.totalGross, runObj.totalNet]);

  const counts = useMemo(() => {
    let ready = 0;
    let flagged = 0;
    let onHold = 0;
    for (const e of entries) {
      if (e.isOnHold) onHold += 1;
      else if (e.isFlagged) flagged += 1;
      else ready += 1;
    }
    return { all: entries.length, ready, flagged, on_hold: onHold };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (filter === 'ready' && (e.isFlagged || e.isOnHold)) return false;
      if (filter === 'flagged' && !e.isFlagged) return false;
      if (filter === 'on_hold' && !e.isOnHold) return false;
      if (!q) return true;
      return (
        e.employeeName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.departmentName.toLowerCase().includes(q)
      );
    });
  }, [entries, filter, searchQuery]);

  const departmentSplits = useMemo(() => {
    const map = new Map<string, { name: string; net: number; gross: number; headcount: number }>();
    for (const e of entries) {
      const cur = map.get(e.departmentName) || {
        name: e.departmentName,
        net: 0,
        gross: 0,
        headcount: 0,
      };
      cur.net += e.netPay;
      cur.gross += e.grossPay;
      cur.headcount += 1;
      map.set(e.departmentName, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.gross - a.gross);
  }, [entries]);

  const auditTimeline = useMemo(() => {
    const items: Array<{ id: string; title: string; subtitle: string; time: string; tone: PaydeskStatusTone }> = [];
    if (runObj.createdAt) {
      items.push({
        id: 'created',
        title: 'Payroll Cycle Created',
        subtitle: `${periodLabel} · ${asStr(runObj.runType, 'Regular')} run initialized`,
        time: formatShortDate(runObj.createdAt),
        tone: 'neutral',
      });
    }
    if (runObj.processedAt) {
      items.push({
        id: 'calculated',
        title: 'Payroll Calculated & Snapshotted',
        subtitle: `${totals.headcount} employees computed (${formatCompactCurrency(totals.net, currency)} net)`,
        time: formatShortDate(runObj.processedAt),
        tone: 'pending',
      });
    }
    const chainSteps = Array.isArray((approvalChainQuery.data as Record<string, unknown> | undefined)?.steps)
      ? ((approvalChainQuery.data as Record<string, unknown>).steps as Array<Record<string, unknown>>)
      : [];
    for (const step of chainSteps) {
      if (asStr(step.status) === 'completed') {
        items.push({
          id: `step-${asNum(step.step, 0)}`,
          title: asStr(step.role, 'Approval Step'),
          subtitle: `Completed by ${asStr(step.actor, 'Approver')}`,
          time: formatShortDate(step.actedAt, 'Recorded'),
          tone: 'ready',
        });
      }
    }
    if (runObj.approvedAt) {
      items.push({
        id: 'approved',
        title: 'Run Approved',
        subtitle: `Approved by ${asStr(runObj.approvedBy, 'Finance Controller')}`,
        time: formatShortDate(runObj.approvedAt),
        tone: 'ready',
      });
    }
    if (runObj.publishedAt || isPublished) {
      items.push({
        id: 'published',
        title: 'Payslips Published & Frozen',
        subtitle: 'Employee portal distribution unlocked',
        time: formatShortDate(runObj.publishedAt, 'Published'),
        tone: 'ready',
      });
    }
    const comments = commentsQuery.data || [];
    for (const c of comments.slice(-3)) {
      items.push({
        id: `comment-${asStr(c.id)}`,
        title: `Reviewer Note · ${asStr(c.authorName, 'Approver')}`,
        subtitle: asStr(c.message),
        time: formatShortDate(c.createdAt),
        tone: 'neutral',
      });
    }
    return items;
  }, [
    approvalChainQuery.data,
    commentsQuery.data,
    currency,
    isPublished,
    periodLabel,
    runObj.approvedAt,
    runObj.approvedBy,
    runObj.createdAt,
    runObj.processedAt,
    runObj.publishedAt,
    runObj.runType,
    totals.headcount,
    totals.net,
  ]);

  const bridgeData = (bridgeQuery.data || {}) as Record<string, unknown>;
  const netDeltaPct = asNum(bridgeData.netDeltaPct, 0);

  const handleToggleExpand = (entry: RegisterEntry) => {
    impactLight();
    if (expandedEmployeeId === entry.employeeId) {
      setExpandedEmployeeId(null);
      return;
    }
    setExpandedEmployeeId(entry.employeeId);
    setBonusInput('');
    setDeductionInput('');
    setReasonInput('');
    setHoldDraft(entry.isOnHold);
  };

  const handleApplyOverride = (entry: RegisterEntry) => {
    const bonusDelta = Number(bonusInput.replace(/[^0-9.-]/g, '')) || 0;
    const deductionDelta = Number(deductionInput.replace(/[^0-9.-]/g, '')) || 0;
    const holdChanged = holdDraft !== entry.isOnHold;

    if (bonusDelta === 0 && deductionDelta === 0 && !holdChanged) {
      notifyError();
      setNotice({
        tone: 'warning',
        text: 'Enter a bonus or deduction adjustment, or toggle Hold Payout.',
      });
      return;
    }

    overrideMutation.mutate({
      employeeId: entry.employeeId,
      bonusDelta,
      deductionDelta,
      holdPayout: holdDraft,
      reason: reasonInput.trim() || 'Inline review override',
    });
  };

  const handleQuickHoldToggle = (entry: RegisterEntry, nextHold: boolean) => {
    setHoldDraft(nextHold);
    overrideMutation.mutate({
      employeeId: entry.employeeId,
      bonusDelta: 0,
      deductionDelta: 0,
      holdPayout: nextHold,
      reason: nextHold ? 'Placed on hold during review' : 'Released from hold during review',
    });
  };

  const handleDownloadArtifact = async (
    key: string,
    apiPath: string,
    fileName: string,
    isPdf: boolean
  ) => {
    setDownloadingKey(key);
    setNotice(null);
    impactLight();
    const res = isPdf
      ? await downloadAuthenticatedPdf(apiPath, fileName)
      : await downloadAuthenticatedFile(apiPath, fileName, {
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
    setDownloadingKey(null);
    if (res.ok) {
      notifySuccess();
      setNotice({ tone: 'success', text: `Export ready: ${res.fileName}` });
    } else {
      notifyError();
      setNotice({ tone: 'danger', text: res.error || 'Unable to download artifact.' });
    }
  };

  const handleSelectStage = (stage: PayRunStageKey) => {
    if (stage === 'review') return;
    const routes: Record<PayRunStageKey, string> = {
      prepare: '/hr/payroll/calendar',
      inputs: '/hr/payroll/variable-inputs',
      review: `/hr/payroll/runs/${resolvedRunId || 'latest'}`,
      pay: `/hr/payroll/disbursements${resolvedRunId ? `?runId=${encodeURIComponent(resolvedRunId)}` : ''}`,
      payslips: `/hr/payroll/payslips${resolvedRunId ? `?runId=${encodeURIComponent(resolvedRunId)}` : ''}`,
    };
    router.push(routes[stage] as Href);
  };

  const isLoading = latestRunsQuery.isLoading || (Boolean(resolvedRunId) && runQuery.isLoading);
  const isRefreshing = runQuery.isRefetching || bridgeQuery.isRefetching;

  const quickActions: Array<{
    key: string;
    label: string;
    icon: AppSymbolName;
    href: string;
  }> = [
    {
      key: 'bridge',
      label: 'MoM Bridge',
      icon: 'chart.bar',
      href: `/hr/payroll/runs/${resolvedRunId || 'latest'}/bridge`,
    },
    {
      key: 'simulator',
      label: 'What-If',
      icon: 'slider.horizontal.3',
      href: '/hr/payroll/simulator',
    },
    {
      key: 'approvals',
      label: 'Approvals',
      icon: 'checkmark.circle',
      href: `/hr/payroll/approvals?runId=${encodeURIComponent(resolvedRunId || 'latest')}`,
    },
    {
      key: 'disburse',
      label: 'Disburse',
      icon: 'banknote',
      href: `/hr/payroll/disbursements?runId=${encodeURIComponent(resolvedRunId || 'latest')}`,
    },
  ];

  const filterSegmentOptions = useMemo(
    () => [
      { value: 'all' as RegisterFilter, label: `All (${counts.all})` },
      { value: 'ready' as RegisterFilter, label: `Ready (${counts.ready})` },
      { value: 'flagged' as RegisterFilter, label: `Flag (${counts.flagged})` },
      { value: 'on_hold' as RegisterFilter, label: `Held (${counts.on_hold})` },
    ],
    [counts.all, counts.flagged, counts.on_hold, counts.ready]
  );

  const displayedNotice = notice ?? lastNoticeRef.current;

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: isCompletedMode ? `Run Detail · ${periodLabel}` : `Review Payroll · ${periodLabel}`,
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void runQuery.refetch();
              void bridgeQuery.refetch();
              void approvalChainQuery.refetch();
            }}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <StaggerReveal index={0}>
          <PayRunStagePillBar
            activeStage="review"
            completedStages={
              isCompletedMode ? ['prepare', 'inputs', 'review'] : ['prepare', 'inputs']
            }
            onSelectStage={handleSelectStage}
          />
        </StaggerReveal>

        <MotionPresence visible={Boolean(notice)}>
          {displayedNotice ? (
            <ExplainabilityNote
              tone={
                displayedNotice.tone === 'success'
                  ? 'success'
                  : displayedNotice.tone === 'warning'
                    ? 'warning'
                    : 'danger'
              }
              message={displayedNotice.text}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={isLoading} skeleton={<DetailHeroSkeleton />}>
          {runQuery.isError ? (
            <ErrorState
              message={
                runQuery.error instanceof Error
                  ? runQuery.error.message
                  : 'Unable to load payroll run details.'
              }
              onRetry={() => void runQuery.refetch()}
            />
          ) : !resolvedRunId ? (
            <EmptyState
              title="No Payroll Run Found"
              message="Create and calculate a monthly payroll run first to inspect the register, variances, and overrides."
              illustration="receipts"
              appearance="filled"
              accent="primary"
              backdrop="floor"
              actionLabel="Open Pay Calendar"
              onAction={() => router.push('/hr/payroll/calendar' as Href)}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Run Header Status Strip (Shared Element Destination) */}
              <SharedElementDestination tag={`payrun-${resolvedRunId}`}>
                <PaydeskSectionCard
                  title={`${periodLabel} Payroll Register`}
                  subtitle={`${asStr(runObj.runType, 'Regular')} cycle · ${statutory.countryName} statutory rules`}
                  iconNode={<ExcelFileIcon size={18} />}
                  statusPill={{
                    label: approvalStatus.replace(/_/g, ' ').toUpperCase(),
                    tone: resolveRunStatusTone(approvalStatus),
                    pulse: !isCompletedMode,
                  }}
                >
                  {/* 2x2 KPI Tiles */}
                  <View style={styles.kpiGridRow}>
                    <PaydeskKpiTile
                      label="Net Pay"
                      value={formatCompactCurrency(totals.net, currency)}
                      subtitle={formatCurrency(totals.net, currency)}
                      icon="banknote"
                      iconTone="ready"
                      deltaLabel={
                        netDeltaPct !== 0
                          ? `${netDeltaPct > 0 ? '+' : ''}${netDeltaPct.toFixed(1)}% MoM`
                          : undefined
                      }
                      deltaTone={
                        netDeltaPct > 0 ? 'negative' : netDeltaPct < 0 ? 'positive' : 'neutral'
                      }
                    />
                    <PaydeskKpiTile
                      label="Gross Pay"
                      value={formatCompactCurrency(totals.gross, currency)}
                      subtitle={formatCurrency(totals.gross, currency)}
                      icon="chart.line.uptrend"
                      iconTone="pending"
                    />
                  </View>
                  <View style={styles.kpiGridRow}>
                    <PaydeskKpiTile
                      label="Deductions"
                      value={formatCompactCurrency(totals.deductions, currency)}
                      subtitle={`${statutory.incomeTaxShort} + ${statutory.socialSecurityShort}`}
                      icon="percent"
                      iconTone="warning"
                    />
                    <PaydeskKpiTile
                      label="Headcount"
                      value={String(totals.headcount)}
                      subtitle={
                        counts.flagged > 0 || counts.on_hold > 0
                          ? `${counts.flagged} flagged · ${counts.on_hold} held`
                          : 'All clean'
                      }
                      icon="person.2"
                      iconTone={counts.flagged > 0 ? 'warning' : 'ready'}
                    />
                  </View>

                  {/* Quick Action Chips */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickActionRow}
                  >
                    {quickActions.map((act) => (
                      <SpringPressable
                        key={act.key}
                        accessibilityRole="button"
                        accessibilityLabel={act.label}
                        onPress={() => router.push(act.href as Href)}
                        style={[
                          styles.quickChip,
                          {
                            backgroundColor: theme.bgSurfaceAlt,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <AppSymbol
                          name={act.icon}
                          size={14}
                          color={theme.accentInfo}
                          weight="semibold"
                        />
                        <AppText variant="captionSemiBold" color={theme.textPrimary}>
                          {act.label}
                        </AppText>
                        <AppSymbol
                          name="chevron.right"
                          size={11}
                          color={theme.textMuted}
                          weight="semibold"
                        />
                      </SpringPressable>
                    ))}
                  </ScrollView>
                </PaydeskSectionCard>
              </SharedElementDestination>

              {/* Register Search & Filter */}
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="Employee Register"
                  subtitle="Tap any employee to open Variance Inspector and inline overrides"
                  icon="list.bullet"
                  statusPill={{
                    label: `${filteredEntries.length} of ${entries.length}`,
                    tone: 'neutral',
                  }}
                  noPadding
                >
                  <View style={styles.registerControls}>
                    <View
                      style={[
                        styles.searchBox,
                        { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
                      ]}
                    >
                      <AppSymbol name="magnifyingglass" size={15} color={theme.textMuted} />
                      <TextInput
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        placeholder="Search name, code, or department..."
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="default"
                        autoCapitalize="none"
                        returnKeyType="search"
                        style={[styles.searchInput, { color: theme.textPrimary }]}
                      />
                      {searchQuery.length > 0 ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Clear search"
                          onPress={() => {
                            impactLight();
                            setSearchQuery('');
                          }}
                        >
                          <AppSymbol name="xmark.circle" size={16} color={theme.textMuted} filled />
                        </Pressable>
                      ) : null}
                    </View>

                    <MorphSegmentedControl<RegisterFilter>
                      value={filter}
                      onChange={setFilter}
                      options={filterSegmentOptions}
                    />
                  </View>

                  <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

                  {filteredEntries.length === 0 ? (
                    <View style={styles.emptyPad}>
                      <EmptyState
                        compact
                        title="No Matching Employees"
                        message="Adjust the status filter or clear your search term to inspect all payroll register entries."
                        illustration="queries"
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                        actionLabel="Reset Filters"
                        onAction={() => {
                          setFilter('all');
                          setSearchQuery('');
                        }}
                      />
                    </View>
                  ) : (
                    <MotionLayoutView>
                      {filteredEntries.map((entry, idx) => {
                        const isExpanded = expandedEmployeeId === entry.employeeId;
                        const rowTone: PaydeskStatusTone = entry.isOnHold
                          ? 'blocked'
                          : entry.isFlagged
                            ? 'warning'
                            : 'ready';
                        const pillLabel = entry.isOnHold
                          ? 'On hold'
                          : entry.isFlagged
                            ? 'Flagged'
                            : 'Ready';

                        return (
                          <View key={entry.id}>
                            <PaydeskDetailRow
                              title={entry.employeeName}
                              subtitle={`${entry.employeeCode} · ${entry.departmentName}${entry.overrideCount > 0 ? ` · ${entry.overrideCount} override${entry.overrideCount > 1 ? 's' : ''}` : ''}`}
                              icon={
                                entry.isOnHold
                                  ? 'hand.raised'
                                  : entry.isFlagged
                                    ? 'exclamationmark.triangle'
                                    : 'person'
                              }
                              iconTone={rowTone}
                              statusPill={{ label: pillLabel, tone: rowTone }}
                              value={formatCurrency(entry.netPay, currency)}
                              showChevron={false}
                              trailing={
                                <AppSymbol
                                  name={isExpanded ? 'chevron.up' : 'chevron.down'}
                                  size={13}
                                  color={theme.textMuted}
                                  weight="semibold"
                                />
                              }
                              showSeparator={!isExpanded && idx < filteredEntries.length - 1}
                              onPress={() => handleToggleExpand(entry)}
                            />

                            <MotionPresence visible={isExpanded}>
                              <View
                                style={[
                                  styles.inspectorDrawer,
                                  {
                                    backgroundColor: theme.bgSurfaceAlt,
                                    borderTopColor: theme.borderSubtle,
                                    borderBottomColor: theme.borderSubtle,
                                  },
                                ]}
                              >
                                <ExplainabilityNote
                                  tone={
                                    entry.isOnHold
                                      ? 'danger'
                                      : entry.isFlagged
                                        ? 'warning'
                                        : 'info'
                                  }
                                  title="Variance Inspector"
                                  message={
                                    entry.isOnHold
                                      ? 'Payout is currently placed on hold and excluded from bank disbursement until released.'
                                      : entry.flagReasons.length > 0
                                        ? entry.flagReasons.join(' · ')
                                        : entry.deltaNet !== null
                                          ? `Net pay changed ${formatSignedDelta(entry.deltaNet, currency, false)} vs prior period (${entry.deltaPct !== null ? `${entry.deltaPct > 0 ? '+' : ''}${entry.deltaPct.toFixed(1)}%` : 'stable'}).`
                                          : entry.lastOverrideNote
                                            ? `Latest override: ${entry.lastOverrideNote}`
                                            : 'Compensation, attendance proration, and statutory deductions are within expected tolerance.'
                                  }
                                />

                                {/* Base / Variable / Deductions / Net Strip */}
                                <View
                                  style={[
                                    styles.breakdownGrid,
                                    { backgroundColor: theme.bgSurface, borderColor: theme.border },
                                  ]}
                                >
                                  <View style={styles.breakdownCell}>
                                    <AppText variant="micro" color={theme.textMuted}>
                                      BASE
                                    </AppText>
                                    <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                                      {formatCompactCurrency(entry.basicSalary, currency)}
                                    </AppText>
                                  </View>
                                  <View style={styles.breakdownCell}>
                                    <AppText variant="micro" color={theme.textMuted}>
                                      VARIABLE / OT
                                    </AppText>
                                    <AppText variant="captionSemiBold" color={theme.accentInfo} tabular>
                                      {formatCompactCurrency(entry.variableAndOt, currency)}
                                    </AppText>
                                  </View>
                                  <View style={styles.breakdownCell}>
                                    <AppText variant="micro" color={theme.textMuted}>
                                      DEDUCTIONS
                                    </AppText>
                                    <AppText variant="captionSemiBold" color={theme.danger} tabular>
                                      -{formatCompactCurrency(entry.deductions, currency)}
                                    </AppText>
                                  </View>
                                  <View style={styles.breakdownCell}>
                                    <AppText variant="micro" color={theme.textMuted}>
                                      NET PAY
                                    </AppText>
                                    <AppText variant="captionSemiBold" color={theme.success} tabular>
                                      {formatCompactCurrency(entry.netPay, currency)}
                                    </AppText>
                                  </View>
                                </View>

                                {/* Inline Override Controls */}
                                {!isImmutable ? (
                                  <View
                                    style={[
                                      styles.overrideBox,
                                      { backgroundColor: theme.bgSurface, borderColor: theme.border },
                                    ]}
                                  >
                                    <View style={styles.overrideHeaderRow}>
                                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                                        Inline Override & Hold
                                      </AppText>
                                      <View style={styles.holdToggleWrap}>
                                        <AppText variant="caption" color={theme.textSecondary}>
                                          Hold payout
                                        </AppText>
                                        <SpringToggle
                                          value={holdDraft}
                                          disabled={overrideMutation.isPending}
                                          onValueChange={(next) => handleQuickHoldToggle(entry, next)}
                                          accessibilityLabel={`Hold payout for ${entry.employeeName}`}
                                        />
                                      </View>
                                    </View>

                                    <View style={styles.overrideInputsRow}>
                                      <View style={styles.inputCol}>
                                        <AppText variant="micro" color={theme.textMuted}>
                                          BONUS DELTA (+)
                                        </AppText>
                                        <TextInput
                                          value={bonusInput}
                                          onChangeText={setBonusInput}
                                          placeholder="0"
                                          placeholderTextColor={theme.textMuted}
                                          autoComplete="off"
                                          textContentType="none"
                                          keyboardType="decimal-pad"
                                          autoCapitalize="none"
                                          returnKeyType="next"
                                          style={[
                                            styles.inlineInput,
                                            {
                                              backgroundColor: theme.bgSurfaceAlt,
                                              borderColor: theme.border,
                                              color: theme.textPrimary,
                                            },
                                          ]}
                                        />
                                      </View>
                                      <View style={styles.inputCol}>
                                        <AppText variant="micro" color={theme.textMuted}>
                                          DEDUCTION DELTA (+)
                                        </AppText>
                                        <TextInput
                                          value={deductionInput}
                                          onChangeText={setDeductionInput}
                                          placeholder="0"
                                          placeholderTextColor={theme.textMuted}
                                          autoComplete="off"
                                          textContentType="none"
                                          keyboardType="decimal-pad"
                                          autoCapitalize="none"
                                          returnKeyType="next"
                                          style={[
                                            styles.inlineInput,
                                            {
                                              backgroundColor: theme.bgSurfaceAlt,
                                              borderColor: theme.border,
                                              color: theme.textPrimary,
                                            },
                                          ]}
                                        />
                                      </View>
                                    </View>

                                    <TextInput
                                      value={reasonInput}
                                      onChangeText={setReasonInput}
                                      placeholder="Override reason (audit trail)..."
                                      placeholderTextColor={theme.textMuted}
                                      autoComplete="off"
                                      textContentType="none"
                                      keyboardType="default"
                                      autoCapitalize="sentences"
                                      returnKeyType="done"
                                      style={[
                                        styles.inlineInput,
                                        {
                                          backgroundColor: theme.bgSurfaceAlt,
                                          borderColor: theme.border,
                                          color: theme.textPrimary,
                                        },
                                      ]}
                                    />

                                    <View style={styles.overrideActionsRow}>
                                      <MorphActionButton
                                        state={overrideBtnState}
                                        idleLabel="Apply Override"
                                        loadingLabel="Applying…"
                                        successLabel="Updated"
                                        errorLabel="Retry"
                                        icon="checkmark.circle"
                                        onPress={() => handleApplyOverride(entry)}
                                        style={styles.flexOne}
                                      />
                                      {entry.payslipId ? (
                                        <SharedElementSource
                                          tag={`payslip-${entry.payslipId}`}
                                          borderRadius={Radius.md}
                                          onPress={() =>
                                            router.push(`/ess/payslip/${entry.payslipId}` as Href)
                                          }
                                          style={[
                                            styles.sharedPayslipBtn,
                                            {
                                              backgroundColor: theme.bgBrandSoft,
                                              borderColor: theme.border,
                                            },
                                          ]}
                                        >
                                          <PdfFileIcon size={16} />
                                          <AppText variant="captionSemiBold" color={theme.textPrimary}>
                                            Payslip
                                          </AppText>
                                        </SharedElementSource>
                                      ) : null}
                                    </View>
                                  </View>
                                ) : (
                                  <View style={styles.overrideActionsRow}>
                                    {entry.payslipId ? (
                                      <SharedElementSource
                                        tag={`payslip-${entry.payslipId}`}
                                        borderRadius={Radius.md}
                                        onPress={() =>
                                          router.push(`/ess/payslip/${entry.payslipId}` as Href)
                                        }
                                        style={[
                                          styles.sharedPayslipBtn,
                                          styles.flexOne,
                                          {
                                            backgroundColor: theme.bgBrandSoft,
                                            borderColor: theme.border,
                                          },
                                        ]}
                                      >
                                        <PdfFileIcon size={16} />
                                        <AppText variant="captionSemiBold" color={theme.textPrimary}>
                                          Open Payslip
                                        </AppText>
                                      </SharedElementSource>
                                    ) : null}
                                    <AppButton
                                      label="Employee Profile"
                                      variant="outline"
                                      onPress={() =>
                                        router.push(`/hr/employees/${entry.employeeId}` as Href)
                                      }
                                      style={styles.flexOne}
                                    />
                                  </View>
                                )}
                              </View>
                            </MotionPresence>
                          </View>
                        );
                      })}
                    </MotionLayoutView>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* M15 Completed / Approved / Paid Run Detail Extensions */}
              {isCompletedMode ? (
                <>
                  <StaggerReveal index={2}>
                    <PaydeskSectionCard
                      title="Department Cost Split"
                      subtitle="Gross & net allocation across active departments"
                      icon="chart.bar"
                    >
                      {departmentSplits.length === 0 ? (
                        <EmptyState
                          compact
                          title="No Department Breakdown"
                          message="Department cost allocation appears once payslips are linked to departments."
                          illustration="charts"
                          appearance="filled"
                          accent="primary"
                          backdrop="floor"
                        />
                      ) : (
                        <View style={styles.deptList}>
                          {departmentSplits.map((dept, idx) => {
                            const pct =
                              totals.gross > 0 ? Math.round((dept.gross / totals.gross) * 100) : 0;
                            const tones = ['primary', 'success', 'amber', 'neutral'] as const;
                            return (
                              <View key={dept.name} style={styles.deptItem}>
                                <View style={styles.deptTopLine}>
                                  <AppText variant="bodySemiBold" color={theme.textPrimary}>
                                    {dept.name}
                                  </AppText>
                                  <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                                    {formatCompactCurrency(dept.gross, currency)} ({pct}%)
                                  </AppText>
                                </View>
                                <HatchedBar
                                  value={dept.gross}
                                  max={Math.max(totals.gross, 1)}
                                  tone={tones[idx % tones.length]}
                                  height={9}
                                />
                                <AppText variant="micro" color={theme.textMuted} tabular>
                                  {dept.headcount} employee{dept.headcount === 1 ? '' : 's'} · Net{' '}
                                  {formatCompactCurrency(dept.net, currency)}
                                </AppText>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  <StaggerReveal index={3}>
                    <PaydeskSectionCard
                      title="Compliance Artifacts"
                      subtitle={`Download official ${periodLabel} registers & filings`}
                      iconNode={<FolderFileIcon size={18} />}
                      noPadding
                    >
                      {[
                        {
                          key: 'pdf-register',
                          title: 'Payroll Register (PDF)',
                          subtitle: 'Signed executive payroll summary and itemized totals',
                          path: `/api/payroll/runs/${encodeURIComponent(resolvedRunId)}/export/pdf`,
                          fileName: `Payroll-Register-${periodYear}-${String(periodMonth).padStart(2, '0')}.pdf`,
                          isPdf: true,
                        },
                        {
                          key: 'excel-register',
                          title: 'Master Payroll Register (Excel)',
                          subtitle: 'Line-by-line earnings, deductions & attendance columns',
                          path: `/api/v1/hr/payroll/runs/${encodeURIComponent(resolvedRunId)}/export/master-excel`,
                          fileName: `Master-Payroll-${periodYear}-${String(periodMonth).padStart(2, '0')}.xlsx`,
                          isPdf: false,
                        },
                        {
                          key: 'statutory-pack',
                          title: `${statutory.filingForms[0] || 'Statutory'} & ${statutory.socialSecurityShort} Pack`,
                          subtitle: `${statutory.filingForms.join(' · ')}`,
                          path: `/api/payroll/runs/${encodeURIComponent(resolvedRunId)}/export/excel`,
                          fileName: `Statutory-Pack-${periodYear}-${String(periodMonth).padStart(2, '0')}.xlsx`,
                          isPdf: false,
                        },
                      ].map((docItem, idx, arr) => {
                        const kind =
                          resolveCanonicalFileKind(docItem.fileName) ??
                          (docItem.isPdf ? 'pdf' : 'excel');
                        return (
                          <PaydeskDetailRow
                            key={docItem.key}
                            title={docItem.title}
                            subtitle={docItem.subtitle}
                            iconNode={<CanonicalFileIcon kind={kind} size={20} />}
                            iconTone={docItem.isPdf ? 'blocked' : 'ready'}
                            showSeparator={idx < arr.length - 1}
                            trailing={
                              downloadingKey === docItem.key ? (
                                <ActivityIndicator size="small" color={theme.accentInfo} />
                              ) : (
                                <PaydeskStatusPill
                                  label={docItem.isPdf ? 'PDF' : 'XLSX'}
                                  tone={docItem.isPdf ? 'blocked' : 'ready'}
                                  showDot={false}
                                />
                              )
                            }
                            showChevron
                            onPress={() =>
                              void handleDownloadArtifact(
                                docItem.key,
                                docItem.path,
                                docItem.fileName,
                                docItem.isPdf
                              )
                            }
                          />
                        );
                      })}
                    </PaydeskSectionCard>
                  </StaggerReveal>

                  <StaggerReveal index={4}>
                    <PaydeskSectionCard
                      title="Audit Log Timeline"
                      subtitle="Immutable lifecycle trail for compliance sign-off"
                      icon="clock"
                      noPadding
                    >
                      {auditTimeline.length === 0 ? (
                        <View style={styles.emptyPad}>
                          <EmptyState
                            compact
                            title="No Audit Events Yet"
                            message="Lifecycle actions, approvals, and overrides will appear here chronologically."
                            illustration="audit-logs"
                            appearance="filled"
                            accent="primary"
                            backdrop="floor"
                          />
                        </View>
                      ) : (
                        auditTimeline.map((ev, idx) => (
                          <PaydeskDetailRow
                            key={ev.id}
                            title={ev.title}
                            subtitle={ev.subtitle}
                            icon="checkmark.circle"
                            iconTone={ev.tone}
                            value={ev.time}
                            showChevron={false}
                            showSeparator={idx < auditTimeline.length - 1}
                          />
                        ))
                      )}
                    </PaydeskSectionCard>
                  </StaggerReveal>
                </>
              ) : (
                <StaggerReveal index={2}>
                  <AppButton
                    label="Proceed to Approvals & Sign-off"
                    variant="primary"
                    icon={
                      <AppSymbol
                        name="checkmark.circle"
                        size={17}
                        color={theme.textOnBrand}
                        filled
                      />
                    }
                    onPress={() =>
                      router.push(
                        `/hr/payroll/approvals?runId=${encodeURIComponent(resolvedRunId)}` as Href
                      )
                    }
                  />
                </StaggerReveal>
              )}
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: 42,
    gap: Spacing.lg,
  },
  contentStack: {
    gap: Spacing.lg,
  },
  sharedPayslipBtn: {
    minHeight: 46,
    minWidth: 104,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  kpiGridRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: 2,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  registerControls: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: 16,
    paddingVertical: 0,
  },
  filterChipRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  emptyPad: {
    padding: Spacing.lg,
  },
  inspectorDrawer: {
    padding: Spacing.lg,
    gap: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  breakdownGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: Spacing.sm,
  },
  breakdownCell: {
    width: '47%',
    gap: 2,
  },
  overrideBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: Spacing.sm,
  },
  overrideHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  holdToggleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  overrideInputsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  inputCol: {
    flex: 1,
    gap: 4,
  },
  inlineInput: {
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    fontFamily: FontFamily.regular,
    fontSize: 16,
  },
  overrideActionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 2,
  },
  flexOne: {
    flex: 1,
  },
  secondaryBtn: {
    minWidth: 104,
  },
  deptList: {
    gap: Spacing.md,
  },
  deptItem: {
    gap: 6,
  },
  deptTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
});
