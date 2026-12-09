import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { asNum, asStr, formatCurrency, formatShortDate, statusTone, todayIsoDate } from './helpers';

export function EssPayrollPanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'payslips' | 'salary' | 'tax' | 'forms'>('payslips');
  const [salaryVisible, setSalaryVisible] = useState(false);
  const [askPayrollInput, setAskPayrollInput] = useState('');
  const [askPayrollStatus, setAskPayrollStatus] = useState<string | null>(null);

  // Tax form
  const [taxRegime, setTaxRegime] = useState<'new' | 'old'>('new');
  const [sec80C, setSec80C] = useState('0');
  const [sec80D, setSec80D] = useState('0');
  const [hraRent, setHraRent] = useState('0');
  const [taxError, setTaxError] = useState<string | null>(null);

  const payslipsQuery = useQuery({
    queryKey: ['ess-payslips'],
    queryFn: () => hrmsApi.getPayslips(),
    enabled: tab === 'payslips',
  });

  const salaryQuery = useQuery({
    queryKey: ['ess-salary-structure'],
    queryFn: () => hrmsApi.getMySalaryStructure(),
    enabled: tab === 'salary',
  });

  const taxQuery = useQuery({
    queryKey: ['ess-tax-declaration'],
    queryFn: () => hrmsApi.getMyTaxDeclaration(),
    enabled: tab === 'tax',
  });

  const formsQuery = useQuery({
    queryKey: ['ess-statutory-forms'],
    queryFn: () => hrmsApi.getMyStatutoryForms(),
    enabled: tab === 'forms',
  });

  const taxMutation = useMutation({
    mutationFn: () =>
      hrmsApi.submitMyTaxDeclaration({
        financialYear: `${new Date().getFullYear()}-${String((new Date().getFullYear() + 1) % 100).padStart(2, '0')}`,
        taxRegime,
        section80C: Number(sec80C) || 0,
        section80D: Number(sec80D) || 0,
        houseRentPaid: Number(hraRent) || 0,
      }),
    onSuccess: async () => {
      setTaxError(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-tax-declaration'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setTaxError(err instanceof Error ? err.message : 'Unable to save tax declaration.');
    },
  });

  const payslips = useMemo(() => (Array.isArray(payslipsQuery.data) ? payslipsQuery.data : []), [payslipsQuery.data]);
  const latestPayslip = payslips[0] || null;

  const salaryComponents = useMemo(() => {
    const raw = salaryQuery.data || {};
    const list = (raw.components || raw.earnings || raw.breakdown || []) as Record<string, unknown>[];
    return Array.isArray(list) ? list : [];
  }, [salaryQuery.data]);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'payslips', label: 'Payslips' },
          { key: 'salary', label: 'Salary' },
          { key: 'tax', label: 'Tax' },
          { key: 'forms', label: 'Form 16' },
        ]}
      />

      {tab === 'payslips' ? (
        payslipsQuery.isLoading ? (
          <LoadingState message="Loading payroll records..." />
        ) : payslipsQuery.isError ? (
          <ErrorState message="Unable to load payslips." onRetry={() => void payslipsQuery.refetch()} />
        ) : payslips.length === 0 ? (
          <EmptyState
            title="No Payslips Published"
            message="Your generated monthly payslips will appear here once processed by Payroll."
          />
        ) : (
          <>
            <AppCard padding={18} style={styles.formCard}>
              <View style={styles.rowBetween}>
                <AppText variant="micro" color={theme.textSecondary}>
                  {(asStr(latestPayslip?.monthLabel) || asStr(latestPayslip?.period, 'LATEST PAYSLIP')).toUpperCase()}
                </AppText>
                <Pressable onPress={() => setSalaryVisible((v) => !v)} hitSlop={10}>
                  <AppSymbol
                    name={salaryVisible ? 'eye.slash' : 'eye'}
                    size={18}
                    color={theme.textSecondary}
                    weight="medium"
                  />
                </Pressable>
              </View>
              <AppText variant="display" color={theme.textPrimary} tabular>
                {salaryVisible
                  ? formatCurrency(asNum(latestPayslip?.netPay ?? latestPayslip?.netSalary, 0))
                  : '₹ ••,•••.••'}
              </AppText>
              <View style={styles.rowGap}>
                <AppButton
                  label="Earned Wage (EWA)"
                  variant="info"
                  onPress={() => router.push('/ess/ewa')}
                  style={styles.flex}
                  icon={<AppSymbol name="wallet" size={16} color={theme.textOnBrand} weight="semibold" />}
                />
                <AppButton
                  label="Benefits"
                  variant="outline"
                  onPress={() => router.push('/ess/benefits')}
                  style={styles.flex}
                />
              </View>
            </AppCard>

            {latestPayslip?.id ? (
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
                {askPayrollStatus ? (
                  <AppText variant="caption" color={theme.accentInfo}>
                    {askPayrollStatus}
                  </AppText>
                ) : null}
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
            ) : null}

            <GroupedSection header="Monthly Payslips">
              {payslips.map((ps, idx) => {
                const net = asNum(ps.netPay ?? ps.netSalary, 0);
                const gross = asNum(ps.grossPay ?? ps.grossSalary ?? ps.gross, 0);
                const label =
                  asStr(ps.monthLabel) ||
                  asStr(ps.period) ||
                  (ps.periodMonth && ps.periodYear ? `${ps.periodMonth}/${ps.periodYear}` : asStr(ps.month, 'Payslip'));
                const status = asStr(ps.status, 'ISSUED').toUpperCase();
                return (
                  <GroupedRow
                    key={asStr(ps.id) || String(idx)}
                    title={label}
                    subtitle={`Gross: ${salaryVisible ? formatCurrency(gross) : '₹ ••,•••'} · Net: ${salaryVisible ? formatCurrency(net) : '₹ ••,•••'}`}
                    leading={
                      <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                        <AppSymbol name="creditcard" size={18} color={theme.brandPrimary} weight="medium" />
                      </View>
                    }
                    trailing={<AppBadge label={status} tone={statusTone(status)} />}
                    isLast={idx === payslips.length - 1}
                  />
                );
              })}
            </GroupedSection>
          </>
        )
      ) : null}

      {tab === 'salary' ? (
        salaryQuery.isLoading ? (
          <LoadingState message="Loading salary structure..." />
        ) : salaryQuery.isError ? (
          <ErrorState message="Unable to load salary structure." onRetry={() => void salaryQuery.refetch()} />
        ) : (
          <>
            <AppCard padding={16} style={styles.formCard}>
              <View style={styles.rowBetween}>
                <AppText variant="cardTitle">Annual CTC</AppText>
                <Pressable onPress={() => setSalaryVisible((v) => !v)} hitSlop={10}>
                  <AppSymbol name={salaryVisible ? 'eye.slash' : 'eye'} size={18} color={theme.textSecondary} weight="medium" />
                </Pressable>
              </View>
              <AppText variant="h1" color={theme.brandPrimary} tabular>
                {salaryVisible
                  ? formatCurrency(asNum(salaryQuery.data?.ctcAnnual ?? salaryQuery.data?.annualCtc ?? salaryQuery.data?.ctc, 0))
                  : '₹ ••,••,•••'}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Tax Regime: {asStr(salaryQuery.data?.taxRegime, 'New').toUpperCase()} · Basic:{' '}
                {salaryVisible ? formatCurrency(asNum(salaryQuery.data?.basicSalary, 0)) : '₹ ••,•••'}
              </AppText>
            </AppCard>

            {salaryComponents.length > 0 ? (
              <GroupedSection header="Salary Breakdown">
                {salaryComponents.map((comp, idx) => (
                  <GroupedRow
                    key={asStr(comp.id) || String(idx)}
                    title={asStr(comp.name || comp.componentName, 'Component')}
                    subtitle={asStr(comp.type || comp.category, 'Earning')}
                    trailing={
                      <AppText variant="bodySemiBold" tabular>
                        {salaryVisible ? formatCurrency(asNum(comp.amount ?? comp.monthlyAmount, 0)) : '₹ ••,•••'}
                      </AppText>
                    }
                    isLast={idx === salaryComponents.length - 1}
                  />
                ))}
              </GroupedSection>
            ) : (
              <EmptyState title="Salary Components" message="Detailed component splits will appear once assigned by HR." />
            )}
          </>
        )
      ) : null}

      {tab === 'tax' ? (
        taxQuery.isLoading ? (
          <LoadingState message="Loading tax declaration..." />
        ) : (
          <AppCard padding={16} style={styles.formCard}>
            <View style={styles.rowBetween}>
              <AppText variant="cardTitle">Investment & Tax Declaration</AppText>
              <AppBadge label={asStr(taxQuery.data?.status, 'DRAFT').toUpperCase()} tone={statusTone(taxQuery.data?.status)} />
            </View>
            <SegmentedControl
              value={taxRegime}
              onChange={setTaxRegime}
              options={[
                { key: 'new', label: 'New Regime' },
                { key: 'old', label: 'Old Regime' },
              ]}
            />
            <TextInput
              value={sec80C}
              onChangeText={setSec80C}
              placeholder="Section 80C (PF, ELSS, LIC) in INR"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              keyboardType="numeric"
              autoCapitalize="none"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={sec80D}
              onChangeText={setSec80D}
              placeholder="Section 80D (Health Insurance) in INR"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              keyboardType="numeric"
              autoCapitalize="none"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={hraRent}
              onChangeText={setHraRent}
              placeholder="Annual House Rent Paid (HRA) in INR"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              keyboardType="numeric"
              autoCapitalize="none"
              returnKeyType="done"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {taxError ? (
              <AppText variant="caption" color={theme.danger}>
                {taxError}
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

      {tab === 'forms' ? (
        formsQuery.isLoading ? (
          <LoadingState message="Loading Form 16 & statutory documents..." />
        ) : (formsQuery.data || []).length === 0 ? (
          <EmptyState title="No Statutory Forms Yet" message="Form 16 and annual tax certificates will appear here once published." />
        ) : (
          <GroupedSection header="Statutory Forms & Certificates">
            {(formsQuery.data || []).map((fm, idx) => (
              <GroupedRow
                key={asStr(fm.code || fm.id) || String(idx)}
                title={asStr(fm.title || fm.name, 'Form 16')}
                subtitle={asStr(fm.financialYear || fm.period, 'Statutory Certificate')}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                    <AppSymbol name="doc" size={18} color={theme.accentInfo} weight="medium" />
                  </View>
                }
                trailing={<AppBadge label={asStr(fm.status, 'AVAILABLE').toUpperCase()} tone="success" />}
                isLast={idx === (formsQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}
    </View>
  );
}

export function EssExpensesPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'claims' | 'loans' | 'submit'>('claims');
  const [submitKind, setSubmitKind] = useState<'reimbursement' | 'loan'>('reimbursement');

  // Claim fields
  const [title, setTitle] = useState('');
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayIsoDate);
  const [desc, setDesc] = useState('');

  // Loan fields
  const [loanPrincipal, setLoanPrincipal] = useState('');
  const [loanTenure, setLoanTenure] = useState('12');
  const [loanReason, setLoanReason] = useState('');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const dataQuery = useQuery({
    queryKey: ['ess-reimbursements-loans'],
    queryFn: () => hrmsApi.getMyReimbursementsAndLoans(),
  });

  const reimbursements = useMemo(() => {
    const list = dataQuery.data?.reimbursements;
    return Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
  }, [dataQuery.data]);

  const loans = useMemo(() => {
    const list = dataQuery.data?.loans;
    return Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
  }, [dataQuery.data]);

  const submitClaimMutation = useMutation({
    mutationFn: () =>
      hrmsApi.submitMyReimbursement({
        title: title.trim(),
        merchant: merchant.trim() || undefined,
        amount: Number(amount),
        expenseDate: expenseDate.trim(),
        description: desc.trim() || undefined,
      }),
    onSuccess: async () => {
      setTitle('');
      setMerchant('');
      setAmount('');
      setDesc('');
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
        loanType: 'Salary Advance',
        principal: Number(loanPrincipal),
        tenureMonths: Math.max(1, Number(loanTenure) || 12),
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
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'claims', label: 'Claims', count: reimbursements.length },
          { key: 'loans', label: 'Loans', count: loans.length },
          { key: 'submit', label: 'New Request' },
        ]}
      />

      {tab === 'claims' ? (
        dataQuery.isLoading ? (
          <LoadingState message="Loading reimbursements..." />
        ) : dataQuery.isError ? (
          <ErrorState message="Unable to load reimbursements." onRetry={() => void dataQuery.refetch()} />
        ) : reimbursements.length === 0 ? (
          <EmptyState title="No Expense Claims" message="Tap New Request to submit a reimbursement claim." />
        ) : (
          <GroupedSection header="Expense Reimbursements">
            {reimbursements.map((item, idx) => (
              <GroupedRow
                key={asStr(item.id) || String(idx)}
                title={asStr(item.title, 'Expense Claim')}
                subtitle={`${formatShortDate(item.expenseDate || item.createdAt)} · ${formatCurrency(asNum(item.amount, 0))}`}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: theme.bgWarningSoft }]}>
                    <AppSymbol name="receipt" size={18} color={theme.warning} weight="medium" />
                  </View>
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
          <LoadingState message="Loading loans & advances..." />
        ) : loans.length === 0 ? (
          <EmptyState title="No Active Loans" message="Salary advances and employee loans will appear here." />
        ) : (
          <GroupedSection header="Employee Loans & Advances">
            {loans.map((ln, idx) => (
              <GroupedRow
                key={asStr(ln.id) || String(idx)}
                title={asStr(ln.loanType, 'Salary Loan')}
                subtitle={`${formatCurrency(asNum(ln.principal ?? ln.amount, 0))} · ${asNum(ln.tenureMonths, 12)} mos`}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                    <AppSymbol name="banknote" size={18} color={theme.accentInfo} weight="medium" />
                  </View>
                }
                trailing={<AppBadge label={asStr(ln.status, 'PENDING').toUpperCase()} tone={statusTone(ln.status)} />}
                isLast={idx === loans.length - 1}
              />
            ))}
          </GroupedSection>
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
                <TextInput
                  value={expenseDate}
                  onChangeText={setExpenseDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="numbers-and-punctuation"
                  autoCapitalize="none"
                  returnKeyType="next"
                  style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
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
                  style={[styles.input, { width: 96, backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
              </View>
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
    </View>
  );
}

export function EssBenefitsPanel() {
  const theme = useAppTheme();
  const benefitsQuery = useQuery({
    queryKey: ['ess-benefits'],
    queryFn: () => hrmsApi.getMyBenefits(),
  });

  if (benefitsQuery.isLoading) return <LoadingState message="Loading benefits & ESOPs..." />;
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  textArea: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 82,
    textAlignVertical: 'top',
    fontSize: 15,
  },
});
