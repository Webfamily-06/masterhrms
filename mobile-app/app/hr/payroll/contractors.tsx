import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { AppText } from '@/components/ui/app-text';
import { PdfFileIcon } from '@/components/ui/file-type-icon';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  MotionPresence,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { notifyError } from '@/utils/haptics';

const WITHHOLDING_SECTIONS = [
  { code: '194J', rate: 10, label: '194J · 10%' },
  { code: '194C', rate: 2, label: '194C · 2%' },
  { code: '1099', rate: 0, label: '1099-NEC · 0%' },
] as const;

function batchStatusTone(status: string): PaydeskStatusTone {
  const s = status.toLowerCase();
  if (s === 'paid' || s === 'settled') return 'ready';
  if (s === 'approved') return 'pending';
  if (s === 'draft') return 'warning';
  return 'neutral';
}

export default function ContractorPaymentsScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [serviceCategory, setServiceCategory] = useState('Engineering Consulting');
  const [email, setEmail] = useState('');
  const [taxId, setTaxId] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [withholdingSection, setWithholdingSection] = useState('194J');
  const [withholdingRatePct, setWithholdingRatePct] = useState('10');

  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(
    null
  );
  const lastNoticeRef = useRef<{ tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;
  const [createBtnState, setCreateBtnState] = useState<MorphButtonState>('idle');
  const [batchBtnState, setBatchBtnState] = useState<Record<string, MorphButtonState>>({});
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  const contractorsQuery = useQuery({
    queryKey: ['paydesk-contractors'],
    queryFn: () => paydeskApi.getContractors(),
    staleTime: 15_000,
  });

  const batchesQuery = useQuery({
    queryKey: ['paydesk-contractor-batches'],
    queryFn: () => paydeskApi.getContractorBatches(),
    staleTime: 15_000,
  });

  const createContractorMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => paydeskApi.createContractor(payload),
    onMutate: () => setCreateBtnState('loading'),
    onSuccess: async () => {
      setCreateBtnState('success');
      timersRef.current.push(
        setTimeout(() => {
          setCreateBtnState('idle');
          setShowAddForm(false);
        }, 900)
      );
      setName('');
      setEmail('');
      setTaxId('');
      setBankName('');
      setBankAccount('');
      setNotice({ tone: 'success', text: 'Contractor profile created and ready for batch payout.' });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-contractors'] });
    },
    onError: (err: unknown) => {
      setCreateBtnState('error');
      timersRef.current.push(setTimeout(() => setCreateBtnState('idle'), 2400));
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to add contractor.',
      });
    },
  });

  const approveBatchMutation = useMutation({
    mutationFn: (batchId: string) => paydeskApi.approveContractorBatch(batchId),
    onMutate: (batchId) => setBatchBtnState((p) => ({ ...p, [batchId]: 'loading' })),
    onSuccess: async (_res, batchId) => {
      setBatchBtnState((p) => ({ ...p, [batchId]: 'success' }));
      timersRef.current.push(
        setTimeout(() => setBatchBtnState((p) => ({ ...p, [batchId]: 'idle' })), 1800)
      );
      setNotice({ tone: 'success', text: 'Contractor payout batch approved.' });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-contractor-batches'] });
    },
    onError: (err: unknown, batchId) => {
      setBatchBtnState((p) => ({ ...p, [batchId]: 'error' }));
      timersRef.current.push(
        setTimeout(() => setBatchBtnState((p) => ({ ...p, [batchId]: 'idle' })), 2400)
      );
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to approve contractor batch.',
      });
    },
  });

  const payBatchMutation = useMutation({
    mutationFn: (batchId: string) => paydeskApi.payContractorBatch(batchId),
    onMutate: (batchId) => setBatchBtnState((p) => ({ ...p, [batchId]: 'loading' })),
    onSuccess: async (_res, batchId) => {
      setBatchBtnState((p) => ({ ...p, [batchId]: 'success' }));
      timersRef.current.push(
        setTimeout(() => setBatchBtnState((p) => ({ ...p, [batchId]: 'idle' })), 1800)
      );
      setNotice({ tone: 'success', text: 'Contractor batch disbursed and marked paid.' });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-contractor-batches'] });
    },
    onError: (err: unknown, batchId) => {
      setBatchBtnState((p) => ({ ...p, [batchId]: 'error' }));
      timersRef.current.push(
        setTimeout(() => setBatchBtnState((p) => ({ ...p, [batchId]: 'idle' })), 2400)
      );
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to pay contractor batch.',
      });
    },
  });

  const contractors = useMemo(() => contractorsQuery.data || [], [contractorsQuery.data]);
  const batches = useMemo(() => batchesQuery.data || [], [batchesQuery.data]);
  const currency = asStr(contractors[0]?.currency, 'INR');

  const totals = useMemo(() => {
    let gross = 0;
    let withheld = 0;
    let net = 0;
    let pendingBatches = 0;
    for (const b of batches) {
      gross += asNum(b.totalGross, 0);
      withheld += asNum(b.totalTaxWithheld, 0);
      net += asNum(b.totalNet, 0);
      if (asStr(b.status).toLowerCase() !== 'paid') pendingBatches += 1;
    }
    return { gross, withheld, net, pendingBatches };
  }, [batches]);

  const upcomingDepositDate = useMemo(() => {
    const firstWithDue = batches.find((b) => Boolean(b.depositDueDate));
    if (firstWithDue) return formatShortDate(firstWithDue.depositDueDate);
    const now = new Date();
    const next7 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 7));
    return next7.toISOString().slice(0, 10);
  }, [batches]);

  const handleAddContractor = () => {
    const cleanName = name.trim();
    if (!cleanName) {
      notifyError();
      setNotice({ tone: 'warning', text: 'Enter contractor or vendor legal name.' });
      return;
    }
    createContractorMutation.mutate({
      name: cleanName,
      serviceCategory: serviceCategory.trim() || 'Professional Services',
      email: email.trim() || undefined,
      taxId: taxId.trim().toUpperCase() || undefined,
      bankName: bankName.trim() || undefined,
      bankAccount: bankAccount.trim() || undefined,
      withholdingSection,
      withholdingRatePct: Number(withholdingRatePct) || 0,
      currency,
    });
  };

  const isLoading = contractorsQuery.isLoading && batchesQuery.isLoading;

  return (
    <View style={[styles.screen, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Contractor Payments',
          headerLargeTitleEnabled: false,
        }}
      />
      <LiquidGlassBackdrop />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={contractorsQuery.isRefetching || batchesQuery.isRefetching}
            onRefresh={() => {
              void contractorsQuery.refetch();
              void batchesQuery.refetch();
            }}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={
                lastNoticeRef.current.tone === 'success'
                  ? 'success'
                  : lastNoticeRef.current.tone === 'warning'
                    ? 'warning'
                    : 'danger'
              }
              message={lastNoticeRef.current.text}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        <SkeletonCrossfade isLoading={isLoading} skeleton={<PayrollSkeleton />}>
          {contractorsQuery.isError && batchesQuery.isError ? (
            <ErrorState
              message={
                contractorsQuery.error instanceof Error
                  ? contractorsQuery.error.message
                  : 'Unable to load contractor payouts.'
              }
              onRetry={() => {
                void contractorsQuery.refetch();
                void batchesQuery.refetch();
              }}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* KPIs */}
              <StaggerReveal index={0}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Contractors"
                    value={String(contractors.length)}
                    subtitle={`${totals.pendingBatches} open batch${totals.pendingBatches === 1 ? '' : 'es'}`}
                    icon="briefcase"
                    iconTone="pending"
                  />
                  <PaydeskKpiTile
                    label="Net Payouts"
                    value={formatCompactCurrency(totals.net, currency)}
                    subtitle={`TDS ${formatCompactCurrency(totals.withheld, currency)}`}
                    icon="banknote"
                    iconTone="ready"
                  />
                </View>
              </StaggerReveal>

              {/* Quick Add Contractor Inline Form */}
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="Active Contractors"
                  subtitle="Vendors & freelancers with automatic withholding tax"
                  icon="person.2"
                  actionLabel={showAddForm ? 'Close' : 'Quick Add'}
                  actionIcon={showAddForm ? 'xmark' : 'plus'}
                  onActionPress={() => setShowAddForm((prev) => !prev)}
                  noPadding
                >
                  <MotionPresence visible={showAddForm}>
                    <View
                      style={[
                        styles.inlineForm,
                        { backgroundColor: theme.bgSurfaceAlt, borderBottomColor: theme.borderSubtle },
                      ]}
                    >
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                        New Contractor Profile
                      </AppText>

                      <TextInput
                        value={name}
                        onChangeText={setName}
                        placeholder="Contractor / Agency legal name"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="name"
                        textContentType="name"
                        keyboardType="default"
                        autoCapitalize="words"
                        returnKeyType="next"
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.bgSurface,
                            borderColor: theme.border,
                            color: theme.textPrimary,
                          },
                        ]}
                      />

                      <View style={styles.twoColRow}>
                        <TextInput
                          value={serviceCategory}
                          onChangeText={setServiceCategory}
                          placeholder="Service category"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="default"
                          autoCapitalize="words"
                          returnKeyType="next"
                          style={[
                            styles.input,
                            styles.flexOne,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                        <TextInput
                          value={taxId}
                          onChangeText={setTaxId}
                          placeholder="PAN / Tax ID"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="default"
                          autoCapitalize="characters"
                          returnKeyType="next"
                          style={[
                            styles.input,
                            styles.flexOne,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                      </View>

                      <TextInput
                        value={email}
                        onChangeText={setEmail}
                        placeholder="Remittance email (optional)"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="email"
                        textContentType="emailAddress"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        returnKeyType="next"
                        style={[
                          styles.input,
                          {
                            backgroundColor: theme.bgSurface,
                            borderColor: theme.border,
                            color: theme.textPrimary,
                          },
                        ]}
                      />

                      <View style={styles.twoColRow}>
                        <TextInput
                          value={bankName}
                          onChangeText={setBankName}
                          placeholder="Bank name"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="default"
                          autoCapitalize="words"
                          returnKeyType="next"
                          style={[
                            styles.input,
                            styles.flexOne,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                        <TextInput
                          value={bankAccount}
                          onChangeText={setBankAccount}
                          placeholder="Account number"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="number-pad"
                          autoCapitalize="none"
                          returnKeyType="done"
                          style={[
                            styles.input,
                            styles.flexOne,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                      </View>

                      <MorphSegmentedControl<string>
                        value={withholdingSection}
                        onChange={(code) => {
                          setWithholdingSection(code);
                          const match = WITHHOLDING_SECTIONS.find((s) => s.code === code);
                          if (match) setWithholdingRatePct(String(match.rate));
                        }}
                        options={WITHHOLDING_SECTIONS.map((s) => ({
                          value: s.code,
                          label: s.label,
                        }))}
                      />

                      <MorphActionButton
                        state={createBtnState}
                        idleLabel="Save Contractor"
                        loadingLabel="Saving…"
                        successLabel="Contractor Added"
                        errorLabel="Retry Save"
                        icon="checkmark.circle"
                        onPress={handleAddContractor}
                      />
                    </View>
                  </MotionPresence>

                  {contractors.length === 0 ? (
                    <View style={styles.emptyPad}>
                      <EmptyState
                        compact
                        title="No Active Contractors"
                        message="Add freelancers, agencies, or consultants to compute withholding tax and release payout batches."
                        illustration="teams"
                        appearance="filled"
                        accent="primary"
                        backdrop="floor"
                        actionLabel="Quick Add Contractor"
                        onAction={() => setShowAddForm(true)}
                      />
                    </View>
                  ) : (
                    contractors.map((c, idx) => (
                      <PaydeskDetailRow
                        key={asStr(c.id, String(idx))}
                        title={asStr(c.name, 'Contractor')}
                        subtitle={`${asStr(c.serviceCategory, 'Consulting')} · ${asStr(c.bankName, 'Bank')} ${asStr(c.bankAccountMasked, '')}`.trim()}
                        icon="briefcase"
                        iconTone="pending"
                        statusPill={{
                          label: `${asStr(c.withholdingSection, '194J')} (${asNum(c.withholdingRatePct, 10)}%)`,
                          tone: 'neutral',
                        }}
                        showChevron={false}
                        showSeparator={idx < contractors.length - 1}
                      />
                    ))
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Payout Batches */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Payout Batches"
                  subtitle="Gross, TDS/Withholding %, Net & 1-tap Approve / Pay"
                  icon="banknote"
                  statusPill={{ label: `${batches.length} batches`, tone: 'neutral' }}
                >
                  {batches.length === 0 ? (
                    <EmptyState
                      compact
                      title="No Contractor Batches Yet"
                      message="Scheduled contractor payout batches will appear here for Finance approval and disbursement."
                      illustration="receipts"
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                    />
                  ) : (
                    <View style={styles.batchList}>
                      {batches.map((batch, idx) => {
                        const bId = asStr(batch.id, `cb-${idx}`);
                        const status = asStr(batch.status, 'draft').toLowerCase();
                        const tone = batchStatusTone(status);
                        const totalGross = asNum(batch.totalGross, 0);
                        const totalTax = asNum(batch.totalTaxWithheld, 0);
                        const totalNet = asNum(batch.totalNet, 0);
                        const effRate =
                          totalGross > 0 ? Math.round((totalTax / totalGross) * 1000) / 10 : 0;
                        const batchItems = Array.isArray(batch.items)
                          ? (batch.items as Array<Record<string, unknown>>)
                          : [];

                        return (
                          <View
                            key={bId}
                            style={[
                              styles.batchCard,
                              { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
                            ]}
                          >
                            <View style={styles.batchHeader}>
                              <View style={styles.flexOne}>
                                <AppText variant="bodySemiBold" color={theme.textPrimary}>
                                  {asStr(batch.title, 'Contractor Batch')}
                                </AppText>
                                <AppText variant="micro" color={theme.textSecondary}>
                                  Pay date {formatShortDate(batch.payDate)} · {batchItems.length}{' '}
                                  item{batchItems.length === 1 ? '' : 's'}
                                </AppText>
                              </View>
                              <PaydeskStatusPill label={status.toUpperCase()} tone={tone} />
                            </View>

                            <View
                              style={[
                                styles.metricsStrip,
                                {
                                  backgroundColor: theme.bgSurface,
                                  borderColor: theme.borderSubtle,
                                },
                              ]}
                            >
                              <View style={styles.metricCell}>
                                <AppText variant="micro" color={theme.textMuted}>
                                  GROSS
                                </AppText>
                                <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                                  {formatCompactCurrency(totalGross, currency)}
                                </AppText>
                              </View>
                              <View style={styles.metricCell}>
                                <AppText variant="micro" color={theme.textMuted}>
                                  TDS ({effRate}%)
                                </AppText>
                                <AppText variant="captionSemiBold" color={theme.warning} tabular>
                                  -{formatCompactCurrency(totalTax, currency)}
                                </AppText>
                              </View>
                              <View style={styles.metricCell}>
                                <AppText variant="micro" color={theme.textMuted}>
                                  NET PAYABLE
                                </AppText>
                                <AppText variant="captionSemiBold" color={theme.success} tabular>
                                  {formatCompactCurrency(totalNet, currency)}
                                </AppText>
                              </View>
                            </View>

                            {status === 'draft' ? (
                              <MorphActionButton
                                state={batchBtnState[bId] ?? 'idle'}
                                idleLabel="Approve Batch"
                                loadingLabel="Approving…"
                                successLabel="Approved"
                                errorLabel="Retry Approve"
                                icon="checkmark.circle"
                                onPress={() => approveBatchMutation.mutate(bId)}
                              />
                            ) : status === 'approved' ? (
                              <MorphActionButton
                                state={batchBtnState[bId] ?? 'idle'}
                                idleLabel="Pay Contractor Batch"
                                loadingLabel="Disbursing…"
                                successLabel="Paid"
                                errorLabel="Retry Payment"
                                icon="banknote"
                                onPress={() => payBatchMutation.mutate(bId)}
                              />
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Compliance Schedule Card */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Withholding Compliance Schedule"
                  subtitle="Upcoming TDS / statutory remittance & quarterly returns"
                  icon="shield.checkmark"
                  noPadding
                >
                  <PaydeskDetailRow
                    title="TDS Challan 281 Deposit (Sec 194J / 194C)"
                    subtitle="Statutory remittance due by 7th of following month"
                    icon="calendar"
                    iconTone="warning"
                    value={upcomingDepositDate}
                    showChevron={false}
                  />
                  <PaydeskDetailRow
                    title="Accumulated Withholding Liability"
                    subtitle="Across active contractor payout batches"
                    icon="percent"
                    iconTone="pending"
                    value={formatCurrency(totals.withheld, currency)}
                    showChevron={false}
                  />
                  <PaydeskDetailRow
                    title="Quarterly Form 26Q / 1099-NEC Certificates"
                    subtitle="Auto-generated from settled contractor vouchers"
                    iconNode={<PdfFileIcon size={20} />}
                    iconTone="ready"
                    value="Ready"
                    valueTone="ready"
                    showChevron={false}
                    showSeparator={false}
                  />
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
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  inlineForm: {
    padding: Spacing.lg,
    gap: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  input: {
    height: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontFamily: FontFamily.regular,
    fontSize: 14,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  sectionChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 2,
  },
  secChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emptyPad: {
    padding: Spacing.lg,
  },
  batchList: {
    gap: Spacing.md,
  },
  batchCard: {
    padding: 14,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  batchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  metricsStrip: {
    flexDirection: 'row',
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: Spacing.sm,
  },
  metricCell: {
    flex: 1,
    gap: 2,
  },
});
