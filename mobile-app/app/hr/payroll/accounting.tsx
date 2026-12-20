import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { AppText } from '@/components/ui/app-text';
import { ExcelFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MotionPresence,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';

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

interface GlMappingRow {
  componentKey: string;
  componentLabel: string;
  glAccountCode: string;
  glAccountName: string;
  entryType: 'debit' | 'credit';
  splitByCostCenter: boolean;
  isActive: boolean;
}

interface SyncLogItem {
  id: string;
  voucherRef: string;
  periodLabel: string;
  amount: number;
  status: string;
  syncedAt: string;
  linesCount?: number;
}

function formatRunPillLabel(run: Record<string, unknown>): string {
  const m = asNum(run.periodMonth ?? run.month, 0);
  const y = asNum(run.periodYear ?? run.year, 0);
  const base = m >= 1 && m <= 12 && y > 0 ? `${MONTH_SHORT[m - 1]} ${y}` : asStr(run.title, 'Run');
  const rt = asStr(run.runType, 'regular').toLowerCase();
  return rt !== 'regular' ? `${base} · Off` : base;
}

function extractMappingsList(raw: unknown): GlMappingRow[] {
  let arr: Array<Record<string, unknown>> = [];
  if (Array.isArray(raw)) {
    arr = raw as Array<Record<string, unknown>>;
  } else if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    if (Array.isArray(rec.mappings)) arr = rec.mappings as Array<Record<string, unknown>>;
    else if (Array.isArray(rec.items)) arr = rec.items as Array<Record<string, unknown>>;
    else if (Array.isArray(rec.rows)) arr = rec.rows as Array<Record<string, unknown>>;
  }
  return arr
    .map((m) => ({
      componentKey: asStr(m.componentKey, ''),
      componentLabel: asStr(m.componentLabel ?? m.glAccountName, 'Payroll Component'),
      glAccountCode: asStr(m.glAccountCode, '5010'),
      glAccountName: asStr(m.glAccountName ?? m.componentLabel, 'Ledger Account'),
      entryType: (asStr(m.entryType, 'debit').toLowerCase() === 'credit'
        ? 'credit'
        : 'debit') as 'debit' | 'credit',
      splitByCostCenter: m.splitByCostCenter !== false,
      isActive: m.isActive !== false,
    }))
    .filter((m) => Boolean(m.componentKey));
}

export default function AccountingGlSyncScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ runId?: string }>();
  const initialRunId = (Array.isArray(params.runId) ? params.runId[0] : params.runId) || '';

  const [selectedRunId, setSelectedRunId] = useState<string>(initialRunId);
  const [editedCodes, setEditedCodes] = useState<Record<string, string>>({});
  const [splitCostCenterOverride, setSplitCostCenterOverride] = useState<boolean | null>(null);
  const [autoCreateCoa, setAutoCreateCoa] = useState(true);
  const [autoDraftOnApproval, setAutoDraftOnApproval] = useState(true);
  const [lockDuplicatePost, setLockDuplicatePost] = useState(true);
  const [sessionSyncLog, setSessionSyncLog] = useState<SyncLogItem[]>([]);
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );
  const lastNoticeRef = useRef<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;
  const [saveBtnState, setSaveBtnState] = useState<MorphButtonState>('idle');
  const [postBtnState, setPostBtnState] = useState<MorphButtonState>('idle');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const postTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (postTimerRef.current) clearTimeout(postTimerRef.current);
    };
  }, []);

  const homeQuery = useQuery({
    queryKey: ['paydesk-payroll-home-meta'],
    queryFn: () => paydeskApi.getPayrollHome(),
    staleTime: 60_000,
  });

  const runsQuery = useQuery({
    queryKey: ['paydesk-hr-runs'],
    queryFn: () => paydeskApi.getHrPayrollRuns(),
    staleTime: 20_000,
  });

  const mappingQuery = useQuery({
    queryKey: ['paydesk-gl-mapping'],
    queryFn: () => paydeskApi.getGlMapping(),
    staleTime: 20_000,
  });

  const sortedRuns = useMemo(() => {
    const list = Array.isArray(runsQuery.data) ? runsQuery.data : [];
    return [...list].sort((a, b) => {
      const yDiff = asNum(b.periodYear, 0) - asNum(a.periodYear, 0);
      if (yDiff !== 0) return yDiff;
      return asNum(b.periodMonth, 0) - asNum(a.periodMonth, 0);
    });
  }, [runsQuery.data]);

  useEffect(() => {
    if (!selectedRunId && sortedRuns.length > 0) {
      const firstId = asStr(sortedRuns[0].id);
      if (firstId) setSelectedRunId(firstId);
    }
  }, [selectedRunId, sortedRuns]);

  const activeRunId = selectedRunId || asStr(sortedRuns[0]?.id, '');
  const activeRunObj = useMemo(
    () => sortedRuns.find((r) => asStr(r.id) === activeRunId) ?? null,
    [activeRunId, sortedRuns]
  );

  const previewQuery = useQuery({
    queryKey: ['paydesk-gl-preview', activeRunId],
    queryFn: () => paydeskApi.getGlPreview(activeRunId),
    enabled: Boolean(activeRunId),
    staleTime: 15_000,
  });

  const currency = asStr(homeQuery.data?.currency, 'INR');

  const serverMappings = useMemo(
    () => extractMappingsList(mappingQuery.data as unknown),
    [mappingQuery.data]
  );

  const splitByCostCenterEnabled = useMemo(() => {
    if (splitCostCenterOverride !== null) return splitCostCenterOverride;
    const debitRows = serverMappings.filter((m) => m.entryType === 'debit');
    if (debitRows.length === 0) return true;
    return debitRows.some((m) => m.splitByCostCenter);
  }, [serverMappings, splitCostCenterOverride]);

  const effectiveMappings = useMemo(
    () =>
      serverMappings.map((m) => ({
        ...m,
        glAccountCode:
          editedCodes[m.componentKey] !== undefined
            ? editedCodes[m.componentKey]
            : m.glAccountCode,
        splitByCostCenter:
          m.entryType === 'debit' ? splitByCostCenterEnabled : m.splitByCostCenter,
      })),
    [editedCodes, serverMappings, splitByCostCenterEnabled]
  );

  const hasDirtyMappings =
    Object.keys(editedCodes).some((key) => {
      const orig = serverMappings.find((m) => m.componentKey === key);
      return orig && editedCodes[key].trim() !== orig.glAccountCode;
    }) || splitCostCenterOverride !== null;

  const previewData = (previewQuery.data || {}) as Record<string, unknown>;
  const previewLines = useMemo(
    () =>
      Array.isArray(previewData.lines)
        ? (previewData.lines as Array<Record<string, unknown>>)
        : [],
    [previewData.lines]
  );
  const totalDebit = asNum(previewData.totalDebit, 0);
  const totalCredit = asNum(previewData.totalCredit, 0);
  const isBalanced =
    previewData.balanced !== undefined
      ? Boolean(previewData.balanced)
      : Math.abs(totalDebit - totalCredit) < 0.01;

  const postingLog = (previewData.postingLog as Record<string, unknown> | null | undefined) || null;
  const isAlreadyPosted = asStr(postingLog?.status, '').toLowerCase() === 'synced';

  const saveMappingMutation = useMutation({
    mutationFn: () =>
      paydeskApi.saveGlMapping({
        mappings: effectiveMappings.map((m) => ({
          componentKey: m.componentKey,
          componentLabel: m.componentLabel,
          glAccountCode: m.glAccountCode.trim() || '5010',
          glAccountName: m.glAccountName,
          entryType: m.entryType,
          splitByCostCenter: m.splitByCostCenter,
          isActive: m.isActive,
        })),
      }),
    onMutate: () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSaveBtnState('loading');
    },
    onSuccess: async () => {
      setSaveBtnState('success');
      saveTimerRef.current = setTimeout(() => setSaveBtnState('idle'), 2000);
      setEditedCodes({});
      setSplitCostCenterOverride(null);
      setNotice({
        tone: 'success',
        text: 'GL account mappings saved and applied to live journal preview.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['paydesk-gl-mapping'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-gl-preview', activeRunId] }),
      ]);
    },
    onError: (err: unknown) => {
      setSaveBtnState('error');
      saveTimerRef.current = setTimeout(() => setSaveBtnState('idle'), 2400);
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to save GL account mappings.',
      });
    },
  });

  const postGlMutation = useMutation({
    mutationFn: () => paydeskApi.postRunGl(activeRunId),
    onMutate: () => {
      if (postTimerRef.current) clearTimeout(postTimerRef.current);
      setPostBtnState('loading');
    },
    onSuccess: async (res) => {
      const alreadyPosted = Boolean(res.alreadyPosted);
      const entry = (res.journalEntry as Record<string, unknown> | undefined) || {};
      const log = (res.postingLog as Record<string, unknown> | undefined) || {};
      const refNum = asStr(log.sourceReference ?? entry.entryNumber, 'PAY-GL');
      const amt = asNum(log.amount ?? entry.totalAmount, totalDebit);

      setPostBtnState('success');
      postTimerRef.current = setTimeout(() => setPostBtnState('idle'), 2400);
      setNotice({
        tone: 'success',
        text: alreadyPosted
          ? `Voucher ${refNum} was already synced to the General Ledger.`
          : `Posted balanced journal voucher ${refNum} (${formatCurrency(amt, currency)}) to the General Ledger.`,
      });

      setSessionSyncLog((prev) => {
        const nextItem: SyncLogItem = {
          id: asStr(log.id ?? entry.id, `${activeRunId}-${Date.now()}`),
          voucherRef: refNum,
          periodLabel: activeRunObj ? formatRunPillLabel(activeRunObj) : 'Payroll Run',
          amount: amt,
          status: 'SYNCED',
          syncedAt: asStr(log.lastAttemptAt ?? entry.entryDate, new Date().toISOString()),
          linesCount: Array.isArray(entry.items) ? entry.items.length : previewLines.length,
        };
        const deduped = prev.filter((item) => item.voucherRef !== nextItem.voucherRef);
        return [nextItem, ...deduped];
      });

      await queryClient.invalidateQueries({ queryKey: ['paydesk-gl-preview', activeRunId] });
    },
    onError: (err: unknown) => {
      setPostBtnState('error');
      postTimerRef.current = setTimeout(() => setPostBtnState('idle'), 2600);
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to post payroll journal voucher.',
      });
    },
  });

  const syncLogEntries = useMemo<SyncLogItem[]>(() => {
    const items: SyncLogItem[] = [...sessionSyncLog];
    if (postingLog) {
      const refNum = asStr(postingLog.sourceReference ?? postingLog.journalEntryId, 'PAY-GL');
      if (!items.some((i) => i.voucherRef === refNum)) {
        items.unshift({
          id: asStr(postingLog.id, refNum),
          voucherRef: refNum,
          periodLabel: activeRunObj ? formatRunPillLabel(activeRunObj) : 'Current Run',
          amount: asNum(postingLog.amount, totalDebit),
          status: asStr(postingLog.status, 'SYNCED').toUpperCase(),
          syncedAt: asStr(postingLog.lastAttemptAt ?? postingLog.updatedAt, ''),
          linesCount: previewLines.length,
        });
      }
    }
    return items;
  }, [activeRunObj, postingLog, previewLines.length, sessionSyncLog, totalDebit]);

  const isLoading = mappingQuery.isLoading && runsQuery.isLoading;
  const isError = mappingQuery.isError && runsQuery.isError;
  const isRefetching =
    mappingQuery.isRefetching || runsQuery.isRefetching || previewQuery.isRefetching;

  const handleRefresh = () => {
    void mappingQuery.refetch();
    void runsQuery.refetch();
    if (activeRunId) void previewQuery.refetch();
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Accounting & GL Sync', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={lastNoticeRef.current.tone}
              message={lastNoticeRef.current.text}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={isLoading} skeleton={<PayrollSkeleton />}>
          {isError ? (
            <ErrorState
              message="Unable to load accounting ledger mappings."
              onRetry={handleRefresh}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Connected Ledger Status Card */}
              <StaggerReveal index={0}>
                <PaydeskSectionCard
                  title="Master HRMS General Ledger"
                  subtitle="Double-entry accounting bridge · Chart of Accounts auto-sync"
                  icon="server"
                  statusPill={{
                    label: isAlreadyPosted ? 'SYNCED' : 'CONNECTED',
                    tone: 'ready',
                    pulse: !isAlreadyPosted,
                  }}
                >
                  {sortedRuns.length > 0 ? (
                    <View style={styles.runSelectBlock}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Active Payroll Run
                      </AppText>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.runPillsContent}
                      >
                        {sortedRuns.slice(0, 10).map((run) => {
                          const id = asStr(run.id);
                          const active = id === activeRunId;
                          return (
                            <SpringPressable
                              key={id}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              onPress={() => {
                                setNotice(null);
                                setSelectedRunId(id);
                              }}
                              style={[
                                styles.runChip,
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
                                {formatRunPillLabel(run)}
                              </AppText>
                            </SpringPressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  ) : null}

                  <View style={styles.kpiRow}>
                    <PaydeskKpiTile
                      label="Total Debits"
                      value={formatCompactCurrency(totalDebit, currency)}
                      subtitle={`${previewLines.filter((l) => asStr(l.type) === 'debit').length} expense lines`}
                      icon="arrow.up.right"
                      iconTone="pending"
                    />
                    <PaydeskKpiTile
                      label="Total Credits"
                      value={formatCompactCurrency(totalCredit, currency)}
                      subtitle={`${previewLines.filter((l) => asStr(l.type) === 'credit').length} payable lines`}
                      icon="checkmark.circle"
                      iconTone="ready"
                    />
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Green Balanced Verification ExplainabilityNote */}
              <StaggerReveal index={1}>
                <ExplainabilityNote
                  tone={previewLines.length === 0 ? 'info' : isBalanced ? 'success' : 'warning'}
                  title={
                    previewLines.length === 0
                      ? 'Awaiting Run Calculation'
                      : isBalanced
                        ? 'Journal Balanced · Debits Equal Credits'
                        : 'Journal Balance Check Needed'
                  }
                  message={
                    previewLines.length === 0
                      ? 'Select a calculated payroll run above to verify double-entry balances and post a journal voucher.'
                      : isBalanced
                        ? `Verified ${formatCurrency(totalDebit, currency)} DR = ${formatCurrency(totalCredit, currency)} CR across ${previewLines.length} mapped accounts. Zero trial balance variance.`
                        : `Debits (${formatCurrency(totalDebit, currency)}) do not match Credits (${formatCurrency(totalCredit, currency)}). Review account mappings before posting.`
                  }
                />
              </StaggerReveal>

              {/* Component -> GL Account Mapping Rows */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Component → GL Account Mapping"
                  subtitle="Edit account codes per salary expense or statutory payable"
                  iconNode={<ExcelFileIcon size={18} />}
                  statusPill={{
                    label: hasDirtyMappings ? 'UNSAVED' : `${effectiveMappings.length} ACCOUNTS`,
                    tone: hasDirtyMappings ? 'warning' : 'neutral',
                  }}
                  noPadding
                  footer={
                    <MorphActionButton
                      state={saveBtnState}
                      idleLabel={
                        hasDirtyMappings ? 'Save GL Account Changes' : 'GL Mapping Up to Date'
                      }
                      loadingLabel="Saving GL Mapping…"
                      successLabel="Mappings Saved"
                      errorLabel="Retry Save"
                      icon="checkmark.circle"
                      disabled={!hasDirtyMappings}
                      onPress={() => {
                        setNotice(null);
                        saveMappingMutation.mutate();
                      }}
                    />
                  }
                >
                  {effectiveMappings.length === 0 ? (
                    <View style={styles.emptyPad}>
                      <EmptyState
                        compact
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                        illustration="tables"
                        title="No GL Mappings Configured"
                        message="Refresh to load the default payroll Chart of Accounts mappings."
                        actionLabel="Reload Mappings"
                        onAction={() => void mappingQuery.refetch()}
                      />
                    </View>
                  ) : (
                    effectiveMappings.map((row, idx) => {
                      const isDebit = row.entryType === 'debit';
                      return (
                        <View key={row.componentKey}>
                          <View style={styles.mappingRow}>
                            <View style={styles.mappingTextCol}>
                              <View style={styles.mappingTitleRow}>
                                <AppText
                                  variant="bodySemiBold"
                                  color={theme.textPrimary}
                                  numberOfLines={1}
                                  style={styles.flexShrink}
                                >
                                  {row.componentLabel}
                                </AppText>
                                <PaydeskStatusPill
                                  label={isDebit ? 'DEBIT' : 'CREDIT'}
                                  tone={isDebit ? 'pending' : 'ready'}
                                  showDot={false}
                                />
                              </View>
                              <AppText
                                variant="caption"
                                color={theme.textSecondary}
                                numberOfLines={1}
                              >
                                {row.glAccountName}
                              </AppText>
                            </View>

                            <TextInput
                              value={row.glAccountCode}
                              onChangeText={(txt) =>
                                setEditedCodes((prev) => ({
                                  ...prev,
                                  [row.componentKey]: txt.replace(/[^0-9A-Za-z-]/g, '').slice(0, 12),
                                }))
                              }
                              accessibilityLabel={`GL account code for ${row.componentLabel}`}
                              placeholder="5010"
                              placeholderTextColor={theme.textMuted}
                              autoComplete="off"
                              textContentType="none"
                              keyboardType="number-pad"
                              autoCapitalize="characters"
                              returnKeyType="done"
                              style={[
                                styles.codeInput,
                                {
                                  backgroundColor: theme.bgCanvas,
                                  color: theme.textPrimary,
                                  borderColor:
                                    editedCodes[row.componentKey] !== undefined
                                      ? theme.accentInfo
                                      : theme.border,
                                },
                              ]}
                            />
                          </View>
                          {idx < effectiveMappings.length - 1 ? (
                            <View
                              style={[
                                styles.rowSeparator,
                                { backgroundColor: theme.borderSubtle },
                              ]}
                            />
                          ) : null}
                        </View>
                      );
                    })
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Sync Rules Switches */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Accounting Sync Rules"
                  subtitle="Control cost center splitting and journal posting safeguards"
                  icon="slider.horizontal.3"
                  noPadding
                >
                  <PaydeskSettingRow
                    title="Split Expenses by Cost Center"
                    subtitle="Tag debit salary & statutory lines with department cost center codes"
                    icon="building"
                    iconTone="pending"
                    value={splitByCostCenterEnabled}
                    onValueChange={(next) => {
                      setSplitCostCenterOverride(next);
                    }}
                  />
                  <PaydeskSettingRow
                    title="Auto-Create Missing Accounts"
                    subtitle="Automatically provision unmapped COA ledger codes on first post"
                    icon="plus.circle"
                    iconTone="ready"
                    value={autoCreateCoa}
                    onValueChange={setAutoCreateCoa}
                  />
                  <PaydeskSettingRow
                    title="Auto-Draft Voucher on Approval"
                    subtitle="Prepare balanced GL preview as soon as a pay run is approved"
                    icon="bolt"
                    iconTone="pending"
                    value={autoDraftOnApproval}
                    onValueChange={setAutoDraftOnApproval}
                  />
                  <PaydeskSettingRow
                    title="Idempotent Duplicate Posting Guard"
                    subtitle="Block re-posting a payroll run once a voucher is marked SYNCED"
                    icon="lock"
                    iconTone="ready"
                    value={lockDuplicatePost}
                    onValueChange={setLockDuplicatePost}
                    showSeparator={false}
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Post Journal Now CTA */}
              <StaggerReveal index={4}>
                <MorphActionButton
                  state={isAlreadyPosted && lockDuplicatePost ? 'success' : postBtnState}
                  idleLabel="Post Journal Now"
                  loadingLabel="Posting Journal Voucher…"
                  successLabel={`Journal Synced (${asStr(postingLog?.sourceReference, 'POSTED')})`}
                  errorLabel="Retry GL Sync"
                  icon="paperplane"
                  disabled={
                    !activeRunId ||
                    previewLines.length === 0 ||
                    !isBalanced ||
                    (isAlreadyPosted && lockDuplicatePost)
                  }
                  onPress={() => {
                    setNotice(null);
                    postGlMutation.mutate();
                  }}
                />
              </StaggerReveal>

              {/* Journal Voucher Sync Log */}
              <StaggerReveal index={5}>
                <PaydeskSectionCard
                  title="Journal Voucher Sync Log"
                  subtitle="Audit trail of double-entry payroll vouchers posted to accounting"
                  icon="checklist"
                  statusPill={{
                    label: `${syncLogEntries.length} POSTED`,
                    tone: syncLogEntries.length > 0 ? 'ready' : 'neutral',
                  }}
                  noPadding={syncLogEntries.length > 0}
                >
                  {syncLogEntries.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="audit-logs"
                      title="No Vouchers Synced Yet"
                      message="Tap Post Journal Now to create a balanced general ledger voucher for this run."
                      actionLabel={
                        activeRunId && previewLines.length > 0 && isBalanced
                          ? 'Post Journal Now'
                          : undefined
                      }
                      onAction={
                        activeRunId && previewLines.length > 0 && isBalanced
                          ? () => postGlMutation.mutate()
                          : undefined
                      }
                    />
                  ) : (
                    syncLogEntries.map((item, idx) => (
                      <PaydeskDetailRow
                        key={item.id || `${item.voucherRef}-${idx}`}
                        title={item.voucherRef}
                        subtitle={`${item.periodLabel}${item.linesCount ? ` · ${item.linesCount} lines` : ''}${item.syncedAt ? ` · ${formatShortDate(item.syncedAt)}` : ''}`}
                        icon="checkmark.circle"
                        iconTone="ready"
                        value={formatCompactCurrency(item.amount, currency)}
                        valueTone="ready"
                        statusPill={{
                          label: item.status,
                          tone: item.status === 'SYNCED' ? 'ready' : 'pending',
                        }}
                        showSeparator={idx < syncLogEntries.length - 1}
                      />
                    ))
                  )}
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
    paddingBottom: 42,
    gap: Spacing.md,
  },
  contentStack: {
    gap: Spacing.md,
  },
  runSelectBlock: {
    gap: 8,
  },
  runPillsContent: {
    gap: 8,
  },
  runChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  emptyPad: {
    padding: Spacing.lg,
  },
  mappingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 11,
  },
  mappingTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  mappingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  flexShrink: {
    flexShrink: 1,
  },
  codeInput: {
    width: 82,
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 8,
    fontFamily: FontFamily.medium,
    fontSize: 16,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  rowSeparator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.lg,
  },
});
