export interface EmployeeDocumentCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  isIdentity?: boolean;
  requiresExpiry?: boolean;
  allowedExtensions?: readonly string[];
  allowedMimeTypes?: readonly string[];
  maxSizeBytes?: number;
}

const DEFAULT_ALLOWED_EXTENSIONS = [
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".doc",
  ".docx",
] as const;

const DEFAULT_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const DEFAULT_EMPLOYEE_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const EMPLOYEE_DOCUMENT_CATEGORIES: EmployeeDocumentCategory[] = [
  {
    id: "resume",
    name: "Resume",
    slug: "Resume",
    description: "Employee resume or curriculum vitae (PDF, DOC, DOCX)",
    allowedExtensions: [".pdf", ".doc", ".docx"],
    allowedMimeTypes: [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    maxSizeBytes: DEFAULT_EMPLOYEE_DOCUMENT_MAX_BYTES,
  },
  {
    id: "photograph",
    name: "Photograph",
    slug: "Photograph",
    description: "Employee passport-size or profile photograph (JPG, JPEG, PNG, WEBP)",
    allowedExtensions: [".jpg", ".jpeg", ".png", ".webp"],
    allowedMimeTypes: ["image/jpeg", "image/jpg", "image/png", "image/webp"],
    maxSizeBytes: DEFAULT_EMPLOYEE_DOCUMENT_MAX_BYTES,
  },
  {
    id: "aadhaar_national_id",
    name: "Aadhaar Card / National Identity Proof",
    slug: "Identity",
    description: "Government-issued identity cards such as Aadhaar, National ID, or SSN",
    isIdentity: true,
  },
  {
    id: "pan_tax_id",
    name: "PAN Card / Tax Identification",
    slug: "Tax",
    description: "Tax identification certificate such as PAN card, W-9, or national tax ID",
    isIdentity: true,
  },
  {
    id: "passport",
    name: "Passport",
    slug: "Passport",
    description: "Official international travel passport",
    isIdentity: true,
    requiresExpiry: true,
  },
  {
    id: "driving_licence",
    name: "Driving Licence",
    slug: "Driving-Licence",
    description: "Motor vehicle operator driving licence",
    isIdentity: true,
    requiresExpiry: true,
  },
  {
    id: "voter_id_other_proof",
    name: "Voter ID / Other Identity Proof",
    slug: "Identity-Other",
    description: "Voter ID, citizenship card, or municipal identity proof",
    isIdentity: true,
  },
  {
    id: "address_proof",
    name: "Address Proof",
    slug: "Address-Proof",
    description: "Utility bills, lease agreement, or permanent residency proof",
  },
  {
    id: "prev_experience_letter",
    name: "Previous Company Experience Letter",
    slug: "Previous-Employment",
    description: "Formal service or work experience letter from prior employer",
  },
  {
    id: "relieving_letter",
    name: "Relieving Letter",
    slug: "Previous-Employment",
    description: "Official relieving letter confirming release from previous company",
  },
  {
    id: "prev_employment_contract",
    name: "Previous Employment Contract",
    slug: "Previous-Employment",
    description: "Signed contract or offer terms from past employment",
  },
  {
    id: "educational_certificate",
    name: "Educational Certificate",
    slug: "Education",
    description: "Degree, diploma, matriculation, or university graduation certificates",
  },
  {
    id: "professional_certification",
    name: "Professional Certification",
    slug: "Certifications",
    description: "Industry accreditations, technical certifications, or licenses",
  },
  {
    id: "current_employment_contract",
    name: "Current Employment Contract",
    slug: "Contracts",
    description: "Master employment agreement, executive service agreement, or appointment contract",
  },
  {
    id: "appointment_letter",
    name: "Appointment Letter",
    slug: "Contracts",
    description: "Formal job offer acceptance and appointment notification",
  },
  {
    id: "salary_slip",
    name: "Salary Slip",
    slug: "Compensation",
    description: "Prior payslips or proof of previous compensation",
  },
  {
    id: "bank_proof_cheque",
    name: "Bank Proof / Cancelled Cheque",
    slug: "Banking",
    description: "Cancelled bank cheque, account passbook, or bank statement for payroll disbursement",
  },
  {
    id: "pf_uan_esic",
    name: "PF / UAN / ESIC Documents",
    slug: "Statutory",
    description: "Provident fund passbook, UAN registration, or ESIC health insurance card",
  },
  {
    id: "medical_certificate",
    name: "Medical Certificate",
    slug: "Medical",
    description: "Pre-employment medical fitness certificate or health check report",
  },
  {
    id: "other_employee_doc",
    name: "Other Employee Document",
    slug: "Other",
    description: "Any other miscellaneous employee-specific documentation",
  },
];

export const EMPLOYEE_DOCUMENT_NAMES = EMPLOYEE_DOCUMENT_CATEGORIES.map((c) => c.name);

export function getDocumentCategoryByName(categoryName: string): EmployeeDocumentCategory | undefined {
  const norm = String(categoryName || "").trim().toLowerCase();
  return EMPLOYEE_DOCUMENT_CATEGORIES.find(
    (c) => c.name.toLowerCase() === norm || c.slug.toLowerCase() === norm || c.id.toLowerCase() === norm
  );
}

export function getDocumentCategorySlug(categoryName: string): string {
  const match = getDocumentCategoryByName(categoryName);
  return match ? match.slug : "Other";
}

export function getAcceptAttributeForCategory(categoryName: string): string {
  const cat = getDocumentCategoryByName(categoryName);
  const exts = cat?.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS;
  return exts.join(",");
}

export function getAllowedFormatSummaryForCategory(categoryName: string): string {
  const cat = getDocumentCategoryByName(categoryName);
  const exts = cat?.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS;
  return exts.map((ext) => ext.replace(/^\./, "").toUpperCase()).join(", ");
}

export function validateClientDocumentFile(
  categoryName: string,
  file: { name: string; type?: string; size?: number },
  maxSizeOverrideBytes?: number
): { valid: boolean; error?: string } {
  const cat = getDocumentCategoryByName(categoryName);
  const allowedExtensions = cat?.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS;
  const allowedMimeTypes = cat?.allowedMimeTypes ?? DEFAULT_ALLOWED_MIME_TYPES;
  const maxBytes = maxSizeOverrideBytes ?? cat?.maxSizeBytes ?? DEFAULT_EMPLOYEE_DOCUMENT_MAX_BYTES;

  const dotIdx = file.name.lastIndexOf(".");
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : "";
  if (!ext || !allowedExtensions.includes(ext)) {
    return {
      valid: false,
      error: `${cat?.name || "This category"} only accepts ${allowedExtensions.map((e) => e.toUpperCase()).join(", ")} files.`,
    };
  }

  if (file.type && !allowedMimeTypes.includes(file.type.toLowerCase())) {
    return {
      valid: false,
      error: `File type '${file.type}' is not allowed for ${cat?.name || "this category"}.`,
    };
  }

  if (typeof file.size === "number" && file.size > maxBytes) {
    return {
      valid: false,
      error: `File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB maximum size limit.`,
    };
  }

  return { valid: true };
}
