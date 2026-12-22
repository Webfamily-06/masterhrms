'use client';

import { useState, useEffect, lazy, Suspense, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Link } from "@/src/lib/router-compat";
import { EmptyState } from "@/components/system-states/empty-state";
import { CsvIcon } from "@/components/ui/document-export-icons";
import { DashboardScopeStyles } from "@/components/dashboard/dashboard-scope-styles";
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CalendarClock,
  ChevronsRight,
  Clock,
  Contact,
  ExternalLink,
  Files,
  FileText,
  Home,
  Hourglass,
  MapPin,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  User,
  UserCheck,
  Users,
} from "lucide-react";

const Chart = lazy(() => import("react-apexcharts"));

type PeriodOption = "all" | "30d" | "90d" | "12m";

const PERIOD_LABELS: Record<PeriodOption, string> = {
  all: "All Time",
  "30d": "Last 30 Days",
  "90d": "Last 90 Days",
  "12m": "Last 12 Months",
};

function formatShortDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
}

function formatTimeRange(dateStr?: string | null, durationMinutes = 45): string {
  if (!dateStr) return "—";
  const start = new Date(dateStr);
  if (Number.isNaN(start.getTime())) return "—";
  const end = new Date(start.getTime() + durationMinutes * 60000);
  const fmt = (d: Date) =>
    d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
  return `${fmt(start)} - ${fmt(end)}`;
}

function formatMonthDay(dateStr?: string | null): { month: string; day: string } {
  if (!dateStr) return { month: "—", day: "--" };
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return { month: "—", day: "--" };
  return {
    month: d.toLocaleDateString("en-US", { month: "short" }),
    day: String(d.getDate()).padStart(2, "0"),
  };
}

function formatEmploymentLabel(raw?: string | null): string {
  const s = String(raw || "full_time").toLowerCase();
  const map: Record<string, string> = {
    full_time: "Full-Time",
    part_time: "Part-Time",
    contract: "Contract",
    intern: "Internship",
    temporary: "Temporary",
    remote: "Remote",
    hybrid: "Hybrid",
  };
  return map[s] || raw || "Full-Time";
}

function getStageBadgeClass(stage?: string): string {
  const s = String(stage || "applied").toLowerCase();
  if (["hired", "joined", "onboarded"].includes(s)) return "badge-soft-success text-success";
  if (["offer", "offered"].includes(s)) return "badge-soft-info text-info";
  if (["interview", "interviewing", "interviewed"].includes(s)) return "badge-purple-transparent text-purple";
  if (["shortlisted", "screening", "assessment"].includes(s)) return "badge-secondary-transparent text-secondary";
  if (["rejected", "declined", "withdrawn"].includes(s)) return "badge-danger-transparent text-danger";
  return "badge-soft-primary text-primary";
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function RecruitmentDashboardView() {
  const [isMounted, setIsMounted] = useState(false);
  const [period, setPeriod] = useState<PeriodOption>("all");

  // Filters
  const [deptFilter, setDeptFilter] = useState("all");
  const [jobSearch, setJobSearch] = useState("");
  const [jobTypeFilter, setJobTypeFilter] = useState("all");

  // AI Assistant state
  const [aiMessage, setAiMessage] = useState("");
  const [aiMessages, setAiMessages] = useState<Array<{ sender: "ai" | "user"; text: string }>>([
    {
      sender: "ai",
      text: "Welcome to your AI Recruitment Assistant. Ask about candidate pipelines, job descriptions, or hiring metrics.",
    },
  ]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const { data: recData, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["dashboard-recruitment-realtime", period],
    queryFn: async () => {
      const res: any = await api.get(`/dashboard/recruitment?period=${encodeURIComponent(period)}`);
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
        "I have analyzed your recruitment pipeline metrics.";
      setAiMessages((prev) => [...prev, { sender: "ai", text: replyText }]);
    },
    onError: () => {
      setAiMessages((prev) => [
        ...prev,
        { sender: "ai", text: "Unable to reach AI assistant right now. Please try again shortly." },
      ]);
    },
  });

  const tenant = recData?.tenant || {};
  const careersUrl: string = recData?.careersUrl || "/careers";
  const careerPortal = recData?.careerPortal || {
    publishedJobsCount: 0,
    totalOpenings: 0,
    careerApplicantsCount: 0,
    hiringDepartmentsCount: 0,
  };
  const kpis = recData?.kpis || {
    openPositions: 0,
    totalOpenings: 0,
    totalCandidates: 0,
    interviewsToday: 0,
    interviewsUpcoming: 0,
    offersReleased: 0,
    offersAccepted: 0,
    hiredCount: 0,
    offerAcceptanceRate: 0,
    overallHireRate: 0,
    avgTimeToHireDays: 0,
  };
  const hiringAnalysis: Array<any> = Array.isArray(recData?.hiringAnalysisByDept)
    ? recData.hiringAnalysisByDept
    : [];
  const stagePerformance: Array<any> = Array.isArray(recData?.stagePerformance)
    ? recData.stagePerformance
    : [];
  const avgHireTime = recData?.avgHireTime || {
    avgDays: 0,
    monthlySeries: [],
    stageAverages: {
      applyToInterviewDays: 0,
      interviewToOfferDays: 0,
      offerToHireDays: 0,
    },
  };
  const upcomingInterviews: Array<any> = Array.isArray(recData?.upcomingInterviews)
    ? recData.upcomingInterviews
    : [];
  const recentApplications: Array<any> = Array.isArray(recData?.recentApplications)
    ? recData.recentApplications
    : [];
  const activeJobOpenings: Array<any> = Array.isArray(recData?.activeJobOpenings)
    ? recData.activeJobOpenings
    : [];
  const departments: Array<{ id: string; name: string }> = Array.isArray(recData?.departments)
    ? recData.departments
    : [];

  const filteredAnalysis = useMemo(() => {
    if (deptFilter === "all") return hiringAnalysis;
    return hiringAnalysis.filter(
      (row) => row.departmentId === deptFilter || row.departmentName === deptFilter
    );
  }, [hiringAnalysis, deptFilter]);

  const filteredOpenings = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return activeJobOpenings.filter((job) => {
      const matchesDept =
        deptFilter === "all" || job.departmentId === deptFilter || job.departmentName === deptFilter;
      const matchesType =
        jobTypeFilter === "all" ||
        String(job.employmentType).toLowerCase() === jobTypeFilter.toLowerCase();
      const matchesSearch =
        !q ||
        String(job.title).toLowerCase().includes(q) ||
        String(job.jobCode).toLowerCase().includes(q) ||
        String(job.location).toLowerCase().includes(q) ||
        String(job.departmentName).toLowerCase().includes(q);
      return matchesDept && matchesType && matchesSearch;
    });
  }, [activeJobOpenings, deptFilter, jobTypeFilter, jobSearch]);

  const hireGaugeValue = useMemo(() => {
    if (kpis.totalCandidates === 0) return 0;
    return Math.min(100, Math.max(5, Math.round(kpis.offerAcceptanceRate || kpis.overallHireRate)));
  }, [kpis.totalCandidates, kpis.offerAcceptanceRate, kpis.overallHireRate]);

  const recruitmentChartOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: {
        type: "radialBar",
        height: 220,
        sparkline: { enabled: true },
      },
      plotOptions: {
        radialBar: {
          startAngle: -100,
          endAngle: 100,
          hollow: { size: "65%" },
          track: { background: "#e9ecef", strokeWidth: "97%" },
          dataLabels: { name: { show: false }, value: { show: false } },
        },
      },
      colors: ["#FF7028"],
      labels: ["Offer Acceptance"],
    }),
    []
  );

  const avgHireMonths: string[] = useMemo(
    () => (avgHireTime.monthlySeries || []).map((m: any) => m.label),
    [avgHireTime.monthlySeries]
  );

  const avgHireTimeOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: {
        type: "bar",
        height: 220,
        toolbar: { show: false },
      },
      plotOptions: {
        bar: {
          horizontal: false,
          columnWidth: "45%",
          borderRadius: 4,
        },
      },
      colors: ["#0b4c5f", "#3e6f7c"],
      xaxis: {
        categories: avgHireMonths.length > 0 ? avgHireMonths : ["—"],
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: { show: true, labels: { formatter: (val: number) => `${val}` } },
      grid: { strokeDashArray: 4 },
      legend: { position: "bottom", fontSize: "12px" },
      dataLabels: { enabled: false },
    }),
    [avgHireMonths]
  );

  const avgHireTimeSeries = useMemo(() => {
    const rows = avgHireTime.monthlySeries || [];
    return [
      { name: "Avg Days to Hire", data: rows.map((m: any) => Number(m.avgDays || 0)) },
      { name: "Hired Candidates", data: rows.map((m: any) => Number(m.hiredCount || 0)) },
    ];
  }, [avgHireTime.monthlySeries]);

  const handleSendAi = (customPrompt?: string) => {
    const promptText = (customPrompt ?? aiMessage).trim();
    if (!promptText || aiMutation.isPending) return;
    setAiMessages((prev) => [...prev, { sender: "user", text: promptText }]);
    if (!customPrompt) setAiMessage("");
    aiMutation.mutate(promptText);
  };

  const handleExportCsv = () => {
    const headers = [
      "Job Code",
      "Title",
      "Department",
      "Location",
      "Employment Type",
      "Openings",
      "Applicants",
      "Published Date",
    ];
    const rows = activeJobOpenings.map((j) =>
      [
        j.jobCode,
        j.title,
        j.departmentName,
        j.location,
        formatEmploymentLabel(j.employmentType),
        j.openingsCount,
        j.applicantsCount,
        formatShortDate(j.publishedAt),
      ]
        .map(escapeCsvCell)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `recruitment-openings-${tenant.slug || "org"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Recruitment report exported");
  };

  const stageStyles = [
    { avatar: "bg-primary-gradient", Icon: Contact, progress: "progress-pill-primary", barClass: "" },
    { avatar: "bg-secondary-gradient", Icon: Hourglass, progress: "progress-pill-secondary", barClass: "" },
    { avatar: "bg-dark-gradient", Icon: Calendar, progress: "progress-pill-dark", barClass: "dark-progress" },
    { avatar: "bg-info-gradient", Icon: FileText, progress: "progress-pill-info", barClass: "" },
    { avatar: "bg-success-gradient", Icon: UserCheck, progress: "progress-pill-success", barClass: "" },
  ];

  return (
    <div className="dashboard-scope w-full min-w-0 page-enter">
      <DashboardScopeStyles />
      <div className="content">
        {/* Breadcrumb & Top Bar */}
        <div className="d-md-flex d-block align-items-center justify-content-between page-breadcrumb mb-3">
          <div className="my-auto mb-2">
            <h2 className="mb-1">Recruitment Dashboard</h2>
            <nav>
              <ol className="breadcrumb mb-0">
                <li className="breadcrumb-item">
                  <Link to="/hr/dashboard"><Home className="size-3.5 inline-block" /></Link>
                </li>
                <li className="breadcrumb-item">
                  <Link to="/hr/recruitment">Recruitment</Link>
                </li>
                <li className="breadcrumb-item active" aria-current="page">Recruitment Dashboard</li>
              </ol>
            </nav>
          </div>

          <div className="d-flex my-xl-auto right-content align-items-center flex-wrap gap-2">
            <div className="mb-2">
              <select
                aria-label="Filter period"
                className="form-select"
                value={period}
                onChange={(e) => setPeriod(e.target.value as PeriodOption)}
              >
                <option value="all">All Time</option>
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 90 Days</option>
                <option value="12m">Last 12 Months</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn btn-white border d-inline-flex align-items-center mb-2"
            >
              <CsvIcon className="size-3.5 me-1.5" /> Export CSV
            </button>
            <a
              href={careersUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-outline-primary d-inline-flex align-items-center mb-2"
            >
              <ExternalLink className="size-3.5 me-1" /> Careers Portal ({careerPortal.careerApplicantsCount})
            </a>
            <Link
              to="/hr/recruitment/job-postings"
              className="btn btn-primary-gradient mb-2 d-inline-flex align-items-center gap-1 text-decoration-none"
            >
              <Plus className="size-3.5" /> Add New Job
            </Link>
            <button
              type="button"
              onClick={() => refetch()}
              className="btn btn-white border mb-2"
              title="Refresh live data"
            >
              <RefreshCw className={`size-4 ${isFetching ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Row 1: Hiring Analysis + 4 KPIs & Recruitment Overview + Quick Reminder */}
        <div className="row">
          <div className="col-xl-8">
            <div className="card position-relative analysis-card">
              <div className="card-body">
                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                  <div>
                    <h3 className="mb-0 card-title">Candidates Hiring Analysis</h3>
                    <p className="text-muted fs-12 mb-0">
                      Live funnel metrics across {tenant.name || "your organization"} ({PERIOD_LABELS[period]})
                    </p>
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <select
                      aria-label="Filter by department"
                      className="form-select form-select-sm"
                      value={deptFilter}
                      onChange={(e) => setDeptFilter(e.target.value)}
                    >
                      <option value="all">All Departments</option>
                      {departments.map((dept) => (
                        <option key={dept.id} value={dept.id}>
                          {dept.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="table-responsive candidates-table">
                  <table className="table table-nowrap table-borderless mb-0">
                    <thead>
                      <tr>
                        <th className="fw-bold bg-white px-2 ps-0">Department</th>
                        <th className="fw-normal bg-white px-2">Open Jobs</th>
                        <th className="fw-normal bg-white px-2">Applicants</th>
                        <th className="fw-normal bg-white px-2">Shortlisted</th>
                        <th className="fw-normal bg-white px-2">Interviewed</th>
                        <th className="fw-normal bg-white px-2">Offered</th>
                        <th className="fw-normal bg-white px-2">Hired</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoading ? (
                        <tr>
                          <td colSpan={7} className="text-center py-4 text-muted">
                            Loading department hiring funnel...
                          </td>
                        </tr>
                      ) : filteredAnalysis.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-4 text-muted">
                            No department job postings or applicants recorded yet.{" "}
                            <Link to="/hr/recruitment/job-postings/new" className="text-primary fw-medium">
                              Create a job posting
                            </Link>
                          </td>
                        </tr>
                      ) : (
                        filteredAnalysis.map((row) => (
                          <tr key={row.departmentId || row.departmentName}>
                            <td className="px-0 pe-4">
                              <div className="d-flex align-items-center">
                                <div>
                                  <h6 className="fw-semibold mb-1 fs-14">
                                    <Link to="/hr/recruitment/candidates" className="text-dark">
                                      {row.departmentName}
                                    </Link>
                                  </h6>
                                  <span className="fs-12 text-muted">
                                    {row.openJobs} published role{row.openJobs === 1 ? "" : "s"}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="badge badge-soft-dark fs-13 rounded-xxl py-2 px-3">
                                {String(row.openJobs).padStart(2, "0")}
                              </span>
                            </td>
                            <td>
                              <div className="badge bg-primary fs-13 rounded-xxl py-2 px-3">
                                {String(row.applicants).padStart(2, "0")}
                              </div>
                            </td>
                            <td>
                              <div className="badge bg-secondary fs-13 rounded-xxl py-2 px-3">
                                {String(row.shortlisted).padStart(2, "0")}
                              </div>
                            </td>
                            <td>
                              <div className="badge bg-dark fs-13 rounded-xxl py-2 px-3">
                                {String(row.interviewed).padStart(2, "0")}
                              </div>
                            </td>
                            <td>
                              <div className="badge bg-info fs-13 rounded-xxl py-2 px-3">
                                {String(row.offered).padStart(2, "0")}
                              </div>
                            </td>
                            <td>
                              <div className="badge bg-success fs-13 rounded-xxl py-2 px-3">
                                {String(row.hired).padStart(2, "0")}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* 4 Live KPI Cards */}
            <div className="card">
              <div className="card-body py-4">
                <div className="row row-gap-4">
                  <div className="col-lg-3 col-md-6 col-sm-6 border-end">
                    <Link to="/hr/recruitment/job-postings" className="text-decoration-none">
                      <div className="d-flex align-items-center justify-content-center flex-column gap-2">
                        <div className="rounded-3 bg-primary-transparent bg-outline-primary d-flex align-items-center justify-content-center p-2">
                          <Briefcase className="size-5" />
                        </div>
                        <div className="text-center">
                          <h5 className="mb-0 fw-semibold fs-24 mb-1">{kpis.openPositions}</h5>
                          <p className="fs-14 mb-0">Open Positions</p>
                          <span className="fs-12 text-muted">{kpis.totalOpenings} vacancies</span>
                        </div>
                      </div>
                    </Link>
                  </div>

                  <div className="col-lg-3 col-md-6 col-sm-6 border-end">
                    <Link to="/hr/recruitment/candidates" className="text-decoration-none">
                      <div className="d-flex align-items-center justify-content-center flex-column gap-2">
                        <div className="rounded-3 bg-secondary-transparent bg-outline-secondary d-flex align-items-center justify-content-center p-2">
                          <Users className="size-5" />
                        </div>
                        <div className="text-center">
                          <h5 className="mb-0 fw-semibold fs-24 mb-1">
                            {Number(kpis.totalCandidates || 0).toLocaleString()}
                          </h5>
                          <p className="fs-14 mb-0">Total Candidates</p>
                          <span className="fs-12 text-muted">{kpis.hiredCount} hired</span>
                        </div>
                      </div>
                    </Link>
                  </div>

                  <div className="col-lg-3 col-md-6 col-sm-6 border-end">
                    <Link to="/hr/recruitment/interviews" className="text-decoration-none">
                      <div className="d-flex align-items-center justify-content-center flex-column gap-2">
                        <div className="rounded-3 bg-dark-transparent bg-outline-dark d-flex align-items-center justify-content-center p-2">
                          <CalendarClock className="size-5" />
                        </div>
                        <div className="text-center">
                          <h5 className="mb-0 fw-semibold fs-24 mb-1">{kpis.interviewsToday}</h5>
                          <p className="fs-14 mb-0">Interviews Today</p>
                          <span className="fs-12 text-muted">{kpis.interviewsUpcoming} upcoming</span>
                        </div>
                      </div>
                    </Link>
                  </div>

                  <div className="col-lg-3 col-md-6 col-sm-6">
                    <Link to="/hr/recruitment/offers" className="text-decoration-none">
                      <div className="d-flex align-items-center justify-content-center flex-column gap-2">
                        <div className="rounded-3 bg-info-transparent bg-outline-info d-flex align-items-center justify-content-center p-2">
                          <Files className="size-5" />
                        </div>
                        <div className="text-center">
                          <h5 className="mb-0 fw-semibold fs-24 mb-1">{kpis.offersReleased}</h5>
                          <p className="fs-14 mb-0">Offers Released</p>
                          <span className="fs-12 text-muted">{kpis.offersAccepted} accepted</span>
                        </div>
                      </div>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="col-xl-4 d-flex flex-column">
            {/* Recruitment Overview */}
            <div className="card">
              <div className="card-body">
                <div className="pb-2 d-flex align-items-center justify-content-between flex-wrap mb-3 gap-2">
                  <h3 className="mb-0 card-title">Recruitment Overview</h3>
                  <span className="badge badge-soft-primary">{PERIOD_LABELS[period]}</span>
                </div>

                <div className="d-flex justify-content-between align-items-center mb-3">
                  <div className="text-center">
                    <p className="mb-1 fw-medium">Offer Acceptance</p>
                    <h3 className="fw-bold mb-0">{kpis.offerAcceptanceRate}%</h3>
                  </div>
                  <div className="text-center">
                    <p className="mb-1 fw-medium">Overall Hire Rate</p>
                    <h3 className="fw-bold mb-0">{kpis.overallHireRate}%</h3>
                  </div>
                </div>

                <div className="position-relative mx-auto recruitment-chart">
                  {isMounted && (
                    <Suspense
                      fallback={
                        <div style={{ height: 220 }} className="d-flex align-items-center justify-content-center text-muted">
                          Loading chart...
                        </div>
                      }
                    >
                      <Chart
                        options={recruitmentChartOptions}
                        series={[hireGaugeValue]}
                        type="radialBar"
                        height={220}
                      />
                    </Suspense>
                  )}

                  <div
                    className="position-absolute text-center pointer-events-none"
                    style={{ bottom: "26%", left: "50%", transform: "translateX(-50%)" }}
                  >
                    <h2 className="fw-bold mb-0 text-foreground">
                      {Number(kpis.totalCandidates || 0).toLocaleString()}
                    </h2>
                    <p className="mb-0 text-muted-foreground fs-12">Total Applications</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Reminder */}
            <div className="card bg-secondary position-relative overflow-hidden flex-fill">
              <div className="card-body d-flex flex-column justify-content-between z-2">
                <div className="mb-4">
                  <p className="text-white mb-3">Quick Reminder</p>
                  <h3 className="text-white fw-normal fs-20 mb-2">
                    {kpis.interviewsToday > 0
                      ? `You have ${kpis.interviewsToday} Interview${kpis.interviewsToday === 1 ? "" : "s"} Scheduled Today!`
                      : kpis.interviewsUpcoming > 0
                      ? `${kpis.interviewsUpcoming} Upcoming Interview${kpis.interviewsUpcoming === 1 ? "" : "s"} in Pipeline`
                      : "No Interviews Scheduled Today"}
                  </h3>
                  <p className="text-white">
                    {kpis.interviewsUpcoming > 0
                      ? "Review candidate scorecards and join links in Interviews."
                      : "Schedule candidate interviews directly from the Interviews workspace."}
                  </p>
                </div>
                <div>
                  <Link
                    to="/hr/recruitment/interviews"
                    className="btn-primary-gradient rounded-pill d-inline-flex align-items-center gap-2 p-1 ps-3 text-decoration-none"
                  >
                    Manage Interviews
                    <span className="btn btn-sm btn-icon bg-white rounded-circle d-flex align-items-center justify-content-center text-dark">
                      <ChevronsRight className="size-4" />
                    </span>
                  </Link>
                </div>
              </div>
              <img src="/assets/img/bg/bg-05.png" alt="bg" className="img-fluid recruitment-bg" />
            </div>
          </div>
        </div>

        {/* Row 2: AI Assistant + Average Time to Hire + Upcoming Schedules */}
        <div className="row">
          <div className="col-xl-4 d-flex">
            <div className="card flex-fill">
              <div className="card-body d-flex flex-column justify-content-between">
                <div className="mb-3">
                  <div className="d-flex flex-column justify-content-center align-items-center mb-4 gap-2">
                    <img
                      src="/assets/img/robot.png"
                      alt="AI Assistant"
                      className="bg-primary-gradient p-2 rounded-3 mb-2"
                    />
                    <h4 className="mb-0">How can I help you today</h4>
                    <p className="d-flex align-items-center gap-2 mb-0">
                      AI Recruitment Assistant
                      <span className="badge rounded-pill bg-success d-flex align-items-center gap-1">
                        <span className="size-1.5 rounded-full bg-white inline-block" /> Online
                      </span>
                    </p>
                  </div>
                  <div>
                    <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
                      <button
                        type="button"
                        onClick={() =>
                          handleSendAi("Generate a job description for a Senior Full Stack React & Node.js Developer.")
                        }
                        className="click-tag bg-light border text-dark"
                      >
                        Draft Developer JD
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendAi("How should we structure our technical recruitment interviews?")}
                        className="click-tag bg-light border text-dark"
                      >
                        Interview Scorecard Guide
                      </button>
                    </div>
                    <div
                      className="card bg-light border shadow-none rounded-md mb-0"
                      style={{ maxHeight: 220, overflowY: "auto" }}
                    >
                      <div className="card-body space-y-2">
                        {aiMessages.map((msg, idx) => (
                          <div key={idx} className={idx > 0 ? "mt-2 pt-2 border-top" : ""}>
                            <span className="d-flex align-items-center gap-1 mb-1 text-primary fs-12 fw-semibold">
                              {msg.sender === "ai" ? <Sparkles className="size-3.5" /> : <User className="size-3.5" />}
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
                <form
                  className="chat-input-item mt-3 bg-white rounded-pill"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendAi();
                  }}
                >
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Ask me anything about Recruitment"
                    value={aiMessage}
                    onChange={(e) => setAiMessage(e.target.value)}
                  />
                  <button type="submit" className="btn btn-icon" disabled={aiMutation.isPending}>
                    <Send className="size-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* Average Time to Hire */}
          <div className="col-xl-4 d-flex">
            <div className="card flex-fill">
              <div className="card-body d-flex flex-column justify-content-between">
                <div>
                  <div className="pb-2 d-flex align-items-center justify-content-between flex-wrap mb-3 gap-2">
                    <h3 className="mb-0 card-title">Average Time to Hire</h3>
                    <span className="badge badge-soft-dark">
                      {avgHireTime.avgDays > 0 ? `${avgHireTime.avgDays} Days` : "No hires yet"}
                    </span>
                  </div>
                  <div className="chartjs-wrapper-demo avghiretime-chart">
                    {isMounted && (
                      <Suspense
                        fallback={
                          <div style={{ height: 220 }} className="d-flex align-items-center justify-content-center text-muted">
                            Loading chart...
                          </div>
                        }
                      >
                        <Chart
                          options={avgHireTimeOptions}
                          series={avgHireTimeSeries}
                          type="bar"
                          height={220}
                        />
                      </Suspense>
                    )}
                  </div>

                  <div className="d-flex flex-column mb-3 gap-2 mt-2">
                    <div className="d-flex align-items-center justify-content-between">
                      <div className="d-flex align-items-center">
                        <span className="d-block border border-2 h-12 border-secondary border-opacity-100 rounded-5 me-2"></span>
                        <p className="fs-14 mb-0">Apply to First Interview</p>
                      </div>
                      <span className="badge bg-light border rounded-3 fs-13 text-dark">
                        {avgHireTime.stageAverages?.applyToInterviewDays ?? 0}d
                      </span>
                    </div>

                    <div className="d-flex align-items-center justify-content-between">
                      <div className="d-flex align-items-center">
                        <span className="d-block border border-2 h-12 border-secondary border-opacity-75 rounded-5 me-2"></span>
                        <p className="fs-14 mb-0">Interview to Offer</p>
                      </div>
                      <span className="badge bg-light border rounded-3 fs-13 text-dark">
                        {avgHireTime.stageAverages?.interviewToOfferDays ?? 0}d
                      </span>
                    </div>

                    <div className="d-flex align-items-center justify-content-between">
                      <div className="d-flex align-items-center">
                        <span className="d-block border border-2 h-12 border-secondary border-opacity-50 rounded-5 me-2"></span>
                        <p className="fs-14 mb-0">Offer to Acceptance</p>
                      </div>
                      <span className="badge bg-light border rounded-3 fs-13 text-dark">
                        {avgHireTime.stageAverages?.offerToHireDays ?? 0}d
                      </span>
                    </div>
                  </div>
                </div>
                <div className="bg-soft-transparent-success rounded-3 text-start w-100 p-2 d-flex align-items-center gap-2 text-dark fs-13">
                  <div className="avatar avatar-md rounded-3 bg-success flex-shrink-0 p-0 d-flex align-items-center justify-content-center text-white">
                    <Clock className="size-4" />
                  </div>
                  {avgHireTime.avgDays > 0
                    ? `Org average across hired candidates: ${avgHireTime.avgDays} days`
                    : "Computed from live candidate, interview & offer timestamps"}
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Schedules */}
          <div className="col-xl-4 d-flex">
            <div className="card flex-fill">
              <div className="card-body d-flex flex-column justify-content-between">
                <div>
                  <div className="pb-2 d-flex align-items-center justify-content-between flex-wrap mb-3 gap-2">
                    <h3 className="mb-0 card-title">Upcoming Schedules</h3>
                    <span className="badge badge-soft-primary">
                      {upcomingInterviews.length} Scheduled
                    </span>
                  </div>

                  {upcomingInterviews.length === 0 ? (
                    <EmptyState compact title="No upcoming interviews scheduled." description="" />
                  ) : (
                    upcomingInterviews.slice(0, 5).map((iv) => {
                      const md = formatMonthDay(iv.scheduledAt);
                      return (
                        <div
                          key={iv.id}
                          className="d-flex align-items-center justify-content-between mb-3 pb-2 border-bottom"
                        >
                          <div className="d-flex align-items-center gap-2">
                            <div className="date-card border rounded-3">
                              <p className="m-0 fs-13">{md.month}</p>
                              <h4>{md.day}</h4>
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <h6 className="fs-14 fw-medium text-truncate mb-1">
                                <Link to={`/hr/recruitment/interviews/${iv.id}`} className="text-dark">
                                  {iv.candidateName} — {iv.jobTitle}
                                </Link>
                              </h6>
                              <p className="fs-12 text-muted mb-0">
                                <Clock className="size-3 me-1 inline-block" />
                                {formatTimeRange(iv.scheduledAt, iv.durationMinutes)} • {iv.roundName}
                              </p>
                            </div>
                          </div>
                          <span className="badge badge-soft-info text-capitalize">
                            {iv.mode || "virtual"}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                <Link to="/hr/recruitment/interviews" className="btn btn-primary-gradient w-100 mt-1">
                  View All Schedules
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Row 3: Stage Performance */}
        <div className="col-xl-12 mb-4">
          <div className="card">
            <div className="card-body">
              <div className="pb-2 d-flex align-items-center justify-content-between flex-wrap mb-3 gap-2">
                <h3 className="mb-0 card-title">Stage Performance</h3>
                <Link to="/hr/recruitment/pipeline" className="btn btn-sm btn-white border">
                  Open Kanban Pipeline <ArrowRight className="size-3.5 ms-1 inline-block" />
                </Link>
              </div>

              <div className="row flex-wrap g-3 row-cols-1 row-cols-sm-2 row-cols-md-2 row-cols-lg-3 row-cols-xl-3 row-cols-xxl-5 performance-card">
                {stagePerformance.map((stage, idx) => {
                  const styleCfg = stageStyles[idx % stageStyles.length];
                  const StageIcon = styleCfg.Icon;
                  return (
                    <div className="col" key={stage.key}>
                      <div className="card shadow-none mb-0 flex-fill">
                        <div className="card-body">
                          <div className="d-flex align-items-center justify-content-between mb-4">
                            <div>
                              <p className="fw-semibold text-truncate mb-0">{stage.label}</p>
                            </div>
                            <div className={`avatar avatar-lg ${styleCfg.avatar} rounded-4 flex-shrink-0 d-flex align-items-center justify-content-center`}>
                              <StageIcon className="size-6 text-white" />
                            </div>
                          </div>
                          <div>
                            <h2 className="mb-2">{Number(stage.count || 0).toLocaleString()}</h2>
                            <p className="fs-14 d-flex align-items-center justify-content-between mb-1">
                              {idx === 0 ? "Total Funnel" : "Conversion rate"}{" "}
                              <span className="fs-13 fw-normal">{stage.percentage}%</span>
                            </p>
                            <div className={`progress ${styleCfg.progress}`}>
                              <div
                                className={`progress-bar ${styleCfg.barClass}`}
                                role="progressbar"
                                style={{ width: `${Math.min(100, Number(stage.percentage || 0))}%` }}
                                aria-valuenow={Number(stage.percentage || 0)}
                                aria-valuemin={0}
                                aria-valuemax={100}
                              ></div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Row 4: Recent Applications + Active Job Openings (Synced 1:1 with Careers) */}
        <div className="row">
          <div className="col-xxl-4 d-flex">
            <div className="card flex-fill">
              <div className="card-body d-flex flex-column justify-content-between">
                <div>
                  <div className="pb-2 d-flex align-items-center justify-content-between flex-wrap mb-3 gap-2">
                    <h3 className="mb-0 card-title">Recent Applications</h3>
                    <span className="badge badge-soft-primary">Careers & ATS</span>
                  </div>

                  {recentApplications.length === 0 ? (
                    <EmptyState compact title="No candidate applications submitted yet." description="" />
                  ) : (
                    recentApplications.slice(0, 4).map((c) => (
                      <div key={c.id} className="border bg-light rounded-3 p-3 mb-3">
                        <div className="d-flex justify-content-between align-items-center gap-2">
                          <div className="d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
                            <span className="avatar avatar-rounded flex-shrink-0 bg-primary text-white fw-semibold d-flex align-items-center justify-content-center">
                              {String(c.fullName || "C").charAt(0).toUpperCase()}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <h6 className="text-truncate mb-1">
                                <Link to={`/hr/recruitment/candidates/${c.id}`} className="text-dark">
                                  {c.fullName}
                                </Link>
                              </h6>
                              <p className="fs-12 text-muted mb-0 text-truncate">
                                {c.jobTitle} • {c.sourceName}
                              </p>
                            </div>
                          </div>
                          <span className={`badge d-flex align-items-center gap-1 text-capitalize ${getStageBadgeClass(c.stage)}`}>
                            {String(c.stage || "applied").replace(/_/g, " ")}
                          </span>
                        </div>
                        <div className="d-flex align-items-center justify-content-between border-top mt-2 pt-2">
                          <p className="fs-12 mb-0">
                            <User className="size-3.5 me-1 inline-block" />
                            {c.yearsOfExperience} yrs exp
                          </p>
                          <p className="fs-12 mb-0">
                            <Calendar className="size-3.5 me-1 inline-block" />Applied: {formatShortDate(c.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <Link to="/hr/recruitment/candidates" className="btn btn-primary-gradient w-100 mt-2">
                  View All Candidates
                </Link>
              </div>
            </div>
          </div>

          <div className="col-xxl-8">
            <div className="card openings-table">
              <div className="card-body pb-2">
                <div className="pb-2 d-flex align-items-center justify-content-between flex-wrap gap-2">
                  <div>
                    <h3 className="mb-0 card-title">Active Job Openings (Synced with Careers)</h3>
                    <p className="text-muted fs-12 mb-0">
                      Live published postings visible on {careersUrl}
                    </p>
                  </div>
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      style={{ width: 180 }}
                      placeholder="Search jobs..."
                      value={jobSearch}
                      onChange={(e) => setJobSearch(e.target.value)}
                    />
                    <select
                      aria-label="Filter job type"
                      className="form-select form-select-sm"
                      style={{ width: 130 }}
                      value={jobTypeFilter}
                      onChange={(e) => setJobTypeFilter(e.target.value)}
                    >
                      <option value="all">All Types</option>
                      <option value="full_time">Full-Time</option>
                      <option value="part_time">Part-Time</option>
                      <option value="contract">Contract</option>
                      <option value="intern">Internship</option>
                    </select>
                    <Link
                      to="/hr/recruitment/job-postings"
                      className="btn btn-white border btn-sm d-inline-flex align-items-center"
                    >
                      View All
                    </Link>
                  </div>
                </div>
              </div>
              <div className="table-responsive">
                <table className="table table-nowrap mb-0">
                  <thead>
                    <tr>
                      <th>Job ID</th>
                      <th>Published</th>
                      <th>Job Title</th>
                      <th>Location</th>
                      <th>Department</th>
                      <th>Applicants</th>
                      <th>Careers Link</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOpenings.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-4 text-muted"><EmptyState compact title="No published job openings match the selected filters." description="" className="my-0 border-0 rounded-none bg-transparent" /></td>
                      </tr>
                    ) : (
                      filteredOpenings.map((job) => (
                        <tr key={job.id}>
                          <td>
                            <Link to={`/hr/recruitment/job-postings/${job.id}`} className="text-primary fw-medium">
                              {job.jobCode}
                            </Link>
                          </td>
                          <td>
                            <h6 className="fw-normal mb-0 fs-13">
                              <Calendar className="size-3.5 me-1 inline-block" />
                              {formatShortDate(job.publishedAt)}
                            </h6>
                          </td>
                          <td>
                            <h6 className="fw-medium mb-1">
                              <Link to={`/hr/recruitment/job-postings/${job.id}`} className="text-dark">
                                {job.title}
                              </Link>
                            </h6>
                            <div className="d-flex align-items-center gap-1 flex-wrap">
                              <span className="badge badge-soft-info fs-11">
                                {formatEmploymentLabel(job.employmentType)}
                              </span>
                              <span className="badge badge-soft-success fs-11">
                                {job.openingsCount} opening{job.openingsCount === 1 ? "" : "s"}
                              </span>
                            </div>
                          </td>
                          <td>
                            <h6 className="fw-normal mb-0 fs-13">
                              <MapPin className="size-3.5 me-1 inline-block" />
                              {job.location}
                            </h6>
                          </td>
                          <td>
                            <p className="mb-0">{job.departmentName}</p>
                          </td>
                          <td>
                            <Link to="/hr/recruitment/candidates" className="text-dark fw-semibold">
                              <User className="size-3.5 me-1 inline-block" />
                              {job.applicantsCount}
                            </Link>
                          </td>
                          <td>
                            <a
                              href={job.careerDetailUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                            >
                              <ExternalLink className="size-3.5" /> Careers
                            </a>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
