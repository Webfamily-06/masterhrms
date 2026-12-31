import { z } from "zod";

// PAN Regex: 5 uppercase letters, 4 digits, 1 uppercase letter (e.g. ABCDE1234F)
export const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

// Aadhaar Regex: exactly 12 digits (UIDAI numbers start with 2-9) or formatted with spaces / hyphens
export const aadhaarRegex = /^[2-9](?:\d{11}|\d{3}[ -]\d{4}[ -]\d{4})$/;

// Official UIDAI Verhoeff dihedral group D5 checksum tables (FIX-046)
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function isValidAadhaarVerhoeff(value: string | null | undefined): boolean {
  if (!value) return true;
  const digits = String(value).replace(/[\s-]/g, "");
  if (!/^[2-9]\d{11}$/.test(digits)) return false;
  let c = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = Number(digits[digits.length - 1 - i]);
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][d]];
  }
  return c === 0;
}

export const bankAccountRegex = /^\d{9,18}$/;
export const MAX_SALARY_INR = 9_999_999_999;

// IFSC Regex: 4 uppercase alphabets, '0', then 6 alphanumeric characters (e.g. SBIN0001234)
export const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;

// E.164 Phone Regex: International format (+ followed by 1 to 15 digits)
export const E164_PHONE_REGEX = /^\+[1-9]\d{1,14}$/;

// Indian Postal PIN Code Regex: 6 digits, non-zero starting digit
export const PIN_CODE_REGEX = /^[1-9][0-9]{5}$/;

/**
 * Normalizes phone numbers to standard E.164 format.
 * Automatically prefixes Indian 10-digit mobile numbers with '+91'.
 */
export function normalizePhoneE164(phone: unknown): string | null {
  if (phone === null || phone === undefined) return null;
  if (typeof phone !== "string") return null;
  const trimmed = phone.trim();
  if (!trimmed) return null;

  // Strip spaces, hyphens, dots, and parentheses
  const clean = trimmed.replace(/[\s\-\(\)\.]/g, "");

  // 10-digit Indian number starting with 6, 7, 8, or 9
  if (/^[6-9]\d{9}$/.test(clean)) {
    return `+91${clean}`;
  }
  // 11-digit starting with 0 (e.g. 09876543210)
  if (/^0[6-9]\d{9}$/.test(clean)) {
    return `+91${clean.substring(1)}`;
  }
  // 12-digit starting with 91 without plus (e.g. 919876543210)
  if (/^91[6-9]\d{9}$/.test(clean)) {
    return `+${clean}`;
  }
  // Already in international format with '+'
  if (clean.startsWith("+")) {
    return clean;
  }
  // Default digits
  return /^\d+$/.test(clean) ? `+${clean}` : clean;
}

// Age calculation helper
function isAtLeast18YearsOld(dobStr: string | Date): boolean {
  const dob = new Date(dobStr);
  if (isNaN(dob.getTime())) return false;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age >= 18;
}

const GENDER_MAP: Record<string, "Male" | "Female" | "Other" | "Prefer not to say"> = {
  male: "Male",
  female: "Female",
  other: "Other",
  "prefer not to say": "Prefer not to say",
  prefer_not_to_say: "Prefer not to say",
};

const MARITAL_STATUS_MAP: Record<string, "Single" | "Married" | "Divorced" | "Widowed"> = {
  single: "Single",
  married: "Married",
  divorced: "Divorced",
  widowed: "Widowed",
};

function normalizeGenderInput(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  const s = String(val).trim();
  if (!s) return null;
  return GENDER_MAP[s.toLowerCase()] ?? s;
}

function normalizeMaritalStatusInput(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  const s = String(val).trim();
  if (!s) return null;
  return MARITAL_STATUS_MAP[s.toLowerCase()] ?? s;
}

function normalizeBloodGroupInput(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  const s = String(val).trim();
  if (!s || s === "Unknown / Not Provided" || s === "none") return null;
  return s;
}

export const createEmployeeSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(100, "First name cannot exceed 100 characters"),
  lastName: z.string().trim().min(1, "Last name is required").max(100, "Last name cannot exceed 100 characters"),
  email: z.string().trim().email("Invalid email address format").toLowerCase(),
  phone: z
    .union([z.string(), z.null(), z.undefined()])
    .transform(normalizePhoneE164)
    .refine((val) => val === null || val === undefined || E164_PHONE_REGEX.test(val), {
      message: "Phone number must conform to E.164 international standard (e.g. +919876543210)",
    })
    .optional(),
  employeeCode: z.string().trim().max(50).nullable().optional(),
  departmentId: z.string().uuid("Invalid department ID").nullable().optional(),
  designationId: z.string().uuid("Invalid designation ID").nullable().optional(),
  branchId: z.string().uuid("Invalid branch ID").nullable().optional(),
  shiftId: z.string().uuid("Invalid shift ID").nullable().optional(),
  reportingToId: z.string().uuid("Invalid reporting manager ID").nullable().optional(),
  managerId: z.string().uuid("Invalid reporting manager ID").nullable().optional(),
  // FIX-021: Match Prisma enum EmploymentType strictly to prevent runtime Prisma errors
  employmentType: z.enum(["full_time", "part_time", "contract", "intern", "fixed_term"]).optional().default("full_time"),
  contractEndDate: z.union([z.string(), z.date()]).nullable().optional(),
  appointmentLetterIssuedAt: z.union([z.string(), z.date()]).nullable().optional(),
  appointmentLetterNumber: z.string().trim().max(80).nullable().optional(),
  joinedAt: z.union([z.string(), z.date()]).optional(),
  salary: z.union([z.number(), z.string()]).transform((val) => Number(val)).refine((num) => !isNaN(num) && num >= 0 && num <= MAX_SALARY_INR, {
    message: "Salary must be a non-negative number below ₹10,000,000,000",
  }).optional(),
  dateOfBirth: z.union([z.string(), z.date()]).refine((dob) => isAtLeast18YearsOld(dob), {
    message: "Employee must be at least 18 years old",
  }).nullable().optional(),
  gender: z
    .union([z.string(), z.null(), z.undefined()])
    .transform(normalizeGenderInput)
    .pipe(z.enum(["Male", "Female", "Other", "Prefer not to say"]).nullable().optional()),
  maritalStatus: z
    .union([z.string(), z.null(), z.undefined()])
    .transform(normalizeMaritalStatusInput)
    .pipe(z.enum(["Single", "Married", "Divorced", "Widowed"]).nullable().optional()),
  bloodGroup: z
    .union([z.string(), z.null(), z.undefined()])
    .transform(normalizeBloodGroupInput)
    .pipe(z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).nullable().optional()),

  // Statutory & Bank validations
  pan: z.string().trim().toUpperCase().regex(panRegex, "Invalid PAN format (expected e.g. ABCDE1234F)").nullable().optional().or(z.literal("")),
  aadhaar: z
    .string()
    .trim()
    .regex(aadhaarRegex, "Invalid Aadhaar format (expected 12 digits starting with 2–9)")
    .refine((val) => isValidAadhaarVerhoeff(val), {
      message: "Invalid Aadhaar number (UIDAI Verhoeff checksum failed)",
    })
    .nullable()
    .optional()
    .or(z.literal("")),
  uan: z.string().trim().regex(/^\d{12}$/, "Invalid UAN format (expected 12 digits)").nullable().optional().or(z.literal("")),
  bankName: z.string().trim().max(100).nullable().optional(),
  bankAccount: z
    .string()
    .trim()
    .regex(bankAccountRegex, "Invalid bank account number (expected 9–18 numeric digits)")
    .nullable()
    .optional()
    .or(z.literal("")),
  confirmBankAccount: z
    .string()
    .trim()
    .regex(bankAccountRegex, "Confirm bank account number must be 9–18 numeric digits")
    .nullable()
    .optional()
    .or(z.literal("")),
  bankIfsc: z.string().trim().toUpperCase().regex(ifscRegex, "Invalid IFSC format (expected e.g. HDFC0001234)").nullable().optional().or(z.literal("")),
  bankBranch: z.string().trim().max(100).nullable().optional(),

  // Address fields
  addressLine1: z.string().trim().max(255).nullable().optional(),
  addressLine2: z.string().trim().max(255).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  district: z.string().trim().max(100).nullable().optional(),
  postalCode: z
    .string()
    .trim()
    .refine((val) => !val || /^[1-9][0-9]{5}$/.test(val) || /^[a-zA-Z0-9\s\-]{3,10}$/.test(val), {
      message: "Invalid postal code format",
    })
    .nullable()
    .optional(),
  emergencyContactName: z.string().trim().max(100).nullable().optional(),
  emergencyContactRelationship: z.string().trim().max(50).nullable().optional(),
  emergencyContactPhone: z
    .union([z.string(), z.null(), z.undefined()])
    .transform(normalizePhoneE164)
    .refine((val) => val === null || val === undefined || E164_PHONE_REGEX.test(val), {
      message: "Emergency contact phone must conform to E.164 international standard (e.g. +919876543210)",
    })
    .optional(),
})
  .passthrough()
  .refine(
    (data) => {
      if (data.confirmBankAccount && data.confirmBankAccount.trim() !== "") {
        return data.confirmBankAccount.trim() === String(data.bankAccount || "").trim();
      }
      return true;
    },
    {
      message: "Bank account number and confirmation do not match.",
      path: ["confirmBankAccount"],
    }
  );

export const updateEmployeeSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().min(1).max(100).optional(),
    email: z.string().trim().email().toLowerCase().optional(),
    bankAccount: z
      .string()
      .trim()
      .regex(bankAccountRegex, "Invalid bank account number (expected 9–18 numeric digits)")
      .nullable()
      .optional()
      .or(z.literal("")),
    confirmBankAccount: z
      .string()
      .trim()
      .regex(bankAccountRegex, "Confirm bank account number must be 9–18 numeric digits")
      .nullable()
      .optional()
      .or(z.literal("")),
    bankIfsc: z.string().trim().toUpperCase().regex(ifscRegex, "Invalid IFSC format (expected e.g. HDFC0001234)").nullable().optional().or(z.literal("")),
    pan: z.string().trim().toUpperCase().regex(panRegex, "Invalid PAN format (expected e.g. ABCDE1234F)").nullable().optional().or(z.literal("")),
    aadhaar: z
      .string()
      .trim()
      .regex(aadhaarRegex, "Invalid Aadhaar format (expected 12 digits starting with 2–9)")
      .refine((val) => isValidAadhaarVerhoeff(val), {
        message: "Invalid Aadhaar number (UIDAI Verhoeff checksum failed)",
      })
      .nullable()
      .optional()
      .or(z.literal("")),
  })
  .passthrough()
  .refine(
    (data) => {
      if (data.confirmBankAccount && data.confirmBankAccount.trim() !== "") {
        return data.confirmBankAccount.trim() === String(data.bankAccount || "").trim();
      }
      return true;
    },
    {
      message: "Bank account number and confirmation do not match.",
      path: ["confirmBankAccount"],
    }
  );

/**
 * FIX-046 + P4-HR01-001: Strict bulk CSV import schema rejecting unrecognized columns &
 * privilege-escalation mass-assignment keys (`userRole`, `workspaceRole`, `roleId`, `roles`, `permissions`, `tenantId`).
 */
export const UNAUTHORIZED_BULK_IMPORT_KEYS = new Set([
  "userRole",
  "workspaceRole",
  "roleId",
  "roles",
  "permissions",
  "isSuperAdmin",
  "tenantId",
]);

export const bulkEmployeeImportRowSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(100),
    lastName: z.string().trim().min(1, "Last name is required").max(100),
    email: z.string().trim().email("Invalid email format").toLowerCase(),
    employeeCode: z.string().trim().min(1).max(50).optional(),
    code: z.string().trim().min(1).max(50).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    position: z.string().trim().max(120).nullable().optional(),
    branch: z.string().trim().max(120).nullable().optional(),
    branchId: z.string().trim().max(64).nullable().optional(),
    department: z.string().trim().max(120).nullable().optional(),
    departmentId: z.string().trim().max(64).nullable().optional(),
    designation: z.string().trim().max(120).nullable().optional(),
    designationId: z.string().trim().max(64).nullable().optional(),
    managerId: z.string().trim().max(64).nullable().optional(),
    employmentType: z.enum(["full_time", "part_time", "contract", "intern", "fixed_term"]).optional(),
    status: z.enum(["active", "on_leave", "terminated"]).optional(),
    salary: z.union([z.number(), z.string()]).nullable().optional(),
    joinedAt: z.string().nullable().optional(),
    joinDate: z.string().nullable().optional(),
    pan: z.string().trim().toUpperCase().regex(panRegex).nullable().optional().or(z.literal("")),
    aadhaar: z
      .string()
      .trim()
      .regex(aadhaarRegex)
      .refine((v) => isValidAadhaarVerhoeff(v), "Invalid Aadhaar checksum")
      .nullable()
      .optional()
      .or(z.literal("")),
    bankAccount: z.string().trim().regex(bankAccountRegex).nullable().optional().or(z.literal("")),
    bankIfsc: z.string().trim().toUpperCase().regex(ifscRegex).nullable().optional().or(z.literal("")),
  })
  .strict();
