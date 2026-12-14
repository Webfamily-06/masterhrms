import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
  type PaydeskStatusTone,
  PayRunStagePillBar,
  type PayRunStageKey,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import type { PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type VariableInputType = 'bonus' | 'commission' | 'allowance' | 'deduction';

interface VariableInputRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  inputType: string;
  label: string;
  amount: number;
  currency: string;
  status: string;
  warningMessage: string | null;
  sourceFile: string | null;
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

const INPUT_TYPE_OPTIONS: Array<{ value: VariableInputType; label: string }> = [
  { value: 'bonus', label: 'Bonus' },
  { value: 'commission', label: 'Comm.' },
  { value: 'allowance', label: 'Allow.' },
  { value: 'deduction', label: 'Deduct' },
];

function decodeBase64DataUrl(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return '';
  const payload = dataUrl.slice(commaIdx + 1);
  if (typeof globalThis.atob === 'function') {
    try {
      return globalThis.atob(payload);
    } catch {
      return '';
    }
  }
  return '';
}

function parseVariableCsv(
  rawText: string
): Array<{ employeeCode: string; inputType: string; label: string; amount: number }> {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const firstCols = lines[0].split(',').map((c) => c.trim().toLowerCase().replace(/^"|"$/g, ''));
  const hasHeader =
    firstCols.some((c) => c.includes('employee') || c.includes('code') || c.includes('amount'));
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const codeIdx = hasHeader
    ? Math.max(
        0,
        firstCols.findIndex((c) => c.includes('code') || c.includes('emp') || c.includes('email'))
      )
    : 0;
  const typeIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('type') || c.includes('category'))
    : 1;
  const labelIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('label') || c.includes('desc') || c.includes('note'))
    : 2;
  const amountIdx = hasHeader
    ? firstCols.findIndex((c) => c.includes('amount') || c.includes('value') || c.includes('pay'))
    : 3;

  const rows: Array<{ employeeCode: string; inputType: string; label: string; amount: number }> = [];

  for (const line of dataLines) {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 2) continue;
    const employeeCode = cols[codeIdx] || cols[0] || '';
    const resolvedAmtCol = amountIdx >= 0 && cols[amountIdx] !== undefined ? cols[amountIdx] : cols[cols.length - 1];
    const amount = Number(String(resolvedAmtCol || '').replace(/[^0-9.-]/g, ''));
    if (!employeeCode || !Number.isFinite(amount)) continue;

    const rawType = (typeIdx >= 0 ? cols[typeIdx] : 'bonus')?.toLowerCase() || 'bonus';
    const inputType = ['bonus', 'commission', 'allowance', 'deduction'].includes(rawType)
      ? rawType
      : 'bonus';
    const label = (labelIdx >= 0 ? cols[labelIdx] : '') || `${inputType.charAt(0).toUpperCase()}${inputType.slice(1)} Import`;

    rows.push({ employeeCode, inputType, label, amount });
  }

  return rows;
}

function inputStatusPill(status: string): { label: string; tone: PaydeskStatusTone } {
  const s = status.toLowerCase();
  if (s === 'locked') return { label: 'LOCKED', tone: 'pending' };
  if (s === 'validated') return { label: 'VALIDATED', tone: 'ready' };
  if (s === 'flagged') return { label: 'FLAGGED', tone: 'warning' };
  return { label: s.toUpperCase() || 'PENDING', tone: 'neutral' };
}

export default function VariableInputsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const now = new Date();
  const [periodMonth, setPeriodMonth] = useState<number>(now.getMonth() + 1);
  const [periodYear, setPeriodYear] = useState<number>(now.getFullYear());
  const [filterKey, setFilterKey] = useState<'all' | VariableInputType | 'flagged'>('all');

  const [uploadedFile, setUploadedFile] = useState<PickedProofAttachment | null>(null);
  const [employeeRef, setEmployeeRef] = useState('');
  const [inputType, setInputType] = useState<VariableInputType>('bonus');
  const [amountText, setAmountText] = useState('');
  const [labelText, setLabelText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const lastFormErrorRef = useRef(formError);
  if (formError) lastFormErrorRef.current = formError;

  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );
  const lastNoticeRef = useRef(notice);
  if (notice) lastNoticeRef.current = notice;

  const [lastDeleted, setLastDeleted] = useState<VariableInputRecord | null>(null);
  const [createBtnState, setCreateBtnState] = useState<MorphButtonState>('idle');
  const [lockBtnState, setLockBtnState] = useState<MorphButtonState>('idle');
  const manualCreateRef = useRef(false);
  const createTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (createTimerRef.current) clearTimeout(createTimerRef.current);
      if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
    },
    []
  );

  const inputsQuery = useQuery({
    queryKey: ['paydesk-variable-inputs', periodMonth, periodYear],
    queryFn: () => paydeskApi.getVariableInputs({ month: periodMonth, year: periodYear }),
    staleTime: 15_000,
  });

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['paydesk-variable-inputs'] });
    await queryClient.invalidateQueries({ queryKey: ['paydesk-payroll-home'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => paydeskApi.createVariableInput(payload),
    onSuccess: async (res) => {
      if (manualCreateRef.current) {
        manualCreateRef.current = false;
        setCreateBtnState('success');
        if (createTimerRef.current) clearTimeout(createTimerRef.current);
        createTimerRef.current = setTimeout(() => setCreateBtnState('idle'), 2000);
      } else {
        notifySuccess();
      }
      const st = asStr(res.status, 'validated');
      const warn = asStr(res.warningMessage);
      setEmployeeRef('');
      setAmountText('');
      setLabelText('');
      setFormError(null);
      setLastDeleted(null);
      setNotice({
        tone: st === 'flagged' ? 'warning' : 'success',
        text:
          st === 'flagged' && warn
            ? `Entry added with warning: ${warn}`
            : 'Variable pay input added and validated.',
      });
      await invalidateAll();
    },
    onError: (err: unknown) => {
      if (manualCreateRef.current) {
        manualCreateRef.current = false;
        setCreateBtnState('error');
        if (createTimerRef.current) clearTimeout(createTimerRef.current);
        createTimerRef.current = setTimeout(() => setCreateBtnState('idle'), 2200);
      } else {
        notifyError();
      }
      setFormError(err instanceof Error ? err.message : 'Unable to add variable input.');
    },
  });

  const importMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => paydeskApi.importVariableInputs(payload),
    onSuccess: async (res) => {
      notifySuccess();
      const imported = asNum(res.importedCount, 0);
      const flagged = asNum(res.flaggedCount, 0);
      setNotice({
        tone: flagged > 0 ? 'warning' : 'success',
        text: `Imported ${imported} row${imported === 1 ? '' : 's'}${flagged > 0 ? ` (${flagged} flagged for review)` : ' — all validated'}.`,
      });
      await invalidateAll();
    },
    onError: (err: unknown) => {
      notifyError();
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to import CSV rows.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (item: VariableInputRecord) =>
      paydeskApi.deleteVariableInput(item.id).then(() => item),
    onSuccess: async (deletedItem) => {
      notifySuccess();
      setLastDeleted(deletedItem);
      setNotice({
        tone: 'success',
        text: `Removed "${deletedItem.label}" for ${deletedItem.employeeName}.`,
      });
      await invalidateAll();
    },
    onError: (err: unknown) => {
      notifyError();
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to remove variable input.',
      });
    },
  });

  const lockMutation = useMutation({
    mutationFn: () =>
      paydeskApi.lockVariableInputs({
        periodMonth,
        periodYear,
      }),
    onSuccess: async (res) => {
      setLockBtnState('success');
      if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
      lockTimerRef.current = setTimeout(() => setLockBtnState('idle'), 2200);
      const locked = asNum(res.lockedCount, 0);
      setLastDeleted(null);
      setNotice({
        tone: 'success',
        text:
          locked > 0
            ? `Locked ${locked} variable input${locked === 1 ? '' : 's'} for ${MONTH_NAMES[periodMonth - 1]} ${periodYear}.`
            : 'All eligible variable inputs are already locked for this cycle.',
      });
      await invalidateAll();
    },
    onError: (err: unknown) => {
      setLockBtnState('error');
      if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
      lockTimerRef.current = setTimeout(() => setLockBtnState('idle'), 2200);
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to lock variable inputs.',
      });
    },
  });

  const data = (inputsQuery.data || {}) as Record<string, unknown>;
  const summary = (data.summary as Record<string, unknown> | undefined) || {};

  const items = useMemo<VariableInputRecord[]>(() => {
    const raw = Array.isArray(data.items) ? (data.items as Array<Record<string, unknown>>) : [];
    return raw.map((row, idx) => ({
      id: asStr(row.id, String(idx)),
      employeeId: asStr(row.employeeId),
      employeeCode: asStr(row.employeeCode, '—'),
      employeeName: asStr(row.employeeName, asStr(row.employeeCode, 'Employee')),
      departmentName: asStr(row.departmentName, 'General'),
      inputType: asStr(row.inputType, 'bonus').toLowerCase(),
      label: asStr(row.label, 'Variable Adjustment'),
      amount: asNum(row.amount, 0),
      currency: asStr(row.currency, 'INR'),
      status: asStr(row.status, 'validated').toLowerCase(),
      warningMessage: asStr(row.warningMessage) || null,
      sourceFile: asStr(row.sourceFile) || null,
    }));
  }, [data.items]);

  const currency = items[0]?.currency || 'INR';
  const totalEarnings = asNum(summary.totalEarnings, 0);
  const totalDeductions = asNum(summary.totalDeductions, 0);
  const netImpact = asNum(summary.netImpact, totalEarnings - totalDeductions);
  const momDeltaPct = asNum(summary.momDeltaPct, 0);
  const totalCount = asNum(summary.totalCount, items.length);
  const validatedCount = asNum(summary.validatedCount, 0);
  const flaggedCount = asNum(summary.flaggedCount, 0);
  const lockedCount = asNum(summary.lockedCount, 0);

  const filteredItems = useMemo(() => {
    if (filterKey === 'all') return items;
    if (filterKey === 'flagged') return items.filter((i) => i.status === 'flagged');
    return items.filter((i) => i.inputType === filterKey);
  }, [filterKey, items]);

  const shiftPeriod = (delta: -1 | 1) => {
    let nextMonth = periodMonth + delta;
    let nextYear = periodYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    setPeriodMonth(nextMonth);
    setPeriodYear(nextYear);
    setNotice(null);
    setLastDeleted(null);
  };

  const handleSelectStage = (stage: PayRunStageKey) => {
    const routes: Record<PayRunStageKey, string> = {
      prepare: '/hr/payroll',
      inputs: '/hr/payroll/variable-inputs',
      review: '/hr/payroll/runs',
      pay: '/hr/payroll/disbursements',
      payslips: '/hr/payroll/payslips',
    };
    if (stage === 'inputs') return;
    router.push(routes[stage] as Href);
  };

  const handleImportFile = async (file: PickedProofAttachment) => {
    setUploadedFile(file);
    setNotice(null);

    let csvText = '';
    if (Platform.OS !== 'web' && file.uri && /\.csv$/i.test(file.name)) {
      try {
        csvText = await FileSystem.readAsStringAsync(file.uri, { encoding: 'utf8' as never });
      } catch {
        csvText = '';
      }
    }
    if (!csvText && file.dataUrl.startsWith('data:')) {
      csvText = decodeBase64DataUrl(file.dataUrl);
    }

    const parsedRows = csvText ? parseVariableCsv(csvText) : [];
    if (parsedRows.length === 0) {
      setNotice({
        tone: 'warning',
        text: `Attached "${file.name}". Use CSV columns (employeeCode, type, label, amount) for instant bulk import, or add rows below.`,
      });
      return;
    }

    await importMutation.mutateAsync({
      periodMonth,
      periodYear,
      sourceFile: file.name,
      rows: parsedRows,
    });
  };

  const handleAddInput = () => {
    const cleanRef = employeeRef.trim();
    const numericAmount = Number(amountText.replace(/[^0-9.]/g, ''));
    const cleanLabel = labelText.trim();

    if (!cleanRef) {
      notifyError();
      setFormError('Enter an employee code or name.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      notifyError();
      setFormError('Enter a valid amount greater than 0.');
      return;
    }

    setFormError(null);
    manualCreateRef.current = true;
    setCreateBtnState('loading');
    createMutation.mutate({
      periodMonth,
      periodYear,
      employeeCode: cleanRef,
      inputType,
      amount: numericAmount,
      label: cleanLabel || `${inputType.charAt(0).toUpperCase()}${inputType.slice(1)} Adjustment`,
      currency,
    });
  };

  const handleUndoDelete = () => {
    if (!lastDeleted) return;
    impactLight();
    const restore = lastDeleted;
    setLastDeleted(null);
    manualCreateRef.current = false;
    createMutation.mutate({
      periodMonth,
      periodYear,
      employeeId: restore.employeeId && !restore.employeeId.startsWith('UNMATCHED') ? restore.employeeId : undefined,
      employeeCode: restore.employeeCode !== '—' ? restore.employeeCode : undefined,
      inputType: restore.inputType,
      amount: restore.amount,
      label: restore.label,
      currency: restore.currency,
    });
  };

  const unlockableCount = items.filter((i) => i.status !== 'locked' && i.status !== 'flagged').length;

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Variable Inputs', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={inputsQuery.isRefetching}
            onRefresh={() => void inputsQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {/* Pay Run Stage Pill Bar */}
        <StaggerReveal index={0}>
          <PayRunStagePillBar
            activeStage="inputs"
            completedStages={['prepare']}
            stages={[
              { key: 'prepare', label: 'Prepare' },
              {
                key: 'inputs',
                label: 'Inputs',
                countBadge: totalCount > 0 ? totalCount : undefined,
              },
              { key: 'review', label: 'Review' },
              { key: 'pay', label: 'Pay' },
              { key: 'payslips', label: 'Payslips' },
            ]}
            onSelectStage={handleSelectStage}
          />
        </StaggerReveal>

        {/* Period Switcher */}
        <StaggerReveal index={1}>
          <View
            style={[
              styles.periodBar,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <SpringPressable
              haptic
              pressScale={0.9}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => shiftPeriod(-1)}
              style={[styles.periodStepBtn, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <AppSymbol name="arrow.left" size={14} color={theme.textPrimary} weight="semibold" />
            </SpringPressable>

            <View style={styles.periodLabelCol}>
              <AppText variant="bodySemiBold" color={theme.textPrimary}>
                {MONTH_NAMES[periodMonth - 1]} {periodYear}
              </AppText>
              <AppText variant="micro" color={theme.textMuted}>
                Variable Pay Cycle
              </AppText>
            </View>

            <SpringPressable
              haptic
              pressScale={0.9}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => shiftPeriod(1)}
              style={[styles.periodStepBtn, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <AppSymbol
                name="chevron.right"
                size={14}
                color={theme.textPrimary}
                weight="semibold"
              />
            </SpringPressable>
          </View>
        </StaggerReveal>

        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={lastNoticeRef.current.tone}
              message={lastNoticeRef.current.text}
              actionLabel={lastDeleted ? 'Undo Remove' : undefined}
              onActionPress={lastDeleted ? handleUndoDelete : undefined}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={inputsQuery.isLoading} skeleton={<PayrollSkeleton />}>
          {inputsQuery.isError ? (
            <ErrorState
              message="Unable to load variable pay inputs."
              onRetry={() => void inputsQuery.refetch()}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Source Summary KPIs */}
              <StaggerReveal index={2}>
                <View style={styles.kpiGrid}>
                  <View style={styles.kpiRow}>
                    <PaydeskKpiTile
                      label="Total Earnings"
                      value={formatCompactCurrency(totalEarnings, currency)}
                      subtitle="Bonuses & allowances"
                      icon="chart.line.uptrend"
                      iconTone="ready"
                    />
                    <PaydeskKpiTile
                      label="Deductions"
                      value={formatCompactCurrency(totalDeductions, currency)}
                      subtitle="Recoveries & adjustments"
                      icon="chart.line.downtrend"
                      iconTone={totalDeductions > 0 ? 'warning' : 'neutral'}
                    />
                  </View>
                  <View style={styles.kpiRow}>
                    <PaydeskKpiTile
                      label="Net Impact"
                      value={formatCompactCurrency(netImpact, currency)}
                      deltaLabel={
                        momDeltaPct !== 0
                          ? `${momDeltaPct > 0 ? '+' : ''}${momDeltaPct}% MoM`
                          : undefined
                      }
                      deltaTone={
                        momDeltaPct > 0 ? 'positive' : momDeltaPct < 0 ? 'negative' : 'neutral'
                      }
                      icon="banknote"
                      iconTone="pending"
                    />
                    <PaydeskKpiTile
                      label="Validated"
                      value={`${validatedCount}/${totalCount}`}
                      subtitle={`${flaggedCount} flagged · ${lockedCount} locked`}
                      icon="shield.checkmark"
                      iconTone={flaggedCount > 0 ? 'warning' : 'ready'}
                      progress={
                        totalCount > 0 ? Math.round((validatedCount / totalCount) * 100) : 0
                      }
                      progressTone={flaggedCount > 0 ? 'amber' : 'success'}
                    />
                  </View>
                </View>
              </StaggerReveal>

              {/* CSV / Spreadsheet Import */}
              <StaggerReveal index={3}>
                <AnimatedMobileFileUpload
                  compact
                  title="Import bonus or commission CSV"
                  subtitle="Attach CSV or spreadsheet"
                  badgeLabel={importMutation.isPending ? 'Importing…' : 'CSV / Sheet'}
                  sources={['document', 'library']}
                  attachment={uploadedFile}
                  disabled={importMutation.isPending}
                  onAttach={handleImportFile}
                  onRemove={() => setUploadedFile(null)}
                />
              </StaggerReveal>

              {/* Quick Add Variable Input Form */}
              <StaggerReveal index={4}>
                <PaydeskSectionCard
                  title="Quick Add Variable Input"
                  subtitle="Add an individual bonus, commission, allowance, or deduction"
                  icon="plus.circle"
                >
                  <View style={styles.formField}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Employee Code or Name
                    </AppText>
                    <TextInput
                      value={employeeRef}
                      onChangeText={(t) => {
                        setEmployeeRef(t);
                        if (formError) setFormError(null);
                      }}
                      placeholder="e.g. EMP-001"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="name"
                      textContentType="name"
                      keyboardType="default"
                      autoCapitalize="characters"
                      returnKeyType="next"
                      style={[
                        styles.textInput,
                        {
                          backgroundColor: theme.bgSurfaceAlt,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.formField}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Adjustment Type
                    </AppText>
                    <MorphSegmentedControl<VariableInputType>
                      value={inputType}
                      onChange={setInputType}
                      options={INPUT_TYPE_OPTIONS}
                    />
                  </View>

                  <View style={styles.twoColRow}>
                    <View style={styles.flexCol}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Amount ({currency})
                      </AppText>
                      <TextInput
                        value={amountText}
                        onChangeText={(t) => {
                          setAmountText(t);
                          if (formError) setFormError(null);
                        }}
                        placeholder="15000"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="decimal-pad"
                        autoCapitalize="none"
                        returnKeyType="next"
                        style={[
                          styles.textInput,
                          {
                            backgroundColor: theme.bgSurfaceAlt,
                            borderColor: theme.border,
                            color: theme.textPrimary,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.flexCol}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Label / Reason
                      </AppText>
                      <TextInput
                        value={labelText}
                        onChangeText={setLabelText}
                        placeholder="Q4 Spot Bonus"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="default"
                        autoCapitalize="sentences"
                        returnKeyType="done"
                        onSubmitEditing={handleAddInput}
                        style={[
                          styles.textInput,
                          {
                            backgroundColor: theme.bgSurfaceAlt,
                            borderColor: theme.border,
                            color: theme.textPrimary,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <MotionPresence visible={Boolean(formError)}>
                    {lastFormErrorRef.current ? (
                      <AppText variant="caption" color={theme.danger}>
                        {lastFormErrorRef.current}
                      </AppText>
                    ) : null}
                  </MotionPresence>

                  <MorphActionButton
                    state={createBtnState}
                    idleLabel="Add Variable Input"
                    loadingLabel="Adding…"
                    successLabel="Input Added"
                    errorLabel="Retry Add"
                    icon="plus"
                    onPress={handleAddInput}
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Entries List */}
              <StaggerReveal index={5}>
                <PaydeskSectionCard
                  title={`Variable Inputs (${filteredItems.length})`}
                  subtitle="Tap trash icon to remove unlocked entries"
                  icon="list.bullet"
                  statusPill={
                    flaggedCount > 0
                      ? { label: `${flaggedCount} warnings`, tone: 'warning' }
                      : { label: 'Clean', tone: 'ready' }
                  }
                >
                  {/* Filter Pills */}
                  <View style={styles.filterWrap}>
                    {(
                      [
                        { key: 'all', label: 'All' },
                        { key: 'bonus', label: 'Bonus' },
                        { key: 'commission', label: 'Commission' },
                        { key: 'allowance', label: 'Allowance' },
                        { key: 'deduction', label: 'Deduction' },
                        { key: 'flagged', label: `Flagged (${flaggedCount})` },
                      ] as const
                    ).map((f) => {
                      const active = filterKey === f.key;
                      return (
                        <SpringPressable
                          key={f.key}
                          haptic
                          pressScale={0.94}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => setFilterKey(f.key)}
                          style={[
                            styles.filterChip,
                            {
                              backgroundColor: active ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                              borderColor: active ? theme.brandPrimary : theme.borderSubtle,
                            },
                          ]}
                        >
                          <AppText
                            variant="micro"
                            color={active ? theme.brandPrimary : theme.textSecondary}
                          >
                            {f.label}
                          </AppText>
                        </SpringPressable>
                      );
                    })}
                  </View>

                  {filteredItems.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="receipts"
                      title="No Variable Inputs"
                      message="Upload a CSV or add bonuses, commissions, allowances, and deductions above."
                    />
                  ) : (
                    <MotionLayoutView
                      style={[styles.entryGroup, { borderColor: theme.borderSubtle }]}
                    >
                      {filteredItems.map((item, idx) => {
                        const isDeduction =
                          item.inputType === 'deduction' ||
                          item.inputType === 'advance_recovery';
                        const isLocked = item.status === 'locked';
                        const pill = inputStatusPill(item.status);
                        const isLast = idx === filteredItems.length - 1;

                        return (
                          <View
                            key={item.id}
                            style={[
                              styles.entryRow,
                              !isLast
                                ? {
                                    borderBottomWidth: StyleSheet.hairlineWidth,
                                    borderBottomColor: theme.borderSubtle,
                                  }
                                : undefined,
                            ]}
                          >
                            <View style={styles.entryMainRow}>
                              <View style={styles.entryLeft}>
                                <AppText
                                  variant="bodySemiBold"
                                  color={theme.textPrimary}
                                  numberOfLines={1}
                                >
                                  {item.employeeName}
                                </AppText>
                                <AppText
                                  variant="caption"
                                  color={theme.textSecondary}
                                  numberOfLines={1}
                                >
                                  {item.employeeCode} · {item.inputType.toUpperCase()} ·{' '}
                                  {item.label}
                                </AppText>
                                <View style={styles.entryMetaRow}>
                                  <PaydeskStatusPill label={pill.label} tone={pill.tone} />
                                  {item.sourceFile ? (
                                    <AppText
                                      variant="micro"
                                      color={theme.textMuted}
                                      numberOfLines={1}
                                    >
                                      {item.sourceFile}
                                    </AppText>
                                  ) : null}
                                </View>
                              </View>

                              <View style={styles.entryRight}>
                                <AppText
                                  variant="bodySemiBold"
                                  color={isDeduction ? theme.danger : theme.success}
                                  tabular
                                >
                                  {isDeduction ? '-' : '+'}
                                  {formatCurrency(item.amount, item.currency)}
                                </AppText>

                                {!isLocked ? (
                                  <SpringPressable
                                    haptic
                                    pressScale={0.88}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Delete ${item.label} for ${item.employeeName}`}
                                    disabled={deleteMutation.isPending}
                                    onPress={() => deleteMutation.mutate(item)}
                                    style={[
                                      styles.deleteBtn,
                                      { backgroundColor: theme.bgDangerSoft },
                                    ]}
                                  >
                                    <AppSymbol
                                      name="trash"
                                      size={14}
                                      color={theme.danger}
                                      weight="semibold"
                                    />
                                  </SpringPressable>
                                ) : (
                                  <View
                                    style={[
                                      styles.deleteBtn,
                                      { backgroundColor: theme.bgSurfaceAlt },
                                    ]}
                                  >
                                    <AppSymbol
                                      name="lock"
                                      size={13}
                                      color={theme.textMuted}
                                      weight="semibold"
                                    />
                                  </View>
                                )}
                              </View>
                            </View>

                            {item.warningMessage ? (
                              <View
                                style={[
                                  styles.warningStrip,
                                  { backgroundColor: theme.bgWarningSoft },
                                ]}
                              >
                                <AppSymbol
                                  name="exclamationmark.triangle"
                                  size={13}
                                  color={theme.warning}
                                  filled
                                />
                                <AppText
                                  variant="micro"
                                  color={theme.warning}
                                  style={styles.flexCol}
                                >
                                  {item.warningMessage}
                                </AppText>
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </MotionLayoutView>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Lock Inputs Action Card */}
              <StaggerReveal index={6}>
                <PaydeskSectionCard
                  title="Lock Inputs for Payroll"
                  subtitle="Freeze validated adjustments before running payroll calculations"
                  icon="lock"
                >
                  {flaggedCount > 0 ? (
                    <ExplainabilityNote
                      tone="warning"
                      title={`${flaggedCount} flagged entr${flaggedCount === 1 ? 'y' : 'ies'} will remain unlocked`}
                      message="Resolve or remove flagged rows before finalizing your run. Validated entries will be locked immediately."
                    />
                  ) : (
                    <ExplainabilityNote
                      tone="info"
                      message={
                        unlockableCount > 0
                          ? `${unlockableCount} validated entr${unlockableCount === 1 ? 'y' : 'ies'} ready to lock into ${MONTH_NAMES[periodMonth - 1]} ${periodYear} payroll.`
                          : 'No pending unlocked entries remaining. You can proceed straight to Review.'
                      }
                    />
                  )}

                  <View style={styles.lockActionsRow}>
                    <MorphActionButton
                      state={lockBtnState}
                      idleLabel="Lock Inputs"
                      loadingLabel="Locking…"
                      successLabel="Inputs Locked"
                      errorLabel="Retry Lock"
                      icon="lock"
                      disabled={unlockableCount === 0}
                      onPress={() => {
                        setLockBtnState('loading');
                        lockMutation.mutate();
                      }}
                      style={styles.flexCol}
                    />
                    <AppButton
                      label="Review Run"
                      variant="outline"
                      icon={
                        <AppSymbol
                          name="arrow.right"
                          size={15}
                          color={theme.textPrimary}
                          weight="semibold"
                        />
                      }
                      onPress={() => {
                        impactLight();
                        router.push('/hr/payroll/runs' as Href);
                      }}
                      style={styles.flexCol}
                    />
                  </View>
                </PaydeskSectionCard>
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
    paddingBottom: 36,
    gap: Spacing.md,
  },
  contentStack: {
    gap: Spacing.md,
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
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodLabelCol: {
    alignItems: 'center',
    gap: 1,
  },
  kpiGrid: {
    gap: 10,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  formField: {
    gap: 6,
  },
  textInput: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.regular,
    fontSize: 14,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flexCol: {
    flex: 1,
    gap: 6,
  },
  filterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  entryGroup: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  entryRow: {
    padding: 12,
    gap: 8,
  },
  entryMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  entryLeft: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  entryMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  entryRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  lockActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
