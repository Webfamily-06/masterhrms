import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import {
  getFileSigningSecret,
  getJwtSecret,
  timingSafeEqualHex,
} from "../lib/crypto-config";

const db = proxiedPrisma;

export const LMS_ASSESSMENT_SETTING_GROUP = "lms_assessments";
const CERTIFICATE_CODE_REGEX = /^MH-CERT-(\d{4})-([0-9A-F]{8})-([0-9A-F]{8})$/;

export class LmsServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 400,
    code = "LMS_ERROR",
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "LmsServiceError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export interface CourseModuleItem {
  id: string;
  title: string;
  durationMinutes: number;
  contentUrl?: string;
}

export interface CourseAssessmentQuestionInput {
  id?: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  points?: number;
}

export interface CourseAssessmentQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  points: number;
}

export interface LearnerAssessmentQuestion {
  id: string;
  prompt: string;
  options: string[];
  points: number;
}

export interface SaveCourseAssessmentInput {
  questions: CourseAssessmentQuestionInput[];
  maxAttempts?: number;
  passingScoreOverride?: number | null;
  title?: string;
  instructions?: string;
}

export interface StoredCourseAssessment {
  courseId: string;
  title?: string;
  instructions?: string;
  maxAttempts: number;
  passingScoreOverride: number | null;
  questions: CourseAssessmentQuestion[];
  totalPoints: number;
  updatedAt: string;
}

export interface CourseAssessmentView {
  configured: boolean;
  courseId: string;
  courseTitle: string;
  title?: string;
  instructions?: string;
  maxAttempts: number;
  passingScore: number;
  passingScoreOverride: number | null;
  questionCount: number;
  totalPoints: number;
  questions: Array<CourseAssessmentQuestion | LearnerAssessmentQuestion>;
  updatedAt: string | null;
}

export interface ExamAttemptRecord {
  attemptNumber: number;
  submittedAt: string;
  earnedPoints: number;
  totalPoints: number;
  correctCount: number;
  totalQuestions: number;
  scorePercent: number;
  passingScore: number;
  passed: boolean;
  certificateCode: string | null;
  issuedAt: string | null;
}

export interface SubmitExamAttemptResult {
  enrollmentId: string;
  courseId: string;
  attemptNumber: number;
  attemptsRemaining: number;
  maxAttempts: number;
  earnedPoints: number;
  totalPoints: number;
  correctCount: number;
  totalQuestions: number;
  scorePercent: number;
  passingScore: number;
  passed: boolean;
  status: string;
  progressPercent: number;
  certificateCode: string | null;
  issuedAt: string | null;
  enrollment: any;
}

export interface CertificateVerificationResult {
  valid: boolean;
  code: string;
  reason?:
    | "INVALID_CODE_FORMAT"
    | "CERTIFICATE_NOT_FOUND"
    | "SIGNATURE_MISMATCH"
    | "NOT_COMPLETED";
  message?: string;
  enrollmentId?: string;
  courseId?: string;
  courseTitle?: string;
  category?: string | null;
  recipientName?: string;
  employeeCode?: string | null;
  score?: number | null;
  issuedAt?: string | null;
  issuer?: string;
}

export interface LmsDashboardMetrics {
  totalCourses: number;
  publishedCourses: number;
  totalEnrollments: number;
  completedEnrollments: number;
  inProgressEnrollments: number;
  completionRate: number;
  examPassRate: number;
  certificatesIssued: number;
  averageScore: number;
  configuredAssessments: number;
}

function getAssessmentSettingKey(courseId: string): string {
  return `lms_assessment:${courseId}`;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function getCertificateSigningSecret(): string {
  const dedicated = process.env.LMS_CERTIFICATE_SIGNING_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) {
    return dedicated;
  }
  try {
    return getFileSigningSecret();
  } catch {
    return getJwtSecret();
  }
}

function computeCertificateSignature(
  tenantId: string,
  enrollmentId: string,
  courseId: string,
  year: number,
  token8: string
): string {
  const secret = getCertificateSigningSecret();
  const payload = `lms-cert:v1|${tenantId}|${enrollmentId}|${courseId}|${year}|${token8.toUpperCase()}`;
  return crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
}

export function signCertificateCode(
  tenantId: string,
  enrollmentId: string,
  courseId: string,
  issuedAt: Date = new Date(),
  tokenHex?: string
): string {
  const year = issuedAt.getUTCFullYear();
  const rawToken = tokenHex
    ? tokenHex.trim().toUpperCase()
    : crypto.randomBytes(4).toString("hex").toUpperCase();
  if (!/^[0-9A-F]{8}$/.test(rawToken)) {
    throw new LmsServiceError(
      "Certificate token segment must be 8 hexadecimal characters.",
      400,
      "INVALID_CERT_TOKEN"
    );
  }
  const sig8 = computeCertificateSignature(tenantId, enrollmentId, courseId, year, rawToken);
  return `MH-CERT-${year}-${rawToken}-${sig8}`;
}

function parseStoredAssessment(raw: unknown): StoredCourseAssessment | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.questions)) {
    return null;
  }
  const questions: CourseAssessmentQuestion[] = obj.questions
    .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === "object"))
    .map((q, idx) => ({
      id: typeof q.id === "string" && q.id.trim() ? q.id.trim() : `q-${idx + 1}`,
      prompt: String(q.prompt || ""),
      options: Array.isArray(q.options) ? q.options.map((opt) => String(opt)) : [],
      correctIndex: Number(q.correctIndex),
      points: Number(q.points) > 0 ? Number(q.points) : 1,
    }));

  const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);
  return {
    courseId: String(obj.courseId || ""),
    title: typeof obj.title === "string" ? obj.title : undefined,
    instructions: typeof obj.instructions === "string" ? obj.instructions : undefined,
    maxAttempts:
      typeof obj.maxAttempts === "number" && Number.isInteger(obj.maxAttempts) && obj.maxAttempts >= 1
        ? obj.maxAttempts
        : 3,
    passingScoreOverride:
      typeof obj.passingScoreOverride === "number" && Number.isFinite(obj.passingScoreOverride)
        ? obj.passingScoreOverride
        : null,
    questions,
    totalPoints: typeof obj.totalPoints === "number" ? obj.totalPoints : totalPoints,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}

function sanitizeLearnerQuestion(q: CourseAssessmentQuestion): LearnerAssessmentQuestion {
  return {
    id: q.id,
    prompt: q.prompt,
    options: [...q.options],
    points: q.points,
  };
}

export class LmsService {
  /**
   * Create a new course in the Learning Management System
   */
  static async createCourse(
    tenantId: string,
    data: {
      title: string;
      slug?: string;
      category?: string;
      instructor?: string;
      durationHours?: number;
      isMandatory?: boolean;
      passingScore?: number;
      description?: string;
    }
  ) {
    const slug = data.slug || data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");

    const course = await db.trainingCourse.create({
      data: {
        tenantId,
        title: data.title,
        slug,
        category: data.category || "General Professional Development",
        instructor: data.instructor || "Academy Lead",
        durationHours: data.durationHours || 4.0,
        isMandatory: data.isMandatory || false,
        passingScore: data.passingScore || 80,
        description: data.description || null,
        status: "published",
      },
    });

    return course;
  }

  /**
   * List tenant LMS courses with enrollment counts and safe assessment metadata (no answer keys)
   */
  static async listCourses(
    tenantId: string,
    filters?: { category?: string; search?: string }
  ) {
    if (!tenantId || !tenantId.trim()) {
      throw new LmsServiceError("Tenant context is required.", 403, "TENANT_REQUIRED");
    }

    const where: Record<string, any> = { tenantId };
    if (filters?.category && filters.category !== "all") {
      where.category = filters.category;
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { instructor: { contains: q, mode: "insensitive" } },
      ];
    }

    const [courses, assessmentSettings] = await Promise.all([
      db.trainingCourse.findMany({
        where,
        include: {
          _count: {
            select: {
              enrollments: true,
              modules: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.setting
        .findMany({
          where: {
            scope: "TENANT",
            scopeId: tenantId,
            group: LMS_ASSESSMENT_SETTING_GROUP,
          },
        })
        .catch(() => []),
    ]);

    const assessmentByCourseId = new Map<string, StoredCourseAssessment>();
    for (const row of assessmentSettings || []) {
      const parsed = parseStoredAssessment(row?.valueJson);
      if (parsed && parsed.courseId) {
        assessmentByCourseId.set(parsed.courseId, parsed);
      } else if (parsed && typeof row?.key === "string" && row.key.startsWith("lms_assessment:")) {
        assessmentByCourseId.set(row.key.slice("lms_assessment:".length), parsed);
      }
    }

    return courses.map((course: any) => {
      const assessment = assessmentByCourseId.get(course.id);
      const enrollmentCount = Number(course?._count?.enrollments ?? 0);
      const moduleCount = Number(course?._count?.modules ?? 0);
      return {
        ...course,
        enrollmentCount,
        moduleCount,
        hasAssessment: Boolean(assessment && assessment.questions.length > 0),
        questionCount: assessment?.questions.length ?? 0,
        maxAttempts: assessment?.maxAttempts ?? 3,
        passingScoreEffective: assessment?.passingScoreOverride ?? course.passingScore ?? 80,
      };
    });
  }

  /**
   * Enroll employee into course
   */
  static async enrollEmployee(tenantId: string, courseId: string, employeeId: string) {
    const course = await db.trainingCourse.findFirst({
      where: { id: courseId, tenantId },
    });
    if (!course) {
      throw new Error("Course not found.");
    }

    const existing = await db.courseEnrollment.findFirst({
      where: { tenantId, courseId, employeeId },
    });
    if (existing) {
      return existing;
    }

    const enrollment = await db.courseEnrollment.create({
      data: {
        tenantId,
        courseId,
        employeeId,
        status: "in_progress",
        progressPercent: 0,
      },
    });

    return enrollment;
  }

  /**
   * Record module / quiz progress towards course completion
   */
  static async updateProgress(
    tenantId: string,
    enrollmentId: string,
    progressPercentage: number,
    score?: number
  ) {
    const enrollment = await db.courseEnrollment.findFirst({
      where: { id: enrollmentId, tenantId },
      include: { course: true },
    });
    if (!enrollment) {
      throw new Error("Enrollment not found.");
    }

    const progress = Math.min(100, Math.max(0, progressPercentage));
    const isCompleted = progress === 100;
    const isPassed = score !== undefined ? score >= enrollment.course.passingScore : isCompleted;
    const certId = isCompleted && isPassed ? `CERT-${enrollmentId.substring(0, 8).toUpperCase()}` : null;

    const updated = await db.courseEnrollment.update({
      where: { id: enrollmentId },
      data: {
        progressPercent: progress,
        score: score !== undefined ? score : undefined,
        status: isCompleted ? (isPassed ? "completed" : "failed") : "in_progress",
        certifiedAt: isCompleted && isPassed ? new Date() : null,
        certificateId: certId || undefined,
      },
    });

    return updated;
  }

  /**
   * Generate verifiable course completion certificate
   */
  static async getCertificate(
    tenantId: string,
    enrollmentId: string,
    actor?: { actorUserId?: string | null; isAdmin?: boolean }
  ) {
    const enrollment = await db.courseEnrollment.findFirst({
      where: { id: enrollmentId, tenantId, status: "completed" },
      include: { course: true, employee: true },
    });
    if (!enrollment) {
      throw new LmsServiceError("Completed enrollment certificate not found.", 404, "CERTIFICATE_NOT_FOUND");
    }

    if (actor && !actor.isAdmin) {
      const ownerUserId = enrollment.employee?.userId;
      if (!actor.actorUserId || !ownerUserId || ownerUserId !== actor.actorUserId) {
        throw new LmsServiceError(
          "Forbidden: You can only view your own course completion certificate.",
          403,
          "LMS_FORBIDDEN"
        );
      }
    }

    return {
      certificateId: enrollment.certificateId || `CERT-${enrollment.id.substring(0, 8).toUpperCase()}`,
      courseTitle: enrollment.course.title,
      recipientName: `${enrollment.employee.firstName} ${enrollment.employee.lastName}`,
      completedAt: (enrollment.certifiedAt || enrollment.updatedAt)?.toISOString(),
      score: enrollment.score ?? 100,
      issuer: "MasterHRMS Academy",
    };
  }

  /**
   * Persist tenant-scoped course assessment question bank in Prisma Setting storage (group: lms_assessments).
   */
  static async saveCourseAssessment(
    tenantId: string,
    courseId: string,
    input: SaveCourseAssessmentInput
  ): Promise<StoredCourseAssessment & { passingScore: number }> {
    if (!tenantId || !tenantId.trim()) {
      throw new LmsServiceError("Tenant context is required.", 403, "TENANT_REQUIRED");
    }
    if (!courseId || !courseId.trim()) {
      throw new LmsServiceError("Course ID is required.", 400, "COURSE_ID_REQUIRED");
    }

    const course = await db.trainingCourse.findFirst({
      where: { id: courseId, tenantId },
    });
    if (!course) {
      throw new LmsServiceError("Course not found.", 404, "COURSE_NOT_FOUND");
    }

    if (!input || !Array.isArray(input.questions) || input.questions.length === 0) {
      throw new LmsServiceError(
        "Assessment must include at least one question.",
        400,
        "EMPTY_QUESTIONS"
      );
    }

    const maxAttempts = input.maxAttempts ?? 3;
    if (
      typeof maxAttempts !== "number" ||
      !Number.isInteger(maxAttempts) ||
      maxAttempts < 1 ||
      maxAttempts > 20
    ) {
      throw new LmsServiceError(
        "maxAttempts must be an integer between 1 and 20.",
        400,
        "INVALID_MAX_ATTEMPTS"
      );
    }

    let passingScoreOverride: number | null = null;
    if (input.passingScoreOverride !== undefined && input.passingScoreOverride !== null) {
      const parsedOverride = Number(input.passingScoreOverride);
      if (!Number.isFinite(parsedOverride) || parsedOverride < 1 || parsedOverride > 100) {
        throw new LmsServiceError(
          "passingScoreOverride must be a number between 1 and 100.",
          400,
          "INVALID_PASSING_SCORE"
        );
      }
      passingScoreOverride = round2(parsedOverride);
    }

    const seenIds = new Set<string>();
    const normalizedQuestions: CourseAssessmentQuestion[] = input.questions.map((raw, idx) => {
      const id =
        typeof raw?.id === "string" && raw.id.trim().length > 0
          ? raw.id.trim()
          : `q-${idx + 1}`;
      if (seenIds.has(id)) {
        throw new LmsServiceError(
          `Duplicate question id "${id}" in assessment.`,
          400,
          "DUPLICATE_QUESTION_ID"
        );
      }
      seenIds.add(id);

      const prompt = typeof raw?.prompt === "string" ? raw.prompt.trim() : "";
      if (!prompt) {
        throw new LmsServiceError(
          `Question ${idx + 1} prompt is required.`,
          400,
          "INVALID_QUESTION_PROMPT"
        );
      }

      if (!Array.isArray(raw?.options) || raw.options.length < 2) {
        throw new LmsServiceError(
          `Question "${id}" must provide at least 2 answer options.`,
          400,
          "INVALID_QUESTION_OPTIONS"
        );
      }

      const options = raw.options.map((opt) => (typeof opt === "string" ? opt.trim() : ""));
      if (options.some((opt) => opt.length === 0)) {
        throw new LmsServiceError(
          `Question "${id}" contains an empty option.`,
          400,
          "EMPTY_QUESTION_OPTION"
        );
      }

      const correctIndex = raw.correctIndex;
      if (
        typeof correctIndex !== "number" ||
        !Number.isInteger(correctIndex) ||
        correctIndex < 0 ||
        correctIndex >= options.length
      ) {
        throw new LmsServiceError(
          `Question "${id}" has an invalid correctIndex (${String(correctIndex)}). Must be an integer between 0 and ${options.length - 1}.`,
          400,
          "INVALID_CORRECT_INDEX"
        );
      }

      const points = raw.points === undefined ? 1 : Number(raw.points);
      if (!Number.isFinite(points) || points <= 0) {
        throw new LmsServiceError(
          `Question "${id}" points must be a positive number.`,
          400,
          "INVALID_QUESTION_POINTS"
        );
      }

      return {
        id,
        prompt,
        options,
        correctIndex,
        points: round2(points),
      };
    });

    const totalPoints = round2(normalizedQuestions.reduce((acc, q) => acc + q.points, 0));
    const stored: StoredCourseAssessment = {
      courseId,
      ...(typeof input.title === "string" && input.title.trim() ? { title: input.title.trim() } : {}),
      ...(typeof input.instructions === "string" && input.instructions.trim()
        ? { instructions: input.instructions.trim() }
        : {}),
      maxAttempts,
      passingScoreOverride,
      questions: normalizedQuestions,
      totalPoints,
      updatedAt: new Date().toISOString(),
    };

    const key = getAssessmentSettingKey(courseId);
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
        group: LMS_ASSESSMENT_SETTING_GROUP,
        key,
        valueType: "json",
        valueJson: stored as any,
        isSecret: false,
      },
      update: {
        group: LMS_ASSESSMENT_SETTING_GROUP,
        valueType: "json",
        valueJson: stored as any,
      },
    });

    return {
      ...stored,
      passingScore: passingScoreOverride ?? course.passingScore ?? 80,
    };
  }

  /**
   * Fetch course assessment. Strictly strips `correctIndex` unless `includeAnswerKey: true` (admin/instructor only).
   */
  static async getCourseAssessment(
    tenantId: string,
    courseId: string,
    options?: { includeAnswerKey?: boolean }
  ): Promise<CourseAssessmentView> {
    if (!tenantId || !tenantId.trim()) {
      throw new LmsServiceError("Tenant context is required.", 403, "TENANT_REQUIRED");
    }

    const course = await db.trainingCourse.findFirst({
      where: { id: courseId, tenantId },
    });
    if (!course) {
      throw new LmsServiceError("Course not found.", 404, "COURSE_NOT_FOUND");
    }

    const setting = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: LMS_ASSESSMENT_SETTING_GROUP,
        key: getAssessmentSettingKey(courseId),
      },
    });

    const parsed = parseStoredAssessment(setting?.valueJson);
    if (!parsed || parsed.questions.length === 0) {
      return {
        configured: false,
        courseId,
        courseTitle: course.title,
        maxAttempts: 3,
        passingScore: course.passingScore ?? 80,
        passingScoreOverride: null,
        questionCount: 0,
        totalPoints: 0,
        questions: [],
        updatedAt: null,
      };
    }

    const includeAnswerKey = options?.includeAnswerKey === true;
    const questions = includeAnswerKey
      ? parsed.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: [...q.options],
          correctIndex: q.correctIndex,
          points: q.points,
        }))
      : parsed.questions.map(sanitizeLearnerQuestion);

    return {
      configured: true,
      courseId,
      courseTitle: course.title,
      title: parsed.title,
      instructions: parsed.instructions,
      maxAttempts: parsed.maxAttempts,
      passingScore: parsed.passingScoreOverride ?? course.passingScore ?? 80,
      passingScoreOverride: parsed.passingScoreOverride,
      questionCount: questions.length,
      totalPoints: parsed.totalPoints,
      questions,
      updatedAt: parsed.updatedAt,
    };
  }

  /**
   * Grade an exam submission strictly server-side, enforce maxAttempts, update enrollment state,
   * and issue an HMAC-signed verifiable certificate code on pass.
   */
  static async submitExamAttempt(
    tenantId: string,
    enrollmentId: string,
    answers: Record<string, number>,
    options?: { actorUserId?: string; isAdmin?: boolean }
  ): Promise<SubmitExamAttemptResult> {
    if (!tenantId || !tenantId.trim()) {
      throw new LmsServiceError("Tenant context is required.", 403, "TENANT_REQUIRED");
    }
    if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
      throw new LmsServiceError(
        "Exam answers must be provided as an object mapping question IDs to selected option indices.",
        400,
        "INVALID_ANSWERS"
      );
    }

    const enrollment = await db.courseEnrollment.findFirst({
      where: { id: enrollmentId, tenantId },
      include: { course: true, employee: true },
    });
    if (!enrollment) {
      throw new LmsServiceError("Enrollment not found.", 404, "ENROLLMENT_NOT_FOUND");
    }

    if (
      options?.actorUserId &&
      !options?.isAdmin &&
      enrollment.employee?.userId &&
      enrollment.employee.userId !== options.actorUserId
    ) {
      throw new LmsServiceError(
        "Forbidden: You can only submit exam attempts for your own enrollment.",
        403,
        "FORBIDDEN_ENROLLMENT_ACCESS"
      );
    }

    const setting = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: LMS_ASSESSMENT_SETTING_GROUP,
        key: getAssessmentSettingKey(enrollment.courseId),
      },
    });
    const assessment = parseStoredAssessment(setting?.valueJson);
    if (!assessment || assessment.questions.length === 0) {
      throw new LmsServiceError(
        "No assessment is configured for this course.",
        404,
        "ASSESSMENT_NOT_FOUND"
      );
    }

    const existingAttempts: ExamAttemptRecord[] = Array.isArray(enrollment.assessments)
      ? (enrollment.assessments as unknown as ExamAttemptRecord[])
      : [];

    if (existingAttempts.length >= assessment.maxAttempts) {
      throw new LmsServiceError(
        `Maximum exam attempts (${assessment.maxAttempts}) have been exhausted for this course.`,
        429,
        "MAX_ATTEMPTS_EXCEEDED",
        {
          maxAttempts: assessment.maxAttempts,
          attemptsUsed: existingAttempts.length,
        }
      );
    }

    let totalPoints = 0;
    let earnedPoints = 0;
    let correctCount = 0;

    for (const q of assessment.questions) {
      const pts = Number(q.points) > 0 ? Number(q.points) : 1;
      totalPoints += pts;

      const rawChoice = (answers as Record<string, unknown>)[q.id];
      const selectedIndex =
        typeof rawChoice === "number" && Number.isInteger(rawChoice) ? rawChoice : null;

      if (selectedIndex !== null && selectedIndex === q.correctIndex) {
        earnedPoints += pts;
        correctCount += 1;
      }
    }

    totalPoints = round2(totalPoints);
    earnedPoints = round2(earnedPoints);
    const scorePercent = totalPoints > 0 ? round2((earnedPoints / totalPoints) * 100) : 0;
    const passingScore = assessment.passingScoreOverride ?? enrollment.course?.passingScore ?? 80;
    const passed = scorePercent >= passingScore;

    const now = new Date();
    let certificateCode: string | null = null;
    let issuedAt: string | null = null;

    if (passed) {
      if (
        typeof enrollment.certificateId === "string" &&
        CERTIFICATE_CODE_REGEX.test(enrollment.certificateId)
      ) {
        certificateCode = enrollment.certificateId;
        issuedAt = (enrollment.certifiedAt || now).toISOString();
      } else {
        certificateCode = signCertificateCode(tenantId, enrollment.id, enrollment.courseId, now);
        issuedAt = now.toISOString();
      }
    }

    const attemptNumber = existingAttempts.length + 1;
    const attemptRecord: ExamAttemptRecord = {
      attemptNumber,
      submittedAt: now.toISOString(),
      earnedPoints,
      totalPoints,
      correctCount,
      totalQuestions: assessment.questions.length,
      scorePercent,
      passingScore,
      passed,
      certificateCode,
      issuedAt,
    };

    const updatedAttempts = [...existingAttempts, attemptRecord];
    const nextStatus = passed
      ? "completed"
      : enrollment.status === "completed"
        ? "completed"
        : "in_progress";
    const nextProgress = passed ? 100 : enrollment.progressPercent;

    const updated = await db.courseEnrollment.update({
      where: { id: enrollment.id },
      data: {
        progressPercent: nextProgress,
        score: scorePercent,
        isPassed: passed,
        status: nextStatus,
        completionDate: passed ? enrollment.completionDate || now : enrollment.completionDate ?? undefined,
        certifiedAt: passed ? enrollment.certifiedAt || now : enrollment.certifiedAt ?? undefined,
        certificateId: passed ? certificateCode : enrollment.certificateId ?? undefined,
        assessments: updatedAttempts as any,
      },
    });

    return {
      enrollmentId: updated.id,
      courseId: updated.courseId,
      attemptNumber,
      attemptsRemaining: Math.max(0, assessment.maxAttempts - attemptNumber),
      maxAttempts: assessment.maxAttempts,
      earnedPoints,
      totalPoints,
      correctCount,
      totalQuestions: assessment.questions.length,
      scorePercent,
      passingScore,
      passed,
      status: updated.status,
      progressPercent: updated.progressPercent,
      certificateCode,
      issuedAt,
      enrollment: updated,
    };
  }

  /**
   * Cryptographically verify a tenant-scoped HMAC certificate code (`MH-CERT-YYYY-<8hex>-<sig8>`)
   * against both the database enrollment record and constant-time HMAC signature verification.
   */
  static async verifyCertificateCode(
    tenantId: string,
    code: string
  ): Promise<CertificateVerificationResult> {
    const normalizedCode = String(code || "").trim().toUpperCase();

    if (!tenantId || !tenantId.trim()) {
      return {
        valid: false,
        code: normalizedCode,
        reason: "CERTIFICATE_NOT_FOUND",
        message: "Tenant context is required for certificate verification.",
      };
    }

    const match = CERTIFICATE_CODE_REGEX.exec(normalizedCode);
    if (!match) {
      return {
        valid: false,
        code: normalizedCode,
        reason: "INVALID_CODE_FORMAT",
        message: "Certificate code does not match the required MH-CERT-YYYY-XXXXXXXX-SSSSSSSS format.",
      };
    }

    const [, yearStr, token8, providedSig8] = match;
    const year = Number(yearStr);

    const enrollment = await db.courseEnrollment.findFirst({
      where: {
        tenantId,
        certificateId: normalizedCode,
      },
      include: {
        course: true,
        employee: true,
      },
    });

    if (!enrollment) {
      return {
        valid: false,
        code: normalizedCode,
        reason: "CERTIFICATE_NOT_FOUND",
        message: "No matching certificate was found in this workspace.",
      };
    }

    if (enrollment.status !== "completed") {
      return {
        valid: false,
        code: normalizedCode,
        reason: "NOT_COMPLETED",
        message: "Enrollment associated with this certificate is not in completed status.",
      };
    }

    const expectedSig8 = computeCertificateSignature(
      tenantId,
      enrollment.id,
      enrollment.courseId,
      year,
      token8
    );

    const sigValid = timingSafeEqualHex(
      providedSig8.toLowerCase(),
      expectedSig8.toLowerCase()
    );

    if (!sigValid) {
      return {
        valid: false,
        code: normalizedCode,
        reason: "SIGNATURE_MISMATCH",
        message: "Cryptographic HMAC signature verification failed for this certificate code.",
      };
    }

    return {
      valid: true,
      code: normalizedCode,
      enrollmentId: enrollment.id,
      courseId: enrollment.courseId,
      courseTitle: enrollment.course?.title || "Course",
      category: enrollment.course?.category || null,
      recipientName: enrollment.employee
        ? `${enrollment.employee.firstName} ${enrollment.employee.lastName}`.trim()
        : "Learner",
      employeeCode: enrollment.employee?.employeeCode || null,
      score: enrollment.score ?? null,
      issuedAt: (
        enrollment.certifiedAt ||
        enrollment.completionDate ||
        enrollment.updatedAt
      )?.toISOString() ?? null,
      issuer: "MasterHRMS Academy",
    };
  }

  /**
   * Compute unified tenant LMS dashboard telemetry bridging Courses, Enrollments, Exams & Certificates.
   */
  static async getLmsDashboardMetrics(tenantId: string): Promise<LmsDashboardMetrics> {
    if (!tenantId || !tenantId.trim()) {
      throw new LmsServiceError("Tenant context is required.", 403, "TENANT_REQUIRED");
    }

    const [courses, enrollments, assessmentSettings] = await Promise.all([
      db.trainingCourse.findMany({
        where: { tenantId },
        select: { id: true, status: true },
      }),
      db.courseEnrollment.findMany({
        where: { tenantId },
        select: {
          id: true,
          status: true,
          score: true,
          isPassed: true,
          certificateId: true,
          certifiedAt: true,
          assessments: true,
        },
      }),
      db.setting
        .findMany({
          where: {
            scope: "TENANT",
            scopeId: tenantId,
            group: LMS_ASSESSMENT_SETTING_GROUP,
          },
          select: { id: true },
        })
        .catch(() => []),
    ]);

    const totalCourses = courses.length;
    const publishedCourses = courses.filter(
      (c: any) => String(c.status || "").toLowerCase() === "published"
    ).length;

    const totalEnrollments = enrollments.length;
    const completedEnrollments = enrollments.filter(
      (e: any) => String(e.status || "").toLowerCase() === "completed"
    ).length;
    const inProgressEnrollments = enrollments.filter((e: any) => {
      const s = String(e.status || "").toLowerCase();
      return s === "in_progress" || s === "assigned";
    }).length;

    const completionRate =
      totalEnrollments > 0 ? round2((completedEnrollments / totalEnrollments) * 100) : 0;

    const certificatesIssued = enrollments.filter(
      (e: any) =>
        (typeof e.certificateId === "string" && e.certificateId.trim().length > 0) ||
        Boolean(e.certifiedAt)
    ).length;

    const numericScores = enrollments
      .map((e: any) => (typeof e.score === "number" && Number.isFinite(e.score) ? e.score : null))
      .filter((s: number | null): s is number => s !== null);

    const averageScore =
      numericScores.length > 0
        ? round2(numericScores.reduce((sum: number, s: number) => sum + s, 0) / numericScores.length)
        : 0;

    let gradedExamCount = 0;
    let passedExamCount = 0;
    for (const enr of enrollments as any[]) {
      if (typeof enr.isPassed === "boolean") {
        gradedExamCount += 1;
        if (enr.isPassed) passedExamCount += 1;
      } else if (Array.isArray(enr.assessments) && enr.assessments.length > 0) {
        const lastAttempt = enr.assessments[enr.assessments.length - 1];
        if (typeof lastAttempt?.passed === "boolean") {
          gradedExamCount += 1;
          if (lastAttempt.passed) passedExamCount += 1;
        }
      }
    }

    const examPassRate =
      gradedExamCount > 0 ? round2((passedExamCount / gradedExamCount) * 100) : 0;

    return {
      totalCourses,
      publishedCourses,
      totalEnrollments,
      completedEnrollments,
      inProgressEnrollments,
      completionRate,
      examPassRate,
      certificatesIssued,
      averageScore,
      configuredAssessments: Array.isArray(assessmentSettings) ? assessmentSettings.length : 0,
    };
  }
}

export const saveCourseAssessment = LmsService.saveCourseAssessment.bind(LmsService);
export const getCourseAssessment = LmsService.getCourseAssessment.bind(LmsService);
export const submitExamAttempt = LmsService.submitExamAttempt.bind(LmsService);
export const verifyCertificateCode = LmsService.verifyCertificateCode.bind(LmsService);
export const getLmsDashboardMetrics = LmsService.getLmsDashboardMetrics.bind(LmsService);
export const listCourses = LmsService.listCourses.bind(LmsService);
