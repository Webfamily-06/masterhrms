import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  asNum,
  asStr,
  formatCurrency,
  formatShortDate,
  statusTone,
  todayIsoDate,
} from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView, SpringPressable } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { MasterHrmsHeroBanner, MasterHrmsQuickActionRow } from '@/components/ui/masterhrms-page-kit';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { PayrollSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import {
  type BankSplitAccountInput,
  type PaycheckSplitPreviewResult,
  phase3Service,
} from '@/services/phase3.service';
import { useAppStore } from '@/store/app-store';
import { showFloatingNotice } from '@/store/floating-dock-store';
import { concentricRadius, LayoutGrid, Radius } from '@/theme/tokens';
import { downloadAuthenticatedPdf } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessEssModule, canAccessHrModule } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

type PayTabScope = 'payslips' | 'fbp' | 'splits';

interface EditableBankSplit extends BankSplitAccountInput {
  localId: string;
}

const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export default function PayTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const canAccessHr = isHrUser(user);
  const isHrMode = activeWorkspaceMode === 'hr' && canAccessHr;
  const ewaEnabled = canAccessEssModule(user, 'ewa');

  const [scope, setScope] = useState<PayTabScope>('payslips');
  const [balanceHidden, setBalanceHidden] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // ── FBP Declaration & Claim local draft state ──────────────────────────
  const [fbpDraftAmounts, setFbpDraftAmounts] = useState<Record<string, string>>({});
  const [fbpDraftDirty, setFbpDraftDirty] = useState(false);
  const [claimComponent, setClaimComponent] = useState<string>('');
  const [claimAmount, setClaimAmount] = useState<string>('');
  const [claimBillNumber, setClaimBillNumber] = useState<string>('');
  const [claimBillDate, setClaimBillDate] = useState<string>(todayIsoDate());
  const [claimNotes, setClaimNotes] = useState<string>('');
  const [fbpFeedback, setFbpFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // ── Multi-Bank Split local editor & live preview state ─────────────────
  const [splitRows, setSplitRows] = useState<EditableBankSplit[]>([]);
  const [splitsDirty, setSplitsDirty] = useState(false);
  const [previewNetPayInput, setPreviewNetPayInput] = useState<string>('');
  const [livePreview, setLivePreview] = useState<PaycheckSplitPreviewResult | null>(null);
  const [splitFeedback, setSplitFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // ── Queries ────────────────────────────────────────────────────────────
  const payslipsQuery = useQuery({
    queryKey: ['ess-payslips'],
    queryFn: () => hrmsApi.getPayslips(),
    staleTime: 0,
  });

  const fbpQuery = useQuery({
    queryKey: ['phase3-me-fbp'],
    queryFn: () => phase3Service.getFbpDashboard(),
    enabled: scope === 'fbp',
  });

  const splitsQuery = useQuery({
    queryKey: ['phase3-me-bank-splits'],
    queryFn: () => phase3Service.getBankSplits(),
    enabled: scope === 'splits',
  });

  // Sync FBP declaration drafts on initial load
  useEffect(() => {
    const dash = fbpQuery.data;
    if (!dash || fbpDraftDirty) return;
    const map: Record<string, string> = {};
    for (const c of dash.componentBalances || []) {
      map[c.code] = String(Math.round(c.declaredAnnual || 0));
    }
    setFbpDraftAmounts(map);
    if (!claimComponent && dash.componentBalances?.length) {
      const declaredFirst = dash.componentBalances.find((c) => c.declaredAnnual > 0);
      setClaimComponent(declaredFirst?.code || dash.componentBalances[0].code);
    }
  }, [claimComponent, fbpDraftDirty, fbpQuery.data]);

  // Sync Bank Splits drafts on initial load
  useEffect(() => {
    const data = splitsQuery.data;
    if (!data || splitsDirty) return;
    setSplitRows(
      (data.splits || []).map((s, idx) => ({
        localId: s.id || `split-${idx}`,
        id: s.id,
        accountHolder: s.accountHolder || user?.fullName || '',
        bankName: s.bankName || '',
        accountNumber: s.accountNumberMasked || s.accountNumber || '',
        ifsc: s.ifsc || '',
        splitType: s.splitType || 'percentage',
        value: Number(s.value ?? 0),
        isPrimary: Boolean(s.isPrimary),
      }))
    );
    if (!previewNetPayInput && data.latestNetPay > 0) {
      setPreviewNetPayInput(String(Math.round(data.latestNetPay)));
    }
    setLivePreview(data.preview || null);
  }, [previewNetPayInput, splitsDirty, splitsQuery.data, user?.fullName]);

  // ── Mutations ──────────────────────────────────────────────────────────
  const saveFbpMutation = useMutation({
    mutationFn: async () => {
      const dash = fbpQuery.data;
      if (!dash) throw new Error('FBP configuration is not loaded yet.');
      const allocations = dash.componentBalances.map((c) => ({
        componentCode: c.code,
        annualAmount: Math.max(0, Number(fbpDraftAmounts[c.code] || 0)),
      }));
      return phase3Service.saveFbpDeclaration({
        financialYear: dash.financialYear,
        allocations,
      });
    },
    onSuccess: (updated) => {
      void notifySuccess();
      setFbpDraftDirty(false);
      queryClient.setQueryData(['phase3-me-fbp'], updated);
      setFbpFeedback({ tone: 'success', text: 'FBP annual declaration saved.' });
      showFloatingNotice({
        title: 'FBP Declaration Saved',
        message: `Declared ${formatCurrency(updated.envelope.totalDeclared)} for FY ${updated.financialYear}.`,
        tone: 'success',
      });
    },
    onError: (err: unknown) => {
      void notifyError();
      const msg = err instanceof Error ? err.message : 'Unable to save FBP declaration.';
      setFbpFeedback({ tone: 'error', text: msg });
    },
  });

  const submitFbpClaimMutation = useMutation({
    mutationFn: async () => {
      const amt = Number(claimAmount);
      if (!claimComponent) throw new Error('Select an FBP component first.');
      if (!Number.isFinite(amt) || amt <= 0) throw new Error('Enter a valid positive claim amount.');
      return phase3Service.submitFbpClaim({
        financialYear: fbpQuery.data?.financialYear,
        componentCode: claimComponent,
        amount: amt,
        billNumber: claimBillNumber.trim() || undefined,
        billDate: claimBillDate.trim() || todayIsoDate(),
        notes: claimNotes.trim() || undefined,
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      setClaimAmount('');
      setClaimBillNumber('');
      setClaimNotes('');
      setFbpFeedback({ tone: 'success', text: 'FBP reimbursement claim submitted for review.' });
      showFloatingNotice({
        title: 'FBP Claim Submitted',
        message: 'Your reimbursement bill is queued for payroll verification.',
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['phase3-me-fbp'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      const msg = err instanceof Error ? err.message : 'Unable to submit FBP claim.';
      setFbpFeedback({ tone: 'error', text: msg });
    },
  });

  const previewSplitsMutation = useMutation({
    mutationFn: async () => {
      const net = Number(previewNetPayInput || splitsQuery.data?.latestNetPay || 50000);
      if (!Number.isFinite(net) || net < 0) throw new Error('Enter a valid monthly Net Pay amount.');
      const payload: BankSplitAccountInput[] = splitRows.map((row) => ({
        id: row.id,
        accountHolder: row.accountHolder.trim() || user?.fullName || 'Employee',
        bankName: row.bankName.trim() || 'Bank Account',
        accountNumber: row.accountNumber.trim() || 'XXXX0000',
        ifsc: row.ifsc.trim().toUpperCase(),
        splitType: row.splitType,
        value: Number(row.value) || 0,
        isPrimary: row.isPrimary,
      }));
      return phase3Service.previewBankSplits(net, payload);
    },
    onSuccess: (res) => {
      impactLight();
      setLivePreview(res.preview);
      setSplitFeedback({ tone: 'success', text: 'Live paycheck split preview updated.' });
    },
    onError: (err: unknown) => {
      void notifyError();
      setSplitFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to preview bank splits.',
      });
    },
  });

  const saveSplitsMutation = useMutation({
    mutationFn: async () => {
      if (splitRows.length === 0) throw new Error('Add at least one bank account.');
      const payload: BankSplitAccountInput[] = splitRows.map((row) => ({
        id: row.id,
        accountHolder: row.accountHolder.trim(),
        bankName: row.bankName.trim(),
        accountNumber: row.accountNumber.trim(),
        ifsc: row.ifsc.trim().toUpperCase(),
        splitType: row.splitType,
        value: Number(row.value) || 0,
        isPrimary: row.isPrimary,
      }));
      return phase3Service.saveBankSplits(payload);
    },
    onSuccess: (updated) => {
      void notifySuccess();
      setSplitsDirty(false);
      queryClient.setQueryData(['phase3-me-bank-splits'], updated);
      setLivePreview(updated.preview);
      setSplitFeedback({ tone: 'success', text: 'Multi-bank paycheck splits saved.' });
      showFloatingNotice({
        title: 'Bank Splits Saved',
        message: `${updated.splits.length} payout account(s) active for next payroll run.`,
        tone: 'success',
      });
    },
    onError: (err: unknown) => {
      void notifyError();
      setSplitFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save multi-bank splits.',
      });
    },
  });

  // ── Derived helpers ────────────────────────────────────────────────────
  const latestPayslipAmount = useMemo(() => {
    const list = payslipsQuery.data || [];
    if (list.length === 0) return '—';
    const latest = list[0];
    return formatCurrency(asNum(latest.netPay ?? latest.netSalary, 0));
  }, [payslipsQuery.data]);

  const fbpDraftTotal = useMemo(() => {
    return Object.values(fbpDraftAmounts).reduce((sum, raw) => {
      const n = Number(raw);
      return sum + (Number.isFinite(n) && n > 0 ? n : 0);
    }, 0);
  }, [fbpDraftAmounts]);

  const handleDownloadPayslipPdf = async (slip: Record<string, unknown>) => {
    const id = asStr(slip.id);
    if (!id) return;
    setDownloadingId(id);
    try {
      const label = asStr(slip.monthLabel || slip.period, id.slice(0, 8)).replace(/\s+/g, '_');
      const result = await downloadAuthenticatedPdf(
        `/api/v1/me/payroll/payslips/${encodeURIComponent(id)}/download/pdf`,
        `Payslip_${label}.pdf`
      );
      if (result.ok) {
        void notifySuccess();
        showFloatingNotice({
          title: 'Payslip Downloaded',
          message: result.fileName,
          tone: 'success',
        });
      } else {
        void notifyError();
        showFloatingNotice({
          title: 'Download Failed',
          message: result.error || 'Could not download payslip PDF.',
          tone: 'danger',
        });
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const handleAddSplitAccount = () => {
    const maxAccounts = splitsQuery.data?.maxAccounts ?? 3;
    if (splitRows.length >= maxAccounts) {
      setSplitFeedback({
        tone: 'error',
        text: `Paycheck can be split across at most ${maxAccounts} bank accounts.`,
      });
      return;
    }
    impactLight();
    setSplitsDirty(true);
    setSplitFeedback(null);
    setSplitRows((prev) => {
      const isFirst = prev.length === 0;
      return [
        ...prev,
        {
          localId: `new-${Date.now()}`,
          accountHolder: user?.fullName || '',
          bankName: '',
          accountNumber: '',
          ifsc: '',
          splitType: isFirst ? 'percentage' : 'fixed',
          value: isFirst ? 100 : 10000,
          isPrimary: isFirst,
        },
      ];
    });
  };

  const handleUpdateSplitRow = (localId: string, patch: Partial<EditableBankSplit>) => {
    setSplitsDirty(true);
    setSplitFeedback(null);
    setSplitRows((prev) =>
      prev.map((row) => {
        if (patch.isPrimary === true) {
          return row.localId === localId
            ? { ...row, ...patch, isPrimary: true }
            : { ...row, isPrimary: false };
        }
        return row.localId === localId ? { ...row, ...patch } : row;
      })
    );
  };

  const handleRemoveSplitRow = (localId: string) => {
    impactLight();
    setSplitsDirty(true);
    setSplitRows((prev) => {
      const next = prev.filter((r) => r.localId !== localId);
      if (next.length > 0 && !next.some((r) => r.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return next;
    });
  };

  const fbpDash = fbpQuery.data;

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Pay & Benefits' }} />
      <HeaderToolbar
        placement="right"
        items={[
          ...(isHrMode && canAccessHrModule(user, 'payroll')
            ? [
                {
                  key: 'hr-payroll',
                  icon: 'building' as const,
                  accessibilityLabel: 'Open HR Payroll Console',
                  onPress: () => router.push('/hr/payroll' as Href),
                },
              ]
            : []),
          {
            key: 'ask-copilot-pay',
            icon: 'sparkles' as const,
            accessibilityLabel: 'Ask Copilot about payslip',
            onPress: () => router.navigate('/(tabs)/copilot' as Href),
          },
        ]}
      />

      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        refreshControl={
          <RefreshControl
            refreshing={
              payslipsQuery.isRefetching || fbpQuery.isRefetching || splitsQuery.isRefetching
            }
            onRefresh={() => {
              if (scope === 'payslips') void payslipsQuery.refetch();
              else if (scope === 'fbp') void fbpQuery.refetch();
              else void splitsQuery.refetch();
            }}
          />
        }
      >
        <OfflineBanner />

        <SegmentedControl<PayTabScope>
          value={scope}
          onChange={setScope}
          options={[
            { key: 'payslips', label: 'Payslips' },
            { key: 'fbp', label: 'FBP & Claims' },
            { key: 'splits', label: 'Bank Splits' },
          ]}
        />

        <SwipeTabView
          tabs={['payslips', 'fbp', 'splits'] as const}
          value={scope}
          onChange={setScope}
          style={styles.stackGap}
        >
          {/* ── 1. PAYSLIPS & TAX ── */}
          {scope === 'payslips' ? (
            payslipsQuery.isLoading ? (
              <PayrollSkeleton />
            ) : payslipsQuery.isError ? (
              <ErrorState
                message="Unable to load your published payslips."
                onRetry={() => void payslipsQuery.refetch()}
              />
            ) : (
              <>
                <MasterHrmsHeroBanner
                  asset="salary"
                  title="Payroll & Tax Hub"
                  subtitle="Published salary statements, tax regime & benefits"
                  badgeLabel={String(new Date().getFullYear())}
                  tone="violet"
                  highlightLabel="Latest Net Pay"
                  highlightValue={balanceHidden ? '₹ ••,•••' : latestPayslipAmount}
                  highlightSub="Tap eye toggle to reveal or mask net pay"
                  masked={balanceHidden}
                  onToggleMask={() => setBalanceHidden((v) => !v)}
                  stats={[
                    { label: 'Payslips', value: String((payslipsQuery.data || []).length) },
                    {
                      label: 'Latest',
                      value: asStr(
                        (payslipsQuery.data || [])[0]?.monthLabel ||
                          (payslipsQuery.data || [])[0]?.period,
                        '—'
                      ),
                    },
                    {
                      label: 'Status',
                      value: asStr((payslipsQuery.data || [])[0]?.status, 'READY').toUpperCase(),
                    },
                  ]}
                />

                <MasterHrmsQuickActionRow
                  actions={[
                    {
                      key: 'tax-ctc',
                      label: 'Tax & CTC',
                      asset: 'salary',
                      bg: theme.bgInfoSoft,
                      onPress: () => router.push('/ess/payroll' as Href),
                    },
                    {
                      key: 'fbp-shortcut',
                      label: 'FBP Plan',
                      asset: 'expense',
                      bg: theme.bgSuccessSoft,
                      onPress: () => setScope('fbp'),
                    },
                    {
                      key: 'splits-shortcut',
                      label: 'Bank Split',
                      asset: 'money',
                      bg: theme.bgVioletSoft,
                      onPress: () => setScope('splits'),
                    },
                    ...(ewaEnabled
                      ? [
                          {
                            key: 'ewa',
                            label: 'EWA',
                            asset: 'receive_cash' as const,
                            bg: theme.bgWarningSoft,
                            onPress: () => router.push('/ess/ewa' as Href),
                          },
                        ]
                      : [
                          {
                            key: 'expenses',
                            label: 'Claims',
                            asset: 'receive_cash' as const,
                            bg: theme.bgWarningSoft,
                            onPress: () => router.push('/ess/expenses' as Href),
                          },
                        ]),
                  ]}
                />

                {(payslipsQuery.data || []).length === 0 ? (
                  <EmptyState
                    illustration="receipts"
                    title="No Published Payslips Yet"
                    message="Your monthly payslips will appear here once payroll is published."
                  />
                ) : (
                  <GroupedSection header="Published Payslips" disableViewToggle>
                    {(payslipsQuery.data || []).map((slip, idx, arr) => {
                      const slipId = asStr(slip.id) || String(idx);
                      const net = asNum(slip.netPay ?? slip.netSalary, 0);
                      const busy = downloadingId === slipId;
                      return (
                        <GroupedRow
                          key={slipId}
                          leading={
                            <MasterHrmsAssetIcon
                              name="file_pdf"
                              size={22}
                              containerSize={38}
                              backgroundColor={theme.bgBrandSoft}
                              radius={Radius.sm}
                            />
                          }
                          title={asStr(slip.monthLabel || slip.period || slip.title, 'Monthly Payslip')}
                          subtitle={formatShortDate(slip.payDate || slip.createdAt)}
                          trailing={
                            <View style={styles.payslipRight}>
                              <View style={styles.trailingCol}>
                                <AppText variant="bodySemiBold" tabular>
                                  {balanceHidden ? '₹ ••,•••' : formatCurrency(net)}
                                </AppText>
                                <AppBadge
                                  label={asStr(slip.status, 'PAID').toUpperCase()}
                                  tone={statusTone(slip.status)}
                                />
                              </View>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Download payslip PDF"
                                disabled={busy}
                                onPress={() => void handleDownloadPayslipPdf(slip as Record<string, unknown>)}
                                style={[
                                  styles.iconTapBtn,
                                  { backgroundColor: theme.bgInfoSoft },
                                ]}
                              >
                                <AppSymbol
                                  name="arrow.down.circle"
                                  size={18}
                                  color={theme.accentInfo}
                                  weight="semibold"
                                />
                              </Pressable>
                            </View>
                          }
                          onPress={() => router.push('/ess/payroll' as Href)}
                          isLast={idx === arr.length - 1}
                        />
                      );
                    })}
                  </GroupedSection>
                )}
              </>
            )
          ) : null}

          {/* ── 2. FBP DECLARATIONS & CLAIMS ── */}
          {scope === 'fbp' ? (
            fbpQuery.isLoading ? (
              <PayrollSkeleton />
            ) : fbpQuery.isError || !fbpDash ? (
              <ErrorState
                message={
                  fbpQuery.error instanceof Error
                    ? fbpQuery.error.message
                    : 'Unable to load Flexible Benefit Plan (FBP) details.'
                }
                onRetry={() => void fbpQuery.refetch()}
              />
            ) : (
              <>
                <AppCard padding={16} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <AppText variant="h2">Flexible Benefit Plan</AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        FY {fbpDash.financialYear} · Annual Envelope {formatCurrency(fbpDash.envelope.annualEnvelope)}
                      </AppText>
                    </View>
                    <AppBadge
                      label={fbpDash.config.declarationWindowOpen ? 'WINDOW OPEN' : 'LOCKED'}
                      tone={fbpDash.config.declarationWindowOpen ? 'success' : 'warning'}
                    />
                  </View>

                  <View style={styles.statGrid}>
                    <View style={[styles.statTile, { backgroundColor: theme.bgInfoSoft }]}>
                      <AppText variant="micro" color={theme.textSecondary}>
                        Declared
                      </AppText>
                      <AppText variant="h3" color={theme.accentInfo} tabular>
                        {formatCurrency(fbpDraftDirty ? fbpDraftTotal : fbpDash.envelope.totalDeclared)}
                      </AppText>
                    </View>
                    <View style={[styles.statTile, { backgroundColor: theme.bgSuccessSoft }]}>
                      <AppText variant="micro" color={theme.textSecondary}>
                        Unallocated
                      </AppText>
                      <AppText variant="h3" color={theme.success} tabular>
                        {formatCurrency(
                          Math.max(
                            0,
                            fbpDash.envelope.annualEnvelope -
                              (fbpDraftDirty ? fbpDraftTotal : fbpDash.envelope.totalDeclared)
                          )
                        )}
                      </AppText>
                    </View>
                    <View style={[styles.statTile, { backgroundColor: theme.bgVioletSoft }]}>
                      <AppText variant="micro" color={theme.textSecondary}>
                        Tax-Exempt / Mo
                      </AppText>
                      <AppText variant="h3" color={theme.accentViolet} tabular>
                        {formatCurrency(fbpDash.envelope.monthlyTaxExemptEstimate)}
                      </AppText>
                    </View>
                    <View style={[styles.statTile, { backgroundColor: theme.bgWarningSoft }]}>
                      <AppText variant="micro" color={theme.textSecondary}>
                        Claimable Left
                      </AppText>
                      <AppText variant="h3" color={theme.warning} tabular>
                        {formatCurrency(fbpDash.envelope.remainingClaimable)}
                      </AppText>
                    </View>
                  </View>

                  {fbpFeedback ? (
                    <View
                      style={[
                        styles.feedbackBanner,
                        {
                          backgroundColor:
                            fbpFeedback.tone === 'success'
                              ? theme.bgSuccessSoft
                              : theme.bgDangerSoft,
                        },
                      ]}
                    >
                      <AppSymbol
                        name={
                          fbpFeedback.tone === 'success'
                            ? 'checkmark.circle'
                            : 'exclamationmark.triangle'
                        }
                        size={16}
                        color={fbpFeedback.tone === 'success' ? theme.success : theme.danger}
                      />
                      <AppText
                        variant="captionSemiBold"
                        color={fbpFeedback.tone === 'success' ? theme.success : theme.danger}
                        style={styles.flex}
                      >
                        {fbpFeedback.text}
                      </AppText>
                    </View>
                  ) : null}
                </AppCard>

                {/* FBP Allocation Editor */}
                <AppCard padding={16} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <AppText variant="h3">Annual Component Allocations</AppText>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Cap: {formatCurrency(fbpDash.envelope.annualEnvelope)}
                    </AppText>
                  </View>

                  {(fbpDash.componentBalances || []).map((comp) => {
                    const draftVal = fbpDraftAmounts[comp.code] ?? String(Math.round(comp.declaredAnnual));
                    const numericVal = Number(draftVal) || 0;
                    const overCap = numericVal > comp.annualCap;
                    return (
                      <View
                        key={comp.code}
                        style={[
                          styles.fbpCompRow,
                          {
                            backgroundColor: theme.bgCanvas,
                            borderColor: overCap ? theme.danger : theme.border,
                          },
                        ]}
                      >
                        <View style={styles.flex}>
                          <AppText variant="bodySemiBold" numberOfLines={1}>
                            {comp.name}
                          </AppText>
                          <AppText variant="caption" color={theme.textSecondary}>
                            Max {formatCurrency(comp.annualCap)}/yr · Left {formatCurrency(comp.remainingBalance)}
                          </AppText>
                        </View>
                        <TextInput
                          value={draftVal}
                          editable={fbpDash.config.declarationWindowOpen}
                          onChangeText={(txt) => {
                            setFbpDraftDirty(true);
                            setFbpFeedback(null);
                            setFbpDraftAmounts((prev) => ({
                              ...prev,
                              [comp.code]: txt.replace(/[^0-9]/g, ''),
                            }));
                          }}
                          keyboardType="number-pad"
                          placeholder="0"
                          placeholderTextColor={theme.textMuted}
                          accessibilityLabel={`${comp.name} annual amount`}
                          style={[
                            styles.amountInput,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: overCap ? theme.danger : theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                      </View>
                    );
                  })}

                  <AppButton
                    testID="fbp-save-declaration-btn"
                    label={saveFbpMutation.isPending ? 'Saving Declaration...' : 'Save FBP Declaration'}
                    disabled={!fbpDash.config.declarationWindowOpen || saveFbpMutation.isPending}
                    loading={saveFbpMutation.isPending}
                    onPress={() => saveFbpMutation.mutate()}
                    icon={<AppSymbol name="checkmark" size={16} color={theme.textOnBrand} weight="semibold" />}
                  />
                </AppCard>

                {/* Submit Monthly FBP Reimbursement Claim */}
                <AppCard padding={16} style={styles.cardGap}>
                  <AppText variant="h3">Submit FBP Reimbursement Claim</AppText>
                  <View style={styles.chipWrap}>
                    {(fbpDash.componentBalances || []).map((comp) => {
                      const selected = claimComponent === comp.code;
                      return (
                        <Pressable
                          key={comp.code}
                          accessibilityRole="button"
                          onPress={() => {
                            impactLight();
                            setClaimComponent(comp.code);
                          }}
                          style={[
                            styles.selectChip,
                            {
                              backgroundColor: selected ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: selected ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionSemiBold"
                            color={selected ? theme.textOnBrand : theme.textSecondary}
                          >
                            {comp.code.replace(/_/g, ' ')}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.twoCol}>
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                        Amount (INR)
                      </AppText>
                      <TextInput
                        value={claimAmount}
                        onChangeText={(t) => setClaimAmount(t.replace(/[^0-9.]/g, ''))}
                        keyboardType="decimal-pad"
                        placeholder="e.g. 2200"
                        placeholderTextColor={theme.textMuted}
                        style={[
                          styles.textInput,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                        ]}
                      />
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                        Bill Number
                      </AppText>
                      <TextInput
                        value={claimBillNumber}
                        onChangeText={setClaimBillNumber}
                        placeholder="INV-2026-01"
                        placeholderTextColor={theme.textMuted}
                        style={[
                          styles.textInput,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={styles.twoCol}>
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                        Bill Date (YYYY-MM-DD)
                      </AppText>
                      <TextInput
                        value={claimBillDate}
                        onChangeText={setClaimBillDate}
                        placeholder="2026-04-15"
                        placeholderTextColor={theme.textMuted}
                        style={[
                          styles.textInput,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                        ]}
                      />
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                        Notes
                      </AppText>
                      <TextInput
                        value={claimNotes}
                        onChangeText={setClaimNotes}
                        placeholder="Monthly bill"
                        placeholderTextColor={theme.textMuted}
                        style={[
                          styles.textInput,
                          { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                        ]}
                      />
                    </View>
                  </View>

                  <AppButton
                    testID="fbp-submit-claim-btn"
                    label={submitFbpClaimMutation.isPending ? 'Submitting Claim...' : 'Submit FBP Claim'}
                    variant="info"
                    loading={submitFbpClaimMutation.isPending}
                    onPress={() => submitFbpClaimMutation.mutate()}
                    icon={<AppSymbol name="receipt" size={16} color={theme.textOnBrand} weight="semibold" />}
                  />
                </AppCard>

                {/* Submitted FBP Claims List */}
                {(fbpDash.claims || []).length === 0 ? (
                  <EmptyState
                    illustration="receipts"
                    title="No FBP Claims Yet"
                    message="Submit your first reimbursement claim above once your FBP allocation is saved."
                  />
                ) : (
                  <GroupedSection header={`My FBP Claims (${fbpDash.claims.length})`} disableViewToggle>
                    {fbpDash.claims.map((cl, idx, arr) => (
                      <GroupedRow
                        key={cl.id}
                        title={cl.componentName || cl.componentCode}
                        subtitle={`Bill ${cl.billNumber || 'N/A'} · ${formatShortDate(cl.billDate || cl.createdAt)}`}
                        leading={
                          <View style={[styles.iconCircle, { backgroundColor: theme.bgBrandSoft }]}>
                            <AppSymbol name="receipt" size={17} color={theme.brandPrimary} />
                          </View>
                        }
                        trailing={
                          <View style={styles.trailingCol}>
                            <AppText variant="bodySemiBold" tabular>
                              {formatCurrency(cl.approvedAmount ?? cl.amount)}
                            </AppText>
                            <AppBadge label={cl.status.toUpperCase()} tone={statusTone(cl.status)} />
                          </View>
                        }
                        isLast={idx === arr.length - 1}
                      />
                    ))}
                  </GroupedSection>
                )}
              </>
            )
          ) : null}

          {/* ── 3. MULTI-BANK PAYCHECK SPLITTING ── */}
          {scope === 'splits' ? (
            splitsQuery.isLoading ? (
              <PayrollSkeleton />
            ) : splitsQuery.isError ? (
              <ErrorState
                message={
                  splitsQuery.error instanceof Error
                    ? splitsQuery.error.message
                    : 'Unable to load multi-bank paycheck splits.'
                }
                onRetry={() => void splitsQuery.refetch()}
              />
            ) : (
              <>
                <AppCard padding={16} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <AppText variant="h2">Multi-Bank Paycheck Split</AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        Route salary across up to {splitsQuery.data?.maxAccounts ?? 3} accounts with masked security.
                      </AppText>
                    </View>
                    <AppBadge label={`${splitRows.length}/${splitsQuery.data?.maxAccounts ?? 3}`} tone="info" />
                  </View>

                  {splitFeedback ? (
                    <View
                      style={[
                        styles.feedbackBanner,
                        {
                          backgroundColor:
                            splitFeedback.tone === 'success'
                              ? theme.bgSuccessSoft
                              : theme.bgDangerSoft,
                        },
                      ]}
                    >
                      <AppSymbol
                        name={
                          splitFeedback.tone === 'success'
                            ? 'checkmark.circle'
                            : 'exclamationmark.triangle'
                        }
                        size={16}
                        color={splitFeedback.tone === 'success' ? theme.success : theme.danger}
                      />
                      <AppText
                        variant="captionSemiBold"
                        color={splitFeedback.tone === 'success' ? theme.success : theme.danger}
                        style={styles.flex}
                      >
                        {splitFeedback.text}
                      </AppText>
                    </View>
                  ) : null}

                  <View style={styles.twoCol}>
                    <AppButton
                      label="Add Account"
                      variant="outline"
                      disabled={splitRows.length >= (splitsQuery.data?.maxAccounts ?? 3)}
                      onPress={handleAddSplitAccount}
                      icon={<AppSymbol name="plus" size={16} color={theme.textPrimary} weight="semibold" />}
                      style={styles.flex}
                    />
                    <AppButton
                      testID="bank-splits-save-btn"
                      label={saveSplitsMutation.isPending ? 'Saving...' : 'Save Splits'}
                      loading={saveSplitsMutation.isPending}
                      onPress={() => saveSplitsMutation.mutate()}
                      icon={<AppSymbol name="checkmark" size={16} color={theme.textOnBrand} weight="semibold" />}
                      style={styles.flex}
                    />
                  </View>
                </AppCard>

                {/* Editable Split Accounts (Flat Cards — Zero Nested AppCard) */}
                {splitRows.map((row, idx) => {
                  const ifscInvalid = row.ifsc.trim().length > 0 && !IFSC_PATTERN.test(row.ifsc.trim().toUpperCase());
                  return (
                    <AppCard key={row.localId} padding={16} style={styles.cardGap}>
                      <View style={styles.rowBetween}>
                        <View style={styles.rowCenterGap}>
                          <View style={[styles.iconCircle, { backgroundColor: theme.bgInfoSoft }]}>
                            <AppSymbol name="building.columns" size={17} color={theme.accentInfo} />
                          </View>
                          <View>
                            <AppText variant="bodySemiBold">
                              {row.bankName || `Account #${idx + 1}`}
                            </AppText>
                            <AppText variant="micro" color={theme.textSecondary}>
                              {row.isPrimary ? 'Primary Remainder Account' : 'Secondary Payout Account'}
                            </AppText>
                          </View>
                        </View>

                        <View style={styles.rowCenterGap}>
                          {!row.isPrimary ? (
                            <SpringPressable
                              accessibilityRole="button"
                              onPress={() => handleUpdateSplitRow(row.localId, { isPrimary: true })}
                              style={[styles.miniPillBtn, { backgroundColor: theme.bgBrandSoft }]}
                            >
                              <AppText variant="micro" color={theme.brandPrimary}>
                                Set Primary
                              </AppText>
                            </SpringPressable>
                          ) : (
                            <AppBadge label="PRIMARY" tone="success" />
                          )}

                          {splitRows.length > 1 ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Remove split account"
                              onPress={() => handleRemoveSplitRow(row.localId)}
                              style={[styles.iconTapBtn, { backgroundColor: theme.bgDangerSoft }]}
                            >
                              <AppSymbol name="trash" size={16} color={theme.danger} />
                            </Pressable>
                          ) : null}
                        </View>
                      </View>

                      <View style={styles.twoCol}>
                        <View style={styles.flex}>
                          <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                            Bank Name
                          </AppText>
                          <TextInput
                            value={row.bankName}
                            onChangeText={(t) => handleUpdateSplitRow(row.localId, { bankName: t })}
                            placeholder="HDFC Bank"
                            placeholderTextColor={theme.textMuted}
                            style={[
                              styles.textInput,
                              { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                            ]}
                          />
                        </View>
                        <View style={styles.flex}>
                          <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                            Account Holder
                          </AppText>
                          <TextInput
                            value={row.accountHolder}
                            onChangeText={(t) => handleUpdateSplitRow(row.localId, { accountHolder: t })}
                            placeholder="Full name"
                            placeholderTextColor={theme.textMuted}
                            style={[
                              styles.textInput,
                              { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                            ]}
                          />
                        </View>
                      </View>

                      <View style={styles.twoCol}>
                        <View style={styles.flex}>
                          <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                            Account Number
                          </AppText>
                          <TextInput
                            value={row.accountNumber}
                            onChangeText={(t) => handleUpdateSplitRow(row.localId, { accountNumber: t.trim() })}
                            placeholder="XXXX1234 or full no."
                            placeholderTextColor={theme.textMuted}
                            autoCapitalize="characters"
                            style={[
                              styles.textInput,
                              { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                            ]}
                          />
                        </View>
                        <View style={styles.flex}>
                          <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                            IFSC Code
                          </AppText>
                          <TextInput
                            value={row.ifsc}
                            onChangeText={(t) =>
                              handleUpdateSplitRow(row.localId, { ifsc: t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11) })
                            }
                            placeholder="HDFC0001234"
                            placeholderTextColor={theme.textMuted}
                            autoCapitalize="characters"
                            style={[
                              styles.textInput,
                              {
                                backgroundColor: theme.bgCanvas,
                                borderColor: ifscInvalid ? theme.danger : theme.border,
                                color: theme.textPrimary,
                              },
                            ]}
                          />
                        </View>
                      </View>

                      <View style={styles.twoCol}>
                        <View style={styles.flex}>
                          <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                            Split Mode
                          </AppText>
                          <View style={styles.chipWrap}>
                            {(['percentage', 'fixed'] as const).map((modeOpt) => {
                              const active = row.splitType === modeOpt;
                              return (
                                <Pressable
                                  key={modeOpt}
                                  accessibilityRole="button"
                                  onPress={() =>
                                    handleUpdateSplitRow(row.localId, { splitType: modeOpt })
                                  }
                                  style={[
                                    styles.selectChip,
                                    {
                                      backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                                      borderColor: active ? theme.brandPrimary : theme.border,
                                    },
                                  ]}
                                >
                                  <AppText
                                    variant="captionSemiBold"
                                    color={active ? theme.textOnBrand : theme.textSecondary}
                                  >
                                    {modeOpt === 'percentage' ? '% Share' : 'Fixed INR'}
                                  </AppText>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>

                        <View style={styles.flex}>
                          <AppText variant="micro" color={theme.textSecondary} style={styles.fieldLabel}>
                            {row.splitType === 'percentage' ? 'Percentage (%)' : 'Fixed Amount (INR)'}
                          </AppText>
                          <TextInput
                            value={String(row.value)}
                            onChangeText={(t) =>
                              handleUpdateSplitRow(row.localId, {
                                value: Number(t.replace(/[^0-9.]/g, '')) || 0,
                              })
                            }
                            keyboardType="decimal-pad"
                            placeholder={row.splitType === 'percentage' ? '70' : '15000'}
                            placeholderTextColor={theme.textMuted}
                            style={[
                              styles.textInput,
                              { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                            ]}
                          />
                        </View>
                      </View>
                    </AppCard>
                  );
                })}

                {/* Live Split Payout Preview Card */}
                <AppCard padding={16} style={styles.cardGap}>
                  <View style={styles.rowBetween}>
                    <AppText variant="h3">Live Paycheck Split Preview</AppText>
                    <AppBadge
                      label={livePreview?.shortfall ? 'SHORTFALL' : 'BALANCED'}
                      tone={livePreview?.shortfall ? 'warning' : 'success'}
                    />
                  </View>

                  <View style={styles.previewInputRow}>
                    <TextInput
                      value={previewNetPayInput}
                      onChangeText={(t) => setPreviewNetPayInput(t.replace(/[^0-9.]/g, ''))}
                      keyboardType="decimal-pad"
                      placeholder="Net Pay (INR)"
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.textInput,
                        styles.flex,
                        { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
                      ]}
                    />
                    <AppButton
                      testID="bank-splits-preview-btn"
                      label={previewSplitsMutation.isPending ? 'Calculating...' : 'Preview Split'}
                      variant="soft"
                      loading={previewSplitsMutation.isPending}
                      onPress={() => previewSplitsMutation.mutate()}
                    />
                  </View>

                  {(livePreview?.payouts || []).map((line) => (
                    <View
                      key={line.id}
                      style={[
                        styles.previewLine,
                        { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                      ]}
                    >
                      <View style={styles.flex}>
                        <AppText variant="bodySemiBold" numberOfLines={1}>
                          {line.bankName} · {line.accountNumberMasked}
                        </AppText>
                        <AppText variant="caption" color={theme.textSecondary}>
                          {line.ifsc} · {line.effectiveSharePct}% share
                        </AppText>
                      </View>
                      <AppText variant="bodySemiBold" color={theme.success} tabular>
                        {formatCurrency(line.payoutAmount)}
                      </AppText>
                    </View>
                  ))}

                  {livePreview ? (
                    <View style={styles.rowBetween}>
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Total Allocated ({formatCurrency(livePreview.netPay)} net)
                      </AppText>
                      <AppText variant="bodySemiBold" tabular>
                        {formatCurrency(livePreview.totalAllocated)}
                      </AppText>
                    </View>
                  ) : null}
                </AppCard>
              </>
            )
          ) : null}
        </SwipeTabView>
      </LiquidScrollView>
      <LiquidGlassBackdrop />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: LayoutGrid.gutter,
    paddingTop: 14,
    paddingBottom: 112,
    gap: 20,
  },
  stackGap: { gap: 20 },
  cardGap: { gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowCenterGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  payslipRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trailingCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  iconTapBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: concentricRadius(Radius.xl, 14),
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  statTile: {
    width: '48.5%',
    padding: 12,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    gap: 3,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  fbpCompRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  amountInput: {
    width: 108,
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    fontSize: 15,
    textAlign: 'right',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldLabel: {
    marginBottom: 4,
  },
  textInput: {
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  miniPillBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  previewLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: concentricRadius(Radius.xl, 12),
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
