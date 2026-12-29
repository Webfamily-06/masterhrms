'use client';
import { DatePickerInput } from "@/components/ui/date-picker-input";

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatsOverviewGrid } from "@/components/ui/stat-card";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  HeartPulse,
  Stethoscope,
  Users,
  BedDouble,
  Pill,
  FlaskConical,
  Droplets,
  ShieldCheck,
  ShieldAlert,
  Lock,
  FileText,
  Receipt,
  CalendarClock,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  LogOut,
  ArrowRight,
  Loader2,
  ClipboardList,
  Activity,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/system-states/empty-state";

// ─── Domain Types Matching server/src/services/verticals/healthcare-vertical.service.ts ──

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
type BloodGroup = (typeof BLOOD_GROUPS)[number];

type DoctorLicenseStatus = "active" | "expiring_soon" | "expired";
type BedStatus = "available" | "occupied" | "cleaning" | "maintenance" | "reserved";
type LabModality = "lab" | "radiology";
type LabTestStatus = "requested" | "sample_collected" | "in_progress" | "completed";
type BloodComponentType = "whole_blood" | "packed_rbc" | "plasma" | "platelets";

interface HealthcareOverviewKpis {
  doctors: number;
  activeDoctors: number;
  expiredLicenseDoctors: number;
  patients: number;
  appointments: number;
  totalBeds: number;
  availableBeds: number;
  occupiedBeds: number;
  cleaningBeds: number;
  activeLabs: number;
  completedLabs: number;
  pharmacyBatches: number;
  expiredPharmacyBatches: number;
  bloodUnits: number;
  totalBloodUnits: number;
  phiAuditEntries: number;
}

interface DoctorRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  name: string;
  specialization: string;
  licenseNumber: string;
  licenseExpiresAt: string;
  consultationFee: number;
  department?: string;
  email?: string;
  phone?: string;
  licenseStatus: DoctorLicenseStatus;
  createdAt: string;
  updatedAt: string;
}

interface SafePatientRecord {
  id: string;
  tenantId: string;
  patientNumber: string;
  name: string;
  bloodGroup: BloodGroup;
  primaryDoctorId: string | null;
  primaryDoctorName: string | null;
  phone?: string;
  dateOfBirth?: string;
  gender?: string;
  hasEncryptedPhi: boolean;
  createdAt: string;
  updatedAt: string;
}

interface DecryptedPatientPhiRecord {
  patientId: string;
  patientNumber: string;
  patientName: string;
  bloodGroup: BloodGroup;
  clinicalNotes: string;
  diagnosis: string;
  allergies: string[];
  medications: string[];
  decryptedAt: string;
  auditLogId: string;
}

interface PhiAuditLogEntry {
  id: string;
  tenantId: string;
  patientId: string;
  patientNumber: string;
  action: "PHI_CREATE" | "PHI_READ" | "PHI_UPDATE";
  actorId: string;
  reason: string;
  aadNamespace: string;
  timestamp: string;
}

interface AppointmentRecord {
  id: string;
  appointmentNumber: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  doctorEmployeeId: string;
  doctorLicenseNumber: string;
  scheduledAt: string;
  consultationFee: number;
  status: "scheduled" | "approved" | "completed" | "cancelled";
  notes: string;
  billed: boolean;
  createdAt: string;
}

interface BedRecord {
  id: string;
  bedCode: string;
  wardName: string;
  bedType: string;
  floor?: string;
  isIsolation: boolean;
  dailyRate: number;
  status: BedStatus;
  currentAssignmentId: string | null;
  currentPatientId: string | null;
  currentPatientName: string | null;
  lastCleanedAt: string | null;
}

interface BedAssignmentRecord {
  id: string;
  bedId: string;
  bedCode: string;
  wardName: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  admittedAt: string;
  dischargedAt: string | null;
  dailyRate: number;
  billableDays: number | null;
  totalBedCharge: number | null;
  status: "admitted" | "discharged";
  notes: string;
  dischargeNotes: string;
  billed: boolean;
}

interface MedicineBatchRecord {
  id: string;
  medicineName: string;
  sku: string;
  batchNumber: string;
  expiresAt: string;
  initialQuantity: number;
  quantityRemaining: number;
  unitPrice: number;
  requiresPrescription: boolean;
  dosageUnit?: string;
  isExpired: boolean;
}

interface DispensedBatchAllocation {
  batchId: string;
  batchNumber: string;
  medicineName: string;
  expiresAt: string;
  quantityDispensed: number;
  unitPrice: number;
  lineTotal: number;
}

interface PharmacyDispensationRecord {
  id: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  sku: string;
  medicineName: string;
  quantityDispensed: number;
  dispensedBatchNumbers: string[];
  allocations: DispensedBatchAllocation[];
  totalCharge: number;
  prescribedByDoctorId?: string;
  prescriptionNumber?: string;
  dispensedAt: string;
  billed: boolean;
}

interface LabTestOrderRecord {
  id: string;
  orderNumber: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  testName: string;
  modality: LabModality;
  cost: number;
  status: LabTestStatus;
  orderedByDoctorId?: string;
  notes: string;
  resultSummary: string;
  billed: boolean;
  requestedAt: string;
  completedAt: string | null;
}

interface BloodUnitRecord {
  id: string;
  bloodGroup: BloodGroup;
  bagNumber: string;
  expiresAt: string;
  volumeMl: number;
  donorRef?: string;
  componentType: BloodComponentType;
  status: "available" | "transfused" | "discarded";
  transfusedToPatientId: string | null;
  transfusedToPatientNumber: string | null;
  transfusedAt: string | null;
  administeredBy?: string;
  notes?: string;
  isExpired: boolean;
}

interface EncounterBillLineItem {
  id: string;
  category: "consultation" | "inpatient_bed" | "lab" | "radiology" | "pharmacy";
  referenceId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

interface EncounterBill {
  billNumber: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  bloodGroup: BloodGroup;
  generatedAt: string;
  currency: string;
  lineItems: EncounterBillLineItem[];
  breakdown: {
    consultation: number;
    inpatientBed: number;
    labAndRadiology: number;
    pharmacy: number;
  };
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  totalAmount: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function extractErrorInfo(err: unknown, fallback: string): {
  message: string;
  status?: number;
  code?: string;
  details?: Record<string, any>;
} {
  if (err instanceof ApiError) {
    return {
      message: err.message || fallback,
      status: err.status,
      code: err.code,
      details: err.details,
    };
  }
  if (err && typeof err === "object") {
    const anyErr = err as any;
    return {
      message: anyErr.message || anyErr.error || fallback,
      status: anyErr.status,
      code: anyErr.code,
      details: anyErr.details,
    };
  }
  return { message: fallback };
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(iso?: string | null): string {
  if (!iso) return "--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

function formatCurrency(amount: number | null | undefined, currency = "INR"): string {
  const safe = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  const code = String(currency || "INR").toUpperCase();
  try {
    return new Intl.NumberFormat(code === "INR" ? "en-IN" : undefined, {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
}

function getNextLabStatus(current: LabTestStatus): LabTestStatus | null {
  if (current === "requested") return "sample_collected";
  if (current === "sample_collected") return "in_progress";
  if (current === "in_progress") return "completed";
  return null;
}

function formatLabStatusLabel(status: LabTestStatus): string {
  switch (status) {
    case "requested":
      return "Requested";
    case "sample_collected":
      return "Sample Collected";
    case "in_progress":
      return "In Progress";
    case "completed":
      return "Completed";
  }
}

function formatComponentLabel(type: BloodComponentType): string {
  switch (type) {
    case "whole_blood":
      return "Whole Blood";
    case "packed_rbc":
      return "Packed RBC";
    case "plasma":
      return "Plasma";
    case "platelets":
      return "Platelets";
  }
}

function getDefaultFutureDateInput(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function getDefaultDateTimeLocal(hoursAhead = 2): string {
  const d = new Date(Date.now() + hoursAhead * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const BED_CARD_STYLES: Record<
  BedStatus,
  {
    cardClass: string;
    badgeVariant: "success" | "destructive" | "warning" | "secondary" | "info";
    label: string;
  }
> = {
  available: {
    cardClass: "border-emerald-500/35 bg-emerald-500/5 hover:border-emerald-500/60",
    badgeVariant: "success",
    label: "Available",
  },
  occupied: {
    cardClass: "border-rose-500/35 bg-rose-500/5 hover:border-rose-500/60",
    badgeVariant: "destructive",
    label: "Occupied",
  },
  cleaning: {
    cardClass: "border-amber-500/40 bg-amber-500/5 hover:border-amber-500/65",
    badgeVariant: "warning",
    label: "Cleaning",
  },
  maintenance: {
    cardClass: "border-slate-500/35 bg-slate-500/5 hover:border-slate-500/60",
    badgeVariant: "secondary",
    label: "Maintenance",
  },
  reserved: {
    cardClass: "border-sky-500/35 bg-sky-500/5 hover:border-sky-500/60",
    badgeVariant: "info",
    label: "Reserved",
  },
};

// ─── Main Page Component ─────────────────────────────────────────────────────

export default function HealthcareVerticalPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("doctors");
  const [bedFilter, setBedFilter] = useState<string>("all");

  // ── Queries ────────────────────────────────────────────────────────────────

  const {
    data: overviewData,
    isLoading: overviewLoading,
    refetch: refetchOverview,
  } = useQuery({
    queryKey: ["verticals-healthcare-overview"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/healthcare/overview");
      return (res?.data || res || {}) as Partial<HealthcareOverviewKpis>;
    },
  });

  const {
    data: doctors = [],
    isLoading: doctorsLoading,
    refetch: refetchDoctors,
  } = useQuery({
    queryKey: ["verticals-healthcare-doctors"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/healthcare/doctors");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.doctors) ? raw.doctors : []) as DoctorRecord[];
    },
  });

  const {
    data: appointments = [],
    isLoading: appointmentsLoading,
    refetch: refetchAppointments,
  } = useQuery({
    queryKey: ["verticals-healthcare-appointments"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/healthcare/appointments");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.appointments) ? raw.appointments : []) as AppointmentRecord[];
    },
  });

  const {
    data: patients = [],
    isLoading: patientsLoading,
    refetch: refetchPatients,
  } = useQuery({
    queryKey: ["verticals-healthcare-patients"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/healthcare/patients");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.patients) ? raw.patients : []) as SafePatientRecord[];
    },
  });

  const {
    data: phiAuditLogs = [],
    isLoading: phiAuditLoading,
    refetch: refetchPhiAudit,
  } = useQuery({
    queryKey: ["verticals-healthcare-phi-audit"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/healthcare/phi-audit");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.logs) ? raw.logs : []) as PhiAuditLogEntry[];
    },
  });

  const {
    data: bedsPayload,
    isLoading: bedsLoading,
    refetch: refetchBeds,
  } = useQuery({
    queryKey: ["verticals-healthcare-beds"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/healthcare/beds");
      const raw = res?.data || res || {};
      return {
        beds: (Array.isArray(raw.beds) ? raw.beds : Array.isArray(raw) ? raw : []) as BedRecord[],
        assignments: (Array.isArray(raw.assignments) ? raw.assignments : []) as BedAssignmentRecord[],
      };
    },
  });

  const beds = bedsPayload?.beds || [];
  const bedAssignments = bedsPayload?.assignments || [];

  const {
    data: pharmacyPayload,
    isLoading: pharmacyLoading,
    refetch: refetchPharmacy,
  } = useQuery({
    queryKey: ["verticals-healthcare-pharmacy"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/healthcare/pharmacy/batches");
      const raw = res?.data || res || {};
      return {
        batches: (Array.isArray(raw.batches) ? raw.batches : Array.isArray(raw) ? raw : []) as MedicineBatchRecord[],
        dispensations: (Array.isArray(raw.dispensations) ? raw.dispensations : []) as PharmacyDispensationRecord[],
      };
    },
  });

  const medicineBatches = pharmacyPayload?.batches || [];
  const dispensations = pharmacyPayload?.dispensations || [];

  const {
    data: labOrders = [],
    isLoading: labsLoading,
    refetch: refetchLabs,
  } = useQuery({
    queryKey: ["verticals-healthcare-labs"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/healthcare/labs");
      const raw = res?.data || res || {};
      const list = raw.labs || raw.orders || raw;
      return (Array.isArray(list) ? list : []) as LabTestOrderRecord[];
    },
  });

  const {
    data: bloodUnits = [],
    isLoading: bloodLoading,
    refetch: refetchBlood,
  } = useQuery({
    queryKey: ["verticals-healthcare-blood-bank"],
    queryFn: async () => {
      const res = await api.get<any>("/verticals/healthcare/blood-bank");
      const raw = res?.data || res || {};
      return (Array.isArray(raw) ? raw : Array.isArray(raw.units) ? raw.units : []) as BloodUnitRecord[];
    },
  });

  const overview: HealthcareOverviewKpis = {
    doctors: overviewData?.doctors ?? doctors.length,
    activeDoctors: overviewData?.activeDoctors ?? doctors.filter((d) => d.licenseStatus !== "expired").length,
    expiredLicenseDoctors: overviewData?.expiredLicenseDoctors ?? doctors.filter((d) => d.licenseStatus === "expired").length,
    patients: overviewData?.patients ?? patients.length,
    appointments: overviewData?.appointments ?? appointments.length,
    totalBeds: overviewData?.totalBeds ?? beds.length,
    availableBeds: overviewData?.availableBeds ?? beds.filter((b) => b.status === "available").length,
    occupiedBeds: overviewData?.occupiedBeds ?? beds.filter((b) => b.status === "occupied").length,
    cleaningBeds: overviewData?.cleaningBeds ?? beds.filter((b) => b.status === "cleaning").length,
    activeLabs: overviewData?.activeLabs ?? labOrders.filter((l) => l.status !== "completed").length,
    completedLabs: overviewData?.completedLabs ?? labOrders.filter((l) => l.status === "completed").length,
    pharmacyBatches: overviewData?.pharmacyBatches ?? medicineBatches.length,
    expiredPharmacyBatches: overviewData?.expiredPharmacyBatches ?? medicineBatches.filter((b) => b.isExpired).length,
    bloodUnits: overviewData?.bloodUnits ?? bloodUnits.filter((u) => u.status === "available" && !u.isExpired).length,
    totalBloodUnits: overviewData?.totalBloodUnits ?? bloodUnits.length,
    phiAuditEntries: overviewData?.phiAuditEntries ?? phiAuditLogs.length,
  };

  const invalidateHealthcare = () => {
    qc.invalidateQueries({ queryKey: ["verticals-healthcare-overview"] });
    qc.invalidateQueries({ queryKey: ["verticals-healthcare-doctors"] });
    qc.invalidateQueries({ queryKey: ["verticals-healthcare-appointments"] });
    qc.invalidateQueries({ queryKey: ["verticals-healthcare-patients"] });
    qc.invalidateQueries({ queryKey: ["verticals-healthcare-phi-audit"] });
    qc.invalidateQueries({ queryKey: ["verticals-healthcare-beds"] });
    qc.invalidateQueries({ queryKey: ["verticals-healthcare-pharmacy"] });
    qc.invalidateQueries({ queryKey: ["verticals-healthcare-labs"] });
    qc.invalidateQueries({ queryKey: ["verticals-healthcare-blood-bank"] });
  };

  const handleRefreshAll = () => {
    refetchOverview();
    refetchDoctors();
    refetchAppointments();
    refetchPatients();
    refetchPhiAudit();
    refetchBeds();
    refetchPharmacy();
    refetchLabs();
    refetchBlood();
    toast.info("Refreshing Healthcare ERP clinical telemetry...");
  };

  // ── Tab 1 State: Doctors & Appointments ────────────────────────────────────

  const [doctorDialogOpen, setDoctorDialogOpen] = useState(false);
  const [docEmployeeId, setDocEmployeeId] = useState("");
  const [docName, setDocName] = useState("");
  const [docSpecialization, setDocSpecialization] = useState("");
  const [docLicenseNumber, setDocLicenseNumber] = useState("");
  const [docLicenseExpiresAt, setDocLicenseExpiresAt] = useState(getDefaultFutureDateInput(365));
  const [docConsultationFee, setDocConsultationFee] = useState("150.00");
  const [docDepartment, setDocDepartment] = useState("");
  const [docEmail, setDocEmail] = useState("");
  const [docPhone, setDocPhone] = useState("");
  const [doctorFormError, setDoctorFormError] = useState<string | null>(null);

  const [apptDialogOpen, setApptDialogOpen] = useState(false);
  const [apptPatientId, setApptPatientId] = useState("");
  const [apptDoctorId, setApptDoctorId] = useState("");
  const [apptScheduledAt, setApptScheduledAt] = useState(getDefaultDateTimeLocal(3));
  const [apptNotes, setApptNotes] = useState("");
  const [apptGuardError, setApptGuardError] = useState<{
    message: string;
    code?: string;
    status?: number;
  } | null>(null);

  const registerDoctorMutation = useMutation({
    mutationFn: async () => {
      setDoctorFormError(null);
      const isoExpiry = docLicenseExpiresAt.includes("T")
        ? docLicenseExpiresAt
        : `${docLicenseExpiresAt}T23:59:59.000Z`;
      const res = await api.post<any>("/verticals/healthcare/doctors", {
        employeeId: docEmployeeId.trim(),
        name: docName.trim(),
        specialization: docSpecialization.trim(),
        licenseNumber: docLicenseNumber.trim(),
        licenseExpiresAt: isoExpiry,
        consultationFee: docConsultationFee.trim(),
        ...(docDepartment.trim() ? { department: docDepartment.trim() } : {}),
        ...(docEmail.trim() ? { email: docEmail.trim() } : {}),
        ...(docPhone.trim() ? { phone: docPhone.trim() } : {}),
      });
      return (res?.data || res || {}) as DoctorRecord;
    },
    onSuccess: (created) => {
      toast.success(`Registered Dr. ${created.name} (License ${created.licenseNumber}).`);
      setDoctorDialogOpen(false);
      setDocEmployeeId("");
      setDocName("");
      setDocSpecialization("");
      setDocLicenseNumber("");
      setDocDepartment("");
      setDocEmail("");
      setDocPhone("");
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to register doctor profile.");
      setDoctorFormError(info.message);
      toast.error(info.message);
    },
  });

  const scheduleApptMutation = useMutation({
    mutationFn: async () => {
      setApptGuardError(null);
      const isoScheduled = new Date(apptScheduledAt).toISOString();
      const res = await api.post<any>("/verticals/healthcare/appointments", {
        patientId: apptPatientId,
        ...(apptDoctorId && apptDoctorId !== "__primary__" ? { doctorId: apptDoctorId } : {}),
        scheduledAt: isoScheduled,
        ...(apptNotes.trim() ? { notes: apptNotes.trim() } : {}),
      });
      return (res?.data || res || {}) as AppointmentRecord;
    },
    onSuccess: (apt) => {
      toast.success(`Scheduled ${apt.appointmentNumber} for ${apt.patientName} with Dr. ${apt.doctorName}.`);
      setApptDialogOpen(false);
      setApptNotes("");
      setApptGuardError(null);
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to schedule appointment.");
      setApptGuardError({
        message: info.message,
        code: info.code,
        status: info.status,
      });
      toast.error(info.message);
    },
  });

  // ── Tab 2 State: Patients, PHI Vault & Encounter Bill ──────────────────────

  const [patientDialogOpen, setPatientDialogOpen] = useState(false);
  const [patName, setPatName] = useState("");
  const [patBloodGroup, setPatBloodGroup] = useState<BloodGroup>("O+");
  const [patPrimaryDoctorId, setPatPrimaryDoctorId] = useState("__none__");
  const [patPhone, setPatPhone] = useState("");
  const [patDob, setPatDob] = useState("");
  const [patGender, setPatGender] = useState("__none__");
  const [patDiagnosis, setPatDiagnosis] = useState("");
  const [patAllergies, setPatAllergies] = useState("");
  const [patMedications, setPatMedications] = useState("");
  const [patClinicalNotes, setPatClinicalNotes] = useState("");
  const [patientFormError, setPatientFormError] = useState<string | null>(null);

  const [phiTargetPatient, setPhiTargetPatient] = useState<SafePatientRecord | null>(null);
  const [phiReason, setPhiReason] = useState("Authorized clinical chart review");
  const [decryptedPhi, setDecryptedPhi] = useState<DecryptedPatientPhiRecord | null>(null);
  const [phiError, setPhiError] = useState<string | null>(null);

  const [billTargetPatient, setBillTargetPatient] = useState<SafePatientRecord | null>(null);
  const [billTaxRate, setBillTaxRate] = useState("5");
  const [billCurrency, setBillCurrency] = useState("USD");
  const [encounterBill, setEncounterBill] = useState<EncounterBill | null>(null);
  const [billError, setBillError] = useState<string | null>(null);

  const registerPatientMutation = useMutation({
    mutationFn: async () => {
      setPatientFormError(null);
      const allergies = patAllergies
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const medications = patMedications
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.post<any>("/verticals/healthcare/patients", {
        name: patName.trim(),
        bloodGroup: patBloodGroup,
        ...(patPrimaryDoctorId !== "__none__" ? { primaryDoctorId: patPrimaryDoctorId } : {}),
        ...(patPhone.trim() ? { phone: patPhone.trim() } : {}),
        ...(patDob ? { dateOfBirth: patDob } : {}),
        ...(patGender !== "__none__" ? { gender: patGender } : {}),
        ...(patDiagnosis.trim() ? { diagnosis: patDiagnosis.trim() } : {}),
        ...(patClinicalNotes.trim() ? { clinicalNotes: patClinicalNotes.trim() } : {}),
        allergies,
        medications,
      });
      return (res?.data || res || {}) as SafePatientRecord;
    },
    onSuccess: (created) => {
      toast.success(`Registered patient ${created.patientNumber} (${created.name}) with Vault AES-256-GCM PHI encryption.`);
      setPatientDialogOpen(false);
      setPatName("");
      setPatPhone("");
      setPatDob("");
      setPatDiagnosis("");
      setPatAllergies("");
      setPatMedications("");
      setPatClinicalNotes("");
      setPatPrimaryDoctorId("__none__");
      setPatGender("__none__");
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to register patient.");
      setPatientFormError(info.message);
      toast.error(info.message);
    },
  });

  const decryptPhiMutation = useMutation({
    mutationFn: async ({ patientId, reason }: { patientId: string; reason: string }) => {
      setPhiError(null);
      const res = await api.get<any>(`/verticals/healthcare/patients/${patientId}/phi`, {
        params: { reason: reason.trim() || "Authorized clinical chart review" },
      });
      return (res?.data || res || {}) as DecryptedPatientPhiRecord;
    },
    onSuccess: (phi) => {
      setDecryptedPhi(phi);
      toast.success(`Decrypted PHI Vault for ${phi.patientNumber}. HIPAA audit ${phi.auditLogId} recorded.`);
      qc.invalidateQueries({ queryKey: ["verticals-healthcare-phi-audit"] });
      qc.invalidateQueries({ queryKey: ["verticals-healthcare-overview"] });
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to decrypt patient PHI.");
      setPhiError(info.message);
      toast.error(info.message);
    },
  });

  const generateBillMutation = useMutation({
    mutationFn: async ({
      patientId,
      taxRatePercent,
      currency,
    }: {
      patientId: string;
      taxRatePercent: string;
      currency: string;
    }) => {
      setBillError(null);
      const res = await api.get<any>(`/verticals/healthcare/patients/${patientId}/encounter-bill`, {
        params: {
          taxRatePercent: taxRatePercent.trim() || "0",
          currency: currency.trim() || "INR",
        },
      });
      return (res?.data || res || {}) as EncounterBill;
    },
    onSuccess: (bill) => {
      setEncounterBill(bill);
      toast.success(`Generated Unified Encounter Bill ${bill.billNumber}.`);
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to generate encounter bill.");
      setBillError(info.message);
      toast.error(info.message);
    },
  });

  // ── Tab 3 State: Ward Bed Map ──────────────────────────────────────────────

  const [bedDialogOpen, setBedDialogOpen] = useState(false);
  const [newBedCode, setNewBedCode] = useState("");
  const [newWardName, setNewWardName] = useState("");
  const [newBedType, setNewBedType] = useState("General");
  const [newBedFloor, setNewBedFloor] = useState("");
  const [newBedRate, setNewBedRate] = useState("250.00");
  const [newBedIsolation, setNewBedIsolation] = useState(false);
  const [newBedStatus, setNewBedStatus] = useState<"available" | "maintenance" | "reserved">("available");
  const [bedFormError, setBedFormError] = useState<string | null>(null);

  const [admitDialogOpen, setAdmitDialogOpen] = useState(false);
  const [admitBedId, setAdmitBedId] = useState("");
  const [admitPatientId, setAdmitPatientId] = useState("");
  const [admitNotes, setAdmitNotes] = useState("");
  const [admitError, setAdmitError] = useState<string | null>(null);

  const [dischargeTarget, setDischargeTarget] = useState<BedAssignmentRecord | null>(null);
  const [dischargeNotes, setDischargeNotes] = useState("");
  const [lastDischargedSummary, setLastDischargedSummary] = useState<BedAssignmentRecord | null>(null);

  const registerBedMutation = useMutation({
    mutationFn: async () => {
      setBedFormError(null);
      const res = await api.post<any>("/verticals/healthcare/beds", {
        bedCode: newBedCode.trim(),
        wardName: newWardName.trim(),
        bedType: newBedType.trim(),
        dailyRate: newBedRate.trim(),
        isIsolation: newBedIsolation,
        status: newBedStatus,
        ...(newBedFloor.trim() ? { floor: newBedFloor.trim() } : {}),
      });
      return (res?.data || res || {}) as BedRecord;
    },
    onSuccess: (bed) => {
      toast.success(`Added bed ${bed.bedCode} in ${bed.wardName}.`);
      setBedDialogOpen(false);
      setNewBedCode("");
      setNewWardName("");
      setNewBedFloor("");
      setNewBedIsolation(false);
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to register ward bed.");
      setBedFormError(info.message);
      toast.error(info.message);
    },
  });

  const admitPatientMutation = useMutation({
    mutationFn: async () => {
      setAdmitError(null);
      const res = await api.post<any>("/verticals/healthcare/beds/admit", {
        bedId: admitBedId,
        patientId: admitPatientId,
        ...(admitNotes.trim() ? { notes: admitNotes.trim() } : {}),
      });
      return (res?.data || res || {}) as { bed: BedRecord; assignment: BedAssignmentRecord };
    },
    onSuccess: (result) => {
      const bedCode = result?.bed?.bedCode || "bed";
      const pat = result?.assignment?.patientName || "patient";
      toast.success(`Admitted ${pat} to bed ${bedCode}.`);
      setAdmitDialogOpen(false);
      setAdmitNotes("");
      setAdmitError(null);
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to admit patient.");
      setAdmitError(info.message);
      toast.error(info.message);
    },
  });

  const dischargeBedMutation = useMutation({
    mutationFn: async ({ assignmentId, notes }: { assignmentId: string; notes: string }) => {
      const res = await api.post<any>(`/verticals/healthcare/beds/assignments/${assignmentId}/discharge`, {
        ...(notes.trim() ? { dischargeNotes: notes.trim() } : {}),
      });
      return (res?.data || res || {}) as { bed: BedRecord; assignment: BedAssignmentRecord };
    },
    onSuccess: (result) => {
      const assign = result?.assignment;
      if (assign) {
        setLastDischargedSummary(assign);
        toast.success(
          `Discharged ${assign.patientName} from ${assign.bedCode}: ${assign.billableDays || 1} day(s), total ${formatCurrency(assign.totalBedCharge)}. Bed moved to Cleaning.`
        );
      } else {
        toast.success("Patient discharged. Bed moved to Cleaning status.");
      }
      setDischargeTarget(null);
      setDischargeNotes("");
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to discharge patient.");
      toast.error(info.message);
    },
  });

  const cleanBedMutation = useMutation({
    mutationFn: async (bedId: string) => {
      const res = await api.post<any>(`/verticals/healthcare/beds/${bedId}/clean`, {});
      return (res?.data || res || {}) as BedRecord;
    },
    onSuccess: (bed) => {
      toast.success(`Bed ${bed.bedCode} sanitized and returned to Available status.`);
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to mark bed cleaned.");
      toast.error(info.message);
    },
  });

  const filteredBeds = useMemo(() => {
    if (bedFilter === "all") return beds;
    if (bedFilter === "isolation") return beds.filter((b) => b.isIsolation);
    return beds.filter((b) => b.status === bedFilter);
  }, [beds, bedFilter]);

  const activeAssignmentsByBedId = useMemo(() => {
    const map = new Map<string, BedAssignmentRecord>();
    for (const a of bedAssignments) {
      if (a.status === "admitted") map.set(a.bedId, a);
    }
    return map;
  }, [bedAssignments]);

  // ── Tab 4 State: Pharmacy FEFO ─────────────────────────────────────────────

  const [batchDialogOpen, setBatchDialogOpen] = useState(false);
  const [batchMedName, setBatchMedName] = useState("");
  const [batchSku, setBatchSku] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [batchExpiresAt, setBatchExpiresAt] = useState(getDefaultFutureDateInput(180));
  const [batchQty, setBatchQty] = useState("100");
  const [batchUnitPrice, setBatchUnitPrice] = useState("12.50");
  const [batchDosageUnit, setBatchDosageUnit] = useState("Tablet");
  const [batchRxRequired, setBatchRxRequired] = useState(true);
  const [batchFormError, setBatchFormError] = useState<string | null>(null);

  const [dispenseDialogOpen, setDispenseDialogOpen] = useState(false);
  const [dispPatientId, setDispPatientId] = useState("");
  const [dispSku, setDispSku] = useState("");
  const [dispQty, setDispQty] = useState("10");
  const [dispDoctorId, setDispDoctorId] = useState("__none__");
  const [dispRxNumber, setDispRxNumber] = useState("");
  const [dispenseError, setDispenseError] = useState<{
    message: string;
    code?: string;
    status?: number;
    details?: Record<string, any>;
  } | null>(null);
  const [lastDispensation, setLastDispensation] = useState<PharmacyDispensationRecord | null>(null);

  const uniqueSkus = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of medicineBatches) {
      if (!map.has(b.sku)) map.set(b.sku, b.medicineName);
    }
    return Array.from(map.entries()).map(([sku, medicineName]) => ({ sku, medicineName }));
  }, [medicineBatches]);

  const addBatchMutation = useMutation({
    mutationFn: async () => {
      setBatchFormError(null);
      const isoExp = batchExpiresAt.includes("T")
        ? batchExpiresAt
        : `${batchExpiresAt}T23:59:59.000Z`;
      const res = await api.post<any>("/verticals/healthcare/pharmacy/batches", {
        medicineName: batchMedName.trim(),
        sku: batchSku.trim(),
        batchNumber: batchNumber.trim(),
        expiresAt: isoExp,
        quantity: Number(batchQty),
        unitPrice: batchUnitPrice.trim(),
        requiresPrescription: batchRxRequired,
        ...(batchDosageUnit.trim() ? { dosageUnit: batchDosageUnit.trim() } : {}),
      });
      return (res?.data || res || {}) as MedicineBatchRecord;
    },
    onSuccess: (created) => {
      toast.success(`Added batch ${created.batchNumber} for ${created.medicineName} (${created.sku}).`);
      setBatchDialogOpen(false);
      setBatchMedName("");
      setBatchSku("");
      setBatchNumber("");
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to add medicine batch.");
      setBatchFormError(info.message);
      toast.error(info.message);
    },
  });

  const dispenseMutation = useMutation({
    mutationFn: async () => {
      setDispenseError(null);
      const res = await api.post<any>("/verticals/healthcare/pharmacy/dispense", {
        patientId: dispPatientId,
        sku: dispSku.trim(),
        quantity: Number(dispQty),
        ...(dispDoctorId !== "__none__" ? { prescribedByDoctorId: dispDoctorId } : {}),
        ...(dispRxNumber.trim() ? { prescriptionNumber: dispRxNumber.trim() } : {}),
      });
      return (res?.data || res || {}) as PharmacyDispensationRecord;
    },
    onSuccess: (disp) => {
      setLastDispensation(disp);
      toast.success(
        `FEFO dispensed ${disp.quantityDispensed}x ${disp.medicineName} from batch(es): ${disp.dispensedBatchNumbers.join(", ")}.`
      );
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Pharmacy FEFO dispensation blocked.");
      setDispenseError(info);
      toast.error(info.message);
    },
  });

  // ── Tab 5 State: Lab & Blood Bank ──────────────────────────────────────────

  const [labDialogOpen, setLabDialogOpen] = useState(false);
  const [labPatientId, setLabPatientId] = useState("");
  const [labTestName, setLabTestName] = useState("");
  const [labModality, setLabModality] = useState<LabModality>("lab");
  const [labCost, setLabCost] = useState("85.00");
  const [labDoctorId, setLabDoctorId] = useState("__none__");
  const [labNotes, setLabNotes] = useState("");
  const [labFormError, setLabFormError] = useState<string | null>(null);

  const [completeLabTarget, setCompleteLabTarget] = useState<LabTestOrderRecord | null>(null);
  const [completeLabSummary, setCompleteLabSummary] = useState("");

  const [bloodUnitDialogOpen, setBloodUnitDialogOpen] = useState(false);
  const [bloodGroupInput, setBloodGroupInput] = useState<BloodGroup>("O-");
  const [bloodBagNumber, setBloodBagNumber] = useState("");
  const [bloodExpiresAt, setBloodExpiresAt] = useState(getDefaultFutureDateInput(35));
  const [bloodVolumeMl, setBloodVolumeMl] = useState("450");
  const [bloodComponent, setBloodComponent] = useState<BloodComponentType>("packed_rbc");
  const [bloodDonorRef, setBloodDonorRef] = useState("");
  const [bloodFormError, setBloodFormError] = useState<string | null>(null);

  const [transfuseDialogOpen, setTransfuseDialogOpen] = useState(false);
  const [transfusePatientId, setTransfusePatientId] = useState("");
  const [transfuseUnitId, setTransfuseUnitId] = useState("");
  const [transfuseNotes, setTransfuseNotes] = useState("");
  const [transfuseError, setTransfuseError] = useState<{
    message: string;
    code?: string;
    status?: number;
    details?: Record<string, any>;
  } | null>(null);

  const orderLabMutation = useMutation({
    mutationFn: async () => {
      setLabFormError(null);
      const res = await api.post<any>("/verticals/healthcare/labs", {
        patientId: labPatientId,
        testName: labTestName.trim(),
        modality: labModality,
        cost: labCost.trim(),
        ...(labDoctorId !== "__none__" ? { orderedByDoctorId: labDoctorId } : {}),
        ...(labNotes.trim() ? { notes: labNotes.trim() } : {}),
      });
      return (res?.data || res || {}) as LabTestOrderRecord;
    },
    onSuccess: (order) => {
      toast.success(`Ordered ${order.orderNumber} (${order.testName}) for ${order.patientName}.`);
      setLabDialogOpen(false);
      setLabTestName("");
      setLabNotes("");
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to order diagnostic test.");
      setLabFormError(info.message);
      toast.error(info.message);
    },
  });

  const advanceLabMutation = useMutation({
    mutationFn: async ({
      orderId,
      status,
      resultSummary,
    }: {
      orderId: string;
      status: LabTestStatus;
      resultSummary?: string;
    }) => {
      const res = await api.patch<any>(`/verticals/healthcare/labs/${orderId}`, {
        status,
        ...(resultSummary !== undefined ? { resultSummary: resultSummary.trim() } : {}),
      });
      return (res?.data || res || {}) as LabTestOrderRecord;
    },
    onSuccess: (updated) => {
      toast.success(`Order ${updated.orderNumber} advanced to ${formatLabStatusLabel(updated.status)}.`);
      setCompleteLabTarget(null);
      setCompleteLabSummary("");
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to update lab order status.");
      toast.error(info.message);
    },
  });

  const addBloodUnitMutation = useMutation({
    mutationFn: async () => {
      setBloodFormError(null);
      const isoExp = bloodExpiresAt.includes("T")
        ? bloodExpiresAt
        : `${bloodExpiresAt}T23:59:59.000Z`;
      const res = await api.post<any>("/verticals/healthcare/blood-bank/units", {
        bloodGroup: bloodGroupInput,
        bagNumber: bloodBagNumber.trim(),
        expiresAt: isoExp,
        volumeMl: Number(bloodVolumeMl),
        componentType: bloodComponent,
        ...(bloodDonorRef.trim() ? { donorRef: bloodDonorRef.trim() } : {}),
      });
      return (res?.data || res || {}) as BloodUnitRecord;
    },
    onSuccess: (unit) => {
      toast.success(`Registered blood unit ${unit.bagNumber} (${unit.bloodGroup}, ${unit.volumeMl} mL).`);
      setBloodUnitDialogOpen(false);
      setBloodBagNumber("");
      setBloodDonorRef("");
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Failed to register blood unit.");
      setBloodFormError(info.message);
      toast.error(info.message);
    },
  });

  const transfuseMutation = useMutation({
    mutationFn: async () => {
      setTransfuseError(null);
      const res = await api.post<any>("/verticals/healthcare/blood-bank/transfuse", {
        patientId: transfusePatientId,
        unitId: transfuseUnitId,
        ...(transfuseNotes.trim() ? { notes: transfuseNotes.trim() } : {}),
      });
      return res?.data || res || {};
    },
    onSuccess: (result: any) => {
      toast.success(
        `Transfusion verified and logged: Donor ${result.donorBloodGroup} -> Recipient ${result.recipientBloodGroup} (${result.patientName}).`
      );
      setTransfuseDialogOpen(false);
      setTransfuseNotes("");
      setTransfuseError(null);
      invalidateHealthcare();
    },
    onError: (err) => {
      const info = extractErrorInfo(err, "Transfusion blocked by clinical safety guard.");
      setTransfuseError(info);
      toast.error(info.message);
    },
  });

  const selectedTransfusePatient = patients.find((p) => p.id === transfusePatientId) || null;
  const selectedTransfuseUnit = bloodUnits.find((u) => u.id === transfuseUnitId) || null;

  const scrollTabIntoView = (el: HTMLElement | null) => {
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="Healthcare & Hospital Suite"
        description="Unified clinical operations anchored to Master HRMS employees: credentialed doctors, Vault-encrypted PHI records with HIPAA audit trails, inpatient ward bed control, FEFO pharmacy dispensing, diagnostics, blood bank compatibility, and encounter billing."
        icon={HeartPulse}
        badge={
          <Badge variant="soft" className="text-[11px] font-mono">
            7A Clinical ERP
          </Badge>
        }
        actions={
          <>
            <Button type="button" size="sm" variant="outline" onClick={handleRefreshAll}>
              <RefreshCw className="size-3.5" /> Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setPatientFormError(null);
                setPatientDialogOpen(true);
              }}
            >
              <Users className="size-3.5 text-primary" /> Register Patient
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => {
                setApptGuardError(null);
                setApptDialogOpen(true);
              }}
            >
              <CalendarClock className="size-3.5" /> Schedule Appointment
            </Button>
          </>
        }
      />

      {/* 4 Clinical KPI StatCards */}
      <StatsOverviewGrid columns={4}>
        <StatCard
          title="HRMS-Bound Doctors"
          value={overview.doctors}
          icon={Stethoscope}
          variant="primary"
          isLoading={overviewLoading || doctorsLoading}
          description={`${overview.activeDoctors} active · ${overview.expiredLicenseDoctors} expired license`}
        />
        <StatCard
          title="Patients & PHI Audits"
          value={overview.patients}
          icon={ShieldCheck}
          variant="info"
          isLoading={overviewLoading || patientsLoading}
          description={`${overview.appointments} appointments · ${overview.phiAuditEntries} HIPAA entries`}
        />
        <StatCard
          title="Ward Beds Available"
          value={`${overview.availableBeds} / ${overview.totalBeds}`}
          icon={BedDouble}
          variant="success"
          isLoading={overviewLoading || bedsLoading}
          description={`${overview.occupiedBeds} occupied · ${overview.cleaningBeds} cleaning`}
        />
        <StatCard
          title="Labs, Rx & Blood Bank"
          value={`${overview.activeLabs} Active Labs`}
          icon={FlaskConical}
          variant="rose"
          isLoading={overviewLoading || labsLoading || bloodLoading}
          description={`${overview.bloodUnits} blood units · ${overview.pharmacyBatches} Rx batches`}
        />
      </StatsOverviewGrid>

      {/* Main 5-Tab Workspace */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList
          aria-label="Healthcare ERP clinical workspaces"
          className="flex w-full justify-start flex-nowrap overflow-x-auto h-auto p-1 gap-1 [scroll-snap-type:inline_proximity]"
        >
          <TabsTrigger
            value="doctors"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Stethoscope className="size-3.5" />
            <span>Doctors & Appointments</span>
            <Badge variant="soft" className="text-[10px] px-1.5 py-0">
              {doctors.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="patients"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Lock className="size-3.5" />
            <span>Patients & PHI Vault</span>
            <Badge variant="info" className="text-[10px] px-1.5 py-0">
              {patients.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="beds"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <BedDouble className="size-3.5" />
            <span>Ward Bed Map</span>
            <Badge variant={overview.occupiedBeds > 0 ? "warning" : "success"} className="text-[10px] px-1.5 py-0">
              {beds.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="pharmacy"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Pill className="size-3.5" />
            <span>Pharmacy FEFO</span>
            <Badge variant={overview.expiredPharmacyBatches > 0 ? "warning" : "secondary"} className="text-[10px] px-1.5 py-0">
              {medicineBatches.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="labs"
            onClick={(e) => scrollTabIntoView(e.currentTarget)}
            className="shrink-0 gap-1.5 rounded-lg border-b-2 border-transparent [scroll-snap-align:start] data-[state=active]:border-b-2 data-[state=active]:border-primary"
          >
            <Droplets className="size-3.5" />
            <span>Lab & Blood Bank</span>
            <Badge variant="purple" className="text-[10px] px-1.5 py-0">
              {labOrders.length + bloodUnits.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 1: DOCTORS & APPOINTMENTS
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="doctors" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Stethoscope className="size-4 text-primary" />
                  Credentialed Medical Staff (HRMS-Anchored)
                </CardTitle>
                <CardDescription>
                  Doctors bind directly to Master HRMS employee IDs. Appointments are automatically blocked (HTTP 422) when a medical license has expired.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setDoctorFormError(null);
                    setDoctorDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Register Doctor
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setApptGuardError(null);
                    setApptDialogOpen(true);
                  }}
                >
                  <CalendarClock className="size-3.5" /> Book Outpatient Visit
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Registered doctors directory"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Doctor
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        HRMS Employee ID
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Specialization
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Medical License & Expiry
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Consult Fee
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {doctorsLoading ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading credentialed doctors...
                        </td>
                      </tr>
                    ) : doctors.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No doctors registered yet" description="Click Register Doctor to link an HRMS employee with a medical license." className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      doctors.map((doc) => (
                        <tr key={doc.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-medium text-foreground">
                            <div>Dr. {doc.name}</div>
                            {doc.department && (
                              <div className="text-xs text-muted-foreground font-normal">{doc.department}</div>
                            )}
                          </th>
                          <td className="p-3 font-mono text-xs text-muted-foreground">{doc.employeeId}</td>
                          <td className="p-3">{doc.specialization}</td>
                          <td className="p-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs">{doc.licenseNumber}</span>
                              {doc.licenseStatus === "active" && (
                                <Badge variant="success">Active</Badge>
                              )}
                              {doc.licenseStatus === "expiring_soon" && (
                                <Badge variant="warning">Expiring Soon</Badge>
                              )}
                              {doc.licenseStatus === "expired" && (
                                <Badge variant="destructive">Expired</Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              Expires {formatDate(doc.licenseExpiresAt)}
                            </div>
                          </td>
                          <td className="p-3 text-right font-semibold tabular-nums">
                            {formatCurrency(doc.consultationFee)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarClock className="size-4 text-primary" />
                Outpatient Appointments Schedule
              </CardTitle>
              <CardDescription>
                Active outpatient consultations linked to verified medical licenses and unified encounter billing.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Outpatient appointments table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Appointment #
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Patient
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Physician
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Scheduled At
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Status
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Fee
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {appointmentsLoading ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading appointments...
                        </td>
                      </tr>
                    ) : appointments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No appointments scheduled yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      appointments.map((apt) => (
                        <tr key={apt.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-mono text-xs font-semibold text-primary">
                            {apt.appointmentNumber}
                          </th>
                          <td className="p-3">
                            <div className="font-medium">{apt.patientName}</div>
                            <div className="text-xs font-mono text-muted-foreground">{apt.patientNumber}</div>
                          </td>
                          <td className="p-3">
                            <div>Dr. {apt.doctorName}</div>
                            <div className="text-xs font-mono text-muted-foreground">{apt.doctorLicenseNumber}</div>
                          </td>
                          <td className="p-3 whitespace-nowrap text-xs">{formatDateTime(apt.scheduledAt)}</td>
                          <td className="p-3">
                            <Badge
                              variant={
                                apt.status === "completed"
                                  ? "success"
                                  : apt.status === "cancelled"
                                    ? "destructive"
                                    : "info"
                              }
                            >
                              {apt.status}
                            </Badge>
                          </td>
                          <td className="p-3 text-right font-semibold tabular-nums">
                            {formatCurrency(apt.consultationFee)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 2: PATIENTS & PHI VAULT
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="patients" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="size-4 text-primary" />
                  Patient Registry & Vault-Encrypted PHI
                </CardTitle>
                <CardDescription>
                  Clinical notes, diagnoses, allergies, and medications are stored as tenant-bound AES-256-GCM envelopes. Every decryption appends an immutable HIPAA audit log entry.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => {
                  setPatientFormError(null);
                  setPatientDialogOpen(true);
                }}
              >
                <Plus className="size-3.5" /> Register Patient
              </Button>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Patient registry table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Patient #
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Full Name
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Blood Group
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Primary Physician
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        PHI Vault
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Clinical Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {patientsLoading ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading patients...
                        </td>
                      </tr>
                    ) : patients.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No patients registered yet" description="Click Register Patient to create an encrypted clinical chart." className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      patients.map((pat) => (
                        <tr key={pat.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-mono text-xs font-semibold text-primary">
                            {pat.patientNumber}
                          </th>
                          <td className="p-3">
                            <div className="font-medium text-foreground">{pat.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {[pat.gender, pat.phone].filter(Boolean).join(" · ") || "No contact info"}
                            </div>
                          </td>
                          <td className="p-3">
                            <Badge variant="outline" className="font-mono font-bold border-rose-500/30 text-rose-600 dark:text-rose-400 bg-rose-500/5">
                              {pat.bloodGroup}
                            </Badge>
                          </td>
                          <td className="p-3 text-sm">
                            {pat.primaryDoctorName ? `Dr. ${pat.primaryDoctorName}` : "Unassigned"}
                          </td>
                          <td className="p-3">
                            <Badge variant={pat.hasEncryptedPhi ? "success" : "secondary"} className="gap-1">
                              <Lock className="size-3" />
                              {pat.hasEncryptedPhi ? "AES-256-GCM Sealed" : "Empty Chart"}
                            </Badge>
                          </td>
                          <td className="p-3 text-right">
                            <div className="inline-flex items-center justify-end gap-2 flex-wrap">
                              <Button
                                type="button"
                                size="xs"
                                variant="soft"
                                onClick={() => {
                                  setPhiTargetPatient(pat);
                                  setDecryptedPhi(null);
                                  setPhiError(null);
                                  setPhiReason("Authorized clinical chart review");
                                }}
                              >
                                <Lock className="size-3" /> PHI Vault
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  setBillTargetPatient(pat);
                                  setEncounterBill(null);
                                  setBillError(null);
                                  generateBillMutation.mutate({
                                    patientId: pat.id,
                                    taxRatePercent: billTaxRate,
                                    currency: billCurrency,
                                  });
                                }}
                              >
                                <Receipt className="size-3" /> Encounter Bill
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-emerald-600" />
                Immutable HIPAA PHI Access Audit Log
              </CardTitle>
              <CardDescription>
                Append-only cryptographic access ledger capturing every PHI creation and decryption event with tenant AAD namespace.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="HIPAA PHI audit log table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Timestamp
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Action
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Patient #
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Actor ID
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Reason & AAD Scope
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {phiAuditLoading ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading HIPAA audit trail...
                        </td>
                      </tr>
                    ) : phiAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No PHI access events logged yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      [...phiAuditLogs].reverse().map((entry) => (
                        <tr key={entry.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left text-xs whitespace-nowrap font-normal">
                            {formatDateTime(entry.timestamp)}
                          </th>
                          <td className="p-3">
                            <Badge variant={entry.action === "PHI_READ" ? "warning" : "info"}>
                              {entry.action}
                            </Badge>
                          </td>
                          <td className="p-3 font-mono text-xs font-semibold">{entry.patientNumber}</td>
                          <td className="p-3 font-mono text-xs text-muted-foreground">{entry.actorId}</td>
                          <td className="p-3">
                            <div className="text-xs text-foreground">{entry.reason}</div>
                            <div className="text-[11px] font-mono text-muted-foreground">{entry.aadNamespace}</div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 3: WARD BED MAP
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="beds" className="space-y-6">
          {lastDischargedSummary && (
            <Alert
              variant="ghost-success"
              icon={<Receipt className="size-4" />}
              onDismiss={() => setLastDischargedSummary(null)}
            >
              <AlertTitle>
                Inpatient Discharge Complete — {lastDischargedSummary.patientName} ({lastDischargedSummary.bedCode})
              </AlertTitle>
              <AlertDescription>
                Itemized Bed Charge: {lastDischargedSummary.billableDays || 1} billable day(s) at{" "}
                {formatCurrency(lastDischargedSummary.dailyRate)}/day ={" "}
                <strong className="font-semibold">
                  {formatCurrency(lastDischargedSummary.totalBedCharge)}
                </strong>
                . Bed has transitioned to Cleaning and must be marked sanitized before re-admission.
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BedDouble className="size-4 text-primary" />
                  Inpatient Ward Bed Status Map
                </CardTitle>
                <CardDescription>
                  Strict bed occupancy state machine preventing double-admissions (HTTP 409) and enforcing mandatory post-discharge cleaning.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBedFormError(null);
                    setBedDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Add Ward Bed
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setAdmitError(null);
                    setAdmitDialogOpen(true);
                  }}
                >
                  <Building2 className="size-3.5" /> Admit Patient
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Status filter legend */}
              <div className="flex items-center gap-2 flex-wrap">
                {[
                  { key: "all", label: `All (${beds.length})` },
                  { key: "available", label: `Available (${beds.filter((b) => b.status === "available").length})` },
                  { key: "occupied", label: `Occupied (${beds.filter((b) => b.status === "occupied").length})` },
                  { key: "cleaning", label: `Cleaning (${beds.filter((b) => b.status === "cleaning").length})` },
                  { key: "maintenance", label: `Maintenance (${beds.filter((b) => b.status === "maintenance").length})` },
                  { key: "isolation", label: `Isolation (${beds.filter((b) => b.isIsolation).length})` },
                ].map((opt) => (
                  <Button
                    key={opt.key}
                    type="button"
                    size="xs"
                    variant={bedFilter === opt.key ? "primary" : "outline"}
                    onClick={() => setBedFilter(opt.key)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>

              {bedsLoading ? (
                <div className="py-10 text-center text-muted-foreground">
                  <Loader2 className="size-5 animate-spin inline mr-2" />
                  Loading ward bed map...
                </div>
              ) : filteredBeds.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground border border-dashed border-border rounded-xl">
                  No ward beds match the selected filter. Click Add Ward Bed to configure inpatient rooms.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredBeds.map((bed) => {
                    const style = BED_CARD_STYLES[bed.status] || BED_CARD_STYLES.available;
                    const activeAssign = activeAssignmentsByBedId.get(bed.id);
                    return (
                      <div
                        key={bed.id}
                        className={`rounded-xl border p-4 transition-all space-y-3 ${style.cardClass}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-sm font-bold text-foreground">
                                {bed.bedCode}
                              </span>
                              <Badge variant={style.badgeVariant}>{style.label}</Badge>
                              {bed.isIsolation && <Badge variant="purple">Isolation</Badge>}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              {bed.wardName} · {bed.bedType}
                              {bed.floor ? ` · Floor ${bed.floor}` : ""}
                            </p>
                          </div>
                          <span className="text-xs font-semibold tabular-nums text-foreground">
                            {formatCurrency(bed.dailyRate)}/day
                          </span>
                        </div>

                        {bed.status === "occupied" && (
                          <div className="rounded-lg bg-background/80 border border-border/70 p-2.5 text-xs space-y-1">
                            <div className="font-semibold text-foreground">
                              {bed.currentPatientName || activeAssign?.patientName || "Occupied"}
                            </div>
                            {activeAssign && (
                              <div className="text-muted-foreground">
                                Admitted {formatDateTime(activeAssign.admittedAt)}
                              </div>
                            )}
                          </div>
                        )}

                        {bed.status === "cleaning" && (
                          <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-2.5 text-xs text-amber-700 dark:text-amber-300">
                            Sanitization required before next inpatient admission.
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-muted-foreground">
                            {bed.lastCleanedAt ? `Cleaned ${formatDate(bed.lastCleanedAt)}` : "Not yet cleaned"}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {bed.status === "available" && (
                              <Button
                                type="button"
                                size="xs"
                                variant="primary"
                                onClick={() => {
                                  setAdmitBedId(bed.id);
                                  setAdmitError(null);
                                  setAdmitDialogOpen(true);
                                }}
                              >
                                Admit
                              </Button>
                            )}
                            {bed.status === "occupied" && activeAssign && (
                              <Button
                                type="button"
                                size="xs"
                                variant="destructive"
                                onClick={() => {
                                  setDischargeTarget(activeAssign);
                                  setDischargeNotes("");
                                }}
                              >
                                <LogOut className="size-3" /> Discharge
                              </Button>
                            )}
                            {(bed.status === "cleaning" || bed.status === "maintenance") && (
                              <Button
                                type="button"
                                size="xs"
                                variant="success"
                                disabled={cleanBedMutation.isPending}
                                onClick={() => cleanBedMutation.mutate(bed.id)}
                              >
                                <Sparkles className="size-3" /> Mark Cleaned
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Inpatient Admissions & Discharge Ledger */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardList className="size-4 text-primary" />
                Inpatient Bed Assignments & Discharge Charges
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Inpatient bed assignments table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Bed / Ward
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Patient
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Admitted / Discharged
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Status
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Billable Days & Charge
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {bedAssignments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No inpatient admissions recorded yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      [...bedAssignments].reverse().map((asgn) => (
                        <tr key={asgn.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-medium">
                            <span className="font-mono text-xs font-semibold">{asgn.bedCode}</span>
                            <div className="text-xs text-muted-foreground font-normal">{asgn.wardName}</div>
                          </th>
                          <td className="p-3">
                            <div>{asgn.patientName}</div>
                            <div className="text-xs font-mono text-muted-foreground">{asgn.patientNumber}</div>
                          </td>
                          <td className="p-3 text-xs">
                            <div>In: {formatDateTime(asgn.admittedAt)}</div>
                            {asgn.dischargedAt && (
                              <div className="text-muted-foreground">Out: {formatDateTime(asgn.dischargedAt)}</div>
                            )}
                          </td>
                          <td className="p-3">
                            <Badge variant={asgn.status === "admitted" ? "warning" : "success"}>
                              {asgn.status}
                            </Badge>
                          </td>
                          <td className="p-3 text-right tabular-nums">
                            {asgn.status === "discharged" ? (
                              <div>
                                <div className="font-semibold">{formatCurrency(asgn.totalBedCharge)}</div>
                                <div className="text-xs text-muted-foreground">
                                  {asgn.billableDays || 1}d x {formatCurrency(asgn.dailyRate)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {formatCurrency(asgn.dailyRate)}/day (active)
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 4: PHARMACY FEFO
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="pharmacy" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Pill className="size-4 text-primary" />
                  Pharmacy Batch Inventory (FEFO Expiry Control)
                </CardTitle>
                <CardDescription>
                  Batches are ordered by earliest expiry per SKU. Dispensing strictly follows First-Expired, First-Out and blocks expired lots (HTTP 422).
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBatchFormError(null);
                    setBatchDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Add Medicine Batch
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setDispenseError(null);
                    setLastDispensation(null);
                    setDispenseDialogOpen(true);
                  }}
                >
                  <Activity className="size-3.5" /> Dispense Medicine (FEFO)
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Pharmacy medicine batches table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Medicine & SKU
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Batch #
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Expiry Status
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Stock Remaining
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Unit Price
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {pharmacyLoading ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading pharmacy batches...
                        </td>
                      </tr>
                    ) : medicineBatches.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No medicine batches stocked yet" description="Click Add Medicine Batch to initialize FEFO pharmacy inventory." className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      medicineBatches.map((batch) => (
                        <tr key={batch.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-medium">
                            <div className="flex items-center gap-2">
                              <span>{batch.medicineName}</span>
                              {batch.requiresPrescription && (
                                <Badge variant="soft" className="text-[10px]">Rx</Badge>
                              )}
                            </div>
                            <div className="text-xs font-mono text-muted-foreground font-normal">
                              {batch.sku}
                              {batch.dosageUnit ? ` · ${batch.dosageUnit}` : ""}
                            </div>
                          </th>
                          <td className="p-3 font-mono text-xs font-semibold">{batch.batchNumber}</td>
                          <td className="p-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge variant={batch.isExpired ? "destructive" : "success"}>
                                {batch.isExpired ? "Expired (Blocked)" : "Valid FEFO"}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                {formatDate(batch.expiresAt)}
                              </span>
                            </div>
                          </td>
                          <td className="p-3 text-right font-mono tabular-nums">
                            {batch.quantityRemaining} / {batch.initialQuantity}
                          </td>
                          <td className="p-3 text-right font-semibold tabular-nums">
                            {formatCurrency(batch.unitPrice)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="size-4 text-primary" />
                Recent FEFO Dispensations
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Pharmacy dispensations ledger"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Dispensed At
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Patient
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Medicine & Qty
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        FEFO Selected Batches
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Total Charge
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {dispensations.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground"><EmptyState compact title="No medicines dispensed yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      [...dispensations].reverse().map((disp) => (
                        <tr key={disp.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left text-xs whitespace-nowrap font-normal">
                            {formatDateTime(disp.dispensedAt)}
                          </th>
                          <td className="p-3">
                            <div className="font-medium">{disp.patientName}</div>
                            <div className="text-xs font-mono text-muted-foreground">{disp.patientNumber}</div>
                          </td>
                          <td className="p-3">
                            <div>
                              {disp.medicineName} <span className="font-mono text-xs text-muted-foreground">({disp.sku})</span>
                            </div>
                            <div className="text-xs text-muted-foreground">Qty: {disp.quantityDispensed}</div>
                          </td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-1">
                              {(disp.dispensedBatchNumbers || []).map((bn) => (
                                <Badge key={bn} variant="soft" className="font-mono text-[11px]">
                                  {bn}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          <td className="p-3 text-right font-semibold tabular-nums">
                            {formatCurrency(disp.totalCharge)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════════════════════════════════════════════════════════════════
            TAB 5: LAB & BLOOD BANK
           ═══════════════════════════════════════════════════════════════════ */}
        <TabsContent value="labs" className="space-y-6">
          {/* Lab & Radiology Orders */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FlaskConical className="size-4 text-primary" />
                  Medical Lab & Radiology Orders
                </CardTitle>
                <CardDescription>
                  Strict clinical progression: Requested -&gt; Sample Collected -&gt; In Progress -&gt; Completed. Completed orders flow automatically into Encounter Billing.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => {
                  setLabFormError(null);
                  setLabDialogOpen(true);
                }}
              >
                <Plus className="size-3.5" /> Order Diagnostic Test
              </Button>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Lab and radiology orders table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Order #
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Patient
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Test & Modality
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Stage
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Cost
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-right font-semibold border-b border-border/80">
                        Workflow
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {labsLoading ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading diagnostic orders...
                        </td>
                      </tr>
                    ) : labOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No lab or radiology orders placed yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      labOrders.map((order) => {
                        const nextStage = getNextLabStatus(order.status);
                        return (
                          <tr key={order.id} className="hover:bg-muted/40 transition-colors">
                            <th scope="row" className="p-3 text-left font-mono text-xs font-semibold text-primary">
                              {order.orderNumber}
                            </th>
                            <td className="p-3">
                              <div className="font-medium">{order.patientName}</div>
                              <div className="text-xs font-mono text-muted-foreground">{order.patientNumber}</div>
                            </td>
                            <td className="p-3">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium">{order.testName}</span>
                                <Badge variant={order.modality === "radiology" ? "purple" : "info"}>
                                  {order.modality}
                                </Badge>
                              </div>
                              {order.resultSummary && (
                                <div className="text-xs text-muted-foreground mt-0.5">
                                  Result: {order.resultSummary}
                                </div>
                              )}
                            </td>
                            <td className="p-3">
                              <Badge
                                variant={
                                  order.status === "completed"
                                    ? "success"
                                    : order.status === "in_progress"
                                      ? "warning"
                                      : "secondary"
                                }
                              >
                                {formatLabStatusLabel(order.status)}
                              </Badge>
                            </td>
                            <td className="p-3 text-right font-semibold tabular-nums">
                              {formatCurrency(order.cost)}
                            </td>
                            <td className="p-3 text-right">
                              {nextStage ? (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant={nextStage === "completed" ? "success" : "soft"}
                                  disabled={advanceLabMutation.isPending}
                                  onClick={() => {
                                    if (nextStage === "completed") {
                                      setCompleteLabTarget(order);
                                      setCompleteLabSummary(order.resultSummary || "");
                                    } else {
                                      advanceLabMutation.mutate({
                                        orderId: order.id,
                                        status: nextStage,
                                      });
                                    }
                                  }}
                                >
                                  <ArrowRight className="size-3" />
                                  {formatLabStatusLabel(nextStage)}
                                </Button>
                              ) : (
                                <Badge variant="success" className="gap-1">
                                  <CheckCircle2 className="size-3" /> Finalized
                                </Badge>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Blood Bank Inventory & Transfusion */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Droplets className="size-4 text-rose-600" />
                  Blood Bank Inventory & ABO/Rh Transfusion Guard
                </CardTitle>
                <CardDescription>
                  Every transfusion enforces clinical Red Blood Cell ABO/Rh donor-recipient compatibility and bag expiry validation (HTTP 422 on mismatch or expiry).
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBloodFormError(null);
                    setBloodUnitDialogOpen(true);
                  }}
                >
                  <Plus className="size-3.5" /> Register Blood Unit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setTransfuseError(null);
                    setTransfuseDialogOpen(true);
                  }}
                >
                  <ShieldAlert className="size-3.5" /> Execute Transfusion
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div
                tabIndex={0}
                role="region"
                aria-label="Blood bank inventory table"
                className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                    <tr>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Bag #
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Blood Group
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Component & Volume
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Expiry
                      </th>
                      <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3 text-left font-semibold border-b border-border/80">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {bloodLoading ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground">
                          <Loader2 className="size-4 animate-spin inline mr-2" />
                          Loading blood bank inventory...
                        </td>
                      </tr>
                    ) : bloodUnits.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-muted-foreground"><EmptyState compact title="No blood bank bags registered yet." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      bloodUnits.map((unit) => (
                        <tr key={unit.id} className="hover:bg-muted/40 transition-colors">
                          <th scope="row" className="p-3 text-left font-mono text-xs font-semibold">
                            {unit.bagNumber}
                          </th>
                          <td className="p-3">
                            <Badge variant="outline" className="font-mono font-bold border-rose-500/35 text-rose-600 dark:text-rose-400 bg-rose-500/5">
                              {unit.bloodGroup}
                            </Badge>
                          </td>
                          <td className="p-3 text-xs">
                            <div>{formatComponentLabel(unit.componentType)}</div>
                            <div className="text-muted-foreground">{unit.volumeMl} mL</div>
                          </td>
                          <td className="p-3 text-xs">
                            <span className={unit.isExpired ? "text-rose-600 font-semibold" : "text-foreground"}>
                              {formatDate(unit.expiresAt)}
                            </span>
                            {unit.isExpired && (
                              <Badge variant="destructive" className="ml-2 text-[10px]">
                                Expired
                              </Badge>
                            )}
                          </td>
                          <td className="p-3">
                            {unit.status === "available" ? (
                              <Badge variant={unit.isExpired ? "destructive" : "success"}>
                                {unit.isExpired ? "Expired" : "Available"}
                              </Badge>
                            ) : unit.status === "transfused" ? (
                              <div className="flex items-center gap-2 flex-wrap">
                                <Badge variant="info">Transfused</Badge>
                                <span className="text-xs font-mono text-muted-foreground">
                                  {unit.transfusedToPatientNumber}
                                </span>
                              </div>
                            ) : (
                              <Badge variant="secondary">{unit.status}</Badge>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ═══════════════════════════════════════════════════════════════════════
          DIALOGS (Every DialogContent enforces overscroll-contain)
         ═══════════════════════════════════════════════════════════════════════ */}

      {/* 1. Register Doctor Dialog */}
      <Dialog open={doctorDialogOpen} onOpenChange={setDoctorDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Register HRMS-Bound Doctor</DialogTitle>
            <DialogDescription>
              Bind an existing Master HRMS employee ID to a medical license and consultation fee schedule.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              registerDoctorMutation.mutate();
            }}
          >
            {doctorFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Registration Failed</AlertTitle>
                <AlertDescription>{doctorFormError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="doc-emp-id">HRMS Employee ID *</Label>
                <Input
                  id="doc-emp-id"
                  required
                  placeholder="EMP-1001"
                  value={docEmployeeId}
                  onChange={(e) => setDocEmployeeId(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-name">Doctor Full Name *</Label>
                <Input
                  id="doc-name"
                  required
                  placeholder="Amina Patel"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-spec">Specialization *</Label>
                <Input
                  id="doc-spec"
                  required
                  placeholder="Cardiology"
                  value={docSpecialization}
                  onChange={(e) => setDocSpecialization(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-dept">Department</Label>
                <Input
                  id="doc-dept"
                  placeholder="Internal Medicine"
                  value={docDepartment}
                  onChange={(e) => setDocDepartment(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-lic">Medical License # *</Label>
                <Input
                  id="doc-lic"
                  required
                  placeholder="MED-2026-9910"
                  value={docLicenseNumber}
                  onChange={(e) => setDocLicenseNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-exp">License Expiry Date *</Label>
                <DatePickerInput
                  id="doc-exp"
                  required
                  value={docLicenseExpiresAt}
                  onChange={(e) => setDocLicenseExpiresAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-fee">Consultation Fee *</Label>
                <Input
                  id="doc-fee"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={docConsultationFee}
                  onChange={(e) => setDocConsultationFee(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-phone">Contact Phone</Label>
                <Input
                  id="doc-phone"
                  placeholder="+1-555-0140"
                  value={docPhone}
                  onChange={(e) => setDocPhone(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-email">Clinical Email</Label>
              <Input
                id="doc-email"
                type="email"
                placeholder="dr.patel@hospital.org"
                value={docEmail}
                onChange={(e) => setDocEmail(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDoctorDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={registerDoctorMutation.isPending}>
                {registerDoctorMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Save Doctor Profile
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 2. Schedule Appointment Dialog */}
      <Dialog open={apptDialogOpen} onOpenChange={setApptDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Schedule Outpatient Appointment</DialogTitle>
            <DialogDescription>
              Verifies medical license compliance automatically; expired physician credentials trigger an HTTP 422 clinical block.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              scheduleApptMutation.mutate();
            }}
          >
            {apptGuardError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>
                  {apptGuardError.code === "LICENSE_EXPIRED"
                    ? "License Expiry Compliance Block (HTTP 422)"
                    : "Unable to Schedule Appointment"}
                </AlertTitle>
                <AlertDescription>{apptGuardError.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label>Patient *</Label>
              <Select value={apptPatientId} onValueChange={setApptPatientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select registered patient" />
                </SelectTrigger>
                <SelectContent>
                  {patients.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.patientNumber} — {p.name} ({p.bloodGroup})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Attending Doctor *</Label>
              <Select value={apptDoctorId} onValueChange={setApptDoctorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select physician" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__primary__">Use Patient Primary Doctor</SelectItem>
                  {doctors.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      Dr. {d.name} ({d.specialization}) — {d.licenseStatus === "expired" ? "EXPIRED LICENSE" : formatCurrency(d.consultationFee)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="appt-time">Appointment Date & Time *</Label>
              <Input
                id="appt-time"
                type="datetime-local"
                required
                value={apptScheduledAt}
                onChange={(e) => setApptScheduledAt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="appt-notes">Clinical Visit Notes</Label>
              <Textarea
                id="appt-notes"
                rows={2}
                placeholder="Reason for visit or chief complaint..."
                value={apptNotes}
                onChange={(e) => setApptNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setApptDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={scheduleApptMutation.isPending || !apptPatientId}
              >
                {scheduleApptMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Confirm Appointment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 3. Register Patient Dialog */}
      <Dialog open={patientDialogOpen} onOpenChange={setPatientDialogOpen}>
        <DialogContent className="max-w-xl overscroll-contain">
          <DialogHeader>
            <DialogTitle>Register Patient & Encrypt PHI</DialogTitle>
            <DialogDescription>
              Sensitive clinical notes, diagnosis, allergies, and medications are encrypted via AES-256-GCM before storage.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              registerPatientMutation.mutate();
            }}
          >
            {patientFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Registration Failed</AlertTitle>
                <AlertDescription>{patientFormError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pat-name">Patient Name *</Label>
                <Input
                  id="pat-name"
                  required
                  placeholder="Jordan Rivera"
                  value={patName}
                  onChange={(e) => setPatName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Blood Group *</Label>
                <Select value={patBloodGroup} onValueChange={(v) => setPatBloodGroup(v as BloodGroup)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BLOOD_GROUPS.map((bg) => (
                      <SelectItem key={bg} value={bg}>
                        {bg}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Primary Physician</Label>
                <Select value={patPrimaryDoctorId} onValueChange={setPatPrimaryDoctorId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Optional primary doctor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Unassigned</SelectItem>
                    {doctors.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        Dr. {d.name} ({d.specialization})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Gender</Label>
                <Select value={patGender} onValueChange={setPatGender}>
                  <SelectTrigger>
                    <SelectValue placeholder="Optional" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Unspecified</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Non-binary">Non-binary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-dob">Date of Birth</Label>
                <DatePickerInput id="pat-dob" value={patDob} onChange={(e) => setPatDob(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-phone">Phone</Label>
                <Input
                  id="pat-phone"
                  placeholder="+1-555-0199"
                  value={patPhone}
                  onChange={(e) => setPatPhone(e.target.value)}
                />
              </div>
            </div>
            <div className="border-t border-border/70 pt-3 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Lock className="size-3.5" /> Vault-Encrypted PHI Fields
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-diag">Primary Diagnosis</Label>
                <Input
                  id="pat-diag"
                  placeholder="Hypertension stage 1"
                  value={patDiagnosis}
                  onChange={(e) => setPatDiagnosis(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pat-allergies">Allergies (comma-separated)</Label>
                  <Input
                    id="pat-allergies"
                    placeholder="Penicillin, Latex"
                    value={patAllergies}
                    onChange={(e) => setPatAllergies(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pat-meds">Current Medications (comma-separated)</Label>
                  <Input
                    id="pat-meds"
                    placeholder="Lisinopril 10mg"
                    value={patMedications}
                    onChange={(e) => setPatMedications(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-notes">Clinical Notes</Label>
                <Textarea
                  id="pat-notes"
                  rows={3}
                  placeholder="Confidential clinical observations encrypted at rest..."
                  value={patClinicalNotes}
                  onChange={(e) => setPatClinicalNotes(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPatientDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={registerPatientMutation.isPending}>
                {registerPatientMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Encrypt & Register Patient
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 4. PHI Vault Decryption Dialog */}
      <Dialog
        open={Boolean(phiTargetPatient)}
        onOpenChange={(open) => {
          if (!open) {
            setPhiTargetPatient(null);
            setDecryptedPhi(null);
            setPhiError(null);
          }
        }}
      >
        <DialogContent className="max-w-xl overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="size-4 text-primary" />
              Patient PHI Vault — {phiTargetPatient?.name} ({phiTargetPatient?.patientNumber})
            </DialogTitle>
            <DialogDescription>
              Decrypting Protected Health Information binds to tenant AAD and records an immutable HIPAA PHI_READ audit entry.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {phiError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>Decryption Error</AlertTitle>
                <AlertDescription>{phiError}</AlertDescription>
              </Alert>
            )}

            {!decryptedPhi ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="phi-reason">Clinical Access Justification (Logged to HIPAA Audit)</Label>
                  <Input
                    id="phi-reason"
                    value={phiReason}
                    onChange={(e) => setPhiReason(e.target.value)}
                    placeholder="Authorized treatment or discharge review"
                  />
                </div>
                <Button
                  type="button"
                  variant="primary"
                  className="w-full"
                  disabled={decryptPhiMutation.isPending || !phiTargetPatient}
                  onClick={() => {
                    if (phiTargetPatient) {
                      decryptPhiMutation.mutate({
                        patientId: phiTargetPatient.id,
                        reason: phiReason,
                      });
                    }
                  }}
                >
                  {decryptPhiMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-4" />
                  )}
                  Decrypt PHI Vault & Record Audit Entry
                </Button>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <Badge variant="success" className="gap-1">
                    <ShieldCheck className="size-3" /> Decrypted (no-store)
                  </Badge>
                  <span className="text-[11px] font-mono text-muted-foreground">
                    Audit ID: {decryptedPhi.auditLogId}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Diagnosis
                  </div>
                  <p className="mt-0.5 text-foreground">{decryptedPhi.diagnosis || "None recorded"}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Allergies
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {decryptedPhi.allergies.length > 0 ? (
                        decryptedPhi.allergies.map((a) => (
                          <Badge key={a} variant="warning">
                            {a}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">No known allergies</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Medications
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {decryptedPhi.medications.length > 0 ? (
                        decryptedPhi.medications.map((m) => (
                          <Badge key={m} variant="info">
                            {m}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">None listed</span>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Clinical Notes
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap text-foreground">
                    {decryptedPhi.clinicalNotes || "No clinical notes recorded."}
                  </p>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPhiTargetPatient(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. Unified Encounter Bill Dialog */}
      <Dialog
        open={Boolean(billTargetPatient)}
        onOpenChange={(open) => {
          if (!open) {
            setBillTargetPatient(null);
            setEncounterBill(null);
            setBillError(null);
          }
        }}
      >
        <DialogContent className="max-w-2xl overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="size-4 text-primary" />
              Unified Encounter Bill — {billTargetPatient?.name}
            </DialogTitle>
            <DialogDescription>
              Aggregates unbilled outpatient consultations, discharged bed charges, completed lab/radiology orders, and pharmacy dispensations using exact Decimal.js precision.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-end gap-3 flex-wrap">
              <div className="space-y-1 w-32">
                <Label htmlFor="bill-tax">Tax Rate (%)</Label>
                <Input
                  id="bill-tax"
                  type="number"
                  min="0"
                  step="0.5"
                  value={billTaxRate}
                  onChange={(e) => setBillTaxRate(e.target.value)}
                />
              </div>
              <div className="space-y-1 w-32">
                <Label htmlFor="bill-curr">Currency</Label>
                <Select value={billCurrency} onValueChange={setBillCurrency}>
                  <SelectTrigger id="bill-curr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="USD">USD</SelectItem>
                    <SelectItem value="INR">INR</SelectItem>
                    <SelectItem value="EUR">EUR</SelectItem>
                    <SelectItem value="GBP">GBP</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={generateBillMutation.isPending || !billTargetPatient}
                onClick={() => {
                  if (billTargetPatient) {
                    generateBillMutation.mutate({
                      patientId: billTargetPatient.id,
                      taxRatePercent: billTaxRate,
                      currency: billCurrency,
                    });
                  }
                }}
              >
                {generateBillMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Recalculate
              </Button>
            </div>

            {billError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Billing Calculation Error</AlertTitle>
                <AlertDescription>{billError}</AlertDescription>
              </Alert>
            )}

            {generateBillMutation.isPending && !encounterBill ? (
              <div className="py-8 text-center text-muted-foreground">
                <Loader2 className="size-5 animate-spin inline mr-2" />
                Aggregating encounter charges...
              </div>
            ) : encounterBill ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-lg border border-border/70 p-2.5">
                    <div className="text-muted-foreground">Consultations</div>
                    <div className="font-bold text-sm tabular-nums">
                      {formatCurrency(encounterBill.breakdown.consultation, encounterBill.currency)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/70 p-2.5">
                    <div className="text-muted-foreground">Inpatient Bed</div>
                    <div className="font-bold text-sm tabular-nums">
                      {formatCurrency(encounterBill.breakdown.inpatientBed, encounterBill.currency)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/70 p-2.5">
                    <div className="text-muted-foreground">Lab & Radiology</div>
                    <div className="font-bold text-sm tabular-nums">
                      {formatCurrency(encounterBill.breakdown.labAndRadiology, encounterBill.currency)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/70 p-2.5">
                    <div className="text-muted-foreground">Pharmacy</div>
                    <div className="font-bold text-sm tabular-nums">
                      {formatCurrency(encounterBill.breakdown.pharmacy, encounterBill.currency)}
                    </div>
                  </div>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Unified encounter bill line items"
                  className="overflow-x-auto border border-border/80 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <table className="w-full text-xs border-separate border-spacing-0">
                    <thead className="sticky top-0 z-10 bg-muted/85 backdrop-blur-xs">
                      <tr>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-left font-semibold border-b border-border/80">
                          Description
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80">
                          Qty
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80">
                          Unit Price
                        </th>
                        <th scope="col" className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-2.5 text-right font-semibold border-b border-border/80">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {encounterBill.lineItems.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-4 text-center text-muted-foreground"><EmptyState compact title="No unbilled clinical items found for this patient." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                        </tr>
                      ) : (
                        encounterBill.lineItems.map((item) => (
                          <tr key={item.id} className="hover:bg-muted/40 transition-colors">
                            <th scope="row" className="p-2.5 text-left font-normal text-foreground">
                              {item.description}
                            </th>
                            <td className="p-2.5 text-right tabular-nums">{item.quantity}</td>
                            <td className="p-2.5 text-right tabular-nums">
                              {formatCurrency(item.unitPrice, encounterBill.currency)}
                            </td>
                            <td className="p-2.5 text-right font-semibold tabular-nums">
                              {formatCurrency(item.amount, encounterBill.currency)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-lg bg-muted/40 border border-border/70 p-3 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Bill Reference</span>
                    <span className="font-mono font-semibold">{encounterBill.billNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span className="tabular-nums">{formatCurrency(encounterBill.subtotal, encounterBill.currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Tax ({encounterBill.taxRatePercent}%)</span>
                    <span className="tabular-nums">{formatCurrency(encounterBill.taxAmount, encounterBill.currency)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-base border-t border-border/70 pt-2 mt-1">
                    <span>Grand Total</span>
                    <span className="text-primary tabular-nums">
                      {formatCurrency(encounterBill.totalAmount, encounterBill.currency)}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setBillTargetPatient(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 6. Register Ward Bed Dialog */}
      <Dialog open={bedDialogOpen} onOpenChange={setBedDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Register Inpatient Ward Bed</DialogTitle>
            <DialogDescription>
              Configure a hospital bed with daily inpatient rate, ward assignment, and isolation capability.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              registerBedMutation.mutate();
            }}
          >
            {bedFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Unable to Add Bed</AlertTitle>
                <AlertDescription>{bedFormError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bed-code">Bed Code *</Label>
                <Input
                  id="bed-code"
                  required
                  placeholder="ICU-01"
                  value={newBedCode}
                  onChange={(e) => setNewBedCode(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bed-ward">Ward Name *</Label>
                <Input
                  id="bed-ward"
                  required
                  placeholder="Intensive Care Unit"
                  value={newWardName}
                  onChange={(e) => setNewWardName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bed-type">Bed Type *</Label>
                <Input
                  id="bed-type"
                  required
                  placeholder="ICU / General / Private"
                  value={newBedType}
                  onChange={(e) => setNewBedType(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bed-rate">Daily Rate *</Label>
                <Input
                  id="bed-rate"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newBedRate}
                  onChange={(e) => setNewBedRate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bed-floor">Floor</Label>
                <Input
                  id="bed-floor"
                  placeholder="3rd Floor"
                  value={newBedFloor}
                  onChange={(e) => setNewBedFloor(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Initial Status</Label>
                <Select
                  value={newBedStatus}
                  onValueChange={(v) => setNewBedStatus(v as "available" | "maintenance" | "reserved")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">Available</SelectItem>
                    <SelectItem value="reserved">Reserved</SelectItem>
                    <SelectItem value="maintenance">Maintenance</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/70 p-3">
              <div>
                <Label htmlFor="bed-isolation">Isolation Negative-Pressure Room</Label>
                <p className="text-xs text-muted-foreground">Marks this bed with an Isolation indicator on the ward map.</p>
              </div>
              <Switch id="bed-isolation" checked={newBedIsolation} onCheckedChange={setNewBedIsolation} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBedDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={registerBedMutation.isPending}>
                {registerBedMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Save Ward Bed
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 7. Admit Patient to Bed Dialog */}
      <Dialog open={admitDialogOpen} onOpenChange={setAdmitDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Admit Patient to Ward Bed</DialogTitle>
            <DialogDescription>
              Only beds in Available status may accept admissions. Occupied or Cleaning beds return HTTP 409.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              admitPatientMutation.mutate();
            }}
          >
            {admitError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>Admission Blocked</AlertTitle>
                <AlertDescription>{admitError}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label>Target Bed *</Label>
              <Select value={admitBedId} onValueChange={setAdmitBedId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select ward bed" />
                </SelectTrigger>
                <SelectContent>
                  {beds.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.bedCode} ({b.wardName}) — {b.status.toUpperCase()} ({formatCurrency(b.dailyRate)}/day)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Patient *</Label>
              <Select value={admitPatientId} onValueChange={setAdmitPatientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select patient" />
                </SelectTrigger>
                <SelectContent>
                  {patients.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.patientNumber} — {p.name} ({p.bloodGroup})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admit-notes">Admission Notes</Label>
              <Textarea
                id="admit-notes"
                rows={2}
                placeholder="Admitting observations..."
                value={admitNotes}
                onChange={(e) => setAdmitNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdmitDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={admitPatientMutation.isPending || !admitBedId || !admitPatientId}
              >
                {admitPatientMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Admit Patient
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 8. Discharge Patient Dialog */}
      <Dialog open={Boolean(dischargeTarget)} onOpenChange={(open) => !open && setDischargeTarget(null)}>
        <DialogContent className="max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle>Discharge Inpatient — {dischargeTarget?.bedCode}</DialogTitle>
            <DialogDescription>
              Calculates Decimal.js billable inpatient days for {dischargeTarget?.patientName} and transitions bed {dischargeTarget?.bedCode} to Cleaning status.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="discharge-notes">Discharge Summary Notes</Label>
              <Textarea
                id="discharge-notes"
                rows={3}
                placeholder="Stable on discharge, follow-up in 7 days..."
                value={dischargeNotes}
                onChange={(e) => setDischargeNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDischargeTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={dischargeBedMutation.isPending || !dischargeTarget}
              onClick={() => {
                if (dischargeTarget) {
                  dischargeBedMutation.mutate({
                    assignmentId: dischargeTarget.id,
                    notes: dischargeNotes,
                  });
                }
              }}
            >
              {dischargeBedMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Confirm Discharge
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 9. Add Medicine Batch Dialog */}
      <Dialog open={batchDialogOpen} onOpenChange={setBatchDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Add Pharmacy Medicine Batch</DialogTitle>
            <DialogDescription>
              Batches are automatically sorted by expiry date for FEFO allocation during dispensing.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              addBatchMutation.mutate();
            }}
          >
            {batchFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Batch Error</AlertTitle>
                <AlertDescription>{batchFormError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="med-name">Medicine Name *</Label>
                <Input
                  id="med-name"
                  required
                  placeholder="Amoxicillin 500mg"
                  value={batchMedName}
                  onChange={(e) => setBatchMedName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-sku">SKU *</Label>
                <Input
                  id="med-sku"
                  required
                  placeholder="AMOX-500"
                  value={batchSku}
                  onChange={(e) => setBatchSku(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-batch">Batch Number *</Label>
                <Input
                  id="med-batch"
                  required
                  placeholder="LOT-2026-A1"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-exp">Expiry Date *</Label>
                <DatePickerInput
                  id="med-exp"
                  required
                  value={batchExpiresAt}
                  onChange={(e) => setBatchExpiresAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-qty">Quantity *</Label>
                <Input
                  id="med-qty"
                  type="number"
                  min="1"
                  required
                  value={batchQty}
                  onChange={(e) => setBatchQty(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-price">Unit Price *</Label>
                <Input
                  id="med-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={batchUnitPrice}
                  onChange={(e) => setBatchUnitPrice(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="space-y-1.5">
                <Label htmlFor="med-unit">Dosage Unit</Label>
                <Input
                  id="med-unit"
                  placeholder="Capsule / Vial / Tablet"
                  value={batchDosageUnit}
                  onChange={(e) => setBatchDosageUnit(e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border/70 p-2.5 mt-4">
                <Label htmlFor="med-rx" className="text-xs">Prescription Required</Label>
                <Switch id="med-rx" checked={batchRxRequired} onCheckedChange={setBatchRxRequired} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBatchDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={addBatchMutation.isPending}>
                {addBatchMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Save Batch
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 10. Dispense Medicine (FEFO) Dialog */}
      <Dialog open={dispenseDialogOpen} onOpenChange={setDispenseDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Dispense Medicine (FEFO Engine)</DialogTitle>
            <DialogDescription>
              Automatically allocates stock from the earliest valid non-expired batch and blocks expired stock (HTTP 422).
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              dispenseMutation.mutate();
            }}
          >
            {dispenseError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>
                  {dispenseError.code === "EXPIRED_BATCH_BLOCKED"
                    ? "Expired Batch Blocked by FEFO Policy (HTTP 422)"
                    : dispenseError.code === "INSUFFICIENT_STOCK"
                      ? "Insufficient Non-Expired Stock (HTTP 422)"
                      : "Dispensation Failed"}
                </AlertTitle>
                <AlertDescription>{dispenseError.message}</AlertDescription>
              </Alert>
            )}

            {lastDispensation && (
              <Alert variant="ghost-success" icon={<CheckCircle2 className="size-4" />}>
                <AlertTitle>FEFO Dispensation Recorded ({formatCurrency(lastDispensation.totalCharge)})</AlertTitle>
                <AlertDescription>
                  Selected batch(es): {lastDispensation.dispensedBatchNumbers.join(", ")} for {lastDispensation.patientName}.
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label>Patient *</Label>
              <Select value={dispPatientId} onValueChange={setDispPatientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select patient" />
                </SelectTrigger>
                <SelectContent>
                  {patients.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.patientNumber} — {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Medicine SKU *</Label>
                {uniqueSkus.length > 0 ? (
                  <Select value={dispSku} onValueChange={setDispSku}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select SKU" />
                    </SelectTrigger>
                    <SelectContent>
                      {uniqueSkus.map((item) => (
                        <SelectItem key={item.sku} value={item.sku}>
                          {item.sku} — {item.medicineName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    required
                    placeholder="AMOX-500"
                    value={dispSku}
                    onChange={(e) => setDispSku(e.target.value)}
                  />
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="disp-qty">Quantity *</Label>
                <Input
                  id="disp-qty"
                  type="number"
                  min="1"
                  required
                  value={dispQty}
                  onChange={(e) => setDispQty(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Prescribing Physician</Label>
                <Select value={dispDoctorId} onValueChange={setDispDoctorId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Optional doctor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {doctors.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        Dr. {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="disp-rx">Prescription #</Label>
                <Input
                  id="disp-rx"
                  placeholder="RX-2026-01"
                  value={dispRxNumber}
                  onChange={(e) => setDispRxNumber(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDispenseDialogOpen(false)}>
                Close
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={dispenseMutation.isPending || !dispPatientId || !dispSku}
              >
                {dispenseMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Dispense via FEFO
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 11. Order Lab / Radiology Test Dialog */}
      <Dialog open={labDialogOpen} onOpenChange={setLabDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Order Lab or Radiology Test</DialogTitle>
            <DialogDescription>
              Creates a new diagnostic order in Requested stage with sequential LAB/RAD numbering.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              orderLabMutation.mutate();
            }}
          >
            {labFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Order Failed</AlertTitle>
                <AlertDescription>{labFormError}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label>Patient *</Label>
              <Select value={labPatientId} onValueChange={setLabPatientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select patient" />
                </SelectTrigger>
                <SelectContent>
                  {patients.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.patientNumber} — {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lab-name">Test Name *</Label>
                <Input
                  id="lab-name"
                  required
                  placeholder="Complete Blood Count (CBC)"
                  value={labTestName}
                  onChange={(e) => setLabTestName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Modality *</Label>
                <Select value={labModality} onValueChange={(v) => setLabModality(v as LabModality)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="lab">Pathology Lab</SelectItem>
                    <SelectItem value="radiology">Radiology / Imaging</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lab-cost">Test Cost *</Label>
                <Input
                  id="lab-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={labCost}
                  onChange={(e) => setLabCost(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Ordering Doctor</Label>
                <Select value={labDoctorId} onValueChange={setLabDoctorId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Optional doctor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {doctors.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        Dr. {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-notes">Clinical Instructions</Label>
              <Textarea
                id="lab-notes"
                rows={2}
                placeholder="Fasting required, contrast notes..."
                value={labNotes}
                onChange={(e) => setLabNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLabDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={orderLabMutation.isPending || !labPatientId}
              >
                {orderLabMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Submit Order
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 12. Complete Lab Order Dialog */}
      <Dialog
        open={Boolean(completeLabTarget)}
        onOpenChange={(open) => !open && setCompleteLabTarget(null)}
      >
        <DialogContent className="max-w-md overscroll-contain">
          <DialogHeader>
            <DialogTitle>Finalize Diagnostic Report — {completeLabTarget?.orderNumber}</DialogTitle>
            <DialogDescription>
              Record verified findings for {completeLabTarget?.testName} ({completeLabTarget?.patientName}).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="lab-result">Result Summary</Label>
              <Textarea
                id="lab-result"
                rows={3}
                placeholder="All biomarkers within normal reference ranges..."
                value={completeLabSummary}
                onChange={(e) => setCompleteLabSummary(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCompleteLabTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="success"
              disabled={advanceLabMutation.isPending || !completeLabTarget}
              onClick={() => {
                if (completeLabTarget) {
                  advanceLabMutation.mutate({
                    orderId: completeLabTarget.id,
                    status: "completed",
                    resultSummary: completeLabSummary,
                  });
                }
              }}
            >
              {advanceLabMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Mark Completed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 13. Register Blood Bank Unit Dialog */}
      <Dialog open={bloodUnitDialogOpen} onOpenChange={setBloodUnitDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle>Register Blood Bank Unit</DialogTitle>
            <DialogDescription>
              Log a screened donor bag with ABO/Rh typing, component class, and shelf-life expiry.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              addBloodUnitMutation.mutate();
            }}
          >
            {bloodFormError && (
              <Alert variant="ghost-danger" icon={<AlertTriangle className="size-4" />}>
                <AlertTitle>Registration Failed</AlertTitle>
                <AlertDescription>{bloodFormError}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Donor Blood Group *</Label>
                <Select value={bloodGroupInput} onValueChange={(v) => setBloodGroupInput(v as BloodGroup)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BLOOD_GROUPS.map((bg) => (
                      <SelectItem key={bg} value={bg}>
                        {bg}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bag-num">Bag Number *</Label>
                <Input
                  id="bag-num"
                  required
                  placeholder="BAG-2026-0042"
                  value={bloodBagNumber}
                  onChange={(e) => setBloodBagNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Component Type *</Label>
                <Select
                  value={bloodComponent}
                  onValueChange={(v) => setBloodComponent(v as BloodComponentType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="packed_rbc">Packed RBC</SelectItem>
                    <SelectItem value="whole_blood">Whole Blood</SelectItem>
                    <SelectItem value="plasma">Plasma</SelectItem>
                    <SelectItem value="platelets">Platelets</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bag-vol">Volume (mL) *</Label>
                <Input
                  id="bag-vol"
                  type="number"
                  min="50"
                  required
                  value={bloodVolumeMl}
                  onChange={(e) => setBloodVolumeMl(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bag-exp">Expiry Date *</Label>
                <DatePickerInput
                  id="bag-exp"
                  required
                  value={bloodExpiresAt}
                  onChange={(e) => setBloodExpiresAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bag-donor">Donor Reference</Label>
                <Input
                  id="bag-donor"
                  placeholder="DNR-9812"
                  value={bloodDonorRef}
                  onChange={(e) => setBloodDonorRef(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBloodUnitDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={addBloodUnitMutation.isPending}>
                {addBloodUnitMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Save Blood Unit
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 14. Execute ABO/Rh Guarded Transfusion Dialog */}
      <Dialog open={transfuseDialogOpen} onOpenChange={setTransfuseDialogOpen}>
        <DialogContent className="max-w-lg overscroll-contain">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Droplets className="size-4 text-rose-600" />
              Execute ABO/Rh Compatibility-Guarded Transfusion
            </DialogTitle>
            <DialogDescription>
              Server enforces exact Red Blood Cell ABO/Rh cross-match and expiry checks, rejecting incompatible or expired units with HTTP 422.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              transfuseMutation.mutate();
            }}
          >
            {transfuseError && (
              <Alert variant="ghost-danger" icon={<ShieldAlert className="size-4" />}>
                <AlertTitle>
                  {transfuseError.code === "BLOOD_TYPE_INCOMPATIBLE"
                    ? "ABO/Rh Transfusion Incompatibility Block (HTTP 422)"
                    : transfuseError.code === "BLOOD_UNIT_EXPIRED"
                      ? "Expired Blood Unit Blocked (HTTP 422)"
                      : "Transfusion Blocked"}
                </AlertTitle>
                <AlertDescription>
                  <div>{transfuseError.message}</div>
                  {Array.isArray(transfuseError.details?.compatibleRecipientsForDonor) && (
                    <div className="mt-1 font-mono text-[11px]">
                      Compatible recipients for donor {transfuseError.details.donorBloodGroup}:{" "}
                      {transfuseError.details.compatibleRecipientsForDonor.join(", ")}
                    </div>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label>Recipient Patient *</Label>
              <Select value={transfusePatientId} onValueChange={setTransfusePatientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select recipient patient" />
                </SelectTrigger>
                <SelectContent>
                  {patients.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.patientNumber} — {p.name} (Recipient: {p.bloodGroup})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Donor Blood Unit *</Label>
              <Select value={transfuseUnitId} onValueChange={setTransfuseUnitId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select blood bag" />
                </SelectTrigger>
                <SelectContent>
                  {bloodUnits
                    .filter((u) => u.status === "available")
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.bagNumber} — Donor {u.bloodGroup} ({formatComponentLabel(u.componentType)}, {u.volumeMl} mL{u.isExpired ? ", EXPIRED" : ""})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {selectedTransfuseUnit && selectedTransfusePatient && (
              <div className="rounded-lg border border-border/80 bg-muted/30 p-3 flex items-center justify-between text-xs">
                <div>
                  <span className="text-muted-foreground">Donor Bag: </span>
                  <strong className="font-mono">{selectedTransfuseUnit.bloodGroup}</strong>
                </div>
                <ArrowRight className="size-3.5 text-muted-foreground" />
                <div>
                  <span className="text-muted-foreground">Recipient: </span>
                  <strong className="font-mono">{selectedTransfusePatient.bloodGroup}</strong>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="trans-notes">Transfusion Notes</Label>
              <Textarea
                id="trans-notes"
                rows={2}
                placeholder="Cross-match verification and bedside vitals..."
                value={transfuseNotes}
                onChange={(e) => setTransfuseNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTransfuseDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={transfuseMutation.isPending || !transfusePatientId || !transfuseUnitId}
              >
                {transfuseMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                Verify & Transfuse
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
