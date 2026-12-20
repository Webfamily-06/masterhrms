import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Color, Href, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { asNum, asStr, todayIsoDate } from '@/components/ess/helpers';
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
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type WizardStep = 0 | 1 | 2 | 3;

const WIZARD_STEPS: readonly {
  index: WizardStep;
  label: string;
  shortLabel: string;
  icon: AppSymbolName;
}[] = [
  { index: 0, label: 'Personal', shortLabel: 'Personal', icon: 'person' },
  { index: 1, label: 'Job & Pay', shortLabel: 'Job & Pay', icon: 'briefcase' },
  { index: 2, label: 'Bank & Tax', shortLabel: 'Bank & Tax', icon: 'banknote' },
  { index: 3, label: 'Review', shortLabel: 'Review', icon: 'checkmark.circle' },
];

const EMPLOYMENT_TYPES = [
  { key: 'full_time', label: 'Full-time' },
  { key: 'fixed_term', label: 'Fixed-term' },
  { key: 'part_time', label: 'Part-time' },
  { key: 'intern', label: 'Intern' },
] as const;

type EmploymentTypeKey = (typeof EMPLOYMENT_TYPES)[number]['key'];

const SALARY_PRESETS = [
  { label: '₹40K', value: 40000 },
  { label: '₹75K', value: 75000 },
  { label: '₹1.2L', value: 120000 },
  { label: '₹2L', value: 200000 },
] as const;

const WORK_STATES = ['MH', 'KA', 'DL', 'TN', 'GJ', 'TG'] as const;

const BANK_PRESETS = ['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'SBI', 'Kotak'] as const;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

function firstOfNextMonthIso(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return next.toISOString().slice(0, 10);
}

function fifteenthOfMonthIso(): string {
  const now = new Date();
  const mid = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 15));
  return mid.toISOString().slice(0, 10);
}

function isValidIsoDate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return false;
  const d = new Date(val.trim());
  return !Number.isNaN(d.getTime());
}

export default function AddEmployeeSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion() ?? false;
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const currency = 'INR';
  const statutory = useMemo(() => getStatutoryLabels('IN'), []);

  // Refs for keyboard next chaining
  const lastNameRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const phoneRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const salaryRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const startDateRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const bankAccRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const ifscRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [step, setStep] = useState<WizardStep>(0);
  const [feedback, setFeedback] = useState<{ tone: 'danger' | 'success'; message: string } | null>(
    null
  );
  const [createdEmployee, setCreatedEmployee] = useState<{ id: string; name: string } | null>(null);

  // Step 1: Personal
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');

  // Step 2: Job & Pay
  const [designation, setDesignation] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedDeptName, setSelectedDeptName] = useState<string>('');
  const [employmentType, setEmploymentType] = useState<EmploymentTypeKey>('full_time');
  const [monthlySalaryText, setMonthlySalaryText] = useState('85000');
  const [startDate, setStartDate] = useState<string>(() => todayIsoDate());

  // Step 3: Bank & Tax
  const [taxRegime, setTaxRegime] = useState<'new' | 'old'>('new');
  const [workState, setWorkState] = useState<string>('MH');
  const [pfEligible, setPfEligible] = useState(true);
  const [esiEligible, setEsiEligible] = useState(true);
  const [ptEligible, setPtEligible] = useState(true);
  const [tdsEligible, setTdsEligible] = useState(true);
  const [pan, setPan] = useState('');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [bankAccount, setBankAccount] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');

  // Live first payslip preview state
  const [previewData, setPreviewData] = useState<Record<string, unknown> | null>(null);

  const orgStructureQuery = useQuery({
    queryKey: ['hr-org-structure-for-add-emp'],
    queryFn: () => hrmsApi.getHrOrgStructure(),
    retry: false,
    staleTime: 60_000,
  });

  const departments = useMemo<{ id: string; name: string }[]>(() => {
    const raw = (orgStructureQuery.data || {}) as Record<string, unknown>;
    const list = Array.isArray(raw.departments)
      ? (raw.departments as Record<string, unknown>[])
      : [];
    return list
      .map((d) => ({
        id: asStr(d.id),
        name: asStr(d.name),
      }))
      .filter((d) => Boolean(d.name));
  }, [orgStructureQuery.data]);

  const parsedSalary = useMemo(() => {
    const n = Number(monthlySalaryText.replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }, [monthlySalaryText]);

  const previewMutation = useMutation({
    mutationFn: () =>
      paydeskApi.previewFirstPayslip({
        baseSalary: parsedSalary,
        monthlyCtc: parsedSalary,
        startDate: isValidIsoDate(startDate) ? startDate.trim() : todayIsoDate(),
        joinDate: isValidIsoDate(startDate) ? startDate.trim() : todayIsoDate(),
        firstName: firstName.trim() || 'New',
        lastName: lastName.trim() || 'Joiner',
        email: email.trim() || 'joiner@company.com',
        taxRegime,
        state: workState,
        pfEligible,
        esiEligible,
        ptEligible,
        tdsEligible,
      }),
    onSuccess: (res) => {
      setPreviewData(res);
    },
  });

  useEffect(() => {
    if (step < 1 || parsedSalary <= 0) return;
    const timer = setTimeout(() => {
      previewMutation.mutate();
    }, 260);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, parsedSalary, startDate, taxRegime, workState, pfEligible, esiEligible, ptEligible, tdsEligible]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const cleanedPan = pan.trim().toUpperCase();
      const cleanedIfsc = bankIfsc.trim().toUpperCase();
      const payload: Record<string, unknown> = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        employmentType,
        baseSalary: parsedSalary,
        salary: parsedSalary,
        joiningDate: isValidIsoDate(startDate) ? startDate.trim() : todayIsoDate(),
        joinedAt: isValidIsoDate(startDate) ? startDate.trim() : todayIsoDate(),
        taxRegime,
        workStateCode: workState,
        pfEligible,
        esiEligible,
        ptEligible,
        tdsEligible,
      };
      if (phone.trim()) payload.phone = phone.trim();
      if (employeeCode.trim()) payload.employeeCode = employeeCode.trim().toUpperCase();
      if (designation.trim()) {
        payload.designation = designation.trim();
        payload.position = designation.trim();
      }
      if (selectedDeptId && UUID_REGEX.test(selectedDeptId)) {
        payload.departmentId = selectedDeptId;
      }
      if (cleanedPan) payload.pan = cleanedPan;
      if (bankName.trim()) payload.bankName = bankName.trim();
      if (bankAccount.trim()) payload.bankAccount = bankAccount.trim();
      if (cleanedIfsc) payload.bankIfsc = cleanedIfsc;

      return paydeskApi.createHrEmployee(
        payload as unknown as Parameters<typeof paydeskApi.createHrEmployee>[0]
      );
    },
    onSuccess: async (res) => {
      void notifySuccess();
      const createdId = asStr(res.id || (res.employee as Record<string, unknown> | undefined)?.id);
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      setCreatedEmployee({ id: createdId, name: fullName });
      setFeedback({
        tone: 'success',
        message: `${fullName} added to HR directory and enrolled in payroll.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-employees'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-org-chart-metrics'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-people-summary'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Could not create employee record.',
      });
    },
  });

  const validateStep = (targetStep: WizardStep): boolean => {
    if (targetStep === 0) {
      if (!firstName.trim()) {
        setFeedback({ tone: 'danger', message: 'Enter employee first name.' });
        return false;
      }
      if (!lastName.trim()) {
        setFeedback({ tone: 'danger', message: 'Enter employee last name.' });
        return false;
      }
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setFeedback({ tone: 'danger', message: 'Enter a valid work email address.' });
        return false;
      }
    }
    if (targetStep === 1) {
      if (parsedSalary <= 0) {
        setFeedback({ tone: 'danger', message: 'Enter a monthly base salary greater than zero.' });
        return false;
      }
      if (!isValidIsoDate(startDate)) {
        setFeedback({ tone: 'danger', message: 'Enter a valid start date (YYYY-MM-DD).' });
        return false;
      }
    }
    if (targetStep === 2) {
      const cleanedPan = pan.trim().toUpperCase();
      const cleanedIfsc = bankIfsc.trim().toUpperCase();
      if (cleanedPan && !PAN_REGEX.test(cleanedPan)) {
        setFeedback({ tone: 'danger', message: 'PAN must match format ABCDE1234F (or leave blank).' });
        return false;
      }
      if (cleanedIfsc && !IFSC_REGEX.test(cleanedIfsc)) {
        setFeedback({
          tone: 'danger',
          message: 'IFSC must match format HDFC0001234 (or leave blank).',
        });
        return false;
      }
    }
    setFeedback(null);
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) {
      void notifyError();
      return;
    }
    void impactLight();
    if (step < 3) {
      setStep((prev) => (prev + 1) as WizardStep);
    } else {
      createMutation.mutate();
    }
  };

  const handleBack = () => {
    void impactLight();
    setFeedback(null);
    if (step > 0) setStep((prev) => (prev - 1) as WizardStep);
  };

  const handleToolbarSubmit = () => {
    if (createdEmployee) {
      router.back();
      return;
    }
    if (step < 3) {
      handleNext();
      return;
    }
    if (validateStep(0) && validateStep(1) && validateStep(2)) {
      createMutation.mutate();
    } else {
      void notifyError();
    }
  };

  // Extract live preview metrics
  const previewBreakdown = (previewData?.breakdown as Record<string, unknown> | undefined) || {};
  const previewDed = (previewBreakdown.deductions as Record<string, unknown> | undefined) || {};
  const previewEmpr =
    (previewBreakdown.employerContributions as Record<string, unknown> | undefined) || {};

  const payableDays = asNum(previewData?.payableDays, 0);
  const totalDays = asNum(previewData?.totalDays, 30);
  const prorationPct = Math.round(asNum(previewData?.prorationFactor, 1) * 100);
  const proratedGross = asNum(previewBreakdown.grossPay, parsedSalary);
  const proratedNet = asNum(previewBreakdown.netPay, 0);
  const proratedTds = asNum(previewDed.tds, 0);
  const proratedPf = asNum(previewDed.providentFund, 0);
  const proratedTotalDed = asNum(previewBreakdown.totalDeductions, proratedTds + proratedPf);
  const employerCost = asNum(previewEmpr.totalEmployerCost, 0);

  const firstPayslipSegments = useMemo<HatchedBarSegment[]>(
    () => [
      { id: 'fp-net', value: Math.max(0, proratedNet), tone: 'primary', label: 'Net Pay' },
      { id: 'fp-ded', value: Math.max(0, proratedTotalDed), tone: 'amber', label: 'Deductions' },
      { id: 'fp-empr', value: Math.max(0, employerCost), tone: 'success', label: 'Employer' },
    ],
    [employerCost, proratedNet, proratedTotalDed]
  );

  const renderFirstPayslipPreviewCard = () => (
    <PaydeskSectionCard
      title="Estimated First Payslip (Prorated)"
      subtitle={
        payableDays > 0
          ? `${payableDays} of ${totalDays} payable days · ${prorationPct}% proration`
          : `Based on start date ${startDate}`
      }
      icon="receipt"
      headerRight={
        previewMutation.isPending ? (
          <ActivityIndicator size="small" color={theme.brandPrimary} />
        ) : (
          <PaydeskStatusPill
            label={`${prorationPct}% Month`}
            tone={prorationPct < 100 ? 'warning' : 'ready'}
            showDot={false}
          />
        )
      }
    >
      <View style={styles.kpiRow}>
        <PaydeskKpiTile
          label="Prorated Net Pay"
          value={formatCurrency(proratedNet, currency)}
          subtitle="First payday credit"
          icon="wallet"
          iconTone="ready"
        />
        <PaydeskKpiTile
          label="Prorated Gross"
          value={formatCurrency(proratedGross, currency)}
          subtitle={`Full: ${formatCompactCurrency(parsedSalary, currency)}/mo`}
          icon="banknote"
          iconTone="pending"
        />
      </View>

      <HatchedBar
        segments={firstPayslipSegments}
        height={10}
        accessibilityLabel="Estimated first payslip breakdown"
      />

      <View
        style={[
          styles.innerListCard,
          { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
        ]}
      >
        <PaydeskDetailRow
          title={`Employee Deductions (${statutory.incomeTaxShort} + ${statutory.socialSecurityShort})`}
          value={`-${formatCurrency(proratedTotalDed, currency)}`}
          valueTone="warning"
        />
        <PaydeskDetailRow
          title="Employer Statutory Cost"
          value={formatCurrency(employerCost, currency)}
          showSeparator={false}
        />
      </View>
    </PaydeskSectionCard>
  );

  return (
    <BottomSheetFrame
      title="Add Employee"
      variant="sheet"
      heightRatio={0.92}
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: step === 3 ? 'Create Employee' : 'Next Step',
        disabled: createMutation.isPending,
        onPress: handleToolbarSubmit,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        extraScrollHeight={120}
      >
        {/* 4-Step Progress Bar */}
        <PaydeskSectionCard>
          <View style={styles.stepTopRow}>
            <AppText variant="captionSemiBold" color={theme.textPrimary}>
              Step {step + 1} of 4 · {WIZARD_STEPS[step].label}
            </AppText>
            <PaydeskStatusPill
              label={`${Math.round(((step + 1) / 4) * 100)}%`}
              tone={createdEmployee ? 'ready' : 'pending'}
              showDot={false}
            />
          </View>
          <HatchedBar
            value={createdEmployee ? 100 : (step + 1) * 25}
            max={100}
            tone={createdEmployee ? 'success' : 'primary'}
            height={8}
            accessibilityLabel={`Add employee wizard step ${step + 1} of 4`}
          />
          <View style={styles.stepPillsRow}>
            {WIZARD_STEPS.map((s) => {
              const active = step === s.index;
              const completed = step > s.index || Boolean(createdEmployee);
              return (
                <Pressable
                  key={s.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  disabled={Boolean(createdEmployee)}
                  onPress={() => {
                    if (s.index < step) {
                      void impactLight();
                      setFeedback(null);
                      setStep(s.index);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.stepChip,
                    {
                      backgroundColor: active
                        ? theme.brandPrimary
                        : completed
                          ? theme.bgSuccessSoft
                          : pressed
                            ? highlightColor
                            : theme.bgSurfaceAlt,
                      borderColor: active ? theme.brandPrimary : theme.border,
                    },
                  ]}
                >
                  {completed && !active ? (
                    <AppSymbol name="checkmark" size={11} color={theme.success} weight="bold" />
                  ) : null}
                  <AppText
                    variant="micro"
                    color={
                      active
                        ? theme.textOnBrand
                        : completed
                          ? theme.success
                          : theme.textSecondary
                    }
                    numberOfLines={1}
                  >
                    {s.shortLabel}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </PaydeskSectionCard>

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

        {/* Success State after submission */}
        {createdEmployee ? (
          <PaydeskSectionCard
            title="Employee Onboarded"
            subtitle="Access provisioned and payroll profile created"
            icon="checkmark.circle"
            statusPill={{ label: 'Active', tone: 'ready' }}
          >
            <PaydeskDetailRow
              icon="person"
              iconTone="ready"
              title={createdEmployee.name}
              subtitle={`${designation || 'Team Member'} · ${selectedDeptName || 'General'}`}
              value={`${formatCompactCurrency(parsedSalary, currency)}/mo`}
              showSeparator={false}
            />
            <View style={styles.footerBtnRow}>
              {createdEmployee.id ? (
                <AppButton
                  label="View 360° Profile"
                  variant="primary"
                  style={styles.flex}
                  onPress={() => {
                    router.back();
                    router.push(`/hr/employees/${encodeURIComponent(createdEmployee.id)}` as Href);
                  }}
                />
              ) : null}
              <AppButton
                label="Done"
                variant="outline"
                style={styles.flex}
                onPress={() => router.back()}
              />
            </View>
          </PaydeskSectionCard>
        ) : null}

        {/* ==================== STEP 1: PERSONAL ==================== */}
        {!createdEmployee && step === 0 ? (
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(200)}
            style={styles.stepStack}
          >
            <PaydeskSectionCard
              title="Personal Identity"
              subtitle="Core employee details and login email"
              icon="person"
            >
              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                    First Name *
                  </AppText>
                  <TextInput
                    value={firstName}
                    onChangeText={setFirstName}
                    placeholder="Aarav"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="name-given"
                    textContentType="givenName"
                    keyboardType="default"
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => lastNameRef.current?.focus()}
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
                    Last Name *
                  </AppText>
                  <TextInput
                    ref={lastNameRef}
                    value={lastName}
                    onChangeText={setLastName}
                    placeholder="Mehta"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="name-family"
                    textContentType="familyName"
                    keyboardType="default"
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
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

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Work Email *
                </AppText>
                <TextInput
                  ref={emailRef}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="aarav.mehta@company.com"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="email"
                  textContentType="emailAddress"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  returnKeyType="next"
                  onSubmitEditing={() => phoneRef.current?.focus()}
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
                    Phone (Optional)
                  </AppText>
                  <TextInput
                    ref={phoneRef}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="+919876543210"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    keyboardType="phone-pad"
                    autoCapitalize="none"
                    returnKeyType="next"
                    onSubmitEditing={() => codeRef.current?.focus()}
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
                    Employee Code
                  </AppText>
                  <TextInput
                    ref={codeRef}
                    value={employeeCode}
                    onChangeText={setEmployeeCode}
                    placeholder="Auto-generated"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="off"
                    textContentType="none"
                    keyboardType="default"
                    autoCapitalize="characters"
                    returnKeyType="done"
                    onSubmitEditing={handleNext}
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
            </PaydeskSectionCard>
          </Animated.View>
        ) : null}

        {/* ==================== STEP 2: JOB & PAY ==================== */}
        {!createdEmployee && step === 1 ? (
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(200)}
            style={styles.stepStack}
          >
            <PaydeskSectionCard
              title="Role, Department & Compensation"
              subtitle="Employment classification and starting monthly CTC"
              icon="briefcase"
            >
              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Role / Designation
                </AppText>
                <TextInput
                  value={designation}
                  onChangeText={setDesignation}
                  placeholder="Senior Software Engineer"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="organization-title"
                  textContentType="jobTitle"
                  keyboardType="default"
                  autoCapitalize="words"
                  returnKeyType="next"
                  onSubmitEditing={() => salaryRef.current?.focus()}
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

              {departments.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                    Department
                  </AppText>
                  <View style={styles.pillGrid}>
                    {departments.slice(0, 12).map((dept) => {
                      const active = selectedDeptId === dept.id;
                      return (
                        <Pressable
                          key={dept.id || dept.name}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            void impactLight();
                            setSelectedDeptId(active ? '' : dept.id);
                            setSelectedDeptName(active ? '' : dept.name);
                          }}
                          style={({ pressed }) => [
                            styles.selectorPill,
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
                            {dept.name}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Employment Type
                </AppText>
                <View style={styles.pillGrid}>
                  {EMPLOYMENT_TYPES.map((type) => {
                    const active = employmentType === type.key;
                    return (
                      <Pressable
                        key={type.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          void impactLight();
                          setEmploymentType(type.key);
                        }}
                        style={({ pressed }) => [
                          styles.selectorPill,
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
                          {type.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Monthly Base Salary ({currency}) *
                </AppText>
                <TextInput
                  ref={salaryRef}
                  value={monthlySalaryText}
                  onChangeText={setMonthlySalaryText}
                  placeholder="85000"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="number-pad"
                  autoCapitalize="none"
                  returnKeyType="next"
                  onSubmitEditing={() => startDateRef.current?.focus()}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.bgCanvas,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
                <View style={styles.pillGrid}>
                  {SALARY_PRESETS.map((p) => {
                    const active = parsedSalary === p.value;
                    return (
                      <Pressable
                        key={p.label}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          void impactLight();
                          setMonthlySalaryText(String(p.value));
                        }}
                        style={({ pressed }) => [
                          styles.miniPill,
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
                          {p.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Start Date (YYYY-MM-DD) *
                </AppText>
                <TextInput
                  ref={startDateRef}
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="2026-04-01"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="numbers-and-punctuation"
                  autoCapitalize="none"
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
                <View style={styles.pillGrid}>
                  {[
                    { label: 'Today', value: todayIsoDate() },
                    { label: '15th This Month', value: fifteenthOfMonthIso() },
                    { label: '1st Next Month', value: firstOfNextMonthIso() },
                  ].map((preset) => {
                    const active = startDate === preset.value;
                    return (
                      <Pressable
                        key={preset.label}
                        accessibilityRole="button"
                        onPress={() => {
                          void impactLight();
                          setStartDate(preset.value);
                        }}
                        style={({ pressed }) => [
                          styles.miniPill,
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
                        >
                          {preset.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </PaydeskSectionCard>

            {renderFirstPayslipPreviewCard()}
          </Animated.View>
        ) : null}

        {/* ==================== STEP 3: BANK & TAX ==================== */}
        {!createdEmployee && step === 2 ? (
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(200)}
            style={styles.stepStack}
          >
            <PaydeskSectionCard
              title="Tax Regime & Statutory Enrollment"
              subtitle="Controls automated withholding and employer contributions"
              icon="shield.checkmark"
            >
              <SegmentedControl<'new' | 'old'>
                value={taxRegime}
                onChange={setTaxRegime}
                options={[
                  { key: 'new', label: 'New Tax Regime' },
                  { key: 'old', label: 'Old Tax Regime' },
                ]}
              />

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Work State (Professional Tax Slab)
                </AppText>
                <View style={styles.pillGrid}>
                  {WORK_STATES.map((st) => {
                    const active = workState === st;
                    return (
                      <Pressable
                        key={st}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          void impactLight();
                          setWorkState(st);
                        }}
                        style={({ pressed }) => [
                          styles.miniPill,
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
                          {st}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View
                style={[
                  styles.innerListCard,
                  { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                ]}
              >
                <PaydeskSettingRow
                  title={`${statutory.socialSecurityShort} Eligible`}
                  subtitle="12% employee + employer provident fund"
                  value={pfEligible}
                  onValueChange={setPfEligible}
                />
                <PaydeskSettingRow
                  title={`${statutory.healthInsuranceShort} Eligible`}
                  subtitle="Applies automatically if gross ≤ ₹21,000"
                  value={esiEligible}
                  onValueChange={setEsiEligible}
                />
                <PaydeskSettingRow
                  title={`${statutory.localTaxShort} & ${statutory.incomeTaxShort} Auto-Deduct`}
                  subtitle="Apply state PT slab and monthly TDS projection"
                  value={ptEligible && tdsEligible}
                  onValueChange={(v) => {
                    setPtEligible(v);
                    setTdsEligible(v);
                  }}
                  showSeparator={false}
                />
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  {statutory.taxIdLabel} (Optional)
                </AppText>
                <TextInput
                  value={pan}
                  onChangeText={setPan}
                  placeholder="ABCDE1234F"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="default"
                  autoCapitalize="characters"
                  returnKeyType="next"
                  onSubmitEditing={() => bankAccRef.current?.focus()}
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

            <PaydeskSectionCard
              title="Salary Payout Bank Account"
              subtitle="Encrypted direct deposit destination"
              icon="banknote"
            >
              <View style={styles.pillGrid}>
                {BANK_PRESETS.map((bank) => {
                  const active = bankName === bank;
                  return (
                    <Pressable
                      key={bank}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        void impactLight();
                        setBankName(bank);
                      }}
                      style={({ pressed }) => [
                        styles.selectorPill,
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
                        {bank}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                    Account Number
                  </AppText>
                  <TextInput
                    ref={bankAccRef}
                    value={bankAccount}
                    onChangeText={setBankAccount}
                    placeholder="501002948102"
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
                    value={bankIfsc}
                    onChangeText={setBankIfsc}
                    placeholder="HDFC0001234"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="off"
                    textContentType="none"
                    keyboardType="default"
                    autoCapitalize="characters"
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
              </View>
            </PaydeskSectionCard>

            {renderFirstPayslipPreviewCard()}
          </Animated.View>
        ) : null}

        {/* ==================== STEP 4: REVIEW ==================== */}
        {!createdEmployee && step === 3 ? (
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(200)}
            style={styles.stepStack}
          >
            <PaydeskSectionCard
              title="Employee Summary"
              subtitle="Verify details before creating employee and payroll record"
              icon="person.check"
              noPadding
            >
              <PaydeskDetailRow
                icon="person"
                iconTone="pending"
                title={`${firstName.trim()} ${lastName.trim()}`}
                subtitle={email.trim().toLowerCase()}
                value={employeeCode.trim() || 'Auto ID'}
              />
              <PaydeskDetailRow
                icon="briefcase"
                iconTone="neutral"
                title={designation.trim() || 'Team Member'}
                subtitle={`${selectedDeptName || 'General'} · ${EMPLOYMENT_TYPES.find((t) => t.key === employmentType)?.label}`}
                value={`Starts ${startDate}`}
              />
              <PaydeskDetailRow
                icon="banknote"
                iconTone="ready"
                title="Monthly Base CTC"
                subtitle={`${formatCompactCurrency(parsedSalary * 12, currency)} annual · ${taxRegime.toUpperCase()} tax regime (${workState})`}
                value={formatCurrency(parsedSalary, currency)}
              />
              <PaydeskDetailRow
                icon="shield.checkmark"
                iconTone="pending"
                title="Payout Bank & Tax ID"
                subtitle={`${bankName || 'Bank unset'}${bankIfsc ? ` · ${bankIfsc.toUpperCase()}` : ''}`}
                value={pan.trim() ? pan.trim().toUpperCase() : 'PAN Pending'}
                showSeparator={false}
              />
            </PaydeskSectionCard>

            {renderFirstPayslipPreviewCard()}
          </Animated.View>
        ) : null}

        {/* Wizard Navigation Footer */}
        {!createdEmployee ? (
          <View style={styles.footerBtnRow}>
            {step > 0 ? (
              <AppButton
                label="Back"
                variant="outline"
                onPress={handleBack}
                disabled={createMutation.isPending}
                style={styles.backBtn}
              />
            ) : null}
            <AppButton
              label={
                step === 3
                  ? createMutation.isPending
                    ? 'Creating Employee...'
                    : 'Create Employee & Enroll'
                  : `Continue to ${WIZARD_STEPS[step + 1].shortLabel}`
              }
              variant="primary"
              loading={createMutation.isPending}
              onPress={handleNext}
              style={styles.flex}
            />
          </View>
        ) : null}
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: Spacing.lg,
    paddingBottom: 40,
    gap: 14,
  },
  flex: { flex: 1, minWidth: 0 },
  stepStack: { gap: 14 },
  stepTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  stepChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldGroup: {
    gap: 6,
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
  pillGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectorPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  miniPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  innerListCard: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  footerBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  backBtn: {
    minWidth: 96,
  },
});
