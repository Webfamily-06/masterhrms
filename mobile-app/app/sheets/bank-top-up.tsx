import React, { useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Color, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskSectionCard,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessHrModule, hasAnyPermission } from '@/utils/permissions';

type ScheduleOption = 'today' | 'tomorrow' | 'pre_payday';

const SCHEDULE_OPTIONS: readonly { key: ScheduleOption; label: string; offsetDays: number }[] = [
    { key: 'today', label: 'Today (Instant)', offsetDays: 0 },
    { key: 'tomorrow', label: 'Tomorrow 09:00', offsetDays: 1 },
    { key: 'pre_payday', label: '2 Days Ahead', offsetDays: 2 },
  ];

const AMOUNT_PRESET_VALUES = [200000, 500000, 1000000, 2500000] as const;

function normalizeAccounts(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[];
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.accounts)) return obj.accounts as Record<string, unknown>[];
    if (Array.isArray(obj.items)) return obj.items as Record<string, unknown>[];
  }
  return [];
}

function isoDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

export default function BankTopUpSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion() ?? false;
  const user = useAppStore((s) => s.user);
  const canFundPayroll =
    Boolean(user?.authContextHydrated) &&
    canAccessHrModule(user, 'payroll') &&
    hasAnyPermission(user, [
      'hrm.payroll.manage',
      'hrm.payroll.approve',
      'hrm.payroll.run',
      'hrm.manage',
    ]);
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const { toAccountId: paramToAccountId, suggestedAmount: paramSuggestedAmount } =
    useLocalSearchParams<{ toAccountId?: string; suggestedAmount?: string }>();

  const purposeRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [fromAccountIdDraft, setFromAccountIdDraft] = useState<string | null>(null);
  const [toAccountIdDraft, setToAccountIdDraft] = useState<string | null>(
    paramToAccountId ? String(paramToAccountId) : null
  );
  const [amountText, setAmountText] = useState<string>(
    paramSuggestedAmount && Number(paramSuggestedAmount) > 0
      ? String(Math.round(Number(paramSuggestedAmount)))
      : '500000'
  );
  const [purpose, setPurpose] = useState('Payroll account funding top-up');
  const [scheduleKey, setScheduleKey] = useState<ScheduleOption>('today');
  const [feedback, setFeedback] = useState<{ tone: 'danger' | 'success'; message: string } | null>(
    null
  );
  const [confirmedTransfer, setConfirmedTransfer] = useState<Record<string, unknown> | null>(null);

  const accountsQuery = useQuery({
    queryKey: ['paydesk-treasury-accounts'],
    queryFn: () => paydeskApi.getTreasuryAccounts(),
    enabled: canFundPayroll,
    staleTime: 15_000,
  });

  const liquidityQuery = useQuery({
    queryKey: ['paydesk-treasury-liquidity'],
    queryFn: () => paydeskApi.getTreasuryLiquidity(),
    enabled: canFundPayroll,
    staleTime: 15_000,
  });

  const guardrailsQuery = useQuery({
    queryKey: ['paydesk-approval-guardrails'],
    queryFn: () => paydeskApi.getApprovalGuardrails(),
    enabled: canFundPayroll,
    retry: false,
    staleTime: 60_000,
  });

  const payrollHomeQuery = useQuery({
    queryKey: ['paydesk-payroll-home-meta'],
    queryFn: () => paydeskApi.getPayrollHome(),
    enabled: canFundPayroll,
    retry: false,
    staleTime: 60_000,
  });

  const liquidity = (liquidityQuery.data || {}) as Record<string, unknown>;
  const accounts = useMemo(() => {
    const primaryList = normalizeAccounts(accountsQuery.data);
    if (primaryList.length > 0) return primaryList;
    return normalizeAccounts(liquidity.accounts);
  }, [accountsQuery.data, liquidity.accounts]);

  const currency = useMemo(
    () =>
      asStr(
        liquidity.currency ||
          accounts[0]?.currency ||
          payrollHomeQuery.data?.currency,
        'INR'
      ).toUpperCase(),
    [accounts, liquidity.currency, payrollHomeQuery.data?.currency]
  );

  const amountPresets = useMemo(
    () =>
      AMOUNT_PRESET_VALUES.map((value) => ({
        value,
        label: formatCompactCurrency(value, currency),
      })),
    [currency]
  );

  // Resolve default To (primary payroll account) and From (first different account)
  const resolvedToId = useMemo(() => {
    if (toAccountIdDraft && accounts.some((a) => asStr(a.id) === toAccountIdDraft)) {
      return toAccountIdDraft;
    }
    const primaryPayroll =
      accounts.find((a) => Boolean(a.isPrimary) || asStr(a.purpose) === 'payroll') ?? accounts[0];
    return asStr(primaryPayroll?.id);
  }, [accounts, toAccountIdDraft]);

  const resolvedFromId = useMemo(() => {
    if (
      fromAccountIdDraft &&
      fromAccountIdDraft !== resolvedToId &&
      accounts.some((a) => asStr(a.id) === fromAccountIdDraft)
    ) {
      return fromAccountIdDraft;
    }
    const different = accounts.find((a) => asStr(a.id) !== resolvedToId);
    return asStr(different?.id || accounts[0]?.id);
  }, [accounts, fromAccountIdDraft, resolvedToId]);

  const fromAccount = useMemo(
    () => accounts.find((a) => asStr(a.id) === resolvedFromId) ?? null,
    [accounts, resolvedFromId]
  );
  const toAccount = useMemo(
    () => accounts.find((a) => asStr(a.id) === resolvedToId) ?? null,
    [accounts, resolvedToId]
  );

  const dualApprovalThreshold = asNum(
    guardrailsQuery.data?.requireTwoApproversAbove,
    1000000
  );

  const obligations = (liquidity.upcomingObligations as Record<string, unknown> | undefined) || {};
  const neededNextPayday = asNum(obligations.total, 0);
  const shortfall = Math.max(0, -asNum(liquidity.surplusOrShortfall, 0));

  const parsedAmount = useMemo(() => {
    const n = Number(amountText.replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }, [amountText]);

  const fromPreBalance = asNum(fromAccount?.balance, 0);
  const toPreBalance = asNum(toAccount?.balance, 0);
  const fromPostBalance = fromPreBalance - parsedAmount;
  const toPostBalance = toPreBalance + parsedAmount;

  const isSameAccount = Boolean(resolvedFromId && resolvedToId && resolvedFromId === resolvedToId);
  const requiresDualApproval = parsedAmount >= dualApprovalThreshold;
  const insufficientSource = fromAccount !== null && parsedAmount > fromPreBalance && fromPreBalance > 0;

  const selectedSchedule =
    SCHEDULE_OPTIONS.find((s) => s.key === scheduleKey) ?? SCHEDULE_OPTIONS[0];

  const createTopUpMutation = useMutation({
    mutationFn: () =>
      paydeskApi.createTopUpTransfer({
        fromAccountId: resolvedFromId,
        toAccountId: resolvedToId,
        amount: parsedAmount,
        purpose: purpose.trim() || 'Payroll account funding top-up',
        scheduledFor: isoDateOffset(selectedSchedule.offsetDays),
        requiresDualApproval,
      }),
    onSuccess: async (res) => {
      void notifySuccess();
      setConfirmedTransfer(res);
      setFeedback({
        tone: 'success',
        message: requiresDualApproval
          ? 'Transfer queued for Finance + CFO dual approval.'
          : 'Top-up transfer scheduled and linked to treasury runway.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['paydesk-treasury-accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-treasury-liquidity'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-treasury-top-ups'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to schedule bank top-up transfer.',
      });
    },
  });

  const handleSubmit = () => {
    if (confirmedTransfer) {
      router.back();
      return;
    }
    if (!resolvedFromId || !resolvedToId) {
      void notifyError();
      setFeedback({
        tone: 'danger',
        message: 'Connect at least two corporate accounts (or source & destination) first.',
      });
      return;
    }
    if (isSameAccount && accounts.length > 1) {
      void notifyError();
      setFeedback({
        tone: 'danger',
        message: 'Choose two different accounts for From and To.',
      });
      return;
    }
    if (parsedAmount <= 0) {
      void notifyError();
      setFeedback({
        tone: 'danger',
        message: 'Enter a positive transfer amount.',
      });
      return;
    }
    setFeedback(null);
    createTopUpMutation.mutate();
  };

  const isLoading = accountsQuery.isLoading && liquidityQuery.isLoading;
  const postPaydayCoveragePct =
    neededNextPayday > 0 ? Math.min(100, Math.round((toPostBalance / neededNextPayday) * 100)) : 100;

  if (!canFundPayroll) {
    return (
      <BottomSheetFrame
        title="Top Up Account"
        variant="sheet"
        heightRatio={0.62}
        onClose={() => router.back()}
      >
        <View style={styles.scroll}>
          <EmptyState
            illustration="permissions"
            title="Access Restricted"
            message="Funding payroll treasury accounts requires Payroll Management or Workspace Administrator privileges."
            actionLabel="Close"
            onAction={() => router.back()}
          />
        </View>
      </BottomSheetFrame>
    );
  }

  return (
    <BottomSheetFrame
      title="Top Up Account"
      variant="sheet"
      heightRatio={0.91}
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: confirmedTransfer ? 'Done' : 'Schedule Transfer',
        disabled: createTopUpMutation.isPending || accounts.length === 0,
        onPress: handleSubmit,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        extraScrollHeight={120}
      >
        {isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : accountsQuery.isError && liquidityQuery.isError ? (
          <ErrorState
            message="Unable to load treasury accounts."
            onRetry={() => {
              void accountsQuery.refetch();
              void liquidityQuery.refetch();
            }}
          />
        ) : accounts.length === 0 ? (
          <EmptyState
            appearance="filled"
            accent="primary"
            backdrop="floor"
            illustration="bank-accounts"
            title="No Corporate Bank Accounts"
            message="Add your Payroll Operating and Reserve bank accounts in Corporate Treasury before scheduling a top-up."
            actionLabel="Close"
            onAction={() => router.back()}
          />
        ) : (
          <>
            {feedback ? (
              <Animated.View
                entering={reducedMotion ? undefined : FadeInDown.duration(200)}
                layout={reducedMotion ? undefined : LinearTransition.springify().damping(18)}
              >
                <ExplainabilityNote
                  tone={feedback.tone}
                  message={feedback.message}
                  actionLabel={feedback.tone === 'danger' ? 'Dismiss' : undefined}
                  onActionPress={feedback.tone === 'danger' ? () => setFeedback(null) : undefined}
                />
              </Animated.View>
            ) : null}

            {/* Confirmation State */}
            {confirmedTransfer ? (
              <Animated.View
                entering={reducedMotion ? undefined : FadeInDown.duration(220)}
                style={styles.stack}
              >
                <PaydeskSectionCard
                  title="Transfer Scheduled"
                  subtitle={`Reference ${asStr(confirmedTransfer.referenceNumber, 'TOPUP')}`}
                  icon="checkmark.circle"
                  statusPill={{
                    label:
                      asStr(confirmedTransfer.status) === 'pending_approval'
                        ? 'Pending Dual Approval'
                        : 'Scheduled',
                    tone:
                      asStr(confirmedTransfer.status) === 'pending_approval'
                        ? 'warning'
                        : 'ready',
                  }}
                  noPadding
                >
                  <PaydeskDetailRow
                    icon="building"
                    iconTone="neutral"
                    title="From Account"
                    subtitle={asStr(fromAccount?.bankName)}
                    value={asStr(fromAccount?.accountLabel, 'Source')}
                  />
                  <PaydeskDetailRow
                    icon="banknote"
                    iconTone="ready"
                    title="To Account"
                    subtitle={asStr(toAccount?.bankName)}
                    value={asStr(toAccount?.accountLabel, 'Destination')}
                  />
                  <PaydeskDetailRow
                    icon="wallet"
                    iconTone="pending"
                    title="Transfer Amount"
                    value={formatCurrency(asNum(confirmedTransfer.amount, parsedAmount), currency)}
                  />
                  <PaydeskDetailRow
                    icon="calendar"
                    iconTone="neutral"
                    title="Scheduled Settlement"
                    subtitle={asStr(confirmedTransfer.purpose, purpose)}
                    value={formatShortDate(confirmedTransfer.scheduledFor)}
                    showSeparator={false}
                  />
                </PaydeskSectionCard>

                <AppButton
                  label="Done"
                  variant="primary"
                  onPress={() => router.back()}
                />
              </Animated.View>
            ) : (
              <>
                {/* Guided From Account -> To Account Selector */}
                <PaydeskSectionCard
                  title="From Account"
                  subtitle="Select source funding bank account"
                  icon="building"
                >
                  <View style={styles.accountOptionList}>
                    {accounts.map((acc) => {
                      const accId = asStr(acc.id);
                      const selected = accId === resolvedFromId;
                      return (
                        <Pressable
                          key={`from-${accId}`}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => {
                            void impactLight();
                            setFromAccountIdDraft(accId);
                            if (accId === resolvedToId) {
                              const alt = accounts.find((a) => asStr(a.id) !== accId);
                              if (alt) setToAccountIdDraft(asStr(alt.id));
                            }
                          }}
                          style={({ pressed }) => [
                            styles.accountChoice,
                            {
                              backgroundColor: selected
                                ? theme.bgInfoSoft
                                : pressed
                                  ? highlightColor
                                  : theme.bgCanvas,
                              borderColor: selected ? theme.accentInfo : theme.border,
                            },
                          ]}
                        >
                          <View style={styles.flex}>
                            <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
                              {asStr(acc.accountLabel || acc.bankName)}
                            </AppText>
                            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                              {asStr(acc.bankName)} · {asStr(acc.accountNumberMasked, '••••')}
                            </AppText>
                          </View>
                          <AppText variant="bodySemiBold" color={theme.textPrimary} tabular>
                            {formatCompactCurrency(asNum(acc.balance, 0), currency)}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Directional Bridge Indicator */}
                  <View style={styles.bridgeRow}>
                    <View style={[styles.bridgeLine, { backgroundColor: theme.border }]} />
                    <View
                      style={[
                        styles.bridgeBadge,
                        { backgroundColor: theme.bgBrandSoft, borderColor: theme.border },
                      ]}
                    >
                      <AppSymbol
                        name="arrow.triangle.2.circlepath"
                        size={14}
                        color={theme.brandPrimary}
                        weight="semibold"
                      />
                      <AppText variant="micro" color={theme.brandPrimary}>
                        TO DESTINATION
                      </AppText>
                    </View>
                    <View style={[styles.bridgeLine, { backgroundColor: theme.border }]} />
                  </View>

                  <View style={styles.accountOptionList}>
                    {accounts.map((acc) => {
                      const accId = asStr(acc.id);
                      const selected = accId === resolvedToId;
                      return (
                        <Pressable
                          key={`to-${accId}`}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => {
                            void impactLight();
                            setToAccountIdDraft(accId);
                            if (accId === resolvedFromId) {
                              const alt = accounts.find((a) => asStr(a.id) !== accId);
                              if (alt) setFromAccountIdDraft(asStr(alt.id));
                            }
                          }}
                          style={({ pressed }) => [
                            styles.accountChoice,
                            {
                              backgroundColor: selected
                                ? theme.bgSuccessSoft
                                : pressed
                                  ? highlightColor
                                  : theme.bgCanvas,
                              borderColor: selected ? theme.success : theme.border,
                            },
                          ]}
                        >
                          <View style={styles.flex}>
                            <View style={styles.titleLine}>
                              <AppText
                                variant="bodySemiBold"
                                color={theme.textPrimary}
                                numberOfLines={1}
                                style={styles.flexShrink}
                              >
                                {asStr(acc.accountLabel || acc.bankName)}
                              </AppText>
                              {acc.isPrimary ? (
                                <PaydeskStatusPill label="Payroll" tone="ready" showDot={false} />
                              ) : null}
                            </View>
                            <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                              {asStr(acc.bankName)} · {asStr(acc.accountNumberMasked, '••••')}
                            </AppText>
                          </View>
                          <AppText variant="bodySemiBold" color={theme.textPrimary} tabular>
                            {formatCompactCurrency(asNum(acc.balance, 0), currency)}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </PaydeskSectionCard>

                {/* Transfer Amount & Schedule */}
                <PaydeskSectionCard
                  title="Transfer Amount & Schedule"
                  subtitle="Enter funding amount and settlement timing"
                  icon="banknote"
                >
                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Top-Up Amount ({currency}) *
                    </AppText>
                    <TextInput
                      value={amountText}
                      onChangeText={setAmountText}
                      placeholder="500000"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      keyboardType="number-pad"
                      autoCapitalize="none"
                      returnKeyType="next"
                      onSubmitEditing={() => purposeRef.current?.focus()}
                      style={[
                        styles.amountInput,
                        {
                          backgroundColor: theme.bgCanvas,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />

                    <View style={styles.pillGrid}>
                      {shortfall > 0 ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            void impactLight();
                            setAmountText(String(Math.ceil(shortfall)));
                          }}
                          style={({ pressed }) => [
                            styles.presetChip,
                            {
                              backgroundColor:
                                parsedAmount === Math.ceil(shortfall)
                                  ? theme.danger
                                  : pressed
                                    ? highlightColor
                                    : theme.bgDangerSoft,
                              borderColor: theme.danger,
                            },
                          ]}
                        >
                          <AppText
                            variant="micro"
                            color={
                              parsedAmount === Math.ceil(shortfall)
                                ? theme.textOnBrand
                                : theme.danger
                            }
                            tabular
                          >
                            Cover Shortfall ({formatCompactCurrency(shortfall, currency)})
                          </AppText>
                        </Pressable>
                      ) : null}

                      {amountPresets.map((p) => {
                        const active = parsedAmount === p.value;
                        return (
                          <Pressable
                            key={p.label}
                            accessibilityRole="button"
                            onPress={() => {
                              void impactLight();
                              setAmountText(String(p.value));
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
                              variant="micro"
                              color={active ? theme.textOnBrand : theme.textSecondary}
                              tabular
                            >
                              +{p.label}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Settlement Timing
                    </AppText>
                    <View style={styles.pillGrid}>
                      {SCHEDULE_OPTIONS.map((opt) => {
                        const active = scheduleKey === opt.key;
                        return (
                          <Pressable
                            key={opt.key}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => {
                              void impactLight();
                              setScheduleKey(opt.key);
                            }}
                            style={({ pressed }) => [
                              styles.schedulePill,
                              {
                                backgroundColor: active
                                  ? theme.brandPrimary
                                  : pressed
                                    ? highlightColor
                                    : theme.bgCanvas,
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
                  </View>

                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Transfer Reference / Purpose
                    </AppText>
                    <TextInput
                      ref={purposeRef}
                      value={purpose}
                      onChangeText={setPurpose}
                      placeholder="Payroll account funding top-up"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      keyboardType="default"
                      autoCapitalize="sentences"
                      returnKeyType="done"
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
                </PaydeskSectionCard>

                {/* Real-Time Pre / Post Balance Preview */}
                <PaydeskSectionCard
                  title="Real-Time Balance Impact"
                  subtitle="Projected pre/post balances and payday coverage"
                  icon="wallet"
                >
                  <View
                    style={[
                      styles.flushBox,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <PaydeskDetailRow
                      icon="building"
                      iconTone={insufficientSource ? 'blocked' : 'neutral'}
                      title={`From · ${asStr(fromAccount?.accountLabel, 'Source')}`}
                      subtitle={`Pre: ${formatCurrency(fromPreBalance, currency)}`}
                      value={`Post: ${formatCurrency(fromPostBalance, currency)}`}
                      valueTone={fromPostBalance < 0 ? 'blocked' : 'neutral'}
                    />
                    <PaydeskDetailRow
                      icon="banknote"
                      iconTone="ready"
                      title={`To · ${asStr(toAccount?.accountLabel, 'Destination')}`}
                      subtitle={`Pre: ${formatCurrency(toPreBalance, currency)}`}
                      value={`Post: ${formatCurrency(toPostBalance, currency)}`}
                      valueTone="ready"
                      showSeparator={false}
                    />
                  </View>

                  {neededNextPayday > 0 ? (
                    <View style={styles.coverageBlock}>
                      <View style={styles.coverageHeader}>
                        <AppText variant="captionSemiBold" color={theme.textSecondary}>
                          Projected Next Payday Coverage
                        </AppText>
                        <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                          {postPaydayCoveragePct}%
                        </AppText>
                      </View>
                      <HatchedBar
                        value={postPaydayCoveragePct}
                        max={100}
                        tone={postPaydayCoveragePct >= 100 ? 'success' : 'amber'}
                        height={10}
                      />
                    </View>
                  ) : null}

                  {insufficientSource ? (
                    <ExplainabilityNote
                      tone="danger"
                      icon="exclamationmark.circle"
                      title="Source Account Exceeds Reported Balance"
                      message={`Requested ${formatCurrency(parsedAmount, currency)} exceeds last synced source balance (${formatCurrency(fromPreBalance, currency)}). Verify funds before executing.`}
                    />
                  ) : null}

                  {requiresDualApproval ? (
                    <ExplainabilityNote
                      tone="warning"
                      icon="shield.alert"
                      title="Dual-Approval Guardrail Active"
                      message={`Transfers at or above ${formatCurrency(dualApprovalThreshold, currency)} require second-approver sign-off (CFO / Finance) before bank release.`}
                    />
                  ) : (
                    <ExplainabilityNote
                      tone="info"
                      icon="shield.checkmark"
                      title="Single-Approval Instant Scheduling"
                      message={`Below the ${formatCurrency(dualApprovalThreshold, currency)} dual-approval threshold. Transfer schedules immediately upon confirmation.`}
                    />
                  )}
                </PaydeskSectionCard>

                <AppButton
                  label={
                    createTopUpMutation.isPending
                      ? 'Scheduling Transfer...'
                      : requiresDualApproval
                        ? `Request Dual-Approved Top-Up (${formatCompactCurrency(parsedAmount, currency)})`
                        : `Confirm & Schedule ${formatCompactCurrency(parsedAmount, currency)}`
                  }
                  variant="primary"
                  loading={createTopUpMutation.isPending}
                  disabled={parsedAmount <= 0}
                  icon={
                    <AppSymbol
                      name="checkmark.circle"
                      size={16}
                      color={theme.textOnBrand}
                      filled
                    />
                  }
                  onPress={handleSubmit}
                />
              </>
            )}
          </>
        )}
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: Spacing.lg, paddingBottom: 40, gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  flexShrink: { flexShrink: 1 },
  stack: { gap: 14 },
  accountOptionList: { gap: 8 },
  accountChoice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bridgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 2,
  },
  bridgeLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  bridgeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fieldGroup: { gap: 6 },
  amountInput: {
    height: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontFamily: FontFamily.bold,
    fontSize: 20,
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
  pillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  schedulePill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  flushBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  coverageBlock: { gap: 6 },
  coverageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
