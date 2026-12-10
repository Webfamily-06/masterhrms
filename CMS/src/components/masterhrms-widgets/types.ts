export type WhosOutReason = "vacation" | "sick" | "parental" | "travel";

export interface MasterHrmsWhosOutPerson {
  id: string;
  name: string;
  avatarUrl: string | null;
  reason: WhosOutReason;
  leaveTypeName: string;
  back: string;
}

export interface MasterHrmsWhosOutPage {
  label: string;
  date: string;
  people: MasterHrmsWhosOutPerson[];
}

export interface MasterHrmsWhosOutData {
  staffCount: number;
  pages: MasterHrmsWhosOutPage[];
}

export interface MasterHrmsPayrollRunData {
  runId: string | null;
  periodLabel: string;
  payDateLabel: string;
  currency: string;
  grossAmount: number;
  netAmount: number;
  headcount: number;
  cutoffSeconds: number;
  approved: boolean;
  status: string;
  exceptions: string[];
}

export interface MasterHrmsLeaveQueueItem {
  id: string;
  employeeId: string;
  employeeName: string;
  avatarUrl: string | null;
  departmentName: string;
  kind: string;
  range: string;
  daysCount: number;
  dayIndices: number[];
  balance: string;
}

export interface MasterHrmsTeamMemberDot {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface MasterHrmsLeaveRequestsData {
  departmentName: string;
  minOnShift: number;
  team: MasterHrmsTeamMemberDot[];
  days: string[];
  booked: Record<number, Array<{ employeeId: string; name: string; why: string }>>;
  queue: MasterHrmsLeaveQueueItem[];
}

export type MasterHrmsOnboardingStatus = "done" | "active" | "todo" | "blocked";

export interface MasterHrmsOnboardingTask {
  id: string;
  name: string;
  owner: string;
  ownerUserId?: string | null;
  note: string;
  category: string;
  status: MasterHrmsOnboardingStatus;
}

export interface MasterHrmsOnboardingDay {
  label: string;
  tasks: MasterHrmsOnboardingTask[];
}

export interface MasterHrmsOnboardingData {
  hasHire: boolean;
  hireId: string | null;
  hireName: string;
  hireRole: string;
  hireDepartment: string;
  hireAvatarUrl: string | null;
  todayIndex: number;
  doneCount: number;
  totalCount: number;
  days: MasterHrmsOnboardingDay[];
}

export interface MasterHrmsOpenRoleItem {
  id: string;
  title: string;
  team: string;
  manager: string;
  managerAvatarUrl: string | null;
  pipe: [number, number, number, number];
  days: number;
}

export interface MasterHrmsOpenRolesData {
  openReqs: number;
  staleThreshold: number;
  roles: MasterHrmsOpenRoleItem[];
}

export interface MasterHrmsEnpsData {
  surveyTitle: string;
  quarterLabel: string;
  totalReplies: number;
  score: number;
  prevScore: number;
  goal: number;
  promoters: number;
  passives: number;
  detractors: number;
}

export interface MasterHrmsAttritionData {
  employeeCount: number;
  months: string[];
  all: { values: number[]; target: number };
  voluntary: { values: number[]; target: number };
}

export type MasterHrmsOrgSeat =
  | {
      kind: "person";
      id: string;
      name: string;
      role: string;
      avatarUrl: string | null;
      note?: "new" | "leaving";
      detail?: string;
    }
  | {
      kind: "open";
      id: string;
      role: string;
      detail: string;
    };

export interface MasterHrmsOrgTeam {
  id: string;
  name: string;
  lead: { id: string; name: string; role: string; avatarUrl: string | null };
  colorKey: "blue" | "pink" | "teal";
  tenure: number;
  enps: number | null;
  peopleCount: number;
  openSeatsCount: number;
  seats: MasterHrmsOrgSeat[];
}

export interface MasterHrmsOrgChartData {
  orgTitle: string;
  head: { id: string; name: string; role: string; avatarUrl: string | null } | null;
  teams: MasterHrmsOrgTeam[];
  totals: {
    people: number;
    open: number;
    tenure: number;
    enps: number | null;
  };
}

export interface HrMasterHrmsWidgetsPayload {
  generatedAt: string;
  scopes: {
    payroll: boolean;
    recruitment: boolean;
    leave: boolean;
    attendance: boolean;
  };
  whosOut: MasterHrmsWhosOutData;
  payrollRun: MasterHrmsPayrollRunData;
  leaveRequests: MasterHrmsLeaveRequestsData;
  onboarding: MasterHrmsOnboardingData;
  openRoles: MasterHrmsOpenRolesData;
  enps: MasterHrmsEnpsData;
  attrition: MasterHrmsAttritionData;
  orgChart: MasterHrmsOrgChartData;
}

export interface MeMasterHrmsActivityRing {
  key: "hours" | "attendance" | "tasks";
  label: string;
  value: number;
  goal: number;
  unit: string;
}

export interface MeMasterHrmsActivityDay {
  d: string;
  v: [number, number, number];
  today?: boolean;
  broken?: boolean;
}

export interface MeMasterHrmsWidgetsPayload {
  generatedAt: string;
  activityRings: {
    rings: [MeMasterHrmsActivityRing, MeMasterHrmsActivityRing, MeMasterHrmsActivityRing];
    primaryPct: number;
    streak: number;
    bestStreak: number;
    brokenLabel: string | null;
    week: MeMasterHrmsActivityDay[];
  };
  teamWhosOut: MasterHrmsWhosOutData;
  nextPayroll: {
    hasPayslip: boolean;
    periodLabel: string;
    payDateLabel: string;
    currency: string;
    netSalary: number;
    grossSalary: number;
    cutoffSeconds: number;
    status: string;
  };
  myTrack: MasterHrmsOnboardingData;
}


export interface MasterHrmsSalesPipelineData {
  stages: [string, string, string, string, string];
  currentLabel: string;
  prevLabel: string;
  current: [number, number, number, number, number];
  previous: [number, number, number, number, number];
  benchmarks: [number, number, number, number];
}

export interface MasterHrmsClosingDealItem {
  id: string;
  company: string;
  owner: string;
  ownerAvatarUrl: string | null;
  stage: "Proposal" | "Negotiation" | "Contract sent";
  amount: number;
  prob: number;
  closeDays: number;
  closeDateLabel: string;
  slipped: boolean;
  activity: string;
}

export interface MasterHrmsQuotaPeriod {
  key: "quarter" | "month" | "fy";
  label: string;
  subtitle: string;
  closed: number;
  target: number;
  pace: number;
}

export interface MasterHrmsWinRateSegment {
  won: number;
  total: number;
  deltaPts: number;
}

export interface MasterHrmsRepItem {
  name: string;
  avatarUrl: string | null;
  revenue: number;
  deals: number;
}

export interface MasterHrmsForecastData {
  quarterLabel: string;
  nowWeek: number;
  totalWeeks: number;
  quota: number;
  commitEnd: number;
  bestEnd: number;
  closed: number[];
  commit: number[];
  best: number[];
  monthTicks: Array<{ week: number; label: string }>;
}

export interface SalesCrmMasterHrmsWidgetsPayload {
  generatedAt: string;
  currency: string;
  pipelineFunnel: MasterHrmsSalesPipelineData;
  closingDeals: {
    monthLabel: string;
    deals: MasterHrmsClosingDealItem[];
  };
  quotaAttainment: {
    periods: MasterHrmsQuotaPeriod[];
  };
  winRate: {
    subtitle: string;
    segments: {
      All: MasterHrmsWinRateSegment;
      SMB: MasterHrmsWinRateSegment;
      Ent: MasterHrmsWinRateSegment;
    };
  };
  repLeaderboard: {
    subtitle: string;
    reps: MasterHrmsRepItem[];
  };
  forecast: MasterHrmsForecastData;
}

export interface MasterHrmsCashFlowMonth {
  m: string;
  name: string;
  inflow: number;
  outflow: number;
}

export interface MasterHrmsSpendingRow {
  d: string;
  travel: number;
  meals: number;
  software: number;
  office: number;
}

export interface MasterHrmsUpcomingBillItem {
  id: string;
  kind: "expense" | "invoice" | "payroll";
  name: string;
  payee: string;
  day: number;
  date: string;
  weekday: string;
  amount: number;
  category: "utilities" | "payroll" | "vendor" | "expense";
}

export interface FinanceMasterHrmsWidgetsPayload {
  generatedAt: string;
  currency: string;
  accountBalance: {
    label: string;
    cardLast4: string;
    balance: number;
    monthDelta: number;
  };
  cashFlow: {
    subtitle: string;
    months: MasterHrmsCashFlowMonth[];
  };
  spending: {
    title: string;
    subtitle: string;
    week: MasterHrmsSpendingRow[];
    month: MasterHrmsSpendingRow[];
    budget: { week: number; month: number };
  };
  upcomingBills: {
    subtitle: string;
    spanDays: number;
    bills: MasterHrmsUpcomingBillItem[];
  };
  savingsGoal: {
    goalId: string | null;
    title: string;
    targetDateLabel: string;
    saved: number;
    goal: number;
    depositStep: number;
  };
}
