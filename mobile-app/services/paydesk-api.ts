import { apiRequest, unwrapData } from '@/services/api';

const SUITE = '/api/v1/payroll/suite';
const HR_BASE = '/api/v1/hr';

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return pairs.length > 0 ? `?${pairs.join('&')}` : '';
}

function unwrapArray<T = Record<string, unknown>>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === 'object') {
    const record = res as Record<string, unknown>;
    if (Array.isArray(record.data)) return record.data as T[];
    if (Array.isArray(record.items)) return record.items as T[];
    if (record.data && typeof record.data === 'object') {
      const nested = record.data as Record<string, unknown>;
      if (Array.isArray(nested.items)) return nested.items as T[];
      if (Array.isArray(nested.rows)) return nested.rows as T[];
    }
  }
  return [];
}

function unwrapRecord<T extends Record<string, unknown> = Record<string, unknown>>(res: unknown): T {
  return unwrapData<T>(res, {} as T);
}

/* -------------------------------------------------------------------------- */
/* Shared Paydesk Domain Types                                                */
/* -------------------------------------------------------------------------- */

export interface GlobalSearchPerson {
  id: string;
  name: string;
  code?: string | null;
  role?: string | null;
  department?: string | null;
  salary?: number | null;
  href?: string;
}

export interface GlobalSearchPayslip {
  id: string;
  employeeName: string;
  periodLabel: string;
  netSalary: number;
  status: string;
  href?: string;
}

export interface GlobalSearchRun {
  id: string;
  title: string;
  periodLabel: string;
  employeeCount: number;
  totalNet: number;
  status: string;
  href?: string;
}

export interface GlobalSearchAction {
  id: string;
  label: string;
  subtitle: string;
  href?: string;
  category: string;
}

export interface GlobalSearchTask {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  tag?: string;
  dueDate?: string | null;
  href?: string;
}

export interface GlobalSearchResponse {
  query: string;
  counts: {
    all: number;
    people: number;
    payslips: number;
    runs: number;
    actions: number;
    tasks?: number;
  };
  totals: {
    employees: number;
    payslips: number;
  };
  people: GlobalSearchPerson[];
  payslips: GlobalSearchPayslip[];
  runs: GlobalSearchRun[];
  actions: GlobalSearchAction[];
  tasks?: GlobalSearchTask[];
}

export interface OnboardingChecklistItem {
  key: string;
  label: string;
  completed: boolean;
  completedAt?: string | null;
  route?: string;
}

export interface OnboardingChecklistResponse {
  completedCount?: number;
  totalCount?: number;
  progressPct?: number;
  items?: OnboardingChecklistItem[];
  [key: string]: unknown;
}

export interface PayrollHomeResponse {
  currency?: string;
  countryCode?: string;
  month?: number;
  year?: number;
  activeRun?: Record<string, unknown> | null;
  kpis?: Record<string, unknown>;
  stage?: string;
  blockers?: Array<Record<string, unknown>>;
  nextPayDate?: string | null;
  autopilotEnabled?: boolean;
  recentRuns?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface VariableInputsParams {
  month?: number;
  year?: number;
  payrollRunId?: string;
  inputType?: string;
  status?: string;
  search?: string;
  /** @deprecated Use payrollRunId */
  runId?: string;
  /** @deprecated Use inputType */
  type?: string;
}

export interface BatchPayrollSimulationPayload {
  meritRaisePct?: number;
  newHiresCount?: number;
  avgNewHireGross?: number;
  allowanceDelta?: number;
  overtimeCapHours?: number;
  runId?: string;
  [key: string]: unknown;
}

export interface RunCommentPayload {
  message: string;
  attachmentName?: string;
  attachmentUrl?: string;
}

export interface EmployeeRaiseSimulationPayload {
  newBaseSalary?: number;
  raisePct?: number;
  effectiveFrom?: string;
  allowancesDelta?: number;
  [key: string]: unknown;
}

export interface FirstPayslipPreviewPayload {
  baseSalary: number;
  allowancesTotal?: number;
  startDate?: string;
  taxRegime?: string;
  countryCode?: string;
  [key: string]: unknown;
}

export interface CreateHrEmployeePayload {
  firstName: string;
  lastName?: string;
  email: string;
  employeeCode?: string;
  phone?: string;
  departmentId?: string;
  designation?: string;
  joiningDate?: string;
  employmentType?: string;
  baseSalary?: number;
  [key: string]: unknown;
}

export interface CreateHrPayrollRunPayload {
  title?: string;
  periodMonth?: number;
  periodYear?: number;
  frequency?: string;
  payPeriodStart?: string;
  payPeriodEnd?: string;
  payDate?: string;
  notes?: string;
  [key: string]: unknown;
}

/* -------------------------------------------------------------------------- */
/* Typed Paydesk Mobile API Client                                            */
/* -------------------------------------------------------------------------- */

export const paydeskApi = {
  // ── 01c Global Search ──────────────────────────────────────────────────────
  async globalSearch(q: string, category?: string): Promise<GlobalSearchResponse> {
    const qs = buildQuery({
      q: q || undefined,
      category: category && category !== 'all' ? category : undefined,
    });
    const res = await apiRequest<unknown>(`/api/v1/search/global${qs}`);
    return unwrapData<GlobalSearchResponse>(res, {
      query: q,
      counts: { all: 0, people: 0, payslips: 0, runs: 0, actions: 0 },
      totals: { employees: 0, payslips: 0 },
      people: [],
      payslips: [],
      runs: [],
      actions: [],
    });
  },

  // ── 00b Company Setup Onboarding Checklist ─────────────────────────────────
  async getOnboardingChecklist(): Promise<OnboardingChecklistResponse> {
    const res = await apiRequest<unknown>(`${SUITE}/onboarding-checklist`);
    return unwrapRecord<OnboardingChecklistResponse>(res);
  },

  async updateOnboardingChecklist(
    payload: Record<string, unknown>
  ): Promise<OnboardingChecklistResponse> {
    const res = await apiRequest<unknown>(`${SUITE}/onboarding-checklist`, {
      method: 'PUT',
      body: payload,
    });
    return unwrapRecord<OnboardingChecklistResponse>(res);
  },

  // ── 01 Home (Payroll Command Hub) ──────────────────────────────────────────
  async getPayrollHome(month?: number, year?: number): Promise<PayrollHomeResponse> {
    const qs = buildQuery({ month, year });
    const res = await apiRequest<unknown>(`${SUITE}/home${qs}`);
    return unwrapRecord<PayrollHomeResponse>(res);
  },

  // ── 01d Pay Calendar ───────────────────────────────────────────────────────
  async getPayCalendars(year?: number): Promise<Record<string, unknown>> {
    const qs = buildQuery({ year });
    const res = await apiRequest<unknown>(`${SUITE}/calendars${qs}`);
    return unwrapRecord(res);
  },

  async savePayCalendar(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/calendars`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  // ── 01e Autopilot ──────────────────────────────────────────────────────────
  async getAutopilot(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/autopilot`);
    return unwrapRecord(res);
  },

  async updateAutopilot(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/autopilot`, {
      method: 'PUT',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async runAutopilotNow(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/autopilot/run-now`, {
      method: 'POST',
      body: {},
    });
    return unwrapRecord(res);
  },

  async getAutopilotLogs(): Promise<Array<Record<string, unknown>>> {
    const res = await apiRequest<unknown>(`${SUITE}/autopilot/logs`);
    return unwrapArray(res);
  },

  // ── 02 Variable Inputs ─────────────────────────────────────────────────────
  async getVariableInputs(params?: VariableInputsParams): Promise<Record<string, unknown>> {
    const qs = buildQuery({
      month: params?.month,
      year: params?.year,
      payrollRunId: params?.payrollRunId ?? params?.runId,
      inputType: params?.inputType ?? params?.type,
      status: params?.status,
      search: params?.search,
    });
    const res = await apiRequest<unknown>(`${SUITE}/variable-inputs${qs}`);
    return unwrapRecord(res);
  },

  async createVariableInput(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/variable-inputs`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async importVariableInputs(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/variable-inputs/import`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async lockVariableInputs(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/variable-inputs/lock`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async deleteVariableInput(id: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/variable-inputs/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    return unwrapRecord(res);
  },

  // ── 02b Attendance Heatmap ─────────────────────────────────────────────────
  async getAttendanceHeatmap(month?: number, year?: number): Promise<Record<string, unknown>> {
    const qs = buildQuery({ month, year });
    const res = await apiRequest<unknown>(`${SUITE}/attendance-heatmap${qs}`);
    return unwrapRecord(res);
  },

  // ── 03 / 03b / 03c Review, MoM Bridge & What-If Simulator ──────────────────
  async getRunBridge(runId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/bridge`
    );
    return unwrapRecord(res);
  },

  async simulateBatchPayroll(
    payload: BatchPayrollSimulationPayload
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/simulator/batch`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  // ── 04 / 04b Approvals, Comments, Overrides & Pre-Approval Summary ─────────
  async getRunComments(runId: string): Promise<Array<Record<string, unknown>>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/comments`
    );
    return unwrapArray(res);
  },

  async addRunComment(
    runId: string,
    payload: RunCommentPayload
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/comments`,
      {
        method: 'POST',
        body: payload,
      }
    );
    return unwrapRecord(res);
  },

  async getRunApprovalChain(runId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/approval-chain`
    );
    return unwrapRecord(res);
  },

  async overrideRunEmployee(
    runId: string,
    payload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/employee-override`,
      {
        method: 'POST',
        body: payload,
      }
    );
    return unwrapRecord(res);
  },

  async getPreApprovalSummary(runId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/pre-approval-summary`
    );
    return unwrapRecord(res);
  },

  // ── 05 / 05b / 05c Bulk Payment, Live Tracking & Smart Routing ─────────────
  async getDisbursementOverview(runId?: string): Promise<Record<string, unknown>> {
    const qs = buildQuery({ runId });
    const res = await apiRequest<unknown>(`${SUITE}/disbursement/overview${qs}`);
    return unwrapRecord(res);
  },

  async getRoutingRules(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/disbursement/routing-rules`);
    return unwrapRecord(res);
  },

  async updateRoutingRules(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/disbursement/routing-rules`, {
      method: 'PUT',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async previewRouting(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/disbursement/route-preview`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getBatchTracking(batchId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/disbursement/batches/${encodeURIComponent(batchId)}/tracking`
    );
    return unwrapRecord(res);
  },

  async retryDisbursementItem(
    batchId: string,
    itemId: string
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/disbursement/batches/${encodeURIComponent(batchId)}/items/${encodeURIComponent(itemId)}/retry`,
      {
        method: 'POST',
        body: {},
      }
    );
    return unwrapRecord(res);
  },

  // ── 05d Contractor Payments ────────────────────────────────────────────────
  async getContractors(): Promise<Array<Record<string, unknown>>> {
    const res = await apiRequest<unknown>(`${SUITE}/contractors`);
    return unwrapArray(res);
  },

  async createContractor(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/contractors`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getContractorBatches(): Promise<Array<Record<string, unknown>>> {
    const res = await apiRequest<unknown>(`${SUITE}/contractor-batches`);
    return unwrapArray(res);
  },

  async createContractorBatch(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/contractor-batches`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async approveContractorBatch(id: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/contractor-batches/${encodeURIComponent(id)}/approve`,
      {
        method: 'POST',
        body: {},
      }
    );
    return unwrapRecord(res);
  },

  async payContractorBatch(id: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/contractor-batches/${encodeURIComponent(id)}/pay`,
      {
        method: 'POST',
        body: {},
      }
    );
    return unwrapRecord(res);
  },

  // ── 06 / 06b / 06c / 06d Payslips, Template & Delivery Insights ────────────
  async getPayslipTemplate(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/payslip-templates`);
    return unwrapRecord(res);
  },

  async updatePayslipTemplate(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/payslip-templates`, {
      method: 'PUT',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getPayslipDetail(id: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/payslips/${encodeURIComponent(id)}/detail`
    );
    return unwrapRecord(res);
  },

  async getDeliveryInsights(runId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/delivery-insights`
    );
    return unwrapRecord(res);
  },

  async trackPayslipOpen(id: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/payslips/${encodeURIComponent(id)}/track-open`,
      {
        method: 'POST',
        body: {},
      }
    );
    return unwrapRecord(res);
  },

  async remindPayslip(id: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/payslips/${encodeURIComponent(id)}/remind`,
      {
        method: 'POST',
        body: {},
      }
    );
    return unwrapRecord(res);
  },

  async remindUnopenedPayslips(
    runId: string,
    employeeIds?: string[]
  ): Promise<Record<string, unknown>> {
    if (!runId) {
      throw new Error('Payroll run ID is required to send payslip reminders.');
    }
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/remind-unopened`,
      {
        method: 'POST',
        body: employeeIds && employeeIds.length > 0 ? { employeeIds } : {},
      }
    );
    const record = unwrapRecord(res);
    if (record.success === false) {
      throw new Error(
        typeof record.error === 'string' && record.error
          ? record.error
          : 'Failed to remind unopened payslips.'
      );
    }
    return record;
  },

  async dispatchRunPayslips(
    runId: string,
    channels: string[] = ['email', 'whatsapp']
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/dispatch-payslips`,
      {
        method: 'POST',
        body: { channels },
      }
    );
    return unwrapRecord(res);
  },

  // ── 08–10b People Payroll, Compensation & Final Pay (F&F) ──────────────────
  async getPeopleSummaryMetrics(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/people/summary-metrics`);
    return unwrapRecord(res);
  },

  async getOrgChartMetrics(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/people/org-chart-metrics`);
    return unwrapRecord(res);
  },

  async getLeavePayrollImpact(month?: number, year?: number): Promise<Record<string, unknown>> {
    const qs = buildQuery({ month, year });
    const res = await apiRequest<unknown>(`${SUITE}/people/leave-payroll-impact${qs}`);
    return unwrapRecord(res);
  },

  async getEmployeePayrollProfile(id: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/employees/${encodeURIComponent(id)}/payroll-profile`
    );
    return unwrapRecord(res);
  },

  async getEmployeeCompHistory(id: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/employees/${encodeURIComponent(id)}/compensation-history`
    );
    return unwrapRecord(res);
  },

  async simulateEmployeeRaise(
    id: string,
    payload: EmployeeRaiseSimulationPayload
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/employees/${encodeURIComponent(id)}/simulate-raise`,
      {
        method: 'POST',
        body: payload,
      }
    );
    return unwrapRecord(res);
  },

  async previewFirstPayslip(
    payload: FirstPayslipPreviewPayload
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/preview-first-payslip`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getFinalPayList(): Promise<Array<Record<string, unknown>>> {
    const res = await apiRequest<unknown>(`${SUITE}/final-pay`);
    return unwrapArray(res);
  },

  async calculateFinalPay(
    exitId: string,
    payload?: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/final-pay/${encodeURIComponent(exitId)}/calculate`,
      {
        method: 'POST',
        body: payload ?? {},
      }
    );
    return unwrapRecord(res);
  },

  async approveFinalPay(exitId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/final-pay/${encodeURIComponent(exitId)}/approve`,
      {
        method: 'POST',
        body: {},
      }
    );
    return unwrapRecord(res);
  },

  // ── 11–13b Shift Rules, Year-End Tax, Statutory Programs & Treasury ────────
  async reorderComponents(orderedIds: string[]): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/components/reorder`, {
      method: 'POST',
      body: { orderedIds },
    });
    return unwrapRecord(res);
  },

  async getShiftRules(): Promise<Array<Record<string, unknown>>> {
    const res = await apiRequest<unknown>(`${SUITE}/shift-rules`);
    return unwrapArray(res);
  },

  async saveShiftRule(
    payload: Record<string, unknown> & { id?: string }
  ): Promise<Record<string, unknown>> {
    if (payload.id) {
      const res = await apiRequest<unknown>(
        `${SUITE}/shift-rules/${encodeURIComponent(payload.id)}`,
        {
          method: 'PUT',
          body: payload,
        }
      );
      return unwrapRecord(res);
    }
    const res = await apiRequest<unknown>(`${SUITE}/shift-rules`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async deleteShiftRule(id: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/shift-rules/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    return unwrapRecord(res);
  },

  async previewShiftRule(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/shift-rules/preview`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getYearEndTaxTrueUp(financialYear?: string): Promise<Record<string, unknown>> {
    const qs = buildQuery({ financialYear });
    const res = await apiRequest<unknown>(`${SUITE}/tax/year-end-true-up${qs}`);
    return unwrapRecord(res);
  },

  async applyYearEndTaxTrueUp(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/tax/year-end-true-up/apply`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getStatutoryProgramsSummary(
    month?: number,
    year?: number
  ): Promise<Record<string, unknown>> {
    const qs = buildQuery({ month, year });
    const res = await apiRequest<unknown>(`${SUITE}/statutory/programs-summary${qs}`);
    return unwrapRecord(res);
  },

  async getTreasuryAccounts(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/treasury/accounts`);
    return unwrapRecord(res);
  },

  async saveTreasuryAccount(
    payload: Record<string, unknown> & { id?: string }
  ): Promise<Record<string, unknown>> {
    if (payload.id) {
      const res = await apiRequest<unknown>(
        `${SUITE}/treasury/accounts/${encodeURIComponent(payload.id)}`,
        {
          method: 'PUT',
          body: payload,
        }
      );
      return unwrapRecord(res);
    }
    const res = await apiRequest<unknown>(`${SUITE}/treasury/accounts`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getTreasuryLiquidity(runId?: string): Promise<Record<string, unknown>> {
    const qs = buildQuery({ runId });
    const res = await apiRequest<unknown>(`${SUITE}/treasury/liquidity${qs}`);
    return unwrapRecord(res);
  },

  async getTopUpTransfers(): Promise<Array<Record<string, unknown>>> {
    const res = await apiRequest<unknown>(`${SUITE}/treasury/top-up`);
    return unwrapArray(res);
  },

  async createTopUpTransfer(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/treasury/top-up`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  // ── 14–16c History, Off-Cycle, Reports, Cost Allocation, Guardrails & GL ───
  async getYtdRunsSummary(year?: number): Promise<Record<string, unknown>> {
    const qs = buildQuery({ year });
    const res = await apiRequest<unknown>(`${SUITE}/runs/ytd-summary${qs}`);
    return unwrapRecord(res);
  },

  async createOffCycleRun(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/off-cycle`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getLaborCostReport(year?: number): Promise<Record<string, unknown>> {
    const resolvedYear =
      typeof year === 'number' && Number.isFinite(year) && year >= 1900
        ? Math.trunc(year)
        : new Date().getFullYear();
    const qs = buildQuery({ year: resolvedYear });
    const res = await apiRequest<unknown>(`${SUITE}/reports/labor-cost${qs}`);
    return unwrapRecord(res);
  },

  async getCostAllocation(runId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/cost-allocation`
    );
    return unwrapRecord(res);
  },

  async getGlMapping(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/gl-mapping`);
    return unwrapRecord(res);
  },

  async saveGlMapping(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/gl-mapping`, {
      method: 'PUT',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getGlPreview(runId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/gl-preview`
    );
    return unwrapRecord(res);
  },

  async postRunGl(runId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${SUITE}/runs/${encodeURIComponent(runId)}/post-gl`,
      {
        method: 'POST',
        body: {},
      }
    );
    return unwrapRecord(res);
  },

  async getApprovalGuardrails(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/guardrails`);
    return unwrapRecord(res);
  },

  async updateApprovalGuardrails(
    payload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${SUITE}/guardrails`, {
      method: 'PUT',
      body: payload,
    });
    return unwrapRecord(res);
  },

  // ── Notification Preferences ───────────────────────────────────────────────
  async getNotificationPrefs(): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>('/api/v1/me/notifications/preferences');
    return unwrapRecord(res);
  },

  async updateNotificationPrefs(
    payload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>('/api/v1/me/notifications/preferences', {
      method: 'PUT',
      body: payload,
    });
    return unwrapRecord(res);
  },

  // ── Core HR Payroll Execution Wrappers (/api/v1/hr/*) ──────────────────────
  async createHrEmployee(payload: CreateHrEmployeePayload): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${HR_BASE}/employees`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async getHrPayrollRuns(): Promise<Array<Record<string, unknown>>> {
    const res = await apiRequest<unknown>(`${HR_BASE}/payroll/runs`);
    return unwrapArray(res);
  },

  async getHrPayrollRun(runId: string): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${HR_BASE}/payroll/runs/${encodeURIComponent(runId)}`
    );
    return unwrapRecord(res);
  },

  async createHrPayrollRun(
    payload: CreateHrPayrollRunPayload
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(`${HR_BASE}/payroll/runs`, {
      method: 'POST',
      body: payload,
    });
    return unwrapRecord(res);
  },

  async calculateHrPayrollRun(
    runId: string,
    payload?: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${HR_BASE}/payroll/runs/${encodeURIComponent(runId)}/calculate`,
      {
        method: 'POST',
        body: payload ?? {},
      }
    );
    return unwrapRecord(res);
  },

  async approveHrPayrollRun(
    runId: string,
    payload?: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${HR_BASE}/payroll/runs/${encodeURIComponent(runId)}/approve`,
      {
        method: 'POST',
        body: payload ?? {},
      }
    );
    return unwrapRecord(res);
  },

  async publishHrPayrollRun(
    runId: string,
    payload?: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const res = await apiRequest<unknown>(
      `${HR_BASE}/payroll/runs/${encodeURIComponent(runId)}/publish`,
      {
        method: 'POST',
        body: payload ?? {},
      }
    );
    return unwrapRecord(res);
  },
};

export type PaydeskApi = typeof paydeskApi;
