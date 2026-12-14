import { api, unwrapArray, unwrapData } from "@/lib/api";

const SUITE = "/payroll/suite";

export interface GlobalSearchResponse {
  query: string;
  counts: {
    all: number;
    people: number;
    payslips: number;
    runs: number;
    actions: number;
  };
  totals: {
    employees: number;
    payslips: number;
  };
  people: Array<{
    id: string;
    name: string;
    code?: string | null;
    role?: string | null;
    department?: string | null;
    salary?: number | null;
    href: string;
  }>;
  payslips: Array<{
    id: string;
    employeeName: string;
    periodLabel: string;
    netSalary: number;
    status: string;
    href: string;
  }>;
  runs: Array<{
    id: string;
    title: string;
    periodLabel: string;
    employeeCount: number;
    totalNet: number;
    status: string;
    href: string;
  }>;
  actions: Array<{
    id: string;
    label: string;
    subtitle: string;
    href: string;
    category: string;
  }>;
}

export const paydeskApi = {
  // ── 01c Global Search ──────────────────────────────────────────────────────
  async globalSearch(q: string, category?: string): Promise<GlobalSearchResponse> {
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    if (category && category !== "all") qs.set("category", category);
    const res = await api.get(`/v1/search/global?${qs.toString()}`);
    return unwrapData<GlobalSearchResponse>(res) || {
      query: q,
      counts: { all: 0, people: 0, payslips: 0, runs: 0, actions: 0 },
      totals: { employees: 0, payslips: 0 },
      people: [],
      payslips: [],
      runs: [],
      actions: [],
    };
  },

  // ── 00b Company Setup Onboarding Checklist ─────────────────────────────────
  async getOnboardingChecklist() {
    return unwrapData(await api.get(`${SUITE}/onboarding-checklist`)) || {};
  },
  async updateOnboardingChecklist(payload: Record<string, any>) {
    return unwrapData(await api.put(`${SUITE}/onboarding-checklist`, payload)) || {};
  },

  // ── 01b Notification Preferences ───────────────────────────────────────────
  async getNotificationPreferences() {
    return unwrapData(await api.get(`/v1/me/notifications/preferences`)) || {};
  },
  async updateNotificationPreferences(payload: Record<string, any>) {
    return unwrapData(await api.put(`/v1/me/notifications/preferences`, payload)) || {};
  },

  // ── 01 Home (Payroll Command Hub) ──────────────────────────────────────────
  async getHome(month?: number, year?: number) {
    const qs = new URLSearchParams();
    if (month) qs.set("month", String(month));
    if (year) qs.set("year", String(year));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return unwrapData(await api.get(`${SUITE}/home${suffix}`)) || {};
  },

  // ── 01d Pay Calendar ───────────────────────────────────────────────────────
  async getCalendars(year?: number) {
    const suffix = year ? `?year=${year}` : "";
    return unwrapData(await api.get(`${SUITE}/calendars${suffix}`)) || {};
  },
  async saveCalendar(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/calendars`, payload)) || {};
  },

  // ── 01e Autopilot ──────────────────────────────────────────────────────────
  async getAutopilot() {
    return unwrapData(await api.get(`${SUITE}/autopilot`)) || {};
  },
  async updateAutopilot(payload: Record<string, any>) {
    return unwrapData(await api.put(`${SUITE}/autopilot`, payload)) || {};
  },
  async runAutopilotNow() {
    return unwrapData(await api.post(`${SUITE}/autopilot/run-now`, {})) || {};
  },
  async getAutopilotLogs() {
    return unwrapArray(await api.get(`${SUITE}/autopilot/logs`));
  },

  // ── 02 Variable Inputs ─────────────────────────────────────────────────────
  async getVariableInputs(params?: { month?: number; year?: number; runId?: string }) {
    const qs = new URLSearchParams();
    if (params?.month) qs.set("month", String(params.month));
    if (params?.year) qs.set("year", String(params.year));
    if (params?.runId) qs.set("runId", params.runId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return unwrapData(await api.get(`${SUITE}/variable-inputs${suffix}`)) || {};
  },
  async createVariableInput(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/variable-inputs`, payload)) || {};
  },
  async importVariableInputs(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/variable-inputs/import`, payload)) || {};
  },
  async lockVariableInputs(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/variable-inputs/lock`, payload)) || {};
  },
  async deleteVariableInput(id: string) {
    return unwrapData(await api.delete(`${SUITE}/variable-inputs/${id}`)) || {};
  },

  // ── 02b Attendance Heatmap ─────────────────────────────────────────────────
  async getAttendanceHeatmap(month?: number, year?: number) {
    const qs = new URLSearchParams();
    if (month) qs.set("month", String(month));
    if (year) qs.set("year", String(year));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return unwrapData(await api.get(`${SUITE}/attendance-heatmap${suffix}`)) || {};
  },

  // ── 03 / 03b / 03c Review, MoM Bridge & What-If Simulator ─────────────────
  async getRunBridge(runId: string) {
    return unwrapData(await api.get(`${SUITE}/runs/${runId}/bridge`)) || {};
  },
  async simulateBatch(payload: {
    meritRaisePct?: number;
    newHiresCount?: number;
    avgNewHireGross?: number;
    allowanceDelta?: number;
    overtimeCapHours?: number;
  }) {
    return unwrapData(await api.post(`${SUITE}/simulator/batch`, payload)) || {};
  },
  async overrideRunEmployee(runId: string, payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/runs/${runId}/employee-override`, payload)) || {};
  },

  // ── 04 / 04b Approvals, Comments & Pre-Approval Summary ───────────────────
  async getRunComments(runId: string) {
    return unwrapArray(await api.get(`${SUITE}/runs/${runId}/comments`));
  },
  async addRunComment(runId: string, payload: { message: string; attachmentName?: string; attachmentUrl?: string }) {
    return unwrapData(await api.post(`${SUITE}/runs/${runId}/comments`, payload)) || {};
  },
  async getRunApprovalChain(runId: string) {
    return unwrapData(await api.get(`${SUITE}/runs/${runId}/approval-chain`)) || {};
  },
  async getPreApprovalSummary(runId: string) {
    return unwrapData(await api.get(`${SUITE}/runs/${runId}/pre-approval-summary`)) || {};
  },

  // ── 05 / 05b / 05c Bulk Payment, Live Tracking & Smart Routing ─────────────
  async getDisbursementOverview(runId?: string) {
    const suffix = runId ? `?runId=${encodeURIComponent(runId)}` : "";
    return unwrapData(await api.get(`${SUITE}/disbursement/overview${suffix}`)) || {};
  },
  async getRoutingRules() {
    return unwrapData(await api.get(`${SUITE}/disbursement/routing-rules`)) || {};
  },
  async updateRoutingRules(payload: Record<string, any>) {
    return unwrapData(await api.put(`${SUITE}/disbursement/routing-rules`, payload)) || {};
  },
  async previewRouting(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/disbursement/route-preview`, payload)) || {};
  },
  async getBatchTracking(batchId: string) {
    return unwrapData(await api.get(`${SUITE}/disbursement/batches/${batchId}/tracking`)) || {};
  },
  async retryDisbursementItem(batchId: string, itemId: string) {
    return unwrapData(await api.post(`${SUITE}/disbursement/batches/${batchId}/items/${itemId}/retry`, {})) || {};
  },

  // ── 05d Contractor Payments ────────────────────────────────────────────────
  async getContractors() {
    return unwrapArray(await api.get(`${SUITE}/contractors`));
  },
  async createContractor(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/contractors`, payload)) || {};
  },
  async getContractorBatches() {
    return unwrapArray(await api.get(`${SUITE}/contractor-batches`));
  },
  async createContractorBatch(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/contractor-batches`, payload)) || {};
  },
  async approveContractorBatch(id: string) {
    return unwrapData(await api.post(`${SUITE}/contractor-batches/${id}/approve`, {})) || {};
  },
  async payContractorBatch(id: string) {
    return unwrapData(await api.post(`${SUITE}/contractor-batches/${id}/pay`, {})) || {};
  },

  // ── 06 / 06b / 06c / 06d Payslips, Template & Delivery Insights ───────────
  async getPayslipTemplate() {
    return unwrapData(await api.get(`${SUITE}/payslip-templates`)) || {};
  },
  async updatePayslipTemplate(payload: Record<string, any>) {
    return unwrapData(await api.put(`${SUITE}/payslip-templates`, payload)) || {};
  },
  async getPayslipDetail(id: string) {
    return unwrapData(await api.get(`${SUITE}/payslips/${id}/detail`)) || {};
  },
  async getDeliveryInsights(runId: string) {
    return unwrapData(await api.get(`${SUITE}/runs/${runId}/delivery-insights`)) || {};
  },
  async trackPayslipOpen(id: string) {
    return unwrapData(await api.post(`${SUITE}/payslips/${id}/track-open`, {})) || {};
  },
  async remindPayslip(id: string) {
    return unwrapData(await api.post(`${SUITE}/payslips/${id}/remind`, {})) || {};
  },
  async dispatchRunPayslips(runId: string, channels: string[] = ["email", "whatsapp"]) {
    return unwrapData(await api.post(`${SUITE}/runs/${runId}/dispatch-payslips`, { channels })) || {};
  },

  // ── 08–10b People Payroll, Compensation & Final Pay (F&F) ──────────────────
  async getPeopleSummaryMetrics() {
    return unwrapData(await api.get(`${SUITE}/people/summary-metrics`)) || {};
  },
  async getOrgChartMetrics() {
    return unwrapData(await api.get(`${SUITE}/people/org-chart-metrics`)) || {};
  },
  async getLeavePayrollImpact(month?: number, year?: number) {
    const qs = new URLSearchParams();
    if (month) qs.set("month", String(month));
    if (year) qs.set("year", String(year));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return unwrapData(await api.get(`${SUITE}/people/leave-payroll-impact${suffix}`)) || {};
  },
  async getEmployeePayrollProfile(employeeId: string) {
    return unwrapData(await api.get(`${SUITE}/employees/${employeeId}/payroll-profile`)) || {};
  },
  async getEmployeeCompHistory(employeeId: string) {
    return unwrapData(await api.get(`${SUITE}/employees/${employeeId}/compensation-history`)) || {};
  },
  async simulateEmployeeRaise(employeeId: string, payload: { newBaseSalary?: number; raisePct?: number; effectiveFrom?: string }) {
    return unwrapData(await api.post(`${SUITE}/employees/${employeeId}/simulate-raise`, payload)) || {};
  },
  async previewFirstPayslip(payload: { baseSalary: number; allowancesTotal?: number; startDate?: string; taxRegime?: string }) {
    return unwrapData(await api.post(`${SUITE}/preview-first-payslip`, payload)) || {};
  },
  async getFinalPayList() {
    return unwrapArray(await api.get(`${SUITE}/final-pay`));
  },
  async calculateFinalPay(exitId: string, payload?: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/final-pay/${exitId}/calculate`, payload || {})) || {};
  },
  async approveFinalPay(exitId: string) {
    return unwrapData(await api.post(`${SUITE}/final-pay/${exitId}/approve`, {})) || {};
  },

  // ── 11–13b Shift Rules, Year-End Tax, Statutory Programs & Treasury ────────
  async reorderComponents(orderedIds: string[]) {
    return unwrapData(await api.post(`${SUITE}/components/reorder`, { orderedIds })) || {};
  },
  async getShiftRules() {
    return unwrapArray(await api.get(`${SUITE}/shift-rules`));
  },
  async saveShiftRule(payload: Record<string, any>) {
    if (payload.id) {
      return unwrapData(await api.put(`${SUITE}/shift-rules/${payload.id}`, payload)) || {};
    }
    return unwrapData(await api.post(`${SUITE}/shift-rules`, payload)) || {};
  },
  async deleteShiftRule(id: string) {
    return unwrapData(await api.delete(`${SUITE}/shift-rules/${id}`)) || {};
  },
  async previewShiftRule(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/shift-rules/preview`, payload)) || {};
  },
  async getYearEndTaxTrueUp(fy?: string) {
    const suffix = fy ? `?fy=${encodeURIComponent(fy)}` : "";
    return unwrapData(await api.get(`${SUITE}/tax/year-end-true-up${suffix}`)) || {};
  },
  async applyYearEndTaxTrueUp(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/tax/year-end-true-up/apply`, payload)) || {};
  },
  async getStatutoryProgramsSummary(month?: number, year?: number) {
    const qs = new URLSearchParams();
    if (month) qs.set("month", String(month));
    if (year) qs.set("year", String(year));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return unwrapData(await api.get(`${SUITE}/statutory/programs-summary${suffix}`)) || {};
  },
  async getTreasuryAccounts() {
    return unwrapData(await api.get(`${SUITE}/treasury/accounts`)) || {};
  },
  async saveTreasuryAccount(payload: Record<string, any>) {
    if (payload.id) {
      return unwrapData(await api.put(`${SUITE}/treasury/accounts/${payload.id}`, payload)) || {};
    }
    return unwrapData(await api.post(`${SUITE}/treasury/accounts`, payload)) || {};
  },
  async getTreasuryLiquidity(runId?: string) {
    const suffix = runId ? `?runId=${encodeURIComponent(runId)}` : "";
    return unwrapData(await api.get(`${SUITE}/treasury/liquidity${suffix}`)) || {};
  },
  async getTopUpTransfers() {
    return unwrapArray(await api.get(`${SUITE}/treasury/top-up`));
  },
  async createTopUpTransfer(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/treasury/top-up`, payload)) || {};
  },

  // ── 14–16c History, Off-Cycle, Reports, Cost Allocation, Guardrails & GL ──
  async getYtdRunsSummary(year?: number) {
    const suffix = year ? `?year=${year}` : "";
    return unwrapData(await api.get(`${SUITE}/runs/ytd-summary${suffix}`)) || {};
  },
  async createOffCycleRun(payload: Record<string, any>) {
    return unwrapData(await api.post(`${SUITE}/off-cycle`, payload)) || {};
  },
  async getLaborCostReport(months = 12) {
    return unwrapData(await api.get(`${SUITE}/reports/labor-cost?months=${months}`)) || {};
  },
  async getCostAllocation(runId: string) {
    return unwrapData(await api.get(`${SUITE}/runs/${runId}/cost-allocation`)) || {};
  },
  async getGlMapping() {
    return unwrapData(await api.get(`${SUITE}/gl-mapping`)) || {};
  },
  async saveGlMapping(payload: Record<string, any>) {
    return unwrapData(await api.put(`${SUITE}/gl-mapping`, payload)) || {};
  },
  async getGlPreview(runId: string) {
    return unwrapData(await api.get(`${SUITE}/runs/${runId}/gl-preview`)) || {};
  },
  async postRunGl(runId: string) {
    return unwrapData(await api.post(`${SUITE}/runs/${runId}/post-gl`, {})) || {};
  },
  async getApprovalGuardrails() {
    return unwrapData(await api.get(`${SUITE}/guardrails`)) || {};
  },
  async updateApprovalGuardrails(payload: Record<string, any>) {
    return unwrapData(await api.put(`${SUITE}/guardrails`, payload)) || {};
  },
};
