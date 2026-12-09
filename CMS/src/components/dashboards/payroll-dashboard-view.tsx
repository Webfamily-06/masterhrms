'use client';

import { useState, useEffect, lazy, Suspense, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Link } from "@/src/lib/router-compat";
import { useWorkspaceSettings } from "@/src/context/workspace-settings-context";

const Chart = lazy(() => import("react-apexcharts"));

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDateLabel(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
}

function getRunStatusBadge(status?: string | null): string {
  const s = String(status || "draft").toLowerCase();
  if (["paid", "completed"].includes(s)) return "badge-soft-success border-success";
  if (s === "processing") return "badge-soft-info border-info";
  return "badge-soft-warning border-warning";
}

function renderDeltaPill(deltaPct: number | null, fallbackLabel = "Baseline") {
  if (deltaPct === null || Number.isNaN(deltaPct)) {
    return (
      <div className="border rounded-pill fs-12 text-muted px-2 py-1">
        {fallbackLabel}
      </div>
    );
  }
  const isUp = deltaPct >= 0;
  return (
    <div className="border rounded-pill fs-13 text-gray-9 d-flex align-items-center gap-2 p-1 ps-2">
      {isUp ? `+${deltaPct}%` : `${deltaPct}%`}
      <span
        className={`btn btn-sm btn-icon ${isUp ? "bg-success" : "bg-danger"} pe-none rounded-circle d-flex align-items-center justify-content-center fs-20 text-white`}
      >
        <i className={isUp ? "ti ti-arrow-up-right" : "ti ti-arrow-down-right"}></i>
      </span>
    </div>
  );
}

export function PayrollDashboardView() {
  const { formatCurrency } = useWorkspaceSettings();
  const [isMounted, setIsMounted] = useState(false);
  const [period, setPeriod] = useState<"6m" | "12m">("6m");
  const [aiInput, setAiInput] = useState("");
  const [aiMessages, setAiMessages] = useState<Array<{ sender: "ai" | "user"; text: string }>>([
    {
      sender: "ai",
      text: "Hello! I'm your AI Payroll Assistant. Ask me about payroll runs, PF/TDS compliance, tax declarations, or salary summaries.",
    },
  ]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const { data: payrollData, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["dashboard-payroll-realtime", period],
    queryFn: async () => {
      const res: any = await api.get(`/dashboard/payroll?period=${encodeURIComponent(period)}`);
      return res?.data || res || {};
    },
    refetchOnWindowFocus: false,
  });

  const aiMutation = useMutation({
    mutationFn: async (prompt: string) => {
      const res: any = await api.post("/ai/ask", { prompt });
      return res?.data || res || {};
    },
    onSuccess: (data) => {
      const replyText =
        data?.reply ||
        data?.answer ||
        data?.message ||
        "I have reviewed your payroll query.";
      setAiMessages((prev) => [...prev, { sender: "ai", text: replyText }]);
    },
    onError: () => {
      setAiMessages((prev) => [
        ...prev,
        { sender: "ai", text: "Unable to connect to the AI assistant right now. Please try again." },
      ]);
    },
  });

  const tenant = payrollData?.tenant || {};
  const cycle = payrollData?.cycle || null;
  const overview = payrollData?.overview || {
    totalGrossPayroll: 0,
    totalNetPayable: 0,
    totalDeductions: 0,
    grossDeltaPct: null,
    netDeltaPct: null,
    deductionsDeltaPct: null,
    hasPriorRun: false,
    isEstimateFromSalaries: true,
    activeEmployeesCount: 0,
    pendingApprovals: 0,
    pendingBreakdown: { payrollRuns: 0, taxDeclarations: 0, loans: 0 },
    payrollIssues: 0,
    issueBreakdown: { missingSalaryCount: 0, missingBankDetailsCount: 0 },
  };
  const salaryMetrics = payrollData?.salaryMetrics || {
    highestSalary: 0,
    highestSalaryLabel: "No salaries configured",
    variablePay: 0,
    afterDeduction: 0,
    afterDeductionDeltaPct: null,
    averageSalary: 0,
    averageSalaryDeltaPct: null,
    medianSalary: 0,
  };
  const salaryDistribution = payrollData?.salaryDistribution || {
    labels: [],
    baseSalarySeries: [],
    allowancesSeries: [],
    brackets: [],
  };
  const batchProcessing = payrollData?.batchProcessing || {
    combinedTotal: 0,
    totalRunsCount: 0,
    completedRunsCount: 0,
    processedPercent: 0,
    breakdown: {
      fullTime: { count: 0, total: 0 },
      partTime: { count: 0, total: 0 },
      contractAndIntern: { count: 0, total: 0 },
    },
  };
  const deductionTrend = payrollData?.deductionTrend || {
    labels: [],
    totalDeductionsSeries: [],
    taxSeries: [],
    sixMonthTotalDeductions: 0,
    sixMonthTotalTax: 0,
  };
  const statutoryCards: Array<any> = Array.isArray(payrollData?.statutoryCards)
    ? payrollData.statutoryCards
    : [];
  const pipeline = payrollData?.pipeline || {
    completedSteps: 0,
    totalSteps: 6,
    progressPercent: 0,
    steps: [],
  };

  const distributionBarOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { height: 240, type: "bar", stacked: true, toolbar: { show: false } },
      plotOptions: { bar: { columnWidth: "50%", borderRadius: 4 } },
      colors: ["#0d6efd", "#10b981"],
      xaxis: {
        categories:
          salaryDistribution.labels?.length > 0 ? salaryDistribution.labels : ["—"],
      },
      dataLabels: { enabled: false },
    }),
    [salaryDistribution.labels]
  );

  const distributionBarSeries = useMemo(
    () => [
      { name: "Base Payroll", data: salaryDistribution.baseSalarySeries || [] },
      { name: "Allowances / Variable", data: salaryDistribution.allowancesSeries || [] },
    ],
    [salaryDistribution.baseSalarySeries, salaryDistribution.allowancesSeries]
  );

  const processRadialOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { height: 160, type: "radialBar", sparkline: { enabled: true } },
      colors: ["#03C95A"],
      plotOptions: {
        radialBar: {
          hollow: { size: "60%" },
          track: { background: "rgba(148, 163, 184, 0.18)" },
          dataLabels: {
            name: { show: true, fontSize: "12px", color: "#64748b", offsetY: -5 },
            value: {
              show: true,
              fontSize: "20px",
              fontWeight: "bold",
              offsetY: 5,
              formatter: (val: any) => `${val}%`,
            },
          },
        },
      },
      labels: ["Processed"],
    }),
    []
  );

  const trendLineOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { height: 305, type: "line", toolbar: { show: false } },
      stroke: { curve: "smooth", width: 2.5 },
      colors: ["#FF6F28", "#0d6efd"],
      xaxis: {
        categories: deductionTrend.labels?.length > 0 ? deductionTrend.labels : ["—"],
      },
      dataLabels: { enabled: false },
    }),
    [deductionTrend.labels]
  );

  const trendLineSeries = useMemo(
    () => [
      { name: "Total Deductions", data: deductionTrend.totalDeductionsSeries || [] },
      { name: "Tax / TDS", data: deductionTrend.taxSeries || [] },
    ],
    [deductionTrend.totalDeductionsSeries, deductionTrend.taxSeries]
  );

  const sparkColors = ["#0d6efd", "#10b981", "#f59e0b"];

  const handleSendAi = (customPrompt?: string) => {
    const promptText = (customPrompt ?? aiInput).trim();
    if (!promptText || aiMutation.isPending) return;
    setAiMessages((prev) => [...prev, { sender: "user", text: promptText }]);
    if (!customPrompt) setAiInput("");
    aiMutation.mutate(promptText);
  };

  const handleExportCsv = () => {
    const rows = [
      ["Organization", tenant.name || "Organization"],
      ["Payroll Period", cycle?.periodLabel || "Baseline"],
      ["Payroll Status", cycle?.status || "No run processed"],
      ["Active Employees", overview.activeEmployeesCount],
      ["Total Gross Payroll", overview.totalGrossPayroll],
      ["Total Net Payable", overview.totalNetPayable],
      ["Total Deductions", overview.totalDeductions],
      ["Pending Approvals", overview.pendingApprovals],
      ["Payroll Data Issues", overview.payrollIssues],
      ["Highest Salary", salaryMetrics.highestSalary],
      ["Average Salary", salaryMetrics.averageSalary],
      ["Median Salary", salaryMetrics.medianSalary],
    ];
    const csv = ["Metric,Value", ...rows.map((r) => r.map(escapeCsvCell).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `payroll-dashboard-${tenant.slug || "org"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Payroll summary CSV exported");
  };

  return (
    <div className="dashboard-scope w-full min-w-0 page-enter">
      {/* Breadcrumb */}
      <div className="d-md-flex d-block align-items-center justify-content-between page-breadcrumb mb-3">
        <div className="my-auto mb-2">
          <h2 className="mb-1">Payroll Dashboard</h2>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/hr/dashboard">
                  <i className="ti ti-smart-home"></i>
                </Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/hr/payroll">Payroll</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Payroll Dashboard
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto right-content align-items-center flex-wrap gap-2">
          <select
            aria-label="Select trend range"
            className="form-select mb-2"
            style={{ width: "auto" }}
            value={period}
            onChange={(e) => setPeriod(e.target.value as "6m" | "12m")}
          >
            <option value="6m">Last 6 Months</option>
            <option value="12m">Last 12 Months</option>
          </select>
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn btn-white border d-inline-flex align-items-center mb-2"
          >
            <i className="ti ti-arrow-bar-to-down me-1"></i> Export Report
          </button>
          <button
            type="button"
            onClick={() => refetch()}
            className="btn btn-white border mb-2"
            title="Refresh live payroll data"
          >
            <i className={`ti ti-refresh ${isFetching ? "animate-spin" : ""}`}></i>
          </button>
        </div>
      </div>

      {/* Payroll Cycle Status Banner */}
      <div className="card mb-4">
        <div className="card-body">
          <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap">
            <div className="d-flex align-items-center flex-wrap gap-3">
              <div className="d-flex align-items-center gap-2 border-end pe-3">
                <p className="mb-0 d-flex align-items-center gap-1 text-gray-9">
                  <i className="ti ti-point-filled text-success lh-0"></i> Payroll Status:
                </p>
                {cycle ? (
                  <span className={`badge rounded border text-capitalize ${getRunStatusBadge(cycle.status)}`}>
                    {cycle.status}
                  </span>
                ) : (
                  <span className="badge badge-soft-warning rounded border border-warning">
                    Baseline Only (No Run Processed)
                  </span>
                )}
              </div>
              <div className="d-flex align-items-center gap-2 border-end pe-3">
                <p className="mb-0 text-gray-9">
                  Cycle: <strong>{cycle?.periodLabel || "Current Month"}</strong>
                </p>
              </div>
              <div className="d-flex align-items-center gap-2">
                <p className="mb-0 text-gray-9">
                  {cycle
                    ? `Payslips: ${cycle.payslipCount} • Processed: ${formatDateLabel(cycle.processedAt || cycle.createdAt)}`
                    : `${overview.activeEmployeesCount} active employee(s) in salary baseline`}
                </p>
              </div>
            </div>
            <div className="d-flex align-items-center gap-2">
              <Link to="/hr/payroll/command-hub" className="btn btn-outline-primary">
                Command Hub
              </Link>
              <Link to="/hr/payroll/runs" className="btn btn-primary-gradient">
                <i className="ti ti-analyze me-1"></i> Run Payroll
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Row 1: Overview Hero Card + 4 Salary Metric Cards + Salary Range Distribution */}
      <div className="row mb-4">
        <div className="col-xxl-5">
          <div className="card bg-dark position-relative overflow-hidden overview-card">
            <div className="card-body">
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-4">
                <div>
                  <h2 className="card-title text-white mb-0">Overview</h2>
                  <p className="text-white-50 fs-12 mb-0">
                    {overview.isEstimateFromSalaries
                      ? "Calculated from active employee salaries (no closed payroll run yet)"
                      : `Latest run: ${cycle?.periodLabel || "Current"}`}
                  </p>
                </div>
                <Link
                  to="/hr/payroll/runs"
                  className="border btn btn-white btn-icon btn-sm d-inline-flex align-items-center justify-content-center rounded-circle"
                  title="Manage Payroll Runs"
                >
                  <i className="ti ti-arrow-up-right fs-16"></i>
                </Link>
              </div>

              <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-4">
                <div className="d-flex align-items-center gap-2">
                  <div className="avatar avatar-xl bg-primary rounded-circle">
                    <i className="ti ti-moneybag fs-24"></i>
                  </div>
                  <div>
                    <h3 className="custom-title mb-1 text-white">
                      {isLoading ? "..." : formatCurrency(overview.totalGrossPayroll)}
                    </h3>
                    <p className="mb-0 text-white fs-13">Total Gross Payroll</p>
                  </div>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <div className="avatar avatar-xl bg-secondary rounded-circle">
                    <i className="ti ti-bell-dollar fs-24"></i>
                  </div>
                  <div>
                    <h3 className="custom-title mb-1 text-white">
                      {isLoading ? "..." : formatCurrency(overview.totalNetPayable)}
                    </h3>
                    <p className="mb-0 text-white fs-13">Net Payable Amount</p>
                  </div>
                </div>
              </div>

              <div className="d-flex align-items-center justify-content-between flex-wrap flex-md-nowrap gap-3">
                <div className="card mb-0 w-100 rounded-xxl pay-card">
                  <div className="card-body text-center">
                    <div className="d-flex align-items-center gap-2 flex-column">
                      <div className="avatar avatar-xl bg-white rounded-circle mb-2">
                        <i className="ti ti-flag-dollar fs-24 text-gray-9"></i>
                      </div>
                      <div>
                        <h3 className="mb-1 custom-title">
                          {formatCurrency(overview.totalDeductions)}
                        </h3>
                        <p className="mb-0 text-gray-9 fs-13">
                          Total <span className="d-block">Deductions</span>
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <Link to="/hr/payroll/command-hub" className="card mb-0 w-100 rounded-xxl pay-card text-decoration-none">
                  <div className="card-body text-center">
                    <div className="d-flex align-items-center gap-2 flex-column">
                      <div className="avatar avatar-xl bg-white rounded-circle mb-2">
                        <i className="ti ti-loader-3 fs-24 text-gray-9"></i>
                      </div>
                      <div>
                        <h3 className="mb-1 custom-title">{overview.pendingApprovals}</h3>
                        <p className="mb-0 text-gray-9 fs-13">
                          Pending <span className="d-block">Approvals</span>
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>

                <Link to="/hr/payroll/employee-salaries" className="card mb-0 w-100 rounded-xxl pay-card text-decoration-none">
                  <div className="card-body text-center">
                    <div className="d-flex align-items-center gap-2 flex-column">
                      <div className="avatar avatar-xl bg-white rounded-circle mb-2">
                        <i className="ti ti-info-triangle fs-24 text-gray-9"></i>
                      </div>
                      <div>
                        <h3 className="mb-1 custom-title">{overview.payrollIssues}</h3>
                        <p className="mb-0 text-gray-9 fs-13">
                          Missing Salary <span className="d-block">/ Bank Info</span>
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>
              </div>
            </div>
            <img src="/assets/img/bg/bg-04.png" alt="bg" className="img-fluid pay-bg" />
          </div>

          {/* 4 Salary Metric Mini-Cards */}
          <div className="row row-gap-3">
            <div className="col-xxl-6 col-xl-3 col-lg-6 col-sm-6">
              <div className="card mb-0">
                <div className="card-body">
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <div className="avatar avatar-md bg-dark rounded-circle">
                      <i className="ti ti-award fs-14"></i>
                    </div>
                    <p className="mb-0 fs-13">Highest Salary</p>
                  </div>
                  <div className="mb-1 d-flex align-items-center justify-content-start gap-2 flex-wrap">
                    <h4 className="mb-0 sub-title">{formatCurrency(salaryMetrics.highestSalary)}</h4>
                  </div>
                  <p className="mb-0 fs-12 text-truncate" title={salaryMetrics.highestSalaryLabel}>
                    {salaryMetrics.highestSalaryLabel}
                  </p>
                </div>
              </div>
            </div>

            <div className="col-xxl-6 col-xl-3 col-lg-6 col-sm-6">
              <div className="card mb-0">
                <div className="card-body">
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <div className="avatar avatar-md bg-dark rounded-circle">
                      <i className="ti ti-inner-shadow-bottom fs-14"></i>
                    </div>
                    <p className="mb-0 fs-13">Allowances & Variable</p>
                  </div>
                  <div className="mb-1 d-flex align-items-center justify-content-start gap-2 flex-wrap">
                    <h4 className="mb-0 sub-title">{formatCurrency(salaryMetrics.variablePay)}</h4>
                  </div>
                  <p className="mb-0 fs-12">From latest payslip components</p>
                </div>
              </div>
            </div>

            <div className="col-xxl-6 col-xl-3 col-lg-6 col-sm-6">
              <div className="card mb-0">
                <div className="card-body">
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <div className="avatar avatar-md bg-dark rounded-circle">
                      <i className="ti ti-wallet fs-14"></i>
                    </div>
                    <p className="mb-0 fs-13">Avg Take-Home</p>
                  </div>
                  <div className="mb-1 d-flex align-items-center justify-content-start gap-2 flex-wrap">
                    <h4 className="mb-0 sub-title">{formatCurrency(salaryMetrics.afterDeduction)}</h4>
                    {renderDeltaPill(salaryMetrics.afterDeductionDeltaPct, "Current")}
                  </div>
                  <p className="mb-0 fs-12">Net pay per active employee</p>
                </div>
              </div>
            </div>

            <div className="col-xxl-6 col-xl-3 col-lg-6 col-sm-6">
              <div className="card mb-0">
                <div className="card-body">
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <div className="avatar avatar-md bg-dark rounded-circle">
                      <i className="ti ti-report-money fs-14"></i>
                    </div>
                    <p className="mb-0 fs-13">Average Salary</p>
                  </div>
                  <div className="mb-1 d-flex align-items-center justify-content-start gap-2 flex-wrap">
                    <h4 className="mb-0 sub-title">{formatCurrency(salaryMetrics.averageSalary)}</h4>
                    {renderDeltaPill(salaryMetrics.averageSalaryDeltaPct, "Current")}
                  </div>
                  <p className="mb-0 fs-12">Median: {formatCurrency(salaryMetrics.medianSalary)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Salary Range Distribution */}
        <div className="col-xxl-7">
          <div className="card mb-0 mt-xxl-0 mt-4 h-100">
            <div className="card-body">
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-2">
                <h5 className="mb-0 card-title">Salary Range Distribution</h5>
                <span className="badge badge-soft-primary">
                  {period === "12m" ? "12 Months" : "6 Months"}
                </span>
              </div>

              <div>
                <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-4">
                  <h6 className="fs-24 d-flex align-items-center gap-2 mb-0 main-title">
                    <span className="fs-14 fw-normal text-gray-6">Average Salary</span>
                    {formatCurrency(salaryMetrics.averageSalary)}
                  </h6>
                  <p className="d-flex align-items-center gap-1 mb-0 text-dark fs-13">
                    <i className="ti ti-circle-filled text-primary fs-12"></i> Base vs Allowances
                  </p>
                </div>

                <div id="distribution-chart">
                  {isMounted && (
                    <Suspense
                      fallback={
                        <div className="h-48 flex items-center justify-center text-muted-foreground text-xs">
                          Loading chart...
                        </div>
                      }
                    >
                      <Chart
                        options={distributionBarOptions}
                        series={distributionBarSeries}
                        type="bar"
                        height={240}
                        width="100%"
                      />
                    </Suspense>
                  )}
                </div>

                <div className="mt-3">
                  <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-3">
                    <h6 className="fs-14 mb-0 fw-medium card-title">Organization Salary Brackets</h6>
                    <span className="fs-12 text-muted">
                      {overview.activeEmployeesCount} active employee(s)
                    </span>
                  </div>

                  {salaryDistribution.brackets.length === 0 ? (
                    <p className="text-muted fs-13 py-3 text-center">
                      No employee salary records configured yet.
                    </p>
                  ) : (
                    salaryDistribution.brackets.map((b: any, i: number) => (
                      <div className="range-item mb-3" key={`${b.label}-${i}`}>
                        <div className="d-flex align-items-center justify-content-between mb-1">
                          <p className="mb-0">{b.label}</p>
                          <p className="fw-medium text-dark mb-0">
                            {b.count}
                            <span className="ms-2 fw-normal text-gray-6 fs-13">({b.percentage}%)</span>
                          </p>
                        </div>
                        <div className="progress progress-pill-gradient">
                          <div
                            className="progress-bar"
                            role="progressbar"
                            style={{ width: `${Math.min(100, Math.max(4, Number(b.percentage || 0)))}%` }}
                            aria-valuenow={Number(b.percentage || 0)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          ></div>
                        </div>
                      </div>
                    ))
                  )}

                  <div className="mb-0 fs-14 fw-medium text-dark d-flex align-items-center justify-content-center gap-2 mt-3">
                    Manage Employee Compensation
                    <Link
                      to="/hr/payroll/employee-salaries"
                      className="btn btn-sm btn-icon border bg-light d-flex align-items-center justify-content-center rounded-circle"
                    >
                      <i className="ti ti-arrow-curve-right fs-16"></i>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Batch Processing + 6m Tax & Deduction Trend + 3 Real Statutory Cards */}
      <div className="row mb-4 row-gap-4">
        <div className="col-xxl-4 col-xl-6">
          <div className="card mb-0 h-100 overflow-hidden">
            <div className="card-body d-flex flex-column justify-content-between">
              <div>
                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                  <h2 className="mb-0 card-title">Batch Processing Status</h2>
                  <Link to="/hr/payroll/runs" className="border btn btn-white btn-sm">
                    View Runs
                  </Link>
                </div>
                <div className="mb-3">
                  <p className="mb-1 fs-13 text-muted">Combined Total</p>
                  <h2 className="d-flex align-items-center gap-2 flex-wrap mb-0">
                    <span>{formatCurrency(batchProcessing.combinedTotal)}</span>
                    <span className="badge badge-soft-success fs-12 border border-success rounded-pill">
                      {batchProcessing.totalRunsCount} Run{batchProcessing.totalRunsCount === 1 ? "" : "s"}
                    </span>
                  </h2>
                </div>

                <div className="d-flex justify-content-center my-2">
                  <div id="process-chart" style={{ width: "160px", height: "160px", maxWidth: "100%" }}>
                    {isMounted && (
                      <Suspense
                        fallback={
                          <div className="h-40 flex items-center justify-center text-muted-foreground text-xs">
                            Loading chart...
                          </div>
                        }
                      >
                        <Chart
                          options={processRadialOptions}
                          series={[batchProcessing.processedPercent || 0]}
                          type="radialBar"
                          height={160}
                          width={160}
                        />
                      </Suspense>
                    )}
                  </div>
                </div>

                {(() => {
                  const ft = batchProcessing.breakdown?.fullTime || { count: 0, total: 0 };
                  const pt = batchProcessing.breakdown?.partTime || { count: 0, total: 0 };
                  const ci = batchProcessing.breakdown?.contractAndIntern || { count: 0, total: 0 };
                  const totalAmt = Math.max(1, Number(ft.total || 0) + Number(pt.total || 0) + Number(ci.total || 0));
                  const rows = [
                    { key: "ft", label: "Full-Time", color: "#F26522", count: ft.count || 0, total: ft.total || 0 },
                    { key: "pt", label: "Part-Time", color: "#0ea5e9", count: pt.count || 0, total: pt.total || 0 },
                    { key: "ci", label: "Contract / Intern", color: "#8b5cf6", count: ci.count || 0, total: ci.total || 0 },
                  ];
                  return (
                    <div className="d-flex flex-column gap-3 mt-3">
                      {rows.map((row) => {
                        const pct = row.total > 0 ? Math.min(100, Math.max(6, Math.round((row.total / totalAmt) * 100))) : 0;
                        return (
                          <div key={row.key} className="w-100" style={{ minWidth: 0 }}>
                            <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                              <span className="d-flex align-items-center gap-2 fs-13 text-gray-9 text-truncate">
                                <span
                                  className="rounded-circle flex-shrink-0"
                                  style={{ width: 9, height: 9, backgroundColor: row.color, display: "inline-block" }}
                                />
                                <span className="fw-medium">{row.label}</span>
                                <span className="text-muted fs-12">({row.count})</span>
                              </span>
                              <span className="fs-13 fw-semibold text-dark flex-shrink-0">
                                {formatCurrency(row.total)}
                              </span>
                            </div>
                            <div
                              className="w-100 rounded-pill overflow-hidden"
                              style={{ height: 8, backgroundColor: "rgba(148, 163, 184, 0.2)" }}
                            >
                              <div
                                className="h-100 rounded-pill"
                                style={{ width: `${pct}%`, backgroundColor: row.color, transition: "width 0.3s ease" }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              <div className="d-flex align-items-center justify-content-between gap-2 mt-3 pt-2 border-top fs-12 text-muted">
                <span>Completed Runs: {batchProcessing.completedRunsCount || 0}</span>
                <span>Total Runs: {batchProcessing.totalRunsCount || 0}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 6 Months Tax & Deduction Trend */}
        <div className="col-xxl-4 col-xl-6">
          <div className="card mb-0 h-100">
            <div className="card-body">
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-2">
                <h2 className="mb-0 card-title">6 Months Tax & Deduction Trend</h2>
              </div>
              <div id="chart-trend">
                {isMounted && (
                  <Suspense
                    fallback={
                      <div className="h-48 flex items-center justify-center text-muted-foreground text-xs">
                        Loading chart...
                      </div>
                    }
                  >
                    <Chart
                      options={trendLineOptions}
                      series={trendLineSeries}
                      type="line"
                      height={305}
                      width="100%"
                    />
                  </Suspense>
                )}
              </div>
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-2">
                <h3 className="mb-0 d-flex align-items-center gap-2 fs-16">
                  {formatCurrency(deductionTrend.sixMonthTotalDeductions)}
                </h3>
                <div className="d-flex align-items-center gap-3">
                  <p className="mb-0 fs-12 d-flex align-items-center gap-1">
                    <span className="square-icon rounded-circle bg-secondary">
                      <i className="ti ti-check text-white fs-9"></i>
                    </span>{" "}
                    Deductions
                  </p>
                  <p className="mb-0 fs-12 d-flex align-items-center gap-1">
                    <span className="square-icon rounded-circle bg-primary">
                      <i className="ti ti-check text-white fs-9"></i>
                    </span>{" "}
                    Tax / TDS
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3 Real Statutory & Deduction Cards */}
        <div className="col-xxl-4">
          <div className="row row-gap-4">
            {statutoryCards.map((card, idx) => (
              <div className="col-xxl-12 col-xl-4" key={card.key || idx}>
                <Link to={card.href || "/hr/payroll"} className="card mb-0 text-decoration-none">
                  <div className="card-body">
                    <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2">
                      <div>
                        <h4 className="mb-1 fs-14 text-dark">{card.title}</h4>
                        <p className="mb-0 fs-12 text-muted">{card.subtitle}</p>
                      </div>
                      <div style={{ width: 100, height: 45 }}>
                        {isMounted && (
                          <Suspense fallback={null}>
                            <Chart
                              options={{
                                chart: { height: 45, width: 100, type: "bar", sparkline: { enabled: true } },
                                colors: [sparkColors[idx % sparkColors.length]],
                                plotOptions: { bar: { columnWidth: "50%", borderRadius: 2 } },
                              }}
                              series={[{ data: card.sparkline || [0, 0, 0, 0, 0, 0] }]}
                              type="bar"
                              height={45}
                              width={100}
                            />
                          </Suspense>
                        )}
                      </div>
                    </div>
                    <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap border-top pt-2 mt-2">
                      <p className="mb-0 fs-12 text-muted">
                        Per {card.key === "loans_emi" ? "Loan" : "Employee"} Avg
                      </p>
                      <p className="mb-0 fs-13 fw-semibold text-dark">
                        {formatCurrency(card.perEmployeeAvg || 0)}
                      </p>
                    </div>
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Payroll Processing Pipeline + AI Payroll Assistant */}
      <div className="row mb-4 row-gap-4">
        <div className="col-xl-6 d-flex">
          <div className="card flex-fill mb-0">
            <div className="card-body">
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-4">
                <h2 className="mb-0 card-title">Payroll Processing Pipeline</h2>
                <span className="badge badge-soft-primary border fs-12 rounded-pill">
                  {pipeline.completedSteps} of {pipeline.totalSteps} Completed
                </span>
              </div>

              <div className="mb-4">
                <h3 className="fs-14 d-flex align-items-center justify-content-between mb-1">
                  Overall Progress{" "}
                  <span className="fs-13 fw-normal text-muted">({pipeline.progressPercent}%)</span>
                </h3>
                <div className="progress progress-pill-secondary">
                  <div
                    className="progress-bar"
                    role="progressbar"
                    style={{ width: `${pipeline.progressPercent}%` }}
                    aria-valuenow={pipeline.progressPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  ></div>
                </div>
              </div>

              {(pipeline.steps || []).map((step: any) => {
                const isDone = step.status === "completed";
                const isRunning = step.status === "in_progress";
                return (
                  <div className="pipline-check mb-2" key={step.id}>
                    <div className="d-flex align-items-center gap-2">
                      <span
                        className={`avatar avatar-sm rounded-circle d-flex align-items-center justify-content-center ${
                          isDone
                            ? "bg-success text-white"
                            : isRunning
                            ? "bg-info text-white"
                            : "bg-light text-muted"
                        }`}
                      >
                        <i
                          className={`ti ${
                            isDone ? "ti-check" : isRunning ? "ti-loader-2" : "ti-clock"
                          } fs-14`}
                        ></i>
                      </span>
                      <div>
                        <h3 className="mb-1 fs-14">{step.title}</h3>
                        <p className="mb-0 fs-12 text-muted">{step.description}</p>
                      </div>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      <span
                        className={`badge d-inline-flex align-items-center gap-1 rounded-pill ${
                          isDone
                            ? "badge-soft-success"
                            : isRunning
                            ? "badge-soft-info"
                            : "bg-light text-dark"
                        }`}
                      >
                        <i
                          className={`ti ti-circle-filled fs-6 ${
                            isDone ? "text-success" : isRunning ? "text-info" : "text-dark"
                          }`}
                        ></i>
                        {isDone ? "Completed" : isRunning ? "In Progress" : "Pending"}
                      </span>
                    </div>
                  </div>
                );
              })}

              <div className="d-flex align-items-center gap-2 flex-sm-row flex-column mt-4">
                <Link
                  to="/hr/payroll/runs"
                  className="btn btn-primary-gradient d-flex align-items-center justify-content-center gap-1 w-100 rounded-pill"
                >
                  <i className="ti ti-loader-3"></i> Manage Payroll Runs
                </Link>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="btn btn-outline-primary d-flex align-items-center justify-content-center gap-1 w-100 rounded-pill"
                >
                  <i className="ti ti-file-export"></i> Export Report
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* AI Payroll Assistant */}
        <div className="col-xl-6 d-flex">
          <div className="card flex-fill bg-linear-gradient mb-0">
            <div className="card-body d-flex flex-column align-items-start justify-content-between">
              <div className="w-100">
                <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-4">
                  <div className="d-flex align-items-center gap-2">
                    <div className="avatar avatar-xl bg-dark rounded-circle">
                      <i className="ti ti-robot fs-24"></i>
                    </div>
                    <div>
                      <h4 className="mb-1 sub-title">How can I help you today</h4>
                      <p className="mb-0">AI Payroll Assistant</p>
                    </div>
                  </div>
                  <span className="badge bg-success d-inline-flex align-items-center gap-1 rounded-pill">
                    <i className="ti ti-point-filled text-white fs-6 lh-0"></i> Online
                  </span>
                </div>

                <div>
                  <h4 className="mb-2 fs-16 card-title">Quick Actions</h4>
                  <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
                    <button
                      type="button"
                      onClick={() => handleSendAi("Explain PF, ESI, and TDS payroll compliance breakdown.")}
                      className="click-tag"
                    >
                      PF & TDS Compliance
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendAi("Summarize payroll salary calculation and tax deductions.")}
                      className="click-tag"
                    >
                      Salary & Tax Breakdown
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendAi("What checks should HR verify before publishing payslips?")}
                      className="click-tag"
                    >
                      Pre-Run Checklist
                    </button>
                  </div>

                  <div
                    className="card bg-transparent border rounded-md mb-4"
                    style={{ maxHeight: 240, overflowY: "auto" }}
                  >
                    <div className="card-body">
                      {aiMessages.map((msg, idx) => (
                        <div key={idx} className={idx > 0 ? "mt-2 pt-2 border-top" : ""}>
                          <span className="d-flex align-items-center gap-2 mb-1 text-primary fs-12 fw-semibold">
                            <i className={msg.sender === "ai" ? "ti ti-sparkles fs-14" : "ti ti-user fs-14"}></i>
                            {msg.sender === "ai" ? "AI Assistant" : "You"}
                          </span>
                          <p className="mb-0 fs-13" style={{ whiteSpace: "pre-wrap" }}>
                            {msg.text}
                          </p>
                        </div>
                      ))}
                      {aiMutation.isPending && (
                        <p className="text-muted fs-12 mt-2 mb-0">Thinking...</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="w-100">
                <form
                  className="chat-input-item mt-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendAi();
                  }}
                >
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Ask me anything about payroll, PF, or TDS..."
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                  />
                  <button type="submit" className="btn btn-icon" disabled={aiMutation.isPending}>
                    <i className="ti ti-send"></i>
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
