import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Color, type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { asNum, asStr, employeeDisplayName, todayIsoDate } from '@/components/ess/helpers';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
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
import { type PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type WizardStep = 0 | 1 | 2 | 3 | 4;

const WIZARD_STEPS: readonly {
  index: WizardStep;
  label: string;
  shortLabel: string;
  icon: AppSymbolName;
}[] = [
  { index: 0, label: 'Personal Identity', shortLabel: 'Personal', icon: 'person' },
  { index: 1, label: 'Employment & Assignment', shortLabel: 'Job', icon: 'briefcase' },
  { index: 2, label: 'Contact & Emergency', shortLabel: 'Contact', icon: 'phone' },
  { index: 3, label: 'Banking & Compensation', shortLabel: 'Bank & Pay', icon: 'banknote' },
  { index: 4, label: 'Documents & Review', shortLabel: 'Docs', icon: 'checkmark.circle' },
];

const EMPLOYMENT_TYPES = [
  { key: 'full_time', label: 'Full-time' },
  { key: 'fixed_term', label: 'Fixed-term' },
  { key: 'part_time', label: 'Part-time' },
  { key: 'intern', label: 'Intern' },
] as const;

type EmploymentTypeKey = (typeof EMPLOYMENT_TYPES)[number]['key'];

const GENDERS = [
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' },
  { key: 'other', label: 'Other' },
] as const;

const USER_ROLES = [
  { key: 'employee', label: 'Employee' },
  { key: 'manager', label: 'Manager' },
  { key: 'hr_admin', label: 'HR Admin' },
  { key: 'admin', label: 'Admin' },
] as const;

const MARITAL_STATUSES = ['single', 'married', 'other'] as const;
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
const EMERGENCY_RELATIONS = ['Father', 'Mother', 'Spouse', 'Sibling', 'Guardian', 'Other'] as const;
const WORK_STATES = ['MH', 'KA', 'DL', 'TN', 'GJ', 'TG'] as const;
const BANK_PRESETS = ['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'SBI', 'Kotak'] as const;
const SALARY_PRESETS = [
  { label: '₹40K', value: 40000 },
  { label: '₹75K', value: 75000 },
  { label: '₹1.2L', value: 120000 },
  { label: '₹2L', value: 200000 },
] as const;

const DEFAULT_DOC_CATEGORIES = [
  'Aadhaar Card / National Identity Proof',
  'PAN Card / Tax ID',
  'Offer Letter (Signed)',
  'Passport / Visa',
  'Bank Passbook / Cancelled Cheque',
  'Other',
] as const;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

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

  const { employeeId: paramEmpId } = useLocalSearchParams<{ employeeId?: string }>();
  const editEmployeeId =
    typeof paramEmpId === 'string' && paramEmpId.trim() ? paramEmpId.trim() : undefined;
  const isEditMode = Boolean(editEmployeeId);

  const currency = 'INR';
  const statutory = useMemo(() => getStatutoryLabels('IN'), []);

  const lastNameRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const phoneRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [step, setStep] = useState<WizardStep>(0);
  const [feedback, setFeedback] = useState<{ tone: 'danger' | 'success'; message: string } | null>(
    null
  );
  const [savedEmployee, setSavedEmployee] = useState<{ id: string; name: string } | null>(null);

  // Step 1: Personal + Login Account
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<string>('male');
  const [createLoginAccount, setCreateLoginAccount] = useState(true);
  const [loginPassword, setLoginPassword] = useState('');
  const [userRole, setUserRole] = useState<string>('employee');

  // Step 2: Employment
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedDeptName, setSelectedDeptName] = useState('');
  const [selectedDesigId, setSelectedDesigId] = useState('');
  const [designation, setDesignation] = useState('');
  const [selectedManagerId, setSelectedManagerId] = useState('');
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [selectedPolicyId, setSelectedPolicyId] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentTypeKey>('full_time');
  const [startDate, setStartDate] = useState<string>(() => todayIsoDate());

  // Step 3: Contact & Emergency
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('India');
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [maritalStatus, setMaritalStatus] = useState<string>('single');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyRelation, setEmergencyRelation] = useState('Father');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  // Step 4: Banking & Compensation
  const [salaryBasis, setSalaryBasis] = useState<'monthly' | 'annual'>('monthly');
  const [salaryInputText, setSalaryInputText] = useState('85000');
  const [taxRegime, setTaxRegime] = useState<'new' | 'old'>('new');
  const [workState, setWorkState] = useState<string>('MH');
  const [pfEligible, setPfEligible] = useState(true);
  const [esiEligible, setEsiEligible] = useState(true);
  const [ptEligible, setPtEligible] = useState(true);
  const [tdsEligible, setTdsEligible] = useState(true);
  const [bankName, setBankName] = useState('HDFC Bank');
  const [bankBranch, setBankBranch] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [pan, setPan] = useState('');
  const [aadhaar, setAadhaar] = useState('');
  const [uan, setUan] = useState('');
  const [pfNumber, setPfNumber] = useState('');
  const [esiNumber, setEsiNumber] = useState('');

  // Step 5: Documents & Onboarding Notes
  const [docCategory, setDocCategory] = useState<string>(DEFAULT_DOC_CATEGORIES[0]);
  const [docTitle, setDocTitle] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [docAttachment, setDocAttachment] = useState<PickedProofAttachment | null>(null);
  const [onboardingNotes, setOnboardingNotes] = useState('');
  const [previewData, setPreviewData] = useState<Record<string, unknown> | null>(null);

  const editDetailQuery = useQuery({
    queryKey: ['hr-employee-detail', editEmployeeId],
    enabled: Boolean(editEmployeeId),
    queryFn: () => hrmsApi.getHrEmployeeDetail(editEmployeeId!),
  });

  useEffect(() => {
    const raw = editDetailQuery.data;
    if (!raw || !isEditMode) return;
    const emp = ((raw.employee as Record<string, unknown> | undefined) || raw) as Record<
      string,
      unknown
    >;
    setFirstName(asStr(emp.firstName));
    setLastName(asStr(emp.lastName));
    setEmail(asStr(emp.email));
    setPhone(asStr(emp.phone));
    setEmployeeCode(asStr(emp.employeeCode));
    if (emp.dateOfBirth) setDateOfBirth(asStr(emp.dateOfBirth).slice(0, 10));
    if (emp.gender) setGender(asStr(emp.gender).toLowerCase());
    setSelectedBranchId(asStr(emp.branchId));
    setSelectedDeptId(asStr(emp.departmentId));
    setSelectedDeptName(asStr((emp.department as Record<string, unknown> | undefined)?.name));
    setSelectedDesigId(asStr(emp.designationId));
    setDesignation(
      asStr((emp.designation as Record<string, unknown> | undefined)?.name || emp.position)
    );
    setSelectedManagerId(asStr(emp.managerId));
    setSelectedShiftId(asStr(emp.shiftId));
    setSelectedPolicyId(asStr(emp.attendancePolicyId));
    if (emp.employmentType) setEmploymentType(asStr(emp.employmentType) as EmploymentTypeKey);
    if (emp.joinedAt) setStartDate(asStr(emp.joinedAt).slice(0, 10));
    setAddress(asStr(emp.presentAddress || emp.addressLine1));
    if (emp.country) setCountry(asStr(emp.country));
    setStateName(asStr(emp.state));
    setDistrict(asStr(emp.district));
    setCity(asStr(emp.city));
    setZipCode(asStr(emp.postalCode || emp.zipCode));
    setBloodGroup(asStr(emp.bloodGroup));
    if (emp.maritalStatus) setMaritalStatus(asStr(emp.maritalStatus).toLowerCase());
    setEmergencyName(asStr(emp.emergencyContactName));
    setEmergencyRelation(asStr(emp.emergencyContactRelationship, 'Father'));
    setEmergencyPhone(asStr(emp.emergencyContactPhone));
    if (emp.taxRegime) setTaxRegime(asStr(emp.taxRegime).toLowerCase() === 'old' ? 'old' : 'new');
    const numericSalary = asNum(emp.salary ?? emp.baseSalary, 0);
    if (numericSalary > 0) {
      setSalaryBasis('monthly');
      setSalaryInputText(String(Math.round(numericSalary)));
    }
    if (emp.bankName) setBankName(asStr(emp.bankName));
    setBankBranch(asStr(emp.bankBranch));
    setBankAccount(asStr(emp.bankAccount));
    setBankIfsc(asStr(emp.bankIfsc));
    setPan(asStr(emp.pan));
    setAadhaar(asStr(emp.aadhaar));
    setUan(asStr(emp.uan));
    setPfNumber(asStr(emp.pfNumber));
    setEsiNumber(asStr(emp.esiNumber));
  }, [editDetailQuery.data, isEditMode]);

  const idPreviewQuery = useQuery({
    queryKey: ['hr-emp-id-preview', selectedBranchId],
    enabled: !isEditMode,
    queryFn: () => hrmsApi.getHrEmployeeIdPreview(selectedBranchId || undefined),
    retry: false,
  });

  useEffect(() => {
    const previewId = asStr(idPreviewQuery.data?.previewId || idPreviewQuery.data?.preview);
    if (!isEditMode && previewId && !employeeCode) {
      setEmployeeCode(previewId);
    }
  }, [idPreviewQuery.data, isEditMode, employeeCode]);

  const orgQuery = useQuery({
    queryKey: ['hr-org-structure-for-add-emp'],
    queryFn: () => hrmsApi.getHrOrgStructure(),
    retry: false,
    staleTime: 60_000,
  });

  const employeesQuery = useQuery({
    queryKey: ['hr-employees-managers-lookup'],
    queryFn: () => hrmsApi.getHrEmployees({ limit: 80 }),
    retry: false,
    staleTime: 60_000,
  });

  const shiftsQuery = useQuery({
    queryKey: ['hr-shifts-lookup'],
    queryFn: () => hrmsApi.getHrShifts(),
    retry: false,
    staleTime: 60_000,
  });

  const policiesQuery = useQuery({
    queryKey: ['hr-att-policies-lookup'],
    queryFn: () => hrmsApi.getHrAttendancePolicies(),
    retry: false,
    staleTime: 60_000,
  });

  const docTypesQuery = useQuery({
    queryKey: ['hr-doc-types-lookup'],
    queryFn: () => hrmsApi.getHrDocumentTypes(),
    retry: false,
    staleTime: 60_000,
  });

  const branches = useMemo(() => {
    const raw = (orgQuery.data || {}) as Record<string, unknown>;
    const list = Array.isArray(raw.branches) ? (raw.branches as Record<string, unknown>[]) : [];
    return list.map((b) => ({ id: asStr(b.id), name: asStr(b.name) })).filter((b) => Boolean(b.name));
  }, [orgQuery.data]);

  const departments = useMemo(() => {
    const raw = (orgQuery.data || {}) as Record<string, unknown>;
    const list = Array.isArray(raw.departments) ? (raw.departments as Record<string, unknown>[]) : [];
    const mapped = list
      .filter((d) => !selectedBranchId || !d.branchId || d.branchId === selectedBranchId)
      .map((d) => ({ id: asStr(d.id), name: asStr(d.name) }))
      .filter((d) => Boolean(d.name));
    return mapped;
  }, [orgQuery.data, selectedBranchId]);

  const designations = useMemo(() => {
    const raw = (orgQuery.data || {}) as Record<string, unknown>;
    const list = Array.isArray(raw.designations) ? (raw.designations as Record<string, unknown>[]) : [];
    return list
      .filter((dg) => !selectedDeptId || !dg.departmentId || dg.departmentId === selectedDeptId)
      .map((dg) => ({ id: asStr(dg.id), name: asStr(dg.name) }))
      .filter((dg) => Boolean(dg.name));
  }, [orgQuery.data, selectedDeptId]);

  const managers = useMemo(
    () =>
      (employeesQuery.data || [])
        .filter((e) => asStr(e.id) && asStr(e.id) !== editEmployeeId)
        .slice(0, 25)
        .map((e) => ({ id: asStr(e.id), name: employeeDisplayName(e) })),
    [editEmployeeId, employeesQuery.data]
  );

  const shifts = useMemo(
    () =>
      (shiftsQuery.data || [])
        .map((s) => ({ id: asStr(s.id), name: asStr(s.name) }))
        .filter((s) => Boolean(s.id && s.name)),
    [shiftsQuery.data]
  );

  const attendancePolicies = useMemo(
    () =>
      (policiesQuery.data || [])
        .map((p) => ({ id: asStr(p.id), name: asStr(p.name) }))
        .filter((p) => Boolean(p.id && p.name)),
    [policiesQuery.data]
  );

  const documentCategoryOptions = useMemo(() => {
    const apiNames = (docTypesQuery.data || [])
      .map((dt) => asStr(dt.name))
      .filter(Boolean);
    return Array.from(new Set([...apiNames, ...DEFAULT_DOC_CATEGORIES]));
  }, [docTypesQuery.data]);

  const parsedInputAmount = useMemo(() => {
    const n = Number(salaryInputText.replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }, [salaryInputText]);

  const monthlySalary = useMemo(
    () => (salaryBasis === 'annual' ? Math.round(parsedInputAmount / 12) : parsedInputAmount),
    [parsedInputAmount, salaryBasis]
  );

  const previewMutation = useMutation({
    mutationFn: () =>
      paydeskApi.previewFirstPayslip({
        baseSalary: monthlySalary,
        monthlyCtc: monthlySalary,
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
    onSuccess: (res) => setPreviewData(res),
  });

  useEffect(() => {
    if (step < 3 || monthlySalary <= 0) return;
    const timer = setTimeout(() => {
      previewMutation.mutate();
    }, 260);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, monthlySalary, startDate, taxRegime, workState, pfEligible, esiEligible, ptEligible, tdsEligible]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const cleanedPan = pan.trim().toUpperCase();
      const cleanedIfsc = bankIfsc.trim().toUpperCase();
      const payload: Record<string, unknown> = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        gender,
        employmentType,
        baseSalary: monthlySalary,
        salary: monthlySalary,
        joiningDate: isValidIsoDate(startDate) ? startDate.trim() : todayIsoDate(),
        joinedAt: isValidIsoDate(startDate) ? startDate.trim() : todayIsoDate(),
        taxRegime,
        workStateCode: workState,
        pfEligible,
        esiEligible,
        ptEligible,
        tdsEligible,
        createLoginAccount,
        userRole,
        addressLine1: address.trim(),
        country: country.trim() || 'India',
        state: stateName.trim() || undefined,
        district: district.trim() || undefined,
        city: city.trim() || undefined,
        postalCode: zipCode.trim() || undefined,
        zipCode: zipCode.trim() || undefined,
        bloodGroup: bloodGroup || undefined,
        maritalStatus,
        emergencyContactName: emergencyName.trim() || undefined,
        emergencyContactRelationship: emergencyRelation || undefined,
        emergencyContactPhone: emergencyPhone.trim() || undefined,
        onboardingNotes: onboardingNotes.trim() || undefined,
      };
      if (phone.trim()) payload.phone = phone.trim();
      if (dateOfBirth.trim() && isValidIsoDate(dateOfBirth)) payload.dateOfBirth = dateOfBirth.trim();
      if (employeeCode.trim()) payload.employeeCode = employeeCode.trim().toUpperCase();
      if (!isEditMode && createLoginAccount && loginPassword.trim()) {
        payload.password = loginPassword.trim();
      }
      if (selectedBranchId && UUID_REGEX.test(selectedBranchId)) payload.branchId = selectedBranchId;
      if (selectedDeptId && UUID_REGEX.test(selectedDeptId)) payload.departmentId = selectedDeptId;
      if (selectedDesigId && UUID_REGEX.test(selectedDesigId)) payload.designationId = selectedDesigId;
      if (designation.trim()) {
        payload.designation = designation.trim();
        payload.position = designation.trim();
      }
      if (selectedManagerId && UUID_REGEX.test(selectedManagerId)) payload.managerId = selectedManagerId;
      if (selectedShiftId && UUID_REGEX.test(selectedShiftId)) payload.shiftId = selectedShiftId;
      if (selectedPolicyId && UUID_REGEX.test(selectedPolicyId)) payload.attendancePolicyId = selectedPolicyId;
      if (cleanedPan) payload.pan = cleanedPan;
      if (aadhaar.trim()) payload.aadhaar = aadhaar.trim();
      if (uan.trim()) payload.uan = uan.trim();
      if (pfNumber.trim()) payload.pfNumber = pfNumber.trim();
      if (esiNumber.trim()) payload.esiNumber = esiNumber.trim();
      if (bankName.trim()) payload.bankName = bankName.trim();
      if (bankBranch.trim()) payload.bankBranch = bankBranch.trim();
      if (bankAccount.trim()) payload.bankAccount = bankAccount.trim();
      if (cleanedIfsc) payload.bankIfsc = cleanedIfsc;

      if (docTitle.trim() || docNumber.trim() || docAttachment?.dataUrl) {
        payload.documentCategory = docCategory;
        payload.documentTitle = docTitle.trim() || docAttachment?.name || docCategory;
        if (docAttachment?.dataUrl) payload.documentUrl = docAttachment.dataUrl;
        payload.documents = [
          {
            documentType: docCategory,
            category: docCategory,
            title: docTitle.trim() || docAttachment?.name || docCategory,
            documentNumber: docNumber.trim() || undefined,
            fileName: docAttachment?.name || undefined,
            fileUrl: docAttachment?.dataUrl || undefined,
            mediaUrl: docAttachment?.dataUrl || undefined,
          },
        ];
      }

      if (isEditMode && editEmployeeId) {
        return hrmsApi.updateHrEmployee(editEmployeeId, payload);
      }
      return paydeskApi.createHrEmployee(
        payload as unknown as Parameters<typeof paydeskApi.createHrEmployee>[0]
      );
    },
    onSuccess: async (res) => {
      void notifySuccess();
      const targetId =
        editEmployeeId ||
        asStr(res.id || (res.employee as Record<string, unknown> | undefined)?.id);
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      setSavedEmployee({ id: targetId, name: fullName });
      setFeedback({
        tone: 'success',
        message: isEditMode
          ? `${fullName}'s employee record has been updated.`
          : `${fullName} added to HR directory and enrolled in payroll.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-employees'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-employee-detail', editEmployeeId] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-org-chart-metrics'] }),
        queryClient.invalidateQueries({ queryKey: ['paydesk-people-summary'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to save employee record.',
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
      if (!isEditMode && createLoginAccount && loginPassword.trim().length < 6) {
        setFeedback({
          tone: 'danger',
          message: 'Enter an initial login password (minimum 6 characters).',
        });
        return false;
      }
    }
    if (targetStep === 1) {
      if (!isValidIsoDate(startDate)) {
        setFeedback({ tone: 'danger', message: 'Enter a valid joining date (YYYY-MM-DD).' });
        return false;
      }
    }
    if (targetStep === 3) {
      if (monthlySalary <= 0) {
        setFeedback({ tone: 'danger', message: 'Enter a salary greater than zero.' });
        return false;
      }
      const cleanedPan = pan.trim().toUpperCase();
      const cleanedIfsc = bankIfsc.trim().toUpperCase();
      if (cleanedPan && !PAN_REGEX.test(cleanedPan)) {
        setFeedback({ tone: 'danger', message: 'PAN must match format ABCDE1234F (or leave blank).' });
        return false;
      }
      if (cleanedIfsc && !IFSC_REGEX.test(cleanedIfsc)) {
        setFeedback({ tone: 'danger', message: 'IFSC must match format HDFC0001234 (or leave blank).' });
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
    if (step < 4) {
      setStep((prev) => (prev + 1) as WizardStep);
    } else {
      saveMutation.mutate();
    }
  };

  const handleBack = () => {
    void impactLight();
    setFeedback(null);
    if (step > 0) setStep((prev) => (prev - 1) as WizardStep);
  };

  const handleToolbarSubmit = () => {
    if (savedEmployee) {
      router.back();
      return;
    }
    if (step < 4) {
      handleNext();
      return;
    }
    if (validateStep(0) && validateStep(1) && validateStep(3)) {
      saveMutation.mutate();
    } else {
      void notifyError();
    }
  };

  const previewBreakdown = (previewData?.breakdown as Record<string, unknown> | undefined) || {};
  const previewDed = (previewBreakdown.deductions as Record<string, unknown> | undefined) || {};
  const previewEmpr =
    (previewBreakdown.employerContributions as Record<string, unknown> | undefined) || {};

  const payableDays = asNum(previewData?.payableDays, 0);
  const totalDays = asNum(previewData?.totalDays, 30);
  const prorationPct = Math.round(asNum(previewData?.prorationFactor, 1) * 100);
  const proratedGross = asNum(previewBreakdown.grossPay, monthlySalary);
  const proratedNet = asNum(previewBreakdown.netPay, 0);
  const proratedTotalDed = asNum(
    previewBreakdown.totalDeductions,
    asNum(previewDed.tds, 0) + asNum(previewDed.providentFund, 0)
  );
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
          : `Based on joining date ${startDate}`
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
          subtitle={`Full: ${formatCompactCurrency(monthlySalary, currency)}/mo`}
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
      title={isEditMode ? 'Edit Employee Record' : 'Add Employee (5-Step Onboarding)'}
      variant="sheet"
      heightRatio={0.94}
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: step === 4 ? 'Save Employee' : 'Next Step',
        disabled: saveMutation.isPending,
        onPress: handleToolbarSubmit,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        extraScrollHeight={120}
      >
        {/* 5-Step Progress Indicator */}
        <PaydeskSectionCard>
          <View style={styles.stepTopRow}>
            <AppText variant="captionSemiBold" color={theme.textPrimary}>
              Step {step + 1} of 5 · {WIZARD_STEPS[step].label}
            </AppText>
            <PaydeskStatusPill
              label={`${Math.round(((step + 1) / 5) * 100)}%`}
              tone={savedEmployee ? 'ready' : 'pending'}
              showDot={false}
            />
          </View>
          <HatchedBar
            value={savedEmployee ? 100 : (step + 1) * 20}
            max={100}
            tone={savedEmployee ? 'success' : 'primary'}
            height={8}
            accessibilityLabel={`Employee wizard step ${step + 1} of 5`}
          />
          <View style={styles.stepPillsRow}>
            {WIZARD_STEPS.map((s) => {
              const active = step === s.index;
              const completed = step > s.index || Boolean(savedEmployee);
              return (
                <Pressable
                  key={s.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  disabled={Boolean(savedEmployee)}
                  onPress={() => {
                    if (s.index < step || isEditMode) {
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

        {savedEmployee ? (
          <PaydeskSectionCard
            title={isEditMode ? 'Employee Updated' : 'Employee Onboarded'}
            subtitle="Directory and payroll profiles synced"
            icon="checkmark.circle"
            statusPill={{ label: 'Active', tone: 'ready' }}
          >
            <PaydeskDetailRow
              icon="person"
              iconTone="ready"
              title={savedEmployee.name}
              subtitle={`${designation || 'Team Member'} · ${selectedDeptName || 'General'}`}
              value={`${formatCompactCurrency(monthlySalary, currency)}/mo`}
              showSeparator={false}
            />
            <View style={styles.footerBtnRow}>
              {savedEmployee.id ? (
                <AppButton
                  label="View 360° Profile"
                  variant="primary"
                  style={styles.flex}
                  onPress={() => {
                    router.back();
                    router.push(`/hr/employees/${encodeURIComponent(savedEmployee.id)}` as Href);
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

        {/* STEP 1: PERSONAL IDENTITY & LOGIN ACCOUNT */}
        {!savedEmployee && step === 0 ? (
          <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(200)} style={styles.stepStack}>
            <PaydeskSectionCard title="Basic Information" subtitle="Identity, employee code & portal access" icon="person">
              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>First Name *</AppText>
                  <TextInput
                    value={firstName}
                    onChangeText={setFirstName}
                    placeholder="Aarav"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => lastNameRef.current?.focus()}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Last Name *</AppText>
                  <TextInput
                    ref={lastNameRef}
                    value={lastName}
                    onChangeText={setLastName}
                    placeholder="Mehta"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Work Email *</AppText>
                <TextInput
                  ref={emailRef}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="aarav.mehta@company.com"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  returnKeyType="next"
                  onSubmitEditing={() => phoneRef.current?.focus()}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>

              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Phone</AppText>
                  <TextInput
                    ref={phoneRef}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="+919876543210"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="phone-pad"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Employee ID (Auto)</AppText>
                  <TextInput
                    value={employeeCode}
                    onChangeText={setEmployeeCode}
                    placeholder="Auto-generated"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="characters"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Date of Birth (YYYY-MM-DD)</AppText>
                <TextInput
                  value={dateOfBirth}
                  onChangeText={setDateOfBirth}
                  placeholder="1995-06-15"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Gender</AppText>
                <View style={styles.pillGrid}>
                  {GENDERS.map((g) => {
                    const active = gender === g.key;
                    return (
                      <Pressable
                        key={g.key}
                        onPress={() => setGender(g.key)}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {g.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {!isEditMode ? (
                <>
                  <View style={styles.switchRow}>
                    <AppText variant="bodySemiBold" style={styles.flex}>Create Portal Login Account</AppText>
                    <Switch value={createLoginAccount} onValueChange={setCreateLoginAccount} />
                  </View>
                  {createLoginAccount ? (
                    <>
                      <View style={styles.fieldGroup}>
                        <AppText variant="captionSemiBold" color={theme.textSecondary}>Initial Login Password *</AppText>
                        <TextInput
                          value={loginPassword}
                          onChangeText={setLoginPassword}
                          placeholder="Minimum 6 characters"
                          placeholderTextColor={theme.textMuted}
                          secureTextEntry
                          autoCapitalize="none"
                          style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                        />
                      </View>
                      <View style={styles.fieldGroup}>
                        <AppText variant="captionSemiBold" color={theme.textSecondary}>Workspace Role</AppText>
                        <View style={styles.pillGrid}>
                          {USER_ROLES.map((r) => {
                            const active = userRole === r.key;
                            return (
                              <Pressable
                                key={r.key}
                                onPress={() => setUserRole(r.key)}
                                style={[
                                  styles.selectorPill,
                                  {
                                    backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                                    borderColor: active ? theme.accentInfo : theme.border,
                                  },
                                ]}
                              >
                                <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                                  {r.label}
                                </AppText>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    </>
                  ) : null}
                </>
              ) : null}
            </PaydeskSectionCard>
          </Animated.View>
        ) : null}

        {/* STEP 2: EMPLOYMENT DETAILS */}
        {!savedEmployee && step === 1 ? (
          <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(200)} style={styles.stepStack}>
            <PaydeskSectionCard title="Organization & Shift Assignment" subtitle="Branch, cascading department, designation, manager & schedule" icon="briefcase">
              {branches.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Branch / Location</AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillGrid}>
                    {branches.map((b) => {
                      const active = selectedBranchId === b.id;
                      return (
                        <Pressable
                          key={b.id}
                          onPress={() => {
                            setSelectedBranchId(b.id);
                            setSelectedDeptId('');
                            setSelectedDesigId('');
                          }}
                          style={[
                            styles.selectorPill,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>{b.name}</AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {departments.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Department</AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillGrid}>
                    {departments.map((d) => {
                      const active = selectedDeptId === d.id;
                      return (
                        <Pressable
                          key={d.id}
                          onPress={() => {
                            setSelectedDeptId(d.id);
                            setSelectedDeptName(d.name);
                            setSelectedDesigId('');
                          }}
                          style={[
                            styles.selectorPill,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>{d.name}</AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {designations.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Designation (Catalog)</AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillGrid}>
                    {designations.map((dg) => {
                      const active = selectedDesigId === dg.id;
                      return (
                        <Pressable
                          key={dg.id}
                          onPress={() => {
                            setSelectedDesigId(dg.id);
                            setDesignation(dg.name);
                          }}
                          style={[
                            styles.selectorPill,
                            {
                              backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                              borderColor: active ? theme.accentInfo : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>{dg.name}</AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Role / Position Title</AppText>
                <TextInput
                  value={designation}
                  onChangeText={setDesignation}
                  placeholder="Senior Software Engineer"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>

              {managers.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Reporting Manager</AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillGrid}>
                    {managers.map((m) => {
                      const active = selectedManagerId === m.id;
                      return (
                        <Pressable
                          key={m.id}
                          onPress={() => setSelectedManagerId(active ? '' : m.id)}
                          style={[
                            styles.selectorPill,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>{m.name}</AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {shifts.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Assigned Shift</AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillGrid}>
                    {shifts.map((sh) => {
                      const active = selectedShiftId === sh.id;
                      return (
                        <Pressable
                          key={sh.id}
                          onPress={() => setSelectedShiftId(active ? '' : sh.id)}
                          style={[
                            styles.selectorPill,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>{sh.name}</AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {attendancePolicies.length > 0 ? (
                <View style={styles.fieldGroup}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Attendance Policy</AppText>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillGrid}>
                    {attendancePolicies.map((pol) => {
                      const active = selectedPolicyId === pol.id;
                      return (
                        <Pressable
                          key={pol.id}
                          onPress={() => setSelectedPolicyId(active ? '' : pol.id)}
                          style={[
                            styles.selectorPill,
                            {
                              backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                              borderColor: active ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>{pol.name}</AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Employment Type</AppText>
                <View style={styles.pillGrid}>
                  {EMPLOYMENT_TYPES.map((t) => {
                    const active = employmentType === t.key;
                    return (
                      <Pressable
                        key={t.key}
                        onPress={() => setEmploymentType(t.key)}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>{t.label}</AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Joining Date (YYYY-MM-DD) *</AppText>
                <TextInput
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>
            </PaydeskSectionCard>
          </Animated.View>
        ) : null}

        {/* STEP 3: CONTACT & EMERGENCY */}
        {!savedEmployee && step === 2 ? (
          <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(200)} style={styles.stepStack}>
            <PaydeskSectionCard title="Address, Health & Emergency Contact" subtitle="Residential address and urgent contact details" icon="phone">
              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Street Address</AppText>
                <TextInput
                  value={address}
                  onChangeText={setAddress}
                  placeholder="Flat / Street / Locality"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>
              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>City</AppText>
                  <TextInput
                    value={city}
                    onChangeText={setCity}
                    placeholder="Bengaluru"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>State</AppText>
                  <TextInput
                    value={stateName}
                    onChangeText={setStateName}
                    placeholder="Karnataka"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>
              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>District / Region</AppText>
                  <TextInput
                    value={district}
                    onChangeText={setDistrict}
                    placeholder="Bengaluru Urban"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Postal / ZIP</AppText>
                  <TextInput
                    value={zipCode}
                    onChangeText={setZipCode}
                    placeholder="560001"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="number-pad"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Country</AppText>
                <TextInput
                  value={country}
                  onChangeText={setCountry}
                  placeholder="India"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Marital Status</AppText>
                <View style={styles.pillGrid}>
                  {MARITAL_STATUSES.map((m) => {
                    const active = maritalStatus === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => setMaritalStatus(m)}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {m.toUpperCase()}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Blood Group</AppText>
                <View style={styles.pillGrid}>
                  {BLOOD_GROUPS.map((bg) => {
                    const active = bloodGroup === bg;
                    return (
                      <Pressable
                        key={bg}
                        onPress={() => setBloodGroup(active ? '' : bg)}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                            borderColor: active ? theme.accentInfo : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {bg}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Emergency Contact Name</AppText>
                <TextInput
                  value={emergencyName}
                  onChangeText={setEmergencyName}
                  placeholder="Full contact name"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Relationship</AppText>
                <View style={styles.pillGrid}>
                  {EMERGENCY_RELATIONS.map((rel) => {
                    const active = emergencyRelation === rel;
                    return (
                      <Pressable
                        key={rel}
                        onPress={() => setEmergencyRelation(rel)}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {rel}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Emergency Phone</AppText>
                <TextInput
                  value={emergencyPhone}
                  onChangeText={setEmergencyPhone}
                  placeholder="+91 98765 43210"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="phone-pad"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>
            </PaydeskSectionCard>
          </Animated.View>
        ) : null}

        {/* STEP 4: BANKING, STATUTORY & COMPENSATION */}
        {!savedEmployee && step === 3 ? (
          <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(200)} style={styles.stepStack}>
            <PaydeskSectionCard title="Compensation & Statutory Profile" subtitle="Monthly or Annual CTC, tax regime, bank & IDs" icon="banknote">
              <SegmentedControl
                value={salaryBasis}
                onChange={setSalaryBasis}
                options={[
                  { key: 'monthly', label: 'Monthly Base CTC' },
                  { key: 'annual', label: 'Annual CTC Package' },
                ]}
              />

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  {salaryBasis === 'annual' ? 'Annual CTC (₹) *' : 'Monthly Base CTC (₹) *'}
                </AppText>
                <TextInput
                  value={salaryInputText}
                  onChangeText={setSalaryInputText}
                  placeholder={salaryBasis === 'annual' ? '1020000' : '85000'}
                  placeholderTextColor={theme.textMuted}
                  keyboardType="number-pad"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
                {salaryBasis === 'monthly' ? (
                  <View style={styles.pillGrid}>
                    {SALARY_PRESETS.map((p) => (
                      <Pressable
                        key={p.label}
                        onPress={() => setSalaryInputText(String(p.value))}
                        style={[styles.miniPill, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
                      >
                        <AppText variant="micro" color={theme.textSecondary}>{p.label}</AppText>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>

              <SegmentedControl
                value={taxRegime}
                onChange={setTaxRegime}
                options={[
                  { key: 'new', label: 'New Tax Regime' },
                  { key: 'old', label: 'Old Tax Regime' },
                ]}
              />

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>PT / Work State</AppText>
                <View style={styles.pillGrid}>
                  {WORK_STATES.map((st) => {
                    const active = workState === st;
                    return (
                      <Pressable
                        key={st}
                        onPress={() => setWorkState(st)}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>{st}</AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.innerListCard}>
                <PaydeskSettingRow title="EPF Eligible" value={pfEligible} onValueChange={setPfEligible} />
                <PaydeskSettingRow title="ESIC Eligible" value={esiEligible} onValueChange={setEsiEligible} />
                <PaydeskSettingRow title="Professional Tax (PT)" value={ptEligible} onValueChange={setPtEligible} />
                <PaydeskSettingRow title="TDS / Income Tax" value={tdsEligible} onValueChange={setTdsEligible} showSeparator={false} />
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Bank Name</AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillGrid}>
                  {BANK_PRESETS.map((bn) => (
                    <Pressable
                      key={bn}
                      onPress={() => setBankName(bn)}
                      style={[
                        styles.miniPill,
                        {
                          backgroundColor: bankName === bn ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: bankName === bn ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={bankName === bn ? theme.textOnBrand : theme.textSecondary}>{bn}</AppText>
                    </Pressable>
                  ))}
                </ScrollView>
                <TextInput
                  value={bankName}
                  onChangeText={setBankName}
                  placeholder="Bank Name"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>

              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Bank Account #</AppText>
                  <TextInput
                    value={bankAccount}
                    onChangeText={setBankAccount}
                    placeholder="Account Number"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="number-pad"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Bank IFSC</AppText>
                  <TextInput
                    value={bankIfsc}
                    onChangeText={setBankIfsc}
                    placeholder="HDFC0001234"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="characters"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Bank Branch</AppText>
                  <TextInput
                    value={bankBranch}
                    onChangeText={setBankBranch}
                    placeholder="Indiranagar Branch"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>PAN Number</AppText>
                  <TextInput
                    value={pan}
                    onChangeText={setPan}
                    placeholder="ABCDE1234F"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="characters"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Aadhaar Number</AppText>
                  <TextInput
                    value={aadhaar}
                    onChangeText={setAadhaar}
                    placeholder="12-digit Aadhaar"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="number-pad"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>UAN Number</AppText>
                  <TextInput
                    value={uan}
                    onChangeText={setUan}
                    placeholder="EPF UAN"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="number-pad"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>PF Number</AppText>
                  <TextInput
                    value={pfNumber}
                    onChangeText={setPfNumber}
                    placeholder="PF Account #"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>ESI Number</AppText>
                  <TextInput
                    value={esiNumber}
                    onChangeText={setEsiNumber}
                    placeholder="ESI IP #"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>
            </PaydeskSectionCard>
            {renderFirstPayslipPreviewCard()}
          </Animated.View>
        ) : null}

        {/* STEP 5: DOCUMENTS, NOTES & REVIEW */}
        {!savedEmployee && step === 4 ? (
          <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(200)} style={styles.stepStack}>
            <PaydeskSectionCard title="Documents & Onboarding Notes" subtitle="Attach KYC/Offer records and verify before saving" icon="doc">
              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Document Category</AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillGrid}>
                  {documentCategoryOptions.slice(0, 7).map((dc) => {
                    const active = docCategory === dc;
                    return (
                      <Pressable
                        key={dc}
                        onPress={() => setDocCategory(dc)}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>{dc}</AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Document Title</AppText>
                  <TextInput
                    value={docTitle}
                    onChangeText={setDocTitle}
                    placeholder="e.g. Signed Offer"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={[styles.fieldGroup, styles.flex]}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>Document #</AppText>
                  <TextInput
                    value={docNumber}
                    onChangeText={setDocNumber}
                    placeholder="Reference ID"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>

              <AnimatedMobileFileUpload
                compact
                title="Upload Onboarding Document"
                subtitle="PDF or photo up to 5 MB"
                attachment={docAttachment}
                onAttach={async (picked) => {
                  setDocAttachment(picked);
                  if (!docTitle.trim() && picked.name) {
                    setDocTitle(picked.name.replace(/\.[^.]+$/, ''));
                  }
                }}
                onRemove={() => setDocAttachment(null)}
                sources={['document', 'library']}
              />

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>HR Onboarding Notes</AppText>
                <TextInput
                  value={onboardingNotes}
                  onChangeText={setOnboardingNotes}
                  placeholder="Equipment handover, probation terms, induction batch..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  style={[styles.textarea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>
            </PaydeskSectionCard>

            <PaydeskSectionCard
              title="Employee Summary"
              subtitle="Verify details before submitting"
              icon="person.check"
              noPadding
            >
              <PaydeskDetailRow
                icon="person"
                iconTone="pending"
                title={`${firstName.trim()} ${lastName.trim()}`}
                subtitle={`${email.trim().toLowerCase()}${phone ? ` · ${phone}` : ''}`}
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
                subtitle={`${formatCompactCurrency(monthlySalary * 12, currency)} annual · ${taxRegime.toUpperCase()} tax regime (${workState})`}
                value={formatCurrency(monthlySalary, currency)}
              />
              <PaydeskDetailRow
                icon="shield.checkmark"
                iconTone="pending"
                title="Bank & Statutory"
                subtitle={`${bankName || 'Bank unset'}${bankIfsc ? ` · ${bankIfsc.toUpperCase()}` : ''}`}
                value={pan.trim() ? pan.trim().toUpperCase() : 'PAN Pending'}
                showSeparator={false}
              />
            </PaydeskSectionCard>
            {renderFirstPayslipPreviewCard()}
          </Animated.View>
        ) : null}

        {!savedEmployee ? (
          <View style={styles.footerBtnRow}>
            {step > 0 ? (
              <AppButton
                label="Back"
                variant="outline"
                onPress={handleBack}
                disabled={saveMutation.isPending}
                style={styles.backBtn}
              />
            ) : null}
            <AppButton
              label={
                step === 4
                  ? saveMutation.isPending
                    ? 'Saving...'
                    : isEditMode
                      ? 'Save Employee Changes'
                      : 'Create Employee & Enroll'
                  : `Continue to ${WIZARD_STEPS[step + 1].shortLabel}`
              }
              variant="primary"
              loading={saveMutation.isPending}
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
  scroll: { padding: Spacing.lg, paddingBottom: 44, gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  stepStack: { gap: 14 },
  stepTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepPillsRow: { flexDirection: 'row', gap: 6 },
  stepChip: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  twoColRow: { flexDirection: 'row', gap: 10 },
  fieldGroup: { gap: 6 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    gap: 10,
  },
  input: {
    minHeight: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontFamily: FontFamily.medium,
    fontSize: 16,
  },
  textarea: {
    minHeight: 84,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.medium,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  pillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectorPill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  miniPill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiRow: { flexDirection: 'row', gap: 10 },
  innerListCard: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  footerBtnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  backBtn: { minWidth: 96 },
});
