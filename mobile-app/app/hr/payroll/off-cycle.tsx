import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, employeeDisplayName, todayIsoDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  getStatutoryLabels,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskSettingRow,
} from '@/components/payroll-ui';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { DatePickerField } from '@/components/ui/picker-fields';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';

type OffCycleRunType = 'year_end_bonus' | 'performance_bonus' | 'arrears' | 'special';
type DistributionMode = 'same_pct' | 'by_grade' | 'custom';
type GradeKey = 'G1' | 'G2' | 'G3' | 'G4';

const RUN_TYPE_OPTIONS: Array<{
  key: OffCycleRunType;
  label: string;
  defaultTitle: string;
  icon: AppSymbolName;
}> = [
  {
    key: 'year_end_bonus',
    label: 'Year-End Bonus',
    defaultTitle: 'Year-End Bonus',
    icon: 'gift',
  },
  {
    key: 'performance_bonus',
    label: 'Performance Bonus',
    defaultTitle: 'Performance Bonus',
    icon: 'trophy',
  },
  {
    key: 'arrears',
    label: 'Arrears',
    defaultTitle: 'Salary Arrears Settlement',
    icon: 'clock',
  },
  {
    key: 'special',
    label: 'Special',
    defaultTitle: 'Special Off-Cycle Payout',
    icon: 'bolt',
  },
];

const GRADE_SPECS: Array<{ key: GradeKey; label: string; subtitle: string; defaultMultiplier: number }> = [
  { key: 'G1', label: 'G1 · Associate', subtitle: 'Entry & junior band', defaultMultiplier: 1.0 },
  { key: 'G2', label: 'G2 · Mid-Level', subtitle: 'Senior individual contributors', defaultMultiplier: 1.25 },
  { key: 'G3', label: 'G3 · Lead / Manager', subtitle: 'Team leads & managers', defaultMultiplier: 1.5 },
  { key: 'G4', label: 'G4 · Principal / Director', subtitle: 'Leadership & executive band', defaultMultiplier: 2.0 },
];

const BASE_PCT_PRESETS = [10, 25, 50, 100] as const;

interface EmployeeRecord {
  id: string;
  name: string;
  code: string;
  designation: string;
  department: string;
  monthlySalary: number;
  grade: GradeKey;
  status: string;
  isProbation: boolean;
  isNoticePeriod: boolean;
  isInactive: boolean;
}

function inferGrade(raw: Record<string, unknown>, monthlySalary: number): GradeKey {
  const gradeText = asStr(raw.grade ?? raw.band ?? raw.jobLevel, '').toUpperCase();
  if (gradeText.includes('G4') || gradeText.includes('L4') || gradeText.includes('EXEC')) return 'G4';
  if (gradeText.includes('G3') || gradeText.includes('L3') || gradeText.includes('MGR')) return 'G3';
  if (gradeText.includes('G2') || gradeText.includes('L2') || gradeText.includes('SR')) return 'G2';
  if (gradeText.includes('G1') || gradeText.includes('L1')) return 'G1';

  const title = asStr(raw.designation ?? raw.jobTitle ?? raw.role, '').toLowerCase();
  if (
    title.includes('director') ||
    title.includes('vp') ||
    title.includes('head') ||
    title.includes('principal') ||
    title.includes('chief')
  ) {
    return 'G4';
  }
  if (title.includes('manager') || title.includes('lead') || title.includes('architect')) {
    return 'G3';
  }
  if (title.includes('senior') || title.includes('sr ') || title.includes('specialist')) {
    return 'G2';
  }
  if (monthlySalary >= 150_000) return 'G4';
  if (monthlySalary >= 90_000) return 'G3';
  if (monthlySalary >= 50_000) return 'G2';
  return 'G1';
}

function parseMonthlySalary(raw: Record<string, unknown>): number {
  const direct = asNum(
    raw.monthlySalary ?? raw.baseSalary ?? raw.grossSalary ?? raw.basicSalary ?? raw.salary,
    0
  );
  if (direct > 0) return direct;
  const ctc = asNum(raw.ctcMonthly ?? raw.monthlyCtc, 0);
  if (ctc > 0) return ctc;
  const annual = asNum(raw.ctcAnnual ?? raw.annualCtc, 0);
  if (annual > 0) return Math.round(annual / 12);
  return 45_000;
}

function isUnderProbation(raw: Record<string, unknown>): boolean {
  const st = asStr(raw.employmentStatus ?? raw.status, '').toLowerCase();
  if (st.includes('probation')) return true;
  const joined = asStr(raw.joiningDate ?? raw.dateOfJoining ?? raw.hireDate, '');
  if (!joined) return false;
  const dt = new Date(joined);
  if (Number.isNaN(dt.getTime())) return false;
  const diffDays = (Date.now() - dt.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays < 90;
}

export default function OffCycleRunScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentYear = new Date().getFullYear();

  const [runType, setRunType] = useState<OffCycleRunType>('year_end_bonus');
  const [title, setTitle] = useState(`FY ${currentYear} Year-End Bonus`);
  const [titleEdited, setTitleEdited] = useState(false);
  const [payDate, setPayDate] = useState(todayIsoDate);
  const [budgetCapInput, setBudgetCapInput] = useState('500000');
  const [mode, setMode] = useState<DistributionMode>('by_grade');
  const [basePctInput, setBasePctInput] = useState('25');
  const [deductTax, setDeductTax] = useState(true);
  const [taxRateInput, setTaxRateInput] = useState('10');

  const [gradeMultipliers, setGradeMultipliers] = useState<Record<GradeKey, string>>({
    G1: '1.0',
    G2: '1.25',
    G3: '1.5',
    G4: '2.0',
  });
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});

  const [excludeProbation, setExcludeProbation] = useState(true);
  const [excludeNoticePeriod, setExcludeNoticePeriod] = useState(true);
  const [excludeInactive, setExcludeInactive] = useState(true);

  const [createdRunId, setCreatedRunId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );
  const lastNoticeRef = useRef(notice);
  if (notice) lastNoticeRef.current = notice;

  const [createBtnState, setCreateBtnState] = useState<MorphButtonState>('idle');
  const createTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (createTimerRef.current) clearTimeout(createTimerRef.current);
    },
    []
  );

  const homeQuery = useQuery({
    queryKey: ['paydesk-payroll-home-meta'],
    queryFn: () => paydeskApi.getPayrollHome(),
    staleTime: 60_000,
  });

  const employeesQuery = useQuery({
    queryKey: ['paydesk-offcycle-employees'],
    queryFn: () => hrmsApi.getHrEmployees({ limit: 150 }),
    staleTime: 30_000,
  });

  const currency = asStr(homeQuery.data?.currency, 'INR');
  const countryCode = asStr(homeQuery.data?.countryCode, 'IN');
  const statutory = useMemo(() => getStatutoryLabels(countryCode), [countryCode]);

  const allEmployees = useMemo<EmployeeRecord[]>(() => {
    const rawList = Array.isArray(employeesQuery.data) ? employeesQuery.data : [];
    return rawList
      .map((raw) => {
        const id = asStr(raw.id);
        const monthlySalary = parseMonthlySalary(raw);
        const status = asStr(raw.status, 'active').toLowerCase();
        const deptObj = raw.department as Record<string, unknown> | undefined;
        return {
          id,
          name: employeeDisplayName(raw),
          code: asStr(raw.employeeCode ?? raw.code, 'EMP'),
          designation: asStr(raw.designation ?? raw.jobTitle, 'Team Member'),
          department: asStr(deptObj?.name ?? raw.departmentName, 'General'),
          monthlySalary,
          grade: inferGrade(raw, monthlySalary),
          status,
          isProbation: isUnderProbation(raw),
          isNoticePeriod:
            status.includes('notice') ||
            status.includes('resign') ||
            Boolean(raw.resignationDate),
          isInactive:
            status !== '' &&
            status !== 'active' &&
            status !== 'probation' &&
            !status.includes('notice'),
        };
      })
      .filter((e) => Boolean(e.id));
  }, [employeesQuery.data]);

  const { eligibleEmployees, excludedBreakdown } = useMemo(() => {
    const eligible: EmployeeRecord[] = [];
    let probationCount = 0;
    let noticeCount = 0;
    let inactiveCount = 0;

    for (const emp of allEmployees) {
      if (excludeInactive && emp.isInactive) {
        inactiveCount += 1;
        continue;
      }
      if (excludeNoticePeriod && emp.isNoticePeriod) {
        noticeCount += 1;
        continue;
      }
      if (excludeProbation && emp.isProbation) {
        probationCount += 1;
        continue;
      }
      eligible.push(emp);
    }

    return {
      eligibleEmployees: eligible,
      excludedBreakdown: {
        totalExcluded: probationCount + noticeCount + inactiveCount,
        probationCount,
        noticeCount,
        inactiveCount,
      },
    };
  }, [allEmployees, excludeInactive, excludeNoticePeriod, excludeProbation]);

  const basePct = Math.max(0, Math.min(500, Number(basePctInput) || 0));
  const budgetCap = Math.max(0, Number(budgetCapInput.replace(/[^0-9.]/g, '')) || 0);
  const effectiveTaxRate = deductTax ? Math.max(0, Math.min(60, Number(taxRateInput) || 0)) : 0;

  const computedItems = useMemo(() => {
    const typeLabel = RUN_TYPE_OPTIONS.find((o) => o.key === runType)?.label ?? 'Off-Cycle Bonus';
    return eligibleEmployees.map((emp) => {
      const mult = Math.max(0, Number(gradeMultipliers[emp.grade]) || 1);
      let grossAmount = 0;

      if (mode === 'same_pct') {
        grossAmount = Math.round((emp.monthlySalary * basePct) / 100);
      } else if (mode === 'by_grade') {
        grossAmount = Math.round((emp.monthlySalary * basePct * mult) / 100);
      } else {
        const customRaw = customAmounts[emp.id];
        grossAmount =
          customRaw !== undefined && customRaw !== ''
            ? Math.max(0, Math.round(Number(customRaw.replace(/[^0-9.]/g, '')) || 0))
            : Math.round((emp.monthlySalary * basePct) / 100);
      }

      const taxAmount = Math.round((grossAmount * effectiveTaxRate) / 100);
      const netAmount = Math.max(0, grossAmount - taxAmount);

      return {
        employee: emp,
        grossAmount,
        taxAmount,
        netAmount,
        label: title.trim() || typeLabel,
      };
    });
  }, [basePct, customAmounts, effectiveTaxRate, eligibleEmployees, gradeMultipliers, mode, runType, title]);

  const gradeStats = useMemo(() => {
    const map: Record<GradeKey, { count: number; totalGross: number }> = {
      G1: { count: 0, totalGross: 0 },
      G2: { count: 0, totalGross: 0 },
      G3: { count: 0, totalGross: 0 },
      G4: { count: 0, totalGross: 0 },
    };
    for (const item of computedItems) {
      map[item.employee.grade].count += 1;
      map[item.employee.grade].totalGross += item.grossAmount;
    }
    return map;
  }, [computedItems]);

  const totals = useMemo(() => {
    const totalGross = computedItems.reduce((s, i) => s + i.grossAmount, 0);
    const totalTax = computedItems.reduce((s, i) => s + i.taxAmount, 0);
    const totalNet = computedItems.reduce((s, i) => s + i.netAmount, 0);
    const avgPayout = computedItems.length > 0 ? totalNet / computedItems.length : 0;
    const utilizationPct = budgetCap > 0 ? (totalGross / budgetCap) * 100 : 0;
    const remainingBudget = budgetCap - totalGross;
    return { totalGross, totalTax, totalNet, avgPayout, utilizationPct, remainingBudget };
  }, [budgetCap, computedItems]);

  const createMutation = useMutation({
    mutationFn: () => {
      const dateParts = payDate.split('-').map(Number);
      const periodYear = dateParts[0] || currentYear;
      const periodMonth = dateParts[1] || new Date().getMonth() + 1;
      const parsedMultipliers: Record<GradeKey, number> = {
        G1: Number(gradeMultipliers.G1) || 1.0,
        G2: Number(gradeMultipliers.G2) || 1.25,
        G3: Number(gradeMultipliers.G3) || 1.5,
        G4: Number(gradeMultipliers.G4) || 2.0,
      };

      const payableItems = computedItems
        .filter((i) => i.grossAmount > 0)
        .map((i) => ({
          employeeId: i.employee.id,
          grossAmount: i.grossAmount,
          label: i.label,
          deductTax,
          taxRatePct: effectiveTaxRate,
        }));

      return paydeskApi.createOffCycleRun({
        periodMonth,
        periodYear,
        runType,
        notes: title.trim() || `Off-cycle ${runType} run`,
        payDate,
        budgetCap,
        mode,
        gradeMultipliers: parsedMultipliers,
        items: payableItems,
      });
    },
    onSuccess: async (res) => {
      const newId = asStr(res.id);
      setCreatedRunId(newId || null);
      setCreateBtnState('success');
      if (createTimerRef.current) clearTimeout(createTimerRef.current);
      createTimerRef.current = setTimeout(() => setCreateBtnState('idle'), 2400);
      setNotice({
        tone: 'success',
        text: `Off-cycle run "${title.trim()}" created for ${computedItems.filter((i) => i.grossAmount > 0).length} employee(s) totaling ${formatCurrency(totals.totalNet, currency)} net.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['paydesk-ytd-runs'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-hr-runs'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-payroll-home'] }),
      ]);
    },
    onError: (err: unknown) => {
      setCreateBtnState('error');
      if (createTimerRef.current) clearTimeout(createTimerRef.current);
      createTimerRef.current = setTimeout(() => setCreateBtnState('idle'), 2200);
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to create off-cycle run.',
      });
    },
  });

  const handleSelectRunType = (next: OffCycleRunType) => {
    setRunType(next);
    if (!titleEdited) {
      const spec = RUN_TYPE_OPTIONS.find((o) => o.key === next);
      if (spec) setTitle(`FY ${currentYear} ${spec.defaultTitle}`);
    }
  };

  const adjustMultiplier = (grade: GradeKey, delta: number) => {
    setGradeMultipliers((prev) => {
      const cur = Number(prev[grade]) || 1;
      const next = Math.max(0.25, Math.min(5, Math.round((cur + delta) * 100) / 100));
      return { ...prev, [grade]: next.toFixed(2).replace(/\.00$/, '.0') };
    });
  };

  const budgetTone =
    budgetCap <= 0
      ? 'primary'
      : totals.utilizationPct > 100
        ? 'danger'
        : totals.utilizationPct >= 85
          ? 'amber'
          : 'success';

  const payableCount = computedItems.filter((i) => i.grossAmount > 0).length;

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Off-Cycle Run', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={employeesQuery.isRefetching}
            onRefresh={() => void employeesQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={lastNoticeRef.current.tone}
              title={
                lastNoticeRef.current.tone === 'success'
                  ? 'Off-Cycle Run Ready'
                  : 'Creation Notice'
              }
              message={lastNoticeRef.current.text}
              actionLabel={createdRunId ? 'Open Run Review' : undefined}
              onActionPress={
                createdRunId
                  ? () => router.push(`/hr/payroll/runs/${createdRunId}` as Href)
                  : undefined
              }
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={employeesQuery.isLoading} skeleton={<PayrollSkeleton />}>
          {employeesQuery.isError ? (
            <ErrorState
              message="Unable to load employee roster for off-cycle payroll."
              onRetry={() => void employeesQuery.refetch()}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Run Type Selector */}
              <StaggerReveal index={0}>
                <PaydeskSectionCard
                  title="Off-Cycle Type"
                  subtitle="Select bonus, arrears, or special one-time payout category"
                  icon="gift"
                >
                  <View style={styles.typeGrid}>
                    {RUN_TYPE_OPTIONS.map((opt) => {
                      const selected = runType === opt.key;
                      return (
                        <SpringPressable
                          key={opt.key}
                          haptic
                          pressScale={0.96}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          accessibilityLabel={opt.label}
                          onPress={() => handleSelectRunType(opt.key)}
                          style={[
                            styles.typeChip,
                            {
                              backgroundColor: selected ? theme.bgBrandSoft : theme.bgCanvas,
                              borderColor: selected ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppSymbol
                            name={opt.icon}
                            size={15}
                            color={selected ? theme.brandPrimary : theme.textSecondary}
                            weight="semibold"
                            filled={selected}
                          />
                          <AppText
                            variant="captionSemiBold"
                            color={selected ? theme.brandPrimary : theme.textPrimary}
                            numberOfLines={1}
                          >
                            {opt.label}
                          </AppText>
                        </SpringPressable>
                      );
                    })}
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Configuration Form */}
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="Run Details & Budget Cap"
                  subtitle="Define payout title, settlement date, and budget ceiling"
                  icon="slider.horizontal.3"
                >
                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textPrimary}>
                      Run Title
                    </AppText>
                    <TextInput
                      value={title}
                      onChangeText={(txt) => {
                        setTitleEdited(true);
                        setTitle(txt);
                      }}
                      placeholder="e.g. FY 2026 Year-End Bonus"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      autoCapitalize="words"
                      returnKeyType="next"
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.bgCanvas,
                          color: theme.textPrimary,
                          borderColor: theme.border,
                        },
                      ]}
                    />
                  </View>

                  <DatePickerField
                    label="Pay Date"
                    value={payDate}
                    onChange={setPayDate}
                    placeholder="Select settlement date"
                  />

                  <View style={styles.twoColRow}>
                    <View style={[styles.fieldGroup, styles.flex]}>
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                        Budget Cap ({currency})
                      </AppText>
                      <TextInput
                        value={budgetCapInput}
                        onChangeText={setBudgetCapInput}
                        placeholder="500000"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="numeric"
                        autoCapitalize="none"
                        returnKeyType="done"
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.bgCanvas,
                            color: theme.textPrimary,
                            borderColor: theme.border,
                          },
                        ]}
                      />
                    </View>

                    <View style={[styles.fieldGroup, styles.taxCol]}>
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                        {statutory.incomeTaxShort} %
                      </AppText>
                      <TextInput
                        value={taxRateInput}
                        onChangeText={setTaxRateInput}
                        editable={deductTax}
                        placeholder="10"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="decimal-pad"
                        autoCapitalize="none"
                        returnKeyType="done"
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.bgCanvas,
                            color: deductTax ? theme.textPrimary : theme.textMuted,
                            borderColor: theme.border,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={[styles.inlineToggleBox, { borderColor: theme.borderSubtle }]}>
                    <PaydeskSettingRow
                      title={`Withhold ${statutory.incomeTaxShort} on Bonus`}
                      subtitle="Apply flat supplemental withholding tax rate to gross payout"
                      icon="percent"
                      iconTone={deductTax ? 'warning' : 'neutral'}
                      value={deductTax}
                      onValueChange={setDeductTax}
                      showSeparator={false}
                    />
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Live Bonus Budget HatchedBar Card */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Bonus Budget Envelope"
                  subtitle={
                    budgetCap > 0
                      ? `${totals.utilizationPct.toFixed(1)}% of ${formatCompactCurrency(budgetCap, currency)} cap utilized`
                      : 'Set a budget cap above to monitor utilization'
                  }
                  icon="wallet"
                  statusPill={{
                    label:
                      budgetCap <= 0
                        ? 'UNCAPPED'
                        : totals.utilizationPct > 100
                          ? 'OVER CAP'
                          : totals.utilizationPct >= 85
                            ? 'NEAR CAP'
                            : 'ON BUDGET',
                    tone:
                      budgetCap <= 0
                        ? 'neutral'
                        : totals.utilizationPct > 100
                          ? 'blocked'
                          : totals.utilizationPct >= 85
                            ? 'warning'
                            : 'ready',
                  }}
                >
                  <View style={styles.budgetHeader}>
                    <View>
                      <AppText variant="caption" color={theme.textSecondary}>
                        Projected Gross
                      </AppText>
                      <RollingNumber
                        formatted={formatCurrency(totals.totalGross, currency)}
                        variant="h2"
                        color={theme.textPrimary}
                      />
                    </View>
                    <View style={styles.alignEnd}>
                      <AppText variant="caption" color={theme.textSecondary}>
                        {totals.remainingBudget >= 0 ? 'Remaining Headroom' : 'Over Budget'}
                      </AppText>
                      <RollingNumber
                        formatted={formatCurrency(Math.abs(totals.remainingBudget), currency)}
                        variant="bodySemiBold"
                        color={totals.remainingBudget >= 0 ? theme.success : theme.danger}
                      />
                    </View>
                  </View>

                  <HatchedBar
                    value={budgetCap > 0 ? Math.min(totals.totalGross, budgetCap) : 0}
                    max={Math.max(budgetCap, 1)}
                    tone={budgetTone}
                    height={12}
                    accessibilityLabel={`Bonus budget utilization ${Math.round(totals.utilizationPct)} percent`}
                  />

                  <MotionPresence visible={budgetCap > 0 && totals.utilizationPct > 100}>
                    <ExplainabilityNote
                      tone="warning"
                      title="Exceeds Approved Budget Cap"
                      message={`Lower base % or grade multipliers by ${formatCompactCurrency(Math.abs(totals.remainingBudget), currency)}, or raise the budget cap before approval.`}
                    />
                  </MotionPresence>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Distribution Mode + Multipliers */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Payout Formula & Multipliers"
                  subtitle="Choose flat %, grade-weighted multipliers, or custom overrides"
                  icon="chart.bar"
                >
                  <MorphSegmentedControl<DistributionMode>
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: 'same_pct', label: 'Same %' },
                      { value: 'by_grade', label: 'By Grade' },
                      { value: 'custom', label: 'Custom' },
                    ]}
                  />

                  <View style={styles.fieldGroup}>
                    <View style={styles.rowBetween}>
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                        Base Bonus (% of Monthly Pay)
                      </AppText>
                      <RollingNumber
                        formatted={`${basePct}%`}
                        variant="captionSemiBold"
                        color={theme.accentInfo}
                      />
                    </View>
                    <View style={styles.presetRow}>
                      {BASE_PCT_PRESETS.map((pct) => {
                        const active = basePct === pct;
                        return (
                          <SpringPressable
                            key={pct}
                            haptic
                            pressScale={0.94}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => setBasePctInput(String(pct))}
                            style={[
                              styles.presetChip,
                              {
                                backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                                borderColor: active ? theme.brandPrimary : theme.border,
                              },
                            ]}
                          >
                            <AppText
                              variant="micro"
                              color={active ? theme.textOnBrand : theme.textPrimary}
                              tabular
                            >
                              {pct}%
                            </AppText>
                          </SpringPressable>
                        );
                      })}
                      <TextInput
                        value={basePctInput}
                        onChangeText={setBasePctInput}
                        placeholder="%"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="numeric"
                        autoCapitalize="none"
                        returnKeyType="done"
                        style={[
                          styles.compactInput,
                          {
                            backgroundColor: theme.bgCanvas,
                            color: theme.textPrimary,
                            borderColor: theme.border,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <MotionPresence visible={mode === 'by_grade'}>
                    <MotionLayoutView
                      style={[styles.gradeListBox, { borderColor: theme.borderSubtle }]}
                    >
                      {GRADE_SPECS.map((spec, idx) => {
                        const stat = gradeStats[spec.key];
                        const multVal = gradeMultipliers[spec.key];
                        return (
                          <View key={spec.key}>
                            {idx > 0 ? (
                              <View
                                style={[
                                  styles.innerDivider,
                                  { backgroundColor: theme.borderSubtle },
                                ]}
                              />
                            ) : null}
                            <View style={styles.gradeRow}>
                              <View style={styles.gradeTextCol}>
                                <AppText variant="bodySemiBold" color={theme.textPrimary}>
                                  {spec.label}
                                </AppText>
                                <AppText variant="caption" color={theme.textSecondary} tabular>
                                  {stat.count} staff ·{' '}
                                  {formatCompactCurrency(stat.totalGross, currency)}
                                </AppText>
                              </View>

                              <View style={styles.stepperGroup}>
                                <SpringPressable
                                  haptic
                                  pressScale={0.9}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Decrease ${spec.key} multiplier`}
                                  onPress={() => adjustMultiplier(spec.key, -0.25)}
                                  style={[
                                    styles.stepBtn,
                                    {
                                      backgroundColor: theme.bgSurfaceAlt,
                                      borderColor: theme.border,
                                    },
                                  ]}
                                >
                                  <AppText variant="bodySemiBold" color={theme.textPrimary}>
                                    −
                                  </AppText>
                                </SpringPressable>
                                <TextInput
                                  value={multVal}
                                  onChangeText={(txt) =>
                                    setGradeMultipliers((prev) => ({ ...prev, [spec.key]: txt }))
                                  }
                                  keyboardType="decimal-pad"
                                  autoComplete="off"
                                  textContentType="none"
                                  autoCapitalize="none"
                                  returnKeyType="done"
                                  style={[
                                    styles.multInput,
                                    {
                                      backgroundColor: theme.bgCanvas,
                                      color: theme.textPrimary,
                                      borderColor: theme.border,
                                    },
                                  ]}
                                />
                                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                                  ×
                                </AppText>
                                <SpringPressable
                                  haptic
                                  pressScale={0.9}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Increase ${spec.key} multiplier`}
                                  onPress={() => adjustMultiplier(spec.key, 0.25)}
                                  style={[
                                    styles.stepBtn,
                                    {
                                      backgroundColor: theme.bgSurfaceAlt,
                                      borderColor: theme.border,
                                    },
                                  ]}
                                >
                                  <AppText variant="bodySemiBold" color={theme.textPrimary}>
                                    +
                                  </AppText>
                                </SpringPressable>
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </MotionLayoutView>
                  </MotionPresence>

                  <MotionPresence visible={mode === 'custom'}>
                    {computedItems.length === 0 ? (
                      <EmptyState
                        compact
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                        illustration="teams"
                        title="No Eligible Employees"
                        message="Adjust exclusion filters below to include employees in this off-cycle run."
                      />
                    ) : (
                      <MotionLayoutView
                        style={[styles.gradeListBox, { borderColor: theme.borderSubtle }]}
                      >
                        {computedItems.slice(0, 15).map((item, idx) => (
                          <View key={item.employee.id}>
                            {idx > 0 ? (
                              <View
                                style={[
                                  styles.innerDivider,
                                  { backgroundColor: theme.borderSubtle },
                                ]}
                              />
                            ) : null}
                            <View style={styles.gradeRow}>
                              <View style={styles.gradeTextCol}>
                                <AppText
                                  variant="bodySemiBold"
                                  color={theme.textPrimary}
                                  numberOfLines={1}
                                >
                                  {item.employee.name}
                                </AppText>
                                <AppText
                                  variant="caption"
                                  color={theme.textSecondary}
                                  numberOfLines={1}
                                >
                                  {item.employee.grade} · {item.employee.department}
                                </AppText>
                              </View>
                              <TextInput
                                value={
                                  customAmounts[item.employee.id] ?? String(item.grossAmount)
                                }
                                onChangeText={(txt) =>
                                  setCustomAmounts((prev) => ({
                                    ...prev,
                                    [item.employee.id]: txt,
                                  }))
                                }
                                keyboardType="numeric"
                                autoComplete="off"
                                textContentType="none"
                                autoCapitalize="none"
                                returnKeyType="done"
                                style={[
                                  styles.customAmtInput,
                                  {
                                    backgroundColor: theme.bgCanvas,
                                    color: theme.textPrimary,
                                    borderColor: theme.border,
                                  },
                                ]}
                              />
                            </View>
                          </View>
                        ))}
                        {computedItems.length > 15 ? (
                          <View style={styles.moreFooter}>
                            <AppText variant="caption" color={theme.textMuted}>
                              +{computedItems.length - 15} additional eligible employees receive
                              base {basePct}% formula
                            </AppText>
                          </View>
                        ) : null}
                      </MotionLayoutView>
                    )}
                  </MotionPresence>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Exclusions Summary */}
              <StaggerReveal index={4}>
                <PaydeskSectionCard
                  title="Eligibility & Exclusions"
                  subtitle={`${eligibleEmployees.length} eligible · ${excludedBreakdown.totalExcluded} excluded out of ${allEmployees.length} staff`}
                  icon="person.check"
                  statusPill={{
                    label: `${eligibleEmployees.length} ELIGIBLE`,
                    tone: eligibleEmployees.length > 0 ? 'ready' : 'warning',
                  }}
                  noPadding
                >
                  <PaydeskSettingRow
                    title="Exclude Probation (< 90 days)"
                    subtitle={`${excludedBreakdown.probationCount} employee${excludedBreakdown.probationCount === 1 ? '' : 's'} filtered out`}
                    icon="clock"
                    iconTone="warning"
                    value={excludeProbation}
                    onValueChange={setExcludeProbation}
                  />
                  <PaydeskSettingRow
                    title="Exclude Notice Period"
                    subtitle={`${excludedBreakdown.noticeCount} employee${excludedBreakdown.noticeCount === 1 ? '' : 's'} serving exit notice`}
                    icon="calendar.badge.minus"
                    iconTone="warning"
                    value={excludeNoticePeriod}
                    onValueChange={setExcludeNoticePeriod}
                  />
                  <PaydeskSettingRow
                    title="Exclude Inactive / Exited Staff"
                    subtitle={`${excludedBreakdown.inactiveCount} inactive record${excludedBreakdown.inactiveCount === 1 ? '' : 's'} skipped`}
                    icon="nosign"
                    iconTone="neutral"
                    value={excludeInactive}
                    onValueChange={setExcludeInactive}
                    showSeparator={false}
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Bonus Tax & Net Summary */}
              <StaggerReveal index={5}>
                <PaydeskSectionCard
                  title="Bonus Tax & Net Summary"
                  subtitle={`Supplemental ${statutory.incomeTaxShort} at ${effectiveTaxRate}% · Pay Date ${payDate}`}
                  icon="receipt"
                  noPadding
                >
                  <View style={styles.summaryKpiWrap}>
                    <PaydeskKpiTile
                      label="Gross Bonus"
                      value={formatCompactCurrency(totals.totalGross, currency)}
                      subtitle={`${payableCount} recipients`}
                      icon="banknote"
                      iconTone="pending"
                    />
                    <PaydeskKpiTile
                      label="Net Payout"
                      value={formatCompactCurrency(totals.totalNet, currency)}
                      subtitle={`Avg ${formatCompactCurrency(totals.avgPayout, currency)}`}
                      icon="checkmark.circle"
                      iconTone="ready"
                    />
                  </View>

                  <PaydeskDetailRow
                    title="Total Gross Payout"
                    icon="banknote"
                    iconTone="pending"
                    value={formatCurrency(totals.totalGross, currency)}
                  />
                  <PaydeskDetailRow
                    title={`${statutory.incomeTaxShort} Withholding (${effectiveTaxRate}%)`}
                    icon="percent"
                    iconTone="warning"
                    value={formatCurrency(totals.totalTax, currency)}
                    valueTone="warning"
                  />
                  <PaydeskDetailRow
                    title="Estimated Net Disbursement"
                    icon="checkmark.circle"
                    iconTone="ready"
                    value={formatCurrency(totals.totalNet, currency)}
                    valueTone="ready"
                    statusPill={{ label: `${payableCount} STAFF`, tone: 'ready' }}
                    showSeparator={false}
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              <StaggerReveal index={6}>
                <MorphActionButton
                  state={createBtnState}
                  idleLabel="Create Off-Cycle Run"
                  loadingLabel="Creating Off-Cycle Run…"
                  successLabel="Off-Cycle Run Created"
                  errorLabel="Retry Off-Cycle Run"
                  icon="gift"
                  disabled={payableCount === 0 || !title.trim()}
                  onPress={() => {
                    setNotice(null);
                    setCreatedRunId(null);
                    setCreateBtnState('loading');
                    createMutation.mutate();
                  }}
                />
              </StaggerReveal>
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    padding: Spacing.lg,
    paddingBottom: 42,
    gap: Spacing.md,
  },
  contentStack: {
    gap: Spacing.md,
  },
  flex: {
    flex: 1,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    minWidth: '47%',
    flexGrow: 1,
  },
  fieldGroup: {
    gap: 6,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  taxCol: {
    width: 104,
  },
  input: {
    minHeight: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontFamily: FontFamily.regular,
    fontSize: 15,
  },
  inlineToggleBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  budgetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  alignEnd: {
    alignItems: 'flex-end',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  compactInput: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    fontFamily: FontFamily.regular,
    fontSize: 14,
    textAlign: 'right',
  },
  gradeListBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  innerDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  gradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  gradeTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  multInput: {
    width: 54,
    height: 32,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    fontFamily: FontFamily.semiBold,
    fontSize: 14,
    textAlign: 'center',
  },
  customAmtInput: {
    width: 108,
    height: 36,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    fontFamily: FontFamily.regular,
    fontSize: 14,
    textAlign: 'right',
  },
  moreFooter: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryKpiWrap: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 6,
  },
});
