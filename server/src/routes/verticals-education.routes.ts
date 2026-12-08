import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { CredentialVaultError } from "../services/security/credential-vault.service";
import {
  EducationVerticalError,
  EducationVerticalService,
} from "../services/verticals/education-vertical.service";

export const verticalsEducationRouter = Router();

// Guard every 7B Education Vertical endpoint with JWT auth and strict tenant context isolation
verticalsEducationRouter.use(requireAuth, resolveTenantContext);

function extractCallerContext(req: AuthRequest): {
  tenantId: string | null;
  userId: string | null;
} {
  const tenantId = req.user?.tenantId || req.tenantId || null;
  const userId = req.user?.userId || req.user?.id || null;
  return { tenantId, userId };
}

function handleRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof EducationVerticalError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  if (err instanceof CredentialVaultError) {
    return res.status(400).json({
      error: err.message,
      code: err.code,
    });
  }
  console.error("[VerticalsEducationRoutes Error]:", err);
  return res.status(500).json({
    error: fallbackMessage,
    code: "INTERNAL_ERROR",
  });
}

function missingContext(res: Response) {
  return res.status(403).json({
    error: "Forbidden: Valid authenticated tenant context required.",
    code: "MISSING_CONTEXT",
  });
}

// ─── Overview ────────────────────────────────────────────────────────────────

/**
 * GET /api/verticals/education/overview
 */
verticalsEducationRouter.get("/overview", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const overview = await EducationVerticalService.getOverview(tenantId);
    return res.status(200).json(overview);
  } catch (err) {
    return handleRouteError(res, err, "Failed to load Education vertical overview.");
  }
});

// ─── Classes & Cohort Promotion ──────────────────────────────────────────────

/**
 * GET /api/verticals/education/classes
 */
verticalsEducationRouter.get("/classes", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const classes = await EducationVerticalService.listClassRooms(tenantId);
    return res.status(200).json({ classes, total: classes.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list classrooms.");
  }
});

/**
 * POST /api/verticals/education/classes
 */
verticalsEducationRouter.post("/classes", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const created = await EducationVerticalService.createClassRoom(
      tenantId,
      req.body || {},
      userId
    );
    return res.status(201).json(created);
  } catch (err) {
    return handleRouteError(res, err, "Failed to create classroom.");
  }
});

/**
 * POST /api/verticals/education/classes/promote
 */
verticalsEducationRouter.post("/classes/promote", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const result = await EducationVerticalService.promoteAcademicCohort(
      tenantId,
      req.body || {},
      userId
    );
    return res.status(200).json(result);
  } catch (err) {
    return handleRouteError(res, err, "Failed to promote academic cohort.");
  }
});

// ─── HRMS-Bound Faculty ──────────────────────────────────────────────────────

/**
 * GET /api/verticals/education/faculty
 */
verticalsEducationRouter.get("/faculty", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const faculty = await EducationVerticalService.listFaculty(tenantId);
    return res.status(200).json({ faculty, total: faculty.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list faculty.");
  }
});

/**
 * POST /api/verticals/education/faculty
 */
verticalsEducationRouter.post("/faculty", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const faculty = await EducationVerticalService.registerFaculty(
      tenantId,
      req.body || {},
      userId
    );
    return res.status(201).json(faculty);
  } catch (err) {
    return handleRouteError(res, err, "Failed to register faculty member.");
  }
});

// ─── Admissions, Students & Alumni ───────────────────────────────────────────

/**
 * GET /api/verticals/education/admissions
 */
verticalsEducationRouter.get("/admissions", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const branchName = typeof req.query.branchName === "string" ? req.query.branchName : undefined;
    const admissions = await EducationVerticalService.listAdmissions(tenantId, {
      status,
      branchName,
    });
    return res.status(200).json({ admissions, total: admissions.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list admissions.");
  }
});

/**
 * POST /api/verticals/education/admissions
 */
verticalsEducationRouter.post("/admissions", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const admission = await EducationVerticalService.submitAdmission(
      tenantId,
      req.body || {},
      userId
    );
    return res.status(201).json(admission);
  } catch (err) {
    return handleRouteError(res, err, "Failed to submit student admission.");
  }
});

/**
 * POST /api/verticals/education/admissions/:id/enroll
 */
verticalsEducationRouter.post(
  "/admissions/:id/enroll",
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, userId } = extractCallerContext(req);
      if (!tenantId) return missingContext(res);

      const enrolled = await EducationVerticalService.approveAndEnrollAdmission(
        tenantId,
        req.params.id,
        userId
      );
      return res.status(200).json(enrolled);
    } catch (err) {
      return handleRouteError(res, err, "Failed to approve and enroll student admission.");
    }
  }
);

/**
 * GET /api/verticals/education/students
 */
verticalsEducationRouter.get("/students", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const classId = typeof req.query.classId === "string" ? req.query.classId : undefined;
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const students = await EducationVerticalService.listStudents(tenantId, { classId, status });
    return res.status(200).json({ students, total: students.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list students.");
  }
});

/**
 * GET /api/verticals/education/students/:id/health-notes
 */
verticalsEducationRouter.get(
  "/students/:id/health-notes",
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId } = extractCallerContext(req);
      if (!tenantId) return missingContext(res);

      const decrypted = await EducationVerticalService.getStudentHealthNotes(
        tenantId,
        req.params.id
      );
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      return res.status(200).json(decrypted);
    } catch (err) {
      return handleRouteError(res, err, "Failed to decrypt student health notes.");
    }
  }
);

/**
 * GET /api/verticals/education/alumni
 */
verticalsEducationRouter.get("/alumni", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const alumni = await EducationVerticalService.listAlumni(tenantId);
    return res.status(200).json({ alumni, total: alumni.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list alumni registry.");
  }
});

// ─── Clash-Free Timetable & Teacher Workload ─────────────────────────────────

/**
 * GET /api/verticals/education/timetable
 */
verticalsEducationRouter.get("/timetable", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const classId = typeof req.query.classId === "string" ? req.query.classId : undefined;
    const teacherEmployeeId =
      typeof req.query.teacherEmployeeId === "string" ? req.query.teacherEmployeeId : undefined;
    const roomNumber = typeof req.query.roomNumber === "string" ? req.query.roomNumber : undefined;

    let dayOfWeek: number | undefined;
    if (typeof req.query.dayOfWeek === "string" && req.query.dayOfWeek.trim().length > 0) {
      const parsed = Number(req.query.dayOfWeek);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 6) {
        return res.status(400).json({
          error: "dayOfWeek filter must be an integer between 1 (Monday) and 6 (Saturday).",
          code: "INVALID_DAY_OF_WEEK",
        });
      }
      dayOfWeek = parsed;
    }

    const periods = await EducationVerticalService.listTimetable(tenantId, {
      classId,
      teacherEmployeeId,
      roomNumber,
      dayOfWeek,
    });
    return res.status(200).json({ periods, total: periods.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to load class timetable.");
  }
});

/**
 * POST /api/verticals/education/timetable/periods
 */
verticalsEducationRouter.post("/timetable/periods", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const period = await EducationVerticalService.schedulePeriod(
      tenantId,
      req.body || {},
      userId
    );
    return res.status(201).json(period);
  } catch (err) {
    return handleRouteError(res, err, "Failed to schedule timetable period.");
  }
});

/**
 * GET /api/verticals/education/timetable/teacher/:employeeId
 */
verticalsEducationRouter.get(
  "/timetable/teacher/:employeeId",
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId } = extractCallerContext(req);
      if (!tenantId) return missingContext(res);

      const workload = await EducationVerticalService.getTeacherWorkload(
        tenantId,
        req.params.employeeId
      );
      return res.status(200).json(workload);
    } catch (err) {
      return handleRouteError(res, err, "Failed to compute teacher weekly workload.");
    }
  }
);

// ─── Exams & Report Cards ────────────────────────────────────────────────────

/**
 * GET /api/verticals/education/exams/scores
 */
verticalsEducationRouter.get("/exams/scores", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const studentId = typeof req.query.studentId === "string" ? req.query.studentId : undefined;
    const termName =
      typeof req.query.termName === "string"
        ? req.query.termName
        : typeof req.query.term === "string"
          ? req.query.term
          : undefined;
    const scores = await EducationVerticalService.listExamScores(tenantId, {
      studentId,
      termName,
    });
    return res.status(200).json({ scores, total: scores.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list exam scores.");
  }
});

/**
 * POST /api/verticals/education/exams/scores
 */
verticalsEducationRouter.post("/exams/scores", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const scoreRecord = await EducationVerticalService.recordExamScore(
      tenantId,
      req.body || {},
      userId
    );
    return res.status(201).json(scoreRecord);
  } catch (err) {
    return handleRouteError(res, err, "Failed to record exam score.");
  }
});

/**
 * GET /api/verticals/education/students/:id/report-card?termName=Fall%202026
 */
verticalsEducationRouter.get(
  "/students/:id/report-card",
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId } = extractCallerContext(req);
      if (!tenantId) return missingContext(res);

      const rawTerm =
        typeof req.query.termName === "string"
          ? req.query.termName
          : typeof req.query.term === "string"
            ? req.query.term
            : "";

      if (!rawTerm.trim()) {
        return res.status(400).json({
          error: "Query parameter 'termName' is required.",
          code: "INVALID_INPUT",
        });
      }

      const reportCard = await EducationVerticalService.generateReportCard(
        tenantId,
        req.params.id,
        rawTerm
      );
      return res.status(200).json(reportCard);
    } catch (err) {
      return handleRouteError(res, err, "Failed to generate student report card.");
    }
  }
);

// ─── Scholarships & Net Tuition Calculator ───────────────────────────────────

/**
 * GET /api/verticals/education/scholarships
 */
verticalsEducationRouter.get("/scholarships", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const studentId = typeof req.query.studentId === "string" ? req.query.studentId : undefined;
    const academicYear =
      typeof req.query.academicYear === "string" ? req.query.academicYear : undefined;

    const scholarships = await EducationVerticalService.listScholarships(tenantId, {
      studentId,
      academicYear,
    });
    return res.status(200).json({ scholarships, total: scholarships.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list scholarships.");
  }
});

/**
 * POST /api/verticals/education/scholarships
 */
verticalsEducationRouter.post("/scholarships", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const scholarship = await EducationVerticalService.grantScholarship(
      tenantId,
      req.body || {},
      userId
    );
    return res.status(201).json(scholarship);
  } catch (err) {
    return handleRouteError(res, err, "Failed to grant scholarship.");
  }
});

/**
 * POST /api/verticals/education/fees/calculate
 */
verticalsEducationRouter.post("/fees/calculate", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const calculation = await EducationVerticalService.calculateNetTuition(
      tenantId,
      req.body || {}
    );
    return res.status(200).json(calculation);
  } catch (err) {
    return handleRouteError(res, err, "Failed to calculate net tuition.");
  }
});

// ─── Campus Library Circulation ──────────────────────────────────────────────

/**
 * GET /api/verticals/education/library/books
 */
verticalsEducationRouter.get("/library/books", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const books = await EducationVerticalService.listLibraryBooks(tenantId);
    return res.status(200).json({ books, total: books.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list library books.");
  }
});

/**
 * POST /api/verticals/education/library/books
 */
verticalsEducationRouter.post("/library/books", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const book = await EducationVerticalService.addLibraryBook(tenantId, req.body || {}, userId);
    return res.status(201).json(book);
  } catch (err) {
    return handleRouteError(res, err, "Failed to add library book.");
  }
});

/**
 * GET /api/verticals/education/library/loans
 */
verticalsEducationRouter.get("/library/loans", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const borrowerId =
      typeof req.query.borrowerId === "string" ? req.query.borrowerId : undefined;
    const bookId = typeof req.query.bookId === "string" ? req.query.bookId : undefined;

    const loans = await EducationVerticalService.listLibraryLoans(tenantId, {
      status,
      borrowerId,
      bookId,
    });
    return res.status(200).json({ loans, total: loans.length });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list library loans.");
  }
});

/**
 * POST /api/verticals/education/library/checkout
 */
verticalsEducationRouter.post("/library/checkout", async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, userId } = extractCallerContext(req);
    if (!tenantId) return missingContext(res);

    const loan = await EducationVerticalService.checkoutBook(tenantId, req.body || {}, userId);
    return res.status(201).json(loan);
  } catch (err) {
    return handleRouteError(res, err, "Failed to check out library book.");
  }
});

/**
 * POST /api/verticals/education/library/loans/:id/return
 */
verticalsEducationRouter.post(
  "/library/loans/:id/return",
  async (req: AuthRequest, res: Response) => {
    try {
      const { tenantId, userId } = extractCallerContext(req);
      if (!tenantId) return missingContext(res);

      const returned = await EducationVerticalService.returnBook(
        tenantId,
        req.params.id,
        req.body || {},
        userId
      );
      return res.status(200).json(returned);
    } catch (err) {
      return handleRouteError(res, err, "Failed to process library book return.");
    }
  }
);
