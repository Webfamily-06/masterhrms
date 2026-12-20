import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Href, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { PdfFileIcon } from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { MasterHrmsHeroBanner, MasterHrmsQuickActionRow } from '@/components/ui/masterhrms-page-kit';
import { DatePickerField } from '@/components/ui/picker-fields';
import {
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SharedElementSource,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import type { PickedProofAttachment } from '@/utils/attachment-picker';
import { downloadAuthenticatedPdf } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { asNum, asStr, formatCurrency, formatShortDate, statusTone, todayIsoDate } from './helpers';

const EXPENSE_CATEGORIES = ['Travel', 'Meals', 'Accommodation', 'Client Meeting', 'Office Supplies', 'Other'] as const;

const LOAN_TYPES = [
  { key: 'salary_advance', label: 'Salary Advance' },
  { key: 'personal_loan', label: 'Personal Loan' },
  { key: 'medical_loan', label: 'Medical Loan' },
  { key: 'emergency_loan', label: 'Emergency' },
  { key: 'festival_advance', label: 'Festival' },
  { key: 'education_loan', label: 'Education' },
] as const;

function defaultNextMonthYm(): string {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export function EssPayrollPanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'payslips' | 'salary' | 'revisions' | 'tax' | 'forms'>('payslips');
  const [salaryVisible, setSalaryVisible] = useState(false);
  const [askPayrollInput, setAskPayrollInput] = useState('');
  const [askPayrollStatus, setAskPayrollStatus] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadMsg, setDownloadMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Tax form (all server-supported fields)
  const [taxRegime, setTaxRegime] = useState<'new' | 'old'>('new');
  const [sec80C, setSec80C] = useState('0');
  const [sec80D, setSec80D] = useState('0');
  const [sec80G, setSec80G] = useState('0');
  const [homeLoanInterest, setHomeLoanInterest] = useState('0');
  const [otherIncome, setOtherIncome] = useState('0');
  const [hraRent, setHraRent] = useState('0');
  const [landlordName, setLandlordName] = useState('');
  const [landlordPan, setLandlordPan] = useState('');
  const [taxError, setTaxError] = useState<string | null>(null);
  const [taxSavedNote, setTaxSavedNote] = useState<string | null>(null);

  const payslipsQuery = useQuery({
    queryKey: ['ess-payslips'],
    queryFn: () => hrmsApi.getPayslips(),
    enabled: tab === 'payslips',
    staleTime: 0,
    gcTime: 60_000,
  });

  const salaryQuery = useQuery({
    queryKey: ['ess-salary-structure'],
    queryFn: () => hrmsApi.getMySalaryStructure(),
    enabled: tab === 'salary',
    staleTime: 0,
    gcTime: 60_000,
  });

  const taxQuery = useQuery({
    queryKey: ['ess-tax-declaration'],
    queryFn: () => hrmsApi.getMyTaxDeclaration(),
    enabled: tab === 'tax',
    staleTime: 0,
    gcTime: 60_000,
  });

  const formsQuery = useQuery({
    queryKey: ['ess-statutory-forms'],
    queryFn: () => hrmsApi.getMyStatutoryForms(),
    enabled: tab === 'forms',
    staleTime: 0,
    gcTime: 60_000,
  });

  const revisionsQuery = useQuery({
    queryKey: ['ess-salary-revisions'],
    queryFn: () => hrmsApi.getMySalaryRevisions(),
    enabled: tab === 'revisions',
    staleTime: 0,
    gcTime: 60_000,
  });

  const esignMutation = useMutation({
    mutationFn: (proposalId: string) => hrmsApi.esignSalaryRevision(proposalId),
    onSuccess: async () => {
      void notifySuccess();
      setDownloadMsg({ tone: 'success', text: 'Revision letter e-signed.' });
      await queryClient.invalidateQueries({ queryKey: ['ess-salary-revisions'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setDownloadMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Unable to e-sign revision letter.' });
    },
  });

  const existingDeclaration = useMemo(() => {
    const raw = taxQuery.data || {};
    return ((raw.declaration as Record<string, unknown> | undefined) || raw) as Record<string, unknown>;
  }, [taxQuery.data]);

  useEffect(() => {
    if (!taxQuery.data) return;
    const d = existingDeclaration;
    if (d.taxRegime === 'old' || d.taxRegime === 'new') setTaxRegime(d.taxRegime);
    if (d.section80C !== undefined) setSec80C(String(asNum(d.section80C, 0)));
    if (d.section80D !== undefined) setSec80D(String(asNum(d.section80D, 0)));
    if (d.section80G !== undefined) setSec80G(String(asNum(d.section80G, 0)));
    if (d.homeLoanInterest !== undefined) setHomeLoanInterest(String(asNum(d.homeLoanInterest, 0)));
    if (d.otherIncome !== undefined) setOtherIncome(String(asNum(d.otherIncome, 0)));
    if (d.houseRentPaid !== undefined) setHraRent(String(asNum(d.houseRentPaid, 0)));
    if (typeof d.landlordName === 'string') setLandlordName(d.landlordName);
    if (typeof d.landlordPan === 'string') setLandlordPan(d.landlordPan);
  }, [taxQuery.data, existingDeclaration]);

  const taxMutation = useMutation({
    mutationFn: () =>
      hrmsApi.submitMyTaxDeclaration({
        financialYear:
          asStr(taxQuery.data?.financialYear) ||
          `${new Date().getFullYear()}-${String((new Date().getFullYear() + 1) % 100).padStart(2, '0')}`,
        taxRegime,
        section80C: Number(sec80C) || 0,
        section80D: Number(sec80D) || 0,
        section80G: Number(sec80G) || 0,
        homeLoanInterest: Number(homeLoanInterest) || 0,
        otherIncome: Number(otherIncome) || 0,
        houseRentPaid: Number(hraRent) || 0,
        landlordName: landlordName.trim() || undefined,
        landlordPan: landlordPan.trim().toUpperCase() || undefined,
      }),
    onSuccess: async () => {
      setTaxError(null);
      setTaxSavedNote('Tax declaration saved and submitted to Payroll.');
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-tax-declaration'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setTaxSavedNote(null);
      setTaxError(err instanceof Error ? err.message : 'Unable to save tax declaration.');
    },
  });

  const handleDownloadPdf = async (keyId: string, apiPath: string, fileName: string) => {
    setDownloadingKey(keyId);
    setDownloadMsg(null);
    impactLight();
    const res = await downloadAuthenticatedPdf(apiPath, fileName);
    setDownloadingKey(null);
    if (res.ok) {
      void notifySuccess();
      setDownloadMsg({ tone: 'success', text: `Downloaded ${res.fileName}` });
    } else {
      void notifyError();
      setDownloadMsg({ tone: 'error', text: res.error || 'Unable to download PDF.' });
    }
  };

  const payslips = useMemo(() => (Array.isArray(payslipsQuery.data) ? payslipsQuery.data : []), [payslipsQuery.data]);
  const latestPayslip = payslips[0] || null;

  const currentSalary = useMemo(() => {
    const raw = salaryQuery.data || {};
    return ((raw.currentSalary as Record<string, unknown> | undefined) || raw) as Record<string, unknown>;
  }, [salaryQuery.data]);

  const salaryComponents = useMemo(() => {
    const list = (
      currentSalary.items ||
      currentSalary.components ||
      currentSalary.earnings ||
      currentSalary.breakdown ||
      []
    ) as Record<string, unknown>[];
    return Array.isArray(list) ? list : [];
  }, [currentSalary]);

  const revisionHistory = useMemo(() => {
    const raw = salaryQuery.data || {};
    return Array.isArray(raw.revisionHistory) ? (raw.revisionHistory as Record<string, unknown>[]) : [];
  }, [salaryQuery.data]);

  const latestNet = asNum(latestPayslip?.netPay ?? latestPayslip?.netSalary, 0);
  const latestGross = asNum(latestPayslip?.grossPay ?? latestPayslip?.grossSalary ?? latestPayslip?.gross, 0);
  const latestDeductions = Math.max(0, latestGross - latestNet);

  return (
    <View style={styles.stack}>
      <MasterHrmsHeroBanner
        asset="salary"
        title="Payroll & Salary"
        subtitle={asStr(latestPayslip?.monthLabel || latestPayslip?.period, 'Current Month Overview')}
        badgeLabel={String(new Date().getFullYear())}
        tone="violet"
        highlightLabel="Latest Net Pay"
        highlightValue={salaryVisible ? formatCurrency(latestNet) : '₹ ••,•••.••'}
        highlightSub={latestPayslip ? 'Confidential · Tap eye icon to toggle mask' : 'Awaiting finalized payroll'}
        masked={!salaryVisible}
        onToggleMask={() => setSalaryVisible((v) => !v)}
        stats={[
          { label: 'Gross', value: salaryVisible ? formatCurrency(latestGross) : '₹ ••••' },
          { label: 'Deductions', value: salaryVisible ? formatCurrency(latestDeductions) : '₹ ••••' },
          { label: 'Payslips', value: String(payslips.length) },
        ]}
      />

      <MasterHrmsQuickActionRow
        actions={[
          ...(latestPayslip?.id
            ? [
                {
                  key: 'dl',
                  label: downloadingKey === String(latestPayslip.id) ? 'Saving...' : 'PDF Slip',
                  asset: 'file_pdf' as const,
                  bg: theme.bgBrandSoft,
                  onPress: () =>
                    void handleDownloadPdf(
                      String(latestPayslip.id),
                      hrmsApi.getPayslipPdfPath(String(latestPayslip.id)),
                      `Payslip-${asStr(latestPayslip.period || latestPayslip.monthLabel, 'Latest')}.pdf`
                    ),
                },
              ]
            : []),
          {
            key: 'ewa',
            label: 'EWA',
            asset: 'money',
            bg: theme.bgVioletSoft,
            onPress: () => router.push('/ess/ewa'),
          },
          {
            key: 'expenses',
            label: 'Claims',
            asset: 'expense',
            bg: theme.bgWarningSoft,
            onPress: () => router.push('/ess/expenses'),
          },
          {
            key: 'benefits',
            label: 'Benefits',
            asset: 'shield',
            bg: theme.bgSuccessSoft,
            onPress: () => router.push('/ess/benefits'),
          },
        ]}
      />

      <MorphSegmentedControl<'payslips' | 'salary' | 'revisions' | 'tax' | 'forms'>
        testID="ess-payroll-segmented"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'payslips', label: 'Payslips' },
          { value: 'salary', label: 'Salary' },
          { value: 'revisions', label: 'Revisions' },
          { value: 'tax', label: 'Tax' },
          { value: 'forms', label: 'Form 16' },
        ]}
      />

      <SwipeTabView
        tabs={['payslips', 'salary', 'revisions', 'tax', 'forms'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      <MotionPresence visible={Boolean(downloadMsg)}>
        {downloadMsg ? (
          <View
            style={[
              styles.noticeBanner,
              { backgroundColor: downloadMsg.tone === 'success' ? theme.bgSuccessSoft : theme.bgDangerSoft },
            ]}
          >
            <AppSymbol
              name={downloadMsg.tone === 'success' ? 'checkmark.circle' : 'exclamationmark.circle'}
              size={15}
              color={downloadMsg.tone === 'success' ? theme.success : theme.danger}
            />
            <AppText
              variant="captionSemiBold"
              color={downloadMsg.tone === 'success' ? theme.success : theme.danger}
              style={styles.flex}
            >
              {downloadMsg.text}
            </AppText>
          </View>
        ) : null}
      </MotionPresence>

      {tab === 'payslips' ? (
        <SkeletonCrossfade isLoading={payslipsQuery.isLoading} skeleton={<PayrollSkeleton />}>
          {payslipsQuery.isError ? (
            <ErrorState message="Unable to load payslips." onRetry={() => void payslipsQuery.refetch()} />
          ) : payslips.length === 0 ? (
            <EmptyState
              illustration="receipts"
              appearance="filled"
              accent="primary"
              backdrop="floor"
              title="No Payslips Published"
              message="Your generated monthly payslips will appear here once processed by Payroll."
            />
          ) : (
            <MotionLayoutView style={styles.stack}>
              {latestPayslip?.id ? (
                <StaggerReveal index={0}>
                  <AppCard padding={14} style={styles.formCard}>
                    <AppText variant="cardTitle">Ask Payroll</AppText>
                    <TextInput
                      value={askPayrollInput}
                      onChangeText={setAskPayrollInput}
                      placeholder="Why did my tax deduction change?"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      autoCapitalize="sentences"
                      returnKeyType="send"
                      style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                    />
                    <MotionPresence visible={Boolean(askPayrollStatus)}>
                      {askPayrollStatus ? (
                        <AppText variant="caption" color={theme.accentInfo}>
                          {askPayrollStatus}
                        </AppText>
                      ) : null}
                    </MotionPresence>
                    <AppButton
                      label="Send to Payroll"
                      variant="outline"
                      disabled={!askPayrollInput.trim()}
                      onPress={async () => {
                        try {
                          await hrmsApi.askPayrollQuestion(String(latestPayslip.id), askPayrollInput.trim());
                          setAskPayrollInput('');
                          setAskPayrollStatus('Inquiry sent to Payroll team.');
                          void notifySuccess();
                        } catch (e: unknown) {
                          void notifyError();
                          setAskPayrollStatus(e instanceof Error ? e.message : 'Unable to submit.');
                        }
                      }}
                    />
                  </AppCard>
                </StaggerReveal>
              ) : null}

              <GroupedSection header="Monthly Payslips" disableViewToggle>
                {payslips.map((ps, idx) => {
                  const psId = asStr(ps.id);
                  const net = asNum(ps.netPay ?? ps.netSalary, 0);
                  const gross = asNum(ps.grossPay ?? ps.grossSalary ?? ps.gross, 0);
                  const label =
                    asStr(ps.monthLabel) ||
                    asStr(ps.period) ||
                    (ps.periodMonth && ps.periodYear ? `${ps.periodMonth}/${ps.periodYear}` : asStr(ps.month, 'Payslip'));
                  const status = asStr(ps.displayStatus || ps.status, 'ISSUED').toUpperCase();
                  const row = (
                    <GroupedRow
                      title={label}
                      subtitle={`Gross: ${salaryVisible ? formatCurrency(gross) : '₹ ••,•••'} · Net: ${salaryVisible ? formatCurrency(net) : '₹ ••,•••'}`}
                      showChevron={Boolean(psId)}
                      leading={
                        <MasterHrmsAssetIcon
                          name="file_pdf"
                          size={22}
                          containerSize={38}
                          backgroundColor={theme.bgBrandSoft}
                          radius={Radius.sm}
                        />
                      }
                      trailing={
                        <View style={styles.trailingRow}>
                          <AppBadge label={status} tone={statusTone(status)} />
                          {psId ? (
                            <Pressable
                              accessibilityLabel={`Download ${label} PDF`}
                              disabled={downloadingKey === psId}
                              onPress={(e) => {
                                e.stopPropagation();
                                void handleDownloadPdf(
                                  psId,
                                  hrmsApi.getPayslipPdfPath(psId),
                                  `Payslip-${label.replace(/\s+/g, '-')}.pdf`
                                );
                              }}
                              style={[styles.dlBtn, { backgroundColor: theme.bgInfoSoft }]}
                            >
                              <PdfFileIcon size={18} />
                            </Pressable>
                          ) : null}
                        </View>
                      }
                      isLast={idx === payslips.length - 1}
                    />
                  );
                  return (
                    <StaggerReveal key={psId || String(idx)} index={Math.min(idx, 7)}>
                      {psId ? (
                        <SharedElementSource
                          tag={`payslip-${psId}`}
                          onPress={() => router.push(`/ess/payslip/${psId}` as Href)}
                        >
                          {row}
                        </SharedElementSource>
                      ) : (
                        row
                      )}
                    </StaggerReveal>
                  );
                })}
              </GroupedSection>
            </MotionLayoutView>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'salary' ? (
        <SkeletonCrossfade isLoading={salaryQuery.isLoading} skeleton={<PayrollSkeleton />}>
          {salaryQuery.isError ? (
            <ErrorState message="Unable to load salary structure." onRetry={() => void salaryQuery.refetch()} />
          ) : (
            <MotionLayoutView style={styles.stack}>
              <StaggerReveal index={0}>
                <AppCard padding={16} style={styles.formCard}>
                  <View style={styles.rowBetween}>
                    <AppText variant="cardTitle">Annual CTC</AppText>
                    <Pressable onPress={() => setSalaryVisible((v) => !v)} hitSlop={10}>
                      <AppSymbol name={salaryVisible ? 'eye.slash' : 'eye'} size={18} color={theme.textSecondary} weight="medium" />
                    </Pressable>
                  </View>
                  {salaryVisible ? (
                    <RollingNumber
                      formatted={formatCurrency(asNum(currentSalary.ctcAnnual ?? currentSalary.annualCtc ?? currentSalary.ctc, 0))}
                      variant="h1"
                      color={theme.brandPrimary}
                    />
                  ) : (
                    <AppText variant="h1" color={theme.brandPrimary} tabular>
                      ₹ ••,••,•••
                    </AppText>
                  )}
                  <AppText variant="caption" color={theme.textSecondary}>
                    Monthly CTC: {salaryVisible ? formatCurrency(asNum(currentSalary.ctcMonthly, 0)) : '₹ ••,•••'} · Tax Regime:{' '}
                    {asStr(currentSalary.taxRegime, 'New').toUpperCase()}
                  </AppText>
                  {currentSalary.effectiveFrom ? (
                    <AppText variant="micro" color={theme.textMuted}>
                      Effective from {formatShortDate(currentSalary.effectiveFrom)}
                    </AppText>
                  ) : null}
                </AppCard>
              </StaggerReveal>

              {salaryComponents.length > 0 ? (
                <StaggerReveal index={1}>
                  <GroupedSection header="Salary Breakdown">
                    {salaryComponents.map((comp, idx) => {
                      const nested = comp.component as Record<string, unknown> | undefined;
                      const title = asStr(nested?.name || comp.name || comp.componentName, 'Component');
                      const cat = asStr(nested?.type || comp.type || comp.category, 'Earning').toUpperCase();
                      const amt = asNum(comp.monthlyAmount ?? comp.amount, 0);
                      return (
                        <GroupedRow
                          key={asStr(comp.id) || String(idx)}
                          title={title}
                          subtitle={cat}
                          trailing={
                            <AppText variant="bodySemiBold" tabular>
                              {salaryVisible ? formatCurrency(amt) : '₹ ••,•••'}
                            </AppText>
                          }
                          isLast={idx === salaryComponents.length - 1}
                        />
                      );
                    })}
                  </GroupedSection>
                </StaggerReveal>
              ) : (
                <EmptyState
                  illustration="budgets"
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  title="Salary Components"
                  message="Detailed component splits will appear once assigned by HR."
                />
              )}

              {revisionHistory.length > 1 ? (
                <StaggerReveal index={2}>
                  <GroupedSection header="Salary Revision History">
                    {revisionHistory.map((rev, idx) => (
                      <GroupedRow
                        key={asStr(rev.id) || String(idx)}
                        title={salaryVisible ? formatCurrency(asNum(rev.ctcAnnual, 0)) : '₹ ••,••,•••'}
                        subtitle={`Effective ${formatShortDate(rev.effectiveFrom)}${rev.remarks ? ` · ${asStr(rev.remarks)}` : ''}`}
                        trailing={<AppBadge label={rev.isCurrent ? 'CURRENT' : 'PAST'} tone={rev.isCurrent ? 'success' : 'neutral'} />}
                        isLast={idx === revisionHistory.length - 1}
                      />
                    ))}
                  </GroupedSection>
                </StaggerReveal>
              ) : null}
            </MotionLayoutView>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'tax' ? (
        taxQuery.isLoading ? (
          <PayrollSkeleton />
        ) : (
          <AppCard padding={16} style={styles.formCard}>
            <View style={styles.rowBetween}>
              <AppText variant="cardTitle">Investment & Tax Declaration</AppText>
              <AppBadge
                label={asStr(existingDeclaration.status, 'DRAFT').toUpperCase()}
                tone={statusTone(existingDeclaration.status)}
              />
            </View>
            <AppText variant="caption" color={theme.textSecondary}>
              FY {asStr(taxQuery.data?.financialYear, `${new Date().getFullYear()}-${String((new Date().getFullYear() + 1) % 100).padStart(2, '0')}`)}
            </AppText>
            <SegmentedControl
              value={taxRegime}
              onChange={setTaxRegime}
              options={[
                { key: 'new', label: 'New Regime' },
                { key: 'old', label: 'Old Regime' },
              ]}
            />
            <View style={styles.rowGap}>
              <TextInput
                value={sec80C}
                onChangeText={setSec80C}
                placeholder="Sec 80C (PF/ELSS)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numeric"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={sec80D}
                onChangeText={setSec80D}
                placeholder="Sec 80D (Health)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numeric"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
            <View style={styles.rowGap}>
              <TextInput
                value={sec80G}
                onChangeText={setSec80G}
                placeholder="Sec 80G (Donations)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numeric"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={homeLoanInterest}
                onChangeText={setHomeLoanInterest}
                placeholder="Home Loan Interest"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numeric"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
            <View style={styles.rowGap}>
              <TextInput
                value={hraRent}
                onChangeText={setHraRent}
                placeholder="Annual House Rent (HRA)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numeric"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={otherIncome}
                onChangeText={setOtherIncome}
                placeholder="Other Income"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="numeric"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
            {Number(hraRent) > 0 ? (
              <View style={styles.rowGap}>
                <TextInput
                  value={landlordName}
                  onChangeText={setLandlordName}
                  placeholder="Landlord Name"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="words"
                  returnKeyType="next"
                  style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
                <TextInput
                  value={landlordPan}
                  onChangeText={setLandlordPan}
                  placeholder="Landlord PAN"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="characters"
                  returnKeyType="done"
                  style={[styles.input, { width: 130, backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
              </View>
            ) : null}
            {taxError ? (
              <AppText variant="caption" color={theme.danger}>
                {taxError}
              </AppText>
            ) : null}
            {taxSavedNote ? (
              <AppText variant="captionSemiBold" color={theme.success}>
                {taxSavedNote}
              </AppText>
            ) : null}
            <AppButton
              label={taxMutation.isPending ? 'Saving...' : 'Save Tax Declaration'}
              variant="primary"
              loading={taxMutation.isPending}
              onPress={() => taxMutation.mutate()}
            />
          </AppCard>
        )
      ) : null}

      {tab === 'revisions' ? (
        revisionsQuery.isLoading ? (
          <PayrollSkeleton />
        ) : (revisionsQuery.data || []).length === 0 ? (
          <EmptyState title="No Salary Revisions" message="Approved compensation increments and revision letters will appear here." />
        ) : (
          <GroupedSection header="Compensation Revisions & Letters">
            {(revisionsQuery.data || []).map((rev, idx) => {
              const id = asStr(rev.id, `rev-${idx}`);
              const signed = Boolean(rev.employeeSignedAt || rev.esignedAt);
              return (
                <AppCard key={id} padding={14} style={{ marginBottom: 8, gap: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <AppText variant="bodySemiBold">{asStr(rev.cycleName || rev.title, 'Compensation Revision')}</AppText>
                    <AppBadge label={signed ? 'SIGNED' : asStr(rev.status, 'ISSUED').toUpperCase()} tone={signed ? 'success' : 'brand'} />
                  </View>
                  <AppText variant="caption" color={theme.textSecondary}>
                    Proposed CTC: {salaryVisible ? formatCurrency(asNum(rev.proposedCtc ?? rev.newSalary, 0)) : '₹ ••••••'} · Increment: {String(asNum(rev.incrementPct, 0))}%
                  </AppText>
                  {!signed ? (
                    <AppButton
                      label={esignMutation.isPending ? 'Signing...' : 'Accept & E-Sign Revision'}
                      variant="primary"
                      onPress={() => esignMutation.mutate(id)}
                    />
                  ) : null}
                </AppCard>
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'forms' ? (
        formsQuery.isLoading ? (
          <PayrollSkeleton />
        ) : (formsQuery.data || []).length === 0 ? (
          <EmptyState title="No Statutory Forms Yet" message="Form 16 and annual tax certificates will appear here once published." />
        ) : (
          <GroupedSection header="Statutory Forms & Certificates">
            {(formsQuery.data || []).map((fm, idx) => {
              const code = asStr(fm.code || fm.id, 'FORM_16');
              const title = asStr(fm.title || fm.name, 'Form 16');
              return (
                <GroupedRow
                  key={code || String(idx)}
                  title={title}
                  subtitle={asStr(fm.year || fm.financialYear || fm.period, 'Prefilled Statutory Certificate')}
                  leading={
                    <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                      <PdfFileIcon size={22} />
                    </View>
                  }
                  trailing={
                    <Pressable
                      disabled={downloadingKey === code}
                      onPress={() =>
                        void handleDownloadPdf(
                          code,
                          hrmsApi.getStatutoryFormPdfPath(code),
                          `${code}.pdf`
                        )
                      }
                      style={[styles.dlPill, { backgroundColor: theme.bgBrandSoft }]}
                    >
                      <PdfFileIcon size={15} />
                      <AppText variant="micro" color={theme.brandPrimary}>
                        {downloadingKey === code ? '...' : 'PDF'}
                      </AppText>
                    </Pressable>
                  }
                  isLast={idx === (formsQuery.data || []).length - 1}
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

export function EssExpensesPanel({ initialTab }: { initialTab?: string } = {}) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const resolvedInitTab: 'claims' | 'loans' | 'submit' =
    initialTab === 'loans' || initialTab === 'submit' ? initialTab : 'claims';
  const [tab, setTab] = useState<'claims' | 'loans' | 'submit'>(resolvedInitTab);
  const [submitKind, setSubmitKind] = useState<'reimbursement' | 'loan'>('reimbursement');
  const [expandedLoanId, setExpandedLoanId] = useState<string | null>(null);

  // Claim fields
  const [claimCategory, setClaimCategory] = useState<(typeof EXPENSE_CATEGORIES)[number]>('Travel');
  const [mileageMode, setMileageMode] = useState(false);
  const [mileageKm, setMileageKm] = useState('');
  const [mileageRate, setMileageRate] = useState('12');
  const [title, setTitle] = useState('');
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayIsoDate);
  const [desc, setDesc] = useState('');
  const [receipt, setReceipt] = useState<PickedProofAttachment | null>(null);

  // Loan fields
  const [loanType, setLoanType] = useState<(typeof LOAN_TYPES)[number]['key']>('salary_advance');
  const [loanPrincipal, setLoanPrincipal] = useState('');
  const [loanTenure, setLoanTenure] = useState('12');
  const [deductionStartMonth, setDeductionStartMonth] = useState(defaultNextMonthYm);
  const [loanReason, setLoanReason] = useState('');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const dataQuery = useQuery({
    queryKey: ['ess-reimbursements-loans'],
    queryFn: () => hrmsApi.getMyReimbursementsAndLoans(),
  });

  const reimbursements = useMemo(() => {
    const raw = dataQuery.data;
    const list = raw?.claims ?? raw?.reimbursements;
    return Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
  }, [dataQuery.data]);

  const loans = useMemo(() => {
    const list = dataQuery.data?.loans;
    return Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
  }, [dataQuery.data]);

  const loanStats = useMemo(() => {
    const active = loans.filter((l) => ['active', 'approved', 'disbursed'].includes(asStr(l.status).toLowerCase())).length;
    const borrowed = loans.reduce((s, l) => s + asNum(l.principal ?? l.amount, 0), 0);
    const outstanding = loans.reduce((s, l) => s + asNum(l.outstandingBalance ?? l.outstandingAmount, 0), 0);
    return { active, borrowed, outstanding };
  }, [loans]);

  const estimatedEmi = useMemo(() => {
    const p = Number(loanPrincipal) || 0;
    const n = Math.max(1, Number(loanTenure) || 12);
    if (p <= 0) return 0;
    return Math.round((p / n) * 100) / 100;
  }, [loanPrincipal, loanTenure]);

  const submitClaimMutation = useMutation({
    mutationFn: () =>
      hrmsApi.submitMyReimbursement({
        title: title.trim(),
        category: claimCategory,
        merchant: merchant.trim() || undefined,
        amount: Number(amount),
        expenseDate: expenseDate.trim(),
        description: [claimCategory, desc.trim(), receipt ? `Receipt: ${receipt.name}` : null]
          .filter(Boolean)
          .join(' · '),
        receiptUrl: receipt?.dataUrl,
      }),
    onSuccess: async () => {
      setTitle('');
      setMerchant('');
      setAmount('');
      setDesc('');
      setReceipt(null);
      setErrMsg(null);
      void notifySuccess();
      setTab('claims');
      await queryClient.invalidateQueries({ queryKey: ['ess-reimbursements-loans'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrMsg(err instanceof Error ? err.message : 'Unable to submit reimbursement claim.');
    },
  });

  const submitLoanMutation = useMutation({
    mutationFn: () =>
      hrmsApi.requestMyLoan({
        loanType,
        principal: Number(loanPrincipal),
        tenureMonths: Math.max(1, Math.min(60, Number(loanTenure) || 12)),
        deductionStartMonth: deductionStartMonth.trim() || defaultNextMonthYm(),
        reason: loanReason.trim(),
      }),
    onSuccess: async () => {
      setLoanPrincipal('');
      setLoanReason('');
      setErrMsg(null);
      void notifySuccess();
      setTab('loans');
      await queryClient.invalidateQueries({ queryKey: ['ess-reimbursements-loans'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrMsg(err instanceof Error ? err.message : 'Unable to submit loan request.');
    },
  });

  return (
    <View style={styles.stack}>
      <MasterHrmsHeroBanner
        asset={tab === 'loans' ? 'receive_cash' : 'expense'}
        title={tab === 'loans' ? 'Loans & Advances' : 'Reimbursements & Claims'}
        subtitle="Track receipts, mileage claims & loan EMI schedules"
        badgeLabel={`${reimbursements.length + loans.length} ITEMS`}
        tone={tab === 'loans' ? 'info' : 'brand'}
        stats={[
          { label: 'Claims', value: String(reimbursements.length) },
          { label: 'Active Loans', value: String(loanStats.active) },
          { label: 'Outstanding', value: formatCurrency(loanStats.outstanding) },
        ]}
      />

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'claims', label: 'Claims', count: reimbursements.length },
          { key: 'loans', label: 'Loans', count: loans.length },
          { key: 'submit', label: 'New Request' },
        ]}
      />

      <SwipeTabView
        tabs={['claims', 'loans', 'submit'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'claims' ? (
        dataQuery.isLoading ? (
          <PayrollSkeleton />
        ) : dataQuery.isError ? (
          <ErrorState message="Unable to load reimbursements." onRetry={() => void dataQuery.refetch()} />
        ) : reimbursements.length === 0 ? (
          <EmptyState illustration="expenses" title="No Expense Claims" message="Tap New Request to submit a reimbursement claim." />
        ) : (
          <GroupedSection header="Expense Reimbursements">
            {reimbursements.map((item, idx) => (
              <GroupedRow
                key={asStr(item.id) || String(idx)}
                title={asStr(item.title, 'Expense Claim')}
                subtitle={`${formatShortDate(item.expenseDate || item.createdAt)} · ${formatCurrency(asNum(item.amount, 0))}${item.merchant ? ` · ${asStr(item.merchant)}` : ''}`}
                leading={
                  <MasterHrmsAssetIcon
                    name="expense"
                    size={22}
                    containerSize={38}
                    backgroundColor={theme.bgWarningSoft}
                    radius={Radius.sm}
                  />
                }
                trailing={<AppBadge label={asStr(item.status, 'PENDING').toUpperCase()} tone={statusTone(item.status)} />}
                isLast={idx === reimbursements.length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'loans' ? (
        dataQuery.isLoading ? (
          <PayrollSkeleton />
        ) : loans.length === 0 ? (
          <EmptyState illustration="wallet" title="No Active Loans" message="Salary advances and employee loans will appear here." />
        ) : (
          <>
            <View style={styles.statGrid3}>
              <AppCard padding={12} style={styles.statCard}>
                <AppText variant="h3" color={theme.brandPrimary} tabular>{loanStats.active}</AppText>
                <AppText variant="micro" color={theme.textSecondary}>Active</AppText>
              </AppCard>
              <AppCard padding={12} style={styles.statCard}>
                <AppText variant="captionSemiBold" color={theme.textPrimary} tabular numberOfLines={1}>
                  {formatCurrency(loanStats.borrowed)}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary}>Borrowed</AppText>
              </AppCard>
              <AppCard padding={12} style={styles.statCard}>
                <AppText variant="captionSemiBold" color={theme.warning} tabular numberOfLines={1}>
                  {formatCurrency(loanStats.outstanding)}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary}>Outstanding</AppText>
              </AppCard>
            </View>

            <GroupedSection header="Employee Loans & EMI Schedule">
              {loans.map((ln, idx) => {
                const loanId = asStr(ln.id) || String(idx);
                const installments = Array.isArray(ln.installments) ? (ln.installments as Record<string, unknown>[]) : [];
                const expanded = expandedLoanId === loanId;
                const emi = asNum(ln.monthlyEmi, 0);
                const out = asNum(ln.outstandingBalance, 0);
                return (
                  <React.Fragment key={loanId}>
                    <GroupedRow
                      title={asStr(ln.loanType, 'Salary Loan').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      subtitle={`${formatCurrency(asNum(ln.principal ?? ln.amount, 0))} · ${asNum(ln.tenureMonths, 12)} mos${emi > 0 ? ` · EMI ${formatCurrency(emi)}` : ''}`}
                      leading={
                        <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                          <AppSymbol name="banknote" size={18} color={theme.accentInfo} weight="medium" />
                        </View>
                      }
                      trailing={
                        <View style={styles.trailingRow}>
                          <AppBadge label={asStr(ln.status, 'PENDING').toUpperCase()} tone={statusTone(ln.status)} />
                          {installments.length > 0 ? (
                            <AppSymbol
                              name={expanded ? 'chevron.up' : 'chevron.down'}
                              size={14}
                              color={theme.textMuted}
                            />
                          ) : null}
                        </View>
                      }
                      onPress={
                        installments.length > 0
                          ? () => {
                              impactLight();
                              setExpandedLoanId(expanded ? null : loanId);
                            }
                          : undefined
                      }
                      isLast={!expanded && idx === loans.length - 1}
                    />
                    {expanded ? (
                      <GroupedRow isLast={idx === loans.length - 1}>
                        <View style={styles.scheduleWrap}>
                          <AppText variant="captionSemiBold" color={theme.textSecondary}>
                            Repayment Schedule · Outstanding {formatCurrency(out)}
                          </AppText>
                          {installments.slice(0, 12).map((inst, iIdx) => (
                            <View key={asStr(inst.id) || String(iIdx)} style={styles.instRow}>
                              <AppText variant="micro" color={theme.textSecondary} tabular>
                                #{asNum(inst.installmentNumber, iIdx + 1)} · {asStr(inst.dueMonth || formatShortDate(inst.dueDate))}
                              </AppText>
                              <AppText variant="captionSemiBold" tabular>
                                {formatCurrency(asNum(inst.amount ?? inst.emiAmount, emi))}
                              </AppText>
                              <AppBadge label={asStr(inst.status, 'PENDING').toUpperCase()} tone={statusTone(inst.status)} />
                            </View>
                          ))}
                        </View>
                      </GroupedRow>
                    ) : null}
                  </React.Fragment>
                );
              })}
            </GroupedSection>
          </>
        )
      ) : null}

      {tab === 'submit' ? (
        <AppCard padding={16} style={styles.formCard}>
          <SegmentedControl
            value={submitKind}
            onChange={(next) => {
              setErrMsg(null);
              setSubmitKind(next);
            }}
            options={[
              { key: 'reimbursement', label: 'Expense Claim' },
              { key: 'loan', label: 'Loan / Advance' },
            ]}
          />
          {submitKind === 'reimbursement' ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {EXPENSE_CATEGORIES.map((cat) => {
                  const active = claimCategory === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => {
                        impactLight();
                        setClaimCategory(cat);
                      }}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {cat}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={styles.rowBetween}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Distance / Mileage Calculator
                </AppText>
                <Pressable
                  onPress={() => {
                    impactLight();
                    setMileageMode((m) => !m);
                  }}
                  style={[styles.dlPill, { backgroundColor: mileageMode ? theme.brandPrimary : theme.bgInfoSoft }]}
                >
                  <AppSymbol
                    name="safari"
                    size={13}
                    color={mileageMode ? theme.textOnBrand : theme.accentInfo}
                    weight="semibold"
                  />
                  <AppText variant="micro" color={mileageMode ? theme.textOnBrand : theme.accentInfo}>
                    {mileageMode ? 'Hide Mileage' : 'Add Mileage'}
                  </AppText>
                </Pressable>
              </View>
              {mileageMode ? (
                <View style={[styles.emiCard, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                  <View style={styles.rowGap}>
                    <TextInput
                      value={mileageKm}
                      onChangeText={(val) => {
                        setMileageKm(val);
                        const km = Number(val) || 0;
                        const rate = Number(mileageRate) || 0;
                        if (km > 0 && rate > 0) {
                          setAmount(String(Math.round(km * rate * 100) / 100));
                          if (!title.trim()) setTitle(`Travel Mileage (${km} km)`);
                        }
                      }}
                      placeholder="Distance (km)"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      keyboardType="decimal-pad"
                      style={[styles.input, styles.flex, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
                    />
                    <TextInput
                      value={mileageRate}
                      onChangeText={(val) => {
                        setMileageRate(val);
                        const km = Number(mileageKm) || 0;
                        const rate = Number(val) || 0;
                        if (km > 0 && rate > 0) {
                          setAmount(String(Math.round(km * rate * 100) / 100));
                        }
                      }}
                      placeholder="Rate/km"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      keyboardType="decimal-pad"
                      style={[styles.input, { width: 96, backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
                    />
                  </View>
                  <AppText variant="micro" color={theme.textSecondary} tabular>
                    Calculated: {(Number(mileageKm) || 0)} km × {formatCurrency(Number(mileageRate) || 0)}/km ={' '}
                    {formatCurrency((Number(mileageKm) || 0) * (Number(mileageRate) || 0))}
                  </AppText>
                </View>
              ) : null}
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Claim title (e.g. Client Travel Cab)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="sentences"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <View style={styles.rowGap}>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  placeholder="Amount (INR)"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="decimal-pad"
                  autoCapitalize="none"
                  returnKeyType="next"
                  style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
                <DatePickerField
                  label="Expense Date"
                  value={expenseDate}
                  onChange={setExpenseDate}
                  style={styles.flex}
                />
              </View>
              <TextInput
                value={merchant}
                onChangeText={setMerchant}
                placeholder="Merchant / Vendor (optional)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="words"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={desc}
                onChangeText={setDesc}
                placeholder="Notes or receipt reference..."
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="sentences"
                returnKeyType="done"
                multiline
                style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <AnimatedMobileFileUpload
                compact
                title="Supporting receipt"
                subtitle="Photo or PDF proof"
                sources={['library', 'camera', 'document']}
                attachment={receipt}
                disabled={submitClaimMutation.isPending}
                onAttach={(picked) => {
                  setErrMsg(null);
                  setReceipt(picked);
                }}
                onRemove={() => setReceipt(null)}
                testID="expense-receipt-upload"
              />
              {errMsg ? <AppText variant="caption" color={theme.danger}>{errMsg}</AppText> : null}
              <AppButton
                label={submitClaimMutation.isPending ? 'Submitting...' : 'Submit Reimbursement'}
                variant="primary"
                loading={submitClaimMutation.isPending}
                disabled={!title.trim() || !(Number(amount) > 0)}
                onPress={() => submitClaimMutation.mutate()}
              />
            </>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {LOAN_TYPES.map((lt) => {
                  const active = loanType === lt.key;
                  return (
                    <Pressable
                      key={lt.key}
                      onPress={() => {
                        impactLight();
                        setLoanType(lt.key);
                      }}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {lt.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={styles.rowGap}>
                <TextInput
                  value={loanPrincipal}
                  onChangeText={setLoanPrincipal}
                  placeholder="Loan Amount (INR)"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="numeric"
                  autoCapitalize="none"
                  returnKeyType="next"
                  style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
                <TextInput
                  value={loanTenure}
                  onChangeText={setLoanTenure}
                  placeholder="Months"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="numeric"
                  autoCapitalize="none"
                  returnKeyType="next"
                  style={[styles.input, { width: 92, backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
              </View>
              <TextInput
                value={deductionStartMonth}
                onChangeText={setDeductionStartMonth}
                placeholder="Deduction Start Month (YYYY-MM)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />

              {/* Live EMI Calculator Card */}
              {estimatedEmi > 0 ? (
                <View style={[styles.emiCard, { backgroundColor: theme.bgInfoSoft, borderColor: theme.borderSubtle }]}>
                  <View style={styles.rowBetween}>
                    <View style={styles.trailingRow}>
                      <AppSymbol name="percent" size={14} color={theme.accentInfo} weight="semibold" />
                      <AppText variant="captionSemiBold" color={theme.accentInfo}>
                        Live EMI Calculator (0% Employee Loan)
                      </AppText>
                    </View>
                    <AppBadge label={`${Math.max(1, Number(loanTenure) || 12)} MOS`} tone="info" />
                  </View>
                  <View style={styles.rowBetween}>
                    <View>
                      <AppText variant="micro" color={theme.textSecondary}>Monthly EMI</AppText>
                      <AppText variant="h3" color={theme.textPrimary} tabular>
                        {formatCurrency(estimatedEmi)}
                      </AppText>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <AppText variant="micro" color={theme.textSecondary}>Starts From</AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                        {deductionStartMonth || defaultNextMonthYm()}
                      </AppText>
                    </View>
                  </View>
                </View>
              ) : null}

              <TextInput
                value={loanReason}
                onChangeText={setLoanReason}
                placeholder="Purpose for salary advance / loan..."
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="sentences"
                returnKeyType="done"
                multiline
                style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              {errMsg ? <AppText variant="caption" color={theme.danger}>{errMsg}</AppText> : null}
              <AppButton
                label={submitLoanMutation.isPending ? 'Submitting...' : 'Request Loan'}
                variant="primary"
                loading={submitLoanMutation.isPending}
                disabled={!(Number(loanPrincipal) > 0) || !loanReason.trim()}
                onPress={() => submitLoanMutation.mutate()}
              />
            </>
          )}
        </AppCard>
      ) : null}
      </SwipeTabView>
    </View>
  );
}

export function EssBenefitsPanel() {
  const theme = useAppTheme();
  const benefitsQuery = useQuery({
    queryKey: ['ess-benefits'],
    queryFn: () => hrmsApi.getMyBenefits(),
  });

  if (benefitsQuery.isLoading) return <PayrollSkeleton />;
  if (benefitsQuery.isError) {
    return <ErrorState message="Unable to load benefits." onRetry={() => void benefitsQuery.refetch()} />;
  }

  const raw = benefitsQuery.data || {};
  const enrollments = (Array.isArray(raw.enrollments) ? raw.enrollments : Array.isArray(raw.plans) ? raw.plans : []) as Record<string, unknown>[];
  const grants = (Array.isArray(raw.esopGrants) ? raw.esopGrants : Array.isArray(raw.grants) ? raw.grants : []) as Record<string, unknown>[];

  if (enrollments.length === 0 && grants.length === 0) {
    return <EmptyState title="No Benefits Enrolled" message="Health insurance plans and ESOP grants will appear here once assigned." />;
  }

  return (
    <View style={styles.stack}>
      {enrollments.length > 0 ? (
        <GroupedSection header="Active Benefit Plans">
          {enrollments.map((b, idx) => (
            <GroupedRow
              key={asStr(b.id) || String(idx)}
              title={asStr((b.plan as Record<string, unknown> | undefined)?.name) || asStr(b.name || b.planName, 'Benefit Plan')}
              subtitle={asStr(b.coverageSummary || b.category, 'Employee Benefit')}
              leading={
                <View style={[styles.iconTile, { backgroundColor: theme.bgSuccessSoft }]}>
                  <AppSymbol name="shield.checkmark" size={18} color={theme.success} weight="medium" />
                </View>
              }
              trailing={<AppBadge label={asStr(b.status, 'ACTIVE').toUpperCase()} tone={statusTone(b.status)} />}
              isLast={idx === enrollments.length - 1}
            />
          ))}
        </GroupedSection>
      ) : null}

      {grants.length > 0 ? (
        <GroupedSection header="ESOP & Equity Grants">
          {grants.map((g, idx) => (
            <GroupedRow
              key={asStr(g.id) || String(idx)}
              title={`${asNum(g.totalUnits ?? g.units, 0).toLocaleString()} Units`}
              subtitle={`Vested: ${asNum(g.vestedUnits, 0).toLocaleString()} · Grant ${formatShortDate(g.grantDate)}`}
              trailing={<AppBadge label={asStr(g.status, 'ACTIVE').toUpperCase()} tone="violet" />}
              isLast={idx === grants.length - 1}
            />
          ))}
        </GroupedSection>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  flex: { flex: 1 },
  formCard: { gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  trailingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dlBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dlPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  chipRow: { gap: 8, paddingVertical: 2 },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statGrid3: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, alignItems: 'center', gap: 3 },
  emiCard: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  scheduleWrap: { gap: 8, width: '100%' },
  instRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  input: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
  },
  textArea: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 82,
    textAlignVertical: 'top',
    fontSize: 16,
  },
});
