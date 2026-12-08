import crypto from "crypto";
import Decimal from "decimal.js";
import { prisma as proxiedPrisma, rawPrisma } from "../../prisma";
import { CredentialVaultService } from "../security/credential-vault.service";
import { HtmlSanitizerService } from "../security/html-sanitizer.service";

/**
 * MASTERHRMS — Phase 7A Healthcare Vertical Engine
 *
 * Consolidates Hospital Management, Pharmacy FEFO Inventory, Medical Lab / Radiology,
 * and Blood Bank into a single clinically safe, HRMS-anchored, multi-tenant engine:
 *  1. HRMS-Bound Doctors with medical license expiry scheduling blocks (HTTP 422 LICENSE_EXPIRED).
 *  2. Patients with AES-256-GCM Vault-encrypted PHI notes bound to `${tenantId}:healthcare_phi:${patientId}`
 *     AAD and immutable append-only HIPAA access audit logging on every create/read/update.
 *  3. Inpatient Ward Bed State Machine preventing double-occupancy (HTTP 409 BED_ALREADY_OCCUPIED),
 *     computing exact Decimal.js multi-day charges on discharge, and requiring cleaning before re-admission.
 *  4. Pharmacy FEFO (First-Expired, First-Out) dispensing selecting earliest non-expired batches and
 *     strictly blocking expired stock (HTTP 422 EXPIRED_BATCH_BLOCKED).
 *  5. Lab & Radiology progression (`requested -> sample_collected -> in_progress -> completed`) and
 *     Blood Bank ABO/Rh transfusion compatibility guards (HTTP 422 BLOOD_TYPE_INCOMPATIBLE / BLOOD_UNIT_EXPIRED).
 *  6. Unified Encounter Billing aggregating unbilled consultations, discharged beds, completed labs,
 *     and pharmacy dispensations with exact Decimal.js precision.
 */

export const HEALTHCARE_SETTING_GROUP = "vertical_healthcare";
const KEY_HEALTHCARE_STATE = "healthcare_vertical_state";
const MS_PER_DAY = 86_400_000;
const LICENSE_EXPIRING_SOON_DAYS = 30;

function getDb(): any {
  return (rawPrisma || proxiedPrisma) as any;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ─── Error Taxonomy ──────────────────────────────────────────────────────────

export type HealthcareVerticalErrorCode =
  | "INVALID_TENANT"
  | "INVALID_INPUT"
  | "DOCTOR_NOT_FOUND"
  | "PATIENT_NOT_FOUND"
  | "BED_NOT_FOUND"
  | "ASSIGNMENT_NOT_FOUND"
  | "LAB_ORDER_NOT_FOUND"
  | "BLOOD_UNIT_NOT_FOUND"
  | "DUPLICATE_RECORD"
  | "LICENSE_EXPIRED"
  | "BED_ALREADY_OCCUPIED"
  | "ASSIGNMENT_ALREADY_DISCHARGED"
  | "INVALID_DISCHARGE_TIME"
  | "EXPIRED_BATCH_BLOCKED"
  | "INSUFFICIENT_STOCK"
  | "INVALID_STATUS_TRANSITION"
  | "BLOOD_TYPE_INCOMPATIBLE"
  | "BLOOD_UNIT_EXPIRED"
  | "BLOOD_UNIT_UNAVAILABLE";

export class HealthcareVerticalError extends Error {
  public readonly code: HealthcareVerticalErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: HealthcareVerticalErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "HealthcareVerticalError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

// ─── Domain Types & Clinical Constants ───────────────────────────────────────

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

/**
 * Clinical Red Blood Cell (RBC) ABO/Rh transfusion compatibility matrix.
 * Maps Donor BloodGroup -> Set of compatible Recipient BloodGroups.
 *  - O- is universal RBC donor (compatible with all 8 blood groups).
 *  - AB+ is universal RBC recipient (receives from all 8; donates only to AB+).
 */
export const BLOOD_COMPATIBILITY_MATRIX: Record<BloodGroup, readonly BloodGroup[]> = {
  "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  "O+": ["O+", "A+", "B+", "AB+"],
  "A-": ["A-", "A+", "AB-", "AB+"],
  "A+": ["A+", "AB+"],
  "B-": ["B-", "B+", "AB-", "AB+"],
  "B+": ["B+", "AB+"],
  "AB-": ["AB-", "AB+"],
  "AB+": ["AB+"],
};

export function isBloodTypeCompatible(donor: BloodGroup, recipient: BloodGroup): boolean {
  const compatibleRecipients = BLOOD_COMPATIBILITY_MATRIX[donor];
  if (!compatibleRecipients) return false;
  return compatibleRecipients.includes(recipient);
}

export type DoctorLicenseStatus = "active" | "expiring_soon" | "expired";

export interface DoctorInput {
  employeeId: string;
  name: string;
  specialization: string;
  licenseNumber: string;
  licenseExpiresAt: string;
  consultationFee: number | string;
  department?: string;
  email?: string;
  phone?: string;
}

export interface StoredDoctorRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  name: string;
  specialization: string;
  licenseNumber: string;
  licenseExpiresAt: string;
  consultationFeeStr: string;
  consultationFee: number;
  department?: string;
  email?: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorRecord extends Omit<StoredDoctorRecord, "consultationFeeStr"> {
  licenseStatus: DoctorLicenseStatus;
}

export interface PatientInput {
  name: string;
  bloodGroup: BloodGroup;
  primaryDoctorId?: string;
  phone?: string;
  dateOfBirth?: string;
  gender?: string;
  allergies?: string[];
  clinicalNotes?: string;
  diagnosis?: string;
  medications?: string[];
}

export interface PatientPhiPayload {
  clinicalNotes: string;
  diagnosis: string;
  allergies: string[];
  medications: string[];
  updatedAt: string;
  updatedBy: string;
}

export interface StoredPatientRecord {
  id: string;
  tenantId: string;
  patientNumber: string;
  name: string;
  bloodGroup: BloodGroup;
  primaryDoctorId: string | null;
  phone?: string;
  dateOfBirth?: string;
  gender?: string;
  hasEncryptedPhi: boolean;
  /** AES-256-GCM versioned envelope bound to `${tenantId}:healthcare_phi:${patientId}` AAD. */
  encryptedPhiEnvelope: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafePatientRecord {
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

export interface DecryptedPatientPhiRecord {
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

export type PhiAuditAction = "PHI_CREATE" | "PHI_READ" | "PHI_UPDATE";

export interface PhiAuditLogEntry {
  id: string;
  tenantId: string;
  patientId: string;
  patientNumber: string;
  action: PhiAuditAction;
  actorId: string;
  reason: string;
  aadNamespace: string;
  timestamp: string;
}

export type AppointmentStatus = "scheduled" | "approved" | "completed" | "cancelled";

export interface ScheduleAppointmentInput {
  patientId: string;
  doctorId?: string;
  scheduledAt: string;
  notes?: string;
  referenceDate?: string;
}

export interface AppointmentRecord {
  id: string;
  tenantId: string;
  appointmentNumber: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  doctorEmployeeId: string;
  doctorLicenseNumber: string;
  scheduledAt: string;
  consultationFeeStr: string;
  consultationFee: number;
  status: AppointmentStatus;
  notes: string;
  billed: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BedStatus = "available" | "occupied" | "cleaning" | "maintenance" | "reserved";

export interface RegisterBedInput {
  bedCode: string;
  wardName: string;
  bedType: string;
  dailyRate: number | string;
  isIsolation?: boolean;
  floor?: string;
  status?: "available" | "maintenance" | "reserved";
}

export interface BedRecord {
  id: string;
  tenantId: string;
  bedCode: string;
  wardName: string;
  bedType: string;
  floor?: string;
  isIsolation: boolean;
  dailyRateStr: string;
  dailyRate: number;
  status: BedStatus;
  currentAssignmentId: string | null;
  currentPatientId: string | null;
  currentPatientName: string | null;
  lastCleanedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdmitPatientInput {
  bedId: string;
  patientId: string;
  admittedAt?: string;
  notes?: string;
}

export interface DischargeBedInput {
  dischargedAt?: string;
  dischargeNotes?: string;
}

export type BedAssignmentStatus = "admitted" | "discharged";

export interface BedAssignmentRecord {
  id: string;
  tenantId: string;
  bedId: string;
  bedCode: string;
  wardName: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  admittedAt: string;
  dischargedAt: string | null;
  dailyRateStr: string;
  dailyRate: number;
  billableDays: number | null;
  totalBedChargeStr: string | null;
  totalBedCharge: number | null;
  status: BedAssignmentStatus;
  notes: string;
  dischargeNotes: string;
  billed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AddMedicineBatchInput {
  medicineName: string;
  sku: string;
  batchNumber: string;
  expiresAt: string;
  quantity: number;
  unitPrice: number | string;
  requiresPrescription?: boolean;
  dosageUnit?: string;
}

export interface StoredMedicineBatchRecord {
  id: string;
  tenantId: string;
  medicineName: string;
  sku: string;
  batchNumber: string;
  expiresAt: string;
  initialQuantity: number;
  quantityRemaining: number;
  unitPriceStr: string;
  unitPrice: number;
  requiresPrescription: boolean;
  dosageUnit?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicineBatchRecord extends Omit<StoredMedicineBatchRecord, "unitPriceStr"> {
  isExpired: boolean;
}

export interface DispenseMedicineInput {
  patientId: string;
  sku: string;
  quantity: number;
  referenceDate?: string;
  prescribedByDoctorId?: string;
  prescriptionNumber?: string;
}

export interface DispensedBatchAllocation {
  batchId: string;
  batchNumber: string;
  medicineName: string;
  expiresAt: string;
  quantityDispensed: number;
  unitPrice: number;
  lineTotal: number;
}

export interface PharmacyDispensationRecord {
  id: string;
  tenantId: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  sku: string;
  medicineName: string;
  quantityDispensed: number;
  dispensedBatchNumbers: string[];
  allocations: DispensedBatchAllocation[];
  totalChargeStr: string;
  totalCharge: number;
  prescribedByDoctorId?: string;
  prescriptionNumber?: string;
  dispensedAt: string;
  billed: boolean;
}

export type LabModality = "lab" | "radiology";
export type LabTestStatus = "requested" | "sample_collected" | "in_progress" | "completed";

const LAB_STATUS_SEQUENCE: readonly LabTestStatus[] = [
  "requested",
  "sample_collected",
  "in_progress",
  "completed",
];

export interface OrderLabTestInput {
  patientId: string;
  testName: string;
  modality: LabModality;
  cost: number | string;
  orderedByDoctorId?: string;
  notes?: string;
}

export interface UpdateLabTestStatusInput {
  status: LabTestStatus;
  resultSummary?: string;
}

export interface LabTestOrderRecord {
  id: string;
  tenantId: string;
  orderNumber: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  testName: string;
  modality: LabModality;
  costStr: string;
  cost: number;
  status: LabTestStatus;
  orderedByDoctorId?: string;
  notes: string;
  resultSummary: string;
  billed: boolean;
  requestedAt: string;
  completedAt: string | null;
  updatedAt: string;
}

export type BloodUnitStatus = "available" | "transfused" | "discarded";

export interface AddBloodUnitInput {
  bloodGroup: BloodGroup;
  bagNumber: string;
  expiresAt: string;
  volumeMl: number;
  donorRef?: string;
  componentType?: "whole_blood" | "packed_rbc" | "plasma" | "platelets";
}

export interface StoredBloodUnitRecord {
  id: string;
  tenantId: string;
  bloodGroup: BloodGroup;
  bagNumber: string;
  expiresAt: string;
  volumeMl: number;
  donorRef?: string;
  componentType: "whole_blood" | "packed_rbc" | "plasma" | "platelets";
  status: BloodUnitStatus;
  transfusedToPatientId: string | null;
  transfusedToPatientNumber: string | null;
  transfusedAt: string | null;
  administeredBy?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BloodUnitRecord extends StoredBloodUnitRecord {
  isExpired: boolean;
}

export interface TransfuseBloodUnitInput {
  patientId: string;
  unitId: string;
  referenceDate?: string;
  administeredBy?: string;
  notes?: string;
}

export interface TransfusionResult {
  unit: BloodUnitRecord;
  patientId: string;
  patientNumber: string;
  patientName: string;
  donorBloodGroup: BloodGroup;
  recipientBloodGroup: BloodGroup;
  compatible: true;
  transfusedAt: string;
}

export type EncounterBillCategory = "consultation" | "inpatient_bed" | "lab" | "radiology" | "pharmacy";

export interface EncounterBillLineItem {
  id: string;
  category: EncounterBillCategory;
  referenceId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface EncounterBill {
  billNumber: string;
  tenantId: string;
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

export interface HealthcareOverviewKpis {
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

// ─── Tenant State Container & Store Interface ────────────────────────────────

export interface HealthcareTenantState {
  counters: {
    patient: number;
    appointment: number;
    labOrder: number;
    encounterBill: number;
  };
  doctors: StoredDoctorRecord[];
  patients: StoredPatientRecord[];
  phiAuditLogs: PhiAuditLogEntry[];
  appointments: AppointmentRecord[];
  beds: BedRecord[];
  bedAssignments: BedAssignmentRecord[];
  medicineBatches: StoredMedicineBatchRecord[];
  dispensations: PharmacyDispensationRecord[];
  labOrders: LabTestOrderRecord[];
  bloodUnits: StoredBloodUnitRecord[];
}

function createEmptyHealthcareState(): HealthcareTenantState {
  return {
    counters: {
      patient: 0,
      appointment: 0,
      labOrder: 0,
      encounterBill: 0,
    },
    doctors: [],
    patients: [],
    phiAuditLogs: [],
    appointments: [],
    beds: [],
    bedAssignments: [],
    medicineBatches: [],
    dispensations: [],
    labOrders: [],
    bloodUnits: [],
  };
}

export interface HealthcareStore {
  loadState(tenantId: string): Promise<HealthcareTenantState>;
  saveState(
    tenantId: string,
    state: HealthcareTenantState,
    actorId?: string | null
  ): Promise<void>;
}

// ─── Prisma Setting Persistence Store ────────────────────────────────────────

export class PrismaHealthcareStore implements HealthcareStore {
  async loadState(tenantId: string): Promise<HealthcareTenantState> {
    const db = getDb();
    if (!db?.setting?.findFirst) {
      return createEmptyHealthcareState();
    }

    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: HEALTHCARE_SETTING_GROUP,
        key: KEY_HEALTHCARE_STATE,
      },
    });

    if (!row?.valueJson || typeof row.valueJson !== "object") {
      return createEmptyHealthcareState();
    }

    const payload = row.valueJson as any;
    const data = payload.data;
    if (!data || typeof data !== "object") {
      return createEmptyHealthcareState();
    }

    const baseline = createEmptyHealthcareState();
    return deepClone({
      counters: {
        ...baseline.counters,
        ...(data.counters || {}),
      },
      doctors: Array.isArray(data.doctors) ? data.doctors : [],
      patients: Array.isArray(data.patients) ? data.patients : [],
      phiAuditLogs: Array.isArray(data.phiAuditLogs) ? data.phiAuditLogs : [],
      appointments: Array.isArray(data.appointments) ? data.appointments : [],
      beds: Array.isArray(data.beds) ? data.beds : [],
      bedAssignments: Array.isArray(data.bedAssignments) ? data.bedAssignments : [],
      medicineBatches: Array.isArray(data.medicineBatches) ? data.medicineBatches : [],
      dispensations: Array.isArray(data.dispensations) ? data.dispensations : [],
      labOrders: Array.isArray(data.labOrders) ? data.labOrders : [],
      bloodUnits: Array.isArray(data.bloodUnits) ? data.bloodUnits : [],
    });
  }

  async saveState(
    tenantId: string,
    state: HealthcareTenantState,
    actorId?: string | null
  ): Promise<void> {
    const db = getDb();
    if (!db?.setting) return;

    const valueJson = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      data: deepClone(state),
    };

    if (typeof db.setting.upsert === "function") {
      await db.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key: KEY_HEALTHCARE_STATE,
          },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: HEALTHCARE_SETTING_GROUP,
          key: KEY_HEALTHCARE_STATE,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
          updatedBy: actorId || null,
        },
        update: {
          group: HEALTHCARE_SETTING_GROUP,
          valueJson: valueJson as any,
          updatedBy: actorId || null,
        },
      });
      return;
    }

    const existing = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: HEALTHCARE_SETTING_GROUP,
        key: KEY_HEALTHCARE_STATE,
      },
    });
    if (existing) {
      await db.setting.update({
        where: { id: existing.id },
        data: {
          valueJson: valueJson as any,
          updatedBy: actorId || null,
        },
      });
    } else {
      await db.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: HEALTHCARE_SETTING_GROUP,
          key: KEY_HEALTHCARE_STATE,
          valueType: "json",
          valueJson: valueJson as any,
          isSecret: false,
          updatedBy: actorId || null,
        },
      });
    }
  }
}

// ─── Injectable In-Memory Store (Deterministic Unit & HTTP Testing) ──────────

export class InMemoryHealthcareStore implements HealthcareStore {
  private readonly tenants = new Map<string, HealthcareTenantState>();

  async loadState(tenantId: string): Promise<HealthcareTenantState> {
    const existing = this.tenants.get(tenantId);
    return existing ? deepClone(existing) : createEmptyHealthcareState();
  }

  async saveState(tenantId: string, state: HealthcareTenantState): Promise<void> {
    this.tenants.set(tenantId, deepClone(state));
  }

  /** Test inspection helper returning raw stored state for ciphertext/isolation audits. */
  getRawState(tenantId: string): HealthcareTenantState | undefined {
    const existing = this.tenants.get(tenantId);
    return existing ? deepClone(existing) : undefined;
  }

  clear(): void {
    this.tenants.clear();
  }
}

// ─── Validation, Sanitization & Decimal Helpers ──────────────────────────────

function validateTenantId(tenantId: string): string {
  if (typeof tenantId !== "string") {
    throw new HealthcareVerticalError("INVALID_TENANT", "tenantId must be a non-empty string.", 400);
  }
  const clean = tenantId.trim();
  if (!clean || clean === "default" || clean.includes(":") || clean.includes("\0")) {
    throw new HealthcareVerticalError(
      "INVALID_TENANT",
      "Valid isolated tenantId is required and cannot contain ':' or null bytes.",
      400
    );
  }
  return clean;
}

function requireNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new HealthcareVerticalError("INVALID_INPUT", `${fieldName} is required and must be a non-empty string.`, 400);
  }
  return value.trim();
}

function sanitizeClinicalText(raw: unknown): string {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return "";
  }
  return HtmlSanitizerService.sanitizeTemplateHtml(raw, { allowIframes: false }).trim();
}

function parseIsoTimestamp(raw: unknown, fieldName: string): Date {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new HealthcareVerticalError("INVALID_INPUT", `${fieldName} must be a valid ISO-8601 date string.`, 400);
  }
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) {
    throw new HealthcareVerticalError("INVALID_INPUT", `${fieldName} ('${raw}') is not a valid ISO-8601 date.`, 400);
  }
  return parsed;
}

function parseNonNegativeDecimal(raw: unknown, fieldName: string): Decimal {
  if (raw === undefined || raw === null || raw === "") {
    throw new HealthcareVerticalError("INVALID_INPUT", `${fieldName} is required.`, 400);
  }
  if (typeof raw === "number" && !Number.isFinite(raw)) {
    throw new HealthcareVerticalError("INVALID_INPUT", `${fieldName} must be a finite number.`, 400);
  }
  let dec: Decimal;
  try {
    dec = new Decimal(raw as Decimal.Value);
  } catch {
    throw new HealthcareVerticalError("INVALID_INPUT", `${fieldName} must be a valid numeric amount.`, 400);
  }
  if (!dec.isFinite() || dec.isNegative()) {
    throw new HealthcareVerticalError("INVALID_INPUT", `${fieldName} must be zero or a positive amount.`, 400);
  }
  return dec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

function parsePositiveInteger(raw: unknown, fieldName: string): number {
  const num = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new HealthcareVerticalError("INVALID_INPUT", `${fieldName} must be a positive integer.`, 400);
  }
  return num;
}

function normalizeBloodGroup(raw: unknown): BloodGroup {
  if (typeof raw !== "string") {
    throw new HealthcareVerticalError(
      "INVALID_INPUT",
      `bloodGroup must be one of: ${BLOOD_GROUPS.join(", ")}.`,
      400
    );
  }
  const normalized = raw.trim().toUpperCase() as BloodGroup;
  if (!(BLOOD_GROUPS as readonly string[]).includes(normalized)) {
    throw new HealthcareVerticalError(
      "INVALID_INPUT",
      `Invalid bloodGroup '${raw}'. Expected one of: ${BLOOD_GROUPS.join(", ")}.`,
      400
    );
  }
  return normalized;
}

function formatSequentialCode(prefix: string, seq: number, date = new Date()): string {
  const year = date.getUTCFullYear();
  const padded = String(seq).padStart(4, "0");
  return `${prefix}-${year}-${padded}`;
}

function buildPhiVaultNamespace(patientId: string): string {
  return `healthcare_phi:${patientId}`;
}

function computeLicenseStatus(licenseExpiresAt: string, refMs: number): DoctorLicenseStatus {
  const expiryMs = Date.parse(licenseExpiresAt);
  if (Number.isNaN(expiryMs) || expiryMs <= refMs) {
    return "expired";
  }
  if (expiryMs - refMs <= LICENSE_EXPIRING_SOON_DAYS * MS_PER_DAY) {
    return "expiring_soon";
  }
  return "active";
}

function toDoctorRecord(stored: StoredDoctorRecord, refMs: number): DoctorRecord {
  const { consultationFeeStr: _feeStr, ...rest } = stored;
  return {
    ...rest,
    licenseStatus: computeLicenseStatus(stored.licenseExpiresAt, refMs),
  };
}

function toSafePatientRecord(
  stored: StoredPatientRecord,
  doctorsById: Map<string, StoredDoctorRecord>
): SafePatientRecord {
  const primaryDoctor = stored.primaryDoctorId
    ? doctorsById.get(stored.primaryDoctorId) || null
    : null;
  return {
    id: stored.id,
    tenantId: stored.tenantId,
    patientNumber: stored.patientNumber,
    name: stored.name,
    bloodGroup: stored.bloodGroup,
    primaryDoctorId: stored.primaryDoctorId,
    primaryDoctorName: primaryDoctor ? primaryDoctor.name : null,
    phone: stored.phone,
    dateOfBirth: stored.dateOfBirth,
    gender: stored.gender,
    hasEncryptedPhi: stored.hasEncryptedPhi,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
  };
}

function findPatientOrThrow(state: HealthcareTenantState, patientId: string): StoredPatientRecord {
  const cleanId = requireNonEmptyString(patientId, "patientId");
  const patient = state.patients.find((p) => p.id === cleanId || p.patientNumber === cleanId);
  if (!patient) {
    throw new HealthcareVerticalError("PATIENT_NOT_FOUND", `Patient '${cleanId}' not found in this tenant.`, 404);
  }
  return patient;
}

function findDoctorOrThrow(state: HealthcareTenantState, doctorId: string): StoredDoctorRecord {
  const cleanId = requireNonEmptyString(doctorId, "doctorId");
  const doctor = state.doctors.find((d) => d.id === cleanId || d.employeeId === cleanId);
  if (!doctor) {
    throw new HealthcareVerticalError("DOCTOR_NOT_FOUND", `Doctor '${cleanId}' not found in this tenant.`, 404);
  }
  return doctor;
}

// ─── Main Service ────────────────────────────────────────────────────────────

export class HealthcareVerticalService {
  private static store: HealthcareStore = new PrismaHealthcareStore();

  static setStore(customStore: HealthcareStore): void {
    HealthcareVerticalService.store = customStore;
  }

  static resetStore(): void {
    HealthcareVerticalService.store = new PrismaHealthcareStore();
  }

  // ── 1. Overview KPIs ──────────────────────────────────────────────────────

  static async getOverview(
    tenantId: string,
    referenceDate?: string
  ): Promise<HealthcareOverviewKpis> {
    const cleanTenantId = validateTenantId(tenantId);
    const refMs = referenceDate ? parseIsoTimestamp(referenceDate, "referenceDate").getTime() : Date.now();
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);

    const expiredLicenseDoctors = state.doctors.filter(
      (d) => computeLicenseStatus(d.licenseExpiresAt, refMs) === "expired"
    ).length;

    const availableBeds = state.beds.filter((b) => b.status === "available").length;
    const occupiedBeds = state.beds.filter((b) => b.status === "occupied").length;
    const cleaningBeds = state.beds.filter((b) => b.status === "cleaning").length;

    const activeLabs = state.labOrders.filter((o) => o.status !== "completed").length;
    const completedLabs = state.labOrders.filter((o) => o.status === "completed").length;

    const expiredPharmacyBatches = state.medicineBatches.filter(
      (b) => Date.parse(b.expiresAt) <= refMs
    ).length;

    const availableBloodUnits = state.bloodUnits.filter(
      (u) => u.status === "available" && Date.parse(u.expiresAt) > refMs
    ).length;

    return {
      doctors: state.doctors.length,
      activeDoctors: state.doctors.length - expiredLicenseDoctors,
      expiredLicenseDoctors,
      patients: state.patients.length,
      appointments: state.appointments.length,
      totalBeds: state.beds.length,
      availableBeds,
      occupiedBeds,
      cleaningBeds,
      activeLabs,
      completedLabs,
      pharmacyBatches: state.medicineBatches.length,
      expiredPharmacyBatches,
      bloodUnits: availableBloodUnits,
      totalBloodUnits: state.bloodUnits.length,
      phiAuditEntries: state.phiAuditLogs.length,
    };
  }

  // ── 2. Doctors (HRMS-Bound) ───────────────────────────────────────────────

  static async registerDoctor(
    tenantId: string,
    input: DoctorInput,
    actorId?: string | null
  ): Promise<DoctorRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const employeeId = requireNonEmptyString(input?.employeeId, "employeeId");
    const name = sanitizeClinicalText(requireNonEmptyString(input?.name, "name"));
    const specialization = sanitizeClinicalText(
      requireNonEmptyString(input?.specialization, "specialization")
    );
    const licenseNumber = requireNonEmptyString(input?.licenseNumber, "licenseNumber").toUpperCase();
    const expiresDate = parseIsoTimestamp(input?.licenseExpiresAt, "licenseExpiresAt");
    const feeDec = parseNonNegativeDecimal(input?.consultationFee, "consultationFee");

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);

    const duplicate = state.doctors.find(
      (d) =>
        d.employeeId.toLowerCase() === employeeId.toLowerCase() ||
        d.licenseNumber.toLowerCase() === licenseNumber.toLowerCase()
    );
    if (duplicate) {
      throw new HealthcareVerticalError(
        "DUPLICATE_RECORD",
        `A doctor with employeeId '${employeeId}' or licenseNumber '${licenseNumber}' is already registered.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const record: StoredDoctorRecord = {
      id: `doc_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      employeeId,
      name,
      specialization,
      licenseNumber,
      licenseExpiresAt: expiresDate.toISOString(),
      consultationFeeStr: feeDec.toFixed(2),
      consultationFee: feeDec.toNumber(),
      department: input.department ? sanitizeClinicalText(input.department) : undefined,
      email: input.email ? String(input.email).trim() : undefined,
      phone: input.phone ? String(input.phone).trim() : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    state.doctors.push(record);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);

    return toDoctorRecord(record, Date.now());
  }

  static async listDoctors(tenantId: string, referenceDate?: string): Promise<DoctorRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const refMs = referenceDate ? parseIsoTimestamp(referenceDate, "referenceDate").getTime() : Date.now();
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    return state.doctors.map((d) => toDoctorRecord(d, refMs));
  }

  // ── 3. Patients & Encrypted PHI Vault + HIPAA Access Audit ────────────────

  static async registerPatient(
    tenantId: string,
    input: PatientInput,
    actorId: string
  ): Promise<SafePatientRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanActorId = requireNonEmptyString(actorId, "actorId");
    const name = sanitizeClinicalText(requireNonEmptyString(input?.name, "name"));
    const bloodGroup = normalizeBloodGroup(input?.bloodGroup);

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);

    let primaryDoctorId: string | null = null;
    if (input.primaryDoctorId !== undefined && input.primaryDoctorId !== null && String(input.primaryDoctorId).trim() !== "") {
      const doctor = findDoctorOrThrow(state, String(input.primaryDoctorId));
      primaryDoctorId = doctor.id;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    state.counters.patient += 1;
    const patientNumber = formatSequentialCode("PAT", state.counters.patient, now);
    const patientId = `pat_${crypto.randomBytes(6).toString("hex")}`;

    const sanitizedClinicalNotes = sanitizeClinicalText(input.clinicalNotes);
    const sanitizedDiagnosis = sanitizeClinicalText(input.diagnosis);
    const sanitizedAllergies = Array.isArray(input.allergies)
      ? input.allergies.map((a) => sanitizeClinicalText(a)).filter(Boolean)
      : [];
    const sanitizedMedications = Array.isArray(input.medications)
      ? input.medications.map((m) => sanitizeClinicalText(m)).filter(Boolean)
      : [];

    const phiPayload: PatientPhiPayload = {
      clinicalNotes: sanitizedClinicalNotes,
      diagnosis: sanitizedDiagnosis,
      allergies: sanitizedAllergies,
      medications: sanitizedMedications,
      updatedAt: nowIso,
      updatedBy: cleanActorId,
    };

    const aadNamespace = buildPhiVaultNamespace(patientId);
    const encryptedPhiEnvelope = CredentialVaultService.encryptJson(
      cleanTenantId,
      aadNamespace,
      phiPayload
    );

    const hasEncryptedPhi = Boolean(
      sanitizedClinicalNotes ||
        sanitizedDiagnosis ||
        sanitizedAllergies.length > 0 ||
        sanitizedMedications.length > 0
    );

    const storedPatient: StoredPatientRecord = {
      id: patientId,
      tenantId: cleanTenantId,
      patientNumber,
      name,
      bloodGroup,
      primaryDoctorId,
      phone: input.phone ? String(input.phone).trim() : undefined,
      dateOfBirth: input.dateOfBirth ? String(input.dateOfBirth).trim() : undefined,
      gender: input.gender ? String(input.gender).trim() : undefined,
      hasEncryptedPhi,
      encryptedPhiEnvelope,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const auditEntry: PhiAuditLogEntry = {
      id: `phi_audit_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      patientId,
      patientNumber,
      action: "PHI_CREATE",
      actorId: cleanActorId,
      reason: "Patient registration and AES-256-GCM PHI encryption",
      aadNamespace,
      timestamp: nowIso,
    };

    state.patients.push(storedPatient);
    state.phiAuditLogs.push(auditEntry);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, cleanActorId);

    const doctorsById = new Map(state.doctors.map((d) => [d.id, d]));
    return toSafePatientRecord(storedPatient, doctorsById);
  }

  static async listPatients(tenantId: string): Promise<SafePatientRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const doctorsById = new Map(state.doctors.map((d) => [d.id, d]));
    return state.patients.map((p) => toSafePatientRecord(p, doctorsById));
  }

  static async getPatientPhi(
    tenantId: string,
    patientId: string,
    actorId: string,
    reason?: string
  ): Promise<DecryptedPatientPhiRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanActorId = requireNonEmptyString(actorId, "actorId");
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const patient = findPatientOrThrow(state, patientId);

    const aadNamespace = buildPhiVaultNamespace(patient.id);
    const decrypted = CredentialVaultService.decryptJson<PatientPhiPayload>(
      cleanTenantId,
      aadNamespace,
      patient.encryptedPhiEnvelope
    );

    const nowIso = new Date().toISOString();
    const auditEntry: PhiAuditLogEntry = {
      id: `phi_audit_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      patientId: patient.id,
      patientNumber: patient.patientNumber,
      action: "PHI_READ",
      actorId: cleanActorId,
      reason: sanitizeClinicalText(reason) || "Authorized clinical PHI record access",
      aadNamespace,
      timestamp: nowIso,
    };

    state.phiAuditLogs.push(auditEntry);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, cleanActorId);

    return {
      patientId: patient.id,
      patientNumber: patient.patientNumber,
      patientName: patient.name,
      bloodGroup: patient.bloodGroup,
      clinicalNotes: decrypted.clinicalNotes || "",
      diagnosis: decrypted.diagnosis || "",
      allergies: Array.isArray(decrypted.allergies) ? decrypted.allergies : [],
      medications: Array.isArray(decrypted.medications) ? decrypted.medications : [],
      decryptedAt: nowIso,
      auditLogId: auditEntry.id,
    };
  }

  static async listPhiAuditLogs(
    tenantId: string,
    patientId?: string
  ): Promise<PhiAuditLogEntry[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    if (patientId && patientId.trim()) {
      const target = patientId.trim();
      return state.phiAuditLogs.filter(
        (log) => log.patientId === target || log.patientNumber === target
      );
    }
    return state.phiAuditLogs;
  }

  // ── 4. Outpatient Appointments (Doctor License Expiry Guard) ──────────────

  static async scheduleAppointment(
    tenantId: string,
    input: ScheduleAppointmentInput,
    actorId?: string | null
  ): Promise<AppointmentRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const scheduledDate = parseIsoTimestamp(input?.scheduledAt, "scheduledAt");
    const refMs = input?.referenceDate
      ? parseIsoTimestamp(input.referenceDate, "referenceDate").getTime()
      : Date.now();

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const patient = findPatientOrThrow(state, input?.patientId);

    const resolvedDoctorId =
      input?.doctorId && String(input.doctorId).trim()
        ? String(input.doctorId).trim()
        : patient.primaryDoctorId || "";
    if (!resolvedDoctorId) {
      throw new HealthcareVerticalError(
        "INVALID_INPUT",
        "doctorId is required when patient has no assigned primaryDoctorId.",
        400
      );
    }

    const doctor = findDoctorOrThrow(state, resolvedDoctorId);

    // Clinical compliance gate: reject scheduling if doctor license is expired now or at appointment time
    const licenseExpiryMs = Date.parse(doctor.licenseExpiresAt);
    if (Number.isNaN(licenseExpiryMs) || licenseExpiryMs <= refMs || licenseExpiryMs <= scheduledDate.getTime()) {
      throw new HealthcareVerticalError(
        "LICENSE_EXPIRED",
        `Cannot schedule appointment: Dr. ${doctor.name}'s medical license (${doctor.licenseNumber}) expired on ${doctor.licenseExpiresAt}.`,
        422,
        {
          doctorId: doctor.id,
          employeeId: doctor.employeeId,
          licenseNumber: doctor.licenseNumber,
          licenseExpiresAt: doctor.licenseExpiresAt,
        }
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    state.counters.appointment += 1;
    const appointmentNumber = formatSequentialCode("APT", state.counters.appointment, now);

    const feeDec = new Decimal(doctor.consultationFeeStr).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const record: AppointmentRecord = {
      id: `apt_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      appointmentNumber,
      patientId: patient.id,
      patientNumber: patient.patientNumber,
      patientName: patient.name,
      doctorId: doctor.id,
      doctorName: doctor.name,
      doctorEmployeeId: doctor.employeeId,
      doctorLicenseNumber: doctor.licenseNumber,
      scheduledAt: scheduledDate.toISOString(),
      consultationFeeStr: feeDec.toFixed(2),
      consultationFee: feeDec.toNumber(),
      status: "scheduled",
      notes: sanitizeClinicalText(input?.notes),
      billed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    state.appointments.push(record);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);
    return record;
  }

  static async listAppointments(
    tenantId: string,
    filters?: { patientId?: string; doctorId?: string }
  ): Promise<AppointmentRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    let results = state.appointments;
    if (filters?.patientId) {
      const pid = filters.patientId.trim();
      results = results.filter((a) => a.patientId === pid || a.patientNumber === pid);
    }
    if (filters?.doctorId) {
      const did = filters.doctorId.trim();
      results = results.filter((a) => a.doctorId === did || a.doctorEmployeeId === did);
    }
    return results;
  }

  // ── 5. Inpatient Beds & Occupancy State Machine ───────────────────────────

  static async registerBed(
    tenantId: string,
    input: RegisterBedInput,
    actorId?: string | null
  ): Promise<BedRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const bedCode = requireNonEmptyString(input?.bedCode, "bedCode").toUpperCase();
    const wardName = sanitizeClinicalText(requireNonEmptyString(input?.wardName, "wardName"));
    const bedType = sanitizeClinicalText(requireNonEmptyString(input?.bedType, "bedType"));
    const rateDec = parseNonNegativeDecimal(input?.dailyRate, "dailyRate");

    const initialStatus: BedStatus = input?.status ?? "available";
    if (!["available", "maintenance", "reserved"].includes(initialStatus)) {
      throw new HealthcareVerticalError(
        "INVALID_INPUT",
        "Initial bed status must be 'available', 'maintenance', or 'reserved'.",
        400
      );
    }

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const duplicate = state.beds.find((b) => b.bedCode.toLowerCase() === bedCode.toLowerCase());
    if (duplicate) {
      throw new HealthcareVerticalError(
        "DUPLICATE_RECORD",
        `Bed with code '${bedCode}' already exists in this tenant.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const record: BedRecord = {
      id: `bed_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      bedCode,
      wardName,
      bedType,
      floor: input?.floor ? sanitizeClinicalText(input.floor) : undefined,
      isIsolation: Boolean(input?.isIsolation),
      dailyRateStr: rateDec.toFixed(2),
      dailyRate: rateDec.toNumber(),
      status: initialStatus,
      currentAssignmentId: null,
      currentPatientId: null,
      currentPatientName: null,
      lastCleanedAt: initialStatus === "available" ? nowIso : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    state.beds.push(record);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);
    return record;
  }

  static async listBeds(tenantId: string): Promise<BedRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    return state.beds;
  }

  static async listBedAssignments(tenantId: string): Promise<BedAssignmentRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    return state.bedAssignments;
  }

  static async admitPatientToBed(
    tenantId: string,
    input: AdmitPatientInput,
    actorId?: string | null
  ): Promise<{ bed: BedRecord; assignment: BedAssignmentRecord }> {
    const cleanTenantId = validateTenantId(tenantId);
    const bedId = requireNonEmptyString(input?.bedId, "bedId");
    const admittedDate = input?.admittedAt
      ? parseIsoTimestamp(input.admittedAt, "admittedAt")
      : new Date();

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const bed = state.beds.find((b) => b.id === bedId || b.bedCode === bedId.toUpperCase());
    if (!bed) {
      throw new HealthcareVerticalError("BED_NOT_FOUND", `Bed '${bedId}' not found in this tenant.`, 404);
    }

    const patient = findPatientOrThrow(state, input?.patientId);

    // State machine guard: only 'available' beds may accept admissions
    if (bed.status !== "available") {
      throw new HealthcareVerticalError(
        "BED_ALREADY_OCCUPIED",
        bed.status === "occupied"
          ? `Bed ${bed.bedCode} is already occupied and cannot be double-assigned.`
          : `Bed ${bed.bedCode} is currently '${bed.status}' and must be available before admitting a patient.`,
        409,
        {
          bedId: bed.id,
          bedCode: bed.bedCode,
          currentStatus: bed.status,
          currentPatientId: bed.currentPatientId,
        }
      );
    }

    const nowIso = new Date().toISOString();
    const assignment: BedAssignmentRecord = {
      id: `bed_asgn_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      bedId: bed.id,
      bedCode: bed.bedCode,
      wardName: bed.wardName,
      patientId: patient.id,
      patientNumber: patient.patientNumber,
      patientName: patient.name,
      admittedAt: admittedDate.toISOString(),
      dischargedAt: null,
      dailyRateStr: bed.dailyRateStr,
      dailyRate: bed.dailyRate,
      billableDays: null,
      totalBedChargeStr: null,
      totalBedCharge: null,
      status: "admitted",
      notes: sanitizeClinicalText(input?.notes),
      dischargeNotes: "",
      billed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    bed.status = "occupied";
    bed.currentAssignmentId = assignment.id;
    bed.currentPatientId = patient.id;
    bed.currentPatientName = patient.name;
    bed.updatedAt = nowIso;

    state.bedAssignments.push(assignment);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);

    return { bed, assignment };
  }

  static async dischargeBed(
    tenantId: string,
    assignmentId: string,
    input: DischargeBedInput = {},
    actorId?: string | null
  ): Promise<{ bed: BedRecord; assignment: BedAssignmentRecord }> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanAssignmentId = requireNonEmptyString(assignmentId, "assignmentId");
    const dischargedDate = input?.dischargedAt
      ? parseIsoTimestamp(input.dischargedAt, "dischargedAt")
      : new Date();

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const assignment = state.bedAssignments.find((a) => a.id === cleanAssignmentId);
    if (!assignment) {
      throw new HealthcareVerticalError(
        "ASSIGNMENT_NOT_FOUND",
        `Bed assignment '${cleanAssignmentId}' not found in this tenant.`,
        404
      );
    }

    if (assignment.status === "discharged") {
      throw new HealthcareVerticalError(
        "ASSIGNMENT_ALREADY_DISCHARGED",
        `Bed assignment '${cleanAssignmentId}' has already been discharged.`,
        409
      );
    }

    const admittedDate = new Date(assignment.admittedAt);
    const diffMs = dischargedDate.getTime() - admittedDate.getTime();
    if (diffMs < 0) {
      throw new HealthcareVerticalError(
        "INVALID_DISCHARGE_TIME",
        "dischargedAt cannot be earlier than admittedAt.",
        400
      );
    }

    // Exact Decimal.js multi-day bed billing calculation (minimum 1 billable inpatient day, ceiling partial days)
    const rawDays = new Decimal(diffMs).div(MS_PER_DAY);
    const billableDaysDec = rawDays.lte(0) ? new Decimal(1) : rawDays.ceil();
    const totalChargeDec = new Decimal(assignment.dailyRateStr)
      .times(billableDaysDec)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const nowIso = new Date().toISOString();
    assignment.dischargedAt = dischargedDate.toISOString();
    assignment.billableDays = billableDaysDec.toNumber();
    assignment.totalBedChargeStr = totalChargeDec.toFixed(2);
    assignment.totalBedCharge = totalChargeDec.toNumber();
    assignment.status = "discharged";
    assignment.dischargeNotes = sanitizeClinicalText(input?.dischargeNotes);
    assignment.updatedAt = nowIso;

    const bed = state.beds.find((b) => b.id === assignment.bedId);
    if (!bed) {
      throw new HealthcareVerticalError("BED_NOT_FOUND", `Associated bed '${assignment.bedId}' not found.`, 404);
    }

    // Mandatory post-discharge sanitization state before bed can be reused
    bed.status = "cleaning";
    bed.currentAssignmentId = null;
    bed.currentPatientId = null;
    bed.currentPatientName = null;
    bed.updatedAt = nowIso;

    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);
    return { bed, assignment };
  }

  static async markBedCleaned(
    tenantId: string,
    bedId: string,
    actorId?: string | null
  ): Promise<BedRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanBedId = requireNonEmptyString(bedId, "bedId");
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);

    const bed = state.beds.find((b) => b.id === cleanBedId || b.bedCode === cleanBedId.toUpperCase());
    if (!bed) {
      throw new HealthcareVerticalError("BED_NOT_FOUND", `Bed '${cleanBedId}' not found in this tenant.`, 404);
    }

    if (bed.status === "occupied") {
      throw new HealthcareVerticalError(
        "BED_ALREADY_OCCUPIED",
        `Bed ${bed.bedCode} is currently occupied and must be discharged before cleaning.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    bed.status = "available";
    bed.lastCleanedAt = nowIso;
    bed.updatedAt = nowIso;

    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);
    return bed;
  }

  // ── 6. Pharmacy FEFO (First-Expired, First-Out) Dispensing ────────────────

  static async addMedicineBatch(
    tenantId: string,
    input: AddMedicineBatchInput,
    actorId?: string | null
  ): Promise<MedicineBatchRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const medicineName = sanitizeClinicalText(
      requireNonEmptyString(input?.medicineName, "medicineName")
    );
    const sku = requireNonEmptyString(input?.sku, "sku").toUpperCase();
    const batchNumber = requireNonEmptyString(input?.batchNumber, "batchNumber").toUpperCase();
    const expiresDate = parseIsoTimestamp(input?.expiresAt, "expiresAt");
    const quantity = parsePositiveInteger(input?.quantity, "quantity");
    const unitPriceDec = parseNonNegativeDecimal(input?.unitPrice, "unitPrice");

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const duplicate = state.medicineBatches.find(
      (b) =>
        b.sku.toUpperCase() === sku &&
        b.batchNumber.toUpperCase() === batchNumber
    );
    if (duplicate) {
      throw new HealthcareVerticalError(
        "DUPLICATE_RECORD",
        `Batch '${batchNumber}' for SKU '${sku}' already exists.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const stored: StoredMedicineBatchRecord = {
      id: `med_batch_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      medicineName,
      sku,
      batchNumber,
      expiresAt: expiresDate.toISOString(),
      initialQuantity: quantity,
      quantityRemaining: quantity,
      unitPriceStr: unitPriceDec.toFixed(2),
      unitPrice: unitPriceDec.toNumber(),
      requiresPrescription: Boolean(input?.requiresPrescription),
      dosageUnit: input?.dosageUnit ? sanitizeClinicalText(input.dosageUnit) : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    state.medicineBatches.push(stored);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);

    const { unitPriceStr: _unitPriceStr, ...rest } = stored;
    return {
      ...rest,
      isExpired: expiresDate.getTime() <= Date.now(),
    };
  }

  static async listMedicineBatches(
    tenantId: string,
    referenceDate?: string
  ): Promise<MedicineBatchRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const refMs = referenceDate ? parseIsoTimestamp(referenceDate, "referenceDate").getTime() : Date.now();
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);

    return [...state.medicineBatches]
      .sort((a, b) => {
        const skuCmp = a.sku.localeCompare(b.sku);
        if (skuCmp !== 0) return skuCmp;
        return Date.parse(a.expiresAt) - Date.parse(b.expiresAt);
      })
      .map((stored) => {
        const { unitPriceStr: _unitPriceStr, ...rest } = stored;
        return {
          ...rest,
          isExpired: Date.parse(stored.expiresAt) <= refMs,
        };
      });
  }

  static async listDispensations(
    tenantId: string,
    patientId?: string
  ): Promise<PharmacyDispensationRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    if (patientId && patientId.trim()) {
      const target = patientId.trim();
      return state.dispensations.filter(
        (d) => d.patientId === target || d.patientNumber === target
      );
    }
    return state.dispensations;
  }

  static async dispenseMedicine(
    tenantId: string,
    input: DispenseMedicineInput,
    actorId?: string | null
  ): Promise<PharmacyDispensationRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const sku = requireNonEmptyString(input?.sku, "sku").toUpperCase();
    const requestedQuantity = parsePositiveInteger(input?.quantity, "quantity");
    const refDate = input?.referenceDate
      ? parseIsoTimestamp(input.referenceDate, "referenceDate")
      : new Date();
    const refMs = refDate.getTime();

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const patient = findPatientOrThrow(state, input?.patientId);

    const matchingBatches = state.medicineBatches.filter((b) => b.sku.toUpperCase() === sku);

    // Strictly separate valid non-expired batches from expired stock
    const validBatches = matchingBatches
      .filter((b) => b.quantityRemaining > 0 && Date.parse(b.expiresAt) > refMs)
      .sort((a, b) => {
        const expDiff = Date.parse(a.expiresAt) - Date.parse(b.expiresAt);
        if (expDiff !== 0) return expDiff;
        return a.createdAt.localeCompare(b.createdAt);
      });

    const expiredBatchesWithStock = matchingBatches.filter(
      (b) => b.quantityRemaining > 0 && Date.parse(b.expiresAt) <= refMs
    );

    if (validBatches.length === 0 && expiredBatchesWithStock.length > 0) {
      throw new HealthcareVerticalError(
        "EXPIRED_BATCH_BLOCKED",
        `Dispensing blocked by FEFO policy: all remaining batches for SKU '${sku}' are expired.`,
        422,
        {
          sku,
          expiredBatches: expiredBatchesWithStock.map((b) => ({
            batchNumber: b.batchNumber,
            expiresAt: b.expiresAt,
            quantityRemaining: b.quantityRemaining,
          })),
        }
      );
    }

    const totalValidQuantity = validBatches.reduce((sum, b) => sum + b.quantityRemaining, 0);
    if (totalValidQuantity < requestedQuantity) {
      throw new HealthcareVerticalError(
        "INSUFFICIENT_STOCK",
        `Insufficient non-expired stock for SKU '${sku}': requested ${requestedQuantity}, available ${totalValidQuantity}.`,
        422,
        {
          sku,
          requestedQuantity,
          availableQuantity: totalValidQuantity,
          expiredQuantity: expiredBatchesWithStock.reduce((sum, b) => sum + b.quantityRemaining, 0),
        }
      );
    }

    // FEFO allocation across earliest non-expired batches with Decimal.js accounting
    const nowIso = new Date().toISOString();
    let remaining = requestedQuantity;
    let totalChargeDec = new Decimal(0);
    const allocations: DispensedBatchAllocation[] = [];

    for (const batch of validBatches) {
      if (remaining <= 0) break;
      const take = Math.min(batch.quantityRemaining, remaining);
      batch.quantityRemaining -= take;
      batch.updatedAt = nowIso;
      remaining -= take;

      const lineTotalDec = new Decimal(batch.unitPriceStr)
        .times(take)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      totalChargeDec = totalChargeDec.plus(lineTotalDec);

      allocations.push({
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        medicineName: batch.medicineName,
        expiresAt: batch.expiresAt,
        quantityDispensed: take,
        unitPrice: batch.unitPrice,
        lineTotal: lineTotalDec.toNumber(),
      });
    }

    totalChargeDec = totalChargeDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const dispensation: PharmacyDispensationRecord = {
      id: `disp_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      patientId: patient.id,
      patientNumber: patient.patientNumber,
      patientName: patient.name,
      sku,
      medicineName: allocations[0]?.medicineName || sku,
      quantityDispensed: requestedQuantity,
      dispensedBatchNumbers: allocations.map((a) => a.batchNumber),
      allocations,
      totalChargeStr: totalChargeDec.toFixed(2),
      totalCharge: totalChargeDec.toNumber(),
      prescribedByDoctorId: input?.prescribedByDoctorId
        ? String(input.prescribedByDoctorId).trim()
        : undefined,
      prescriptionNumber: input?.prescriptionNumber
        ? String(input.prescriptionNumber).trim()
        : undefined,
      dispensedAt: refDate.toISOString(),
      billed: false,
    };

    state.dispensations.push(dispensation);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);
    return dispensation;
  }

  // ── 7. Lab / Radiology Orders ─────────────────────────────────────────────

  static async orderLabTest(
    tenantId: string,
    input: OrderLabTestInput,
    actorId?: string | null
  ): Promise<LabTestOrderRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const testName = sanitizeClinicalText(requireNonEmptyString(input?.testName, "testName"));
    const modality = input?.modality;
    if (modality !== "lab" && modality !== "radiology") {
      throw new HealthcareVerticalError(
        "INVALID_INPUT",
        "modality must be 'lab' or 'radiology'.",
        400
      );
    }
    const costDec = parseNonNegativeDecimal(input?.cost, "cost");

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const patient = findPatientOrThrow(state, input?.patientId);

    const now = new Date();
    const nowIso = now.toISOString();
    state.counters.labOrder += 1;
    const prefix = modality === "radiology" ? "RAD" : "LAB";
    const orderNumber = formatSequentialCode(prefix, state.counters.labOrder, now);

    const order: LabTestOrderRecord = {
      id: `lab_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      orderNumber,
      patientId: patient.id,
      patientNumber: patient.patientNumber,
      patientName: patient.name,
      testName,
      modality,
      costStr: costDec.toFixed(2),
      cost: costDec.toNumber(),
      status: "requested",
      orderedByDoctorId: input?.orderedByDoctorId
        ? String(input.orderedByDoctorId).trim()
        : undefined,
      notes: sanitizeClinicalText(input?.notes),
      resultSummary: "",
      billed: false,
      requestedAt: nowIso,
      completedAt: null,
      updatedAt: nowIso,
    };

    state.labOrders.push(order);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);
    return order;
  }

  static async listLabTests(
    tenantId: string,
    filters?: { patientId?: string; modality?: LabModality; status?: LabTestStatus }
  ): Promise<LabTestOrderRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    let orders = state.labOrders;
    if (filters?.patientId) {
      const pid = filters.patientId.trim();
      orders = orders.filter((o) => o.patientId === pid || o.patientNumber === pid);
    }
    if (filters?.modality) {
      orders = orders.filter((o) => o.modality === filters.modality);
    }
    if (filters?.status) {
      orders = orders.filter((o) => o.status === filters.status);
    }
    return orders;
  }

  static async updateLabTestStatus(
    tenantId: string,
    orderId: string,
    input: UpdateLabTestStatusInput,
    actorId?: string | null
  ): Promise<LabTestOrderRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const cleanOrderId = requireNonEmptyString(orderId, "orderId");
    const nextStatus = input?.status;
    if (!LAB_STATUS_SEQUENCE.includes(nextStatus)) {
      throw new HealthcareVerticalError(
        "INVALID_INPUT",
        `Invalid lab status '${String(nextStatus)}'. Expected one of: ${LAB_STATUS_SEQUENCE.join(", ")}.`,
        400
      );
    }

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const order = state.labOrders.find(
      (o) => o.id === cleanOrderId || o.orderNumber === cleanOrderId
    );
    if (!order) {
      throw new HealthcareVerticalError(
        "LAB_ORDER_NOT_FOUND",
        `Lab/radiology order '${cleanOrderId}' not found in this tenant.`,
        404
      );
    }

    const currentIdx = LAB_STATUS_SEQUENCE.indexOf(order.status);
    const nextIdx = LAB_STATUS_SEQUENCE.indexOf(nextStatus);
    if (nextIdx !== currentIdx + 1) {
      throw new HealthcareVerticalError(
        "INVALID_STATUS_TRANSITION",
        `Invalid lab test transition from '${order.status}' to '${nextStatus}'. Expected strict lifecycle: ${LAB_STATUS_SEQUENCE.join(" -> ")}.`,
        422,
        {
          currentStatus: order.status,
          requestedStatus: nextStatus,
          expectedNextStatus: LAB_STATUS_SEQUENCE[currentIdx + 1] ?? null,
        }
      );
    }

    const nowIso = new Date().toISOString();
    order.status = nextStatus;
    if (input?.resultSummary !== undefined) {
      order.resultSummary = sanitizeClinicalText(input.resultSummary);
    }
    if (nextStatus === "completed") {
      order.completedAt = nowIso;
    }
    order.updatedAt = nowIso;

    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);
    return order;
  }

  // ── 8. Blood Bank & ABO/Rh Transfusion Compatibility Matrix ───────────────

  static async addBloodUnit(
    tenantId: string,
    input: AddBloodUnitInput,
    actorId?: string | null
  ): Promise<BloodUnitRecord> {
    const cleanTenantId = validateTenantId(tenantId);
    const bloodGroup = normalizeBloodGroup(input?.bloodGroup);
    const bagNumber = requireNonEmptyString(input?.bagNumber, "bagNumber").toUpperCase();
    const expiresDate = parseIsoTimestamp(input?.expiresAt, "expiresAt");
    const volumeMl = parsePositiveInteger(input?.volumeMl, "volumeMl");
    const componentType = input?.componentType ?? "packed_rbc";

    if (!["whole_blood", "packed_rbc", "plasma", "platelets"].includes(componentType)) {
      throw new HealthcareVerticalError(
        "INVALID_INPUT",
        "componentType must be 'whole_blood', 'packed_rbc', 'plasma', or 'platelets'.",
        400
      );
    }

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const duplicate = state.bloodUnits.find(
      (u) => u.bagNumber.toUpperCase() === bagNumber
    );
    if (duplicate) {
      throw new HealthcareVerticalError(
        "DUPLICATE_RECORD",
        `Blood unit bag '${bagNumber}' is already registered.`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const stored: StoredBloodUnitRecord = {
      id: `bld_${crypto.randomBytes(6).toString("hex")}`,
      tenantId: cleanTenantId,
      bloodGroup,
      bagNumber,
      expiresAt: expiresDate.toISOString(),
      volumeMl,
      donorRef: input?.donorRef ? sanitizeClinicalText(input.donorRef) : undefined,
      componentType,
      status: "available",
      transfusedToPatientId: null,
      transfusedToPatientNumber: null,
      transfusedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    state.bloodUnits.push(stored);
    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);

    return {
      ...stored,
      isExpired: expiresDate.getTime() <= Date.now(),
    };
  }

  static async listBloodUnits(
    tenantId: string,
    referenceDate?: string
  ): Promise<BloodUnitRecord[]> {
    const cleanTenantId = validateTenantId(tenantId);
    const refMs = referenceDate ? parseIsoTimestamp(referenceDate, "referenceDate").getTime() : Date.now();
    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    return state.bloodUnits.map((u) => ({
      ...u,
      isExpired: Date.parse(u.expiresAt) <= refMs,
    }));
  }

  static async transfuseBloodUnit(
    tenantId: string,
    input: TransfuseBloodUnitInput,
    actorId?: string | null
  ): Promise<TransfusionResult> {
    const cleanTenantId = validateTenantId(tenantId);
    const unitId = requireNonEmptyString(input?.unitId, "unitId");
    const refDate = input?.referenceDate
      ? parseIsoTimestamp(input.referenceDate, "referenceDate")
      : new Date();
    const refMs = refDate.getTime();

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const patient = findPatientOrThrow(state, input?.patientId);

    const unit = state.bloodUnits.find(
      (u) => u.id === unitId || u.bagNumber === unitId.toUpperCase()
    );
    if (!unit) {
      throw new HealthcareVerticalError(
        "BLOOD_UNIT_NOT_FOUND",
        `Blood unit '${unitId}' not found in this tenant.`,
        404
      );
    }

    if (unit.status !== "available") {
      throw new HealthcareVerticalError(
        "BLOOD_UNIT_UNAVAILABLE",
        `Blood unit '${unit.bagNumber}' is currently '${unit.status}' and cannot be transfused.`,
        409,
        { unitId: unit.id, bagNumber: unit.bagNumber, status: unit.status }
      );
    }

    // Clinical safety guard 1: Block expired blood units
    if (Date.parse(unit.expiresAt) <= refMs) {
      throw new HealthcareVerticalError(
        "BLOOD_UNIT_EXPIRED",
        `Transfusion blocked: blood unit '${unit.bagNumber}' (${unit.bloodGroup}) expired on ${unit.expiresAt}.`,
        422,
        {
          unitId: unit.id,
          bagNumber: unit.bagNumber,
          bloodGroup: unit.bloodGroup,
          expiresAt: unit.expiresAt,
        }
      );
    }

    // Clinical safety guard 2: Enforce exact ABO/Rh compatibility matrix
    if (!isBloodTypeCompatible(unit.bloodGroup, patient.bloodGroup)) {
      throw new HealthcareVerticalError(
        "BLOOD_TYPE_INCOMPATIBLE",
        `Transfusion blocked: donor blood group '${unit.bloodGroup}' is incompatible with recipient blood group '${patient.bloodGroup}'.`,
        422,
        {
          donorBloodGroup: unit.bloodGroup,
          recipientBloodGroup: patient.bloodGroup,
          compatibleRecipientsForDonor: [...BLOOD_COMPATIBILITY_MATRIX[unit.bloodGroup]],
        }
      );
    }

    const transfusedAt = refDate.toISOString();
    unit.status = "transfused";
    unit.transfusedToPatientId = patient.id;
    unit.transfusedToPatientNumber = patient.patientNumber;
    unit.transfusedAt = transfusedAt;
    unit.administeredBy = input?.administeredBy
      ? sanitizeClinicalText(input.administeredBy)
      : actorId || undefined;
    unit.notes = input?.notes ? sanitizeClinicalText(input.notes) : undefined;
    unit.updatedAt = new Date().toISOString();

    await HealthcareVerticalService.store.saveState(cleanTenantId, state, actorId);

    return {
      unit: {
        ...unit,
        isExpired: false,
      },
      patientId: patient.id,
      patientNumber: patient.patientNumber,
      patientName: patient.name,
      donorBloodGroup: unit.bloodGroup,
      recipientBloodGroup: patient.bloodGroup,
      compatible: true,
      transfusedAt,
    };
  }

  // ── 9. Unified Encounter Billing (Decimal.js) ─────────────────────────────

  static async generateEncounterBill(
    tenantId: string,
    patientId: string,
    options?: {
      taxRatePercent?: number | string;
      currency?: string;
      markAsBilled?: boolean;
      actorId?: string | null;
    }
  ): Promise<EncounterBill> {
    const cleanTenantId = validateTenantId(tenantId);
    const taxRateDec =
      options?.taxRatePercent !== undefined
        ? parseNonNegativeDecimal(options.taxRatePercent, "taxRatePercent")
        : new Decimal(0);

    const state = await HealthcareVerticalService.store.loadState(cleanTenantId);
    const patient = findPatientOrThrow(state, patientId);

    const lineItems: EncounterBillLineItem[] = [];
    let consultationDec = new Decimal(0);
    let inpatientBedDec = new Decimal(0);
    let labAndRadiologyDec = new Decimal(0);
    let pharmacyDec = new Decimal(0);

    // 1. Unbilled non-cancelled outpatient appointments
    const unbilledAppointments = state.appointments.filter(
      (a) => a.patientId === patient.id && a.status !== "cancelled" && !a.billed
    );
    for (const apt of unbilledAppointments) {
      const amountDec = new Decimal(apt.consultationFeeStr).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      consultationDec = consultationDec.plus(amountDec);
      lineItems.push({
        id: `li_apt_${apt.id}`,
        category: "consultation",
        referenceId: apt.appointmentNumber,
        description: `Outpatient Consultation — Dr. ${apt.doctorName} (${apt.appointmentNumber})`,
        quantity: 1,
        unitPrice: amountDec.toNumber(),
        amount: amountDec.toNumber(),
      });
    }

    // 2. Unbilled discharged inpatient bed assignments
    const unbilledBeds = state.bedAssignments.filter(
      (a) =>
        a.patientId === patient.id &&
        a.status === "discharged" &&
        !a.billed &&
        a.totalBedChargeStr !== null
    );
    for (const assign of unbilledBeds) {
      const amountDec = new Decimal(assign.totalBedChargeStr!).toDecimalPlaces(
        2,
        Decimal.ROUND_HALF_UP
      );
      inpatientBedDec = inpatientBedDec.plus(amountDec);
      lineItems.push({
        id: `li_bed_${assign.id}`,
        category: "inpatient_bed",
        referenceId: assign.id,
        description: `Inpatient Bed ${assign.bedCode} (${assign.wardName}) — ${assign.billableDays} day(s)`,
        quantity: assign.billableDays || 1,
        unitPrice: assign.dailyRate,
        amount: amountDec.toNumber(),
      });
    }

    // 3. Unbilled completed lab & radiology orders
    const unbilledLabs = state.labOrders.filter(
      (o) => o.patientId === patient.id && o.status === "completed" && !o.billed
    );
    for (const order of unbilledLabs) {
      const amountDec = new Decimal(order.costStr).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      labAndRadiologyDec = labAndRadiologyDec.plus(amountDec);
      lineItems.push({
        id: `li_lab_${order.id}`,
        category: order.modality === "radiology" ? "radiology" : "lab",
        referenceId: order.orderNumber,
        description: `${order.modality === "radiology" ? "Radiology" : "Lab"} — ${order.testName} (${order.orderNumber})`,
        quantity: 1,
        unitPrice: amountDec.toNumber(),
        amount: amountDec.toNumber(),
      });
    }

    // 4. Unbilled pharmacy dispensations
    const unbilledDispensations = state.dispensations.filter(
      (d) => d.patientId === patient.id && !d.billed
    );
    for (const disp of unbilledDispensations) {
      const amountDec = new Decimal(disp.totalChargeStr).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      const unitAvgDec = amountDec
        .div(disp.quantityDispensed)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      pharmacyDec = pharmacyDec.plus(amountDec);
      lineItems.push({
        id: `li_rx_${disp.id}`,
        category: "pharmacy",
        referenceId: disp.id,
        description: `Pharmacy — ${disp.medicineName} (${disp.sku}) x${disp.quantityDispensed} [${disp.dispensedBatchNumbers.join(", ")}]`,
        quantity: disp.quantityDispensed,
        unitPrice: unitAvgDec.toNumber(),
        amount: amountDec.toNumber(),
      });
    }

    const subtotalDec = consultationDec
      .plus(inpatientBedDec)
      .plus(labAndRadiologyDec)
      .plus(pharmacyDec)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const taxAmountDec = subtotalDec
      .times(taxRateDec)
      .div(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const totalAmountDec = subtotalDec
      .plus(taxAmountDec)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const now = new Date();
    let billSeq = state.counters.encounterBill + 1;

    if (options?.markAsBilled) {
      state.counters.encounterBill = billSeq;
      for (const apt of unbilledAppointments) apt.billed = true;
      for (const assign of unbilledBeds) assign.billed = true;
      for (const order of unbilledLabs) order.billed = true;
      for (const disp of unbilledDispensations) disp.billed = true;
      await HealthcareVerticalService.store.saveState(cleanTenantId, state, options.actorId);
    }

    return {
      billNumber: formatSequentialCode("ENC", billSeq, now),
      tenantId: cleanTenantId,
      patientId: patient.id,
      patientNumber: patient.patientNumber,
      patientName: patient.name,
      bloodGroup: patient.bloodGroup,
      generatedAt: now.toISOString(),
      currency: options?.currency ? String(options.currency).trim().toUpperCase() : "USD",
      lineItems,
      breakdown: {
        consultation: consultationDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
        inpatientBed: inpatientBedDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
        labAndRadiology: labAndRadiologyDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
        pharmacy: pharmacyDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
      },
      subtotal: subtotalDec.toNumber(),
      taxRatePercent: taxRateDec.toNumber(),
      taxAmount: taxAmountDec.toNumber(),
      totalAmount: totalAmountDec.toNumber(),
    };
  }
}
