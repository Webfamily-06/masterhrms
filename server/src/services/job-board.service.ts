import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";

function getDb() {
  return rawPrisma || proxiedPrisma;
}

const TRACKING_ID_REGEX = /^TRK-(\d{4})-([A-Z0-9]{6})$/;
const TRACKING_BASE36_MODULUS = BigInt(36 ** 6); // 2,176,782,336 deterministic codes per year
const INACTIVE_APPLICATION_STAGES = ["withdrawn", "cancelled", "canceled"];

export class JobBoardError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = "JobBoardError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class DuplicateApplicationError extends JobBoardError {
  public readonly trackingId: string;
  public readonly existingApplicationId?: string;

  constructor(trackingId: string, message?: string, existingApplicationId?: string) {
    super(
      409,
      "DUPLICATE_APPLICATION",
      message ||
        `An active application already exists for this email and job posting. Track status with ${trackingId}.`
    );
    this.name = "DuplicateApplicationError";
    this.trackingId = trackingId;
    this.existingApplicationId = existingApplicationId;
  }
}

export interface DuplicateApplicationCheckResult {
  isDuplicate: boolean;
  trackingId: string | null;
  existingCandidate: any | null;
}

export interface PublicTimelineStep {
  key: "applied" | "screening" | "interview" | "offer" | "hired";
  label: "Application Submitted" | "Screening" | "Interview" | "Offer" | "Hired";
  order: number;
  status: "completed" | "current" | "upcoming" | "closed";
  isCompleted: boolean;
  isCurrent: boolean;
}

export interface PublicInterviewSlot {
  roundName: string;
  interviewType: string;
  scheduledAt: string;
  durationMinutes: number;
  format: string;
  status: string;
}

export interface PublicApplicationTrackingResult {
  trackingId: string;
  candidateFirstName: string;
  jobTitle: string;
  jobLocation: string | null;
  employmentType: string | null;
  currentStage: string;
  statusLabel: string;
  submittedAt: string;
  lastUpdatedAt: string;
  timelineSteps: PublicTimelineStep[];
  upcomingInterview: PublicInterviewSlot | null;
  scheduledInterviews: PublicInterviewSlot[];
}

export interface InternalEmployeeSnapshot {
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string | null;
  departmentId: string | null;
  department: string | null;
  designationId: string | null;
  designation: string | null;
  branch: string | null;
}

export interface InternalOpeningItem {
  id: string;
  title: string;
  slug: string;
  jobCode: string | null;
  location: string;
  employmentType: string;
  experienceLevel: string;
  salaryMin: any;
  salaryMax: any;
  openingsCount: number;
  status: string;
  closingDate: Date | string | null;
  description: string;
  requirements: string | null;
  benefits: string | null;
  departmentId: string | null;
  department: { id: string; name: string } | null;
  designation: { id: string; name: string } | null;
  branch: { id: string; name: string } | null;
  createdAt: Date | string;
  alreadyApplied: boolean;
  applicationTrackingId: string | null;
  applicationStage: string | null;
  isSameDepartment: boolean;
}

export interface DepartmentHeadcountBudgetValidation {
  departmentId: string;
  departmentName: string;
  currentHeadcount: number;
  activeJobOpenings: number;
  requestedOpenings: number;
  projectedHeadcount: number;
  sanctionedHeadcount: number | null;
  remainingHeadcountSlots: number | null;
  withinHeadcountBudget: boolean;
  sanctionedBudgetTotal: number | null;
  committedOpeningsBudget: number;
  proposedAnnualBudget: number | null;
  remainingBudget: number | null;
  withinCompBudget: boolean;
  allowed: boolean;
  warnings: string[];
}

export interface OfferBuddyOnboardingHandoff {
  trackingId: string;
  candidateId: string;
  candidateName: string;
  jobTitle: string | null;
  departmentId: string | null;
  designationId: string | null;
  offerId: string | null;
  offerStatus: string | null;
  joiningDate: string;
  buddy: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
  } | null;
  hrOwner: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string;
  } | null;
  onboardingStatus: string;
  readyForConversion: boolean;
  checklistSeedCategories: string[];
}

const ORDERED_PIPELINE_STAGES: Array<{
  key: PublicTimelineStep["key"];
  label: PublicTimelineStep["label"];
}> = [
  { key: "applied", label: "Application Submitted" },
  { key: "screening", label: "Screening" },
  { key: "interview", label: "Interview" },
  { key: "offer", label: "Offer" },
  { key: "hired", label: "Hired" },
];

function normalizeEmail(email?: string | null): string {
  return String(email || "").trim().toLowerCase();
}

function resolveStageMetadata(rawStage?: string | null): {
  currentStage: string;
  statusLabel: string;
  activeIndex: number;
  isClosed: boolean;
} {
  const normalized = String(rawStage || "applied").trim().toLowerCase();

  if (["applied", "new", "submitted"].includes(normalized)) {
    return { currentStage: "applied", statusLabel: "Application Submitted", activeIndex: 0, isClosed: false };
  }
  if (["screening", "shortlisted", "review", "in_review"].includes(normalized)) {
    return { currentStage: "screening", statusLabel: "Screening", activeIndex: 1, isClosed: false };
  }
  if (["interview", "interviewing", "assessment", "technical_interview", "hr_interview"].includes(normalized)) {
    return { currentStage: "interview", statusLabel: "Interview", activeIndex: 2, isClosed: false };
  }
  if (["offer", "offered", "offer_sent", "offer_accepted"].includes(normalized)) {
    return { currentStage: "offer", statusLabel: "Offer", activeIndex: 3, isClosed: false };
  }
  if (["hired", "onboarding", "joined", "converted"].includes(normalized)) {
    return { currentStage: "hired", statusLabel: "Hired", activeIndex: 4, isClosed: false };
  }
  if (["rejected", "declined", "not_selected"].includes(normalized)) {
    return { currentStage: "rejected", statusLabel: "Application Closed", activeIndex: -1, isClosed: true };
  }
  if (INACTIVE_APPLICATION_STAGES.includes(normalized)) {
    return { currentStage: "withdrawn", statusLabel: "Withdrawn", activeIndex: -1, isClosed: true };
  }

  return { currentStage: "applied", statusLabel: "Application Submitted", activeIndex: 0, isClosed: false };
}

function buildPublicTimelineSteps(
  rawStage: string | null | undefined,
  hasInterviews: boolean
): {
  currentStage: string;
  statusLabel: string;
  timelineSteps: PublicTimelineStep[];
} {
  const meta = resolveStageMetadata(rawStage);

  const timelineSteps: PublicTimelineStep[] = ORDERED_PIPELINE_STAGES.map((step, index) => {
    if (meta.isClosed) {
      const completedBeforeClose = index === 0 || (hasInterviews && index <= 2);
      return {
        key: step.key,
        label: step.label,
        order: index + 1,
        status: completedBeforeClose ? "completed" : "closed",
        isCompleted: completedBeforeClose,
        isCurrent: false,
      };
    }

    if (meta.activeIndex === ORDERED_PIPELINE_STAGES.length - 1) {
      return {
        key: step.key,
        label: step.label,
        order: index + 1,
        status: "completed",
        isCompleted: true,
        isCurrent: index === meta.activeIndex,
      };
    }

    if (index < meta.activeIndex) {
      return {
        key: step.key,
        label: step.label,
        order: index + 1,
        status: "completed",
        isCompleted: true,
        isCurrent: false,
      };
    }
    if (index === meta.activeIndex) {
      return {
        key: step.key,
        label: step.label,
        order: index + 1,
        status: "current",
        isCompleted: false,
        isCurrent: true,
      };
    }
    return {
      key: step.key,
      label: step.label,
      order: index + 1,
      status: "upcoming",
      isCompleted: false,
      isCurrent: false,
    };
  });

  return {
    currentStage: meta.currentStage,
    statusLabel: meta.statusLabel,
    timelineSteps,
  };
}

function extractFirstName(fullName?: string | null): string {
  const trimmed = String(fullName || "").trim();
  if (!trimmed) return "Applicant";
  return trimmed.split(/\s+/)[0] || "Applicant";
}

function parseDateSafe(value?: Date | string | null, fallback?: Date): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return fallback || new Date();
}

/**
 * Deterministically generate a human-readable candidate Tracking ID (`TRK-YYYY-XXXXXX`)
 * from the candidate's persistent ID and creation timestamp without requiring DB migrations.
 */
export function generateTrackingId(
  candidateId: string,
  createdAt?: Date | string | null
): string {
  const normalizedId = String(candidateId || "").trim();
  if (!normalizedId) {
    throw new JobBoardError(
      400,
      "INVALID_CANDIDATE_ID",
      "Candidate ID is required to generate a tracking ID."
    );
  }

  const refDate = parseDateSafe(createdAt);
  const year = refDate.getUTCFullYear();
  const digestHex = crypto.createHash("sha256").update(normalizedId).digest("hex");
  const numericSlice = BigInt(`0x${digestHex.slice(0, 16)}`);
  const suffix = (numericSlice % TRACKING_BASE36_MODULUS)
    .toString(36)
    .toUpperCase()
    .padStart(6, "0");

  return `TRK-${year}-${suffix}`;
}

/**
 * Check whether an active application already exists for normalized lowercase email + jobPostingId + tenantId.
 */
export async function checkDuplicateApplication(
  tenantId: string,
  jobPostingId: string,
  email: string
): Promise<DuplicateApplicationCheckResult> {
  const normalizedEmail = normalizeEmail(email);
  if (!tenantId || !jobPostingId || !normalizedEmail) {
    return { isDuplicate: false, trackingId: null, existingCandidate: null };
  }

  const db = getDb();
  const existing = await db.jobCandidate.findFirst({
    where: {
      tenantId,
      jobPostingId,
      email: { equals: normalizedEmail, mode: "insensitive" },
      stage: { notIn: INACTIVE_APPLICATION_STAGES },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!existing) {
    return { isDuplicate: false, trackingId: null, existingCandidate: null };
  }

  // Defense-in-depth verification of tenant/job/email/stage matching
  const existingStage = String(existing.stage || "").trim().toLowerCase();
  if (
    existing.tenantId !== tenantId ||
    existing.jobPostingId !== jobPostingId ||
    normalizeEmail(existing.email) !== normalizedEmail ||
    INACTIVE_APPLICATION_STAGES.includes(existingStage)
  ) {
    return { isDuplicate: false, trackingId: null, existingCandidate: null };
  }

  const trackingId = generateTrackingId(existing.id, existing.createdAt);
  return {
    isDuplicate: true,
    trackingId,
    existingCandidate: existing,
  };
}

/**
 * Public sanitized candidate tracking lookup strictly scoped to `tenantId`.
 * NEVER returns raw DB IDs, internal recruiter notes, salary expectations, or interviewer ratings/feedback.
 */
export async function trackApplicationByCode(
  tenantId: string,
  trackingId: string,
  email?: string
): Promise<PublicApplicationTrackingResult | null> {
  if (!tenantId || !trackingId) {
    return null;
  }

  const normalizedTrackingId = String(trackingId).trim().toUpperCase();
  const parsedCode = TRACKING_ID_REGEX.exec(normalizedTrackingId);
  if (!parsedCode) {
    return null;
  }

  const year = Number(parsedCode[1]);
  const yearStart = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
  const nextYearStart = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0));
  const normalizedEmail = email ? normalizeEmail(email) : undefined;

  const db = getDb();
  const candidates = await db.jobCandidate.findMany({
    where: {
      tenantId,
      createdAt: { gte: yearStart, lt: nextYearStart },
      ...(normalizedEmail
        ? { email: { equals: normalizedEmail, mode: "insensitive" as const } }
        : {}),
    },
    select: {
      id: true,
      tenantId: true,
      fullName: true,
      email: true,
      stage: true,
      createdAt: true,
      updatedAt: true,
      jobPosting: {
        select: {
          title: true,
          location: true,
          employmentType: true,
        },
      },
      interviews: {
        where: {
          status: { notIn: ["cancelled", "CANCELLED", "canceled", "CANCELED"] },
        },
        orderBy: { scheduledAt: "asc" },
        select: {
          roundName: true,
          interviewType: true,
          scheduledAt: true,
          durationMinutes: true,
          mode: true,
          status: true,
        },
      },
    },
  });

  const matched = (candidates || []).find((candidate: any) => {
    if (!candidate?.id) return false;
    if (candidate.tenantId && candidate.tenantId !== tenantId) return false;
    if (normalizedEmail && normalizeEmail(candidate.email) !== normalizedEmail) return false;
    return generateTrackingId(candidate.id, candidate.createdAt) === normalizedTrackingId;
  });

  if (!matched) {
    return null;
  }

  const rawInterviews = Array.isArray(matched.interviews) ? matched.interviews : [];
  const sanitizedInterviews: PublicInterviewSlot[] = rawInterviews
    .filter((iv: any) => {
      const st = String(iv?.status || "scheduled").trim().toLowerCase();
      return !["cancelled", "canceled"].includes(st);
    })
    .map((iv: any) => ({
      roundName: String(iv.roundName || iv.interviewType || "Interview Round"),
      interviewType: String(iv.interviewType || "Interview"),
      scheduledAt: parseDateSafe(iv.scheduledAt).toISOString(),
      durationMinutes: Number(iv.durationMinutes || 45),
      format: String(iv.mode || "virtual"),
      status: String(iv.status || "scheduled").trim().toLowerCase(),
    }))
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());

  const nowMs = Date.now();
  const activeScheduledSlots = sanitizedInterviews.filter((iv) =>
    ["scheduled", "rescheduled", "confirmed", "pending"].includes(iv.status)
  );
  const upcomingInterview =
    activeScheduledSlots.find((iv) => new Date(iv.scheduledAt).getTime() >= nowMs) ||
    activeScheduledSlots[0] ||
    null;

  const { currentStage, statusLabel, timelineSteps } = buildPublicTimelineSteps(
    matched.stage,
    sanitizedInterviews.length > 0
  );

  const submittedAt = parseDateSafe(matched.createdAt).toISOString();
  const lastUpdatedAt = parseDateSafe(matched.updatedAt || matched.createdAt).toISOString();

  // Strictly allowlisted public payload: zero raw DB IDs, zero internal notes, ratings, salary, or feedback
  return {
    trackingId: normalizedTrackingId,
    candidateFirstName: extractFirstName(matched.fullName),
    jobTitle: String(matched.jobPosting?.title || "Open Position"),
    jobLocation: matched.jobPosting?.location ? String(matched.jobPosting.location) : null,
    employmentType: matched.jobPosting?.employmentType
      ? String(matched.jobPosting.employmentType)
      : null,
    currentStage,
    statusLabel,
    submittedAt,
    lastUpdatedAt,
    timelineSteps,
    upcomingInterview,
    scheduledInterviews: sanitizedInterviews,
  };
}

async function resolveTenantEmployee(
  tenantId: string,
  userOrEmployeeId?: string
): Promise<any | null> {
  if (!tenantId || !userOrEmployeeId) return null;
  const db = getDb();
  const employee = await db.employee.findFirst({
    where: {
      tenantId,
      OR: [{ userId: userOrEmployeeId }, { id: userOrEmployeeId }],
    },
    include: {
      department: { select: { id: true, name: true } },
      designation: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
    },
  });

  if (!employee || (employee.tenantId && employee.tenantId !== tenantId)) {
    return null;
  }
  return employee;
}

function toEmployeeSnapshot(employee: any): InternalEmployeeSnapshot {
  const firstName = String(employee.firstName || "").trim();
  const lastName = String(employee.lastName || "").trim();
  const fullName = [firstName, lastName].filter(Boolean).join(" ").trim() || "Employee";

  return {
    employeeId: employee.id,
    employeeCode: String(employee.employeeCode || ""),
    firstName,
    lastName,
    fullName,
    email: normalizeEmail(employee.email),
    phone: employee.phone ? String(employee.phone) : null,
    departmentId: employee.departmentId || employee.department?.id || null,
    department: employee.department?.name || null,
    designationId: employee.designationId || employee.designation?.id || null,
    designation: employee.designation?.name || employee.position || null,
    branch: employee.branch?.name || null,
  };
}

/**
 * List active internal & published job openings within `tenantId`, enriched with the
 * authenticated HRM employee's prior application state and department match indicator.
 */
export async function listInternalOpenings(
  tenantId: string,
  employeeId?: string,
  filters?: { departmentId?: string; location?: string; search?: string; employmentType?: string }
): Promise<{
  openings: InternalOpeningItem[];
  employeeProfile: InternalEmployeeSnapshot | null;
  total: number;
}> {
  if (!tenantId) {
    throw new JobBoardError(403, "TENANT_REQUIRED", "Valid workspace context is required.");
  }

  const db = getDb();
  const employee = employeeId ? await resolveTenantEmployee(tenantId, employeeId) : null;
  const employeeProfile = employee ? toEmployeeSnapshot(employee) : null;

  const where: any = {
    tenantId,
    status: { in: ["published", "internal"] },
  };
  if (filters?.departmentId) {
    where.departmentId = filters.departmentId;
  }
  if (filters?.employmentType) {
    where.employmentType = filters.employmentType;
  }
  if (filters?.location) {
    where.location = { contains: filters.location, mode: "insensitive" };
  }
  if (filters?.search) {
    where.OR = [
      { title: { contains: filters.search, mode: "insensitive" } },
      { description: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const jobs = await db.jobPosting.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      department: { select: { id: true, name: true } },
      designation: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
    },
  });

  const scopedJobs = (jobs || []).filter((j: any) => !j.tenantId || j.tenantId === tenantId);

  const existingByJobId = new Map<string, { trackingId: string; stage: string }>();
  if (employeeProfile?.email && scopedJobs.length > 0) {
    const jobIds = scopedJobs.map((j: any) => j.id);
    const existingApps = await db.jobCandidate.findMany({
      where: {
        tenantId,
        email: { equals: employeeProfile.email, mode: "insensitive" },
        jobPostingId: { in: jobIds },
        stage: { notIn: INACTIVE_APPLICATION_STAGES },
      },
      orderBy: { createdAt: "desc" },
    });

    for (const app of existingApps || []) {
      if (app.tenantId && app.tenantId !== tenantId) continue;
      if (normalizeEmail(app.email) !== employeeProfile.email) continue;
      if (!existingByJobId.has(app.jobPostingId)) {
        existingByJobId.set(app.jobPostingId, {
          trackingId: generateTrackingId(app.id, app.createdAt),
          stage: String(app.stage || "applied"),
        });
      }
    }
  }

  const openings: InternalOpeningItem[] = scopedJobs.map((job: any) => {
    const existingApp = existingByJobId.get(job.id);
    return {
      id: job.id,
      title: job.title,
      slug: job.slug,
      jobCode: job.jobCode || null,
      location: job.location,
      employmentType: job.employmentType,
      experienceLevel: job.experienceLevel,
      salaryMin: job.salaryMin ?? null,
      salaryMax: job.salaryMax ?? null,
      openingsCount: Number(job.openingsCount || 1),
      status: job.status,
      closingDate: job.closingDate || null,
      description: job.description,
      requirements: job.requirements || null,
      benefits: job.benefits || null,
      departmentId: job.departmentId || job.department?.id || null,
      department: job.department ? { id: job.department.id, name: job.department.name } : null,
      designation: job.designation ? { id: job.designation.id, name: job.designation.name } : null,
      branch: job.branch ? { id: job.branch.id, name: job.branch.name } : null,
      createdAt: job.createdAt,
      alreadyApplied: Boolean(existingApp),
      applicationTrackingId: existingApp?.trackingId || null,
      applicationStage: existingApp?.stage || null,
      isSameDepartment: Boolean(
        employeeProfile?.departmentId &&
          job.departmentId &&
          employeeProfile.departmentId === job.departmentId
      ),
    };
  });

  return {
    openings,
    employeeProfile,
    total: openings.length,
  };
}

/**
 * One-click Internal Job Mobility application backed by the employee's verified HRM Employee profile.
 * Auto-populates name, email, phone, department, designation, tags source as `internal_mobility`,
 * and blocks duplicate applications with HTTP 409 (`DuplicateApplicationError`).
 */
export async function submitInternalApplication(
  tenantId: string,
  jobPostingId: string,
  userId: string,
  options?: {
    coverNote?: string;
    coverLetter?: string;
    resumeUrl?: string;
    portfolioUrl?: string;
  }
) {
  if (!tenantId) {
    throw new JobBoardError(403, "TENANT_REQUIRED", "Valid workspace context is required.");
  }
  if (!userId) {
    throw new JobBoardError(401, "AUTH_REQUIRED", "Authenticated user is required for internal mobility.");
  }

  const db = getDb();
  const employee = await resolveTenantEmployee(tenantId, userId);
  if (!employee) {
    throw new JobBoardError(
      404,
      "EMPLOYEE_PROFILE_NOT_FOUND",
      "Verified HRM employee profile not found in this workspace."
    );
  }

  const empStatus = String(employee.status || "active").trim().toLowerCase();
  if (["terminated", "exited", "inactive"].includes(empStatus)) {
    throw new JobBoardError(
      403,
      "EMPLOYEE_NOT_ELIGIBLE",
      "Only active employees are eligible to apply through the Internal Job Mobility portal."
    );
  }

  const job = await db.jobPosting.findFirst({
    where: {
      id: jobPostingId,
      tenantId,
      status: { in: ["published", "internal"] },
    },
  });
  if (!job || (job.tenantId && job.tenantId !== tenantId)) {
    throw new JobBoardError(
      404,
      "JOB_NOT_FOUND",
      "Job posting not found or no longer accepting internal applications."
    );
  }

  const snapshot = toEmployeeSnapshot(employee);
  if (!snapshot.email) {
    throw new JobBoardError(
      400,
      "EMPLOYEE_EMAIL_MISSING",
      "Your HRM employee profile does not have a valid email address configured."
    );
  }

  const duplicate = await checkDuplicateApplication(tenantId, jobPostingId, snapshot.email);
  if (duplicate.isDuplicate && duplicate.trackingId) {
    throw new DuplicateApplicationError(
      duplicate.trackingId,
      `You have already applied internally for this position. Track your application using ${duplicate.trackingId}.`,
      duplicate.existingCandidate?.id
    );
  }

  // Optional lookup of tenant's CandidateSource row for internal_mobility (graceful if not configured)
  let sourceId: string | null = null;
  if (db.candidateSource && typeof db.candidateSource.findFirst === "function") {
    try {
      const existingSource = await db.candidateSource.findFirst({
        where: { tenantId, code: "internal_mobility" },
        select: { id: true },
      });
      if (existingSource?.id) {
        sourceId = existingSource.id;
      }
    } catch {
      sourceId = null;
    }
  }

  let tenureYears = 0;
  if (employee.joinedAt) {
    const joined = parseDateSafe(employee.joinedAt);
    const diffYears = (Date.now() - joined.getTime()) / (365.25 * 86_400_000);
    if (Number.isFinite(diffYears) && diffYears > 0) {
      tenureYears = Math.round(diffYears * 10) / 10;
    }
  }

  const tagParts = [
    "internal_mobility",
    snapshot.employeeCode ? `employee_code:${snapshot.employeeCode}` : null,
    snapshot.department ? `department:${snapshot.department}` : null,
    snapshot.designation ? `designation:${snapshot.designation}` : null,
  ].filter(Boolean);

  const coverNoteText = options?.coverNote?.trim() || options?.coverLetter?.trim() || null;

  const candidate = await db.jobCandidate.create({
    data: {
      tenantId,
      jobPostingId: job.id,
      fullName: snapshot.fullName,
      email: snapshot.email,
      phone: snapshot.phone,
      resumeUrl: options?.resumeUrl?.trim() || null,
      portfolioUrl: options?.portfolioUrl?.trim() || null,
      coverLetter: coverNoteText,
      yearsOfExperience: tenureYears,
      currentCompany: snapshot.department
        ? `Internal Mobility (${snapshot.department})`
        : "Internal Mobility",
      stage: "applied",
      sourceId,
      tags: tagParts.join(","),
      interviewerNotes: `Internal mobility application from HRM employee ${
        snapshot.employeeCode || snapshot.employeeId
      } (${snapshot.designation || "Staff"} · ${snapshot.department || "General"})`,
    },
  });

  const trackingId = generateTrackingId(candidate.id, candidate.createdAt);

  return {
    ...candidate,
    trackingId,
    source: "internal_mobility" as const,
    employeeSnapshot: snapshot,
  };
}

/**
 * Recruiter helper: Validate department headcount & hiring budget before opening/approving requisitions.
 */
export async function validateDepartmentHeadcountBudget(
  tenantId: string,
  departmentId: string,
  requestedOpenings: number = 1,
  proposedAnnualBudget?: number
): Promise<DepartmentHeadcountBudgetValidation> {
  if (!tenantId) {
    throw new JobBoardError(403, "TENANT_REQUIRED", "Valid workspace context is required.");
  }

  const db = getDb();
  const department = await db.department.findFirst({
    where: { id: departmentId, tenantId },
    include: {
      _count: { select: { employees: true } },
    },
  });

  if (!department || (department.tenantId && department.tenantId !== tenantId)) {
    throw new JobBoardError(404, "DEPARTMENT_NOT_FOUND", "Department not found in this workspace.");
  }

  const activePostings = await db.jobPosting.findMany({
    where: {
      tenantId,
      departmentId,
      status: { in: ["published", "internal", "open", "approved"] },
    },
    select: {
      id: true,
      openingsCount: true,
      headcountApproved: true,
      budgetMax: true,
      salaryMax: true,
    },
  });

  let workforcePositions: any[] = [];
  if (db.workforcePosition && typeof db.workforcePosition.findMany === "function") {
    try {
      workforcePositions = await db.workforcePosition.findMany({
        where: { tenantId, departmentId, status: "active" },
        select: {
          sanctionedHeadcount: true,
          filledHeadcount: true,
          totalBudgetAmount: true,
        },
      });
    } catch {
      workforcePositions = [];
    }
  }

  const safeRequested = Math.max(0, Math.floor(Number(requestedOpenings) || 0));
  const currentHeadcount = Number(department._count?.employees ?? 0);
  const activeJobOpenings = (activePostings || []).reduce(
    (sum: number, p: any) => sum + Math.max(0, Number(p.openingsCount || 0)),
    0
  );
  const projectedHeadcount = currentHeadcount + activeJobOpenings + safeRequested;

  let sanctionedHeadcount: number | null = null;
  if (workforcePositions.length > 0) {
    sanctionedHeadcount = workforcePositions.reduce(
      (sum: number, wp: any) => sum + Math.max(0, Number(wp.sanctionedHeadcount || 0)),
      0
    );
  } else {
    const postingCaps = (activePostings || [])
      .map((p: any) => p.headcountApproved)
      .filter((v: any) => typeof v === "number" && v > 0);
    if (postingCaps.length > 0) {
      sanctionedHeadcount =
        currentHeadcount + postingCaps.reduce((sum: number, v: number) => sum + v, 0);
    }
  }

  const remainingHeadcountSlots =
    sanctionedHeadcount !== null
      ? Math.max(0, sanctionedHeadcount - (currentHeadcount + activeJobOpenings))
      : null;
  const withinHeadcountBudget =
    sanctionedHeadcount === null ? true : projectedHeadcount <= sanctionedHeadcount;

  const committedOpeningsBudget = (activePostings || []).reduce((sum: number, p: any) => {
    const rawVal = p.budgetMax ?? p.salaryMax ?? 0;
    return sum + Math.max(0, Number(rawVal) || 0);
  }, 0);

  let sanctionedBudgetTotal: number | null = null;
  if (workforcePositions.length > 0) {
    sanctionedBudgetTotal = workforcePositions.reduce(
      (sum: number, wp: any) => sum + Math.max(0, Number(wp.totalBudgetAmount || 0)),
      0
    );
  } else {
    const postingBudgets = (activePostings || [])
      .map((p: any) => (p.budgetMax !== null && p.budgetMax !== undefined ? Number(p.budgetMax) : null))
      .filter((v: number | null): v is number => v !== null && Number.isFinite(v) && v > 0);
    if (postingBudgets.length > 0) {
      sanctionedBudgetTotal = postingBudgets.reduce((sum: number, v: number) => sum + v, 0);
    }
  }

  const normalizedProposedBudget =
    proposedAnnualBudget !== undefined && proposedAnnualBudget !== null && Number.isFinite(Number(proposedAnnualBudget))
      ? Math.max(0, Number(proposedAnnualBudget))
      : null;

  const remainingBudget =
    sanctionedBudgetTotal !== null
      ? Math.max(0, sanctionedBudgetTotal - committedOpeningsBudget)
      : null;

  const withinCompBudget =
    sanctionedBudgetTotal === null || normalizedProposedBudget === null
      ? true
      : committedOpeningsBudget + normalizedProposedBudget <= sanctionedBudgetTotal;

  const warnings: string[] = [];
  if (!withinHeadcountBudget && sanctionedHeadcount !== null) {
    warnings.push(
      `Projected headcount (${projectedHeadcount}) exceeds sanctioned department cap (${sanctionedHeadcount}).`
    );
  }
  if (!withinCompBudget && sanctionedBudgetTotal !== null && normalizedProposedBudget !== null) {
    warnings.push(
      `Proposed annual budget (${normalizedProposedBudget}) exceeds remaining department hiring budget (${remainingBudget}).`
    );
  }

  return {
    departmentId: department.id,
    departmentName: department.name,
    currentHeadcount,
    activeJobOpenings,
    requestedOpenings: safeRequested,
    projectedHeadcount,
    sanctionedHeadcount,
    remainingHeadcountSlots,
    withinHeadcountBudget,
    sanctionedBudgetTotal,
    committedOpeningsBudget,
    proposedAnnualBudget: normalizedProposedBudget,
    remainingBudget,
    withinCompBudget,
    allowed: withinHeadcountBudget && withinCompBudget,
    warnings,
  };
}

/**
 * Recruiter helper: Assemble offer-to-employee buddy onboarding handoff metadata (strictly tenant-scoped).
 */
export async function buildOfferBuddyOnboardingHandoff(
  tenantId: string,
  candidateId: string,
  options?: {
    buddyEmployeeId?: string;
    hrOwnerEmployeeId?: string;
    targetJoiningDate?: Date | string;
  }
): Promise<OfferBuddyOnboardingHandoff> {
  if (!tenantId) {
    throw new JobBoardError(403, "TENANT_REQUIRED", "Valid workspace context is required.");
  }

  const db = getDb();
  const candidate = await db.jobCandidate.findFirst({
    where: { id: candidateId, tenantId },
    include: {
      jobPosting: {
        select: { id: true, title: true, departmentId: true, designationId: true },
      },
      offers: {
        orderBy: { createdAt: "desc" },
      },
      onboarding: true,
    },
  });

  if (!candidate || (candidate.tenantId && candidate.tenantId !== tenantId)) {
    throw new JobBoardError(404, "CANDIDATE_NOT_FOUND", "Job candidate application not found.");
  }

  const offers = Array.isArray(candidate.offers) ? candidate.offers : [];
  const acceptedOffer = offers.find((o: any) => String(o.status || "").toLowerCase() === "accepted");
  const latestOffer = acceptedOffer || offers[0] || null;

  const requestedBuddyId = options?.buddyEmployeeId || candidate.onboarding?.buddyId || null;
  let buddyRecord: any = null;
  if (requestedBuddyId) {
    buddyRecord = await db.employee.findFirst({
      where: { id: requestedBuddyId, tenantId },
      select: { id: true, tenantId: true, employeeCode: true, firstName: true, lastName: true, email: true },
    });
    if (!buddyRecord || (buddyRecord.tenantId && buddyRecord.tenantId !== tenantId)) {
      throw new JobBoardError(
        404,
        "BUDDY_NOT_FOUND",
        "Selected onboarding buddy employee was not found in this workspace."
      );
    }
  }

  const requestedHrOwnerId = options?.hrOwnerEmployeeId || candidate.onboarding?.hrOwnerId || null;
  let hrOwnerRecord: any = null;
  if (requestedHrOwnerId) {
    hrOwnerRecord = await db.employee.findFirst({
      where: { id: requestedHrOwnerId, tenantId },
      select: { id: true, tenantId: true, employeeCode: true, firstName: true, lastName: true, email: true },
    });
    if (!hrOwnerRecord || (hrOwnerRecord.tenantId && hrOwnerRecord.tenantId !== tenantId)) {
      throw new JobBoardError(
        404,
        "HR_OWNER_NOT_FOUND",
        "Selected HR onboarding owner was not found in this workspace."
      );
    }
  }

  // Persist buddy/HR owner updates onto an existing tenant-owned onboarding record if requested
  if (
    candidate.onboarding?.id &&
    (options?.buddyEmployeeId || options?.hrOwnerEmployeeId) &&
    db.candidateOnboarding &&
    typeof db.candidateOnboarding.update === "function"
  ) {
    await db.candidateOnboarding.update({
      where: { id: candidate.onboarding.id },
      data: {
        ...(buddyRecord ? { buddyId: buddyRecord.id } : {}),
        ...(hrOwnerRecord ? { hrOwnerId: hrOwnerRecord.id } : {}),
      },
    });
  }

  const defaultJoining = new Date(Date.now() + 14 * 86_400_000);
  const joiningDate = parseDateSafe(
    options?.targetJoiningDate || candidate.onboarding?.joiningDate || latestOffer?.joiningDate,
    defaultJoining
  );

  const stageLower = String(candidate.stage || "").trim().toLowerCase();
  const readyForConversion = Boolean(
    acceptedOffer || ["offer", "offered", "hired", "onboarding"].includes(stageLower)
  );

  return {
    trackingId: generateTrackingId(candidate.id, candidate.createdAt),
    candidateId: candidate.id,
    candidateName: candidate.fullName,
    jobTitle: candidate.jobPosting?.title || null,
    departmentId: latestOffer?.departmentId || candidate.jobPosting?.departmentId || null,
    designationId: latestOffer?.designationId || candidate.jobPosting?.designationId || null,
    offerId: latestOffer?.id || null,
    offerStatus: latestOffer?.status || null,
    joiningDate: joiningDate.toISOString(),
    buddy: buddyRecord
      ? {
          id: buddyRecord.id,
          employeeCode: buddyRecord.employeeCode,
          fullName: [buddyRecord.firstName, buddyRecord.lastName].filter(Boolean).join(" ").trim(),
          email: buddyRecord.email,
        }
      : null,
    hrOwner: hrOwnerRecord
      ? {
          id: hrOwnerRecord.id,
          employeeCode: hrOwnerRecord.employeeCode,
          fullName: [hrOwnerRecord.firstName, hrOwnerRecord.lastName].filter(Boolean).join(" ").trim(),
          email: hrOwnerRecord.email,
        }
      : null,
    onboardingStatus: candidate.onboarding?.status || "ready_for_handoff",
    readyForConversion,
    checklistSeedCategories: ["document", "it_setup", "buddy_intro", "hr_orientation"],
  };
}

export class JobBoardService {
  static generateTrackingId = generateTrackingId;
  static checkDuplicateApplication = checkDuplicateApplication;
  static trackApplicationByCode = trackApplicationByCode;
  static listInternalOpenings = listInternalOpenings;
  static submitInternalApplication = submitInternalApplication;
  static validateDepartmentHeadcountBudget = validateDepartmentHeadcountBudget;
  static buildOfferBuddyOnboardingHandoff = buildOfferBuddyOnboardingHandoff;

  /**
   * List published job postings for candidate public discovery
   */
  static async listPublishedJobs(
    tenantId: string,
    filters?: { departmentId?: string; location?: string; search?: string }
  ) {
    const db = getDb();
    const where: any = { tenantId, status: "published" };

    if (filters?.departmentId) {
      where.departmentId = filters.departmentId;
    }
    if (filters?.location) {
      where.location = { contains: filters.location, mode: "insensitive" };
    }
    if (filters?.search) {
      where.OR = [
        { title: { contains: filters.search, mode: "insensitive" } },
        { description: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    const jobs = await db.jobPosting.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        slug: true,
        location: true,
        employmentType: true,
        experienceLevel: true,
        salaryMin: true,
        salaryMax: true,
        description: true,
        requirements: true,
        benefits: true,
        createdAt: true,
      },
    });

    return jobs;
  }

  /**
   * Get single job posting details by slug or ID
   */
  static async getJobDetails(tenantId: string, identifier: string) {
    const db = getDb();
    const job = await db.jobPosting.findFirst({
      where: {
        tenantId,
        status: "published",
        OR: [{ id: identifier }, { slug: identifier }],
      },
    });

    return job;
  }

  /**
   * Submit job application as an external candidate.
   * Performs normalized email/jobPostingId duplicate detection (throws DuplicateApplicationError 409)
   * and returns the created candidate augmented with a deterministic `trackingId` (TRK-YYYY-XXXXXX).
   */
  static async submitApplication(
    tenantId: string,
    jobPostingId: string,
    data: {
      fullName: string;
      email: string;
      phone?: string;
      resumeUrl?: string;
      coverLetter?: string;
      portfolioUrl?: string;
      yearsOfExperience?: number;
      expectedSalary?: number;
    }
  ) {
    const db = getDb();
    const normalizedFullName = String(data.fullName || "").trim();
    const normalizedEmail = normalizeEmail(data.email);

    if (!normalizedFullName || !normalizedEmail) {
      throw new JobBoardError(
        400,
        "INVALID_APPLICATION_DATA",
        "Full name and email are required to apply."
      );
    }

    const job = await db.jobPosting.findFirst({
      where: { id: jobPostingId, tenantId, status: "published" },
    });
    if (!job) {
      throw new JobBoardError(
        404,
        "JOB_NOT_FOUND",
        "Job posting not found or no longer accepting applications."
      );
    }

    const duplicate = await checkDuplicateApplication(tenantId, jobPostingId, normalizedEmail);
    if (duplicate.isDuplicate && duplicate.trackingId) {
      throw new DuplicateApplicationError(
        duplicate.trackingId,
        `An application with this email already exists for this job posting. Track your status with ${duplicate.trackingId}.`,
        duplicate.existingCandidate?.id
      );
    }

    const candidate = await db.jobCandidate.create({
      data: {
        tenantId,
        jobPostingId,
        fullName: normalizedFullName,
        email: normalizedEmail,
        phone: data.phone || null,
        resumeUrl: data.resumeUrl || null,
        coverLetter: data.coverLetter || null,
        portfolioUrl: data.portfolioUrl || null,
        yearsOfExperience: data.yearsOfExperience || 0,
        expectedSalary: data.expectedSalary ? Number(data.expectedSalary) : null,
        stage: "applied",
      },
    });

    const trackingId = generateTrackingId(candidate.id, candidate.createdAt);

    return {
      ...candidate,
      trackingId,
    };
  }

  /**
   * Update candidate application stage (HR Admin / Recruiter review)
   */
  static async updateCandidateStage(
    tenantId: string,
    candidateId: string,
    stage: string,
    notes?: string
  ) {
    const db = getDb();
    const candidate = await db.jobCandidate.findFirst({
      where: { id: candidateId, tenantId },
    });
    if (!candidate) {
      throw new JobBoardError(404, "CANDIDATE_NOT_FOUND", "Job candidate application not found.");
    }

    const updated = await db.jobCandidate.update({
      where: { id: candidateId },
      data: {
        stage,
        interviewerNotes: notes || candidate.interviewerNotes,
      },
    });

    return updated;
  }

  /**
   * List candidate applications for a job posting
   */
  static async listApplications(tenantId: string, jobPostingId?: string) {
    const db = getDb();
    const where: any = { tenantId };
    if (jobPostingId) {
      where.jobPostingId = jobPostingId;
    }
    const candidates = await db.jobCandidate.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    return (candidates || []).map((candidate: any) => ({
      ...candidate,
      trackingId: generateTrackingId(candidate.id, candidate.createdAt),
    }));
  }
}
