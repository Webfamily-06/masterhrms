"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bulkEmployeeImportRowSchema = exports.updateEmployeeSchema = exports.createEmployeeSchema = exports.PIN_CODE_REGEX = exports.E164_PHONE_REGEX = exports.ifscRegex = exports.MAX_SALARY_INR = exports.bankAccountRegex = exports.aadhaarRegex = exports.panRegex = void 0;
exports.isValidAadhaarVerhoeff = isValidAadhaarVerhoeff;
exports.normalizePhoneE164 = normalizePhoneE164;
const zod_1 = require("zod");
// PAN Regex: 5 uppercase letters, 4 digits, 1 uppercase letter (e.g. ABCDE1234F)
exports.panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
// Aadhaar Regex: exactly 12 digits (UIDAI numbers start with 2-9) or formatted with spaces / hyphens
exports.aadhaarRegex = /^[2-9](?:\d{11}|\d{3}[ -]\d{4}[ -]\d{4})$/;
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
function isValidAadhaarVerhoeff(value) {
    if (!value)
        return true;
    const digits = String(value).replace(/[\s-]/g, "");
    if (!/^[2-9]\d{11}$/.test(digits))
        return false;
    let c = 0;
    for (let i = 0; i < digits.length; i++) {
        const d = Number(digits[digits.length - 1 - i]);
        c = VERHOEFF_D[c][VERHOEFF_P[i % 8][d]];
    }
    return c === 0;
}
exports.bankAccountRegex = /^\d{9,18}$/;
exports.MAX_SALARY_INR = 9_999_999_999;
// IFSC Regex: 4 uppercase alphabets, '0', then 6 alphanumeric characters (e.g. SBIN0001234)
exports.ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
// E.164 Phone Regex: International format (+ followed by 1 to 15 digits)
exports.E164_PHONE_REGEX = /^\+[1-9]\d{1,14}$/;
// Indian Postal PIN Code Regex: 6 digits, non-zero starting digit
exports.PIN_CODE_REGEX = /^[1-9][0-9]{5}$/;
/**
 * Normalizes phone numbers to standard E.164 format.
 * Automatically prefixes Indian 10-digit mobile numbers with '+91'.
 */
function normalizePhoneE164(phone) {
    if (phone === null || phone === undefined)
        return null;
    if (typeof phone !== "string")
        return null;
    const trimmed = phone.trim();
    if (!trimmed)
        return null;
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
function isAtLeast18YearsOld(dobStr) {
    const dob = new Date(dobStr);
    if (isNaN(dob.getTime()))
        return false;
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
        age--;
    }
    return age >= 18;
}
const GENDER_MAP = {
    male: "Male",
    female: "Female",
    other: "Other",
    "prefer not to say": "Prefer not to say",
    prefer_not_to_say: "Prefer not to say",
};
const MARITAL_STATUS_MAP = {
    single: "Single",
    married: "Married",
    divorced: "Divorced",
    widowed: "Widowed",
};
function normalizeGenderInput(val) {
    if (val === undefined)
        return undefined;
    if (val === null)
        return null;
    const s = String(val).trim();
    if (!s)
        return null;
    return GENDER_MAP[s.toLowerCase()] ?? s;
}
function normalizeMaritalStatusInput(val) {
    if (val === undefined)
        return undefined;
    if (val === null)
        return null;
    const s = String(val).trim();
    if (!s)
        return null;
    return MARITAL_STATUS_MAP[s.toLowerCase()] ?? s;
}
function normalizeBloodGroupInput(val) {
    if (val === undefined)
        return undefined;
    if (val === null)
        return null;
    const s = String(val).trim();
    if (!s || s === "Unknown / Not Provided" || s === "none")
        return null;
    return s;
}
exports.createEmployeeSchema = zod_1.z.object({
    firstName: zod_1.z.string().trim().min(1, "First name is required").max(100, "First name cannot exceed 100 characters"),
    lastName: zod_1.z.string().trim().min(1, "Last name is required").max(100, "Last name cannot exceed 100 characters"),
    email: zod_1.z.string().trim().email("Invalid email address format").toLowerCase(),
    phone: zod_1.z
        .union([zod_1.z.string(), zod_1.z.null(), zod_1.z.undefined()])
        .transform(normalizePhoneE164)
        .refine((val) => val === null || val === undefined || exports.E164_PHONE_REGEX.test(val), {
        message: "Phone number must conform to E.164 international standard (e.g. +919876543210)",
    })
        .optional(),
    employeeCode: zod_1.z.string().trim().max(50).nullable().optional(),
    departmentId: zod_1.z.string().uuid("Invalid department ID").nullable().optional(),
    designationId: zod_1.z.string().uuid("Invalid designation ID").nullable().optional(),
    branchId: zod_1.z.string().uuid("Invalid branch ID").nullable().optional(),
    shiftId: zod_1.z.string().uuid("Invalid shift ID").nullable().optional(),
    reportingToId: zod_1.z.string().uuid("Invalid reporting manager ID").nullable().optional(),
    managerId: zod_1.z.string().uuid("Invalid reporting manager ID").nullable().optional(),
    // FIX-021: Match Prisma enum EmploymentType strictly to prevent runtime Prisma errors
    employmentType: zod_1.z.enum(["full_time", "part_time", "contract", "intern", "fixed_term"]).optional().default("full_time"),
    contractEndDate: zod_1.z.union([zod_1.z.string(), zod_1.z.date()]).nullable().optional(),
    appointmentLetterIssuedAt: zod_1.z.union([zod_1.z.string(), zod_1.z.date()]).nullable().optional(),
    appointmentLetterNumber: zod_1.z.string().trim().max(80).nullable().optional(),
    joinedAt: zod_1.z.union([zod_1.z.string(), zod_1.z.date()]).optional(),
    salary: zod_1.z.union([zod_1.z.number(), zod_1.z.string()]).transform((val) => Number(val)).refine((num) => !isNaN(num) && num >= 0 && num <= exports.MAX_SALARY_INR, {
        message: "Salary must be a non-negative number below ₹10,000,000,000",
    }).optional(),
    dateOfBirth: zod_1.z.union([zod_1.z.string(), zod_1.z.date()]).refine((dob) => isAtLeast18YearsOld(dob), {
        message: "Employee must be at least 18 years old",
    }).nullable().optional(),
    gender: zod_1.z
        .union([zod_1.z.string(), zod_1.z.null(), zod_1.z.undefined()])
        .transform(normalizeGenderInput)
        .pipe(zod_1.z.enum(["Male", "Female", "Other", "Prefer not to say"]).nullable().optional()),
    maritalStatus: zod_1.z
        .union([zod_1.z.string(), zod_1.z.null(), zod_1.z.undefined()])
        .transform(normalizeMaritalStatusInput)
        .pipe(zod_1.z.enum(["Single", "Married", "Divorced", "Widowed"]).nullable().optional()),
    bloodGroup: zod_1.z
        .union([zod_1.z.string(), zod_1.z.null(), zod_1.z.undefined()])
        .transform(normalizeBloodGroupInput)
        .pipe(zod_1.z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).nullable().optional()),
    // Statutory & Bank validations
    pan: zod_1.z.string().trim().toUpperCase().regex(exports.panRegex, "Invalid PAN format (expected e.g. ABCDE1234F)").nullable().optional().or(zod_1.z.literal("")),
    aadhaar: zod_1.z
        .string()
        .trim()
        .regex(exports.aadhaarRegex, "Invalid Aadhaar format (expected 12 digits starting with 2–9)")
        .refine((val) => isValidAadhaarVerhoeff(val), {
        message: "Invalid Aadhaar number (UIDAI Verhoeff checksum failed)",
    })
        .nullable()
        .optional()
        .or(zod_1.z.literal("")),
    uan: zod_1.z.string().trim().regex(/^\d{12}$/, "Invalid UAN format (expected 12 digits)").nullable().optional().or(zod_1.z.literal("")),
    bankName: zod_1.z.string().trim().max(100).nullable().optional(),
    bankAccount: zod_1.z
        .string()
        .trim()
        .regex(exports.bankAccountRegex, "Invalid bank account number (expected 9–18 numeric digits)")
        .nullable()
        .optional()
        .or(zod_1.z.literal("")),
    confirmBankAccount: zod_1.z
        .string()
        .trim()
        .regex(exports.bankAccountRegex, "Confirm bank account number must be 9–18 numeric digits")
        .nullable()
        .optional()
        .or(zod_1.z.literal("")),
    bankIfsc: zod_1.z.string().trim().toUpperCase().regex(exports.ifscRegex, "Invalid IFSC format (expected e.g. HDFC0001234)").nullable().optional().or(zod_1.z.literal("")),
    bankBranch: zod_1.z.string().trim().max(100).nullable().optional(),
    // Address fields
    addressLine1: zod_1.z.string().trim().max(255).nullable().optional(),
    addressLine2: zod_1.z.string().trim().max(255).nullable().optional(),
    city: zod_1.z.string().trim().max(100).nullable().optional(),
    district: zod_1.z.string().trim().max(100).nullable().optional(),
    postalCode: zod_1.z
        .string()
        .trim()
        .refine((val) => !val || /^[1-9][0-9]{5}$/.test(val) || /^[a-zA-Z0-9\s\-]{3,10}$/.test(val), {
        message: "Invalid postal code format",
    })
        .nullable()
        .optional(),
    emergencyContactName: zod_1.z.string().trim().max(100).nullable().optional(),
    emergencyContactRelationship: zod_1.z.string().trim().max(50).nullable().optional(),
    emergencyContactPhone: zod_1.z
        .union([zod_1.z.string(), zod_1.z.null(), zod_1.z.undefined()])
        .transform(normalizePhoneE164)
        .refine((val) => val === null || val === undefined || exports.E164_PHONE_REGEX.test(val), {
        message: "Emergency contact phone must conform to E.164 international standard (e.g. +919876543210)",
    })
        .optional(),
})
    .passthrough()
    .refine((data) => {
    if (data.confirmBankAccount && data.confirmBankAccount.trim() !== "") {
        return data.confirmBankAccount.trim() === String(data.bankAccount || "").trim();
    }
    return true;
}, {
    message: "Bank account number and confirmation do not match.",
    path: ["confirmBankAccount"],
});
exports.updateEmployeeSchema = zod_1.z
    .object({
    firstName: zod_1.z.string().trim().min(1).max(100).optional(),
    lastName: zod_1.z.string().trim().min(1).max(100).optional(),
    email: zod_1.z.string().trim().email().toLowerCase().optional(),
    bankAccount: zod_1.z
        .string()
        .trim()
        .regex(exports.bankAccountRegex, "Invalid bank account number (expected 9–18 numeric digits)")
        .nullable()
        .optional()
        .or(zod_1.z.literal("")),
    confirmBankAccount: zod_1.z
        .string()
        .trim()
        .regex(exports.bankAccountRegex, "Confirm bank account number must be 9–18 numeric digits")
        .nullable()
        .optional()
        .or(zod_1.z.literal("")),
    bankIfsc: zod_1.z.string().trim().toUpperCase().regex(exports.ifscRegex, "Invalid IFSC format (expected e.g. HDFC0001234)").nullable().optional().or(zod_1.z.literal("")),
    pan: zod_1.z.string().trim().toUpperCase().regex(exports.panRegex, "Invalid PAN format (expected e.g. ABCDE1234F)").nullable().optional().or(zod_1.z.literal("")),
    aadhaar: zod_1.z
        .string()
        .trim()
        .regex(exports.aadhaarRegex, "Invalid Aadhaar format (expected 12 digits starting with 2–9)")
        .refine((val) => isValidAadhaarVerhoeff(val), {
        message: "Invalid Aadhaar number (UIDAI Verhoeff checksum failed)",
    })
        .nullable()
        .optional()
        .or(zod_1.z.literal("")),
})
    .passthrough()
    .refine((data) => {
    if (data.confirmBankAccount && data.confirmBankAccount.trim() !== "") {
        return data.confirmBankAccount.trim() === String(data.bankAccount || "").trim();
    }
    return true;
}, {
    message: "Bank account number and confirmation do not match.",
    path: ["confirmBankAccount"],
});
/**
 * FIX-046: Strict bulk CSV import schema rejecting unrecognized columns/mass-assignment keys.
 */
exports.bulkEmployeeImportRowSchema = zod_1.z
    .object({
    firstName: zod_1.z.string().trim().min(1, "First name is required").max(100),
    lastName: zod_1.z.string().trim().min(1, "Last name is required").max(100),
    email: zod_1.z.string().trim().email("Invalid email format").toLowerCase(),
    employeeCode: zod_1.z.string().trim().min(1).max(50).optional(),
    code: zod_1.z.string().trim().min(1).max(50).optional(),
    phone: zod_1.z.string().trim().max(30).nullable().optional(),
    position: zod_1.z.string().trim().max(120).nullable().optional(),
    branch: zod_1.z.string().trim().max(120).nullable().optional(),
    department: zod_1.z.string().trim().max(120).nullable().optional(),
    designation: zod_1.z.string().trim().max(120).nullable().optional(),
    employmentType: zod_1.z.enum(["full_time", "part_time", "contract", "intern", "fixed_term"]).optional(),
    status: zod_1.z.enum(["active", "on_leave", "terminated"]).optional(),
    salary: zod_1.z.union([zod_1.z.number(), zod_1.z.string()]).nullable().optional(),
    joinedAt: zod_1.z.string().nullable().optional(),
    joinDate: zod_1.z.string().nullable().optional(),
    pan: zod_1.z.string().trim().toUpperCase().regex(exports.panRegex).nullable().optional().or(zod_1.z.literal("")),
    aadhaar: zod_1.z
        .string()
        .trim()
        .regex(exports.aadhaarRegex)
        .refine((v) => isValidAadhaarVerhoeff(v), "Invalid Aadhaar checksum")
        .nullable()
        .optional()
        .or(zod_1.z.literal("")),
    bankAccount: zod_1.z.string().trim().regex(exports.bankAccountRegex).nullable().optional().or(zod_1.z.literal("")),
    bankIfsc: zod_1.z.string().trim().toUpperCase().regex(exports.ifscRegex).nullable().optional().or(zod_1.z.literal("")),
})
    .strict();
