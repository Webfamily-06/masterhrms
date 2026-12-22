import { apiRequest } from './api';

// ============================================================================
// 1. HR SUPER AGENT COPILOT (/api/v1/figma-suite/copilot/*)
// ============================================================================

export type CopilotChannel = 'web' | 'mobile' | 'whatsapp' | 'slack' | 'teams';

export type CopilotIntent =
  | 'check_leave_balance'
  | 'apply_leave'
  | 'view_payslip'
  | 'raise_ticket'
  | 'pending_approvals'
  | 'team_attendance_today'
  | 'policy_help';

export interface CopilotActionReceipt {
  id: string;
  tenantId?: string;
  channel: CopilotChannel;
  intent: CopilotIntent;
  actorUserId?: string;
  actorEmployeeId?: string | null;
  actorEmail?: string;
  actorName?: string;
  summary: string;
  entityType: 'LeaveRequest' | 'HelpdeskTicket' | string;
  entityId: string;
  status: 'executed' | 'undone';
  createdAt: string;
  reversibleUntil: string;
  undoneAt?: string | null;
  undoneBy?: string | null;
  undoReason?: string | null;
}

export interface CopilotLeaveBalanceItem {
  leaveTypeId: string;
  leaveTypeName: string;
  code?: string | null;
  allocated: number;
  used: number;
  pending: number;
  remaining: number;
}

export interface CopilotPreviewCard {
  action: 'apply_leave' | 'raise_ticket' | string;
  // Leave preview fields
  leaveTypeId?: string;
  leaveTypeName?: string;
  startDate?: string;
  endDate?: string;
  days?: number;
  halfDay?: boolean;
  halfDaySession?: string | null;
  reason?: string;
  availableBalance?: number | null;
  projectedBalanceAfter?: number | null;
  isValid?: boolean;
  warnings?: string[];
  // Ticket preview fields
  category?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent' | string;
  subject?: string;
  description?: string;
  reversibleWindowDays?: number;
}

export interface CopilotPayslipSummary {
  id: string;
  periodMonth: number;
  periodYear: number;
  grossSalary: number;
  deductions: number;
  netSalary: number;
  status?: string;
  downloadPdfUrl?: string;
  pdfDownloadUrl?: string;
}

export interface CopilotQueryInput {
  message: string;
  mode?: 'preview' | 'execute';
  channel?: CopilotChannel;
  referenceDate?: string;
  overrides?: Record<string, unknown>;
}

export interface CopilotQueryResponse {
  ok: boolean;
  channel: CopilotChannel;
  mode: 'read' | 'preview' | 'execute';
  intent: CopilotIntent;
  confidence?: number;
  requiresConfirmation: boolean;
  reply: string;
  preview?: CopilotPreviewCard;
  receipt?: CopilotActionReceipt;
  data?: {
    year?: number;
    totalRemaining?: number;
    balances?: CopilotLeaveBalanceItem[];
    payslip?: CopilotPayslipSummary | null;
    leaveRequest?: Record<string, unknown>;
    ticket?: Record<string, unknown>;
    totalPending?: number;
    pendingLeaves?: number;
    items?: Array<Record<string, unknown>>;
    presentCount?: number;
    totalEmployees?: number;
    citations?: Array<{ title: string; type?: string; snippet?: string }>;
    [key: string]: unknown;
  };
}

export interface CopilotUndoResponse {
  ok?: boolean;
  receipt?: CopilotActionReceipt;
  message?: string;
  reply?: string;
}

// ============================================================================
// 2. MOBILE FBP & MULTI-BANK PAYCHECK SPLITS (/api/v1/me/payroll/phase3/*)
// ============================================================================

export interface FbpComponentBalance {
  code: string;
  name: string;
  annualCap: number;
  taxExemptCeiling: number;
  requiresReceipt: boolean;
  enabled: boolean;
  description: string;
  declaredAnnual: number;
  declaredMonthly: number;
  approvedClaimed: number;
  pendingClaimed: number;
  remainingBalance: number;
}

export interface FbpClaimRecord {
  id: string;
  financialYear: string;
  componentCode: string;
  componentName: string;
  claimMonth: number;
  claimYear: number;
  amount: number;
  approvedAmount: number | null;
  billNumber: string;
  billDate: string;
  receiptUrl: string | null;
  notes: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes: string | null;
  createdAt: string;
}

export interface EmployeeFbpDashboard {
  financialYear: string;
  config: {
    enabled: boolean;
    financialYear: string;
    envelopePctOfCtc: number;
    minAnnualEnvelope: number;
    maxAnnualEnvelope: number;
    declarationWindowOpen: boolean;
  };
  envelope: {
    annualEnvelope: number;
    totalDeclared: number;
    remainingUnallocated: number;
    totalTaxExemptAnnual: number;
    monthlyTaxExemptEstimate: number;
    totalClaimedApproved: number;
    totalClaimedPending: number;
    remainingClaimable: number;
  };
  declaration: {
    financialYear: string;
    annualEnvelope: number;
    totalDeclared: number;
    remainingUnallocated: number;
    updatedAt: string;
  } | null;
  componentBalances: FbpComponentBalance[];
  claims: FbpClaimRecord[];
}

export interface SubmitFbpClaimInput {
  financialYear?: string;
  componentCode: string;
  amount: number;
  claimMonth?: number;
  claimYear?: number;
  billNumber?: string;
  billDate?: string;
  receiptUrl?: string;
  notes?: string;
}

export interface BankSplitAccountInput {
  id?: string;
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  splitType: 'percentage' | 'fixed';
  value: number;
  isPrimary: boolean;
}

export interface PublicBankSplitAccount {
  id: string;
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  accountNumberMasked: string;
  ifsc: string;
  splitType: 'percentage' | 'fixed';
  value: number;
  isPrimary: boolean;
}

export interface PaycheckSplitPayoutLine extends PublicBankSplitAccount {
  payoutAmount: number;
  effectiveSharePct: number;
}

export interface PaycheckSplitPreviewResult {
  netPay: number;
  totalAllocated: number;
  unallocatedRemainder: number;
  shortfall: boolean;
  payouts: PaycheckSplitPayoutLine[];
}

export interface EmployeeBankSplitsResponse {
  employeeId: string;
  employeeCode?: string;
  employeeName?: string;
  maxAccounts: number;
  splits: PublicBankSplitAccount[];
  latestNetPay: number;
  preview: PaycheckSplitPreviewResult;
}

// ============================================================================
// 3. 1:1 COACHING NOTES (/api/me/performance/one-on-ones)
//    Reportee privacy contract: `managerPrivateNotes` is never modeled or shown!
// ============================================================================

export interface OneOnOnePersonRef {
  id: string;
  name: string;
  position?: string | null;
  employeeCode?: string | null;
}

export interface OneOnOneSeries {
  id: string;
  title: string;
  managerId: string;
  employeeId: string;
  cadence: 'weekly' | 'biweekly' | 'monthly' | 'adhoc';
  dayOfWeek?: string | null;
  defaultTime?: string | null;
  status: 'active' | 'paused' | 'archived';
  manager?: OneOnOnePersonRef | null;
  employee?: OneOnOnePersonRef | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface OneOnOneAgendaItem {
  id: string;
  text: string;
  addedBy: 'manager' | 'employee' | 'hr';
  addedByName: string;
  completed: boolean;
  createdAt: string;
}

export interface OneOnOneActionItem {
  id: string;
  text: string;
  owner: 'manager' | 'employee';
  dueDate?: string | null;
  completed: boolean;
  carriedForwardFromSessionId?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface OneOnOneSessionView {
  id: string;
  seriesId?: string | null;
  title: string;
  managerId: string;
  employeeId: string;
  manager?: OneOnOnePersonRef | null;
  employee?: OneOnOnePersonRef | null;
  scheduledAt: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  sharedNotes: string;
  agendaItems: OneOnOneAgendaItem[];
  actionItems: OneOnOneActionItem[];
  carriedForwardCount: number;
  moodRating?: number | null;
  viewerRole?: 'manager' | 'hr_admin' | 'reportee';
  createdAt?: string;
  updatedAt?: string;
}

export interface OneOnOneOverviewResponse {
  series: OneOnOneSeries[];
  sessions: OneOnOneSessionView[];
  count: number;
}

// ============================================================================
// 4. CORPORATE LMS LEARNING PLANS, SCORM & QUIZZES (/api/me/training/lms/*)
// ============================================================================

export type LmsLessonType = 'video' | 'article' | 'scorm_package' | 'quiz';

export interface LmsCertificate {
  id: string;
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

export interface LearnerLmsLesson {
  id: string;
  orderIndex: number;
  title: string;
  type: LmsLessonType;
  durationMinutes: number;
  isRequired: boolean;
  videoUrl?: string | null;
  articleContent?: string | null;
  completed: boolean;
  scorm?: {
    version: '1.2' | '2004';
    packageUrl: string;
    launchUrl?: string;
    manifestTitle?: string;
    masteryScore: number;
  } | null;
  scormStatus?: string;
  score?: number | null;
  quiz?: {
    passingScore: number;
    maxAttempts: number;
    timeLimitMinutes?: number | null;
    questionCount?: number;
  } | null;
  passed?: boolean;
  attemptsUsed?: number;
  bestScore?: number | null;
}

export interface LearnerLmsCourse {
  id: string;
  title: string;
  code: string;
  category: string;
  description?: string | null;
  instructor: string;
  passingScore: number;
  estimatedMinutes: number;
  isMandatory: boolean;
  skillTags: string[];
  status: string;
  dueDate: string | null;
  isAssigned: boolean;
  progressPercent: number;
  completedLessonsCount: number;
  totalLessonsCount: number;
  courseCompleted: boolean;
  certificate: LmsCertificate | null;
  lessons: LearnerLmsLesson[];
}

export interface LearnerLearningPlanCourse {
  courseId: string;
  title: string;
  code: string;
  dueDayOffset: number;
  dueDate: string | null;
  isMandatory: boolean;
  isOverdue: boolean;
  progressPercent: number;
  courseCompleted: boolean;
  certificate: LmsCertificate | null;
}

export interface LearnerLearningPlan {
  assignmentId: string;
  planId: string;
  title: string;
  description?: string | null;
  triggerType: string;
  matchedReason: string;
  assignedAt: string;
  completedCoursesCount: number;
  totalCoursesCount: number;
  overallProgressPercent: number;
  courses: LearnerLearningPlanCourse[];
}

export interface LmsQuizQuestionView {
  id: string;
  prompt: string;
  options: string[];
  points: number;
}

export interface LmsQuizStartResponse {
  sessionId: string;
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  passingScore: number;
  attemptNumber: number;
  maxAttempts: number;
  remainingAttempts: number | null;
  timeLimitMinutes: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  questions: LmsQuizQuestionView[];
}

export interface LmsQuizBreakdownItem {
  questionId: string;
  prompt: string;
  selectedOptionIndex: number | null;
  isCorrect: boolean;
  pointsEarned: number;
  pointsPossible: number;
  explanation?: string;
}

export interface LmsQuizSubmitResponse {
  passed: boolean;
  scorePercent: number;
  passingScore: number;
  correctCount: number;
  totalQuestions: number;
  remainingAttempts: number | null;
  breakdown: LmsQuizBreakdownItem[];
  progressPercent?: number;
  courseCompleted?: boolean;
  certificate?: LmsCertificate | null;
}

export interface ScormCmiStateResponse {
  version?: '1.2' | '2004';
  lessonStatus?: string;
  completionStatus?: string;
  successStatus?: string;
  scoreRaw?: number | null;
  scoreScaled?: number | null;
  completed?: boolean;
  passed?: boolean;
  sessionCount?: number;
  updatedAt?: string;
  cmi?: Record<string, string>;
}

// ============================================================================
// 5. READ-ONLY ALUMNI PORTAL (/api/me/lifecycle/alumni/*)
// ============================================================================

export type AlumniDocumentType =
  | 'FORM_16'
  | 'RELIEVING_LETTER'
  | 'EXPERIENCE_LETTER'
  | 'FNF_STATEMENT'
  | 'TAX_PACK';

export interface AlumniHistoricalPayslip {
  id: string;
  periodMonth: number;
  periodYear: number;
  grossSalary: number;
  deductions: number;
  netSalary: number;
  status: string;
  isPublished: boolean;
  publishedAt?: string | null;
  pdfUrl?: string | null;
  downloadPdfUrl: string;
}

export interface AlumniPostFnfAdjustment {
  id: string;
  type: string;
  title: string;
  description?: string | null;
  amount: number;
  taxTreatment: string;
  taxAmount: number;
  signedGrossImpact: number;
  signedNetImpact: number;
  status: string;
  effectiveDate?: string | null;
  payoutReference?: string | null;
  paidAt?: string | null;
}

export interface AlumniOverviewResponse {
  accessMode: 'READ_ONLY' | string;
  isAlumni: boolean;
  readOnlyNotice: string;
  profile: {
    id: string;
    employeeCode?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    fullName: string;
    email: string;
    position?: string | null;
    departmentName?: string | null;
    designationName?: string | null;
    branchName?: string | null;
    joinedAt?: string | null;
    status: string;
    maskedPan?: string | null;
    uan?: string | null;
  };
  exitSummary: {
    id: string;
    exitCode?: string | null;
    exitType?: string | null;
    status: string;
    resignationDate?: string | null;
    lastWorkingDay?: string | null;
    fnfSettlementStatus?: string | null;
    fnfSettlementAmount: number;
    fnfSettledAt?: string | null;
    relievingLetterCode?: string | null;
  } | null;
  historicalPayslips: AlumniHistoricalPayslip[];
  taxAndForm16: {
    declarations: Array<{
      id: string;
      financialYear: string;
      taxRegime: string;
      totalDeductionClaimed: number;
      totalDeductionApproved: number;
      status: string;
      verifiedAt?: string | null;
    }>;
    statutoryDownloads: Array<{
      id?: string;
      financialYear: string;
      formType: string;
      title: string;
      downloadUrl: string;
    }>;
  };
  fnfAndPostAdjustments: {
    fnfSettlement: {
      id: string;
      exitId: string;
      lastWorkingDay?: string | null;
      serviceMonths: number;
      proratedSalary: number;
      leaveEncashment: number;
      gratuityAmount: number;
      bonusOrReimbursement: number;
      noticeBuyoutAmount: number;
      loanRecovery: number;
      advanceRecovery: number;
      taxDeduction: number;
      totalPaid: number;
      totalDeducted: number;
      netPayable: number;
      status: string;
      payoutDate?: string | null;
      isClosed: boolean;
    } | null;
    postFnfAdjustments: AlumniPostFnfAdjustment[];
    summary?: {
      totalCount?: number;
      totalSignedNetImpact?: number;
      paidNetImpact?: number;
      pendingNetImpact?: number;
    };
  };
  letters: Array<{
    id: string;
    letterType: string;
    title: string;
    contentHtml?: string | null;
    issuedAt?: string | null;
  }>;
  documentRequests: Array<{
    id: string;
    letterType: string;
    purpose: string;
    status: string;
    issuedAt?: string | null;
    createdAt?: string | null;
    financialYear?: string | null;
    deliveryEmail?: string | null;
  }>;
}

export interface AlumniTaxPackRequestInput {
  documentType: AlumniDocumentType;
  financialYear?: string;
  deliveryEmail?: string;
  purpose?: string;
}

// ============================================================================
// PHASE 3 API CLIENT
// ============================================================================

export const phase3Service = {
  // ── HR Super Agent Copilot ───────────────────────────────────────────────
  queryCopilot(payload: CopilotQueryInput): Promise<CopilotQueryResponse> {
    return apiRequest<CopilotQueryResponse>('/api/v1/figma-suite/copilot/query', {
      method: 'POST',
      body: {
        message: payload.message,
        mode: payload.mode ?? 'preview',
        channel: payload.channel ?? 'mobile',
        ...(payload.referenceDate ? { referenceDate: payload.referenceDate } : {}),
        ...(payload.overrides ? { overrides: payload.overrides } : {}),
      },
    });
  },

  listCopilotActions(params?: {
    channel?: string;
    status?: string;
    intent?: string;
  }): Promise<{ actions: CopilotActionReceipt[]; count: number }> {
    const qs = new URLSearchParams();
    if (params?.channel) qs.set('channel', params.channel);
    if (params?.status) qs.set('status', params.status);
    if (params?.intent) qs.set('intent', params.intent);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ actions: CopilotActionReceipt[]; count: number }>(
      `/api/v1/figma-suite/copilot/actions${suffix}`
    );
  },

  undoCopilotAction(actionId: string, reason?: string): Promise<CopilotUndoResponse> {
    return apiRequest<CopilotUndoResponse>(
      `/api/v1/figma-suite/copilot/actions/${encodeURIComponent(actionId)}/undo`,
      {
        method: 'POST',
        body: { reason: reason || 'Undone from mobile Copilot history' },
      }
    );
  },

  // ── Mobile FBP & Multi-Bank Paycheck Splits ──────────────────────────────
  getFbpDashboard(financialYear?: string): Promise<EmployeeFbpDashboard> {
    const suffix = financialYear
      ? `?financialYear=${encodeURIComponent(financialYear)}`
      : '';
    return apiRequest<EmployeeFbpDashboard>(`/api/v1/me/payroll/phase3/fbp${suffix}`);
  },

  saveFbpDeclaration(payload: {
    financialYear?: string;
    allocations: Array<{ componentCode: string; annualAmount: number }>;
  }): Promise<EmployeeFbpDashboard> {
    return apiRequest<EmployeeFbpDashboard>('/api/v1/me/payroll/phase3/fbp/declaration', {
      method: 'PUT',
      body: payload,
    });
  },

  submitFbpClaim(
    payload: SubmitFbpClaimInput
  ): Promise<{ claim: FbpClaimRecord; dashboard?: EmployeeFbpDashboard }> {
    return apiRequest<{ claim: FbpClaimRecord; dashboard?: EmployeeFbpDashboard }>(
      '/api/v1/me/payroll/phase3/fbp/claims',
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  getBankSplits(): Promise<EmployeeBankSplitsResponse> {
    return apiRequest<EmployeeBankSplitsResponse>('/api/v1/me/payroll/phase3/bank-splits');
  },

  saveBankSplits(splits: BankSplitAccountInput[]): Promise<EmployeeBankSplitsResponse> {
    return apiRequest<EmployeeBankSplitsResponse>('/api/v1/me/payroll/phase3/bank-splits', {
      method: 'PUT',
      body: { splits },
    });
  },

  previewBankSplits(
    netPay: number,
    splits: BankSplitAccountInput[]
  ): Promise<{ preview: PaycheckSplitPreviewResult }> {
    return apiRequest<{ preview: PaycheckSplitPreviewResult }>(
      '/api/v1/me/payroll/phase3/bank-splits/preview',
      {
        method: 'POST',
        body: { netPay, splits },
      }
    );
  },

  // ── 1:1 Coaching Notes (Reportee Safe) ───────────────────────────────────
  getOneOnOneOverview(params?: {
    seriesId?: string;
    status?: string;
  }): Promise<OneOnOneOverviewResponse> {
    const qs = new URLSearchParams();
    if (params?.seriesId) qs.set('seriesId', params.seriesId);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<OneOnOneOverviewResponse>(`/api/me/performance/one-on-ones${suffix}`);
  },

  addOneOnOneAgendaItem(sessionId: string, text: string): Promise<{ session: OneOnOneSessionView }> {
    return apiRequest<{ session: OneOnOneSessionView }>(
      `/api/me/performance/one-on-ones/sessions/${encodeURIComponent(sessionId)}/agenda`,
      {
        method: 'POST',
        body: { text },
      }
    );
  },

  updateOneOnOneAgendaItem(
    sessionId: string,
    itemId: string,
    patch: { completed?: boolean; text?: string }
  ): Promise<{ session: OneOnOneSessionView }> {
    return apiRequest<{ session: OneOnOneSessionView }>(
      `/api/me/performance/one-on-ones/sessions/${encodeURIComponent(sessionId)}/agenda/${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        body: patch,
      }
    );
  },

  addOneOnOneActionItem(
    sessionId: string,
    payload: { text: string; owner?: 'manager' | 'employee'; dueDate?: string }
  ): Promise<{ session: OneOnOneSessionView }> {
    return apiRequest<{ session: OneOnOneSessionView }>(
      `/api/me/performance/one-on-ones/sessions/${encodeURIComponent(sessionId)}/actions`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  updateOneOnOneActionItem(
    sessionId: string,
    actionId: string,
    patch: { completed?: boolean; text?: string; dueDate?: string }
  ): Promise<{ session: OneOnOneSessionView }> {
    return apiRequest<{ session: OneOnOneSessionView }>(
      `/api/me/performance/one-on-ones/sessions/${encodeURIComponent(sessionId)}/actions/${encodeURIComponent(actionId)}`,
      {
        method: 'PATCH',
        body: patch,
      }
    );
  },

  // ── Corporate LMS Learning Plans, Courses, SCORM & Quizzes ───────────────
  getLearnerLearningPlans(): Promise<LearnerLearningPlan[]> {
    return apiRequest<LearnerLearningPlan[]>('/api/me/training/lms/learning-plans');
  },

  getLearnerCourses(): Promise<LearnerLmsCourse[]> {
    return apiRequest<LearnerLmsCourse[]>('/api/me/training/lms/courses');
  },

  getLearnerCertificates(): Promise<LmsCertificate[]> {
    return apiRequest<LmsCertificate[]>('/api/me/training/lms/certificates');
  },

  completeLmsLesson(
    courseId: string,
    lessonId: string
  ): Promise<{ progressPercent?: number; courseCompleted?: boolean; certificate?: LmsCertificate | null }> {
    return apiRequest(
      `/api/me/training/lms/lessons/${encodeURIComponent(courseId)}/${encodeURIComponent(lessonId)}/complete`,
      { method: 'POST', body: {} }
    );
  },

  getScormCmi(courseId: string, lessonId: string): Promise<ScormCmiStateResponse> {
    return apiRequest<ScormCmiStateResponse>(
      `/api/me/training/lms/scorm/${encodeURIComponent(courseId)}/${encodeURIComponent(lessonId)}/cmi`
    );
  },

  saveScormCmi(
    courseId: string,
    lessonId: string,
    payload: Record<string, unknown>
  ): Promise<ScormCmiStateResponse> {
    return apiRequest<ScormCmiStateResponse>(
      `/api/me/training/lms/scorm/${encodeURIComponent(courseId)}/${encodeURIComponent(lessonId)}/cmi`,
      { method: 'POST', body: payload }
    );
  },

  startLmsQuiz(courseId: string, lessonId: string): Promise<LmsQuizStartResponse> {
    return apiRequest<LmsQuizStartResponse>(
      `/api/me/training/lms/quizzes/${encodeURIComponent(courseId)}/${encodeURIComponent(lessonId)}/start`
    );
  },

  submitLmsQuiz(
    courseId: string,
    lessonId: string,
    payload: { sessionId?: string | null; answers: Record<string, number> }
  ): Promise<LmsQuizSubmitResponse> {
    return apiRequest<LmsQuizSubmitResponse>(
      `/api/me/training/lms/quizzes/${encodeURIComponent(courseId)}/${encodeURIComponent(lessonId)}/submit`,
      { method: 'POST', body: payload }
    );
  },

  // ── Read-Only Alumni Portal ──────────────────────────────────────────────
  getAlumniOverview(): Promise<AlumniOverviewResponse> {
    return apiRequest<AlumniOverviewResponse>('/api/me/lifecycle/alumni/overview');
  },

  requestAlumniTaxPack(payload: AlumniTaxPackRequestInput): Promise<{
    request?: { id: string; letterType: string; status: string; purpose: string };
    message?: string;
  }> {
    return apiRequest('/api/me/lifecycle/alumni/tax-pack-request', {
      method: 'POST',
      body: payload,
    });
  },
};
