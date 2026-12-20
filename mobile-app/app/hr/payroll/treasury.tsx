import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  getStatutoryLabels,
  HatchedBar,
  type HatchedBarSegment,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusPill,
  type PaydeskStatusTone,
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
  RollingNumber,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

type AccountPurpose = 'payroll' | 'tax_reserve' | 'operating';

const BANK_PRESETS = [
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra',
  'SBI Corporate',
] as const;

function normalizeAccounts(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[];
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.accounts)) return obj.accounts as Record<string, unknown>[];
    if (Array.isArray(obj.items)) return obj.items as Record<string, unknown>[];
  }
  return [];
}

function purposeLabel(purpose: string): string {
  const p = purpose.toLowerCase();
  if (p === 'tax_reserve') return 'Tax Reserve';
  if (p === 'operating') return 'Operating';
  return 'Payroll Operating';
}

function purposeTone(purpose: string): PaydeskStatusTone {
  const p = purpose.toLowerCase();
  if (p === 'tax_reserve') return 'warning';
  if (p === 'operating') return 'neutral';
  return 'pending';
}

function formatSyncTimestamp(value: unknown): string {
  const raw = asStr(value);
  if (!raw) return 'Synced just now';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return `Synced ${raw}`;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `Synced ${d.toISOString().slice(5, 10)} · ${hh}:${mm}`;
}

function transferStatusTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'completed' || s === 'settled') return 'ready';
  if (s === 'scheduled') return 'pending';
  if (s === 'pending_approval') return 'warning';
  if (s === 'failed' || s === 'cancelled') return 'blocked';
  return 'neutral';
}

export default function CorporateTreasuryScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const currency = 'INR';
  const statutory = useMemo(() => getStatutoryLabels('IN'), []);

  const labelRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const accNumRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const ifscRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const balRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const limitRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [showAddComposer, setShowAddComposer] = useState(false);
  const [bankName, setBankName] = useState<string>(BANK_PRESETS[0]);
  const [accountLabel, setAccountLabel] = useState('');
  const [purpose, setPurpose] = useState<AccountPurpose>('payroll');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [dailyLimit, setDailyLimit] = useState('2500000');
  const [isPrimary, setIsPrimary] = useState(false);

  const [notice, setNotice] = useState<{
    tone: 'success' | 'warning' | 'danger';
    message: string;
  } | null>(null);
  const lastNoticeRef = useRef(notice);
  if (notice) lastNoticeRef.current = notice;

  const [saveBtnState, setSaveBtnState] = useState<MorphButtonState>('idle');
  const composerSaveRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    },
    []
  );

  const accountsQuery = useQuery({
    queryKey: ['paydesk-treasury-accounts'],
    queryFn: () => paydeskApi.getTreasuryAccounts(),
    staleTime: 15_000,
  });

  const liquidityQuery = useQuery({
    queryKey: ['paydesk-treasury-liquidity'],
    queryFn: () => paydeskApi.getTreasuryLiquidity(),
    staleTime: 15_000,
  });

  const topUpsQuery = useQuery({
    queryKey: ['paydesk-treasury-top-ups'],
    queryFn: () => paydeskApi.getTopUpTransfers(),
    retry: false,
    staleTime: 15_000,
  });

  const saveAccountMutation = useMutation({
    mutationFn: (payload: Record<string, unknown> & { id?: string }) =>
      paydeskApi.saveTreasuryAccount(payload),
    onSuccess: async (saved) => {
      if (composerSaveRef.current) {
        composerSaveRef.current = false;
        setSaveBtnState('success');
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          setSaveBtnState('idle');
          setShowAddComposer(false);
        }, 700);
      } else {
        void notifySuccess();
        setShowAddComposer(false);
      }
      setAccountLabel('');
      setAccountNumber('');
      setIfscCode('');
      setOpeningBalance('');
      setIsPrimary(false);
      setNotice({
        tone: 'success',
        message: `${asStr(saved.accountLabel || saved.bankName, 'Corporate bank account')} connected and synced.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['paydesk-treasury-accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-treasury-liquidity'] }),
      ]);
    },
    onError: (err: unknown) => {
      if (composerSaveRef.current) {
        composerSaveRef.current = false;
        setSaveBtnState('error');
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => setSaveBtnState('idle'), 2200);
      } else {
        void notifyError();
      }
      setNotice({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to save bank account.',
      });
    },
  });

  const liquidity = (liquidityQuery.data || {}) as Record<string, unknown>;
  const accounts = useMemo(() => {
    const primaryList = normalizeAccounts(accountsQuery.data);
    if (primaryList.length > 0) return primaryList;
    return normalizeAccounts(liquidity.accounts);
  }, [accountsQuery.data, liquidity.accounts]);

  const topUps = useMemo(() => {
    const fromApi = topUpsQuery.data ?? [];
    if (fromApi.length > 0) return fromApi;
    return Array.isArray(liquidity.scheduledTopUps)
      ? (liquidity.scheduledTopUps as Record<string, unknown>[])
      : [];
  }, [liquidity.scheduledTopUps, topUpsQuery.data]);

  const totalCash = asNum(
    liquidity.totalCash,
    accounts.reduce((s, a) => s + asNum(a.balance, 0), 0)
  );
  const payrollCash = asNum(liquidity.payrollCash, 0);
  const taxReserveCash = asNum(liquidity.taxReserveCash, 0);
  const obligations = (liquidity.upcomingObligations as Record<string, unknown> | undefined) || {};
  const neededPayrollNet = asNum(obligations.payrollNet, 0);
  const neededStatutory = asNum(obligations.statutory, 0);
  const neededContractors = asNum(obligations.contractors, 0);
  const neededTotal = asNum(
    obligations.total,
    neededPayrollNet + neededStatutory + neededContractors
  );
  const surplusOrShortfall = asNum(liquidity.surplusOrShortfall, totalCash - neededTotal);
  const coverageRatio = asNum(
    liquidity.coverageRatio,
    neededTotal > 0 ? totalCash / neededTotal : 1
  );
  const isShortfall = surplusOrShortfall < 0;

  const liquiditySegments = useMemo<HatchedBarSegment[]>(() => {
    const maxRef = Math.max(totalCash, neededTotal, 1);
    if (isShortfall) {
      return [
        { id: 'liq-avail', value: Math.max(0, totalCash), tone: 'amber', label: 'Available' },
        {
          id: 'liq-gap',
          value: Math.max(0, Math.abs(surplusOrShortfall)),
          tone: 'danger',
          label: 'Shortfall',
        },
      ];
    }
    return [
      { id: 'liq-need', value: Math.min(maxRef, neededTotal), tone: 'primary', label: 'Needed' },
      {
        id: 'liq-surplus',
        value: Math.max(0, totalCash - neededTotal),
        tone: 'success',
        label: 'Buffer',
      },
    ];
  }, [isShortfall, neededTotal, surplusOrShortfall, totalCash]);

  const handleAddAccount = () => {
    if (!accountNumber.trim() || accountNumber.trim().length < 4) {
      void notifyError();
      setNotice({
        tone: 'danger',
        message: 'Enter at least the last 4 digits of the corporate account number.',
      });
      return;
    }
    const label =
      accountLabel.trim() || `${bankName} ${purposeLabel(purpose)}`;
    const bal = Math.max(0, Number(openingBalance.replace(/[^0-9.]/g, '')) || 0);
    const limit = Math.max(0, Number(dailyLimit.replace(/[^0-9.]/g, '')) || 2500000);
    setNotice(null);
    composerSaveRef.current = true;
    setSaveBtnState('loading');
    saveAccountMutation.mutate({
      bankName,
      accountLabel: label,
      purpose,
      accountNumber: accountNumber.trim(),
      ifscOrSwift: ifscCode.trim().toUpperCase() || undefined,
      balance: bal,
      dailyLimit: limit,
      currency,
      isPrimary,
      status: 'connected',
    });
  };

  const openTopUpSheet = (toAccountId?: string) => {
    const shortfallAmt = isShortfall ? Math.ceil(Math.abs(surplusOrShortfall)) : 0;
    const params: string[] = [];
    if (toAccountId) params.push(`toAccountId=${encodeURIComponent(toAccountId)}`);
    if (shortfallAmt > 0) params.push(`suggestedAmount=${shortfallAmt}`);
    const qs = params.length > 0 ? `?${params.join('&')}` : '';
    router.push(`/sheets/bank-top-up${qs}` as Href);
  };

  const handleRefresh = () => {
    void Promise.all([
      accountsQuery.refetch(),
      liquidityQuery.refetch(),
      topUpsQuery.refetch(),
    ]);
  };

  const isLoading = accountsQuery.isLoading && liquidityQuery.isLoading;
  const isError = accountsQuery.isError && liquidityQuery.isError;
  const isRefreshing =
    accountsQuery.isRefetching || liquidityQuery.isRefetching || topUpsQuery.isRefetching;

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Treasury & Banks', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <SkeletonCrossfade isLoading={isLoading} skeleton={<PayrollSkeleton />}>
          {isError ? (
            <ErrorState
              message="Unable to load corporate treasury accounts and liquidity runway."
              onRetry={handleRefresh}
            />
          ) : (
            <View style={styles.contentStack}>
              <MotionPresence visible={Boolean(notice)}>
                {lastNoticeRef.current ? (
                  <ExplainabilityNote
                    tone={lastNoticeRef.current.tone}
                    message={lastNoticeRef.current.message}
                    actionLabel="Dismiss"
                    onActionPress={() => setNotice(null)}
                  />
                ) : null}
              </MotionPresence>

              {/* Top Liquidity KPI Tiles */}
              <StaggerReveal index={0}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Total Treasury Cash"
                    value={formatCompactCurrency(totalCash, currency)}
                    subtitle={`${accounts.length} connected account${accounts.length === 1 ? '' : 's'}`}
                    icon="wallet"
                    iconTone="ready"
                  />
                  <PaydeskKpiTile
                    label="Coverage Ratio"
                    value={`${coverageRatio.toFixed(2)}x`}
                    subtitle={isShortfall ? 'Needs top-up' : 'Payday funded'}
                    icon="shield.checkmark"
                    iconTone={isShortfall ? 'blocked' : 'ready'}
                  />
                </View>
              </StaggerReveal>

              <StaggerReveal index={1}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Payroll Operating"
                    value={formatCompactCurrency(payrollCash, currency)}
                    subtitle="Primary disbursement"
                    icon="banknote"
                    iconTone="pending"
                  />
                  <PaydeskKpiTile
                    label="Tax Reserve"
                    value={formatCompactCurrency(taxReserveCash, currency)}
                    subtitle="Statutory buffer"
                    icon="doc.badge.ellipsis"
                    iconTone="warning"
                  />
                </View>
              </StaggerReveal>

              {/* Liquidity Check Card: Available vs Needed Next Payday */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Next Payday Liquidity Check"
                  subtitle="Available balance vs. payroll net, statutory & contractor batches"
                  icon="chart.bar"
                  statusPill={{
                    label: isShortfall ? 'Shortfall' : 'Funded',
                    tone: isShortfall ? 'blocked' : 'ready',
                    pulse: isShortfall,
                  }}
                >
                  <View style={styles.liqSummaryRow}>
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textMuted}>
                        AVAILABLE CASH
                      </AppText>
                      <RollingNumber
                        formatted={formatCurrency(totalCash, currency)}
                        variant="h2"
                        color={theme.textPrimary}
                      />
                    </View>
                    <View style={styles.rightAlign}>
                      <AppText variant="micro" color={theme.textMuted}>
                        NEEDED NEXT PAYDAY
                      </AppText>
                      <RollingNumber
                        formatted={formatCurrency(neededTotal, currency)}
                        variant="h2"
                        color={theme.textPrimary}
                      />
                    </View>
                  </View>

                  <HatchedBar
                    segments={liquiditySegments}
                    height={12}
                    accessibilityLabel="Available treasury balance versus next payday obligations"
                  />

                  <View
                    style={[
                      styles.flushBox,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <PaydeskDetailRow
                      icon="person.2"
                      iconTone="pending"
                      title="Upcoming Payroll Net"
                      value={formatCurrency(neededPayrollNet, currency)}
                    />
                    <PaydeskDetailRow
                      icon="shield.checkmark"
                      iconTone="warning"
                      title="Statutory Withholdings & Tax"
                      value={formatCurrency(neededStatutory, currency)}
                    />
                    <PaydeskDetailRow
                      icon="briefcase"
                      iconTone="neutral"
                      title="Approved Contractor Batches"
                      value={formatCurrency(neededContractors, currency)}
                    />
                    <PaydeskDetailRow
                      icon={isShortfall ? 'exclamationmark.triangle' : 'checkmark.circle'}
                      iconTone={isShortfall ? 'blocked' : 'ready'}
                      title={isShortfall ? 'Funding Shortfall' : 'Post-Payday Cash Runway'}
                      value={formatCurrency(Math.abs(surplusOrShortfall), currency)}
                      valueTone={isShortfall ? 'blocked' : 'ready'}
                      showSeparator={false}
                    />
                  </View>

                  <AppButton
                    label={
                      isShortfall
                        ? `Top Up ${formatCompactCurrency(Math.abs(surplusOrShortfall), currency)} Now`
                        : 'Top Up Account'
                    }
                    variant={isShortfall ? 'danger' : 'primary'}
                    icon={
                      <AppSymbol
                        name="arrow.triangle.2.circlepath"
                        size={16}
                        color={theme.textOnBrand}
                        weight="semibold"
                      />
                    }
                    onPress={() => openTopUpSheet()}
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Corporate Bank Accounts Section */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Corporate Bank Accounts"
                  subtitle="Live balances, daily limits & bank sync timestamps"
                  icon="building"
                  actionLabel={showAddComposer ? 'Close Form' : 'Add Account'}
                  actionIcon={showAddComposer ? 'xmark' : 'plus'}
                  onActionPress={() => {
                    setNotice(null);
                    setShowAddComposer((v) => !v);
                  }}
                >
                  {accounts.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="bank-accounts"
                      title="No Corporate Accounts Linked"
                      message="Connect your Payroll Operating and Tax Reserve accounts to monitor payday liquidity and schedule top-ups."
                      actionLabel="Add Bank Account"
                      onAction={() => setShowAddComposer(true)}
                    />
                  ) : (
                    <MotionLayoutView style={styles.accountList}>
                      {accounts.map((acc) => {
                        const accId = asStr(acc.id);
                        const accPurpose = asStr(acc.purpose, 'payroll');
                        const primary = Boolean(acc.isPrimary);
                        const bal = asNum(acc.balance, 0);
                        const limit = asNum(acc.dailyLimit, 2500000);
                        return (
                          <View
                            key={accId || asStr(acc.accountLabel)}
                            style={[
                              styles.accountCard,
                              {
                                backgroundColor: theme.bgCanvas,
                                borderColor: primary ? theme.accentInfo : theme.borderSubtle,
                              },
                            ]}
                          >
                            <View style={styles.accHeaderRow}>
                              <View style={styles.flex}>
                                <View style={styles.accTitleRow}>
                                  <AppText
                                    variant="bodySemiBold"
                                    color={theme.textPrimary}
                                    numberOfLines={1}
                                    style={styles.flexShrink}
                                  >
                                    {asStr(acc.accountLabel || acc.bankName, 'Corporate Account')}
                                  </AppText>
                                  {primary ? (
                                    <PaydeskStatusPill label="Primary" tone="ready" showDot={false} />
                                  ) : null}
                                </View>
                                <AppText
                                  variant="caption"
                                  color={theme.textSecondary}
                                  numberOfLines={1}
                                >
                                  {asStr(acc.bankName)} ·{' '}
                                  {asStr(acc.accountNumberMasked, '•••• ••••')}
                                  {asStr(acc.ifscOrSwift) ? ` · ${asStr(acc.ifscOrSwift)}` : ''}
                                </AppText>
                              </View>
                              <PaydeskStatusPill
                                label={purposeLabel(accPurpose)}
                                tone={purposeTone(accPurpose)}
                                showDot={false}
                              />
                            </View>

                            <View style={styles.accBalanceRow}>
                              <View style={styles.flex}>
                                <RollingNumber
                                  formatted={formatCurrency(bal, asStr(acc.currency, currency))}
                                  variant="h2"
                                  color={theme.textPrimary}
                                />
                                <AppText variant="micro" color={theme.textMuted}>
                                  {formatSyncTimestamp(acc.lastSyncedAt || acc.updatedAt)} · Cut-off{' '}
                                  {asStr(acc.cutoffTime, '15:00')}
                                </AppText>
                              </View>
                              <AppText variant="micro" color={theme.textSecondary} tabular>
                                Limit {formatCompactCurrency(limit, currency)}/d
                              </AppText>
                            </View>

                            <View style={styles.accActionRow}>
                              <SpringPressable
                                haptic
                                pressScale={0.95}
                                accessibilityRole="button"
                                onPress={() => openTopUpSheet(accId)}
                                style={[
                                  styles.accActionBtn,
                                  {
                                    backgroundColor: theme.bgSurface,
                                    borderColor: theme.border,
                                  },
                                ]}
                              >
                                <AppSymbol name="plus.circle" size={14} color={theme.accentInfo} />
                                <AppText variant="captionSemiBold" color={theme.accentInfo}>
                                  Top Up
                                </AppText>
                              </SpringPressable>

                              {!primary && accId ? (
                                <SpringPressable
                                  haptic
                                  pressScale={0.95}
                                  accessibilityRole="button"
                                  disabled={saveAccountMutation.isPending}
                                  onPress={() => {
                                    composerSaveRef.current = false;
                                    saveAccountMutation.mutate({ id: accId, isPrimary: true });
                                  }}
                                  style={[
                                    styles.accActionBtn,
                                    {
                                      backgroundColor: theme.bgSurface,
                                      borderColor: theme.border,
                                    },
                                  ]}
                                >
                                  <AppSymbol
                                    name="checkmark.circle"
                                    size={14}
                                    color={theme.success}
                                  />
                                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                                    Set Primary
                                  </AppText>
                                </SpringPressable>
                              ) : null}
                            </View>
                          </View>
                        );
                      })}
                    </MotionLayoutView>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Inline Add Bank Account Composer */}
              <MotionPresence visible={showAddComposer}>
                <PaydeskSectionCard
                  title="Add Corporate Bank Account"
                  subtitle="Connect a Payroll Operating or Tax Reserve account"
                  icon="plus.circle"
                >
                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Bank Institution
                    </AppText>
                    <View style={styles.pillGrid}>
                      {BANK_PRESETS.map((b) => {
                        const active = bankName === b;
                        return (
                          <SpringPressable
                            key={b}
                            haptic
                            pressScale={0.95}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => setBankName(b)}
                            style={[
                              styles.bankPill,
                              {
                                backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                                borderColor: active ? theme.brandPrimary : theme.border,
                              },
                            ]}
                          >
                            <AppText
                              variant="captionSemiBold"
                              color={active ? theme.textOnBrand : theme.textPrimary}
                            >
                              {b}
                            </AppText>
                          </SpringPressable>
                        );
                      })}
                    </View>
                  </View>

                  <MorphSegmentedControl<AccountPurpose>
                    value={purpose}
                    onChange={setPurpose}
                    options={[
                      { value: 'payroll', label: 'Payroll' },
                      { value: 'tax_reserve', label: 'Tax Reserve' },
                      { value: 'operating', label: 'Operating' },
                    ]}
                  />

                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Account Label
                    </AppText>
                    <TextInput
                      ref={labelRef}
                      value={accountLabel}
                      onChangeText={setAccountLabel}
                      placeholder={`${bankName} ${purposeLabel(purpose)}`}
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      keyboardType="default"
                      autoCapitalize="words"
                      returnKeyType="next"
                      onSubmitEditing={() => accNumRef.current?.focus()}
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.bgCanvas,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.twoColRow}>
                    <View style={[styles.fieldGroup, styles.flex]}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Account Number *
                      </AppText>
                      <TextInput
                        ref={accNumRef}
                        value={accountNumber}
                        onChangeText={setAccountNumber}
                        placeholder="502000481920"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="number-pad"
                        autoCapitalize="none"
                        returnKeyType="next"
                        onSubmitEditing={() => ifscRef.current?.focus()}
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.bgCanvas,
                            borderColor: theme.border,
                            color: theme.textPrimary,
                          },
                        ]}
                      />
                    </View>
                    <View style={[styles.fieldGroup, styles.flex]}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        {statutory.bankRoutingLabel}
                      </AppText>
                      <TextInput
                        ref={ifscRef}
                        value={ifscCode}
                        onChangeText={setIfscCode}
                        placeholder="HDFC0001234"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="default"
                        autoCapitalize="characters"
                        returnKeyType="next"
                        onSubmitEditing={() => balRef.current?.focus()}
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.bgCanvas,
                            borderColor: theme.border,
                            color: theme.textPrimary,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={styles.twoColRow}>
                    <View style={[styles.fieldGroup, styles.flex]}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Current Balance ({currency})
                      </AppText>
                      <TextInput
                        ref={balRef}
                        value={openingBalance}
                        onChangeText={setOpeningBalance}
                        placeholder="1500000"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="number-pad"
                        autoCapitalize="none"
                        returnKeyType="next"
                        onSubmitEditing={() => limitRef.current?.focus()}
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.bgCanvas,
                            borderColor: theme.border,
                            color: theme.textPrimary,
                          },
                        ]}
                      />
                    </View>
                    <View style={[styles.fieldGroup, styles.flex]}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Daily Limit ({currency})
                      </AppText>
                      <TextInput
                        ref={limitRef}
                        value={dailyLimit}
                        onChangeText={setDailyLimit}
                        placeholder="2500000"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        keyboardType="number-pad"
                        autoCapitalize="none"
                        returnKeyType="done"
                        onSubmitEditing={handleAddAccount}
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.bgCanvas,
                            borderColor: theme.border,
                            color: theme.textPrimary,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <View
                    style={[
                      styles.flushBox,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <PaydeskSettingRow
                      icon="shield.checkmark"
                      iconTone="ready"
                      title="Set as Primary Payroll Account"
                      subtitle="Default source for monthly salary disbursements"
                      value={isPrimary}
                      onValueChange={setIsPrimary}
                      showSeparator={false}
                    />
                  </View>

                  <View style={styles.twoColRow}>
                    <AppButton
                      label="Cancel"
                      variant="outline"
                      onPress={() => setShowAddComposer(false)}
                      style={styles.cancelBtn}
                    />
                    <MorphActionButton
                      state={saveBtnState}
                      idleLabel="Save Bank Account"
                      loadingLabel="Saving…"
                      successLabel="Account Saved"
                      errorLabel="Retry Save"
                      icon="checkmark.circle"
                      onPress={handleAddAccount}
                      style={styles.flex}
                    />
                  </View>
                </PaydeskSectionCard>
              </MotionPresence>

              {/* Scheduled Top-Up Transfers */}
              <StaggerReveal index={4}>
                <PaydeskSectionCard
                  title="Scheduled & Recent Top-Ups"
                  subtitle="Internal funding transfers between treasury accounts"
                  icon="arrow.triangle.2.circlepath"
                  actionLabel="New Top-Up"
                  actionIcon="plus"
                  onActionPress={() => openTopUpSheet()}
                  noPadding={topUps.length > 0}
                >
                  {topUps.length === 0 ? (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="wallet"
                      title="No Scheduled Top-Ups"
                      message="Schedule an internal transfer before payday cut-off to guarantee uninterrupted salary disbursements."
                      actionLabel="Top Up Account"
                      onAction={() => openTopUpSheet()}
                    />
                  ) : (
                    topUps.slice(0, 8).map((t, idx) => {
                      const status = asStr(t.status, 'scheduled');
                      return (
                        <PaydeskDetailRow
                          key={asStr(t.id, `topup-${idx}`)}
                          icon="arrow.triangle.2.circlepath"
                          iconTone={transferStatusTone(status)}
                          title={asStr(t.purpose, 'Payroll account top-up')}
                          subtitle={`${asStr(t.referenceNumber, 'TOPUP')} · ${formatShortDate(t.scheduledFor)}${t.requiresDualApproval ? ' · Dual approval' : ''}`}
                          value={formatCurrency(asNum(t.amount, 0), currency)}
                          statusPill={{
                            label: status.replace(/_/g, ' '),
                            tone: transferStatusTone(status),
                          }}
                          showSeparator={idx < Math.min(8, topUps.length) - 1}
                        />
                      );
                    })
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
  safe: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  flexShrink: { flexShrink: 1 },
  scroll: { padding: Spacing.lg, paddingBottom: 44, gap: 14 },
  contentStack: { gap: 14 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  liqSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rightAlign: { alignItems: 'flex-end' },
  flushBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  accountList: {
    gap: 10,
  },
  accountCard: {
    padding: 14,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  accHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  accTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  accBalanceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
  },
  accActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  accActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fieldGroup: { gap: 6 },
  pillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bankPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontFamily: FontFamily.medium,
    fontSize: 16,
  },
  twoColRow: { flexDirection: 'row', gap: 10 },
  cancelBtn: { minWidth: 96 },
});
