import crypto from "crypto";
import zlib from "zlib";
import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../middleware/auth";
import { getTenantDb } from "../context/tenant-context";
import { rawPrisma } from "../prisma";
import { AuditService } from "./audit.service";

// =========================================================================
// CONSTANTS & TYPES
// =========================================================================

export const SETTING_GROUP_ALUMNI_ACCESS = "alumni_access";
export function buildAlumniAccessKey(userId: string): string {
  return `user:${userId}`;
}

const SETTING_GROUP_ALUMNI_POST_FNF = "phase3_alumni_post_fnf";
const SETTING_KEY_POST_FNF_ADJUSTMENTS = "post_fnf_adjustments";
const SETTING_KEY_ALUMNI_TAX_REQUESTS = "alumni_tax_pack_requests";

const SETTING_GROUP_LMS = "phase3_lms";
const SETTING_KEY_LMS_COURSES = "lms_courses";
const SETTING_KEY_LMS_PLANS = "lms_learning_plans";
const SETTING_KEY_LMS_ASSIGNMENTS = "lms_plan_assignments";
const SETTING_KEY_LMS_SCORM_CMI = "lms_scorm_cmi";
const SETTING_KEY_LMS_QUIZ_SESSIONS = "lms_quiz_sessions";
const SETTING_KEY_LMS_QUIZ_ATTEMPTS = "lms_quiz_attempts";
const SETTING_KEY_LMS_LESSON_COMPLETIONS = "lms_lesson_completions";
const SETTING_KEY_LMS_CERTIFICATES = "lms_certificates";

export const POST_FNF_TYPES = [
  "bonus",
  "commission",
  "delayed_reimbursement",
  "clawback",
  "recovery",
] as const;

export type PostFnfAdjustmentType = (typeof POST_FNF_TYPES)[number];

export const POST_FNF_STATUSES = ["draft", "approved", "paid"] as const;
export type PostFnfAdjustmentStatus = (typeof POST_FNF_STATUSES)[number];

export const POST_FNF_TAX_TREATMENTS = [
  "taxable",
  "exempt",
  "tds_deducted",
  "non_taxable_recovery",
] as const;
export type PostFnfTaxTreatment = (typeof POST_FNF_TAX_TREATMENTS)[number];

const NEGATIVE_POST_FNF_TYPES = new Set<PostFnfAdjustmentType>(["clawback", "recovery"]);

export const ALUMNI_DOCUMENT_TYPES = [
  "FORM_16",
  "RELIEVING_LETTER",
  "EXPERIENCE_LETTER",
  "FNF_STATEMENT",
  "TAX_PACK",
] as const;
export type AlumniDocumentType = (typeof ALUMNI_DOCUMENT_TYPES)[number];

export type LmsLessonType = "video" | "article" | "scorm_package" | "quiz";
export type ScormVersion = "1.2" | "2004";
export type LearningPlanTriggerType = "onboarding" | "role" | "department" | "skill_gap" | "manual";

export interface PostFnfAdjustment {
  id: string;
  tenantId: string;
  exitId: string;
  employeeId: string;
  type: PostFnfAdjustmentType;
  title: string;
  description?: string | null;
  amount: number; // Always positive magnitude
  taxTreatment: PostFnfTaxTreatment;
  taxAmount: number;
  signedGrossImpact: number;
  signedNetImpact: number;
  status: PostFnfAdjustmentStatus;
  effectiveDate?: string | null;
  payoutReference?: string | null;
  notes?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  paidBy?: string | null;
  paidAt?: string | null;
}

export interface AlumniTaxPackRequestMeta {
  id: string;
  documentRequestId: string;
  employeeId: string;
  documentType: AlumniDocumentType;
  financialYear?: string | null;
  deliveryEmail?: string | null;
  purpose: string;
  status: string;
  requestedAt: string;
}

export interface LmsQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
  points: number;
}

export interface LmsQuizConfig {
  passingScore: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  maxAttempts: number;
  timeLimitMinutes?: number | null;
  questions: LmsQuizQuestion[];
}

export interface LmsScormMetadata {
  version: ScormVersion;
  packageUrl: string;
  launchUrl?: string;
  identifier?: string;
  manifestTitle?: string;
  masteryScore: number;
}

export interface LmsLesson {
  id: string;
  orderIndex: number;
  title: string;
  type: LmsLessonType;
  durationMinutes: number;
  isRequired: boolean;
  videoUrl?: string | null;
  articleContent?: string | null;
  scorm?: LmsScormMetadata | null;
  quiz?: LmsQuizConfig | null;
}

export interface LmsCourse {
  id: string;
  tenantId: string;
  title: string;
  code: string;
  category: string;
  description?: string | null;
  instructor: string;
  passingScore: number;
  estimatedMinutes: number;
  isMandatory: boolean;
  skillTags: string[];
  status: "draft" | "published" | "archived";
  lessons: LmsLesson[];
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LmsLearningPlanItem {
  courseId: string;
  dueDayOffset: number;
  isMandatory: boolean;
  orderIndex: number;
}

export interface LmsLearningPlan {
  id: string;
  tenantId: string;
  title: string;
  description?: string | null;
  triggerType: LearningPlanTriggerType;
  targetDepartmentIds: string[];
  targetDesignationIds: string[];
  targetRoles: string[];
  targetSkillNames: string[];
  autoAssignOnOnboarding: boolean;
  isActive: boolean;
  items: LmsLearningPlanItem[];
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LmsPlanAssignment {
  id: string;
  tenantId: string;
  planId: string;
  employeeId: string;
  matchedReason: string;
  assignedBy: string;
  assignedAt: string;
  courseDueDates: Record<string, string>;
}

export interface LmsScormCmiState {
  key: string; // `${employeeId}:${courseId}:${lessonId}`
  employeeId: string;
  courseId: string;
  lessonId: string;
  version: ScormVersion;
  cmi: Record<string, string>;
  lessonStatus: string;
  completionStatus: string;
  successStatus: string;
  scoreRaw: number | null;
  scoreScaled: number | null;
  suspendData: string;
  sessionTime: string;
  location: string;
  completed: boolean;
  passed: boolean;
  sessionCount: number;
  updatedAt: string;
}

export interface LmsQuizSession {
  sessionId: string;
  employeeId: string;
  courseId: string;
  lessonId: string;
  attemptNumber: number;
  questionOrder: string[];
  optionMaps: Record<string, number[]>; // questionId -> [origIdxForDisplay0, origIdxForDisplay1, ...]
  submitted: boolean;
  createdAt: string;
}

export interface LmsQuizAttempt {
  id: string;
  sessionId: string | null;
  employeeId: string;
  courseId: string;
  lessonId: string;
  attemptNumber: number;
  scorePercent: number;
  passingScore: number;
  correctCount: number;
  totalQuestions: number;
  earnedPoints: number;
  totalPoints: number;
  passed: boolean;
  breakdown: Array<{
    questionId: string;
    prompt: string;
    selectedOptionIndex: number | null;
    isCorrect: boolean;
    pointsEarned: number;
    pointsPossible: number;
    explanation?: string;
  }>;
  submittedAt: string;
}

export interface LmsLessonCompletion {
  key: string; // `${employeeId}:${courseId}:${lessonId}`
  employeeId: string;
  courseId: string;
  lessonId: string;
  completed: boolean;
  score?: number | null;
  completedAt: string;
}

export interface LmsCertificate {
  id: string;
  tenantId: string;
  certificateCode: string;
  verificationHash: string;
  employeeId: string;
  employeeName: string;
  employeeCode?: string | null;
  courseId: string;
  courseTitle: string;
  courseCode: string;
  scorePercent: number | null;
  issuedAt: string;
}

// =========================================================================
// HTTP ERROR HELPER
// =========================================================================

export class AlumniLmsHttpError extends Error {
  public statusCode: number;
  public code: string;
  public details?: any;

  constructor(statusCode: number, code: string, message: string, details?: any) {
    super(message);
    this.name = "AlumniLmsHttpError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

// =========================================================================
// TENANT SETTING PERSISTENCE HELPERS (ZERO schema.prisma edits)
// =========================================================================

async function readSettingJson<T>(
  tenantId: string,
  key: string,
  fallback: T,
  req?: any
): Promise<T> {
  const db = getTenantDb(req) as any;
  const row = await db.setting.findFirst({
    where: {
      scope: "TENANT",
      scopeId: tenantId,
      key,
    },
  });
  if (!row || row.valueJson === null || row.valueJson === undefined) {
    return fallback;
  }
  return row.valueJson as T;
}

async function writeSettingJson<T>(
  tenantId: string,
  group: string,
  key: string,
  value: T,
  updatedBy?: string | null,
  req?: any
): Promise<T> {
  const db = getTenantDb(req) as any;
  await db.setting.upsert({
    where: {
      scope_scopeId_key: {
        scope: "TENANT",
        scopeId: tenantId,
        key,
      },
    },
    create: {
      scope: "TENANT",
      scopeId: tenantId,
      group,
      key,
      valueJson: value as any,
      valueType: "json",
      updatedBy: updatedBy || null,
    },
    update: {
      group,
      valueJson: value as any,
      valueType: "json",
      updatedBy: updatedBy || null,
      version: { increment: 1 },
    },
  });
  return value;
}

// =========================================================================
// ALUMNI READ-ONLY SESSION GUARD (REUSABLE EXPORT)
// =========================================================================

const PRIVILEGED_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "admin",
  "owner",
  "hr_admin",
  "hr_manager",
  "hr",
]);

const ALUMNI_ROLE_TOKENS = new Set(["alumni", "alumni_readonly", "ex_employee"]);

function extractNormalizedRoles(req: AuthRequest): string[] {
  const list = Array.isArray(req.user?.roles) ? req.user.roles : [];
  const single = (req.user as any)?.role ? [String((req.user as any).role)] : [];
  return [...list, ...single]
    .map((r) => String(r || "").toLowerCase().trim())
    .filter(Boolean);
}

export function isPrivilegedWorkspaceUser(req: AuthRequest): boolean {
  const roles = extractNormalizedRoles(req);
  return roles.some((r) => PRIVILEGED_ROLES.has(r));
}

export async function isAlumniOnlySession(req: AuthRequest): Promise<boolean> {
  if (!req.user) return false;
  if (isPrivilegedWorkspaceUser(req)) return false;

  const roles = extractNormalizedRoles(req);
  if (roles.some((r) => ALUMNI_ROLE_TOKENS.has(r))) {
    return true;
  }

  const tenantId = req.user.tenantId || req.tenantId;
  const userId = req.user.userId || (req.user as any).id;
  if (!tenantId || !userId) return false;

  const resolveDb = () => {
    try {
      return getTenantDb(req) as any;
    } catch {
      return rawPrisma as any;
    }
  };

  try {
    const primaryDb = resolveDb();
    const fallbackDb = rawPrisma as any;

    // 1. Check persisted alumni_access Setting written by LifecycleService.finalizeExit()
    const checkAlumniSetting = async (client: any): Promise<boolean | null> => {
      if (!client?.setting?.findFirst) return null;
      const row = await client.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: tenantId,
          group: SETTING_GROUP_ALUMNI_ACCESS,
          key: buildAlumniAccessKey(userId),
        },
        select: { valueJson: true },
      });
      if (!row || row.valueJson === null || row.valueJson === undefined) return null;
      const val = row.valueJson as any;
      if (
        val === true ||
        val?.alumniReadOnly === true ||
        val?.alumniPortalEnabled === true ||
        val?.readOnly === true ||
        val?.enabled === true
      ) {
        return true;
      }
      return false;
    };

    try {
      const fromPrimary = await checkAlumniSetting(primaryDb);
      if (fromPrimary === true) return true;
    } catch {
      if (fallbackDb && fallbackDb !== primaryDb) {
        const fromFallback = await checkAlumniSetting(fallbackDb).catch(() => null);
        if (fromFallback === true) return true;
      }
    }

    // 2. Fallback: verify Employee status in tenant
    const fetchEmp = async (client: any) => {
      if (!client?.employee?.findFirst) return null;
      return client.employee.findFirst({
        where: { tenantId, userId },
        select: { id: true, status: true },
        orderBy: { createdAt: "desc" },
      });
    };

    let emp: any = null;
    try {
      emp = await fetchEmp(primaryDb);
    } catch {
      if (fallbackDb && fallbackDb !== primaryDb) {
        emp = await fetchEmp(fallbackDb).catch(() => null);
      }
    }

    if (!emp) return false;
    const status = String(emp.status || "").toLowerCase();
    return status === "terminated" || status === "inactive";
  } catch {
    return false;
  }
}

/**
 * Reusable Express middleware rejecting alumni-only sessions with
 * `403 ALUMNI_READ_ONLY` on mutating endpoints (POST, PUT, PATCH, DELETE).
 */
export function requireNonAlumniActiveEmployee(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const method = String(req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return next();
  }
  return isAlumniOnlySession(req)
    .then((alumniOnly) => {
      if (alumniOnly) {
        return res.status(403).json({
          error:
            "Alumni accounts are strictly read-only and cannot perform active employee mutations.",
          code: "ALUMNI_READ_ONLY",
        });
      }
      return next();
    })
    .catch(() => next());
}

// =========================================================================
// INTERNAL UTILITIES
// =========================================================================

function round2(n: number): number {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

function maskIdentifier(val?: string | null, visibleTail = 4): string | null {
  if (!val) return null;
  const clean = String(val).trim();
  if (!clean) return null;
  if (clean.length <= visibleTail) return clean;
  return `${"•".repeat(Math.max(4, clean.length - visibleTail))}${clean.slice(-visibleTail)}`;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function addDaysIso(baseDate: Date, offsetDays: number): string {
  const d = new Date(baseDate.getTime());
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.round(offsetDays)));
  return d.toISOString();
}

function financialYearForPeriod(year: number, month: number): string {
  if (month >= 4) {
    return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
  }
  return `${year - 1}-${String(year % 100).padStart(2, "0")}`;
}

export function computePostFnfSignedAmounts(
  type: PostFnfAdjustmentType,
  rawAmount: number,
  taxTreatment: PostFnfTaxTreatment,
  rawTaxAmount?: number
): { amount: number; taxAmount: number; signedGrossImpact: number; signedNetImpact: number } {
  const absAmount = round2(Math.abs(Number(rawAmount)));
  if (!Number.isFinite(absAmount) || absAmount <= 0) {
    throw new AlumniLmsHttpError(
      400,
      "INVALID_AMOUNT",
      "Adjustment amount must be a positive finite number."
    );
  }

  const isNegative = NEGATIVE_POST_FNF_TYPES.has(type);
  const absTax = isNegative
    ? 0
    : round2(Math.min(absAmount, Math.max(0, Number(rawTaxAmount || 0))));
  const effectiveTax =
    taxTreatment === "exempt" || taxTreatment === "non_taxable_recovery" ? 0 : absTax;

  const signedGrossImpact = isNegative ? -absAmount : absAmount;
  const signedNetImpact = isNegative ? -absAmount : round2(absAmount - effectiveTax);

  return {
    amount: absAmount,
    taxAmount: effectiveTax,
    signedGrossImpact,
    signedNetImpact,
  };
}

export function summarizePostFnfAdjustments(
  adjustments: PostFnfAdjustment[],
  originalFnfNetAmount: number
) {
  let positiveTotal = 0;
  let negativeTotal = 0;
  let totalTaxWithheld = 0;
  let draftCount = 0;
  let approvedCount = 0;
  let paidCount = 0;
  let approvedAndPaidNetDelta = 0;
  let paidNetDelta = 0;

  for (const adj of adjustments) {
    if (adj.signedNetImpact >= 0) positiveTotal += adj.signedNetImpact;
    else negativeTotal += Math.abs(adj.signedNetImpact);
    totalTaxWithheld += Number(adj.taxAmount || 0);

    if (adj.status === "draft") draftCount++;
    else if (adj.status === "approved") {
      approvedCount++;
      approvedAndPaidNetDelta += adj.signedNetImpact;
    } else if (adj.status === "paid") {
      paidCount++;
      approvedAndPaidNetDelta += adj.signedNetImpact;
      paidNetDelta += adj.signedNetImpact;
    }
  }

  const netAdjustmentDelta = round2(positiveTotal - negativeTotal);
  const orig = round2(originalFnfNetAmount);

  return {
    totalCount: adjustments.length,
    draftCount,
    approvedCount,
    paidCount,
    positiveTotal: round2(positiveTotal),
    negativeTotal: round2(negativeTotal),
    totalTaxWithheld: round2(totalTaxWithheld),
    netAdjustmentDelta,
    approvedAndPaidNetDelta: round2(approvedAndPaidNetDelta),
    paidNetDelta: round2(paidNetDelta),
    originalFnfAmount: orig,
    combinedEffectiveSettlement: round2(orig + netAdjustmentDelta),
  };
}

// =========================================================================
// SERVICE IMPLEMENTATION
// =========================================================================

export class AlumniLmsService {
  // -----------------------------------------------------------------------
  // RESOLVERS
  // -----------------------------------------------------------------------

  static async resolveEmployeeForAlumni(tenantId: string, req: AuthRequest) {
    const userId = req.user?.userId || (req.user as any)?.id;
    const email = req.user?.email;
    if (!tenantId || (!userId && !email)) return null;

    const db = getTenantDb(req) as any;
    const select = {
      id: true,
      tenantId: true,
      userId: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
      email: true,
      position: true,
      status: true,
      joinedAt: true,
      pan: true,
      uan: true,
      departmentId: true,
      designationId: true,
      branchId: true,
      department: { select: { id: true, name: true } },
      designation: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
    };

    let emp = userId
      ? await db.employee.findFirst({
          where: { tenantId, userId },
          select,
          orderBy: { createdAt: "desc" },
        })
      : null;

    if (!emp && email) {
      emp = await db.employee.findFirst({
        where: { tenantId, email: { equals: email, mode: "insensitive" } },
        select,
        orderBy: { createdAt: "desc" },
      });
    }

    return emp || null;
  }

  static async resolveActiveLearnerEmployee(tenantId: string, req: AuthRequest) {
    const userId = req.user?.userId || (req.user as any)?.id;
    const email = req.user?.email;
    if (!tenantId || (!userId && !email)) return null;

    const db = getTenantDb(req) as any;
    const select = {
      id: true,
      tenantId: true,
      userId: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
      email: true,
      position: true,
      status: true,
      joinedAt: true,
      departmentId: true,
      designationId: true,
      branchId: true,
      department: { select: { id: true, name: true } },
      designation: { select: { id: true, name: true } },
    };

    let emp = userId
      ? await db.employee.findFirst({
          where: { tenantId, userId, status: { notIn: ["terminated", "inactive"] } },
          select,
        })
      : null;

    if (!emp && email) {
      emp = await db.employee.findFirst({
        where: {
          tenantId,
          email: { equals: email, mode: "insensitive" },
          status: { notIn: ["terminated", "inactive"] },
        },
        select,
      });
    }

    return emp || null;
  }

  // =======================================================================
  // 1. READ-ONLY ALUMNI PORTAL
  // =======================================================================

  static async getAlumniOverview(tenantId: string, req: AuthRequest) {
    const employee = await this.resolveEmployeeForAlumni(tenantId, req);
    if (!employee) {
      throw new AlumniLmsHttpError(
        404,
        "ALUMNI_PROFILE_NOT_FOUND",
        "No employee or alumni profile found for this account."
      );
    }

    const db = getTenantDb(req) as any;

    const [
      exits,
      payslips,
      taxDeclarations,
      fnfSettlements,
      generatedLetters,
      documentRequests,
      allPostFnfStore,
      taxPackMetaStore,
    ] = await Promise.all([
      db.employeeExit
        .findMany({
          where: { tenantId, employeeId: employee.id },
          orderBy: { createdAt: "desc" },
          take: 5,
        })
        .catch(() => []),
      db.payslip
        .findMany({
          where: { tenantId, employeeId: employee.id, isPublished: true },
          select: {
            id: true,
            periodMonth: true,
            periodYear: true,
            grossSalary: true,
            deductions: true,
            netSalary: true,
            status: true,
            isPublished: true,
            publishedAt: true,
            pdfUrl: true,
          },
          orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
          take: 120,
        })
        .catch(() => []),
      db.employeeTaxDeclaration
        .findMany({
          where: { tenantId, employeeId: employee.id },
          select: {
            id: true,
            financialYear: true,
            taxRegime: true,
            totalDeductionClaimed: true,
            totalDeductionApproved: true,
            status: true,
            verifiedAt: true,
          },
          orderBy: { financialYear: "desc" },
        })
        .catch(() => []),
      db.fnfSettlement
        ? db.fnfSettlement
            .findMany({
              where: { tenantId, employeeId: employee.id },
              orderBy: { createdAt: "desc" },
              take: 5,
            })
            .catch(() => [])
        : Promise.resolve([]),
      db.generatedLetter
        .findMany({
          where: { tenantId, employeeId: employee.id },
          select: {
            id: true,
            letterType: true,
            title: true,
            contentHtml: true,
            issuedAt: true,
          },
          orderBy: { issuedAt: "desc" },
        })
        .catch(() => []),
      db.documentRequest
        .findMany({
          where: { tenantId, employeeId: employee.id },
          orderBy: { createdAt: "desc" },
          take: 50,
        })
        .catch(() => []),
      readSettingJson<{ items: PostFnfAdjustment[] }>(
        tenantId,
        SETTING_KEY_POST_FNF_ADJUSTMENTS,
        { items: [] },
        req
      ),
      readSettingJson<{ items: AlumniTaxPackRequestMeta[] }>(
        tenantId,
        SETTING_KEY_ALUMNI_TAX_REQUESTS,
        { items: [] },
        req
      ),
    ]);

    const latestExit = Array.isArray(exits) && exits.length > 0 ? exits[0] : null;
    const exitIds = new Set((exits || []).map((e: any) => e.id));

    const latestFnf = Array.isArray(fnfSettlements) && fnfSettlements.length > 0
      ? fnfSettlements[0]
      : null;

    // Alumni only see approved or paid Post-F&F adjustments (internal HR drafts stay hidden)
    const visiblePostFnf = (allPostFnfStore?.items || []).filter(
      (adj) =>
        (adj.employeeId === employee.id || (adj.exitId && exitIds.has(adj.exitId))) &&
        adj.status !== "draft"
    );

    const originalFnfAmount = Number(
      latestFnf?.netPayable ?? latestExit?.fnfSettlementAmount ?? 0
    );
    const postFnfSummary = summarizePostFnfAdjustments(visiblePostFnf, originalFnfAmount);

    const empStatus = String(employee.status || "").toLowerCase();
    const roles = extractNormalizedRoles(req);
    const alumniAccessSetting =
      employee.userId && db?.setting?.findFirst
        ? await db.setting
            .findFirst({
              where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: SETTING_GROUP_ALUMNI_ACCESS,
                key: buildAlumniAccessKey(employee.userId),
              },
              select: { valueJson: true },
            })
            .catch(() => null)
        : null;
    const alumniSettingVal = alumniAccessSetting?.valueJson as any;
    const hasAlumniAccessFlag = Boolean(
      alumniSettingVal === true ||
        alumniSettingVal?.alumniPortalEnabled === true ||
        alumniSettingVal?.alumniReadOnly === true ||
        alumniSettingVal?.enabled === true
    );
    const isAlumni =
      hasAlumniAccessFlag ||
      empStatus === "terminated" ||
      empStatus === "inactive" ||
      roles.some((r) => ALUMNI_ROLE_TOKENS.has(r)) ||
      String(latestExit?.status || "").toLowerCase() === "completed";

    // Build Form 16 / statutory download manifest from historical payslip FYs & tax declarations
    const fySet = new Set<string>();
    for (const p of payslips || []) {
      if (p.periodYear && p.periodMonth) {
        fySet.add(financialYearForPeriod(Number(p.periodYear), Number(p.periodMonth)));
      }
    }
    for (const d of taxDeclarations || []) {
      if (d.financialYear) fySet.add(String(d.financialYear));
    }
    if (fySet.size === 0) {
      const now = new Date();
      fySet.add(financialYearForPeriod(now.getUTCFullYear(), now.getUTCMonth() + 1));
    }
    const financialYears = Array.from(fySet).sort((a, b) => b.localeCompare(a));

    const statutoryDownloads = financialYears.flatMap((fy) => [
      {
        code: "FORM_16",
        title: `Form 16 Annual Tax Certificate (FY ${fy})`,
        financialYear: fy,
        available: true,
        downloadUrl: `/api/v1/me/payroll/statutory-forms/FORM_16/download?financialYear=${encodeURIComponent(fy)}`,
      },
      {
        code: "FORM_12BB",
        title: `Form 12BB Investment Statement (FY ${fy})`,
        financialYear: fy,
        available: true,
        downloadUrl: `/api/v1/me/payroll/statutory-forms/FORM_12BB/download?financialYear=${encodeURIComponent(fy)}`,
      },
    ]);

    const metaByDocReqId = new Map(
      (taxPackMetaStore?.items || [])
        .filter((m) => m.employeeId === employee.id)
        .map((m) => [m.documentRequestId, m])
    );

    const trackedRequests = (documentRequests || []).map((r: any) => {
      const meta = metaByDocReqId.get(r.id);
      return {
        id: r.id,
        letterType: r.letterType,
        purpose: r.purpose,
        status: r.status,
        issuedAt: r.issuedAt,
        createdAt: r.createdAt,
        financialYear: meta?.financialYear || null,
        deliveryEmail: meta?.deliveryEmail || null,
      };
    });

    const fullName = `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || employee.email;

    return {
      accessMode: "READ_ONLY",
      isAlumni,
      readOnlyNotice:
        "This alumni portal is strictly read-only. Historical payslips, Form 16 tax packs, F&F statements, and relieving letters remain permanently accessible for download.",
      profile: {
        id: employee.id,
        employeeCode: employee.employeeCode,
        firstName: employee.firstName,
        lastName: employee.lastName,
        fullName,
        email: employee.email,
        position: employee.position || employee.designation?.name || null,
        departmentName: employee.department?.name || null,
        designationName: employee.designation?.name || employee.position || null,
        branchName: employee.branch?.name || null,
        joinedAt: employee.joinedAt,
        status: employee.status,
        maskedPan: maskIdentifier(employee.pan, 4),
        uan: employee.uan || null,
      },
      exitSummary: latestExit
        ? {
            id: latestExit.id,
            exitCode: latestExit.exitCode,
            exitType: latestExit.exitType,
            status: latestExit.status,
            resignationDate: latestExit.resignationDate,
            lastWorkingDay: latestExit.lastWorkingDay,
            fnfSettlementStatus: latestExit.fnfSettlementStatus,
            fnfSettlementAmount: Number(latestExit.fnfSettlementAmount || 0),
            fnfSettledAt: latestExit.fnfSettledAt,
            relievingLetterCode: latestExit.relievingLetterCode,
          }
        : null,
      historicalPayslips: (payslips || []).map((p: any) => ({
        id: p.id,
        periodMonth: p.periodMonth,
        periodYear: p.periodYear,
        grossSalary: Number(p.grossSalary || 0),
        deductions: Number(p.deductions || 0),
        netSalary: Number(p.netSalary || 0),
        status: p.status,
        isPublished: true,
        publishedAt: p.publishedAt,
        pdfUrl: p.pdfUrl || null,
        downloadPdfUrl: `/api/v1/me/payroll/payslips/${p.id}/download/pdf`,
      })),
      taxAndForm16: {
        declarations: (taxDeclarations || []).map((d: any) => ({
          id: d.id,
          financialYear: d.financialYear,
          taxRegime: d.taxRegime,
          totalDeductionClaimed: Number(d.totalDeductionClaimed || 0),
          totalDeductionApproved: Number(d.totalDeductionApproved || 0),
          status: d.status,
          verifiedAt: d.verifiedAt,
        })),
        statutoryDownloads,
      },
      fnfAndPostAdjustments: {
        fnfSettlement: latestFnf
          ? {
              id: latestFnf.id,
              exitId: latestFnf.exitId,
              lastWorkingDay: latestFnf.lastWorkingDay,
              serviceMonths: latestFnf.serviceMonths,
              proratedSalary: Number(latestFnf.proratedSalary || 0),
              leaveEncashment: Number(latestFnf.leaveEncashment || 0),
              gratuityAmount: Number(latestFnf.gratuityAmount || 0),
              bonusOrReimbursement: Number(latestFnf.bonusOrReimbursement || 0),
              noticeBuyoutAmount: Number(latestFnf.noticeBuyoutAmount || 0),
              loanRecovery: Number(latestFnf.loanRecovery || 0),
              advanceRecovery: Number(latestFnf.advanceRecovery || 0),
              taxDeduction: Number(latestFnf.taxDeduction || 0),
              totalPaid: Number(latestFnf.totalPaid || 0),
              totalDeducted: Number(latestFnf.totalDeducted || 0),
              netPayable: Number(latestFnf.netPayable || 0),
              status: latestFnf.status,
              payoutDate: latestFnf.payoutDate,
              isClosed: ["disbursed", "settled", "completed"].includes(
                String(latestFnf.status || "").toLowerCase()
              ),
            }
          : latestExit
          ? {
              id: latestExit.id,
              exitId: latestExit.id,
              lastWorkingDay: latestExit.lastWorkingDay,
              serviceMonths: 0,
              proratedSalary: 0,
              leaveEncashment: 0,
              gratuityAmount: 0,
              bonusOrReimbursement: 0,
              noticeBuyoutAmount: 0,
              loanRecovery: 0,
              advanceRecovery: 0,
              taxDeduction: 0,
              totalPaid: Number(latestExit.fnfSettlementAmount || 0),
              totalDeducted: 0,
              netPayable: Number(latestExit.fnfSettlementAmount || 0),
              status: latestExit.fnfSettlementStatus || "pending",
              payoutDate: latestExit.fnfSettledAt || null,
              isClosed: ["settled", "completed", "disbursed"].includes(
                String(latestExit.fnfSettlementStatus || "").toLowerCase()
              ),
            }
          : null,
        postFnfAdjustments: visiblePostFnf,
        summary: postFnfSummary,
      },
      letters: (generatedLetters || []).map((l: any) => ({
        id: l.id,
        letterType: l.letterType,
        title: l.title,
        contentHtml: l.contentHtml,
        issuedAt: l.issuedAt,
      })),
      documentRequests: trackedRequests,
    };
  }

  static async createAlumniTaxPackRequest(
    tenantId: string,
    req: AuthRequest,
    input: {
      documentType?: string;
      letterType?: string;
      financialYear?: string;
      deliveryEmail?: string;
      purpose?: string;
      notes?: string;
    }
  ) {
    const employee = await this.resolveEmployeeForAlumni(tenantId, req);
    if (!employee) {
      throw new AlumniLmsHttpError(
        404,
        "ALUMNI_PROFILE_NOT_FOUND",
        "No employee or alumni profile found for this account."
      );
    }

    const rawType = String(input.documentType || input.letterType || "FORM_16")
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, "_");

    if (!(ALUMNI_DOCUMENT_TYPES as readonly string[]).includes(rawType)) {
      throw new AlumniLmsHttpError(
        400,
        "INVALID_DOCUMENT_TYPE",
        `Unsupported alumni document type '${rawType}'. Allowed: ${ALUMNI_DOCUMENT_TYPES.join(", ")}.`
      );
    }
    const documentType = rawType as AlumniDocumentType;

    const deliveryEmail = input.deliveryEmail ? String(input.deliveryEmail).trim() : employee.email;
    if (deliveryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(deliveryEmail)) {
      throw new AlumniLmsHttpError(400, "INVALID_EMAIL", "Invalid delivery email address.");
    }

    const financialYear = input.financialYear ? String(input.financialYear).trim() : null;
    const basePurpose = String(input.purpose || input.notes || "").trim();
    const purpose =
      basePurpose ||
      `Alumni re-issuance request for ${documentType.replace(/_/g, " ")}${
        financialYear ? ` (FY ${financialYear})` : ""
      }`;

    const db = getTenantDb(req) as any;
    const docReq = await db.documentRequest.create({
      data: {
        tenantId,
        employeeId: employee.id,
        letterType: documentType,
        purpose,
        status: "PENDING",
      },
    });

    const store = await readSettingJson<{ items: AlumniTaxPackRequestMeta[] }>(
      tenantId,
      SETTING_KEY_ALUMNI_TAX_REQUESTS,
      { items: [] },
      req
    );

    const metaRecord: AlumniTaxPackRequestMeta = {
      id: `alreq-${crypto.randomUUID().slice(0, 8)}`,
      documentRequestId: docReq.id,
      employeeId: employee.id,
      documentType,
      financialYear,
      deliveryEmail,
      purpose,
      status: docReq.status || "PENDING",
      requestedAt: new Date().toISOString(),
    };

    const nextItems = [metaRecord, ...(store.items || [])].slice(0, 500);
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_ALUMNI_POST_FNF,
      SETTING_KEY_ALUMNI_TAX_REQUESTS,
      { items: nextItems },
      req.user?.userId || employee.id,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || employee.id,
      actorEmail: req.user?.email || employee.email,
      action: "ALUMNI_TAX_PACK_REQUESTED",
      entityType: "DocumentRequest",
      entityId: docReq.id,
      newState: metaRecord,
    });

    return {
      request: {
        id: docReq.id,
        letterType: docReq.letterType,
        documentType,
        purpose: docReq.purpose,
        status: docReq.status,
        financialYear,
        deliveryEmail,
        createdAt: docReq.createdAt || metaRecord.requestedAt,
      },
      message: "Re-issuance request submitted and routed to HR/Payroll.",
    };
  }

  // =======================================================================
  // 2. POST-F&F ADDITIONAL SETTLEMENTS (DARWINBOX PATTERN)
  // =======================================================================

  static async listPostFnfSummary(tenantId: string, req?: any) {
    const db = getTenantDb(req) as any;
    const [exits, store] = await Promise.all([
      db.employeeExit.findMany({
        where: { tenantId },
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              email: true,
              department: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 200,
      }),
      readSettingJson<{ items: PostFnfAdjustment[] }>(
        tenantId,
        SETTING_KEY_POST_FNF_ADJUSTMENTS,
        { items: [] },
        req
      ),
    ]);

    const items = store?.items || [];
    const byExit = new Map<string, PostFnfAdjustment[]>();
    for (const adj of items) {
      const list = byExit.get(adj.exitId) || [];
      list.push(adj);
      byExit.set(adj.exitId, list);
    }

    const rows = (exits || []).map((exit: any) => {
      const adjs = byExit.get(exit.id) || [];
      const summary = summarizePostFnfAdjustments(adjs, Number(exit.fnfSettlementAmount || 0));
      return {
        exitId: exit.id,
        exitCode: exit.exitCode,
        exitStatus: exit.status,
        lastWorkingDay: exit.lastWorkingDay,
        fnfSettlementStatus: exit.fnfSettlementStatus,
        fnfSettlementAmount: Number(exit.fnfSettlementAmount || 0),
        fnfSettledAt: exit.fnfSettledAt,
        fnfReopened: false,
        employee: exit.employee || null,
        adjustments: adjs,
        summary,
      };
    });

    const tenantTotals = summarizePostFnfAdjustments(items, 0);
    return {
      exits: rows,
      totals: tenantTotals,
    };
  }

  static async getPostFnfAdjustments(tenantId: string, exitId: string, req?: any) {
    const db = getTenantDb(req) as any;
    const exit = await db.employeeExit.findFirst({
      where: { id: exitId, tenantId },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!exit) {
      throw new AlumniLmsHttpError(404, "EXIT_NOT_FOUND", "Employee exit record not found.");
    }

    const [fnfSettlement, store] = await Promise.all([
      db.fnfSettlement
        ? db.fnfSettlement
            .findFirst({
              where: { tenantId, OR: [{ exitId: exit.id }, { employeeId: exit.employeeId }] },
              orderBy: { createdAt: "desc" },
            })
            .catch(() => null)
        : Promise.resolve(null),
      readSettingJson<{ items: PostFnfAdjustment[] }>(
        tenantId,
        SETTING_KEY_POST_FNF_ADJUSTMENTS,
        { items: [] },
        req
      ),
    ]);

    const adjustments = (store?.items || [])
      .filter((a) => a.exitId === exit.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const originalFnfAmount = Number(
      fnfSettlement?.netPayable ?? exit.fnfSettlementAmount ?? 0
    );
    const summary = summarizePostFnfAdjustments(adjustments, originalFnfAmount);

    return {
      exit: {
        id: exit.id,
        exitCode: exit.exitCode,
        employeeId: exit.employeeId,
        status: exit.status,
        lastWorkingDay: exit.lastWorkingDay,
        fnfSettlementStatus: exit.fnfSettlementStatus,
        fnfSettlementAmount: Number(exit.fnfSettlementAmount || 0),
        fnfSettledAt: exit.fnfSettledAt,
        employee: exit.employee || null,
      },
      originalFnf: {
        id: fnfSettlement?.id || null,
        amount: originalFnfAmount,
        status: fnfSettlement?.status || exit.fnfSettlementStatus || "pending",
        settledAt: fnfSettlement?.payoutDate || exit.fnfSettledAt || null,
        isClosed: ["settled", "completed", "disbursed"].includes(
          String(fnfSettlement?.status || exit.fnfSettlementStatus || "").toLowerCase()
        ),
      },
      fnfReopened: false,
      adjustments,
      summary,
    };
  }

  static async createPostFnfAdjustment(
    tenantId: string,
    exitId: string,
    actorId: string,
    actorEmail: string | null | undefined,
    body: any,
    req?: any
  ) {
    const db = getTenantDb(req) as any;
    const exit = await db.employeeExit.findFirst({
      where: { id: exitId, tenantId },
    });
    if (!exit) {
      throw new AlumniLmsHttpError(404, "EXIT_NOT_FOUND", "Employee exit record not found.");
    }

    const rawType = String(body?.type || "").trim().toLowerCase() as PostFnfAdjustmentType;
    if (!(POST_FNF_TYPES as readonly string[]).includes(rawType)) {
      throw new AlumniLmsHttpError(
        400,
        "INVALID_ADJUSTMENT_TYPE",
        `Invalid adjustment type '${rawType}'. Must be one of: ${POST_FNF_TYPES.join(", ")}.`
      );
    }

    const isNegative = NEGATIVE_POST_FNF_TYPES.has(rawType);
    const defaultTaxTreatment: PostFnfTaxTreatment = isNegative
      ? "non_taxable_recovery"
      : "taxable";
    const rawTaxTreatment = String(
      body?.taxTreatment || defaultTaxTreatment
    )
      .trim()
      .toLowerCase() as PostFnfTaxTreatment;

    if (!(POST_FNF_TAX_TREATMENTS as readonly string[]).includes(rawTaxTreatment)) {
      throw new AlumniLmsHttpError(
        400,
        "INVALID_TAX_TREATMENT",
        `Invalid taxTreatment '${rawTaxTreatment}'. Allowed: ${POST_FNF_TAX_TREATMENTS.join(", ")}.`
      );
    }

    const { amount, taxAmount, signedGrossImpact, signedNetImpact } =
      computePostFnfSignedAmounts(rawType, body?.amount, rawTaxTreatment, body?.taxAmount);

    const title = String(
      body?.title ||
        body?.description ||
        `${rawType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())} Post-F&F Adjustment`
    ).trim();

    const now = new Date().toISOString();
    const adjustment: PostFnfAdjustment = {
      id: `pfnf-${crypto.randomUUID().slice(0, 10)}`,
      tenantId,
      exitId: exit.id,
      employeeId: exit.employeeId,
      type: rawType,
      title,
      description: body?.description ? String(body.description).trim() : null,
      amount,
      taxTreatment: rawTaxTreatment,
      taxAmount,
      signedGrossImpact,
      signedNetImpact,
      status: "draft",
      effectiveDate: body?.effectiveDate ? String(body.effectiveDate) : now.slice(0, 10),
      payoutReference: body?.payoutReference ? String(body.payoutReference).trim() : null,
      notes: body?.notes ? String(body.notes).trim() : null,
      createdBy: actorId,
      createdAt: now,
      updatedAt: now,
      approvedBy: null,
      approvedAt: null,
      paidBy: null,
      paidAt: null,
    };

    // IMPORTANT: Never mutate/reopen EmployeeExit or FnfSettlement!
    const store = await readSettingJson<{ items: PostFnfAdjustment[] }>(
      tenantId,
      SETTING_KEY_POST_FNF_ADJUSTMENTS,
      { items: [] },
      req
    );
    const nextItems = [adjustment, ...(store.items || [])];
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_ALUMNI_POST_FNF,
      SETTING_KEY_POST_FNF_ADJUSTMENTS,
      { items: nextItems },
      actorId,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId,
      actorEmail: actorEmail || null,
      action: "POST_FNF_ADJUSTMENT_CREATED",
      entityType: "PostFnfAdjustment",
      entityId: adjustment.id,
      newState: adjustment,
    });

    const exitAdjustments = nextItems.filter((a) => a.exitId === exit.id);
    const summary = summarizePostFnfAdjustments(
      exitAdjustments,
      Number(exit.fnfSettlementAmount || 0)
    );

    return {
      adjustment,
      summary,
      fnfReopened: false,
    };
  }

  static async updatePostFnfAdjustment(
    tenantId: string,
    exitId: string,
    adjustmentId: string,
    actorId: string,
    actorEmail: string | null | undefined,
    body: any,
    req?: any
  ) {
    const db = getTenantDb(req) as any;
    const exit = await db.employeeExit.findFirst({
      where: { id: exitId, tenantId },
    });
    if (!exit) {
      throw new AlumniLmsHttpError(404, "EXIT_NOT_FOUND", "Employee exit record not found.");
    }

    const store = await readSettingJson<{ items: PostFnfAdjustment[] }>(
      tenantId,
      SETTING_KEY_POST_FNF_ADJUSTMENTS,
      { items: [] },
      req
    );
    const items = [...(store.items || [])];
    const idx = items.findIndex((a) => a.id === adjustmentId && a.exitId === exit.id);
    if (idx === -1) {
      throw new AlumniLmsHttpError(
        404,
        "ADJUSTMENT_NOT_FOUND",
        "Post-F&F adjustment not found for this exit."
      );
    }

    const current = items[idx];
    const nextStatus = body?.status
      ? (String(body.status).trim().toLowerCase() as PostFnfAdjustmentStatus)
      : current.status;

    if (!(POST_FNF_STATUSES as readonly string[]).includes(nextStatus)) {
      throw new AlumniLmsHttpError(
        400,
        "INVALID_STATUS",
        `Invalid status '${nextStatus}'. Allowed: draft, approved, paid.`
      );
    }

    // Enforce strict approval lifecycle: draft -> approved -> paid
    if (nextStatus !== current.status) {
      const allowedNext: Record<PostFnfAdjustmentStatus, PostFnfAdjustmentStatus[]> = {
        draft: ["approved"],
        approved: ["paid", "draft"],
        paid: [],
      };
      if (!allowedNext[current.status].includes(nextStatus)) {
        throw new AlumniLmsHttpError(
          400,
          "INVALID_STATUS_TRANSITION",
          `Cannot transition Post-F&F adjustment from '${current.status}' to '${nextStatus}'. Follow draft -> approved -> paid.`
        );
      }
    }

    if (current.status === "paid" && (body?.amount !== undefined || body?.type !== undefined)) {
      throw new AlumniLmsHttpError(
        400,
        "PAID_ADJUSTMENT_LOCKED",
        "Paid Post-F&F adjustments are immutable; create a new adjustment entry instead."
      );
    }

    const nextType = body?.type
      ? (String(body.type).trim().toLowerCase() as PostFnfAdjustmentType)
      : current.type;
    if (!(POST_FNF_TYPES as readonly string[]).includes(nextType)) {
      throw new AlumniLmsHttpError(400, "INVALID_ADJUSTMENT_TYPE", `Invalid type '${nextType}'.`);
    }

    const nextTaxTreatment = body?.taxTreatment
      ? (String(body.taxTreatment).trim().toLowerCase() as PostFnfTaxTreatment)
      : current.taxTreatment;
    if (!(POST_FNF_TAX_TREATMENTS as readonly string[]).includes(nextTaxTreatment)) {
      throw new AlumniLmsHttpError(
        400,
        "INVALID_TAX_TREATMENT",
        `Invalid taxTreatment '${nextTaxTreatment}'.`
      );
    }

    const { amount, taxAmount, signedGrossImpact, signedNetImpact } =
      computePostFnfSignedAmounts(
        nextType,
        body?.amount !== undefined ? body.amount : current.amount,
        nextTaxTreatment,
        body?.taxAmount !== undefined ? body.taxAmount : current.taxAmount
      );

    const now = new Date().toISOString();
    const updated: PostFnfAdjustment = {
      ...current,
      type: nextType,
      title: body?.title !== undefined ? String(body.title).trim() || current.title : current.title,
      description:
        body?.description !== undefined
          ? body.description
            ? String(body.description).trim()
            : null
          : current.description,
      amount,
      taxTreatment: nextTaxTreatment,
      taxAmount,
      signedGrossImpact,
      signedNetImpact,
      status: nextStatus,
      effectiveDate:
        body?.effectiveDate !== undefined ? String(body.effectiveDate) : current.effectiveDate,
      payoutReference:
        body?.payoutReference !== undefined
          ? body.payoutReference
            ? String(body.payoutReference).trim()
            : null
          : nextStatus === "paid" && !current.payoutReference
          ? `PFNF-PAY-${Date.now().toString(36).toUpperCase()}`
          : current.payoutReference,
      notes:
        body?.notes !== undefined
          ? body.notes
            ? String(body.notes).trim()
            : null
          : current.notes,
      approvedBy:
        nextStatus === "approved" && current.status !== "approved"
          ? actorId
          : current.approvedBy,
      approvedAt:
        nextStatus === "approved" && current.status !== "approved" ? now : current.approvedAt,
      paidBy: nextStatus === "paid" && current.status !== "paid" ? actorId : current.paidBy,
      paidAt: nextStatus === "paid" && current.status !== "paid" ? now : current.paidAt,
      updatedAt: now,
    };

    items[idx] = updated;
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_ALUMNI_POST_FNF,
      SETTING_KEY_POST_FNF_ADJUSTMENTS,
      { items },
      actorId,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId,
      actorEmail: actorEmail || null,
      action: "POST_FNF_ADJUSTMENT_UPDATED",
      entityType: "PostFnfAdjustment",
      entityId: updated.id,
      oldState: current,
      newState: updated,
    });

    const exitAdjustments = items.filter((a) => a.exitId === exit.id);
    const summary = summarizePostFnfAdjustments(
      exitAdjustments,
      Number(exit.fnfSettlementAmount || 0)
    );

    return {
      adjustment: updated,
      summary,
      fnfReopened: false,
    };
  }

  static async deletePostFnfAdjustment(
    tenantId: string,
    exitId: string,
    adjustmentId: string,
    actorId: string,
    req?: any
  ) {
    const store = await readSettingJson<{ items: PostFnfAdjustment[] }>(
      tenantId,
      SETTING_KEY_POST_FNF_ADJUSTMENTS,
      { items: [] },
      req
    );
    const items = [...(store.items || [])];
    const idx = items.findIndex((a) => a.id === adjustmentId && a.exitId === exitId);
    if (idx === -1) {
      throw new AlumniLmsHttpError(404, "ADJUSTMENT_NOT_FOUND", "Adjustment not found.");
    }
    if (items[idx].status !== "draft") {
      throw new AlumniLmsHttpError(
        400,
        "CANNOT_DELETE_NON_DRAFT",
        "Only draft Post-F&F adjustments can be deleted."
      );
    }
    const [removed] = items.splice(idx, 1);
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_ALUMNI_POST_FNF,
      SETTING_KEY_POST_FNF_ADJUSTMENTS,
      { items },
      actorId,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId,
      action: "POST_FNF_ADJUSTMENT_DELETED",
      entityType: "PostFnfAdjustment",
      entityId: removed.id,
      oldState: removed,
    });

    return { success: true, deletedId: removed.id };
  }

  // =======================================================================
  // 3. CORPORATE LMS — COURSES, SCORM 1.2/2004, QUIZ ENGINE & LEARNING PLANS
  // =======================================================================

  private static normalizeLessons(rawLessons: any[], defaultPassingScore: number): LmsLesson[] {
    if (!Array.isArray(rawLessons)) return [];
    const allowedTypes = new Set<LmsLessonType>(["video", "article", "scorm_package", "quiz"]);

    return rawLessons.map((raw, idx) => {
      const type = String(raw?.type || "article").toLowerCase() as LmsLessonType;
      if (!allowedTypes.has(type)) {
        throw new AlumniLmsHttpError(
          400,
          "INVALID_LESSON_TYPE",
          `Lesson '${raw?.title || idx + 1}' has unsupported type '${type}'.`
        );
      }

      const title = String(raw?.title || "").trim();
      if (!title) {
        throw new AlumniLmsHttpError(400, "LESSON_TITLE_REQUIRED", "Every lesson must have a title.");
      }

      const lessonId = raw?.id ? String(raw.id) : `lsn-${crypto.randomUUID().slice(0, 8)}`;

      let scorm: LmsScormMetadata | null = null;
      if (type === "scorm_package") {
        const s = raw.scorm || {};
        const version: ScormVersion = String(s.version || "1.2") === "2004" ? "2004" : "1.2";
        const packageUrl = String(s.packageUrl || raw.packageUrl || "").trim();
        if (!packageUrl) {
          throw new AlumniLmsHttpError(
            400,
            "SCORM_PACKAGE_URL_REQUIRED",
            `SCORM lesson '${title}' requires scorm.packageUrl.`
          );
        }
        scorm = {
          version,
          packageUrl,
          launchUrl: String(s.launchUrl || packageUrl).trim(),
          identifier: String(s.identifier || `SCO-${lessonId.toUpperCase()}`).trim(),
          manifestTitle: String(s.manifestTitle || title).trim(),
          masteryScore: Math.max(0, Math.min(100, Number(s.masteryScore ?? defaultPassingScore ?? 80))),
        };
      }

      let quiz: LmsQuizConfig | null = null;
      if (type === "quiz") {
        const qCfg = raw.quiz || {};
        const rawQuestions = Array.isArray(qCfg.questions) ? qCfg.questions : [];
        if (rawQuestions.length === 0) {
          throw new AlumniLmsHttpError(
            400,
            "QUIZ_QUESTIONS_REQUIRED",
            `Quiz lesson '${title}' must include at least one question.`
          );
        }
        const questions: LmsQuizQuestion[] = rawQuestions.map((q: any, qIdx: number) => {
          const prompt = String(q?.prompt || "").trim();
          const options = Array.isArray(q?.options)
            ? q.options.map((o: any) => String(o).trim()).filter(Boolean)
            : [];
          const correctOptionIndex = Number(q?.correctOptionIndex);
          if (!prompt || options.length < 2) {
            throw new AlumniLmsHttpError(
              400,
              "INVALID_QUIZ_QUESTION",
              `Question #${qIdx + 1} in '${title}' requires a prompt and at least 2 options.`
            );
          }
          if (
            !Number.isInteger(correctOptionIndex) ||
            correctOptionIndex < 0 ||
            correctOptionIndex >= options.length
          ) {
            throw new AlumniLmsHttpError(
              400,
              "INVALID_CORRECT_OPTION",
              `Question #${qIdx + 1} in '${title}' has out-of-range correctOptionIndex.`
            );
          }
          return {
            id: q?.id ? String(q.id) : `q-${crypto.randomUUID().slice(0, 8)}`,
            prompt,
            options,
            correctOptionIndex,
            explanation: q?.explanation ? String(q.explanation).trim() : undefined,
            points: Math.max(1, Number(q?.points || 1)),
          };
        });

        quiz = {
          passingScore: Math.max(
            0,
            Math.min(100, Number(qCfg.passingScore ?? defaultPassingScore ?? 80))
          ),
          shuffleQuestions: Boolean(qCfg.shuffleQuestions ?? true),
          shuffleOptions: Boolean(qCfg.shuffleOptions ?? true),
          maxAttempts: Math.max(0, Number(qCfg.maxAttempts ?? 3)),
          timeLimitMinutes:
            qCfg.timeLimitMinutes !== undefined && qCfg.timeLimitMinutes !== null
              ? Math.max(1, Number(qCfg.timeLimitMinutes))
              : null,
          questions,
        };
      }

      return {
        id: lessonId,
        orderIndex: Number(raw?.orderIndex ?? idx + 1),
        title,
        type,
        durationMinutes: Math.max(1, Number(raw?.durationMinutes || 15)),
        isRequired: raw?.isRequired !== false,
        videoUrl: type === "video" ? String(raw?.videoUrl || "").trim() || null : null,
        articleContent:
          type === "article" ? String(raw?.articleContent || raw?.content || "").trim() || null : null,
        scorm,
        quiz,
      };
    });
  }

  private static sanitizeLessonForLearner(lesson: LmsLesson): any {
    if (lesson.type !== "quiz" || !lesson.quiz) {
      return lesson;
    }
    // ANTI-CHEAT: Never expose correctOptionIndex or explanation in course catalog / learner listings
    return {
      ...lesson,
      quiz: {
        passingScore: lesson.quiz.passingScore,
        shuffleQuestions: lesson.quiz.shuffleQuestions,
        shuffleOptions: lesson.quiz.shuffleOptions,
        maxAttempts: lesson.quiz.maxAttempts,
        timeLimitMinutes: lesson.quiz.timeLimitMinutes ?? null,
        questionCount: lesson.quiz.questions.length,
        questions: lesson.quiz.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: q.options,
          points: q.points,
        })),
      },
    };
  }

  // --- HR LMS COURSES CRUD ---

  static async listHrCourses(tenantId: string, req?: any) {
    const [courseStore, certStore, assignStore] = await Promise.all([
      readSettingJson<{ courses: LmsCourse[] }>(tenantId, SETTING_KEY_LMS_COURSES, { courses: [] }, req),
      readSettingJson<{ certificates: LmsCertificate[] }>(
        tenantId,
        SETTING_KEY_LMS_CERTIFICATES,
        { certificates: [] },
        req
      ),
      readSettingJson<{ assignments: LmsPlanAssignment[] }>(
        tenantId,
        SETTING_KEY_LMS_ASSIGNMENTS,
        { assignments: [] },
        req
      ),
    ]);

    const certs = certStore.certificates || [];
    const assigns = assignStore.assignments || [];

    return (courseStore.courses || []).map((course) => {
      const certifiedCount = certs.filter((c) => c.courseId === course.id).length;
      const enrolledCount = new Set(
        assigns
          .filter((a) => Boolean(a.courseDueDates?.[course.id]))
          .map((a) => a.employeeId)
      ).size;
      return {
        ...course,
        lessonCount: course.lessons.length,
        hasScorm: course.lessons.some((l) => l.type === "scorm_package"),
        hasQuiz: course.lessons.some((l) => l.type === "quiz"),
        enrolledCount,
        certifiedCount,
      };
    });
  }

  static async getHrCourse(tenantId: string, courseId: string, req?: any) {
    const store = await readSettingJson<{ courses: LmsCourse[] }>(
      tenantId,
      SETTING_KEY_LMS_COURSES,
      { courses: [] },
      req
    );
    const course = (store.courses || []).find((c) => c.id === courseId);
    if (!course) {
      throw new AlumniLmsHttpError(404, "COURSE_NOT_FOUND", "LMS course not found.");
    }
    return course;
  }

  static async createHrCourse(
    tenantId: string,
    actorId: string,
    body: any,
    req?: any
  ): Promise<LmsCourse> {
    const title = String(body?.title || "").trim();
    if (!title) {
      throw new AlumniLmsHttpError(400, "COURSE_TITLE_REQUIRED", "Course title is required.");
    }

    const passingScore = Math.max(0, Math.min(100, Number(body?.passingScore ?? 80)));
    const lessons = this.normalizeLessons(body?.lessons || [], passingScore);
    const estimatedMinutes =
      Number(body?.estimatedMinutes) ||
      lessons.reduce((sum, l) => sum + Number(l.durationMinutes || 0), 0) ||
      30;

    const now = new Date().toISOString();
    const course: LmsCourse = {
      id: `lms-${crypto.randomUUID().slice(0, 10)}`,
      tenantId,
      title,
      code:
        String(body?.code || "").trim() ||
        `LMS-${Date.now().toString(36).toUpperCase().slice(-5)}`,
      category: String(body?.category || "Compliance & Onboarding").trim(),
      description: body?.description ? String(body.description).trim() : null,
      instructor: String(body?.instructor || "Corporate Academy").trim(),
      passingScore,
      estimatedMinutes,
      isMandatory: Boolean(body?.isMandatory ?? false),
      skillTags: Array.isArray(body?.skillTags)
        ? body.skillTags.map((t: any) => String(t).trim()).filter(Boolean)
        : [],
      status: ["draft", "published", "archived"].includes(String(body?.status || "").toLowerCase())
        ? (String(body.status).toLowerCase() as "draft" | "published" | "archived")
        : "published",
      lessons,
      createdBy: actorId,
      createdAt: now,
      updatedAt: now,
    };

    const store = await readSettingJson<{ courses: LmsCourse[] }>(
      tenantId,
      SETTING_KEY_LMS_COURSES,
      { courses: [] },
      req
    );
    const nextCourses = [course, ...(store.courses || [])];
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_COURSES,
      { courses: nextCourses },
      actorId,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId,
      action: "LMS_COURSE_CREATED",
      entityType: "LmsCourse",
      entityId: course.id,
      newState: { id: course.id, title: course.title, lessonCount: course.lessons.length },
    });

    return course;
  }

  static async updateHrCourse(
    tenantId: string,
    courseId: string,
    actorId: string,
    body: any,
    req?: any
  ): Promise<LmsCourse> {
    const store = await readSettingJson<{ courses: LmsCourse[] }>(
      tenantId,
      SETTING_KEY_LMS_COURSES,
      { courses: [] },
      req
    );
    const courses = [...(store.courses || [])];
    const idx = courses.findIndex((c) => c.id === courseId);
    if (idx === -1) {
      throw new AlumniLmsHttpError(404, "COURSE_NOT_FOUND", "LMS course not found.");
    }

    const existing = courses[idx];
    const passingScore =
      body?.passingScore !== undefined
        ? Math.max(0, Math.min(100, Number(body.passingScore)))
        : existing.passingScore;
    const lessons =
      body?.lessons !== undefined
        ? this.normalizeLessons(body.lessons, passingScore)
        : existing.lessons;

    const updated: LmsCourse = {
      ...existing,
      title: body?.title !== undefined ? String(body.title).trim() || existing.title : existing.title,
      code: body?.code !== undefined ? String(body.code).trim() || existing.code : existing.code,
      category:
        body?.category !== undefined
          ? String(body.category).trim() || existing.category
          : existing.category,
      description:
        body?.description !== undefined
          ? body.description
            ? String(body.description).trim()
            : null
          : existing.description,
      instructor:
        body?.instructor !== undefined
          ? String(body.instructor).trim() || existing.instructor
          : existing.instructor,
      passingScore,
      estimatedMinutes:
        body?.estimatedMinutes !== undefined
          ? Math.max(1, Number(body.estimatedMinutes))
          : lessons.reduce((sum, l) => sum + Number(l.durationMinutes || 0), 0) ||
            existing.estimatedMinutes,
      isMandatory: body?.isMandatory !== undefined ? Boolean(body.isMandatory) : existing.isMandatory,
      skillTags:
        body?.skillTags !== undefined && Array.isArray(body.skillTags)
          ? body.skillTags.map((t: any) => String(t).trim()).filter(Boolean)
          : existing.skillTags,
      status:
        body?.status && ["draft", "published", "archived"].includes(String(body.status).toLowerCase())
          ? (String(body.status).toLowerCase() as "draft" | "published" | "archived")
          : existing.status,
      lessons,
      updatedAt: new Date().toISOString(),
    };

    courses[idx] = updated;
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_COURSES,
      { courses },
      actorId,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId,
      action: "LMS_COURSE_UPDATED",
      entityType: "LmsCourse",
      entityId: updated.id,
      newState: { id: updated.id, title: updated.title, lessonCount: updated.lessons.length },
    });

    return updated;
  }

  static async deleteHrCourse(tenantId: string, courseId: string, actorId: string, req?: any) {
    const store = await readSettingJson<{ courses: LmsCourse[] }>(
      tenantId,
      SETTING_KEY_LMS_COURSES,
      { courses: [] },
      req
    );
    const courses = [...(store.courses || [])];
    const idx = courses.findIndex((c) => c.id === courseId);
    if (idx === -1) {
      throw new AlumniLmsHttpError(404, "COURSE_NOT_FOUND", "LMS course not found.");
    }
    const [removed] = courses.splice(idx, 1);
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_COURSES,
      { courses },
      actorId,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId,
      action: "LMS_COURSE_DELETED",
      entityType: "LmsCourse",
      entityId: removed.id,
      oldState: { id: removed.id, title: removed.title },
    });

    return { success: true, deletedId: removed.id };
  }

  // --- HR LEARNING PLANS CRUD & 1-CLICK ENROLL ---

  static async listHrLearningPlans(tenantId: string, req?: any) {
    const [planStore, courseStore, assignStore] = await Promise.all([
      readSettingJson<{ plans: LmsLearningPlan[] }>(tenantId, SETTING_KEY_LMS_PLANS, { plans: [] }, req),
      readSettingJson<{ courses: LmsCourse[] }>(tenantId, SETTING_KEY_LMS_COURSES, { courses: [] }, req),
      readSettingJson<{ assignments: LmsPlanAssignment[] }>(
        tenantId,
        SETTING_KEY_LMS_ASSIGNMENTS,
        { assignments: [] },
        req
      ),
    ]);

    const courseMap = new Map((courseStore.courses || []).map((c) => [c.id, c]));
    const assignments = assignStore.assignments || [];

    return (planStore.plans || []).map((plan) => {
      const planAssigns = assignments.filter((a) => a.planId === plan.id);
      return {
        ...plan,
        enrolledEmployeesCount: planAssigns.length,
        items: plan.items.map((item) => {
          const c = courseMap.get(item.courseId);
          return {
            ...item,
            courseTitle: c?.title || "Unknown Course",
            courseCode: c?.code || "",
            passingScore: c?.passingScore ?? 80,
          };
        }),
      };
    });
  }

  static async createHrLearningPlan(
    tenantId: string,
    actorId: string,
    body: any,
    req?: any
  ): Promise<LmsLearningPlan> {
    const title = String(body?.title || "").trim();
    if (!title) {
      throw new AlumniLmsHttpError(400, "PLAN_TITLE_REQUIRED", "Learning plan title is required.");
    }

    const triggerRaw = String(body?.triggerType || "onboarding").toLowerCase() as LearningPlanTriggerType;
    const allowedTriggers = new Set<LearningPlanTriggerType>([
      "onboarding",
      "role",
      "department",
      "skill_gap",
      "manual",
    ]);
    if (!allowedTriggers.has(triggerRaw)) {
      throw new AlumniLmsHttpError(400, "INVALID_TRIGGER_TYPE", `Invalid triggerType '${triggerRaw}'.`);
    }

    const rawItems = Array.isArray(body?.items) ? body.items : [];
    const items: LmsLearningPlanItem[] = rawItems
      .filter((i: any) => Boolean(i?.courseId))
      .map((i: any, idx: number) => ({
        courseId: String(i.courseId),
        dueDayOffset: Math.max(0, Number(i.dueDayOffset ?? 7)),
        isMandatory: i.isMandatory !== false,
        orderIndex: Number(i.orderIndex ?? idx + 1),
      }));

    if (items.length === 0) {
      throw new AlumniLmsHttpError(
        400,
        "PLAN_COURSES_REQUIRED",
        "Learning plan must include at least one course item."
      );
    }

    const now = new Date().toISOString();
    const plan: LmsLearningPlan = {
      id: `lp-${crypto.randomUUID().slice(0, 10)}`,
      tenantId,
      title,
      description: body?.description ? String(body.description).trim() : null,
      triggerType: triggerRaw,
      targetDepartmentIds: Array.isArray(body?.targetDepartmentIds)
        ? body.targetDepartmentIds.map((x: any) => String(x)).filter(Boolean)
        : [],
      targetDesignationIds: Array.isArray(body?.targetDesignationIds)
        ? body.targetDesignationIds.map((x: any) => String(x)).filter(Boolean)
        : [],
      targetRoles: Array.isArray(body?.targetRoles)
        ? body.targetRoles.map((x: any) => String(x).trim()).filter(Boolean)
        : [],
      targetSkillNames: Array.isArray(body?.targetSkillNames)
        ? body.targetSkillNames.map((x: any) => String(x).trim()).filter(Boolean)
        : [],
      autoAssignOnOnboarding: Boolean(
        body?.autoAssignOnOnboarding ?? triggerRaw === "onboarding"
      ),
      isActive: body?.isActive !== false,
      items,
      createdBy: actorId,
      createdAt: now,
      updatedAt: now,
    };

    const store = await readSettingJson<{ plans: LmsLearningPlan[] }>(
      tenantId,
      SETTING_KEY_LMS_PLANS,
      { plans: [] },
      req
    );
    const nextPlans = [plan, ...(store.plans || [])];
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_PLANS,
      { plans: nextPlans },
      actorId,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId,
      action: "LMS_LEARNING_PLAN_CREATED",
      entityType: "LmsLearningPlan",
      entityId: plan.id,
      newState: { id: plan.id, title: plan.title, triggerType: plan.triggerType },
    });

    return plan;
  }

  static async updateHrLearningPlan(
    tenantId: string,
    planId: string,
    actorId: string,
    body: any,
    req?: any
  ): Promise<LmsLearningPlan> {
    const store = await readSettingJson<{ plans: LmsLearningPlan[] }>(
      tenantId,
      SETTING_KEY_LMS_PLANS,
      { plans: [] },
      req
    );
    const plans = [...(store.plans || [])];
    const idx = plans.findIndex((p) => p.id === planId);
    if (idx === -1) {
      throw new AlumniLmsHttpError(404, "PLAN_NOT_FOUND", "Learning plan not found.");
    }

    const existing = plans[idx];
    const items: LmsLearningPlanItem[] = Array.isArray(body?.items)
      ? body.items
          .filter((i: any) => Boolean(i?.courseId))
          .map((i: any, iIdx: number) => ({
            courseId: String(i.courseId),
            dueDayOffset: Math.max(0, Number(i.dueDayOffset ?? 7)),
            isMandatory: i.isMandatory !== false,
            orderIndex: Number(i.orderIndex ?? iIdx + 1),
          }))
      : existing.items;

    const updated: LmsLearningPlan = {
      ...existing,
      title: body?.title !== undefined ? String(body.title).trim() || existing.title : existing.title,
      description:
        body?.description !== undefined
          ? body.description
            ? String(body.description).trim()
            : null
          : existing.description,
      triggerType: body?.triggerType
        ? (String(body.triggerType).toLowerCase() as LearningPlanTriggerType)
        : existing.triggerType,
      targetDepartmentIds: Array.isArray(body?.targetDepartmentIds)
        ? body.targetDepartmentIds.map((x: any) => String(x)).filter(Boolean)
        : existing.targetDepartmentIds,
      targetDesignationIds: Array.isArray(body?.targetDesignationIds)
        ? body.targetDesignationIds.map((x: any) => String(x)).filter(Boolean)
        : existing.targetDesignationIds,
      targetRoles: Array.isArray(body?.targetRoles)
        ? body.targetRoles.map((x: any) => String(x).trim()).filter(Boolean)
        : existing.targetRoles,
      targetSkillNames: Array.isArray(body?.targetSkillNames)
        ? body.targetSkillNames.map((x: any) => String(x).trim()).filter(Boolean)
        : existing.targetSkillNames,
      autoAssignOnOnboarding:
        body?.autoAssignOnOnboarding !== undefined
          ? Boolean(body.autoAssignOnOnboarding)
          : existing.autoAssignOnOnboarding,
      isActive: body?.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
      items,
      updatedAt: new Date().toISOString(),
    };

    plans[idx] = updated;
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_PLANS,
      { plans },
      actorId,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId,
      action: "LMS_LEARNING_PLAN_UPDATED",
      entityType: "LmsLearningPlan",
      entityId: updated.id,
      newState: { id: updated.id, title: updated.title },
    });

    return updated;
  }

  static async deleteHrLearningPlan(tenantId: string, planId: string, actorId: string, req?: any) {
    const store = await readSettingJson<{ plans: LmsLearningPlan[] }>(
      tenantId,
      SETTING_KEY_LMS_PLANS,
      { plans: [] },
      req
    );
    const plans = [...(store.plans || [])];
    const idx = plans.findIndex((p) => p.id === planId);
    if (idx === -1) {
      throw new AlumniLmsHttpError(404, "PLAN_NOT_FOUND", "Learning plan not found.");
    }
    const [removed] = plans.splice(idx, 1);
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_PLANS,
      { plans },
      actorId,
      req
    );

    await AuditService.logMutation({
      tenantId,
      actorId,
      action: "LMS_LEARNING_PLAN_DELETED",
      entityType: "LmsLearningPlan",
      entityId: removed.id,
      oldState: { id: removed.id, title: removed.title },
    });

    return { success: true, deletedId: removed.id };
  }

  static async enrollMatchingEmployeesForPlan(
    tenantId: string,
    planId: string,
    actorId: string,
    options?: { employeeIds?: string[] },
    req?: any
  ) {
    const planStore = await readSettingJson<{ plans: LmsLearningPlan[] }>(
      tenantId,
      SETTING_KEY_LMS_PLANS,
      { plans: [] },
      req
    );
    const plan = (planStore.plans || []).find((p) => p.id === planId);
    if (!plan) {
      throw new AlumniLmsHttpError(404, "PLAN_NOT_FOUND", "Learning plan not found.");
    }

    const db = getTenantDb(req) as any;
    const employees: any[] = await db.employee.findMany({
      where: {
        tenantId,
        status: { notIn: ["terminated", "inactive"] },
        ...(options?.employeeIds?.length ? { id: { in: options.employeeIds } } : {}),
      },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        email: true,
        position: true,
        departmentId: true,
        designationId: true,
        joinedAt: true,
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
      },
    });

    // Load skill gap assessments when skill_gap trigger or targetSkillNames configured
    let skillGapMap = new Map<string, string[]>();
    if (plan.triggerType === "skill_gap" || plan.targetSkillNames.length > 0) {
      const assessments: any[] = db.employeeSkillAssessment
        ? await db.employeeSkillAssessment
            .findMany({
              where: { tenantId },
              include: { skill: { select: { name: true, targetLevel: true } } },
            })
            .catch(() => [])
        : [];

      const wantedSkills = plan.targetSkillNames.map((s) => s.toLowerCase());
      for (const a of assessments || []) {
        const targetLvl = Number(a.targetLevel ?? a.skill?.targetLevel ?? 4);
        const currentLvl = Number(a.currentLevel ?? 0);
        const skillName = String(a.skill?.name || "").trim();
        if (currentLvl < targetLvl && skillName) {
          const matchesWanted =
            wantedSkills.length === 0 ||
            wantedSkills.some((w) => skillName.toLowerCase().includes(w));
          if (matchesWanted) {
            const existing = skillGapMap.get(a.employeeId) || [];
            existing.push(skillName);
            skillGapMap.set(a.employeeId, existing);
          }
        }
      }
    }

    const matched: Array<{ employee: any; reason: string }> = [];
    const hasExplicitFilter = Boolean(options?.employeeIds?.length);

    for (const emp of employees || []) {
      if (hasExplicitFilter) {
        matched.push({ employee: emp, reason: "manual_selection" });
        continue;
      }

      const reasons: string[] = [];
      let passes = true;

      if (plan.targetDepartmentIds.length > 0) {
        if (emp.departmentId && plan.targetDepartmentIds.includes(emp.departmentId)) {
          reasons.push(`department:${emp.department?.name || emp.departmentId}`);
        } else {
          passes = false;
        }
      }

      if (passes && plan.targetDesignationIds.length > 0) {
        if (emp.designationId && plan.targetDesignationIds.includes(emp.designationId)) {
          reasons.push(`designation:${emp.designation?.name || emp.designationId}`);
        } else {
          passes = false;
        }
      }

      if (passes && plan.targetRoles.length > 0) {
        const roleHaystack = `${emp.position || ""} ${emp.designation?.name || ""}`.toLowerCase();
        const hitRole = plan.targetRoles.find((r) => roleHaystack.includes(r.toLowerCase()));
        if (hitRole) {
          reasons.push(`role:${hitRole}`);
        } else {
          passes = false;
        }
      }

      if (passes && (plan.triggerType === "skill_gap" || plan.targetSkillNames.length > 0)) {
        const gaps = skillGapMap.get(emp.id) || [];
        if (gaps.length > 0) {
          reasons.push(`skill_gap:${gaps.join(",")}`);
        } else {
          passes = false;
        }
      }

      if (passes) {
        if (reasons.length === 0 && plan.triggerType === "onboarding") {
          reasons.push("onboarding:all_active");
        }
        if (reasons.length > 0 || plan.triggerType === "onboarding") {
          matched.push({ employee: emp, reason: reasons.join("; ") || plan.triggerType });
        }
      }
    }

    const assignStore = await readSettingJson<{ assignments: LmsPlanAssignment[] }>(
      tenantId,
      SETTING_KEY_LMS_ASSIGNMENTS,
      { assignments: [] },
      req
    );
    const assignments = [...(assignStore.assignments || [])];
    const now = new Date();
    const nowIso = now.toISOString();

    let newlyEnrolledCount = 0;
    let alreadyEnrolledCount = 0;
    const createdOrExisting: LmsPlanAssignment[] = [];

    for (const { employee, reason } of matched) {
      const existing = assignments.find(
        (a) => a.planId === plan.id && a.employeeId === employee.id
      );
      if (existing) {
        alreadyEnrolledCount++;
        createdOrExisting.push(existing);
        continue;
      }

      const anchorDate =
        plan.triggerType === "onboarding" && employee.joinedAt
          ? new Date(employee.joinedAt)
          : now;
      const validAnchor = Number.isNaN(anchorDate.getTime()) ? now : anchorDate;

      const courseDueDates: Record<string, string> = {};
      for (const item of plan.items) {
        courseDueDates[item.courseId] = addDaysIso(validAnchor, item.dueDayOffset);
      }

      const assignment: LmsPlanAssignment = {
        id: `lpa-${crypto.randomUUID().slice(0, 10)}`,
        tenantId,
        planId: plan.id,
        employeeId: employee.id,
        matchedReason: reason,
        assignedBy: actorId,
        assignedAt: nowIso,
        courseDueDates,
      };
      assignments.push(assignment);
      createdOrExisting.push(assignment);
      newlyEnrolledCount++;
    }

    if (newlyEnrolledCount > 0) {
      await writeSettingJson(
        tenantId,
        SETTING_GROUP_LMS,
        SETTING_KEY_LMS_ASSIGNMENTS,
        { assignments },
        actorId,
        req
      );
      await AuditService.logMutation({
        tenantId,
        actorId,
        action: "LMS_LEARNING_PLAN_ENROLLED",
        entityType: "LmsLearningPlan",
        entityId: plan.id,
        newState: { planId: plan.id, newlyEnrolledCount, matchedCount: matched.length },
      });
    }

    return {
      planId: plan.id,
      planTitle: plan.title,
      matchedCount: matched.length,
      newlyEnrolledCount,
      alreadyEnrolledCount,
      matchedEmployees: matched.map(({ employee, reason }) => ({
        id: employee.id,
        employeeCode: employee.employeeCode,
        name: `${employee.firstName || ""} ${employee.lastName || ""}`.trim(),
        reason,
      })),
      assignments: createdOrExisting,
    };
  }

  // --- COURSE COMPLETION & CERTIFICATE ISSUANCE ENGINE ---

  private static async evaluateAndIssueCourseCertificate(
    tenantId: string,
    employee: { id: string; firstName?: string | null; lastName?: string | null; employeeCode?: string | null; email?: string | null },
    course: LmsCourse,
    req?: any
  ): Promise<{
    progressPercent: number;
    completedLessonsCount: number;
    requiredLessonsCount: number;
    courseCompleted: boolean;
    bestScore: number | null;
    certificate: LmsCertificate | null;
  }> {
    const [cmiStore, attemptStore, lessonCompStore, certStore] = await Promise.all([
      readSettingJson<{ records: Record<string, LmsScormCmiState> }>(
        tenantId,
        SETTING_KEY_LMS_SCORM_CMI,
        { records: {} },
        req
      ),
      readSettingJson<{ attempts: LmsQuizAttempt[] }>(
        tenantId,
        SETTING_KEY_LMS_QUIZ_ATTEMPTS,
        { attempts: [] },
        req
      ),
      readSettingJson<{ completions: Record<string, LmsLessonCompletion> }>(
        tenantId,
        SETTING_KEY_LMS_LESSON_COMPLETIONS,
        { completions: {} },
        req
      ),
      readSettingJson<{ certificates: LmsCertificate[] }>(
        tenantId,
        SETTING_KEY_LMS_CERTIFICATES,
        { certificates: [] },
        req
      ),
    ]);

    const requiredLessons = course.lessons.filter((l) => l.isRequired !== false);
    const targetLessons = requiredLessons.length > 0 ? requiredLessons : course.lessons;

    let completedCount = 0;
    const scores: number[] = [];

    for (const lesson of targetLessons) {
      const k = `${employee.id}:${course.id}:${lesson.id}`;
      if (lesson.type === "scorm_package") {
        const cmi = cmiStore.records?.[k];
        if (cmi?.completed) completedCount++;
        if (cmi?.scoreRaw !== null && cmi?.scoreRaw !== undefined) {
          scores.push(Number(cmi.scoreRaw));
        } else if (cmi?.scoreScaled !== null && cmi?.scoreScaled !== undefined) {
          scores.push(round2(Number(cmi.scoreScaled) * 100));
        }
      } else if (lesson.type === "quiz") {
        const attempts = (attemptStore.attempts || []).filter(
          (a) =>
            a.employeeId === employee.id &&
            a.courseId === course.id &&
            a.lessonId === lesson.id
        );
        const passedAttempt = attempts.find((a) => a.passed);
        if (passedAttempt) completedCount++;
        if (attempts.length > 0) {
          scores.push(Math.max(...attempts.map((a) => Number(a.scorePercent || 0))));
        }
      } else {
        const comp = lessonCompStore.completions?.[k];
        if (comp?.completed) completedCount++;
      }
    }

    const totalReq = targetLessons.length;
    const progressPercent = totalReq > 0 ? Math.round((completedCount / totalReq) * 100) : 0;
    const bestScore = scores.length > 0 ? round2(Math.max(...scores)) : null;
    const courseCompleted =
      totalReq > 0 &&
      completedCount === totalReq &&
      (bestScore === null || bestScore >= course.passingScore);

    let certificate =
      (certStore.certificates || []).find(
        (c) => c.employeeId === employee.id && c.courseId === course.id
      ) || null;

    if (courseCompleted && !certificate) {
      const issuedAt = new Date().toISOString();
      const year = new Date().getUTCFullYear();
      const certificateCode = `CERT-LMS-${year}-${crypto
        .randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;
      const employeeName =
        `${employee.firstName || ""} ${employee.lastName || ""}`.trim() ||
        employee.email ||
        "Employee";
      const verificationHash = crypto
        .createHash("sha256")
        .update(`${tenantId}|${employee.id}|${course.id}|${certificateCode}|${issuedAt}`)
        .digest("hex")
        .slice(0, 32);

      certificate = {
        id: `cert-${crypto.randomUUID().slice(0, 10)}`,
        tenantId,
        certificateCode,
        verificationHash,
        employeeId: employee.id,
        employeeName,
        employeeCode: employee.employeeCode || null,
        courseId: course.id,
        courseTitle: course.title,
        courseCode: course.code,
        scorePercent: bestScore,
        issuedAt,
      };

      const nextCerts = [certificate, ...(certStore.certificates || [])];
      await writeSettingJson(
        tenantId,
        SETTING_GROUP_LMS,
        SETTING_KEY_LMS_CERTIFICATES,
        { certificates: nextCerts },
        employee.id,
        req
      );

      await AuditService.logMutation({
        tenantId,
        actorId: employee.id,
        action: "LMS_CERTIFICATE_ISSUED",
        entityType: "LmsCertificate",
        entityId: certificate.id,
        newState: certificate,
      });
    }

    return {
      progressPercent,
      completedLessonsCount: completedCount,
      requiredLessonsCount: totalReq,
      courseCompleted,
      bestScore,
      certificate,
    };
  }

  // --- ESS LMS VIEWS (STRICTLY SELF-SCOPED & ANTI-CHEAT SANITIZED) ---

  static async getLearnerCourses(tenantId: string, req: AuthRequest) {
    const employee = await this.resolveActiveLearnerEmployee(tenantId, req);
    if (!employee) return [];

    const [courseStore, assignStore, cmiStore, attemptStore, compStore, certStore] =
      await Promise.all([
        readSettingJson<{ courses: LmsCourse[] }>(
          tenantId,
          SETTING_KEY_LMS_COURSES,
          { courses: [] },
          req
        ),
        readSettingJson<{ assignments: LmsPlanAssignment[] }>(
          tenantId,
          SETTING_KEY_LMS_ASSIGNMENTS,
          { assignments: [] },
          req
        ),
        readSettingJson<{ records: Record<string, LmsScormCmiState> }>(
          tenantId,
          SETTING_KEY_LMS_SCORM_CMI,
          { records: {} },
          req
        ),
        readSettingJson<{ attempts: LmsQuizAttempt[] }>(
          tenantId,
          SETTING_KEY_LMS_QUIZ_ATTEMPTS,
          { attempts: [] },
          req
        ),
        readSettingJson<{ completions: Record<string, LmsLessonCompletion> }>(
          tenantId,
          SETTING_KEY_LMS_LESSON_COMPLETIONS,
          { completions: {} },
          req
        ),
        readSettingJson<{ certificates: LmsCertificate[] }>(
          tenantId,
          SETTING_KEY_LMS_CERTIFICATES,
          { certificates: [] },
          req
        ),
      ]);

    const myAssignments = (assignStore.assignments || []).filter(
      (a) => a.employeeId === employee.id
    );
    const assignedDueByCourse = new Map<string, string>();
    for (const a of myAssignments) {
      for (const [cId, due] of Object.entries(a.courseDueDates || {})) {
        if (!assignedDueByCourse.has(cId) || due < assignedDueByCourse.get(cId)!) {
          assignedDueByCourse.set(cId, due);
        }
      }
    }

    const visibleCourses = (courseStore.courses || []).filter(
      (c) => c.status === "published" || assignedDueByCourse.has(c.id)
    );

    return visibleCourses.map((course) => {
      const sanitizedLessons = course.lessons.map((lesson) => {
        const key = `${employee.id}:${course.id}:${lesson.id}`;
        const base = this.sanitizeLessonForLearner(lesson);
        if (lesson.type === "scorm_package") {
          const cmi = cmiStore.records?.[key] || null;
          return {
            ...base,
            completed: Boolean(cmi?.completed),
            scormStatus: cmi?.lessonStatus || cmi?.completionStatus || "not attempted",
            score: cmi?.scoreRaw ?? (cmi?.scoreScaled != null ? round2(cmi.scoreScaled * 100) : null),
          };
        }
        if (lesson.type === "quiz") {
          const attempts = (attemptStore.attempts || []).filter(
            (a) =>
              a.employeeId === employee.id &&
              a.courseId === course.id &&
              a.lessonId === lesson.id
          );
          const best = attempts.length
            ? Math.max(...attempts.map((a) => Number(a.scorePercent || 0)))
            : null;
          const passed = attempts.some((a) => a.passed);
          return {
            ...base,
            completed: passed,
            passed,
            attemptsUsed: attempts.length,
            bestScore: best,
          };
        }
        const comp = compStore.completions?.[key];
        return {
          ...base,
          completed: Boolean(comp?.completed),
        };
      });

      const reqLessons = sanitizedLessons.filter((l: any) => l.isRequired !== false);
      const totalReq = reqLessons.length || sanitizedLessons.length;
      const doneReq = (reqLessons.length ? reqLessons : sanitizedLessons).filter(
        (l: any) => l.completed
      ).length;
      const progressPercent = totalReq > 0 ? Math.round((doneReq / totalReq) * 100) : 0;
      const certificate =
        (certStore.certificates || []).find(
          (c) => c.employeeId === employee.id && c.courseId === course.id
        ) || null;

      return {
        id: course.id,
        title: course.title,
        code: course.code,
        category: course.category,
        description: course.description,
        instructor: course.instructor,
        passingScore: course.passingScore,
        estimatedMinutes: course.estimatedMinutes,
        isMandatory: course.isMandatory,
        skillTags: course.skillTags,
        status: course.status,
        dueDate: assignedDueByCourse.get(course.id) || null,
        isAssigned: assignedDueByCourse.has(course.id),
        progressPercent,
        completedLessonsCount: doneReq,
        totalLessonsCount: totalReq,
        courseCompleted: Boolean(certificate) || (totalReq > 0 && doneReq === totalReq),
        certificate,
        lessons: sanitizedLessons,
      };
    });
  }

  static async getLearnerLearningPlans(tenantId: string, req: AuthRequest) {
    const employee = await this.resolveActiveLearnerEmployee(tenantId, req);
    if (!employee) return [];

    const [planStore, assignStore, learnerCourses] = await Promise.all([
      readSettingJson<{ plans: LmsLearningPlan[] }>(
        tenantId,
        SETTING_KEY_LMS_PLANS,
        { plans: [] },
        req
      ),
      readSettingJson<{ assignments: LmsPlanAssignment[] }>(
        tenantId,
        SETTING_KEY_LMS_ASSIGNMENTS,
        { assignments: [] },
        req
      ),
      this.getLearnerCourses(tenantId, req),
    ]);

    const courseMap = new Map(learnerCourses.map((c: any) => [c.id, c]));
    const planMap = new Map((planStore.plans || []).map((p) => [p.id, p]));
    const myAssignments = (assignStore.assignments || []).filter(
      (a) => a.employeeId === employee.id
    );

    const nowMs = Date.now();

    return myAssignments
      .map((assignment) => {
        const plan = planMap.get(assignment.planId);
        if (!plan) return null;

        const courses = plan.items.map((item) => {
          const c: any = courseMap.get(item.courseId);
          const dueDate = assignment.courseDueDates?.[item.courseId] || null;
          const completed = Boolean(c?.courseCompleted);
          const isOverdue = Boolean(
            !completed && dueDate && new Date(dueDate).getTime() < nowMs
          );
          return {
            courseId: item.courseId,
            title: c?.title || "Course",
            code: c?.code || "",
            dueDayOffset: item.dueDayOffset,
            dueDate,
            isMandatory: item.isMandatory,
            isOverdue,
            progressPercent: c?.progressPercent ?? 0,
            courseCompleted: completed,
            certificate: c?.certificate || null,
          };
        });

        const completedCount = courses.filter((c) => c.courseCompleted).length;
        const overallProgressPercent =
          courses.length > 0
            ? Math.round(
                courses.reduce((s, c) => s + Number(c.progressPercent || 0), 0) / courses.length
              )
            : 0;

        return {
          assignmentId: assignment.id,
          planId: plan.id,
          title: plan.title,
          description: plan.description,
          triggerType: plan.triggerType,
          matchedReason: assignment.matchedReason,
          assignedAt: assignment.assignedAt,
          completedCoursesCount: completedCount,
          totalCoursesCount: courses.length,
          overallProgressPercent,
          courses,
        };
      })
      .filter(Boolean);
  }

  static async completeContentLesson(
    tenantId: string,
    req: AuthRequest,
    courseId: string,
    lessonId: string
  ) {
    const employee = await this.resolveActiveLearnerEmployee(tenantId, req);
    if (!employee) {
      throw new AlumniLmsHttpError(403, "EMPLOYEE_NOT_FOUND", "Active employee profile required.");
    }

    const course = await this.getHrCourse(tenantId, courseId, req);
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new AlumniLmsHttpError(404, "LESSON_NOT_FOUND", "Lesson not found in this course.");
    }
    if (lesson.type === "quiz") {
      throw new AlumniLmsHttpError(
        400,
        "QUIZ_REQUIRES_GRADING",
        "Quiz lessons must be completed by submitting and passing the server-graded quiz."
      );
    }
    if (lesson.type === "scorm_package") {
      throw new AlumniLmsHttpError(
        400,
        "SCORM_REQUIRES_CMI",
        "SCORM lessons must report completion through the SCORM CMI runtime API."
      );
    }

    const compStore = await readSettingJson<{ completions: Record<string, LmsLessonCompletion> }>(
      tenantId,
      SETTING_KEY_LMS_LESSON_COMPLETIONS,
      { completions: {} },
      req
    );
    const key = `${employee.id}:${course.id}:${lesson.id}`;
    const record: LmsLessonCompletion = {
      key,
      employeeId: employee.id,
      courseId: course.id,
      lessonId: lesson.id,
      completed: true,
      completedAt: new Date().toISOString(),
    };
    const nextCompletions = { ...(compStore.completions || {}), [key]: record };
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_LESSON_COMPLETIONS,
      { completions: nextCompletions },
      employee.id,
      req
    );

    const progress = await this.evaluateAndIssueCourseCertificate(tenantId, employee, course, req);
    return { lessonCompletion: record, ...progress };
  }

  // --- SCORM 1.2 & 2004 CMI RUNTIME PERSISTENCE ---

  static async getScormCmi(
    tenantId: string,
    req: AuthRequest,
    courseId: string,
    lessonId: string
  ) {
    const employee = await this.resolveActiveLearnerEmployee(tenantId, req);
    if (!employee) {
      throw new AlumniLmsHttpError(403, "EMPLOYEE_NOT_FOUND", "Active employee profile required.");
    }

    const course = await this.getHrCourse(tenantId, courseId, req);
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson || lesson.type !== "scorm_package") {
      throw new AlumniLmsHttpError(404, "SCORM_LESSON_NOT_FOUND", "SCORM lesson not found.");
    }

    const cmiStore = await readSettingJson<{ records: Record<string, LmsScormCmiState> }>(
      tenantId,
      SETTING_KEY_LMS_SCORM_CMI,
      { records: {} },
      req
    );

    const key = `${employee.id}:${course.id}:${lesson.id}`;
    const existing = cmiStore.records?.[key];
    const studentName = `${employee.lastName || ""}, ${employee.firstName || ""}`.replace(/^,\s*/, "").trim() || employee.email;
    const version: ScormVersion = lesson.scorm?.version || "1.2";

    const defaultCmi: Record<string, string> =
      version === "2004"
        ? {
            "cmi.learner_id": employee.id,
            "cmi.learner_name": studentName,
            "cmi.completion_status": "not attempted",
            "cmi.success_status": "unknown",
            "cmi.score.raw": "",
            "cmi.score.scaled": "",
            "cmi.suspend_data": "",
            "cmi.location": "",
            "cmi.session_time": "PT0S",
          }
        : {
            "cmi.core.student_id": employee.id,
            "cmi.core.student_name": studentName,
            "cmi.core.lesson_status": "not attempted",
            "cmi.core.score.raw": "",
            "cmi.core.lesson_location": "",
            "cmi.core.session_time": "00:00:00",
            "cmi.suspend_data": "",
          };

    const progress = await this.evaluateAndIssueCourseCertificate(tenantId, employee, course, req);

    return {
      courseId: course.id,
      lessonId: lesson.id,
      version: existing?.version || version,
      scormMetadata: lesson.scorm,
      cmi: { ...defaultCmi, ...(existing?.cmi || {}) },
      state: existing || {
        key,
        employeeId: employee.id,
        courseId: course.id,
        lessonId: lesson.id,
        version,
        cmi: defaultCmi,
        lessonStatus: "not attempted",
        completionStatus: "not attempted",
        successStatus: "unknown",
        scoreRaw: null,
        scoreScaled: null,
        suspendData: "",
        sessionTime: version === "2004" ? "PT0S" : "00:00:00",
        location: "",
        completed: false,
        passed: false,
        sessionCount: 0,
        updatedAt: new Date().toISOString(),
      },
      ...progress,
    };
  }

  static async saveScormCmi(
    tenantId: string,
    req: AuthRequest,
    courseId: string,
    lessonId: string,
    body: any
  ) {
    const employee = await this.resolveActiveLearnerEmployee(tenantId, req);
    if (!employee) {
      throw new AlumniLmsHttpError(403, "EMPLOYEE_NOT_FOUND", "Active employee profile required.");
    }

    const course = await this.getHrCourse(tenantId, courseId, req);
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson || lesson.type !== "scorm_package") {
      throw new AlumniLmsHttpError(404, "SCORM_LESSON_NOT_FOUND", "SCORM lesson not found.");
    }

    // Extract CMI dictionary from either { cmi: { ... } } or flat top-level `cmi.*` keys
    const incomingCmi: Record<string, string> = {};
    if (body?.cmi && typeof body.cmi === "object") {
      for (const [k, v] of Object.entries(body.cmi)) {
        if (v !== undefined && v !== null) incomingCmi[String(k)] = String(v);
      }
    }
    if (body && typeof body === "object") {
      for (const [k, v] of Object.entries(body)) {
        if (k.startsWith("cmi.") && v !== undefined && v !== null) {
          incomingCmi[k] = String(v);
        }
      }
    }

    const cmiStore = await readSettingJson<{ records: Record<string, LmsScormCmiState> }>(
      tenantId,
      SETTING_KEY_LMS_SCORM_CMI,
      { records: {} },
      req
    );
    const key = `${employee.id}:${course.id}:${lesson.id}`;
    const prev = cmiStore.records?.[key];
    const version: ScormVersion =
      String(body?.version || prev?.version || lesson.scorm?.version || "1.2") === "2004"
        ? "2004"
        : "1.2";

    const mergedCmi: Record<string, string> = {
      ...(prev?.cmi || {}),
      ...incomingCmi,
    };

    const lessonStatus = String(
      mergedCmi["cmi.core.lesson_status"] ||
        mergedCmi["cmi.completion_status"] ||
        prev?.lessonStatus ||
        "incomplete"
    )
      .trim()
      .toLowerCase();

    const completionStatus = String(
      mergedCmi["cmi.completion_status"] ||
        (lessonStatus === "passed" || lessonStatus === "completed"
          ? "completed"
          : lessonStatus)
    )
      .trim()
      .toLowerCase();

    const successStatus = String(
      mergedCmi["cmi.success_status"] ||
        (lessonStatus === "passed"
          ? "passed"
          : lessonStatus === "failed"
          ? "failed"
          : prev?.successStatus || "unknown")
    )
      .trim()
      .toLowerCase();

    const rawScoreStr = mergedCmi["cmi.core.score.raw"] ?? mergedCmi["cmi.score.raw"];
    const scaledScoreStr = mergedCmi["cmi.score.scaled"];
    const scoreRaw =
      rawScoreStr !== undefined && rawScoreStr !== "" && Number.isFinite(Number(rawScoreStr))
        ? round2(Number(rawScoreStr))
        : prev?.scoreRaw ?? null;
    const scoreScaled =
      scaledScoreStr !== undefined &&
      scaledScoreStr !== "" &&
      Number.isFinite(Number(scaledScoreStr))
        ? Math.max(0, Math.min(1, Number(scaledScoreStr)))
        : scoreRaw !== null
        ? round2(Math.max(0, Math.min(100, scoreRaw)) / 100)
        : prev?.scoreScaled ?? null;

    const suspendData =
      mergedCmi["cmi.suspend_data"] !== undefined
        ? mergedCmi["cmi.suspend_data"]
        : prev?.suspendData || "";
    const sessionTime =
      mergedCmi["cmi.core.session_time"] ??
      mergedCmi["cmi.session_time"] ??
      prev?.sessionTime ??
      (version === "2004" ? "PT0S" : "00:00:00");
    const location =
      mergedCmi["cmi.core.lesson_location"] ?? mergedCmi["cmi.location"] ?? prev?.location ?? "";

    const masteryScore = Number(lesson.scorm?.masteryScore ?? course.passingScore ?? 80);
    const effectivePercent =
      scoreRaw !== null ? scoreRaw : scoreScaled !== null ? round2(scoreScaled * 100) : null;

    const passed =
      successStatus === "passed" ||
      lessonStatus === "passed" ||
      (completionStatus === "completed" &&
        successStatus !== "failed" &&
        (effectivePercent === null || effectivePercent >= masteryScore));

    const completed =
      passed ||
      lessonStatus === "completed" ||
      completionStatus === "completed";

    // Keep cross-version canonical fields mirrored inside mergedCmi for smooth resume
    mergedCmi["cmi.suspend_data"] = suspendData;
    if (version === "1.2") {
      mergedCmi["cmi.core.lesson_status"] = lessonStatus;
      mergedCmi["cmi.core.session_time"] = sessionTime;
      if (scoreRaw !== null) mergedCmi["cmi.core.score.raw"] = String(scoreRaw);
      if (location) mergedCmi["cmi.core.lesson_location"] = location;
    } else {
      mergedCmi["cmi.completion_status"] = completionStatus;
      mergedCmi["cmi.success_status"] = successStatus;
      mergedCmi["cmi.session_time"] = sessionTime;
      if (scoreRaw !== null) mergedCmi["cmi.score.raw"] = String(scoreRaw);
      if (scoreScaled !== null) mergedCmi["cmi.score.scaled"] = String(scoreScaled);
      if (location) mergedCmi["cmi.location"] = location;
    }

    const nextState: LmsScormCmiState = {
      key,
      employeeId: employee.id,
      courseId: course.id,
      lessonId: lesson.id,
      version,
      cmi: mergedCmi,
      lessonStatus,
      completionStatus,
      successStatus,
      scoreRaw,
      scoreScaled,
      suspendData,
      sessionTime,
      location,
      completed,
      passed,
      sessionCount: (prev?.sessionCount || 0) + 1,
      updatedAt: new Date().toISOString(),
    };

    const nextRecords = { ...(cmiStore.records || {}), [key]: nextState };
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_SCORM_CMI,
      { records: nextRecords },
      employee.id,
      req
    );

    const progress = await this.evaluateAndIssueCourseCertificate(tenantId, employee, course, req);

    return {
      courseId: course.id,
      lessonId: lesson.id,
      version,
      cmi: mergedCmi,
      state: nextState,
      ...progress,
    };
  }

  // --- RANDOMIZED QUIZ RUNNER & SERVER-SIDE AUTO-GRADING ---

  static async startQuiz(
    tenantId: string,
    req: AuthRequest,
    courseId: string,
    lessonId: string
  ) {
    const employee = await this.resolveActiveLearnerEmployee(tenantId, req);
    if (!employee) {
      throw new AlumniLmsHttpError(403, "EMPLOYEE_NOT_FOUND", "Active employee profile required.");
    }

    const course = await this.getHrCourse(tenantId, courseId, req);
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson || lesson.type !== "quiz" || !lesson.quiz) {
      throw new AlumniLmsHttpError(404, "QUIZ_LESSON_NOT_FOUND", "Quiz lesson not found.");
    }

    const attemptStore = await readSettingJson<{ attempts: LmsQuizAttempt[] }>(
      tenantId,
      SETTING_KEY_LMS_QUIZ_ATTEMPTS,
      { attempts: [] },
      req
    );
    const priorAttempts = (attemptStore.attempts || []).filter(
      (a) =>
        a.employeeId === employee.id && a.courseId === course.id && a.lessonId === lesson.id
    );

    const maxAttempts = Number(lesson.quiz.maxAttempts || 0);
    if (maxAttempts > 0 && priorAttempts.length >= maxAttempts) {
      throw new AlumniLmsHttpError(
        400,
        "MAX_ATTEMPTS_EXCEEDED",
        `Maximum allowed attempts (${maxAttempts}) reached for this quiz.`,
        { attemptsUsed: priorAttempts.length, maxAttempts }
      );
    }

    const orderedQuestions = lesson.quiz.shuffleQuestions
      ? shuffleArray(lesson.quiz.questions)
      : [...lesson.quiz.questions];

    const optionMaps: Record<string, number[]> = {};
    const sanitizedQuestions = orderedQuestions.map((q) => {
      const origIndices = q.options.map((_, i) => i);
      const displayToOrig = lesson.quiz!.shuffleOptions ? shuffleArray(origIndices) : origIndices;
      optionMaps[q.id] = displayToOrig;

      // ANTI-CHEAT: strictly omit correctOptionIndex and explanation!
      return {
        id: q.id,
        prompt: q.prompt,
        options: displayToOrig.map((origIdx) => q.options[origIdx]),
        points: q.points,
      };
    });

    const sessionId = `qses-${crypto.randomUUID().slice(0, 12)}`;
    const session: LmsQuizSession = {
      sessionId,
      employeeId: employee.id,
      courseId: course.id,
      lessonId: lesson.id,
      attemptNumber: priorAttempts.length + 1,
      questionOrder: orderedQuestions.map((q) => q.id),
      optionMaps,
      submitted: false,
      createdAt: new Date().toISOString(),
    };

    const sessionStore = await readSettingJson<{ sessions: LmsQuizSession[] }>(
      tenantId,
      SETTING_KEY_LMS_QUIZ_SESSIONS,
      { sessions: [] },
      req
    );
    const nextSessions = [session, ...(sessionStore.sessions || [])].slice(0, 1000);
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_QUIZ_SESSIONS,
      { sessions: nextSessions },
      employee.id,
      req
    );

    return {
      sessionId,
      courseId: course.id,
      courseTitle: course.title,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      passingScore: lesson.quiz.passingScore,
      attemptNumber: session.attemptNumber,
      maxAttempts,
      remainingAttempts: maxAttempts > 0 ? Math.max(0, maxAttempts - priorAttempts.length) : null,
      timeLimitMinutes: lesson.quiz.timeLimitMinutes ?? null,
      shuffleQuestions: lesson.quiz.shuffleQuestions,
      shuffleOptions: lesson.quiz.shuffleOptions,
      questions: sanitizedQuestions,
    };
  }

  static async submitQuiz(
    tenantId: string,
    req: AuthRequest,
    courseId: string,
    lessonId: string,
    body: any
  ) {
    const employee = await this.resolveActiveLearnerEmployee(tenantId, req);
    if (!employee) {
      throw new AlumniLmsHttpError(403, "EMPLOYEE_NOT_FOUND", "Active employee profile required.");
    }

    const course = await this.getHrCourse(tenantId, courseId, req);
    const lesson = course.lessons.find((l) => l.id === lessonId);
    if (!lesson || lesson.type !== "quiz" || !lesson.quiz) {
      throw new AlumniLmsHttpError(404, "QUIZ_LESSON_NOT_FOUND", "Quiz lesson not found.");
    }

    const [sessionStore, attemptStore] = await Promise.all([
      readSettingJson<{ sessions: LmsQuizSession[] }>(
        tenantId,
        SETTING_KEY_LMS_QUIZ_SESSIONS,
        { sessions: [] },
        req
      ),
      readSettingJson<{ attempts: LmsQuizAttempt[] }>(
        tenantId,
        SETTING_KEY_LMS_QUIZ_ATTEMPTS,
        { attempts: [] },
        req
      ),
    ]);

    const priorAttempts = (attemptStore.attempts || []).filter(
      (a) =>
        a.employeeId === employee.id && a.courseId === course.id && a.lessonId === lesson.id
    );
    const maxAttempts = Number(lesson.quiz.maxAttempts || 0);
    if (maxAttempts > 0 && priorAttempts.length >= maxAttempts) {
      throw new AlumniLmsHttpError(
        400,
        "MAX_ATTEMPTS_EXCEEDED",
        `Maximum allowed attempts (${maxAttempts}) reached for this quiz.`
      );
    }

    const sessions = [...(sessionStore.sessions || [])];
    const requestedSessionId = body?.sessionId ? String(body.sessionId) : null;
    const sessionIdx = requestedSessionId
      ? sessions.findIndex(
          (s) =>
            s.sessionId === requestedSessionId &&
            s.employeeId === employee.id &&
            s.courseId === course.id &&
            s.lessonId === lesson.id
        )
      : sessions.findIndex(
          (s) =>
            !s.submitted &&
            s.employeeId === employee.id &&
            s.courseId === course.id &&
            s.lessonId === lesson.id
        );

    const session = sessionIdx >= 0 ? sessions[sessionIdx] : null;
    if (requestedSessionId && !session) {
      throw new AlumniLmsHttpError(
        404,
        "QUIZ_SESSION_NOT_FOUND",
        "Quiz session not found for this learner."
      );
    }
    if (session?.submitted) {
      throw new AlumniLmsHttpError(
        400,
        "QUIZ_SESSION_ALREADY_SUBMITTED",
        "This quiz session has already been graded."
      );
    }

    // Normalize submitted answers (supports Record<questionId, number> OR Array<{ questionId, selectedOptionIndex }>)
    const answerMap = new Map<string, number>();
    if (Array.isArray(body?.answers)) {
      for (const item of body.answers) {
        if (item?.questionId !== undefined && item?.selectedOptionIndex !== undefined) {
          answerMap.set(String(item.questionId), Number(item.selectedOptionIndex));
        }
      }
    } else if (body?.answers && typeof body.answers === "object") {
      for (const [qId, val] of Object.entries(body.answers)) {
        if (val !== undefined && val !== null && val !== "") {
          answerMap.set(String(qId), Number(val));
        }
      }
    } else {
      throw new AlumniLmsHttpError(
        400,
        "ANSWERS_REQUIRED",
        "Quiz submission must include an answers object or array."
      );
    }

    let earnedPoints = 0;
    let totalPoints = 0;
    let correctCount = 0;

    const breakdown = lesson.quiz.questions.map((q) => {
      const possible = Math.max(1, Number(q.points || 1));
      totalPoints += possible;

      const rawSubmitted = answerMap.has(q.id) ? answerMap.get(q.id)! : null;
      let mappedOriginalIdx: number | null = rawSubmitted;

      if (rawSubmitted !== null && session?.optionMaps?.[q.id]) {
        const mapArr = session.optionMaps[q.id];
        mappedOriginalIdx =
          rawSubmitted >= 0 && rawSubmitted < mapArr.length ? mapArr[rawSubmitted] : -1;
      }

      const isCorrect = mappedOriginalIdx !== null && mappedOriginalIdx === q.correctOptionIndex;
      if (isCorrect) {
        correctCount++;
        earnedPoints += possible;
      }

      return {
        questionId: q.id,
        prompt: q.prompt,
        selectedOptionIndex: rawSubmitted,
        isCorrect,
        pointsEarned: isCorrect ? possible : 0,
        pointsPossible: possible,
        explanation: q.explanation,
      };
    });

    const scorePercent = totalPoints > 0 ? round2((earnedPoints / totalPoints) * 100) : 0;
    const passingScore = Number(lesson.quiz.passingScore ?? course.passingScore ?? 80);
    const passed = scorePercent >= passingScore;

    const attempt: LmsQuizAttempt = {
      id: `qatt-${crypto.randomUUID().slice(0, 10)}`,
      sessionId: session?.sessionId || null,
      employeeId: employee.id,
      courseId: course.id,
      lessonId: lesson.id,
      attemptNumber: priorAttempts.length + 1,
      scorePercent,
      passingScore,
      correctCount,
      totalQuestions: lesson.quiz.questions.length,
      earnedPoints,
      totalPoints,
      passed,
      breakdown,
      submittedAt: new Date().toISOString(),
    };

    if (session && sessionIdx >= 0) {
      sessions[sessionIdx] = { ...session, submitted: true };
      await writeSettingJson(
        tenantId,
        SETTING_GROUP_LMS,
        SETTING_KEY_LMS_QUIZ_SESSIONS,
        { sessions },
        employee.id,
        req
      );
    }

    const nextAttempts = [attempt, ...(attemptStore.attempts || [])].slice(0, 2000);
    await writeSettingJson(
      tenantId,
      SETTING_GROUP_LMS,
      SETTING_KEY_LMS_QUIZ_ATTEMPTS,
      { attempts: nextAttempts },
      employee.id,
      req
    );

    const progress = await this.evaluateAndIssueCourseCertificate(tenantId, employee, course, req);

    await AuditService.logMutation({
      tenantId,
      actorId: employee.id,
      action: passed ? "LMS_QUIZ_PASSED" : "LMS_QUIZ_SUBMITTED",
      entityType: "LmsQuizAttempt",
      entityId: attempt.id,
      newState: {
        courseId: course.id,
        lessonId: lesson.id,
        scorePercent,
        passed,
        attemptNumber: attempt.attemptNumber,
      },
    });

    return {
      attempt,
      passed,
      scorePercent,
      passingScore,
      correctCount,
      totalQuestions: lesson.quiz.questions.length,
      remainingAttempts:
        maxAttempts > 0 ? Math.max(0, maxAttempts - attempt.attemptNumber) : null,
      breakdown,
      ...progress,
    };
  }

  static async listCertificates(tenantId: string, employeeId?: string, req?: any) {
    const certStore = await readSettingJson<{ certificates: LmsCertificate[] }>(
      tenantId,
      SETTING_KEY_LMS_CERTIFICATES,
      { certificates: [] },
      req
    );
    const certs = certStore.certificates || [];
    if (employeeId) {
      return certs.filter((c) => c.employeeId === employeeId);
    }
    return certs;
  }

  /**
   * Static convenience wrapper for post-hire Onboarding Learning Plan auto-enrollment.
   */
  static async autoEnrollEmployeeInMatchingLearningPlans(
    tenantId: string,
    employee: AutoEnrollEmployeeInput,
    options?: { actorId?: string; req?: any }
  ) {
    return autoEnrollEmployeeInMatchingLearningPlans(tenantId, employee, options);
  }

  /**
   * Parses an uploaded SCORM `.zip` archive, raw `imsmanifest.xml` text, or SCORM
   * package metadata to extract SCORM 1.2 vs 2004 version, title, SCO launch href,
   * and mastery score cleanly.
   */
  static parseScormManifest(input: ParseScormManifestInput): ParsedScormManifestResult {
    return parseScormManifest(input);
  }
}

// =========================================================================
// PHASE 3B: ONBOARDING LEARNING PLAN AUTO-ENROLLMENT ON LIVE HIRE
// =========================================================================

export interface AutoEnrollEmployeeInput {
  id: string;
  employeeCode?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  position?: string | null;
  status?: string | null;
  departmentId?: string | null;
  designationId?: string | null;
  joinedAt?: Date | string | null;
  department?: { id?: string; name?: string } | null;
  designation?: { id?: string; name?: string } | null;
}

export interface AutoEnrollResult {
  employeeId: string;
  matchedPlanIds: string[];
  newlyEnrolledPlanIds: string[];
  alreadyEnrolledPlanIds: string[];
  assignments: LmsPlanAssignment[];
}

/**
 * Matches active onboarding / department / designation / role Learning Plans for a
 * newly hired employee and idempotently creates initial course enrollments with
 * relative due dates anchored on the employee's `joinedAt` date.
 * Fail-safe: catches and swallows storage errors so hire transactions are never blocked.
 */
export async function autoEnrollEmployeeInMatchingLearningPlans(
  tenantId: string,
  employee: AutoEnrollEmployeeInput,
  options?: { actorId?: string; req?: any }
): Promise<AutoEnrollResult> {
  const emptyResult: AutoEnrollResult = {
    employeeId: employee?.id || "",
    matchedPlanIds: [],
    newlyEnrolledPlanIds: [],
    alreadyEnrolledPlanIds: [],
    assignments: [],
  };

  try {
    if (!tenantId || !employee?.id) return emptyResult;
    const statusLower = String(employee.status || "active").toLowerCase();
    if (statusLower === "terminated" || statusLower === "inactive") {
      return emptyResult;
    }

    const planStore = await readSettingJson<{ plans: LmsLearningPlan[] }>(
      tenantId,
      SETTING_KEY_LMS_PLANS,
      { plans: [] },
      options?.req
    );
    const activePlans = (planStore?.plans || []).filter(
      (p) => p && p.isActive !== false && Array.isArray(p.items) && p.items.length > 0
    );
    if (activePlans.length === 0) return emptyResult;

    const matched: Array<{ plan: LmsLearningPlan; reason: string }> = [];

    for (const plan of activePlans) {
      const isOnboardingEligible =
        plan.triggerType === "onboarding" ||
        plan.triggerType === "department" ||
        plan.triggerType === "role" ||
        Boolean(plan.autoAssignOnOnboarding);
      if (!isOnboardingEligible) continue;

      const reasons: string[] = [];
      let passes = true;

      if (Array.isArray(plan.targetDepartmentIds) && plan.targetDepartmentIds.length > 0) {
        if (employee.departmentId && plan.targetDepartmentIds.includes(employee.departmentId)) {
          reasons.push(`department:${employee.department?.name || employee.departmentId}`);
        } else {
          passes = false;
        }
      }

      if (passes && Array.isArray(plan.targetDesignationIds) && plan.targetDesignationIds.length > 0) {
        if (employee.designationId && plan.targetDesignationIds.includes(employee.designationId)) {
          reasons.push(`designation:${employee.designation?.name || employee.designationId}`);
        } else {
          passes = false;
        }
      }

      if (passes && Array.isArray(plan.targetRoles) && plan.targetRoles.length > 0) {
        const roleHaystack = `${employee.position || ""} ${employee.designation?.name || ""}`.toLowerCase();
        const hitRole = plan.targetRoles.find((r) => roleHaystack.includes(r.toLowerCase()));
        if (hitRole) {
          reasons.push(`role:${hitRole}`);
        } else {
          passes = false;
        }
      }

      if (!passes) continue;

      if (plan.triggerType === "onboarding" || plan.autoAssignOnOnboarding) {
        matched.push({
          plan,
          reason: reasons.length > 0 ? `onboarding:${reasons.join(";")}` : "onboarding:auto_enroll",
        });
      } else if (reasons.length > 0) {
        matched.push({
          plan,
          reason: reasons.join("; "),
        });
      }
    }

    if (matched.length === 0) return emptyResult;

    const assignStore = await readSettingJson<{ assignments: LmsPlanAssignment[] }>(
      tenantId,
      SETTING_KEY_LMS_ASSIGNMENTS,
      { assignments: [] },
      options?.req
    );
    const allAssignments = [...(assignStore?.assignments || [])];
    const now = new Date();
    const nowIso = now.toISOString();
    const joinedDate = employee.joinedAt ? new Date(employee.joinedAt) : now;
    const validAnchor = Number.isNaN(joinedDate.getTime()) ? now : joinedDate;
    const actorId = options?.actorId || "system_onboarding";

    const matchedPlanIds: string[] = [];
    const newlyEnrolledPlanIds: string[] = [];
    const alreadyEnrolledPlanIds: string[] = [];
    const employeeAssignments: LmsPlanAssignment[] = [];

    for (const { plan, reason } of matched) {
      matchedPlanIds.push(plan.id);
      const existing = allAssignments.find(
        (a) => a.planId === plan.id && a.employeeId === employee.id
      );
      if (existing) {
        alreadyEnrolledPlanIds.push(plan.id);
        employeeAssignments.push(existing);
        continue;
      }

      const courseDueDates: Record<string, string> = {};
      for (const item of plan.items) {
        courseDueDates[item.courseId] = addDaysIso(validAnchor, item.dueDayOffset);
      }

      const assignment: LmsPlanAssignment = {
        id: `lpa-${crypto.randomUUID().slice(0, 10)}`,
        tenantId,
        planId: plan.id,
        employeeId: employee.id,
        matchedReason: reason,
        assignedBy: actorId,
        assignedAt: nowIso,
        courseDueDates,
      };
      allAssignments.push(assignment);
      employeeAssignments.push(assignment);
      newlyEnrolledPlanIds.push(plan.id);
    }

    if (newlyEnrolledPlanIds.length > 0) {
      await writeSettingJson(
        tenantId,
        SETTING_GROUP_LMS,
        SETTING_KEY_LMS_ASSIGNMENTS,
        { assignments: allAssignments },
        actorId,
        options?.req
      );
      await AuditService.logMutation({
        tenantId,
        actorId,
        action: "LMS_AUTO_ENROLLED_ON_HIRE",
        entityType: "Employee",
        entityId: employee.id,
        newState: {
          employeeId: employee.id,
          newlyEnrolledPlanIds,
          courseCount: employeeAssignments.reduce(
            (sum, a) => sum + Object.keys(a.courseDueDates || {}).length,
            0
          ),
        },
      }).catch(() => {});
    }

    return {
      employeeId: employee.id,
      matchedPlanIds,
      newlyEnrolledPlanIds,
      alreadyEnrolledPlanIds,
      assignments: employeeAssignments,
    };
  } catch {
    return emptyResult;
  }
}

// =========================================================================
// PHASE 3B: SCORM 1.2 / 2004 `.zip` & `imsmanifest.xml` PARSER
// =========================================================================

export interface ParsedScormSco {
  identifier: string;
  title: string;
  href: string;
  scormType: string;
  masteryScore: number | null;
}

export interface ParsedScormManifestResult {
  version: ScormVersion;
  schema: string | null;
  schemaVersion: string | null;
  identifier: string;
  title: string;
  launchHref: string;
  entryPoint: string;
  launchUrl: string;
  packageUrl: string;
  masteryScore: number;
  masteryScoreSource: "adlcp:masteryscore" | "imsss:minNormalizedMeasure" | "metadata" | "default";
  scos: ParsedScormSco[];
  sourceFormat: "zip" | "imsmanifest_xml" | "metadata";
  archiveFiles?: string[];
  entryPointExistsInZip?: boolean;
}

export interface ParseScormManifestInput {
  manifestXml?: string | null;
  xml?: string | null;
  imsmanifestXml?: string | null;
  zipBase64?: string | null;
  zipBuffer?: Buffer | null;
  fileName?: string | null;
  packageUrl?: string | null;
  metadata?: {
    version?: string;
    title?: string;
    launchHref?: string;
    entryPoint?: string;
    launchUrl?: string;
    packageUrl?: string;
    identifier?: string;
    masteryScore?: number;
  } | null;
}

const MAX_SCORM_ZIP_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_SCORM_XML_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_SCORM_ZIP_ENTRIES = 500;

function decodeXmlEntities(raw: string): string {
  return String(raw || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#([0-9]+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

function sanitizeScoHref(rawHref: string | null | undefined): string {
  const cleaned = decodeXmlEntities(String(rawHref || "")).replace(/\\/g, "/").trim();
  if (!cleaned) return "";
  if (/^(?:javascript|vbscript|data):/i.test(cleaned)) {
    throw new AlumniLmsHttpError(
      400,
      "UNSAFE_SCORM_HREF",
      "Unsafe protocol detected in SCORM SCO launch href."
    );
  }
  if (cleaned.includes("..")) {
    throw new AlumniLmsHttpError(
      400,
      "UNSAFE_SCORM_HREF",
      "Path traversal ('..') is forbidden in SCORM SCO launch href."
    );
  }
  return cleaned;
}

function parseXmlAttributes(attrChunk: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(attrChunk)) !== null) {
    attrs[m[1]] = decodeXmlEntities(m[2] ?? m[3] ?? "");
  }
  return attrs;
}

function extractFirstTagText(xml: string, localTagName: string): string | null {
  const re = new RegExp(
    `<(?:[a-zA-Z0-9_-]+:)?${localTagName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${localTagName}>`,
    "i"
  );
  const m = xml.match(re);
  if (!m) return null;
  const cleaned = decodeXmlEntities(m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
  return cleaned || null;
}

/**
 * Pure Node.js PKZIP reader (zero third-party dependencies) that safely extracts
 * `imsmanifest.xml` and lists archive entries from a SCORM `.zip` Buffer.
 */
export function extractManifestFromZipBuffer(zipBuffer: Buffer): {
  manifestXml: string;
  manifestPath: string;
  archiveFiles: string[];
} {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 22) {
    throw new AlumniLmsHttpError(
      400,
      "INVALID_SCORM_ZIP",
      "Uploaded file is not a valid SCORM .zip archive."
    );
  }
  if (zipBuffer.length > MAX_SCORM_ZIP_BYTES) {
    throw new AlumniLmsHttpError(
      413,
      "SCORM_ZIP_TOO_LARGE",
      "SCORM .zip archive exceeds the 25 MB limit."
    );
  }

  // Locate End of Central Directory (EOCD: 0x06054b50)
  const minEocdOffset = Math.max(0, zipBuffer.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= minEocdOffset; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new AlumniLmsHttpError(
      400,
      "INVALID_SCORM_ZIP",
      "ZIP central directory signature not found."
    );
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries > MAX_SCORM_ZIP_ENTRIES) {
    throw new AlumniLmsHttpError(
      400,
      "SCORM_ZIP_TOO_MANY_ENTRIES",
      `SCORM archive exceeds maximum supported entry count (${MAX_SCORM_ZIP_ENTRIES}).`
    );
  }
  if (cdOffset + cdSize > zipBuffer.length) {
    throw new AlumniLmsHttpError(400, "INVALID_SCORM_ZIP", "Corrupt ZIP central directory bounds.");
  }

  interface ZipEntryMeta {
    name: string;
    compressionMethod: number;
    compressedSize: number;
    uncompressedSize: number;
    localHeaderOffset: number;
  }

  const entries: ZipEntryMeta[] = [];
  let cursor = cdOffset;
  for (let idx = 0; idx < totalEntries && cursor + 46 <= cdOffset + cdSize; idx++) {
    if (zipBuffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(cursor + 24);
    const fileNameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + fileNameLen;
    if (nameEnd > zipBuffer.length) break;
    const rawName = zipBuffer.subarray(nameStart, nameEnd).toString("utf8").replace(/\\/g, "/");
    cursor = nameEnd + extraLen + commentLen;

    if (!rawName || rawName.includes("..") || rawName.startsWith("/")) continue;
    entries.push({
      name: rawName,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
  }

  const archiveFiles = entries.filter((e) => !e.name.endsWith("/")).map((e) => e.name);
  const manifestCandidates = entries
    .filter((e) => /(?:^|\/)imsmanifest\.xml$/i.test(e.name))
    .sort((a, b) => a.name.split("/").length - b.name.split("/").length);

  if (manifestCandidates.length === 0) {
    throw new AlumniLmsHttpError(
      400,
      "SCORM_MANIFEST_NOT_FOUND",
      "No imsmanifest.xml found inside the uploaded SCORM .zip package."
    );
  }

  const target = manifestCandidates[0];
  if (target.uncompressedSize > MAX_SCORM_XML_BYTES) {
    throw new AlumniLmsHttpError(
      413,
      "SCORM_MANIFEST_TOO_LARGE",
      "imsmanifest.xml exceeds the 2 MB maximum size."
    );
  }

  const lhOff = target.localHeaderOffset;
  if (lhOff + 30 > zipBuffer.length || zipBuffer.readUInt32LE(lhOff) !== 0x04034b50) {
    throw new AlumniLmsHttpError(
      400,
      "INVALID_SCORM_ZIP",
      "Corrupt local file header for imsmanifest.xml."
    );
  }

  const localNameLen = zipBuffer.readUInt16LE(lhOff + 26);
  const localExtraLen = zipBuffer.readUInt16LE(lhOff + 28);
  const dataStart = lhOff + 30 + localNameLen + localExtraLen;
  const dataEnd = dataStart + target.compressedSize;
  if (dataEnd > zipBuffer.length) {
    throw new AlumniLmsHttpError(
      400,
      "INVALID_SCORM_ZIP",
      "Truncated imsmanifest.xml payload in ZIP archive."
    );
  }

  const rawSlice = zipBuffer.subarray(dataStart, dataEnd);
  let extracted: Buffer;
  if (target.compressionMethod === 0) {
    extracted = rawSlice;
  } else if (target.compressionMethod === 8) {
    try {
      extracted = zlib.inflateRawSync(rawSlice, { maxOutputLength: MAX_SCORM_XML_BYTES });
    } catch {
      throw new AlumniLmsHttpError(
        400,
        "INVALID_SCORM_ZIP",
        "Failed to decompress imsmanifest.xml from SCORM .zip package."
      );
    }
  } else {
    throw new AlumniLmsHttpError(
      400,
      "UNSUPPORTED_ZIP_COMPRESSION",
      `Unsupported ZIP compression method (${target.compressionMethod}) for imsmanifest.xml.`
    );
  }

  return {
    manifestXml: extracted.toString("utf8"),
    manifestPath: target.name,
    archiveFiles,
  };
}

/**
 * Safely parses raw SCORM 1.2 or SCORM 2004 `imsmanifest.xml` text without DTD/XXE
 * execution, extracting SCORM spec version, title, SCO entry point, and mastery score.
 */
export function parseScormManifestXml(
  rawXml: string,
  options?: { packageUrl?: string | null; archiveFiles?: string[]; manifestPath?: string }
): ParsedScormManifestResult {
  const xmlInput = String(rawXml || "").trim();
  if (!xmlInput) {
    throw new AlumniLmsHttpError(
      400,
      "SCORM_MANIFEST_REQUIRED",
      "imsmanifest.xml content is required."
    );
  }
  if (Buffer.byteLength(xmlInput, "utf8") > MAX_SCORM_XML_BYTES) {
    throw new AlumniLmsHttpError(
      413,
      "SCORM_MANIFEST_TOO_LARGE",
      "imsmanifest.xml exceeds the 2 MB maximum size."
    );
  }

  // Strip comments and DTD/ENTITY declarations (strict XXE hardening)
  const cleanXml = xmlInput
    .replace(/^\uFEFF/, "")
    .replace(/<!DOCTYPE[\s\S]*?(?:\[[\s\S]*?\])?>/gi, "")
    .replace(/<!ENTITY[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  const manifestOpenMatch = cleanXml.match(/<(?:[a-zA-Z0-9_-]+:)?manifest\b([^>]*)>/i);
  if (!manifestOpenMatch) {
    throw new AlumniLmsHttpError(
      400,
      "INVALID_SCORM_MANIFEST",
      "Invalid SCORM manifest: missing <manifest> root element."
    );
  }
  const manifestAttrs = parseXmlAttributes(manifestOpenMatch[1] || "");

  // 1. Detect SCORM 1.2 vs SCORM 2004
  const schema = extractFirstTagText(cleanXml, "schema");
  const schemaVersion = extractFirstTagText(cleanXml, "schemaversion");
  const headerProbe = `${manifestOpenMatch[1] || ""} ${schema || ""} ${schemaVersion || ""}`;

  let version: ScormVersion = "1.2";
  if (
    /2004|CAM\s*1\.3|\b1\.3\b|adlcp_v1p3|imsss|adlseq|adlnav|scorm\s*2004/i.test(headerProbe) ||
    /<(?:[a-zA-Z0-9_-]+:)?minNormalizedMeasure\b/i.test(cleanXml) ||
    /\badlcp:scormType\s*=/i.test(cleanXml) && /\badlcp:scormType\s*=/.test(cleanXml)
  ) {
    version = "2004";
  } else if (/1\.2|adlcp_rootv1p2/i.test(headerProbe)) {
    version = "1.2";
  }

  // 2. Extract Course / Organization Title & Items
  const orgBlockMatch = cleanXml.match(
    /<(?:[a-zA-Z0-9_-]+:)?organization\b([^>]*)>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?organization>/i
  );
  const orgAttrs = orgBlockMatch ? parseXmlAttributes(orgBlockMatch[1] || "") : {};
  const orgInner = orgBlockMatch ? orgBlockMatch[2] || "" : cleanXml;

  // Map item identifierref -> { title, masteryScore }
  const itemMetaByRef = new Map<string, { title: string | null; masteryScore: number | null; source: ParsedScormManifestResult["masteryScoreSource"] }>();
  const itemRe = /<(?:[a-zA-Z0-9_-]+:)?item\b([^>]*)>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?item>/gi;
  let itemMatch: RegExpExecArray | null;
  let firstItemTitle: string | null = null;
  let firstItemRef: string | null = null;

  while ((itemMatch = itemRe.exec(orgInner)) !== null) {
    const attrs = parseXmlAttributes(itemMatch[1] || "");
    const body = itemMatch[2] || "";
    const itemTitle = extractFirstTagText(body, "title");
    if (!firstItemTitle && itemTitle) firstItemTitle = itemTitle;

    let itemMastery: number | null = null;
    let itemSource: ParsedScormManifestResult["masteryScoreSource"] = "default";
    const ms12 = extractFirstTagText(body, "masteryscore");
    const ms2004 = extractFirstTagText(body, "minNormalizedMeasure");
    if (ms12 !== null && Number.isFinite(Number(ms12))) {
      itemMastery = Math.max(0, Math.min(100, Math.round(Number(ms12))));
      itemSource = "adlcp:masteryscore";
    } else if (ms2004 !== null && Number.isFinite(Number(ms2004))) {
      const n = Number(ms2004);
      itemMastery = Math.max(0, Math.min(100, Math.round(n <= 1 ? n * 100 : n)));
      itemSource = "imsss:minNormalizedMeasure";
    }

    const ref = attrs.identifierref || attrs.identifierRef;
    if (ref) {
      if (!firstItemRef) firstItemRef = ref;
      itemMetaByRef.set(ref, { title: itemTitle, masteryScore: itemMastery, source: itemSource });
    }
  }

  // Organization title appears before nested items, or fall back to LOM/global title
  const orgHeadingSlice = orgInner.split(/<(?:[a-zA-Z0-9_-]+:)?item\b/i)[0] || "";
  const orgTitle =
    extractFirstTagText(orgHeadingSlice, "title") ||
    firstItemTitle ||
    extractFirstTagText(cleanXml, "string") ||
    extractFirstTagText(cleanXml, "langstring") ||
    extractFirstTagText(cleanXml, "title") ||
    manifestAttrs.identifier ||
    "SCORM Learning Package";

  // 3. Extract <resources> xml:base and <resource> SCO entry points
  const resourcesOpenMatch = cleanXml.match(/<(?:[a-zA-Z0-9_-]+:)?resources\b([^>]*)>/i);
  const resourcesAttrs = resourcesOpenMatch ? parseXmlAttributes(resourcesOpenMatch[1] || "") : {};
  const resourcesBase = sanitizeScoHref(resourcesAttrs["xml:base"] || "");

  const scos: ParsedScormSco[] = [];
  const resourceRe = /<(?:[a-zA-Z0-9_-]+:)?resource\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?resource>)/gi;
  let resMatch: RegExpExecArray | null;

  while ((resMatch = resourceRe.exec(cleanXml)) !== null) {
    const attrs = parseXmlAttributes(resMatch[1] || "");
    const resId = attrs.identifier || `RES-${scos.length + 1}`;
    const rawHref = attrs.href || "";
    if (!rawHref) continue;

    const resBase = sanitizeScoHref(attrs["xml:base"] || "");
    const cleanHref = sanitizeScoHref(rawHref);
    const combinedHref = [resourcesBase, resBase, cleanHref]
      .filter(Boolean)
      .join("/")
      .replace(/\/{2,}/g, "/")
      .replace(/^(https?:)\//i, "$1//");

    const scormType = String(
      attrs["adlcp:scormType"] ||
        attrs["adlcp:scormtype"] ||
        attrs.scormType ||
        attrs.scormtype ||
        "sco"
    ).toLowerCase();

    const itemInfo = itemMetaByRef.get(resId);
    scos.push({
      identifier: resId,
      title: itemInfo?.title || orgTitle,
      href: combinedHref,
      scormType,
      masteryScore: itemInfo?.masteryScore ?? null,
    });
  }

  // Choose primary SCO: first item-referenced SCO -> first scormType === "sco" -> first resource with href
  const primarySco =
    (firstItemRef ? scos.find((s) => s.identifier === firstItemRef) : null) ||
    scos.find((s) => s.scormType === "sco") ||
    scos[0] ||
    null;

  const launchHref = primarySco?.href || "index.html";

  // 4. Extract global mastery score fallback if not attached to primary item
  let masteryScore = 80;
  let masteryScoreSource: ParsedScormManifestResult["masteryScoreSource"] = "default";

  const primaryItemMeta = primarySco ? itemMetaByRef.get(primarySco.identifier) : null;
  if (primaryItemMeta && primaryItemMeta.masteryScore !== null) {
    masteryScore = primaryItemMeta.masteryScore;
    masteryScoreSource = primaryItemMeta.source;
  } else {
    const globalMs12 = extractFirstTagText(cleanXml, "masteryscore");
    const globalMs2004 = extractFirstTagText(cleanXml, "minNormalizedMeasure");
    if (globalMs12 !== null && Number.isFinite(Number(globalMs12))) {
      masteryScore = Math.max(0, Math.min(100, Math.round(Number(globalMs12))));
      masteryScoreSource = "adlcp:masteryscore";
    } else if (globalMs2004 !== null && Number.isFinite(Number(globalMs2004))) {
      const n = Number(globalMs2004);
      masteryScore = Math.max(0, Math.min(100, Math.round(n <= 1 ? n * 100 : n)));
      masteryScoreSource = "imsss:minNormalizedMeasure";
    }
  }

  const identifier =
    manifestAttrs.identifier ||
    orgAttrs.identifier ||
    primarySco?.identifier ||
    `SCORM-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  // Resolve launchUrl & packageUrl cleanly
  const suppliedBase = String(options?.packageUrl || "").trim();
  const isAbsoluteHref = /^https?:\/\//i.test(launchHref) || launchHref.startsWith("/uploads/");
  let launchUrl = launchHref;
  let packageUrl = suppliedBase || `scorm://manifest/${encodeURIComponent(identifier)}/${launchHref}`;

  if (isAbsoluteHref) {
    launchUrl = launchHref;
    packageUrl = suppliedBase || launchHref;
  } else if (suppliedBase && (/^https?:\/\//i.test(suppliedBase) || suppliedBase.startsWith("/uploads/"))) {
    const baseDir = suppliedBase.endsWith("/") ? suppliedBase : `${suppliedBase.replace(/\/[^/]*$/, "")}/`;
    launchUrl = `${baseDir}${launchHref.replace(/^\/+/, "")}`;
    packageUrl = launchUrl;
  }

  let entryPointExistsInZip: boolean | undefined;
  if (Array.isArray(options?.archiveFiles)) {
    const manifestDir =
      options.manifestPath && options.manifestPath.includes("/")
        ? options.manifestPath.slice(0, options.manifestPath.lastIndexOf("/") + 1)
        : "";
    const normalizedEntry = `${manifestDir}${launchHref.replace(/^\.?\//, "")}`.toLowerCase();
    entryPointExistsInZip = options.archiveFiles.some(
      (f) => f.toLowerCase() === normalizedEntry || f.toLowerCase() === launchHref.toLowerCase()
    );
  }

  return {
    version,
    schema,
    schemaVersion,
    identifier,
    title: orgTitle,
    launchHref,
    entryPoint: launchHref,
    launchUrl,
    packageUrl,
    masteryScore,
    masteryScoreSource,
    scos,
    sourceFormat: Array.isArray(options?.archiveFiles) ? "zip" : "imsmanifest_xml",
    ...(Array.isArray(options?.archiveFiles)
      ? {
          archiveFiles: options.archiveFiles.slice(0, 100),
          entryPointExistsInZip,
        }
      : {}),
  };
}

/**
 * Unified entry point parsing SCORM `.zip` Buffer/base64, raw `imsmanifest.xml`,
 * or direct SCORM package metadata.
 */
export function parseScormManifest(input: ParseScormManifestInput): ParsedScormManifestResult {
  const rawXml = String(input?.manifestXml || input?.xml || input?.imsmanifestXml || "").trim();

  // Case 1: Uploaded ZIP Buffer or Base64 ZIP
  let zipBuf: Buffer | null = null;
  if (Buffer.isBuffer(input?.zipBuffer) && input.zipBuffer.length > 0) {
    zipBuf = input.zipBuffer;
  } else if (typeof input?.zipBase64 === "string" && input.zipBase64.trim().length > 0) {
    const stripped = input.zipBase64.trim().replace(/^data:[^;]+;base64,/i, "");
    zipBuf = Buffer.from(stripped, "base64");
  }

  if (zipBuf) {
    const extracted = extractManifestFromZipBuffer(zipBuf);
    return parseScormManifestXml(extracted.manifestXml, {
      packageUrl: input.packageUrl,
      archiveFiles: extracted.archiveFiles,
      manifestPath: extracted.manifestPath,
    });
  }

  // Case 2: Raw imsmanifest.xml text
  if (rawXml) {
    return parseScormManifestXml(rawXml, { packageUrl: input.packageUrl });
  }

  // Case 3: Direct SCORM package metadata JSON
  const meta = input?.metadata;
  if (meta && typeof meta === "object") {
    const version: ScormVersion = String(meta.version || "1.2").includes("2004") ? "2004" : "1.2";
    const title = String(meta.title || input?.fileName || "SCORM Learning Module").trim();
    const launchHref = sanitizeScoHref(meta.launchHref || meta.entryPoint || meta.launchUrl || "index.html") || "index.html";
    const identifier = String(
      meta.identifier || `SCORM-${crypto.randomBytes(3).toString("hex").toUpperCase()}`
    ).trim();
    const rawMastery = Number(meta.masteryScore);
    const hasMetaMastery = meta.masteryScore !== undefined && Number.isFinite(rawMastery);
    const masteryScore = hasMetaMastery
      ? Math.max(0, Math.min(100, Math.round(rawMastery <= 1 && rawMastery > 0 && version === "2004" ? rawMastery * 100 : rawMastery)))
      : 80;
    const packageUrl = String(
      meta.packageUrl || input?.packageUrl || meta.launchUrl || `scorm://package/${encodeURIComponent(identifier)}/${launchHref}`
    ).trim();

    return {
      version,
      schema: "ADL SCORM",
      schemaVersion: version === "2004" ? "2004 4th Edition" : "1.2",
      identifier,
      title,
      launchHref,
      entryPoint: launchHref,
      launchUrl: String(meta.launchUrl || packageUrl).trim(),
      packageUrl,
      masteryScore,
      masteryScoreSource: hasMetaMastery ? "metadata" : "default",
      scos: [
        {
          identifier,
          title,
          href: launchHref,
          scormType: "sco",
          masteryScore,
        },
      ],
      sourceFormat: "metadata",
    };
  }

  throw new AlumniLmsHttpError(
    400,
    "SCORM_INPUT_REQUIRED",
    "Provide manifestXml, zipBase64, an uploaded .zip/.xml file, or SCORM package metadata."
  );
}
