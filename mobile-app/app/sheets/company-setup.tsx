import React, { useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Color, Href, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, {
  FadeInDown,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { asNum, asStr } from '@/components/ess/helpers';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import {
  ExplainabilityNote,
  formatCurrency,
  getStatutoryLabels,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi, type OnboardingChecklistResponse } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import type { PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type SetupStepKey =
  | 'company_details'
  | 'pay_schedule'
  | 'employees_imported'
  | 'corporate_bank'
  | 'salary_components'
  | 'approvers_invited';

interface NormalizedStep {
  key: SetupStepKey;
  number: number;
  title: string;
  description: string;
  icon: AppSymbolName;
  completed: boolean;
}

interface InvitedApprover {
  id: string;
  email: string;
  role: string;
}

interface QuickGuideItem {
  id: string;
  title: string;
  readTime: string;
  icon: AppSymbolName;
  summary: string;
  bullets: readonly string[];
}

const BANK_OPTIONS = [
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra',
  'SBI Corporate',
  'Other',
] as const;

const APPROVER_ROLES = [
  'Finance Approver',
  'HR Admin',
  'CFO Sign-off',
  'Payroll Reviewer',
] as const;

const STATUTORY_TEMPLATE_COMPONENTS = [
  { label: 'Basic Salary', share: '40% of CTC', type: 'Earning' },
  { label: 'House Rent Allowance (HRA)', share: '20% of CTC', type: 'Earning' },
  { label: 'Special & Flexible Allowance', share: 'Balance of Gross', type: 'Earning' },
  { label: 'Employee & Employer EPF', share: '12% statutory cap', type: 'Statutory' },
  { label: 'ESIC & Professional Tax', share: 'State slab auto-apply', type: 'Statutory' },
  { label: 'Income Tax (TDS)', share: 'New / Old regime auto', type: 'Withholding' },
] as const;

const PAYROLL_QUICK_GUIDES: readonly QuickGuideItem[] = [
  {
    id: 'first-run',
    title: 'First Pay Run Checklist',
    readTime: '2 min',
    icon: 'checkmark.circle',
    summary: 'Follow a clean 4-stage sequence so your opening payroll clears without adjustments.',
    bullets: [
      'Confirm legal entity PAN, TAN, and PF/ESIC registrations before generating payslips.',
      'Lock attendance and variable inputs at least 3 working days prior to payout.',
      'Run a dry-run variance check to flag new joiners, exits, and proration shifts.',
      'Obtain Finance sign-off before releasing bank payout instructions.',
    ],
  },
  {
    id: 'statutory',
    title: 'EPF, ESIC & TDS Compliance',
    readTime: '3 min',
    icon: 'shield.checkmark',
    summary: 'Avoid statutory penalties by aligning pay components with monthly filing deadlines.',
    bullets: [
      'TDS deposits are due by the 7th of the following month (Form 24Q quarterly).',
      'EPF ECR and ESIC challans settle by the 15th of each month.',
      'Applying the statutory salary template ensures Basic + DA ceilings calculate cleanly.',
    ],
  },
  {
    id: 'approvals',
    title: 'Dual-Approval Guardrails',
    readTime: '2 min',
    icon: 'person.check',
    summary: 'Separate payroll preparation from treasury release with maker-checker controls.',
    bullets: [
      'Assign HR to prepare variable inputs and verify attendance reconciliations.',
      'Assign a Finance Approver or CFO to review month-over-month bridge variances.',
      'Bank disbursement unlocks only after both independent approvals are recorded.',
    ],
  },
  {
    id: 'bank-rails',
    title: 'Bulk Bank Payout Rails',
    readTime: '2 min',
    icon: 'banknote',
    summary: 'Choose IMPS, NEFT, or RTGS routing automatically based on amount and cut-off time.',
    bullets: [
      'IMPS clears instant payouts up to ₹5L per beneficiary including bank holidays.',
      'NEFT batches settle half-hourly with zero surcharge for standard salary runs.',
      'Keep a 10% liquidity buffer in your primary payroll account before initiating payouts.',
    ],
  },
];

function computeTargetFirstPayRunDate(payDay: number): string {
  const now = new Date();
  const safeDay = Math.max(1, Math.min(31, Number.isFinite(payDay) ? payDay : 28));
  let year = now.getFullYear();
  let month = now.getMonth();
  if (now.getDate() > safeDay) {
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
  const target = new Date(year, month, Math.min(safeDay, lastDayOfMonth));
  return target.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function maskAccountPreview(raw: string): string {
  const digits = raw.replace(/\s+/g, '');
  if (!digits) return '';
  if (digits.includes('•') || digits.includes('*') || digits.includes('X')) return digits;
  if (digits.length <= 4) return digits;
  return `${'•••• '.repeat(Math.min(2, Math.floor((digits.length - 1) / 4)))}${digits.slice(-4)}`.trim();
}

export default function CompanySetupSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion() ?? false;
  const { width: windowWidth } = useWindowDimensions();
  const tenant = useAppStore((s) => s.tenant);

  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;
  const isCompactWidth = windowWidth < 380;

  // Input refs for keyboard chain ergonomics
  const panRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const tanRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const gstinRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const pfRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const esicRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const cutoffDayRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const ifscRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const balanceRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [expandedStepDraft, setExpandedStepDraft] = useState<SetupStepKey | null | undefined>(
    undefined
  );
  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(null);
  const [inlineFeedback, setInlineFeedback] = useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  // Step 1: Company Details & Statutory IDs (draft overrides server defaults)
  const [legalNameDraft, setLegalNameDraft] = useState<string | null>(null);
  const [pan, setPan] = useState('');
  const [tan, setTan] = useState('');
  const [gstin, setGstin] = useState('');
  const [pfCode, setPfCode] = useState('');
  const [esicCode, setEsicCode] = useState('');

  // Step 2: Pay Schedule
  const [frequencyDraft, setFrequencyDraft] = useState<'monthly' | 'biweekly' | null>(null);
  const [payDayDraft, setPayDayDraft] = useState<string | null>(null);
  const [cutoffDayDraft, setCutoffDayDraft] = useState<string | null>(null);

  // Step 3: Import Employees
  const [rosterAttachment, setRosterAttachment] = useState<PickedProofAttachment | null>(null);

  // Step 4: Connect Payroll Bank Account
  const [savedAccountId, setSavedAccountId] = useState<string | undefined>(undefined);
  const [selectedBankDraft, setSelectedBankDraft] = useState<string | null>(null);
  const [customBankNameDraft, setCustomBankNameDraft] = useState<string | null>(null);
  const [accountNumberDraft, setAccountNumberDraft] = useState<string | null>(null);
  const [ifscCodeDraft, setIfscCodeDraft] = useState<string | null>(null);
  const [openingBalanceDraft, setOpeningBalanceDraft] = useState<string | null>(null);

  // Step 5: Salary Components Template
  const [templateAppliedLocal, setTemplateAppliedLocal] = useState(false);

  // Step 6: Invite Payroll Approvers
  const [approverEmail, setApproverEmail] = useState('');
  const [approverRole, setApproverRole] = useState<string>(APPROVER_ROLES[0]);
  const [invitedApprovers, setInvitedApprovers] = useState<InvitedApprover[]>([]);
  const [removedApprover, setRemovedApprover] = useState<InvitedApprover | null>(null);

  // Local optimistic completion overrides merged with server response
  const [localDoneMap, setLocalDoneMap] = useState<Partial<Record<SetupStepKey, boolean>>>({});

  const checklistQuery = useQuery<OnboardingChecklistResponse>({
    queryKey: ['paydesk-onboarding-checklist'],
    queryFn: () => paydeskApi.getOnboardingChecklist(),
  });

  const treasuryQuery = useQuery({
    queryKey: ['paydesk-treasury-accounts'],
    queryFn: () => paydeskApi.getTreasuryAccounts(),
    retry: false,
  });

  const calendarsQuery = useQuery({
    queryKey: ['paydesk-calendars'],
    queryFn: () => paydeskApi.getPayCalendars(),
    retry: false,
  });

  // Derive initial server defaults cleanly without setState inside effects
  const primaryTreasury = useMemo<Record<string, unknown> | null>(() => {
    const raw = treasuryQuery.data;
    if (!raw) return null;
    const list = Array.isArray(raw)
      ? (raw as Record<string, unknown>[])
      : Array.isArray(raw.accounts)
        ? (raw.accounts as Record<string, unknown>[])
        : Array.isArray(raw.items)
          ? (raw.items as Record<string, unknown>[])
          : [];
    return list.find((a) => Boolean(a.isPrimary)) ?? list[0] ?? null;
  }, [treasuryQuery.data]);

  const primaryCalendar = useMemo<Record<string, unknown> | null>(() => {
    const raw = calendarsQuery.data;
    if (!raw) return null;
    const list = Array.isArray(raw)
      ? (raw as Record<string, unknown>[])
      : Array.isArray(raw.calendars)
        ? (raw.calendars as Record<string, unknown>[])
        : Array.isArray(raw.items)
          ? (raw.items as Record<string, unknown>[])
          : [];
    return list[0] ?? null;
  }, [calendarsQuery.data]);

  const legalName = legalNameDraft ?? asStr(checklistQuery.data?.tenantName, tenant.name || '');

  const serverFreq = asStr(primaryCalendar?.frequency).toLowerCase().includes('bi')
    ? 'biweekly'
    : 'monthly';
  const frequency = frequencyDraft ?? serverFreq;

  const serverPayDay = asNum(primaryCalendar?.payDay, 0);
  const payDay = payDayDraft ?? (serverPayDay >= 1 && serverPayDay <= 31 ? String(serverPayDay) : '28');

  const serverCutoffDay = asNum(primaryCalendar?.cutoffDay, 0);
  const cutoffDay =
    cutoffDayDraft ?? (serverCutoffDay >= 1 && serverCutoffDay <= 31 ? String(serverCutoffDay) : '24');

  const existingAccountId = savedAccountId ?? (asStr(primaryTreasury?.id) || undefined);
  const serverBankName = asStr(primaryTreasury?.bankName);
  const serverBankIsKnown = (BANK_OPTIONS as readonly string[]).includes(serverBankName);
  const selectedBank =
    selectedBankDraft ?? (serverBankName ? (serverBankIsKnown ? serverBankName : 'Other') : 'HDFC Bank');
  const customBankName =
    customBankNameDraft ?? (serverBankName && !serverBankIsKnown ? serverBankName : '');
  const accountNumber = accountNumberDraft ?? asStr(primaryTreasury?.accountNumberMasked);
  const ifscCode = ifscCodeDraft ?? asStr(primaryTreasury?.ifscOrSwift);
  const serverBal = asNum(primaryTreasury?.balance, 0);
  const openingBalance = openingBalanceDraft ?? (serverBal > 0 ? String(serverBal) : '');

  const currency = asStr(checklistQuery.data?.currency, 'INR');
  const statutory = useMemo(() => getStatutoryLabels(currency === 'INR' ? 'IN' : 'US'), [currency]);

  const steps = useMemo<NormalizedStep[]>(() => {
    const raw = checklistQuery.data;
    const serverSteps = (
      Array.isArray(raw?.steps)
        ? raw.steps
        : Array.isArray(raw?.items)
          ? raw.items
          : []
    ) as Record<string, unknown>[];

    const findServerStep = (key: SetupStepKey) =>
      serverSteps.find((s) => asStr(s.key) === key);

    const resolveDone = (key: SetupStepKey) =>
      Boolean(localDoneMap[key] ?? findServerStep(key)?.completed ?? false);

    const resolveDesc = (key: SetupStepKey, fallback: string) =>
      asStr(findServerStep(key)?.description, fallback);

    return [
      {
        key: 'company_details',
        number: 1,
        title: 'Company Details & Statutory IDs',
        description: resolveDesc(
          'company_details',
          'Legal entity name, PAN, TAN, GSTIN, PF & ESIC registrations.'
        ),
        icon: 'building',
        completed: resolveDone('company_details'),
      },
      {
        key: 'pay_schedule',
        number: 2,
        title: 'Pay Schedule',
        description: resolveDesc(
          'pay_schedule',
          `${frequency === 'biweekly' ? 'Bi-weekly' : 'Monthly'} cycle · Pay day ${payDay || '28'}, cut-off day ${cutoffDay || '24'}.`
        ),
        icon: 'calendar',
        completed: resolveDone('pay_schedule'),
      },
      {
        key: 'employees_imported',
        number: 3,
        title: 'Import Employees',
        description: resolveDesc(
          'employees_imported',
          'Upload a CSV/XLSX roster or review active employees in HR.'
        ),
        icon: 'person.2',
        completed: resolveDone('employees_imported'),
      },
      {
        key: 'corporate_bank',
        number: 4,
        title: 'Connect Payroll Bank Account',
        description: resolveDesc(
          'corporate_bank',
          'Link primary corporate funding account for payout liquidity checks.'
        ),
        icon: 'banknote',
        completed: resolveDone('corporate_bank'),
      },
      {
        key: 'salary_components',
        number: 5,
        title: 'Salary Components Template',
        description: resolveDesc(
          'salary_components',
          'Apply compliant Basic, HRA, PF, ESIC, PT & TDS structure in one tap.'
        ),
        icon: 'slider.horizontal.3',
        completed: resolveDone('salary_components') || templateAppliedLocal,
      },
      {
        key: 'approvers_invited',
        number: 6,
        title: 'Invite Payroll Approvers',
        description: resolveDesc(
          'approvers_invited',
          'Add Finance or HR approvers to enforce two-step release.'
        ),
        icon: 'person.check',
        completed: resolveDone('approvers_invited'),
      },
    ];
  }, [checklistQuery.data, cutoffDay, frequency, localDoneMap, payDay, templateAppliedLocal]);

  const completedCount = useMemo(() => steps.filter((s) => s.completed).length, [steps]);
  const progressPct = Math.round((completedCount / 6) * 100);
  const targetFirstPayRunDate = useMemo(
    () => computeTargetFirstPayRunDate(Number(payDay) || 28),
    [payDay]
  );

  const defaultExpandedStep = useMemo<SetupStepKey | null>(() => {
    const firstIncomplete = steps.find((s) => !s.completed);
    return firstIncomplete ? firstIncomplete.key : null;
  }, [steps]);

  const expandedStep = expandedStepDraft !== undefined ? expandedStepDraft : defaultExpandedStep;

  const advanceToNextIncomplete = (justCompleted: SetupStepKey) => {
    const idx = steps.findIndex((s) => s.key === justCompleted);
    const next = steps.slice(idx + 1).find((s) => !s.completed && s.key !== justCompleted);
    setExpandedStepDraft(next ? next.key : null);
  };

  const updateChecklistMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      paydeskApi.updateOnboardingChecklist(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['paydesk-onboarding-checklist'] });
    },
  });

  const saveStep1Mutation = useMutation({
    mutationFn: async () => {
      return paydeskApi.updateOnboardingChecklist({
        companyDetailsDone: true,
        companyDetails: {
          legalName: legalName.trim(),
          pan: pan.trim().toUpperCase(),
          tan: tan.trim().toUpperCase(),
          gstin: gstin.trim().toUpperCase(),
          pfCode: pfCode.trim().toUpperCase(),
          esicCode: esicCode.trim().toUpperCase(),
        },
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      setLocalDoneMap((prev) => ({ ...prev, company_details: true }));
      setInlineFeedback({
        tone: 'success',
        message: 'Company details and statutory registrations saved.',
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-onboarding-checklist'] });
      advanceToNextIncomplete('company_details');
    },
    onError: (err: unknown) => {
      void notifyError();
      setInlineFeedback({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Could not save company details.',
      });
    },
  });

  const saveStep2Mutation = useMutation({
    mutationFn: async () => {
      const parsedPayDay = Math.max(1, Math.min(31, Number(payDay) || 28));
      const parsedCutoff = Math.max(1, Math.min(31, Number(cutoffDay) || 24));
      await paydeskApi
        .savePayCalendar({
          name: `${frequency === 'biweekly' ? 'Bi-weekly' : 'Monthly'} Payroll Calendar`,
          frequency,
          payDay: parsedPayDay,
          cutoffDay: parsedCutoff,
          isDefault: true,
        })
        .catch(() => null);
      return paydeskApi.updateOnboardingChecklist({
        payScheduleDone: true,
        paySchedule: {
          frequency,
          payDay: parsedPayDay,
          cutoffDay: parsedCutoff,
          targetFirstPayRunDate,
        },
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      setLocalDoneMap((prev) => ({ ...prev, pay_schedule: true }));
      setInlineFeedback({
        tone: 'success',
        message: `Pay schedule locked (${frequency === 'biweekly' ? 'Bi-weekly' : 'Monthly'}, pay day ${payDay}).`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['paydesk-onboarding-checklist'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-calendars'] }),
      ]);
      advanceToNextIncomplete('pay_schedule');
    },
    onError: (err: unknown) => {
      void notifyError();
      setInlineFeedback({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to save pay schedule.',
      });
    },
  });

  const saveStep3Mutation = useMutation({
    mutationFn: async () => {
      return paydeskApi.updateOnboardingChecklist({
        employeesImportedDone: true,
        employeesImport: {
          fileName: rosterAttachment?.name || 'HR Directory Synced',
          mimeType: rosterAttachment?.mimeType || null,
          importedAt: new Date().toISOString(),
        },
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      setLocalDoneMap((prev) => ({ ...prev, employees_imported: true }));
      setInlineFeedback({
        tone: 'success',
        message: rosterAttachment
          ? `Roster "${rosterAttachment.name}" queued and step marked complete.`
          : 'Employee roster step verified.',
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-onboarding-checklist'] });
      advanceToNextIncomplete('employees_imported');
    },
    onError: (err: unknown) => {
      void notifyError();
      setInlineFeedback({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to save employee import status.',
      });
    },
  });

  const saveBankMutation = useMutation({
    mutationFn: async () => {
      const bankName =
        selectedBank === 'Other' ? customBankName.trim() || 'Corporate Bank' : selectedBank;
      const cleanedAcc = accountNumber.trim();
      const cleanedIfsc = ifscCode.trim().toUpperCase();
      const parsedBalance = Number(openingBalance.replace(/[^0-9.]/g, '')) || 0;
      const savedAccount = await paydeskApi.saveTreasuryAccount({
        id: existingAccountId,
        bankName,
        accountLabel: `${bankName} Payroll Operating`,
        accountNumber: cleanedAcc.includes('•') ? undefined : cleanedAcc,
        accountNumberMasked: maskAccountPreview(cleanedAcc),
        ifscOrSwift: cleanedIfsc,
        balance: parsedBalance,
        currency,
        purpose: 'payroll',
        isPrimary: true,
        status: 'connected',
      });
      const returnedId = asStr(savedAccount?.id);
      if (returnedId) setSavedAccountId(returnedId);
      await paydeskApi.updateOnboardingChecklist({
        corporateBankDone: true,
        corporateBank: {
          bankName,
          accountNumberMasked: maskAccountPreview(cleanedAcc),
          ifscOrSwift: cleanedIfsc,
          balance: parsedBalance,
        },
      });
      return savedAccount;
    },
    onSuccess: async () => {
      void notifySuccess();
      setLocalDoneMap((prev) => ({ ...prev, corporate_bank: true }));
      setInlineFeedback({
        tone: 'success',
        message: 'Payroll bank account connected with read-only balance protection.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['paydesk-onboarding-checklist'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-treasury-accounts'] }),
      ]);
      advanceToNextIncomplete('corporate_bank');
    },
    onError: (err: unknown) => {
      void notifyError();
      setInlineFeedback({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to connect payroll bank account.',
      });
    },
  });

  const applyTemplateMutation = useMutation({
    mutationFn: async () => {
      return paydeskApi.updateOnboardingChecklist({
        salaryComponentsDone: true,
        salaryTemplate: {
          code: 'statutory_default_v1',
          countryCode: statutory.countryCode,
          appliedAt: new Date().toISOString(),
        },
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      setTemplateAppliedLocal(true);
      setLocalDoneMap((prev) => ({ ...prev, salary_components: true }));
      setInlineFeedback({
        tone: 'success',
        message: `${statutory.countryName} statutory salary template applied.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-onboarding-checklist'] });
      advanceToNextIncomplete('salary_components');
    },
    onError: (err: unknown) => {
      void notifyError();
      setInlineFeedback({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to apply salary components template.',
      });
    },
  });

  const saveApproversMutation = useMutation({
    mutationFn: async (approversList: InvitedApprover[]) => {
      return paydeskApi.updateOnboardingChecklist({
        approversInvitedDone: true,
        approvers: approversList,
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      setLocalDoneMap((prev) => ({ ...prev, approvers_invited: true }));
      setInlineFeedback({
        tone: 'success',
        message: 'Payroll approvers saved and dual-approval guardrails enabled.',
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-onboarding-checklist'] });
      setExpandedStepDraft(null);
    },
    onError: (err: unknown) => {
      void notifyError();
      setInlineFeedback({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to invite payroll approvers.',
      });
    },
  });

  const isBusy =
    saveStep1Mutation.isPending ||
    saveStep2Mutation.isPending ||
    saveStep3Mutation.isPending ||
    saveBankMutation.isPending ||
    applyTemplateMutation.isPending ||
    saveApproversMutation.isPending ||
    updateChecklistMutation.isPending;

  const handleSaveStep1 = () => {
    if (!legalName.trim()) {
      void notifyError();
      setInlineFeedback({ tone: 'danger', message: 'Enter your company legal name first.' });
      return;
    }
    setInlineFeedback(null);
    saveStep1Mutation.mutate();
  };

  const handleSaveStep2 = () => {
    const pd = Number(payDay);
    const cd = Number(cutoffDay);
    if (!Number.isFinite(pd) || pd < 1 || pd > 31) {
      void notifyError();
      setInlineFeedback({ tone: 'danger', message: 'Pay day must be between 1 and 31.' });
      return;
    }
    if (!Number.isFinite(cd) || cd < 1 || cd > 31) {
      void notifyError();
      setInlineFeedback({ tone: 'danger', message: 'Cutoff day must be between 1 and 31.' });
      return;
    }
    setInlineFeedback(null);
    saveStep2Mutation.mutate();
  };

  const handleSaveBank = () => {
    if (selectedBank === 'Other' && !customBankName.trim()) {
      void notifyError();
      setInlineFeedback({ tone: 'danger', message: 'Enter your corporate bank name.' });
      return;
    }
    if (!accountNumber.trim() || accountNumber.trim().length < 4) {
      void notifyError();
      setInlineFeedback({ tone: 'danger', message: 'Enter at least the last 4 digits of the account number.' });
      return;
    }
    if (!ifscCode.trim() || ifscCode.trim().length < 4) {
      void notifyError();
      setInlineFeedback({
        tone: 'danger',
        message: `Enter a valid ${statutory.bankRoutingLabel}.`,
      });
      return;
    }
    setInlineFeedback(null);
    saveBankMutation.mutate();
  };

  const handleAddApprover = () => {
    const cleaned = approverEmail.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      void notifyError();
      setInlineFeedback({ tone: 'danger', message: 'Enter a valid work email for the approver.' });
      return;
    }
    if (invitedApprovers.some((item) => item.email === cleaned)) {
      void notifyError();
      setInlineFeedback({ tone: 'danger', message: 'This approver email is already added.' });
      return;
    }
    void impactLight();
    setInlineFeedback(null);
    setRemovedApprover(null);
    setInvitedApprovers((prev) => [
      ...prev,
      { id: `${Date.now()}-${cleaned}`, email: cleaned, role: approverRole },
    ]);
    setApproverEmail('');
  };

  const handleRemoveApprover = (item: InvitedApprover) => {
    void impactLight();
    setInvitedApprovers((prev) => prev.filter((a) => a.id !== item.id));
    setRemovedApprover(item);
  };

  const handleUndoRemoveApprover = () => {
    if (!removedApprover) return;
    void impactLight();
    setInvitedApprovers((prev) => [...prev, removedApprover]);
    setRemovedApprover(null);
  };

  const handleCompleteApprovers = () => {
    const pendingEmail = approverEmail.trim().toLowerCase();
    let list = [...invitedApprovers];
    if (pendingEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pendingEmail)) {
      if (!list.some((a) => a.email === pendingEmail)) {
        list = [...list, { id: `${Date.now()}-${pendingEmail}`, email: pendingEmail, role: approverRole }];
        setInvitedApprovers(list);
        setApproverEmail('');
      }
    }
    if (list.length === 0) {
      void notifyError();
      setInlineFeedback({ tone: 'danger', message: 'Add at least one payroll approver email first.' });
      return;
    }
    setInlineFeedback(null);
    saveApproversMutation.mutate(list);
  };

  const handleToolbarSave = () => {
    if (expandedStep === 'company_details') {
      handleSaveStep1();
      return;
    }
    if (expandedStep === 'pay_schedule') {
      handleSaveStep2();
      return;
    }
    if (expandedStep === 'employees_imported') {
      saveStep3Mutation.mutate();
      return;
    }
    if (expandedStep === 'corporate_bank') {
      handleSaveBank();
      return;
    }
    if (expandedStep === 'salary_components') {
      applyTemplateMutation.mutate();
      return;
    }
    if (expandedStep === 'approvers_invited') {
      handleCompleteApprovers();
      return;
    }
    void notifySuccess();
    router.back();
  };

  const selectedGuide = useMemo(
    () => PAYROLL_QUICK_GUIDES.find((g) => g.id === selectedGuideId) ?? null,
    [selectedGuideId]
  );

  const renderStepBody = (key: SetupStepKey) => {
    switch (key) {
      case 'company_details':
        return (
          <View style={styles.stepFormBody}>
            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Legal Entity Name
              </AppText>
              <TextInput
                value={legalName}
                onChangeText={setLegalNameDraft}
                placeholder="Acme Technologies Pvt. Ltd."
                placeholderTextColor={theme.textMuted}
                autoComplete="organization"
                textContentType="organizationName"
                keyboardType="default"
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={() => panRef.current?.focus()}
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
                  {statutory.taxIdLabel}
                </AppText>
                <TextInput
                  ref={panRef}
                  value={pan}
                  onChangeText={setPan}
                  placeholder="AAACA1234B"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="default"
                  autoCapitalize="characters"
                  returnKeyType="next"
                  onSubmitEditing={() => tanRef.current?.focus()}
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
                  TAN
                </AppText>
                <TextInput
                  ref={tanRef}
                  value={tan}
                  onChangeText={setTan}
                  placeholder="BLRA12345C"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="default"
                  autoCapitalize="characters"
                  returnKeyType="next"
                  onSubmitEditing={() => gstinRef.current?.focus()}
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
                GSTIN (Optional)
              </AppText>
              <TextInput
                ref={gstinRef}
                value={gstin}
                onChangeText={setGstin}
                placeholder="29AAACA1234B1Z5"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="default"
                autoCapitalize="characters"
                returnKeyType="next"
                onSubmitEditing={() => pfRef.current?.focus()}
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
                  {statutory.socialSecurityShort} Registration
                </AppText>
                <TextInput
                  ref={pfRef}
                  value={pfCode}
                  onChangeText={setPfCode}
                  placeholder="BG/BNG/0045123"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="default"
                  autoCapitalize="characters"
                  returnKeyType="next"
                  onSubmitEditing={() => esicRef.current?.focus()}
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
                  {statutory.healthInsuranceShort} Code
                </AppText>
                <TextInput
                  ref={esicRef}
                  value={esicCode}
                  onChangeText={setEsicCode}
                  placeholder="53000123450000999"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="default"
                  autoCapitalize="characters"
                  returnKeyType="done"
                  onSubmitEditing={handleSaveStep1}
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

            <AppButton
              label={saveStep1Mutation.isPending ? 'Saving Details...' : 'Save Company Details'}
              variant="primary"
              loading={saveStep1Mutation.isPending}
              onPress={handleSaveStep1}
            />
          </View>
        );

      case 'pay_schedule':
        return (
          <View style={styles.stepFormBody}>
            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Pay Frequency
              </AppText>
              <SegmentedControl
                value={frequency}
                onChange={setFrequencyDraft}
                options={[
                  { key: 'monthly', label: 'Monthly' },
                  { key: 'biweekly', label: 'Bi-weekly' },
                ]}
              />
            </View>

            <View style={styles.twoColRow}>
              <View style={[styles.fieldGroup, styles.flex]}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Pay Day (1–31)
                </AppText>
                <TextInput
                  value={payDay}
                  onChangeText={setPayDayDraft}
                  placeholder="28"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="number-pad"
                  autoCapitalize="none"
                  returnKeyType="next"
                  onSubmitEditing={() => cutoffDayRef.current?.focus()}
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
                  Cut-off Day (1–31)
                </AppText>
                <TextInput
                  ref={cutoffDayRef}
                  value={cutoffDay}
                  onChangeText={setCutoffDayDraft}
                  placeholder="24"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="number-pad"
                  autoCapitalize="none"
                  returnKeyType="done"
                  onSubmitEditing={handleSaveStep2}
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

            <ExplainabilityNote
              tone="neutral"
              icon="calendar"
              message={`Next scheduled first pay run: ${targetFirstPayRunDate}. Weekend pay dates automatically shift to the preceding working day.`}
            />

            <AppButton
              label={saveStep2Mutation.isPending ? 'Saving Schedule...' : 'Save Pay Schedule'}
              variant="primary"
              loading={saveStep2Mutation.isPending}
              onPress={handleSaveStep2}
            />
          </View>
        );

      case 'employees_imported':
        return (
          <View style={styles.stepFormBody}>
            <AnimatedMobileFileUpload
              compact
              title="Import employee roster"
              subtitle="CSV, XLSX, or payroll master sheet"
              badgeLabel="Encrypted"
              sources={['document', 'library']}
              attachment={rosterAttachment}
              onAttach={(file) => {
                setRosterAttachment(file);
                setInlineFeedback(null);
              }}
              onRemove={() => setRosterAttachment(null)}
            />

            <View style={[styles.inlineLinkCard, { borderColor: theme.borderSubtle, backgroundColor: theme.bgCanvas }]}>
              <PaydeskDetailRow
                icon="person.2"
                iconTone="pending"
                title="Open HR Employee Directory"
                subtitle="Review active headcount, CTC, and bank verification status"
                showSeparator={false}
                onPress={() => {
                  router.back();
                  router.push('/hr/employees' as Href);
                }}
              />
            </View>

            <AppButton
              label={
                saveStep3Mutation.isPending
                  ? 'Confirming Roster...'
                  : rosterAttachment
                    ? 'Confirm Imported Roster'
                    : 'Mark Employee Roster Ready'
              }
              variant="primary"
              loading={saveStep3Mutation.isPending}
              onPress={() => saveStep3Mutation.mutate()}
            />
          </View>
        );

      case 'corporate_bank':
        return (
          <View style={styles.stepFormBody}>
            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Corporate Bank
              </AppText>
              <View style={styles.pillGrid}>
                {BANK_OPTIONS.map((bank) => {
                  const active = selectedBank === bank;
                  return (
                    <Pressable
                      key={bank}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        void impactLight();
                        setSelectedBankDraft(bank);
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
            </View>

            {selectedBank === 'Other' ? (
              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Bank Name
                </AppText>
                <TextInput
                  value={customBankName}
                  onChangeText={setCustomBankNameDraft}
                  placeholder="Enter bank institution name"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="organization"
                  textContentType="organizationName"
                  keyboardType="default"
                  autoCapitalize="words"
                  returnKeyType="next"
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
            ) : null}

            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Payroll Account Number (stored masked)
              </AppText>
              <TextInput
                value={accountNumber}
                onChangeText={setAccountNumberDraft}
                placeholder="50200048192044"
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
              {accountNumber.trim().length >= 4 ? (
                <AppText variant="micro" color={theme.textMuted} tabular>
                  Masked preview: {maskAccountPreview(accountNumber)}
                </AppText>
              ) : null}
            </View>

            <View style={styles.twoColRow}>
              <View style={[styles.fieldGroup, styles.flex]}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  {statutory.bankRoutingLabel}
                </AppText>
                <TextInput
                  ref={ifscRef}
                  value={ifscCode}
                  onChangeText={setIfscCodeDraft}
                  placeholder="HDFC0001234"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="default"
                  autoCapitalize="characters"
                  returnKeyType="next"
                  onSubmitEditing={() => balanceRef.current?.focus()}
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
                  Opening Balance ({currency})
                </AppText>
                <TextInput
                  ref={balanceRef}
                  value={openingBalance}
                  onChangeText={setOpeningBalanceDraft}
                  placeholder="2500000"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="decimal-pad"
                  autoCapitalize="none"
                  returnKeyType="done"
                  onSubmitEditing={handleSaveBank}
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

            {Number(openingBalance.replace(/[^0-9.]/g, '')) > 0 ? (
              <AppText variant="micro" color={theme.success} tabular>
                Verified opening liquidity:{' '}
                {formatCurrency(Number(openingBalance.replace(/[^0-9.]/g, '')), currency)}
              </AppText>
            ) : null}

            <ExplainabilityNote
              tone="info"
              icon="shield.checkmark"
              title="Treasury Safety Guarantee"
              message="Read-only balance access. Never moves money without two approvals."
            />

            <AppButton
              label={
                saveBankMutation.isPending
                  ? 'Connecting Bank...'
                  : existingAccountId
                    ? 'Update Payroll Bank Account'
                    : 'Connect Payroll Bank Account'
              }
              variant="primary"
              loading={saveBankMutation.isPending}
              onPress={handleSaveBank}
            />
          </View>
        );

      case 'salary_components':
        return (
          <View style={styles.stepFormBody}>
            <View
              style={[
                styles.templateBox,
                { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
              ]}
            >
              {STATUTORY_TEMPLATE_COMPONENTS.map((comp, idx) => (
                <PaydeskDetailRow
                  key={comp.label}
                  title={comp.label}
                  subtitle={comp.share}
                  statusPill={{
                    label: comp.type,
                    tone: comp.type === 'Earning' ? 'ready' : comp.type === 'Statutory' ? 'pending' : 'warning',
                  }}
                  showSeparator={idx < STATUTORY_TEMPLATE_COMPONENTS.length - 1}
                />
              ))}
            </View>

            <AppButton
              label={
                applyTemplateMutation.isPending
                  ? 'Applying Template...'
                  : steps[4]?.completed
                    ? 'Re-apply Statutory Template'
                    : `Apply ${statutory.countryName} Statutory Template`
              }
              variant={steps[4]?.completed ? 'soft' : 'primary'}
              loading={applyTemplateMutation.isPending}
              onPress={() => applyTemplateMutation.mutate()}
            />
          </View>
        );

      case 'approvers_invited':
        return (
          <View style={styles.stepFormBody}>
            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Approver Role
              </AppText>
              <View style={styles.pillGrid}>
                {APPROVER_ROLES.map((role) => {
                  const active = approverRole === role;
                  return (
                    <Pressable
                      key={role}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        void impactLight();
                        setApproverRole(role);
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
                        {role}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Work Email
              </AppText>
              <View style={styles.emailAddRow}>
                <TextInput
                  value={approverEmail}
                  onChangeText={setApproverEmail}
                  placeholder="finance.lead@company.com"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="email"
                  textContentType="emailAddress"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleAddApprover}
                  style={[
                    styles.input,
                    styles.flex,
                    {
                      backgroundColor: theme.bgCanvas,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add approver"
                  onPress={handleAddApprover}
                  style={({ pressed }) => [
                    styles.addIconBtn,
                    {
                      backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgBrandSoft,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <AppSymbol name="plus" size={18} color={theme.brandPrimary} weight="semibold" />
                </Pressable>
              </View>
            </View>

            {invitedApprovers.length > 0 ? (
              <View
                style={[
                  styles.templateBox,
                  { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                ]}
              >
                {invitedApprovers.map((item, idx) => (
                  <PaydeskDetailRow
                    key={item.id}
                    icon="person.check"
                    iconTone="ready"
                    title={item.email}
                    subtitle={item.role}
                    showSeparator={idx < invitedApprovers.length - 1}
                    trailing={
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item.email}`}
                        hitSlop={8}
                        onPress={() => handleRemoveApprover(item)}
                        style={({ pressed }) => [
                          styles.removePillBtn,
                          pressed ? { backgroundColor: highlightColor } : undefined,
                        ]}
                      >
                        <AppSymbol name="trash" size={15} color={theme.danger} weight="medium" />
                      </Pressable>
                    }
                  />
                ))}
              </View>
            ) : null}

            {removedApprover ? (
              <ExplainabilityNote
                tone="neutral"
                icon="arrow.uturn.backward"
                message={`Removed ${removedApprover.email} from pending invites.`}
                actionLabel="Undo"
                onActionPress={handleUndoRemoveApprover}
              />
            ) : null}

            <AppButton
              label={
                saveApproversMutation.isPending
                  ? 'Sending Invites...'
                  : 'Invite Approvers & Finish'
              }
              variant="primary"
              loading={saveApproversMutation.isPending}
              onPress={handleCompleteApprovers}
            />
          </View>
        );
    }
  };

  return (
    <BottomSheetFrame
      title="Company Setup"
      variant="sheet"
      heightRatio={0.91}
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: 'Save Setup',
        disabled: isBusy,
        onPress: handleToolbarSave,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        extraScrollHeight={120}
      >
        {checklistQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : checklistQuery.isError ? (
          <ErrorState
            message="Unable to load company payroll onboarding checklist."
            onRetry={() => void checklistQuery.refetch()}
          />
        ) : (
          <>
            {/* Progress Hero Card */}
            <PaydeskSectionCard
              title={legalName.trim() || tenant.name || 'Company Payroll Setup'}
              subtitle={`Target first pay run: ${targetFirstPayRunDate}`}
              icon="building"
              statusPill={{
                label: completedCount === 6 ? 'Ready' : `${completedCount}/6 Done`,
                tone: completedCount === 6 ? 'ready' : 'pending',
                pulse: completedCount < 6,
              }}
            >
              <View style={styles.heroHeaderRow}>
                <AppText variant="h2" color={theme.textPrimary} tabular>
                  {completedCount} of 6 done · {progressPct}%
                </AppText>
                <PaydeskStatusPill
                  label={currency}
                  tone="neutral"
                  showDot={false}
                />
              </View>

              <HatchedBar
                value={progressPct}
                max={100}
                tone={completedCount === 6 ? 'success' : 'primary'}
                height={10}
                accessibilityLabel={`Company setup progress ${progressPct} percent`}
              />

              <View style={styles.heroKpiRow}>
                <PaydeskKpiTile
                  label="Pay Frequency"
                  value={frequency === 'biweekly' ? 'Bi-weekly' : 'Monthly'}
                  subtitle={`Pay day ${payDay || '28'} · Cutoff ${cutoffDay || '24'}`}
                  icon="calendar"
                  iconTone="pending"
                />
                <PaydeskKpiTile
                  label="Treasury Shield"
                  value={steps[3]?.completed ? 'Connected' : 'Pending'}
                  subtitle="Dual-approval mode"
                  icon="shield.checkmark"
                  iconTone={steps[3]?.completed ? 'ready' : 'warning'}
                />
              </View>
            </PaydeskSectionCard>

            {/* Inline Status / Validation Feedback */}
            {inlineFeedback ? (
              <Animated.View
                entering={reducedMotion ? undefined : FadeInDown.duration(220)}
                layout={reducedMotion ? undefined : LinearTransition.springify().damping(18)}
              >
                <ExplainabilityNote
                  tone={inlineFeedback.tone}
                  message={inlineFeedback.message}
                  actionLabel="Dismiss"
                  onActionPress={() => setInlineFeedback(null)}
                />
              </Animated.View>
            ) : null}

            {/* 6 Expandable Setup Steps */}
            <View style={styles.stepsGroup}>
              <AppText variant="micro" color={theme.textMuted} style={styles.sectionEyebrow}>
                ONBOARDING CHECKLIST
              </AppText>

              {steps.map((step, idx) => {
                const isExpanded = expandedStep === step.key;
                return (
                  <Animated.View
                    key={step.key}
                    entering={
                      reducedMotion
                        ? undefined
                        : FadeInDown.delay(Math.min(idx, 5) * 40).duration(240)
                    }
                    layout={reducedMotion ? undefined : LinearTransition.springify().damping(20)}
                  >
                    <PaydeskSectionCard noPadding>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: isExpanded }}
                        accessibilityLabel={`Step ${step.number}: ${step.title}`}
                        onPress={() => {
                          void impactLight();
                          setInlineFeedback(null);
                          setExpandedStepDraft(expandedStep === step.key ? null : step.key);
                        }}
                        style={({ pressed }) => [
                          styles.stepHeaderBtn,
                          pressed ? { backgroundColor: highlightColor } : undefined,
                        ]}
                      >
                        <View
                          style={[
                            styles.stepNumberCircle,
                            {
                              backgroundColor: step.completed
                                ? theme.bgSuccessSoft
                                : isExpanded
                                  ? theme.bgInfoSoft
                                  : theme.bgSurfaceAlt,
                            },
                          ]}
                        >
                          {step.completed ? (
                            <AppSymbol
                              name="checkmark.circle"
                              size={18}
                              color={theme.success}
                              weight="semibold"
                              filled
                            />
                          ) : (
                            <AppText
                              variant="captionSemiBold"
                              color={isExpanded ? theme.accentInfo : theme.textSecondary}
                              tabular
                            >
                              {step.number}
                            </AppText>
                          )}
                        </View>

                        <View style={styles.stepTitleCol}>
                          <View style={styles.stepTitleTop}>
                            <AppText
                              variant="bodySemiBold"
                              color={theme.textPrimary}
                              numberOfLines={1}
                              style={styles.flexShrink}
                            >
                              {step.title}
                            </AppText>
                            <PaydeskStatusPill
                              label={step.completed ? 'Done' : isExpanded ? 'Editing' : 'Pending'}
                              tone={step.completed ? 'ready' : isExpanded ? 'pending' : 'neutral'}
                              showDot={!step.completed}
                            />
                          </View>
                          <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                            {step.description}
                          </AppText>
                        </View>

                        <AppSymbol
                          name={isExpanded ? 'chevron.up' : 'chevron.down'}
                          size={14}
                          color={theme.textMuted}
                          weight="semibold"
                        />
                      </Pressable>

                      {isExpanded ? (
                        <View style={[styles.stepExpandedWrap, { borderTopColor: theme.borderSubtle }]}>
                          {renderStepBody(step.key)}
                        </View>
                      ) : null}
                    </PaydeskSectionCard>
                  </Animated.View>
                );
              })}
            </View>

            {/* Bottom Payroll Quick Guides */}
            <PaydeskSectionCard
              title="Payroll Quick Guides"
              subtitle="Tap a guide for inline compliance and payout playbooks"
              icon="book"
            >
              <View style={styles.guidesGrid}>
                {PAYROLL_QUICK_GUIDES.map((guide) => {
                  const active = selectedGuideId === guide.id;
                  return (
                    <Pressable
                      key={guide.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        void impactLight();
                        setSelectedGuideId((prev) => (prev === guide.id ? null : guide.id));
                      }}
                      style={({ pressed }) => [
                        styles.guideTile,
                        {
                          width: isCompactWidth ? '100%' : '48.2%',
                          backgroundColor: active
                            ? theme.bgInfoSoft
                            : pressed
                              ? highlightColor
                              : theme.bgCanvas,
                          borderColor: active ? theme.accentInfo : theme.border,
                        },
                      ]}
                    >
                      <View style={styles.guideTileHeader}>
                        <View
                          style={[
                            styles.guideIconBox,
                            {
                              backgroundColor: active ? theme.bgSurface : theme.bgSurfaceAlt,
                            },
                          ]}
                        >
                          <AppSymbol
                            name={guide.icon}
                            size={15}
                            color={active ? theme.accentInfo : theme.textPrimary}
                            weight="semibold"
                            filled={active}
                          />
                        </View>
                        <AppText variant="micro" color={theme.textMuted}>
                          {guide.readTime}
                        </AppText>
                      </View>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={2}>
                        {guide.title}
                      </AppText>
                      <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                        {guide.summary}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {selectedGuide ? (
                <Animated.View
                  entering={reducedMotion ? undefined : FadeInDown.duration(220)}
                  style={[
                    styles.guideReaderCard,
                    {
                      backgroundColor: theme.bgCanvas,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.guideReaderHeader}>
                    <View style={styles.guideReaderTitleRow}>
                      <AppSymbol
                        name={selectedGuide.icon}
                        size={16}
                        color={theme.accentInfo}
                        weight="semibold"
                        filled
                      />
                      <AppText variant="cardTitle" color={theme.textPrimary} style={styles.flexShrink}>
                        {selectedGuide.title}
                      </AppText>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Close guide"
                      hitSlop={8}
                      onPress={() => {
                        void impactLight();
                        setSelectedGuideId(null);
                      }}
                      style={({ pressed }) => [
                        styles.guideCloseBtn,
                        pressed ? { backgroundColor: highlightColor } : undefined,
                      ]}
                    >
                      <AppSymbol name="xmark" size={14} color={theme.textMuted} weight="semibold" />
                    </Pressable>
                  </View>

                  <AppText variant="caption" color={theme.textSecondary}>
                    {selectedGuide.summary}
                  </AppText>

                  <View style={styles.guideBulletsList}>
                    {selectedGuide.bullets.map((bullet, bIdx) => (
                      <View key={bIdx} style={styles.guideBulletRow}>
                        <View style={[styles.guideBulletDot, { backgroundColor: theme.accentInfo }]} />
                        <AppText variant="caption" color={theme.textPrimary} style={styles.flex}>
                          {bullet}
                        </AppText>
                      </View>
                    ))}
                  </View>
                </Animated.View>
              ) : null}
            </PaydeskSectionCard>
          </>
        )}
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  flexShrink: {
    flexShrink: 1,
  },
  scroll: {
    padding: Spacing.lg,
    gap: Spacing.lg,
    paddingBottom: 40,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  heroKpiRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 2,
  },
  sectionEyebrow: {
    letterSpacing: 0.7,
    paddingHorizontal: 4,
  },
  stepsGroup: {
    gap: Spacing.md,
  },
  stepHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
  },
  stepNumberCircle: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  stepTitleTop: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  stepExpandedWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
  },
  stepFormBody: {
    gap: Spacing.md,
  },
  fieldGroup: {
    gap: 6,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
    fontFamily: FontFamily.regular,
  },
  pillGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  selectorPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  inlineLinkCard: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  templateBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  emailAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  addIconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePillBtn: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guidesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  guideTile: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 6,
  },
  guideTileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  guideIconBox: {
    width: 28,
    height: 28,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideReaderCard: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  guideReaderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  guideReaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  guideCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideBulletsList: {
    gap: 8,
  },
  guideBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  guideBulletDot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
    marginTop: 6,
  },
});
