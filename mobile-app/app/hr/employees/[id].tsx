import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Color, Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import {
  asNum,
  asStr,
  employeeDisplayName,
  formatShortDate,
  statusTone,
} from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  formatSignedDelta,
  getStatutoryLabels,
  HatchedBar,
  type HatchedBarSegment,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
  type PaydeskStatusTone,
  StackedCostBarsSvg,
  type StackedCostMonth,
} from '@/components/payroll-ui';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { FolderFileIcon, PdfFileIcon } from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SharedElementDestination,
  SharedElementSource,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { DetailHeroSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { hrmsApi } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { openMailComposer, openPhoneDialer } from '@/utils/external-links';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';
import { canAccessHrModule } from '@/utils/permissions';

type ProfileTab = 'overview' | 'compensation' | 'payslips' | 'actions';

const MONTH_SHORT = [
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

const RAISE_PRESETS = [5, 8, 10, 15, 20] as const;

function formatPeriodLabel(month: number, year: number): string {
  const m = MONTH_SHORT[Math.max(0, Math.min(11, month - 1))] ?? `M${month}`;
  return `${m} ${year}`;
}

function payslipTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'paid' || s === 'published' || s === 'disbursed') return 'ready';
  if (s === 'approved' || s === 'processing') return 'pending';
  if (s === 'hold' || s === 'failed') return 'blocked';
  return 'warning';
}

export default function HrEmployeeDetailScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion() ?? false;
  const user = useAppStore((s) => s.user);
  const { id, name: paramName } = useLocalSearchParams<{ id: string; name?: string }>();
  const employeeId = String(id || '');
  const allowed = canAccessHrModule(user, 'employees');
  const canPayroll = canAccessHrModule(user, 'payroll');

  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [chatErr, setChatErr] = useState<string | null>(null);
  const [raisePctText, setRaisePctText] = useState('10');
  const [simRegime, setSimRegime] = useState<'new' | 'old'>('new');
  const [simResult, setSimResult] = useState<Record<string, unknown> | null>(null);
  const [simErr, setSimErr] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['hr-employee-detail', employeeId],
    queryFn: () => hrmsApi.getHrEmployeeDetail(employeeId),
    enabled: allowed && Boolean(employeeId),
  });

  const payrollProfileQuery = useQuery({
    queryKey: ['paydesk-employee-payroll-profile', employeeId],
    queryFn: () => paydeskApi.getEmployeePayrollProfile(employeeId),
    enabled: allowed && canPayroll && Boolean(employeeId),
    retry: false,
  });

  const compHistoryQuery = useQuery({
    queryKey: ['paydesk-employee-comp-history', employeeId],
    queryFn: () => paydeskApi.getEmployeeCompHistory(employeeId),
    enabled: allowed && canPayroll && Boolean(employeeId),
    retry: false,
  });

  const openChatMutation = useMutation({
    mutationFn: (target: { userId: string; name: string; avatarUrl: string | null }) =>
      chatApi.createDirectConversation(target.userId).then((res) => ({ res, target })),
    onSuccess: ({ res, target }) => {
      setChatErr(null);
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      router.push({
        pathname: '/chat/[threadId]' as never,
        params: {
          threadId: res.threadId,
          name: res.name || target.name,
          type: 'direct',
          avatarUrl: res.avatarUrl || target.avatarUrl || '',
          targetUserId: res.targetUserId || target.userId,
        },
      });
    },
    onError: (err: unknown) => {
      void notifyError();
      setChatErr(err instanceof Error ? err.message : 'Unable to start direct chat.');
    },
  });

  const simulateRaiseMutation = useMutation({
    mutationFn: (payload: { raisePct: number; taxRegime: 'new' | 'old' }) =>
      paydeskApi.simulateEmployeeRaise(employeeId, payload),
    onSuccess: (res) => {
      setSimResult(res);
      setSimErr(null);
    },
    onError: (err: unknown) => {
      setSimErr(err instanceof Error ? err.message : 'Unable to simulate raise impact.');
    },
  });

  const parsedRaisePct = useMemo(() => {
    const cleaned = raisePctText.replace(/[^0-9.-]/g, '');
    const n = Number(cleaned);
    if (!Number.isFinite(n)) return 0;
    return Math.max(-25, Math.min(100, n));
  }, [raisePctText]);

  useEffect(() => {
    if (activeTab !== 'compensation' || !allowed || !canPayroll || !employeeId) return;
    const timer = setTimeout(() => {
      simulateRaiseMutation.mutate({ raisePct: parsedRaisePct, taxRegime: simRegime });
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, allowed, canPayroll, employeeId, parsedRaisePct, simRegime]);

  const raw = detailQuery.data || {};
  const emp = ((raw.employee as Record<string, unknown> | undefined) || raw) as Record<
    string,
    unknown
  >;
  const profileData = (payrollProfileQuery.data || {}) as Record<string, unknown>;
  const profileEmp = (profileData.employee as Record<string, unknown> | undefined) || {};
  const salaryAssignment = (profileData.salaryAssignment as Record<string, unknown> | undefined) || {};
  const taxDeclaration = (profileData.taxDeclaration as Record<string, unknown> | undefined) || null;
  const loans = useMemo(
    () => (Array.isArray(profileData.loans) ? (profileData.loans as Record<string, unknown>[]) : []),
    [profileData.loans]
  );
  const ewaRequests = useMemo(
    () =>
      Array.isArray(profileData.ewaRequests)
        ? (profileData.ewaRequests as Record<string, unknown>[])
        : [],
    [profileData.ewaRequests]
  );
  const costAllocations = useMemo(
    () =>
      Array.isArray(profileData.costAllocations)
        ? (profileData.costAllocations as Record<string, unknown>[])
        : [],
    [profileData.costAllocations]
  );
  const recentPayslips = useMemo(
    () =>
      Array.isArray(profileData.recentPayslips)
        ? (profileData.recentPayslips as Record<string, unknown>[])
        : [],
    [profileData.recentPayslips]
  );
  const ytd = (profileData.ytd as Record<string, unknown> | undefined) || {};

  const compData = (compHistoryQuery.data || {}) as Record<string, unknown>;
  const assignments = useMemo(
    () =>
      Array.isArray(compData.assignments)
        ? (compData.assignments as Record<string, unknown>[])
        : [],
    [compData.assignments]
  );
  const promotions = useMemo(
    () =>
      Array.isArray(compData.promotions) ? (compData.promotions as Record<string, unknown>[]) : [],
    [compData.promotions]
  );
  const proposals = useMemo(
    () =>
      Array.isArray(compData.proposals) ? (compData.proposals as Record<string, unknown>[]) : [],
    [compData.proposals]
  );
  const payslipTrend = useMemo(
    () =>
      Array.isArray(compData.payslipTrend)
        ? (compData.payslipTrend as Record<string, unknown>[])
        : [],
    [compData.payslipTrend]
  );

  const currency = asStr(profileEmp.currency || emp.currency, 'INR');
  const statutory = useMemo(() => getStatutoryLabels(currency === 'INR' ? 'IN' : 'US'), [currency]);

  const displayName = employeeDisplayName(emp) || asStr(paramName, 'Employee');
  const avatarUrl = extractAvatarUrl(emp);
  const email = asStr(emp.email || (emp.user as Record<string, unknown> | undefined)?.email);
  const phone = asStr(emp.phone || emp.mobile);
  const employeeCode = asStr(emp.employeeCode || emp.code || profileEmp.employeeCode);
  const status = asStr(emp.status, 'ACTIVE').toUpperCase();
  const department =
    asStr((emp.department as Record<string, unknown> | undefined)?.name) ||
    asStr(emp.departmentName, '—');
  const designation =
    asStr((emp.designation as Record<string, unknown> | undefined)?.name) ||
    asStr(emp.designationName || emp.position || emp.jobTitle, 'Employee');
  const branch =
    asStr((emp.branch as Record<string, unknown> | undefined)?.name) ||
    asStr(emp.branchName || emp.location, '—');
  const managerObj = emp.manager as Record<string, unknown> | undefined;
  const managerName = managerObj ? employeeDisplayName(managerObj) : asStr(emp.managerName, '—');
  const joiningDateRaw = emp.joiningDate || emp.dateOfJoining || emp.hireDate || emp.joinedAt;
  const joiningDate = formatShortDate(joiningDateRaw);
  const directUserId =
    asStr(emp.userId) || asStr((emp.user as Record<string, unknown> | undefined)?.id);
  const isSelf = Boolean(user?.id && directUserId === user.id);

  // Compensation metrics
  const currentMonthlyBase = asNum(
    salaryAssignment.ctcMonthly ?? assignments[0]?.ctcMonthly ?? profileEmp.salary ?? emp.salary,
    0
  );
  const currentAnnualCtc = asNum(
    salaryAssignment.ctcAnnual ?? assignments[0]?.ctcAnnual,
    currentMonthlyBase * 12
  );

  const compStats = useMemo(() => {
    const sorted = [...assignments].sort((a, b) => {
      const da = new Date(asStr(a.effectiveFrom, '1970-01-01')).getTime();
      const db = new Date(asStr(b.effectiveFrom, '1970-01-01')).getTime();
      return db - da;
    });
    let lastRaisePct = 0;
    let avgYearlyRaisePct = 0;
    if (sorted.length >= 2) {
      const latest = asNum(sorted[0].ctcMonthly, 0);
      const prev = asNum(sorted[1].ctcMonthly, 0);
      if (prev > 0) {
        lastRaisePct = Math.round(((latest - prev) / prev) * 1000) / 10;
      }
      const raises: number[] = [];
      for (let i = 0; i < sorted.length - 1; i++) {
        const cur = asNum(sorted[i].ctcMonthly, 0);
        const before = asNum(sorted[i + 1].ctcMonthly, 0);
        if (before > 0) {
          raises.push(((cur - before) / before) * 100);
        }
      }
      if (raises.length > 0) {
        avgYearlyRaisePct =
          Math.round((raises.reduce((s, r) => s + r, 0) / raises.length) * 10) / 10;
      }
    }
    const lastEffective = asStr(sorted[0]?.effectiveFrom || joiningDateRaw);
    let nextReviewLabel = 'Apr next cycle';
    if (lastEffective) {
      const d = new Date(lastEffective);
      if (!Number.isNaN(d.getTime())) {
        const next = new Date(d);
        next.setFullYear(next.getFullYear() + 1);
        const m = MONTH_SHORT[next.getMonth()] ?? 'Apr';
        nextReviewLabel = `${m} ${next.getFullYear()}`;
      }
    }
    // Only render grade band metrics when authoritative server grade-band bounds exist
    const gradeBandObj = (compData.gradeBand as Record<string, unknown> | undefined) || {};
    const bandMin = asNum(salaryAssignment.bandMin ?? gradeBandObj.min ?? gradeBandObj.bandMin, 0);
    const bandMid = asNum(salaryAssignment.bandMid ?? gradeBandObj.mid ?? gradeBandObj.bandMid, 0);
    const bandMax = asNum(salaryAssignment.bandMax ?? gradeBandObj.max ?? gradeBandObj.bandMax, 0);
    const hasGradeBand = bandMin > 0 && bandMid > 0 && bandMax > bandMin;
    const compaRatio = hasGradeBand && currentMonthlyBase > 0 ? currentMonthlyBase / bandMid : 0;
    const bandPositionPct = hasGradeBand
      ? Math.max(0, Math.min(100, Math.round(((currentMonthlyBase - bandMin) / (bandMax - bandMin)) * 100)))
      : 0;

    return {
      lastRaisePct,
      avgYearlyRaisePct,
      nextReviewLabel,
      hasGradeBand,
      bandMin,
      bandMid,
      bandMax,
      compaRatio,
      bandPositionPct,
    };
  }, [
    assignments,
    compData.gradeBand,
    currentMonthlyBase,
    joiningDateRaw,
    salaryAssignment.bandMax,
    salaryAssignment.bandMid,
    salaryAssignment.bandMin,
  ]);

  // Smart recommendations for Overview tab
  const recommendations = useMemo(() => {
    const notes: {
      id: string;
      title: string;
      message: string;
      tone: 'info' | 'warning' | 'success' | 'danger';
      icon: AppSymbolName;
      actionLabel?: string;
      onActionPress?: () => void;
    }[] = [];

    const bankMasked = asStr(profileEmp.bankAccountMasked);
    if (!bankMasked && !payrollProfileQuery.isLoading) {
      notes.push({
        id: 'missing-bank',
        title: 'Payout Bank Account Missing',
        message: `${displayName} has no verified salary bank account on file. Disbursements will pause until added.`,
        tone: 'warning',
        icon: 'banknote',
        actionLabel: 'Check Treasury',
        onActionPress: () => router.push('/hr/payroll/treasury' as Href),
      });
    }

    if (!taxDeclaration && !payrollProfileQuery.isLoading) {
      notes.push({
        id: 'tax-decl',
        title: 'FY Tax Declaration Pending',
        message: `Defaulting to ${asStr(profileEmp.taxRegime, 'new').toUpperCase()} regime until investment proofs or regime choice are submitted.`,
        tone: 'info',
        icon: 'doc.badge.ellipsis',
        actionLabel: 'Statutory Hub',
        onActionPress: () => router.push('/hr/payroll/statutory' as Href),
      });
    }

    const activeLoans = loans.filter((l) => asStr(l.status).toLowerCase() === 'active');
    if (activeLoans.length > 0) {
      const totalBal = activeLoans.reduce((s, l) => s + asNum(l.outstandingBalance, 0), 0);
      notes.push({
        id: 'active-loan',
        title: `${activeLoans.length} Active Loan Deduction${activeLoans.length > 1 ? 's' : ''}`,
        message: `Outstanding balance ${formatCurrency(totalBal, currency)} will auto-recover via monthly payroll or F&F settlement.`,
        tone: 'info',
        icon: 'creditcard',
        actionLabel: 'Final Pay Rules',
        onActionPress: () => router.push('/hr/payroll/final-pay' as Href),
      });
    }

    if (compStats.compaRatio > 0 && compStats.compaRatio < 0.92) {
      notes.push({
        id: 'compa-below',
        title: 'Below Grade Midpoint',
        message: `Current compa-ratio is ${compStats.compaRatio.toFixed(2)}x. Run a raise simulation before the ${compStats.nextReviewLabel} review cycle.`,
        tone: 'warning',
        icon: 'chart.line.uptrend',
        actionLabel: 'Simulate Raise',
        onActionPress: () => setActiveTab('compensation'),
      });
    }

    if (notes.length === 0 && !payrollProfileQuery.isLoading) {
      notes.push({
        id: 'all-ready',
        title: 'Payroll Profile Verified',
        message: `${displayName} is cleared for automated payroll runs with ${costAllocations.length || 1} cost center mapping${costAllocations.length === 1 ? '' : 's'} and active statutory rules.`,
        tone: 'success',
        icon: 'shield.checkmark',
        actionLabel: 'Simulate Raise',
        onActionPress: () => setActiveTab('compensation'),
      });
    }

    return notes;
  }, [
    compStats.compaRatio,
    compStats.nextReviewLabel,
    costAllocations.length,
    currency,
    displayName,
    loans,
    payrollProfileQuery.isLoading,
    profileEmp.bankAccountMasked,
    profileEmp.taxRegime,
    router,
    taxDeclaration,
  ]);

  // 12-month Stacked chart data from authoritative payslip fields (no fabricated component splits)
  const twelveMonthChartData = useMemo<StackedCostMonth[]>(() => {
    if (recentPayslips.length > 0) {
      return [...recentPayslips]
        .reverse()
        .slice(-12)
        .map((p) => {
          const gross = asNum(p.grossSalary, 0);
          const ded = asNum(p.deductions, 0);
          const net = asNum(p.netSalary, Math.max(0, gross - ded));
          const hasSplit = p.basicSalary !== undefined || p.allowances !== undefined;
          const m = asNum(p.periodMonth, 1);
          return {
            id: asStr(p.id),
            month: MONTH_SHORT[Math.max(0, Math.min(11, m - 1))] ?? `M${m}`,
            base: hasSplit ? Math.round(asNum(p.basicSalary, 0)) : Math.round(net),
            allowances: hasSplit ? Math.round(asNum(p.allowances, 0)) : 0,
            overtime: Math.round(asNum(p.overtime, 0)),
            statutory: Math.round(ded),
          };
        });
    }
    return payslipTrend.slice(-12).map((p, idx) => {
      const gross = asNum(p.gross, 0);
      const net = asNum(p.net, 0);
      const ded = Math.max(0, gross - net);
      const hasSplit = p.base !== undefined || p.allowances !== undefined;
      const periodStr = asStr(p.period, `M${idx + 1}`);
      const mPart = Number(periodStr.split('/')[0]);
      return {
        id: asStr(p.id, `pt-${idx}`),
        month: Number.isFinite(mPart) && mPart >= 1 && mPart <= 12 ? MONTH_SHORT[mPart - 1] : periodStr,
        base: hasSplit ? Math.round(asNum(p.base, 0)) : Math.round(net),
        allowances: hasSplit ? Math.round(asNum(p.allowances, 0)) : 0,
        overtime: Math.round(asNum(p.overtime, 0)),
        statutory: Math.round(ded),
      };
    });
  }, [payslipTrend, recentPayslips]);

  // Simulation numbers
  const simBefore = (simResult?.before as Record<string, unknown> | undefined) || {};
  const simAfter = (simResult?.after as Record<string, unknown> | undefined) || {};
  const simDelta = (simResult?.delta as Record<string, unknown> | undefined) || {};
  const simBeforeDed = (simBefore.deductions as Record<string, unknown> | undefined) || {};
  const simAfterDed = (simAfter.deductions as Record<string, unknown> | undefined) || {};
  const simBeforeEmpr =
    (simBefore.employerContributions as Record<string, unknown> | undefined) || {};
  const simAfterEmpr =
    (simAfter.employerContributions as Record<string, unknown> | undefined) || {};

  const proposedMonthlyBase = Math.max(
    0,
    Math.round(currentMonthlyBase * (1 + parsedRaisePct / 100))
  );
  const deltaMonthlyNet = asNum(
    simDelta.monthlyNet,
    asNum(simAfter.netPay, 0) - asNum(simBefore.netPay, 0)
  );
  const deltaMonthlyTax = asNum(
    simDelta.monthlyTax,
    asNum(simAfterDed.tds, 0) - asNum(simBeforeDed.tds, 0)
  );
  const deltaMonthlyEmployer = asNum(
    simDelta.monthlyEmployerCost,
    asNum(simAfterEmpr.totalEmployerCost, 0) - asNum(simBeforeEmpr.totalEmployerCost, 0)
  );
  const deltaAnnualCost = asNum(
    simDelta.annualCtc,
    (proposedMonthlyBase - currentMonthlyBase) * 12
  ) + deltaMonthlyEmployer * 12;

  const afterNetPay = asNum(simAfter.netPay, 0);
  const afterTds = asNum(simAfterDed.tds, 0);
  const afterEmployer = asNum(simAfterEmpr.totalEmployerCost, 0);
  const afterBreakdownSegments = useMemo<HatchedBarSegment[]>(
    () => [
      { id: 'sim-net', value: Math.max(0, afterNetPay), tone: 'primary', label: 'Take-Home' },
      { id: 'sim-tax', value: Math.max(0, afterTds), tone: 'amber', label: statutory.incomeTaxShort },
      { id: 'sim-empr', value: Math.max(0, afterEmployer), tone: 'success', label: 'Employer Stat.' },
    ],
    [afterEmployer, afterNetPay, afterTds, statutory.incomeTaxShort]
  );

  // Unified change log rows
  const changeLog = useMemo(() => {
    const items: {
      id: string;
      date: string;
      title: string;
      subtitle: string;
      value: string;
      tone: PaydeskStatusTone;
      icon: AppSymbolName;
    }[] = [];

    for (const a of assignments) {
      const ctc = asNum(a.ctcMonthly, 0);
      items.push({
        id: `asg-${asStr(a.id)}`,
        date: formatShortDate(a.effectiveFrom),
        title: asStr(a.structureName, 'Salary Revision'),
        subtitle: `${a.isCurrent ? 'Current structure' : 'Historical'} · ${asStr(a.remarks, formatShortDate(a.effectiveFrom))}`,
        value: `${formatCompactCurrency(ctc, currency)}/mo`,
        tone: a.isCurrent ? 'ready' : 'neutral',
        icon: 'banknote',
      });
    }

    for (const p of promotions) {
      items.push({
        id: `promo-${asStr(p.id)}`,
        date: formatShortDate(p.effectiveDate || p.createdAt),
        title: `Promotion · ${asStr(p.newDesignation || p.toDesignation, 'Role Upgrade')}`,
        subtitle: `From ${asStr(p.previousDesignation || p.fromDesignation, 'Previous role')}`,
        value: asNum(p.salaryIncrementPct, 0) > 0 ? `+${asNum(p.salaryIncrementPct, 0)}%` : 'Promoted',
        tone: 'pending',
        icon: 'award',
      });
    }

    for (const pr of proposals) {
      const st = asStr(pr.status, 'pending');
      items.push({
        id: `prop-${asStr(pr.id)}`,
        date: formatShortDate(pr.effectiveDate || pr.createdAt),
        title: asStr(pr.reason || pr.title, 'Compensation Proposal'),
        subtitle: `Status: ${st.replace(/_/g, ' ')}`,
        value: formatCompactCurrency(asNum(pr.proposedSalary || pr.proposedCtc, 0), currency),
        tone: st.toLowerCase().includes('approv') ? 'ready' : 'warning',
        icon: 'chart.line.uptrend',
      });
    }

    return items;
  }, [assignments, currency, promotions, proposals]);

  const handleRefreshAll = () => {
    void Promise.all([
      detailQuery.refetch(),
      canPayroll ? payrollProfileQuery.refetch() : Promise.resolve(),
      canPayroll ? compHistoryQuery.refetch() : Promise.resolve(),
    ]);
  };

  if (!allowed) {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Employee Profile', headerLargeTitleEnabled: false }} />
        <View style={styles.scroll}>
          <EmptyState
            appearance="filled"
            accent="primary"
            backdrop="floor"
            illustration="permissions"
            title="HR Access Required"
            message="You do not have permission to view HR employee records."
          />
        </View>
      </View>
    );
  }

  const isRefreshing =
    detailQuery.isRefetching || payrollProfileQuery.isRefetching || compHistoryQuery.isRefetching;

  const ytdNet = asNum(ytd.net, 0);
  const ytdGross = asNum(ytd.gross, 0);
  const ytdDed = asNum(ytd.deductions, 0);

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: displayName, headerLargeTitleEnabled: false }} />
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefreshAll}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <SkeletonCrossfade isLoading={detailQuery.isLoading} skeleton={<DetailHeroSkeleton />}>
          {detailQuery.isError ? (
            <ErrorState
              message="Unable to load employee profile."
              onRetry={() => void detailQuery.refetch()}
            />
          ) : (
            <MotionLayoutView style={styles.tabStack}>
              {/* Hero Profile Card — Shared Element Destination from Employee Directory / Search */}
              <SharedElementDestination tag={`employee-${employeeId}`}>
                <AppCard padding={18} style={styles.heroCard}>
                  <View style={styles.heroRow}>
                    <TalentoAvatar name={displayName} avatarUrl={avatarUrl} size={62} />
                    <View style={styles.flex}>
                      <AppText variant="h2">{displayName}</AppText>
                      <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                        {designation} · {department}
                      </AppText>
                      <View style={styles.badgeRow}>
                        <AppBadge label={status} tone={statusTone(status)} />
                        {employeeCode ? <AppBadge label={employeeCode} tone="info" /> : null}
                        {canPayroll && currentMonthlyBase > 0 ? (
                          <PaydeskStatusPill
                            label={`${formatCompactCurrency(currentMonthlyBase, currency)}/mo`}
                            tone="ready"
                            showDot={false}
                          />
                        ) : null}
                      </View>
                    </View>
                  </View>

                  {/* Rolling Salary & Payslip KPI Strip (Payroll-authorized users only) */}
                  {canPayroll ? (
                    <View style={styles.heroKpiStrip}>
                      <View style={[styles.heroKpiChip, { backgroundColor: theme.bgSuccessSoft }]}>
                        <AppText variant="micro" color={theme.textSecondary}>
                          Monthly Base
                        </AppText>
                        <RollingNumber
                          formatted={formatCompactCurrency(currentMonthlyBase, currency)}
                          variant="bodySemiBold"
                          color={theme.success}
                        />
                      </View>
                      <View style={[styles.heroKpiChip, { backgroundColor: theme.bgInfoSoft }]}>
                        <AppText variant="micro" color={theme.textSecondary}>
                          YTD Net Pay
                        </AppText>
                        <RollingNumber
                          formatted={formatCompactCurrency(ytdNet, currency)}
                          variant="bodySemiBold"
                          color={theme.accentInfo}
                        />
                      </View>
                      <View style={[styles.heroKpiChip, { backgroundColor: theme.bgVioletSoft }]}>
                        <AppText variant="micro" color={theme.textSecondary}>
                          Payslips
                        </AppText>
                        <RollingNumber
                          value={recentPayslips.length}
                          variant="bodySemiBold"
                          color={theme.accentViolet}
                        />
                      </View>
                    </View>
                  ) : null}

                  <View style={[styles.infoDivider, { backgroundColor: theme.borderSubtle }]} />

                  <View style={styles.infoGrid}>
                    <View style={styles.infoCell}>
                      <View style={[styles.infoIconBox, { backgroundColor: theme.bgInfoSoft }]}>
                        <AppSymbol name="building" size={14} color={theme.accentInfo} weight="semibold" />
                      </View>
                      <View style={styles.flex}>
                        <AppText variant="micro" color={theme.textMuted}>
                          Department
                        </AppText>
                        <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                          {department}
                        </AppText>
                      </View>
                    </View>
                    <View style={styles.infoCell}>
                      <View style={[styles.infoIconBox, { backgroundColor: theme.bgVioletSoft }]}>
                        <AppSymbol
                          name="mappin.and.ellipse"
                          size={14}
                          color={theme.accentViolet}
                          weight="semibold"
                        />
                      </View>
                      <View style={styles.flex}>
                        <AppText variant="micro" color={theme.textMuted}>
                          Location
                        </AppText>
                        <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                          {branch}
                        </AppText>
                      </View>
                    </View>
                    <View style={styles.infoCell}>
                      <View style={[styles.infoIconBox, { backgroundColor: theme.bgSuccessSoft }]}>
                        <AppSymbol name="person.check" size={14} color={theme.success} weight="semibold" />
                      </View>
                      <View style={styles.flex}>
                        <AppText variant="micro" color={theme.textMuted}>
                          Manager
                        </AppText>
                        <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                          {managerName}
                        </AppText>
                      </View>
                    </View>
                    <View style={styles.infoCell}>
                      <View style={[styles.infoIconBox, { backgroundColor: theme.bgWarningSoft }]}>
                        <AppSymbol name="calendar" size={14} color={theme.warning} weight="semibold" />
                      </View>
                      <View style={styles.flex}>
                        <AppText variant="micro" color={theme.textMuted}>
                          Joined
                        </AppText>
                        <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                          {joiningDate || '—'}
                        </AppText>
                      </View>
                    </View>
                  </View>

                  <View style={styles.ctaRow}>
                    {phone ? (
                      <AppButton
                        label="Call"
                        variant="outline"
                        icon={<AppSymbol name="phone" size={15} color={theme.textPrimary} weight="medium" />}
                        onPress={() => {
                          void openPhoneDialer(phone).then((res) => {
                            if (!res.opened && res.fallbackMessage) setChatErr(res.fallbackMessage);
                          });
                        }}
                        style={styles.flex}
                      />
                    ) : null}
                    {email ? (
                      <AppButton
                        label="Email"
                        variant="outline"
                        icon={
                          <AppSymbol name="envelope" size={15} color={theme.textPrimary} weight="medium" />
                        }
                        onPress={() => {
                          void openMailComposer(email).then((res) => {
                            if (!res.opened && res.fallbackMessage) setChatErr(res.fallbackMessage);
                          });
                        }}
                        style={styles.flex}
                      />
                    ) : null}
                    {!isSelf && directUserId ? (
                      <AppButton
                        label="Chat"
                        variant="primary"
                        loading={openChatMutation.isPending}
                        icon={
                          <AppSymbol name="bubble" size={15} color={theme.textOnBrand} weight="medium" />
                        }
                        onPress={() =>
                          openChatMutation.mutate({ userId: directUserId, name: displayName, avatarUrl })
                        }
                        style={styles.flex}
                      />
                    ) : null}
                  </View>
                  <MotionPresence visible={Boolean(chatErr)}>
                    {chatErr ? (
                      <AppText variant="caption" color={theme.danger}>
                        {chatErr}
                      </AppText>
                    ) : null}
                  </MotionPresence>
                </AppCard>
              </SharedElementDestination>

              {/* 360° Morph Segmented Navigation */}
              <MorphSegmentedControl<ProfileTab>
                testID="employee-detail-segmented"
                value={activeTab}
                onChange={setActiveTab}
                options={[
                  { value: 'overview', label: 'Overview' },
                  { value: 'compensation', label: 'Comp' },
                  { value: 'payslips', label: 'Payslips' },
                  { value: 'actions', label: 'Actions' },
                ]}
              />

            {/* ==================== TAB 1: OVERVIEW ==================== */}
            {activeTab === 'overview' ? (
              <Animated.View
                entering={reducedMotion ? undefined : FadeInDown.duration(220)}
                style={styles.tabStack}
              >
                {/* Payroll Overview Sections (Payroll-authorized users only) */}
                {canPayroll ? (
                  <>
                    {/* Recommended for Employee */}
                    <PaydeskSectionCard
                      title={`Recommended for ${displayName.split(' ')[0] || 'Employee'}`}
                      subtitle="Smart payroll, tax, and compensation insights"
                      icon="bolt"
                    >
                      {recommendations.map((rec) => (
                        <ExplainabilityNote
                          key={rec.id}
                          title={rec.title}
                          message={rec.message}
                          tone={rec.tone}
                          icon={rec.icon}
                          actionLabel={rec.actionLabel}
                          onActionPress={rec.onActionPress}
                        />
                      ))}
                    </PaydeskSectionCard>

                    {/* 12-Month Net Pay Summary */}
                    <PaydeskSectionCard
                      title="12-Month Net Pay Summary"
                      subtitle={`${recentPayslips.length} published payslip${recentPayslips.length === 1 ? '' : 's'} tracked`}
                      icon="chart.bar"
                      actionLabel="Payslips"
                      onActionPress={() => setActiveTab('payslips')}
                    >
                      <View style={styles.kpiRow}>
                        <PaydeskKpiTile
                          label="YTD Net Pay"
                          value={formatCompactCurrency(ytdNet, currency)}
                          subtitle="Take-home total"
                          icon="wallet"
                          iconTone="ready"
                        />
                        <PaydeskKpiTile
                          label="YTD Gross"
                          value={formatCompactCurrency(ytdGross, currency)}
                          subtitle={`Ded: ${formatCompactCurrency(ytdDed, currency)}`}
                          icon="banknote"
                          iconTone="pending"
                        />
                      </View>

                      {twelveMonthChartData.length > 0 ? (
                        <StackedCostBarsSvg data={twelveMonthChartData} currency={currency} height={195} />
                      ) : (
                        <ExplainabilityNote
                          tone="neutral"
                          icon="receipt"
                          message="No published monthly payslips yet. Once the first pay run completes, the 12-month take-home chart will appear here."
                        />
                      )}
                    </PaydeskSectionCard>

                    {/* Payroll & Statutory Snapshot */}
                    <PaydeskSectionCard title="Payroll & Tax Profile" icon="shield.checkmark" noPadding>
                      <PaydeskDetailRow
                        icon="banknote"
                        iconTone="ready"
                        title="Salary Bank Account"
                        subtitle={asStr(profileEmp.bankName, 'Direct deposit account')}
                        value={asStr(profileEmp.bankAccountMasked, 'Not linked')}
                      />
                      <PaydeskDetailRow
                        icon="doc.badge.ellipsis"
                        iconTone="pending"
                        title="Active Tax Regime"
                        subtitle={
                          taxDeclaration
                            ? `Declaration: ${asStr(taxDeclaration.status, 'submitted')}`
                            : 'No FY declaration submitted'
                        }
                        value={`${asStr(profileEmp.taxRegime, 'new').toUpperCase()} Regime`}
                      />
                      <PaydeskDetailRow
                        icon="creditcard"
                        iconTone={loans.length > 0 ? 'warning' : 'neutral'}
                        title="Loans & EWA Advances"
                        subtitle={`${loans.length} loan${loans.length === 1 ? '' : 's'} · ${ewaRequests.length} EWA drawdown${ewaRequests.length === 1 ? '' : 's'}`}
                        value={loans.length > 0 ? 'Active' : 'Clear'}
                        showSeparator={false}
                      />
                    </PaydeskSectionCard>
                  </>
                ) : null}

                {/* Preserved Employment Details & Contact Information */}
                <GroupedSection header="Employment Details" disableViewToggle>
                  <GroupedRow
                    title="Department"
                    trailing={
                      <AppText variant="body" color={theme.textSecondary}>
                        {department}
                      </AppText>
                    }
                  />
                  <GroupedRow
                    title="Designation"
                    trailing={
                      <AppText variant="body" color={theme.textSecondary}>
                        {designation}
                      </AppText>
                    }
                  />
                  <GroupedRow
                    title="Work Location"
                    trailing={
                      <AppText variant="body" color={theme.textSecondary}>
                        {branch}
                      </AppText>
                    }
                  />
                  <GroupedRow
                    title="Reporting Manager"
                    trailing={
                      <AppText variant="body" color={theme.textSecondary}>
                        {managerName}
                      </AppText>
                    }
                  />
                  <GroupedRow
                    title="Date of Joining"
                    trailing={
                      <AppText variant="body" color={theme.textSecondary}>
                        {joiningDate || '—'}
                      </AppText>
                    }
                    isLast
                  />
                </GroupedSection>

                <GroupedSection header="Contact Information" disableViewToggle>
                  <GroupedRow
                    title="Work Email"
                    subtitle={email || 'Not set'}
                    onPress={
                      email
                        ? () => {
                            void openMailComposer(email).then((res) => {
                              if (!res.opened && res.fallbackMessage) setChatErr(res.fallbackMessage);
                            });
                          }
                        : undefined
                    }
                    showChevron={Boolean(email)}
                  />
                  <GroupedRow
                    title="Phone"
                    subtitle={phone || 'Not set'}
                    onPress={
                      phone
                        ? () => {
                            void openPhoneDialer(phone).then((res) => {
                              if (!res.opened && res.fallbackMessage) setChatErr(res.fallbackMessage);
                            });
                          }
                        : undefined
                    }
                    showChevron={Boolean(phone)}
                    isLast
                  />
                </GroupedSection>
              </Animated.View>
            ) : null}

            {/* ==================== TAB 2: COMPENSATION (M09b) ==================== */}
            {activeTab === 'compensation' ? (
              !canPayroll ? (
                <EmptyState
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="permissions"
                  title="Payroll Access Required"
                  message="Viewing employee compensation bands, revision history, and raise simulations requires HR Payroll permissions."
                />
              ) : (
              <Animated.View
                entering={reducedMotion ? undefined : FadeInDown.duration(220)}
                style={styles.tabStack}
              >
                {/* 4 KPI Tiles */}
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Current Base"
                    value={formatCompactCurrency(currentMonthlyBase, currency)}
                    subtitle={`${formatCompactCurrency(currentAnnualCtc, currency)} / yr`}
                    icon="banknote"
                    iconTone="ready"
                  />
                  <PaydeskKpiTile
                    label="Last Raise"
                    value={compStats.lastRaisePct !== 0 ? `+${compStats.lastRaisePct}%` : '—'}
                    subtitle={`${assignments.length} revision${assignments.length === 1 ? '' : 's'}`}
                    icon="chart.line.uptrend"
                    iconTone="pending"
                    deltaTone={compStats.lastRaisePct > 0 ? 'positive' : 'neutral'}
                  />
                </View>

                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Avg Yearly Raise"
                    value={
                      compStats.avgYearlyRaisePct !== 0 ? `${compStats.avgYearlyRaisePct}%` : '—'
                    }
                    subtitle="Historical average"
                    icon="percent"
                    iconTone="neutral"
                  />
                  <PaydeskKpiTile
                    label="Next Review"
                    value={compStats.nextReviewLabel}
                    subtitle="Appraisal cycle"
                    icon="calendar"
                    iconTone="warning"
                  />
                </View>

                {/* Grade Band & Compa-Ratio (Only when authoritative server grade band exists) */}
                <PaydeskSectionCard
                  title="Grade Band & Compa-Ratio"
                  subtitle={`Positioning within ${designation} compensation range`}
                  icon="slider.horizontal.3"
                  statusPill={{
                    label:
                      compStats.hasGradeBand && compStats.compaRatio > 0
                        ? `${compStats.compaRatio.toFixed(2)}x Mid`
                        : 'Band Unset',
                    tone:
                      compStats.hasGradeBand &&
                      compStats.compaRatio >= 0.92 &&
                      compStats.compaRatio <= 1.12
                        ? 'ready'
                        : compStats.hasGradeBand && compStats.compaRatio > 0
                          ? 'warning'
                          : 'neutral',
                  }}
                >
                  {compStats.hasGradeBand ? (
                    <>
                      <HatchedBar
                        value={compStats.bandPositionPct}
                        max={100}
                        tone={
                          compStats.compaRatio >= 0.92 && compStats.compaRatio <= 1.12
                            ? 'success'
                            : 'amber'
                        }
                        height={12}
                        accessibilityLabel={`Grade band position ${compStats.bandPositionPct} percent`}
                      />
                      <View style={styles.bandAxisRow}>
                        <View>
                          <AppText variant="micro" color={theme.textMuted}>
                            Band Min
                          </AppText>
                          <AppText variant="captionSemiBold" color={theme.textSecondary} tabular>
                            {formatCompactCurrency(compStats.bandMin, currency)}
                          </AppText>
                        </View>
                        <View style={styles.centerAlign}>
                          <AppText variant="micro" color={theme.textMuted}>
                            Midpoint (1.00x)
                          </AppText>
                          <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                            {formatCompactCurrency(compStats.bandMid, currency)}
                          </AppText>
                        </View>
                        <View style={styles.rightAlign}>
                          <AppText variant="micro" color={theme.textMuted}>
                            Band Max
                          </AppText>
                          <AppText variant="captionSemiBold" color={theme.textSecondary} tabular>
                            {formatCompactCurrency(compStats.bandMax, currency)}
                          </AppText>
                        </View>
                      </View>
                    </>
                  ) : (
                    <ExplainabilityNote
                      tone="neutral"
                      icon="slider.horizontal.3"
                      message="No salary grade band is configured for this designation yet. Configure job grade ranges in MasterHRMS Web to compute live compa-ratio positioning."
                    />
                  )}
                </PaydeskSectionCard>

                {/* Live Raise Impact Calculator */}
                <PaydeskSectionCard
                  title="Live Raise Impact Calculator"
                  subtitle="Preview base, statutory, tax & take-home delta instantly"
                  icon="chart.line.uptrend"
                  headerRight={
                    simulateRaiseMutation.isPending ? (
                      <ActivityIndicator size="small" color={theme.brandPrimary} />
                    ) : (
                      <PaydeskStatusPill
                        label={`${parsedRaisePct >= 0 ? '+' : ''}${parsedRaisePct}% Hike`}
                        tone={parsedRaisePct > 0 ? 'ready' : 'neutral'}
                      />
                    )
                  }
                >
                  <View style={styles.raiseInputRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Decrease raise percent"
                      onPress={() => {
                        void impactLight();
                        setRaisePctText(String(Math.max(0, parsedRaisePct - 1)));
                      }}
                      style={({ pressed }) => [
                        styles.stepSquare,
                        {
                          backgroundColor: pressed ? highlightColor : theme.bgSurfaceAlt,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <AppText variant="h3" color={theme.textPrimary}>
                        −
                      </AppText>
                    </Pressable>

                    <View
                      style={[
                        styles.raiseInputWrap,
                        { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                      ]}
                    >
                      <TextInput
                        value={raisePctText}
                        onChangeText={setRaisePctText}
                        placeholder="10"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="decimal-pad"
                        autoCapitalize="none"
                        returnKeyType="done"
                        style={[styles.raiseInput, { color: theme.textPrimary }]}
                      />
                      <AppText variant="bodySemiBold" color={theme.textSecondary}>
                        %
                      </AppText>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Increase raise percent"
                      onPress={() => {
                        void impactLight();
                        setRaisePctText(String(Math.min(100, parsedRaisePct + 1)));
                      }}
                      style={({ pressed }) => [
                        styles.stepSquare,
                        {
                          backgroundColor: pressed ? highlightColor : theme.bgSurfaceAlt,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <AppText variant="h3" color={theme.textPrimary}>
                        +
                      </AppText>
                    </Pressable>
                  </View>

                  {/* Preset Percentage Chips */}
                  <View style={styles.chipWrap}>
                    {RAISE_PRESETS.map((pct) => {
                      const active = Math.abs(parsedRaisePct - pct) < 0.01;
                      return (
                        <Pressable
                          key={`raise-${pct}`}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            void impactLight();
                            setRaisePctText(String(pct));
                          }}
                          style={({ pressed }) => [
                            styles.presetChip,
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
                            tabular
                          >
                            +{pct}%
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>

                  <MorphSegmentedControl<'new' | 'old'>
                    value={simRegime}
                    onChange={setSimRegime}
                    options={[
                      { value: 'new', label: 'New Tax Regime' },
                      { value: 'old', label: 'Old Tax Regime' },
                    ]}
                  />

                  <MotionPresence visible={Boolean(simErr)}>
                    {simErr ? <ExplainabilityNote tone="danger" message={simErr} /> : null}
                  </MotionPresence>

                  {/* Simulation Results Breakdown */}
                  <View
                    style={[
                      styles.simSummaryBox,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <PaydeskDetailRow
                      icon="banknote"
                      iconTone="pending"
                      title="Proposed Monthly Base"
                      subtitle={`Current ${formatCurrency(currentMonthlyBase, currency)}`}
                      value={
                        <RollingNumber
                          formatted={formatCurrency(proposedMonthlyBase, currency)}
                          variant="bodySemiBold"
                        />
                      }
                    />
                    <PaydeskDetailRow
                      icon="wallet"
                      iconTone="ready"
                      title="Monthly Take-Home Delta"
                      subtitle={`New Net: ${formatCurrency(afterNetPay, currency)}`}
                      value={
                        <RollingNumber
                          formatted={formatSignedDelta(deltaMonthlyNet, currency, false)}
                          variant="bodySemiBold"
                          color={deltaMonthlyNet >= 0 ? theme.success : theme.danger}
                        />
                      }
                    />
                    <PaydeskDetailRow
                      icon="doc.badge.ellipsis"
                      iconTone="warning"
                      title={`Monthly ${statutory.incomeTaxShort} Delta`}
                      subtitle={`Projected ${statutory.incomeTaxShort}: ${formatCurrency(afterTds, currency)}/mo`}
                      value={formatSignedDelta(deltaMonthlyTax, currency, false)}
                      valueTone={deltaMonthlyTax > 0 ? 'warning' : 'ready'}
                    />
                    <PaydeskDetailRow
                      icon="shield.checkmark"
                      iconTone="pending"
                      title="Employer Statutory Delta"
                      subtitle={`Total employer statutory: ${formatCurrency(afterEmployer, currency)}/mo`}
                      value={formatSignedDelta(deltaMonthlyEmployer, currency, false)}
                    />
                    <PaydeskDetailRow
                      icon="building"
                      iconTone="neutral"
                      title="Annual Company Cost Delta"
                      subtitle="12-month CTC + employer statutory impact"
                      value={formatSignedDelta(deltaAnnualCost, currency, true)}
                      valueTone={deltaAnnualCost > 0 ? 'warning' : 'ready'}
                      showSeparator={false}
                    />
                  </View>

                  {afterNetPay > 0 ? (
                    <View style={styles.compBarBlock}>
                      <AppText variant="micro" color={theme.textMuted}>
                        PROPOSED MONTHLY COST SPLIT
                      </AppText>
                      <HatchedBar
                        segments={afterBreakdownSegments}
                        height={11}
                        accessibilityLabel="Proposed monthly compensation breakdown"
                      />
                      <View style={styles.legendRow}>
                        {afterBreakdownSegments.map((seg) => (
                          <View key={seg.id} style={styles.legendItem}>
                            <AppText variant="micro" color={theme.textSecondary} tabular>
                              {seg.label}: {formatCompactCurrency(seg.value, currency)}
                            </AppText>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  <AppButton
                    label="Recalculate Raise Impact"
                    variant="soft"
                    loading={simulateRaiseMutation.isPending}
                    icon={<AppSymbol name="arrow.clockwise" size={15} color={theme.brandPrimary} />}
                    onPress={() => {
                      void notifySuccess();
                      simulateRaiseMutation.mutate({
                        raisePct: parsedRaisePct,
                        taxRegime: simRegime,
                      });
                    }}
                  />
                </PaydeskSectionCard>

                {/* Compensation Change Log */}
                <PaydeskSectionCard
                  title="Compensation Change Log"
                  subtitle="Salary structures, promotions & merit proposals"
                  icon="clock"
                  noPadding={changeLog.length > 0}
                >
                  {changeLog.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="promotions"
                      title="No Revision History Yet"
                      message="Salary revisions, promotions, and compensation proposals will appear chronologically here."
                    />
                  ) : (
                    changeLog.map((item, idx) => (
                      <PaydeskDetailRow
                        key={item.id}
                        icon={item.icon}
                        iconTone={item.tone}
                        title={item.title}
                        subtitle={`${item.date} · ${item.subtitle}`}
                        value={item.value}
                        showSeparator={idx < changeLog.length - 1}
                      />
                    ))
                  )}
                </PaydeskSectionCard>
              </Animated.View>
              )
            ) : null}

            {/* ==================== TAB 3: PAYSLIPS ==================== */}
            {activeTab === 'payslips' ? (
              !canPayroll ? (
                <EmptyState
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="permissions"
                  title="Payroll Access Required"
                  message="Viewing employee payslips and settlement records requires HR Payroll permissions."
                />
              ) : (
              <Animated.View
                entering={reducedMotion ? undefined : FadeInDown.duration(220)}
                style={styles.tabStack}
              >
                <PaydeskSectionCard
                  title="Employee Payslips"
                  subtitle="Tap any payslip to inspect itemized earnings, deductions & PDF"
                  iconNode={<PdfFileIcon size={18} />}
                  noPadding={recentPayslips.length > 0}
                >
                  {recentPayslips.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="receipts"
                      title="No Payslips Published"
                      message={`No published payslips were found for ${displayName} yet.`}
                    />
                  ) : (
                    recentPayslips.map((p, idx) => {
                      const pId = asStr(p.id);
                      const pMonth = asNum(p.periodMonth, 1);
                      const pYear = asNum(p.periodYear, new Date().getFullYear());
                      const pNet = asNum(p.netSalary, 0);
                      const pGross = asNum(p.grossSalary, 0);
                      const pStatus = asStr(p.status, 'published');
                      const row = (
                        <PaydeskDetailRow
                          iconNode={<PdfFileIcon size={20} />}
                          iconTone={payslipTone(pStatus)}
                          title={formatPeriodLabel(pMonth, pYear)}
                          subtitle={`Gross ${formatCurrency(pGross, currency)} · ${asStr(p.deliveryStatus, pStatus)}`}
                          value={formatCurrency(pNet, currency)}
                          statusPill={{ label: pStatus, tone: payslipTone(pStatus) }}
                          showChevron={Boolean(pId)}
                          showSeparator={idx < recentPayslips.length - 1}
                        />
                      );
                      return (
                        <StaggerReveal key={pId || `slip-${idx}`} index={Math.min(idx, 7)}>
                          {pId ? (
                            <SharedElementSource
                              tag={`payslip-${pId}`}
                              onPress={() =>
                                router.push(`/ess/payslip/${encodeURIComponent(pId)}` as Href)
                              }
                            >
                              {row}
                            </SharedElementSource>
                          ) : (
                            row
                          )}
                        </StaggerReveal>
                      );
                    })
                  )}
                </PaydeskSectionCard>

                {/* Final Pay (F&F) & Archive Links */}
                <PaydeskSectionCard
                  title="Settlement & Payslip Archive"
                  iconNode={<FolderFileIcon size={18} />}
                  noPadding
                >
                  <PaydeskDetailRow
                    icon="doc.badge.ellipsis"
                    iconTone="warning"
                    title="Final Pay (F&F) Settlement"
                    subtitle="Compute prorated salary, leave encashment, gratuity & exit pack"
                    onPress={() => router.push('/hr/payroll/final-pay' as Href)}
                  />
                  {canPayroll ? (
                    <PaydeskDetailRow
                      iconNode={<PdfFileIcon size={20} />}
                      iconTone="pending"
                      title="Open Published Payslip Archive"
                      subtitle="View complete historical payroll statement"
                      showSeparator={false}
                      onPress={() =>
                        router.push(
                          `/talento/payroll-detail?employeeId=${encodeURIComponent(employeeId)}&name=${encodeURIComponent(displayName)}&role=${encodeURIComponent(designation)}` as Href
                        )
                      }
                    />
                  ) : null}
                </PaydeskSectionCard>
              </Animated.View>
              )
            ) : null}

            {/* ==================== TAB 4: ACTIONS ==================== */}
            {activeTab === 'actions' ? (
              <Animated.View
                entering={reducedMotion ? undefined : FadeInDown.duration(220)}
                style={styles.tabStack}
              >
                <PaydeskSectionCard title="People & Payroll Workflows" icon="bolt" noPadding>
                  <PaydeskDetailRow
                    icon="pencil"
                    iconTone="ready"
                    title="Edit Employee Record"
                    subtitle="Update job, department, manager, bank & statutory info"
                    onPress={() =>
                      router.push(`/sheets/add-employee?employeeId=${encodeURIComponent(employeeId)}` as Href)
                    }
                  />
                  <PaydeskDetailRow
                    icon="chart.line.uptrend"
                    iconTone="ready"
                    title="Simulate Merit Raise"
                    subtitle="Model CTC, TDS & employer statutory impact"
                    onPress={() => setActiveTab('compensation')}
                  />
                  <PaydeskDetailRow
                    icon="doc.badge.ellipsis"
                    iconTone="warning"
                    title="Initiate Final Pay (F&F)"
                    subtitle="Exit settlement workbench & clearance checklist"
                    onPress={() => router.push('/hr/payroll/final-pay' as Href)}
                  />
                  <PaydeskDetailRow
                    icon="person.3.fill"
                    iconTone="pending"
                    title="View in Org Chart"
                    subtitle={`Inspect ${department} hierarchy & team payroll rollup`}
                    onPress={() => router.push('/hr/organization/org-chart' as Href)}
                  />
                  <PaydeskDetailRow
                    icon="shield.checkmark"
                    iconTone="pending"
                    title="Statutory & Tax Compliance"
                    subtitle="Check FY true-up, EPF, ESIC & filing readiness"
                    onPress={() => router.push('/hr/payroll/statutory' as Href)}
                  />
                  <PaydeskDetailRow
                    icon="slider.horizontal.3"
                    iconTone="neutral"
                    title="Batch What-If Simulator"
                    subtitle="Model company-wide raise & hiring scenarios"
                    showSeparator={false}
                    onPress={() => router.push('/hr/payroll/simulator' as Href)}
                  />
                </PaydeskSectionCard>
              </Animated.View>
            ) : null}
          </MotionLayoutView>
        )}
      </SkeletonCrossfade>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  scroll: { padding: Spacing.lg, paddingBottom: 44, gap: 14 },
  tabStack: { gap: 14 },
  heroCard: { gap: 16 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroKpiStrip: {
    flexDirection: 'row',
    gap: 8,
  },
  heroKpiChip: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    gap: 2,
  },
  infoDivider: { height: StyleSheet.hairlineWidth },
  infoGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  infoCell: {
    width: '48.4%',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  infoIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  ctaRow: { flexDirection: 'row', gap: 8 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  bandAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  centerAlign: { alignItems: 'center' },
  rightAlign: { alignItems: 'flex-end' },
  raiseInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepSquare: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  raiseInputWrap: {
    flex: 1,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  raiseInput: {
    flex: 1,
    fontFamily: FontFamily.bold,
    fontSize: 18,
    paddingVertical: 0,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  simSummaryBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  compBarBlock: {
    gap: 8,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
