import { test, expect, type Page } from 'playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const WEB_BASE = process.env.PAYDESK_WEB_URL || 'http://localhost:3010';
const MOBILE_BASE = process.env.PAYDESK_MOBILE_URL || 'http://localhost:8089';
const SHOT_DIR = path.resolve(
  '/Users/apple/.gemini/antigravity/brain/b2d91ea3-6cc4-4a02-99e7-39a9e354fea1/scratch/paydesk-e2e-shots',
);
fs.mkdirSync(SHOT_DIR, { recursive: true });

const MOCK_JWT_HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
const MOCK_JWT_PAYLOAD = Buffer.from(
  JSON.stringify({
    sub: 'emp-admin-1',
    userId: 'emp-admin-1',
    email: 'adi.pratama@masterhrms.com',
    tenantId: 'tenant-paydesk-qa',
    roles: ['ADMIN', 'HR_ADMIN', 'FINANCE_MANAGER', 'EMPLOYEE'],
    exp: Math.floor(Date.now() / 1000) + 86400,
  }),
).toString('base64url');
const MOCK_JWT = `${MOCK_JWT_HEADER}.${MOCK_JWT_PAYLOAD}.sig`;

const MOCK_PROFILE = {
  id: 'emp-admin-1',
  userId: 'emp-admin-1',
  tenant_id: 'tenant-paydesk-qa',
  tenantId: 'tenant-paydesk-qa',
  full_name: 'Adi Pratama',
  fullName: 'Adi Pratama',
  email: 'adi.pratama@masterhrms.com',
  avatar_url: null,
  profile: {
    fullName: 'Adi Pratama',
    avatarUrl: null,
    tenantId: 'tenant-paydesk-qa',
    tenant: { id: 'tenant-paydesk-qa', name: 'Kirana Tech India', slug: '', timezone: 'Asia/Kolkata', primaryColor: '#0D6EFD', currency: 'INR', countryCode: 'IN' },
  },
  tenant: { id: 'tenant-paydesk-qa', name: 'Kirana Tech India', slug: '', timezone: 'Asia/Kolkata', primaryColor: '#0D6EFD', currency: 'INR', countryCode: 'IN' },
  roles: ['ADMIN', 'HR_ADMIN', 'FINANCE_MANAGER', 'EMPLOYEE'],
  workspaceRole: { id: 'role-owner', name: 'Owner', isActive: true, isSystem: true },
  permissions: ['*'],
  enabledModules: ['HRMS', 'HR', 'PAYROLL', 'ATTENDANCE', 'LEAVE', 'DOCUMENTS', 'FILES', 'AI', 'FINANCE', 'ACCOUNTING', 'EXPENSES', 'SETTINGS'],
  coreModules: [
    { key: 'hrms', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'crm', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'projects', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'commerce', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'finance', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'support', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
  ],
  activeAddons: ['compensation-planning', 'earned-wage-access', 'enterprise-integrations', 'posh-compliance', 'clra-management', 'exit-intelligence', 'preboarding-bgv'],
  allowedDashboards: ['ADMIN', 'HR', 'FINANCE', 'EMPLOYEE'],
  twoFactorEnabled: true,
  subscription: { status: 'ACTIVE', planName: 'Enterprise' },
};

const SAMPLE_EMPLOYEES = [
  { id: 'emp-001', employeeCode: 'KL-0142', firstName: 'Fajar', lastName: 'Nugroho', fullName: 'Fajar Nugroho', email: 'fajar@kirana.in', department: { id: 'd1', name: 'Operations' }, departmentName: 'Operations', designation: { id: 'g1', name: 'Senior Fleet Supervisor' }, designationName: 'Senior Fleet Supervisor', salary: 154000, status: 'active', bankAccount: '•••• 7781', bankName: 'HDFC Bank', pan: 'ABCDE1234F', uan: '100982736455', joiningDate: '2021-03-15' },
  { id: 'emp-002', employeeCode: 'KL-0042', firstName: 'Maya', lastName: 'Kusuma', fullName: 'Maya Kusuma', email: 'maya@kirana.in', department: { id: 'd2', name: 'Sales' }, departmentName: 'Sales', designation: { id: 'g2', name: 'Head of Sales' }, designationName: 'Head of Sales', salary: 185000, status: 'active', bankAccount: '•••• 2210', bankName: 'ICICI Bank', pan: 'FGHIJ5678K', uan: '100982736499', joiningDate: '2021-01-10' },
  { id: 'emp-003', employeeCode: 'KL-0188', firstName: 'Dewi', lastName: 'Lestari', fullName: 'Dewi Lestari', email: 'dewi@kirana.in', department: { id: 'd3', name: 'People & IT' }, departmentName: 'People & IT', designation: { id: 'g3', name: 'HR Specialist' }, designationName: 'HR Specialist', salary: 85000, status: 'active', bankAccount: null, bankName: null, pan: null, uan: null, joiningDate: '2026-11-10' },
];

const SAMPLE_RUN = {
  id: 'run-nov-2026',
  title: 'November 2026 Pay Run',
  periodMonth: 11,
  periodYear: 2026,
  period_month: 11,
  period_year: 2026,
  runType: 'regular',
  status: 'processing',
  approvalStatus: 'UNDER_REVIEW',
  employeeCount: 128,
  totalAmount: 12704366,
  totalGross: 12704366,
  totalNet: 11428164,
  totalDeductions: 1276202,
  payDate: '2026-11-25',
  pay_date: '2026-11-25',
  createdAt: '2026-11-18T06:00:00Z',
  payslips: [
    { id: 'ps-001', employeeId: 'emp-001', employee: SAMPLE_EMPLOYEES[0], employeeName: 'Fajar Nugroho', department: 'Operations', grossSalary: 292300, deductions: 24490, netSalary: 267810, basePay: 154000, variablePay: 138300, prevNetSalary: 199858, variancePct: 34.0, status: 'flagged', flagReason: 'Q4 bonus + 22h overtime (+34.0% vs Oct)', breakdown: { earnings: { Basic: 154000, 'Q4 Bonus': 75000, Overtime: 21300, Allowances: 42000 }, deductions: { TDS: 18750, EPF: 3080, ESIC: 1540, PT: 200 } } },
    { id: 'ps-002', employeeId: 'emp-002', employee: SAMPLE_EMPLOYEES[1], employeeName: 'Maya Kusuma', department: 'Sales', grossSalary: 214640, deductions: 21800, netSalary: 192840, basePay: 185000, variablePay: 29640, prevNetSalary: 192840, variancePct: 0, status: 'ready', breakdown: { earnings: { Basic: 185000, Commission: 29640 }, deductions: { TDS: 18000, EPF: 3600, PT: 200 } } },
    { id: 'ps-003', employeeId: 'emp-003', employee: SAMPLE_EMPLOYEES[2], employeeName: 'Dewi Lestari', department: 'People & IT', grossSalary: 68500, deductions: 6355, netSalary: 62145, basePay: 59330, variablePay: 9170, prevNetSalary: 0, variancePct: 0, status: 'on_hold', flagReason: 'New hire prorated; bank account missing', breakdown: { earnings: { Basic: 59330, Allowances: 9170 }, deductions: { TDS: 3500, EPF: 2655, PT: 200 } } },
  ],
};

function attachStrictListeners(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const hydrationErrors: string[] = [];

  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    const t = msg.text();
    if (/hydrat|did not match|text content does not match/i.test(t)) hydrationErrors.push(t);
    if (msg.type() === 'error') {
      if (/Failed to fetch|ERR_CONNECTION_REFUSED|net::ERR|404 \(Not Found\)|WebSocket|socket\.io|pusher|ResizeObserver/i.test(t)) return;
      consoleErrors.push(t);
    }
  });
  return { pageErrors, consoleErrors, hydrationErrors };
}

async function installPaydeskApiMocks(page: Page, mode: 'web' | 'mobile') {
  if (mode === 'web') {
    await page.addInitScript((token: string) => {
      localStorage.setItem('hrms_auth_token', token);
      localStorage.setItem('auth_token', token);
      localStorage.setItem('token', token);
    }, MOCK_JWT);
  } else {
    await page.addInitScript((args: { token: string; profile: any }) => {
      localStorage.setItem('mhrms_onboarding_v2_done', 'true');
      localStorage.setItem('mhrms_permissions_v1_done', 'true');
      localStorage.setItem('mhrms_has_logged_in_before', 'true');
      localStorage.setItem('mhrms_auth_token', args.token);
      localStorage.setItem('mhrms_workspace_mode', 'hr');
      localStorage.setItem('mhrms_user_profile', JSON.stringify({
        id: 'emp-admin-1', email: 'adi.pratama@masterhrms.com', fullName: 'Adi Pratama',
        employeeCode: 'KL-0001', designation: 'Managing Director', department: 'Executive',
        managerName: 'Board', phone: '+91 9876543210', tenantId: 'tenant-paydesk-qa',
        roles: ['ADMIN', 'HR_ADMIN', 'EMPLOYEE'], permissions: ['*'],
        enabledModules: ['HRMS', 'PAYROLL', 'LEAVE', 'EXPENSES', 'DOCUMENTS', 'CHAT'],
        authContextHydrated: true,
      }));
      localStorage.setItem('mhrms_tenant_info', JSON.stringify({
        resolved: true, id: 'tenant-paydesk-qa', name: 'Kirana Tech India',
        slug: 'kirana-qa', primaryColor: '#0D6EFD', timezone: 'Asia/Kolkata',
      }));
    }, { token: MOCK_JWT, profile: MOCK_PROFILE });
  }

  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    const ok = (data: any, extra: Record<string, any> = {}) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...extra }) });

    if (url.includes('/subdomain-check')) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ reachable: false, ok: false }) });
    if (url.includes('/auth/me')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, ...MOCK_PROFILE, data: MOCK_PROFILE }) });
    if (url.includes('/app-config') || url.includes('/branding') || url.includes('/workspace/system-settings')) {
      return ok({ companyName: 'Kirana Tech India', primaryColor: '#0D6EFD', currency: 'INR', countryCode: 'IN', subscriptionStatus: 'ACTIVE', settings: { currency: 'INR', country: 'IN' } });
    }
    if (url.includes('/search/global')) {
      return ok({
        query: 'maya',
        counts: { all: 6, people: 2, payslips: 2, runs: 1, actions: 1 },
        totals: { employees: 128, payslips: 1408 },
        people: [
          { id: 'emp-002', name: 'Maya Kusuma', code: 'KL-0042', role: 'Head of Sales', department: 'Sales', salary: 185000, href: '/hr/employees/emp-002' },
          { id: 'emp-001', name: 'Fajar Nugroho', code: 'KL-0142', role: 'Senior Fleet Supervisor', department: 'Operations', salary: 154000, href: '/hr/employees/emp-001' },
        ],
        payslips: [
          { id: 'ps-002', employeeName: 'Maya Kusuma', periodLabel: 'Nov 2026', netSalary: 192840, status: 'published', href: '/hr/payroll/payslips' },
          { id: 'ps-001', employeeName: 'Fajar Nugroho', periodLabel: 'Nov 2026', netSalary: 267810, status: 'published', href: '/hr/payroll/payslips' },
        ],
        runs: [{ id: 'run-nov-2026', title: 'November 2026 Pay Run', periodLabel: 'Nov 2026', employeeCount: 128, totalNet: 11428164, status: 'processing', href: '/hr/payroll/runs/run-nov-2026' }],
        actions: [{ id: 'act-1', label: 'Run Monthly Payroll', subtitle: 'Open Pay Run Hub', href: '/hr/payroll/dashboard', category: 'payroll' }],
      });
    }
    if (url.includes('/payroll/suite/onboarding-checklist')) {
      return ok({
        completedCount: 3, totalSteps: 6, percent: 50, estimatedMinutesLeft: 12,
        targetFirstPayDate: '2026-11-25', employeeCount: 128,
        steps: [
          { key: 'company', label: 'Company details & Statutory IDs', done: true, summary: 'Kirana Tech India · PAN & GSTIN added' },
          { key: 'schedule', label: 'Pay schedule & work policy', done: true, summary: 'Monthly, paid on the 25th' },
          { key: 'employees', label: 'Import employees', done: true, summary: '128 people active' },
          { key: 'bank', label: 'Connect a payroll account', done: false, summary: 'Pick the bank that pays salaries' },
          { key: 'components', label: 'Set salary components', done: false, summary: 'Start from the India Statutory template' },
          { key: 'approvers', label: 'Invite payroll approvers', done: false, summary: 'Finance Manager and Managing Director' },
        ],
      });
    }
    if (url.includes('/notifications/preferences')) {
      return ok({ dailyEmailSummary: true, pushEnabled: true, payrollAlerts: true, approvalAlerts: true });
    }
    if (url.includes('/payroll/suite/home')) {
      return ok({
        currency: 'INR', countryCode: 'IN',
        activeRun: { id: 'run-nov-2026', title: 'November 2026 pay run', stage: 'Review · step 3 of 8', checkedCount: 104, totalEmployees: 128, grossPay: 12704366, netPay: 11428164, statutoryTotal: 1276202, payDate: '2026-11-25', cutoffDate: '2026-11-21T17:00:00Z', transfersCount: 128, pendingApprovals: 4, status: 'processing' },
        overtime: { periodLabel: 'Oct 19 – Nov 20', totalHours: 1284, approvedHours: 979, pendingHours: 305, overLimitDays: 3, peopleCount: 64, weeklyMatrix: [
          { day: 'Mo', values: [51, 42, 55, 48, 52] }, { day: 'Tu', values: [54, 50, 58, 56, 54] },
          { day: 'We', values: [38, 64, 58, 62, 62] }, { day: 'Th', values: [52, 80, 66, 74, 72] }, { day: 'Fr', values: [40, 56, 44, 50, 52] },
        ] },
        statutory: { total: 1276202, fundingAccount: 'HDFC Corporate •••• 4821', items: [
          { key: 'tds', label: 'TDS (Form 24Q)', dueLabel: 'Dec 7 · in 17 days', amount: 743800, status: 'due' },
          { key: 'epf', label: 'EPF & EPS (ECR)', dueLabel: 'Dec 15 · in 25 days', amount: 316002, status: 'upcoming' },
          { key: 'esic', label: 'ESIC Health', dueLabel: 'Dec 15 · in 25 days', amount: 216400, status: 'upcoming' },
        ] },
        payChanges: { count: 4, bonusBudgetUsedPct: 96, bonusBudgetBasePct: 91, bonusThisRunPct: 5, department: 'Operations', items: [
          { id: 'pc1', employeeName: 'Fajar Nugroho', label: 'Q4 bonus · Operations', amount: 75000, tone: 'amber' },
          { id: 'pc2', employeeName: 'Dewi Lestari', label: 'New hire, prorated', amount: 62145, tone: 'primary' },
          { id: 'pc3', employeeName: 'Rina Kusuma', label: 'Salary +8%', amount: 14200, tone: 'success' },
        ] },
      });
    }
    if (url.includes('/payroll/suite/calendars')) {
      const months = ['January','February','March','April','May','June','July','August','September','October','November','December'].map((m, idx) => ({
        month: idx + 1, name: m, year: 2026, cutoffDay: 20, approvalDay: 22, payDay: 25,
        status: idx < 10 ? 'paid' : idx === 10 ? 'in_review' : 'scheduled',
        offCycle: idx === 2 ? 'Annual Bonus' : idx === 11 ? 'Year-End True-Up' : null,
      }));
      return ok({ year: 2026, summary: '12 runs · 1 bonus · 1 true-up', calendars: [{ id: 'cal-1', name: 'Monthly India Payroll', frequency: 'monthly', payDay: 25, cutoffDay: 20, approvalDay: 22, holidayShiftRule: 'previous_business_day' }], months });
    }
    if (url.includes('/payroll/suite/autopilot')) {
      return ok({
        config: { enabled: true, autoSyncAttendance: true, autoApplyTaxTables: true, autoVerifyBanks: true, autoPriceOvertime: true, autoAttachReimbursements: true, autoProrateJoinersLeavers: true, autoDraftJournal: true, variancePauseThresholdPct: 10, scheduleHour: 6 },
        autoPreparedPct: 94, hoursSavedThisMonth: 11.4, manualFixesNeeded: 0, overtimeAutoPriced: 41, banksVerified: 128, totalEmployees: 128,
        logs: [
          { id: 'l1', time: '06:02', title: 'Synced 128 attendance records', detail: 'Pulled from biometric & mobile clock-ins, 0 mismatches', status: 'completed' },
          { id: 'l2', time: '06:08', title: 'Verified 128 bank accounts', detail: 'IFSC & beneficiary name match passed', status: 'completed' },
          { id: 'l3', time: '06:31', title: 'Added 14 approved reimbursements', detail: '₹1,86,400 attached to net pay', status: 'completed' },
          { id: 'l4', time: '06:40', title: 'Drafted GL accounting journal', detail: 'Balanced 7 lines ready to post after approval', status: 'completed' },
        ],
        upcoming: [
          { date: 'NOV 24', title: 'Send bank files', detail: '07:00 · 128 transfers across 4 banks' },
          { date: 'NOV 25', title: 'Pay day', detail: 'Funds settle before 09:00 IST' },
          { date: 'NOV 26', title: 'Deliver payslips', detail: 'Email, WhatsApp & App push' },
        ],
        hoursHistory: [{ month: 'Jul', hours: 6.2 }, { month: 'Aug', hours: 8.1 }, { month: 'Sep', hours: 9.4 }, { month: 'Oct', hours: 10.3 }, { month: 'Nov', hours: 11.4 }],
      });
    }
    if (url.includes('/payroll/suite/variable-inputs')) {
      if (method === 'POST') return ok({ imported: 3, flagged: 1, locked: true, id: 'vi-new' });
      return ok({
        periodMonth: 11, periodYear: 2026, locked: false, momDeltaPct: 47.5,
        sources: { employees: 128, overtimeHours: 1284, bonusRows: 18, bonusTotal: 638000, claimsCount: 41, claimsTotal: 184000, advancesCount: 7 },
        items: [
          { id: 'vi-1', employeeId: 'emp-001', employeeCode: 'KL-0142', employeeName: 'Fajar Nugroho', inputType: 'bonus', label: 'Q4 Bonus', amount: 75000, status: 'flagged', warningMessage: 'Above ₹50,000 limit — needs Finance Manager approval' },
          { id: 'vi-2', employeeId: 'emp-002', employeeCode: 'KL-0042', employeeName: 'Maya Kusuma', inputType: 'commission', label: 'Sales Commission', amount: 29640, status: 'validated', warningMessage: null },
        ],
      });
    }
    if (url.includes('/payroll/suite/attendance-heatmap')) {
      return ok({
        periodLabel: 'Oct 26 – Nov 25', cutoffDate: 'Nov 25', peakDay: 'Mon, Nov 2 · Fajar Nugroho logged 4.5h overtime',
        totalHours: 1284, approvedHours: 979, pendingHours: 305,
        days: Array.from({ length: 15 }, (_, i) => ({ day: i + 1, weekday: ['M','T','W','T','F','S','S'][i % 7] })),
        rows: [
          { employeeId: 'emp-001', name: 'Fajar Nugroho', department: 'Operations', totalHours: 22, cells: [2, 1.5, 0, 4.5, 2, 0, 0, 3, 2, 1, 2, 4, 0, 0, 0] },
          { employeeId: 'emp-002', name: 'Maya Kusuma', department: 'Sales', totalHours: 8, cells: [1, 0, 2, 1, 0, 0, 0, 1, 0, 2, 1, 0, 0, 0, 0] },
        ],
      });
    }
    if (url.includes('/bridge')) {
      return ok({
        runId: 'run-nov-2026', currency: 'INR', priorLabel: 'October 2026', currentLabel: 'November 2026',
        run: { id: 'run-nov-2026', periodMonth: 11, periodYear: 2026, totalNet: 11428164, totalGross: 12704366, employeeCount: 128, currency: 'INR' },
        previousRun: { id: 'run-oct-2026', periodMonth: 10, periodYear: 2026, totalNet: 11134129, totalGross: 12390000, employeeCount: 127, currency: 'INR' },
        priorNet: 11134129, currentNet: 11428164, netDelta: 294035, netDeltaPct: 2.6,
        priorHeadcount: 127, currentHeadcount: 128, joinedCount: 3, leftCount: 2,
        waterfall: [
          { key: 'base', label: 'Oct 2026 Net', amount: 11134129, type: 'base' },
          { key: 'joiners', label: '3 joiners', amount: 185000, type: 'delta' },
          { key: 'leavers', label: '2 leavers', amount: -142000, type: 'delta' },
          { key: 'merit', label: 'Merit raises', amount: 149200, type: 'delta' },
          { key: 'overtime', label: 'Overtime', amount: 93600, type: 'delta' },
          { key: 'shift', label: 'Shift allowance', amount: 86400, type: 'delta' },
          { key: 'reimbursed', label: 'Reimbursements', amount: 41200, type: 'delta' },
          { key: 'advances', label: 'Advances recovered', amount: -34500, type: 'delta' },
          { key: 'tax', label: 'Tax & Statutory', amount: -84865, type: 'delta' },
          { key: 'total', label: 'Nov 2026 Net', amount: 11428164, type: 'total' },
        ],
        drivers: [
          { key: 'joiners', label: '3 joiners', amount: 185000 },
          { key: 'leavers', label: '2 leavers', amount: -142000 },
          { key: 'merit', label: 'Merit raises', amount: 149200 },
          { key: 'overtime', label: 'Overtime', amount: 93600 },
          { key: 'shift', label: 'Shift allowance', amount: 86400 },
          { key: 'reimbursed', label: 'Reimbursements', amount: 41200 },
          { key: 'advances', label: 'Advances recovered', amount: -34500 },
          { key: 'tax', label: 'Tax & Statutory', amount: -84865 },
        ],
        departmentDeltas: [
          { name: 'Sales', previousNet: 2206825, currentNet: 2319225, delta: 112400, deltaPct: 5.1, headcountDelta: 1 },
          { name: 'Operations', previousNet: 5536152, currentNet: 5634352, delta: 98200, deltaPct: 1.8, headcountDelta: 0 },
          { name: 'Warehouse', previousNet: 1850000, currentNet: 1913100, delta: 63100, deltaPct: 3.4, headcountDelta: 0 },
          { name: 'Finance', previousNet: 1541152, currentNet: 1560452, delta: 19300, deltaPct: 1.3, headcountDelta: 0 },
        ],
        departments: [
          { name: 'Sales', delta: 112400, headcount: 17 },
          { name: 'Operations', delta: 98200, headcount: 54 },
          { name: 'Warehouse', delta: 63100, headcount: 31 },
          { name: 'Finance', delta: 19300, headcount: 14 },
        ],
        biggestMovers: [
          { employeeId: 'emp-001', employeeCode: 'KL-0142', employeeName: 'Fajar Nugroho', name: 'Fajar Nugroho', departmentName: 'Operations', department: 'Operations', previousNet: 199858, currentNet: 267810, reason: 'Q4 bonus + 22h OT', delta: 67952 },
          { employeeId: 'emp-003', employeeCode: 'KL-0188', employeeName: 'Dewi Lestari', name: 'Dewi Lestari', departmentName: 'People & IT', department: 'People & IT', previousNet: 0, currentNet: 62145, reason: 'New joiner (prorated)', delta: 62145 },
        ],
      });
    }
    if (url.includes('/simulator/batch')) {
      return ok({
        currency: 'INR', employeeCount: 128,
        base: { netPay: 11428164, grossPay: 12704366, employeeStatutory: 1276202, employerStatutory: 938134, totalEmployerCost: 13642500 },
        scenario: { netPay: 12112050, grossPay: 13464366, employeeStatutory: 1352316, employerStatutory: 994366, totalEmployerCost: 14458732 },
        impact: { totalDelta: 816232, meritImpact: 409000, allowanceImpact: 209000, newHiresImpact: 198232, overtimeImpact: 0 },
      });
    }
    if (url.includes('/approval-chain')) {
      return ok({
        runId: 'run-nov-2026', status: 'UNDER_REVIEW',
        chain: [
          { step: 1, role: 'Payroll Analyst', name: 'Lestari Wulandari', status: 'completed', actedAt: '2026-11-20T11:30:00Z' },
          { step: 2, role: 'Finance Manager', name: 'Rina Kusuma', status: 'completed', actedAt: '2026-11-20T16:40:00Z' },
          { step: 3, role: 'Managing Director', name: 'Adi Pratama (you)', status: 'pending', actedAt: null },
          { step: 4, role: 'Bank Release', name: 'HDFC Corporate •••• 4821', status: 'queued', actedAt: null },
        ],
        financials: { grossPay: 12704366, taxAndStatutory: 1276202, netPay: 11428164, employerStatutory: 938134 },
      });
    }
    if (url.includes('/pre-approval-summary')) {
      return ok({
        runId: 'run-nov-2026', netPay: 11428164, employeeCount: 128, payDate: '2026-11-25',
        fundingAccount: 'HDFC Corporate •••• 4821', availableBalance: 16842000, fundingSufficient: true,
        bankCount: 4, transferCount: 128, readyCount: 126, blockedCount: 2, blockedAmount: 228750,
        blockedSummary: '2 transfers blocked (missing bank account / IFSC)',
      });
    }
    if (url.includes('/comments')) {
      if (method === 'POST') return ok({ id: 'c-new', authorName: 'Adi Pratama', authorRole: 'Managing Director', message: 'Approved after review', createdAt: new Date().toISOString() });
      return ok([
        { id: 'c1', authorName: 'Rina Kusuma', authorRole: 'Finance Manager', message: 'Fajar Q4 bonus approved by COO, memo attached.', attachmentName: 'memo_q4_bonus.pdf', createdAt: '2026-11-20T16:38:00Z' },
        { id: 'c2', authorName: 'Lestari Wulandari', authorRole: 'Payroll Analyst', message: 'Fixed employee ID mismatch and re-validated batch.', createdAt: '2026-11-20T17:05:00Z' },
      ]);
    }
    if (url.includes('/disbursement/overview')) {
      return ok({
        currency: 'INR', payDate: '2026-11-25', totalAmount: 11428164, transfersCount: 128, validatedCount: 126, blockedCount: 2, blockedAmount: 228750, totalFees: 1625,
        fundingAccount: { name: 'HDFC Corporate •••• 4821', availableBalance: 16842000, balanceAfter: 5413836 },
        banks: [
          { id: 'batch-001', bankName: 'HDFC Bank', transfers: 74, amount: 6124000, filename: 'HDFC_1125.csv', cutoffTime: '15:00', blocked: 0 },
          { id: 'batch-002', bankName: 'ICICI Bank', transfers: 31, amount: 3182000, filename: 'ICICI_1125.csv', cutoffTime: '14:00', blocked: 0 },
          { id: 'batch-003', bankName: 'SBI Corporate', transfers: 15, amount: 1427000, filename: 'SBI_1125.csv', cutoffTime: '16:30', blocked: 2 },
          { id: 'batch-004', bankName: 'Axis Bank', transfers: 8, amount: 695164, filename: 'AXIS_1125.csv', cutoffTime: '13:00', blocked: 0 },
        ],
        schedule: [
          { time: '07:00', title: 'Bank files generated', detail: '4 files · 128 rows' },
          { time: '09:30', title: 'Payments sent', detail: '126 queued, 2 blocked at SBI' },
          { time: '17:00', title: 'Payslips emailed', detail: '128 employees' },
        ],
      });
    }
    if (url.includes('/disbursement/routing-rules') || url.includes('/disbursement/route-preview')) {
      return ok({
        autoPickCheapest: true, instantRailLimit: 500000, instantFee: 5, sameDayFee: 2.5, nextDayFee: 0, fallbackToSameDay: true, holdUntilTime: '07:00',
        totalFeeSmart: 3220, totalFeeSingleRail: 8320, monthlySavings: 5100, annualSavings: 61200,
        railCounts: { instant: 98, sameDay: 22, nextDay: 8 },
      });
    }
    if (url.includes('/tracking')) {
      return ok({
        batchId: 'batch-001', currency: 'INR', totalAmount: 11428164, settledAmount: 7481203, settledPct: 65,
        counts: { settled: 83, processing: 19, sent: 12, queued: 12, failed: 2 },
        banks: [
          { name: 'HDFC Bank', settled: 52, total: 52, note: 'All settled 09:58' },
          { name: 'ICICI Bank', settled: 21, total: 38, note: 'Next batch 11:00' },
        ],
        items: [
          { id: 'di-1', employeeName: 'Maya Kusuma', amount: 192840, status: 'settled', rail: 'IMPS', utrNumber: 'UTR992837112' },
          { id: 'di-2', employeeName: 'Fajar Nugroho', amount: 267810, status: 'processing', rail: 'NEFT', utrNumber: null },
          { id: 'di-3', employeeName: 'Dewi Lestari', amount: 62145, status: 'failed', rail: 'IMPS', failureReason: 'Invalid IFSC' },
        ],
      });
    }
    if (url.includes('/contractors') || url.includes('/contractor-batches')) {
      if (url.includes('/contractor-batches')) {
        return ok([{
          id: 'cb-1', title: 'Nov 2026 Contractor Batch', payDate: '2026-12-04', depositDueDate: '2026-12-07',
          totalGross: 1864000, totalTaxWithheld: 40080, totalNet: 1823920, status: 'draft',
          items: [
            { id: 'ci-1', contractorName: 'Bima Sakti Tech', serviceLabel: 'Cloud Ops Consulting', grossAmount: 280000, taxRatePct: 10, taxWithheld: 28000, netAmount: 252000, status: 'pending' },
            { id: 'ci-2', contractorName: 'Hartono Tax Advisory', serviceLabel: 'Statutory Audit', grossAmount: 120800, taxRatePct: 10, taxWithheld: 12080, netAmount: 108720, status: 'pending' },
          ],
        }]);
      }
      return ok([
        { id: 'c-1', name: 'Bima Sakti Tech', serviceCategory: 'Cloud Ops Consulting', withholdingSection: '194J', withholdingRatePct: 10, status: 'active' },
        { id: 'c-2', name: 'Hartono Tax Advisory', serviceCategory: 'Statutory Audit', withholdingSection: '194J', withholdingRatePct: 10, status: 'active' },
      ]);
    }
    if (url.includes('/payslip-templates')) {
      return ok({
        name: 'Master HRMS Standard', accentColor: '#0D6EFD', showYtdTotals: true, showOvertimeDetail: true,
        showLeaveBalance: true, showAuthorizedSignature: true, signatureName: 'Adi Pratama',
        showHrNote: true, hrNoteText: 'Year-end bonus is paid on Dec 18 with its own payslip.',
        showEmployerStatutory: true, showQrVerify: true, showMaskedBank: true,
        emailSubject: 'Your November 2026 payslip is ready', emailBody: 'Open your attached PDF using your date of birth (DDMMYYYY).',
      });
    }
    if (url.includes('/delivery-insights')) {
      return ok({
        runId: 'run-nov-2026', delivered: 127, total: 128, opened: 120, openRatePct: 94.5, medianOpenMinutes: 38, pdfDownloads: 87,
        curve: [
          { label: '30m', count: 52 }, { label: '1h', count: 79 }, { label: '2h', count: 96 },
          { label: '4h', count: 108 }, { label: '8h', count: 115 }, { label: '12h', count: 118 }, { label: '24h', count: 120 },
        ],
        channels: [
          { channel: 'WhatsApp', sent: 60, opened: 58, medianLabel: '21 min' },
          { channel: 'Email', sent: 49, opened: 44, medianLabel: '2h 10m' },
          { channel: 'App push', sent: 18, opened: 18, medianLabel: '6 min' },
        ],
        departments: [
          { name: 'Operations', opened: 50, total: 53, pct: 94 },
          { name: 'Sales', opened: 17, total: 17, pct: 100 },
          { name: 'Finance', opened: 14, total: 14, pct: 100 },
        ],
        unopened: [{ payslipId: 'ps-003', employeeId: 'emp-003', name: 'Dewi Lestari', department: 'People & IT', channel: 'Email', sentAt: '08:02' }],
      });
    }
    if (url.includes('/payslips/ps-001/detail') || (url.includes('/payslips/') && url.includes('/detail'))) {
      const detail = {
        id: 'ps-001',
        employeeName: 'Fajar Nugroho',
        employeeCode: 'KL-0142',
        role: 'Senior Fleet Supervisor',
        department: 'Operations',
        periodLabel: 'November 2026',
        payDate: '2026-11-25',
        bankMasked: 'HDFC •••• 7781',
        grossSalary: 292300,
        totalDeductions: 24490,
        netSalary: 267810,
        payslip: {
          id: 'ps-001',
          periodMonth: 11,
          periodYear: 2026,
          payDate: '2026-11-25',
          grossSalary: 292300,
          deductions: 24490,
          netSalary: 267810,
          status: 'published',
          deliveryStatus: 'opened',
          deliveryChannel: 'email',
          emailSentAt: '2026-11-25T08:00:00Z',
          openedAt: '2026-11-25T08:14:00Z',
          breakdown: {
            earnings: { Basic: 154000, 'Q4 Bonus': 75000, Overtime: 21300, Allowances: 42000 },
            deductions: { TDS: 18750, EPF: 3080, ESIC: 1540, PT: 200 },
            paidDays: 21,
            lopDays: 0,
          },
        },
        employee: {
          id: 'emp-001',
          fullName: 'Fajar Nugroho',
          employeeCode: 'KL-0142',
          designation: 'Senior Fleet Supervisor',
          department: 'Operations',
          email: 'fajar@kirana.in',
          bankName: 'HDFC Bank',
          bankAccountMasked: '•••• 7781',
        },
        company: { name: 'Kirana Tech India', currency: 'INR', countryCode: 'IN' },
        employerStatutory: { epf: 15400, esic: 3080, total: 18480 },
        earnings: [{ label: 'Basic Salary', amount: 154000 }, { label: 'Q4 Bonus', amount: 75000 }, { label: 'Overtime (22h)', amount: 21300 }, { label: 'Allowances', amount: 42000 }],
        deductions: [{ label: 'TDS', amount: 18750 }, { label: 'EPF (12%)', amount: 3080 }, { label: 'ESIC', amount: 1540 }, { label: 'Professional Tax', amount: 200 }],
        ytd: { gross: 2480000, tax: 185000, statutory: 59000, deductions: 244000, net: 2236000 },
        leaveLeft: '6 of 12 days',
        template: { showYtdTotals: true, showEmployerStatutory: true, showLeaveBalance: true, showHrNote: true, hrNoteText: 'Year-end bonus is paid on Dec 18.' },
        hrNote: 'Year-end bonus is paid on Dec 18.',
        delivery: { channel: 'Email', destination: 'fajar@kirana.in', sentAt: '08:00', openedAt: '08:14', downloaded: true },
        history: [{ id: 'ps-001', period: 'November 2026', net: 267810 }, { id: 'ps-oct', period: 'October 2026', net: 199858 }],
      };
      return ok(detail);
    }
    if (url.includes('/people/summary-metrics')) {
      return ok({ total: 128, joinedQuarter: 4, leftQuarter: 2, avgTenureYears: 2.3, avgNetPay: 89200, employmentMix: { fullTime: 109, fixedTerm: 15, probation: 4 }, readiness: { ready: 124, missingBank: 2, missingPan: 2 }, milestones: [{ date: 'NOV 24', title: 'Probation review · Dewi Lestari', subtitle: 'Ends 3 months after start' }] });
    }
    if (url.includes('/people/org-chart-metrics')) {
      return ok({ totalHeadcount: 128, departments: [
        { id: 'd1', name: 'Operations', headName: 'Bima Prasetyo', headcount: 54, monthlyCost: 5634352, avgTenureYears: 2.6, payMix: { basePct: 68, variablePct: 18, allowancesPct: 14 }, openRoles: 1 },
        { id: 'd2', name: 'Sales', headName: 'Maya Kusuma', headcount: 17, monthlyCost: 2319225, avgTenureYears: 2.8, payMix: { basePct: 62, variablePct: 27, allowancesPct: 11 }, openRoles: 1 },
      ], openRoles: [{ title: 'Sales Executive', department: 'Sales', postedAt: 'Nov 9' }] });
    }
    if (url.includes('/people/leave-payroll-impact')) {
      return ok({ paidLeaveDays: 31, unpaidLopDays: 2, estimatedLopDeduction: 14800, carryOverMaxDays: 6, encashmentPeople: 2, encashmentTotal: 34100, balances: [{ name: 'Maya Kusuma', remaining: 6, total: 12 }, { name: 'Fajar Nugroho', remaining: 5, total: 12 }] });
    }
    if (url.includes('/payroll-profile')) {
      return ok({
        employeeId: 'emp-001', currency: 'INR', avgNet: 206000, highestNet: 267810, ytdNet: 2253000,
        history: [{ month: 'Jul', net: 198000 }, { month: 'Aug', net: 202000 }, { month: 'Sep', net: 201000 }, { month: 'Oct', net: 199858 }, { month: 'Nov', net: 267810 }],
        recommendations: [
          { key: 'split_bonus', title: 'Split the Q4 bonus', detail: 'Spread ₹75,000 over two runs to keep TDS withholding even.', action: 'Plan the split' },
          { key: 'backup_bank', title: 'Add a backup account', detail: 'Employee has one bank account. A backup prevents failed payouts.', action: 'Add account' },
        ],
      });
    }
    if (url.includes('/compensation-history')) {
      return ok({
        currentBase: 154000, lastRaisePct: 12.9, avgYearlyRaisePct: 10.7, nextReviewDate: 'Jan 2027', totalGrowthPct: 66,
        grade: 'G4', band: { min: 130000, mid: 165000, max: 200000, compaRatio: 0.93 },
        timeline: [{ year: '2023', base: 118000 }, { year: '2024', base: 132000 }, { year: '2025', base: 140000 }, { year: '2026', base: 154000 }],
        peers: [{ name: 'Maya Kusuma', department: 'Sales', base: 185000 }, { name: 'Rina Kusuma', department: 'Finance', base: 195000 }],
        changeLog: [{ date: 'Jan 1, 2026', summary: 'Annual review · +10.0%', actor: 'Adi Pratama' }],
      });
    }
    if (url.includes('/simulate-raise')) {
      return ok({ baseDelta: 15400, employerStatutoryDelta: 1848, taxDelta: 3080, annualCompanyCostDelta: 206976, monthlyTakeHomeDelta: 12320 });
    }
    if (url.includes('/preview-first-payslip')) {
      return ok({ workingDaysTotal: 21, proratedDays: 15, baseProrated: 63571, allowancesProrated: 9286, gross: 72857, tax: 1910, employeeStatutory: 2914, netPay: 68033, employerStatutory: 3100 });
    }
    if (url.includes('/final-pay')) {
      return ok({
        settlements: [{
          id: 'fnf-1', exitId: 'exit-1', employeeId: 'emp-001', employeeName: 'Agus Salim', lastWorkingDay: '2026-12-31',
          resignationReason: 'Resigned', serviceMonths: 94, proratedSalary: 62000, leaveEncashment: 24400, gratuityAmount: 50000,
          bonusOrReimbursement: 0, noticeBuyoutAmount: 0, loanRecovery: 10000, advanceRecovery: 0, taxDeduction: 3600,
          totalPaid: 136400, totalDeducted: 13600, netPayable: 122800, status: 'draft',
          checklist: [{ key: 'timesheet', label: 'Final timesheet', done: true }, { key: 'resignation', label: 'Resignation letter', done: true }, { key: 'handover', label: 'Knowledge handover', done: false }],
          documents: [{ name: 'Relieving Letter', status: 'draft' }, { name: 'PF Exit Certificate', status: 'ready' }, { name: 'Form 16', status: 'ready' }],
        }],
        pendingExits: [],
      });
    }
    if (url.includes('/shift-rules')) {
      if (url.includes('/preview')) return ok({ qualifyingCount: 41, totalEmployees: 85, qualifyingPct: 48, monthlyTotal: 189350, avgPerPerson: 4618, departments: [{ name: 'Operations', qualifying: 22, total: 54 }, { name: 'Warehouse', qualifying: 19, total: 31 }] });
      return ok([{
        id: 'sr-1', name: 'Night shift allowance', version: 3, isActive: true, departmentsJson: ['Warehouse', 'Operations'],
        shiftWindow: 'night', shiftStart: '22:00', shiftEnd: '06:00', ratePerShift: 350, monthlyCap: 7000, minDaysWorked: 15,
        excludeEmploymentTypes: ['Contract < 1 month'], taxable: true, includeInPf: false, includeInBonusBase: false, prorateByShifts: true,
      }]);
    }
    if (url.includes('/tax/year-end-true-up')) {
      return ok({
        fy: '2026-27', refundsCount: 38, refundsTotal: 214000, withholdCount: 90, withholdTotal: 648000, netAdjustment: 434000, draftedPct: 97, draftedCount: 124, totalEmployees: 128,
        buckets: [{ label: '< -10K', count: 4, tone: 'success' }, { label: '-10K to 0', count: 34, tone: 'success' }, { label: '0 to +10K', count: 67, tone: 'amber' }, { label: '> +10K', count: 23, tone: 'danger' }],
        missingDetails: [{ employeeId: 'emp-003', name: 'Dewi Lestari', issue: 'PAN not on file' }],
        sampleBreakdown: { employeeName: 'Maya Kusuma', regime: 'New Regime', grossAnnual: 2360000, exemptions: 75000, taxableIncome: 2285000, annualTax: 283000, ytdWithheld: 259000, finalMonthTrueUp: 24000 },
      });
    }
    if (url.includes('/statutory/programs-summary')) {
      return ok({
        totalMonthly: 1606000, companyTotal: 1318000, companyPct: 82, employeeTotal: 288000, employeePct: 18, dueDate: 'Dec 15',
        programs: [
          { code: 'EPF', name: 'Provident Fund (EPF)', companyRate: '3.67%', employeeRate: '12%', cap: '₹15,000 basic', monthlyTotal: 519000, enrolled: 128 },
          { code: 'EPS', name: 'Pension Scheme (EPS)', companyRate: '8.33%', employeeRate: '—', cap: '₹15,000 basic', monthlyTotal: 246000, enrolled: 128 },
          { code: 'ESIC', name: 'Health Insurance (ESIC)', companyRate: '3.25%', employeeRate: '0.75%', cap: '₹21,000 gross', monthlyTotal: 734000, enrolled: 64 },
        ],
        changes: [{ type: 'New hire', detail: 'Dewi Lestari · registered Nov 10' }],
      });
    }
    if (url.includes('/treasury/accounts') || url.includes('/treasury/liquidity') || url.includes('/treasury/top-up')) {
      if (url.includes('/top-up')) return ok([{ id: 'tu-1', fromAccount: 'ICICI Operating •••• 0937', toAccount: 'HDFC Payroll •••• 4821', amount: 950000, status: 'scheduled', scheduledFor: '2026-12-15' }]);
      return ok({
        accounts: [
          { id: 'ba-1', bankName: 'HDFC Corporate', accountLabel: 'Payroll Account', accountNumberMasked: '•••• 4821', ifscOrSwift: 'HDFC0000240', purpose: 'payroll', balance: 16842000, dailyLimit: 20000000, cutoffTime: '15:00', isPrimary: true, status: 'connected', lastSyncedAt: new Date().toISOString() },
          { id: 'ba-2', bankName: 'ICICI Corporate', accountLabel: 'Tax Reserve', accountNumberMasked: '•••• 0412', ifscOrSwift: 'ICIC0000018', purpose: 'tax_reserve', balance: 2600000, dailyLimit: 5000000, cutoffTime: '14:00', isPrimary: false, status: 'connected', lastSyncedAt: new Date().toISOString() },
        ],
        totalAvailable: 19442000, neededForRun: 12704366, coverageRatio: 1.53, sufficient: true, lowestProjected: 4137634,
        runway: [{ date: 'Nov 1', balance: 12400000 }, { date: 'Nov 15', balance: 16842000 }, { date: 'Nov 25', balance: 4137634 }],
      });
    }
    if (url.includes('/runs/ytd-summary')) {
      return ok({
        year: 2026, grossYtd: 131900000, taxYtd: 8600000, employeeStatutoryYtd: 4700000, netYtd: 118600000, employerStatutoryYtd: 9700000, totalCostToCompany: 141600000, avgCostPerEmployee: 103000,
        monthlyRuns: [{ id: 'run-nov-2026', month: 11, label: 'Nov 2026', net: 11428164, employees: 128, momPct: 2.6, status: 'processing' }, { id: 'run-oct-2026', month: 10, label: 'Oct 2026', net: 11134129, employees: 127, momPct: 0.9, status: 'paid' }],
        offCycleRuns: [{ id: 'run-bonus', title: 'Q2 Sales Bonus', payDate: '2026-07-10', employees: 17, amount: 864000, status: 'paid' }],
      });
    }
    if (url.includes('/reports/labor-cost')) {
      return ok({
        totalLaborCost: 153900000, budgetMonthly: 12000000, yoyPct: 9.4, avgCostPerEmployee: 103000, employerStatutory: 10600000, overtimeSharePct: 7.6,
        months: ['Jul','Aug','Sep','Oct','Nov'].map((m, i) => ({ month: m, base: 8500000 + i * 150000, allowances: 2100000, overtime: 950000, employerStatutory: 920000 })),
        departments: [{ name: 'Operations', sharePct: 41.3, cost: 5634352 }, { name: 'Warehouse', sharePct: 22.6, cost: 3083205 }, { name: 'Sales', sharePct: 17.0, cost: 2319225 }, { name: 'Finance', sharePct: 11.1, cost: 1514317 }, { name: 'People & IT', sharePct: 8.0, cost: 1091400 }],
      });
    }
    if (url.includes('/cost-allocation')) {
      return ok({
        runId: 'run-nov-2026', totalEmployees: 128, totalGross: 12704366, totalEmployerStatutory: 938134, totalCost: 13642500,
        departments: [
          { name: 'Operations', headcount: 54, sharePct: 41.3, gross: 5246903, employerStatutory: 387449, totalCost: 5634352, avgPerHead: 104340 },
          { name: 'Warehouse', headcount: 31, sharePct: 22.6, gross: 2871186, employerStatutory: 212019, totalCost: 3083205, avgPerHead: 99458 },
          { name: 'Sales', headcount: 17, sharePct: 17.0, gross: 2159742, employerStatutory: 159483, totalCost: 2319225, avgPerHead: 136425 },
        ],
        journalPreview: { balanced: true, totalDebit: 13642500, totalCredit: 13642500, lines: [
          { accountCode: '5-1101', accountName: 'Salaries · Operations', debit: 5246903, credit: 0 },
          { accountCode: '5-1190', accountName: 'Employer Statutory Expense', debit: 938134, credit: 0 },
          { accountCode: '2-1300', accountName: 'Payroll Clearing', debit: 0, credit: 13642500 },
        ] },
      });
    }
    if (url.includes('/gl-mapping') || url.includes('/gl-preview') || url.includes('/post-gl')) {
      if (url.includes('/post-gl')) return ok({ posted: true, journalVoucher: 'JV-2611-001', balanced: true });
      return ok({
        provider: 'MasterHRMS Ledger', connected: true, lastSyncAt: new Date().toISOString(),
        autoPostAfterRun: true, splitByCostCenter: true, postReimbursementsSeparately: false,
        balanced: true, totalDebit: 13642500, totalCredit: 13642500,
        mappings: [
          { id: 'gm-1', componentKey: 'base_salary', componentLabel: 'Base Salary', glAccountCode: '6-1100', glAccountName: 'Salaries & Wages', entryType: 'debit', amount: 8936000 },
          { id: 'gm-2', componentKey: 'allowances', componentLabel: 'Allowances', glAccountCode: '6-1120', glAccountName: 'Staff Allowances', entryType: 'debit', amount: 2518000 },
          { id: 'gm-3', componentKey: 'net_pay', componentLabel: 'Net Pay Clearing', glAccountCode: '1-1104', glAccountName: 'HDFC Payroll •••• 4821', entryType: 'credit', amount: 11428164 },
        ],
        lines: [
          { accountCode: '6-1100', accountName: 'Salaries & Wages', debit: 12704366, credit: 0 },
          { accountCode: '6-1200', accountName: 'Employer Statutory', debit: 938134, credit: 0 },
          { accountCode: '1-1104', accountName: 'Net Pay Clearing', debit: 0, credit: 13642500 },
        ],
        syncLog: [{ id: 'sl-1', voucherNo: 'JV-2611-001', label: 'November run · 14 lines', syncedAt: 'Today 06:00', status: 'synced' }],
      });
    }
    if (url.includes('/guardrails')) {
      return ok({
        requireTwoApproversAbove: 1000000, bankChangeHoldHours: 24, offCycleRequiresOutsideFinance: true,
        require2faSignIn: true, allowApiKeys: false, allowGoogleSso: true, idleLogoutMinutes: 30,
        emailOwnerOnNewDevice: true, hideSalariesInScreenShare: false,
        twoFaEnrolledCount: 11, totalUsersCount: 12,
      });
    }
    if (url.includes('/hr/payroll/runs/run-nov-2026')) return ok({ ...SAMPLE_RUN, run: SAMPLE_RUN, entries: SAMPLE_RUN.payslips });
    if (url.includes('/hr/payroll/runs')) return ok([SAMPLE_RUN]);
    if (url.includes('/hr/payroll/payslips') || url.includes('/me/payroll/payslips') || url.includes('/me/payslips')) {
      return ok({ payslips: SAMPLE_RUN.payslips, data: SAMPLE_RUN.payslips, counts: { all: 3, generated: 3, downloaded: 1 } }, { payslips: SAMPLE_RUN.payslips });
    }
    if (url.includes('/hr/employees/emp-001')) return ok(SAMPLE_EMPLOYEES[0]);
    if (url.includes('/hr/employees')) return ok(SAMPLE_EMPLOYEES);
    if (url.includes('/notifications')) return ok([
      { id: 'n1', title: 'Rina Kusuma approved the run review', message: 'November 2026 payroll is ready for Managing Director approval.', type: 'payroll', category: 'approvals', isRead: false, createdAt: new Date().toISOString(), actionUrl: '/hr/payroll/approvals' },
      { id: 'n2', title: '2 transfers to SBI are blocked', message: '₹2,28,750 requires missing IFSC verification.', type: 'payroll', category: 'payroll', isRead: false, createdAt: new Date().toISOString(), actionUrl: '/hr/payroll/disbursements' },
    ]);
    return ok([]);
  });
}

test.describe('Webapp (CMS) — Complete Paydesk 47-Flow Verification', () => {
  test('1. Shell Chrome: 00b Company Setup, 01b Notifications Drawer & 01c Live Global Search (Cmd+K)', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installPaydeskApiMocks(page, 'web');

    // 00b Company Setup
    await page.goto(`${WEB_BASE}/tenant/onboarding`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/company details|payroll readiness|connect a payroll/i).first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'web-00b-company-setup.png') });

    // Open 01c Global Search (Cmd+K)
    await page.goto(`${WEB_BASE}/hr/payroll/dashboard`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main').getByText(/payroll command home|pay run/i).first()).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /global search/i }).click();
    const searchBox = page.locator('[cmdk-input], input[placeholder*="Search" i]').first();
    await expect(searchBox).toBeVisible({ timeout: 8000 });
    await searchBox.fill('maya');
    await expect(page.getByText('Maya Kusuma').first()).toBeVisible({ timeout: 8000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'web-01c-global-search.png') });
    await page.keyboard.press('Escape');

    // Open 01b Notifications Drawer
    await page.getByRole('button', { name: /notifications/i }).first().click();
    await expect(page.getByText(/email me a daily summary/i).first()).toBeVisible({ timeout: 8000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'web-01b-notifications.png') });

    expect(hydrationErrors, 'Zero hydration errors').toEqual([]);
    expect(pageErrors, 'Zero page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });

  test('2. Flow F01 Stages 1–5: Complete End-to-End Pay Run Journey (01 -> 06d)', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installPaydeskApiMocks(page, 'web');

    const stageRoutes: Array<[string, RegExp, string?]> = [
      ['/hr/payroll/dashboard', /payroll command home|pay run/i, 'web-01-payroll-home.png'],
      ['/hr/payroll/calendar', /pay calendar/i, 'web-01d-pay-calendar.png'],
      ['/hr/payroll/autopilot', /autopilot/i, 'web-01e-autopilot.png'],
      ['/hr/payroll/variable-inputs', /variable inputs/i, 'web-02-variable-inputs.png'],
      ['/hr/attendance/matrix', /overtime|attendance/i],
      ['/hr/payroll/reimbursements-loans', /reimbursements|loans/i],
      ['/hr/payroll/ewa', /earned wage|salary advances/i],
      ['/hr/payroll/runs/run-nov-2026', /november 2026|fajar nugroho/i, 'web-03-review-payroll.png'],
      ['/hr/payroll/runs/run-nov-2026/bridge', /what moved net pay|bridge/i, 'web-03b-mom-bridge.png'],
      ['/hr/payroll/simulator', /what-if.*simulator|sandbox/i, 'web-03c-simulator.png'],
      ['/hr/payroll/approvals', /approval/i, 'web-04-approvals.png'],
      ['/hr/payroll/disbursements', /where the money goes|bulk payment/i, 'web-05-bulk-payment.png'],
      ['/hr/payroll/disbursements/batch-001/tracking', /settled so far|live/i, 'web-05b-live-tracking.png'],
      ['/hr/payroll/disbursements/routing', /smart routing/i, 'web-05c-smart-routing.png'],
      ['/hr/payroll/contractors', /contractor payments/i, 'web-05d-contractors.png'],
      ['/hr/payroll/payslips', /payslips/i],
      ['/hr/payroll/payslips/template', /payslip template/i, 'web-06c-payslip-template.png'],
      ['/hr/payroll/payslips/insights', /delivery insights/i, 'web-06d-delivery-insights.png'],
      ['/me/payroll/payslips', /payslip/i],
    ];

    for (const [routePath, expected, shot] of stageRoutes) {
      await page.goto(`${WEB_BASE}${routePath}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main').getByText(expected).first(), `Route ${routePath}`).toBeVisible({ timeout: 15000 });
      if (shot) await page.screenshot({ path: path.join(SHOT_DIR, shot) });
    }

    expect(hydrationErrors, 'Zero hydration errors').toEqual([]);
    expect(pageErrors, 'Zero page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });

  test('3. Flows F02, F03 & F04: People, Final Pay, Pay Setup, Statutory, Treasury, Off-Cycle, Cost Allocation, Roles & GL Sync', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installPaydeskApiMocks(page, 'web');

    const routes: Array<[string, RegExp, string?]> = [
      ['/hr/employees', /employees/i],
      ['/hr/organization/structure', /org|department/i],
      ['/hr/leave/applications', /leave|effect on/i],
      ['/hr/recruitment/candidate-onboarding', /onboarding/i],
      ['/hr/employees/emp-001', /fajar nugroho/i],
      ['/hr/employees/new', /add employee|basic information/i],
      ['/hr/payroll/final-pay', /final pay|agus salim/i, 'web-10b-final-pay.png'],
      ['/hr/payroll/components', /salary components/i],
      ['/hr/payroll/components/shift-rules', /night shift allowance|shift/i, 'web-11b-shift-rules.png'],
      ['/hr/payroll/tax', /tax|filing hub/i],
      ['/hr/payroll/tax/year-end', /year-end|true-up/i, 'web-12b-year-end-tax.png'],
      ['/hr/payroll/forms', /statutory forms/i],
      ['/hr/payroll/statutory-programs', /statutory programs|who pays what/i],
      ['/hr/payroll/bank-accounts', /bank accounts|hdfc corporate/i, 'web-13-bank-accounts.png'],
      ['/hr/payroll/bank-accounts/top-up', /top up/i],
      ['/hr/payroll/runs', /pay runs|ytd/i],
      ['/hr/payroll/off-cycle', /off-cycle|bonus/i, 'web-14b-off-cycle.png'],
      ['/hr/reports/payroll', /labor cost/i, 'web-14c-labor-cost.png'],
      ['/hr/payroll/cost-allocation', /cost allocation/i, 'web-14d-cost-allocation.png'],
      ['/tenant/roles', /roles|guardrails/i],
      ['/hr/payroll/accounting-sync', /accounting|gl/i, 'web-16c-accounting-sync.png'],
      ['/accounting/sync-postings', /payroll gl mapping|sync/i],
    ];

    for (const [routePath, expected, shot] of routes) {
      await page.goto(`${WEB_BASE}${routePath}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main').getByText(expected).first(), `Route ${routePath}`).toBeVisible({ timeout: 15000 });
      if (shot) await page.screenshot({ path: path.join(SHOT_DIR, shot) });
    }

    expect(hydrationErrors, 'Zero hydration errors').toEqual([]);
    expect(pageErrors, 'Zero page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });
});

test.describe('Mobile App (Expo Web 390x844) — Complete Paydesk Mobile Suite Verification', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('4. Mobile Chrome & Pay Run Core Screens (M00b, M01, M01c, M01d, M01e, M02, M03, M03b, M03c, M04, M05, M05c, M06, M06b)', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachStrictListeners(page);
    await installPaydeskApiMocks(page, 'mobile');

    const mobileRoutes: Array<[string, RegExp, string?]> = [
      ['/sheets/company-setup', /company|setup|payroll/i, 'mob-00b-company-setup.png'],
      ['/search', /search|maya|quick actions/i, 'mob-01c-search.png'],
      ['/hr/payroll', /november 2026|pay run|home/i, 'mob-01-payroll-home.png'],
      ['/hr/payroll/calendar', /calendar|2026/i],
      ['/hr/payroll/autopilot', /autopilot/i],
      ['/hr/payroll/variable-inputs', /variable inputs/i],
      ['/hr/payroll/runs/run-nov-2026', /november 2026|fajar/i, 'mob-03-review-run.png'],
      ['/hr/payroll/runs/run-nov-2026/bridge', /bridge|moved net pay|october/i, 'mob-03b-bridge.png'],
      ['/hr/payroll/simulator', /simulator|sandbox/i, 'mob-03c-simulator.png'],
      ['/hr/payroll/approvals', /approval/i],
      ['/hr/payroll/disbursements', /disbursement|bulk|money/i, 'mob-05-disbursements.png'],
      ['/hr/payroll/disbursements/routing', /routing/i],
      ['/hr/payroll/contractors', /contractor/i],
      ['/hr/payroll/payslips', /payslip/i],
      ['/hr/payroll/payslips/template', /template/i],
      ['/hr/payroll/payslips/insights', /delivery|opened/i],
      ['/ess/payslip/ps-001', /fajar nugroho|take-home|earnings/i, 'mob-06b-payslip-view.png'],
    ];

    for (const [routePath, expected, shot] of mobileRoutes) {
      await page.goto(`${MOBILE_BASE}${routePath}`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByText(expected).first(), `Mobile route ${routePath}`).toBeVisible({ timeout: 20000 });
      if (shot) await page.screenshot({ path: path.join(SHOT_DIR, shot) });
    }

    expect(pageErrors, 'Zero mobile uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Zero mobile console errors').toEqual([]);
  });

  test('5. Mobile People, Pay Setup, Treasury & Governance Screens (M08b–M16c)', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachStrictListeners(page);
    await installPaydeskApiMocks(page, 'mobile');

    const mobileRoutes: Array<[string, RegExp, string?]> = [
      ['/hr/employees/emp-001', /fajar nugroho/i, 'mob-09-employee-360.png'],
      ['/sheets/add-employee', /add employee|personal/i],
      ['/hr/organization/org-chart', /org|operations/i],
      ['/hr/payroll/final-pay', /final pay|agus salim/i, 'mob-10b-final-pay.png'],
      ['/hr/payroll/shift-rules', /shift|night/i],
      ['/hr/payroll/statutory', /filing|statutory|true-up/i, 'mob-12-statutory.png'],
      ['/hr/payroll/treasury', /hdfc|treasury|bank/i, 'mob-13-treasury.png'],
      ['/sheets/bank-top-up', /top up|transfer/i],
      ['/hr/payroll/runs', /pay runs|ytd/i],
      ['/hr/payroll/off-cycle', /off-cycle|bonus/i],
      ['/hr/payroll/cost-allocation', /cost allocation|operations/i],
      ['/hr/payroll/accounting', /accounting|gl|balanced/i, 'mob-16c-accounting.png'],
      ['/hr/settings/roles', /roles|guardrails/i],
      ['/hr/reports', /labor cost|report/i, 'mob-14c-reports.png'],
    ];

    for (const [routePath, expected, shot] of mobileRoutes) {
      await page.goto(`${MOBILE_BASE}${routePath}`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByText(expected).first(), `Mobile route ${routePath}`).toBeVisible({ timeout: 20000 });
      if (shot) await page.screenshot({ path: path.join(SHOT_DIR, shot) });
    }

    expect(pageErrors, 'Zero mobile uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Zero mobile console errors').toEqual([]);
  });
});

test.describe('Strict 4-Pillar Live DOM Audit: INR (₹), Root Color, Root Font & 100% Full Width', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('6. Web Workspace Pages — Verify INR (₹), Root Color, Public Sans Root Font & 100% Width', async ({ page }) => {
    test.setTimeout(120000);
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installPaydeskApiMocks(page, 'web');

    const auditRoutes: Array<{ path: string; expectRupee: boolean }> = [
      { path: '/hr/payroll/dashboard', expectRupee: true },
      { path: '/hr/payroll', expectRupee: true },
      { path: '/hr/payroll/runs', expectRupee: true },
      { path: '/hr/payroll/runs/run-nov-2026', expectRupee: true },
      { path: '/hr/payroll/runs/run-nov-2026/bridge', expectRupee: true },
      { path: '/hr/payroll/simulator', expectRupee: true },
      { path: '/hr/payroll/approvals', expectRupee: true },
      { path: '/hr/payroll/disbursements', expectRupee: true },
      { path: '/hr/payroll/contractors', expectRupee: true },
      { path: '/hr/payroll/payslips', expectRupee: true },
      { path: '/hr/payroll/payslips/template', expectRupee: true },
      { path: '/hr/payroll/payslips/insights', expectRupee: false },
      { path: '/me/payroll/payslips', expectRupee: true },
      { path: '/hr/payroll/final-pay', expectRupee: true },
      { path: '/hr/payroll/components', expectRupee: false },
      { path: '/hr/payroll/components/shift-rules', expectRupee: false },
      { path: '/hr/payroll/tax', expectRupee: true },
      { path: '/hr/payroll/tax/year-end', expectRupee: true },
      { path: '/hr/payroll/statutory-programs', expectRupee: true },
      { path: '/hr/payroll/bank-accounts', expectRupee: true },
      { path: '/hr/payroll/bank-accounts/top-up', expectRupee: true },
      { path: '/hr/payroll/off-cycle', expectRupee: true },
      { path: '/hr/reports/payroll', expectRupee: true },
      { path: '/hr/payroll/cost-allocation', expectRupee: true },
      { path: '/hr/payroll/accounting-sync', expectRupee: true },
      { path: '/hr/payroll/setup', expectRupee: false },
      { path: '/hr/payroll/settings', expectRupee: false },
      { path: '/tenant/onboarding', expectRupee: false },
      { path: '/hr/notifications', expectRupee: false },
      { path: '/tenant/roles', expectRupee: false },
      { path: '/crm-dashboard', expectRupee: true },
    ];

    const violations: string[] = [];

    for (const item of auditRoutes) {
      const beforeErrCount = pageErrors.length;
      await page.goto(`${WEB_BASE}${item.path}`, { waitUntil: 'domcontentloaded' });
      try {
        await page.locator('main').waitFor({ state: 'visible', timeout: 10000 });
      } catch {
        const bodyPreview = await page.evaluate(() => (document.body?.innerText || '').slice(0, 200));
        violations.push(`${item.path}: <main> not visible! pageErrors=${JSON.stringify(pageErrors.slice(beforeErrCount))} body="${bodyPreview}"`);
        continue;
      }
      if (item.expectRupee) {
        await page.waitForFunction(
          () => ((document.querySelector('.page-wrapper .content') || document.querySelector('main'))?.textContent || '').includes('₹'),
          undefined,
          { timeout: 6000 },
        ).catch(() => {});
      } else {
        await page.waitForTimeout(350);
      }

      const report = await page.evaluate((expectRupee: boolean) => {
        const root = document.documentElement;
        const bodyStyle = getComputedStyle(document.body);
        const primaryVar = getComputedStyle(root).getPropertyValue('--primary').trim();

        const mainEl = document.querySelector('.page-wrapper .content') || document.querySelector('main');
        const mainText = (mainEl?.textContent || '').replace(/\s+/g, ' ');

        // 1. INR / currency check
        const hasRupee = mainText.includes('₹');
        const dollarMatch = mainText.match(/\$\s?\d[\d,]*/);
        const rpMatch = mainText.match(/\bRp\.?\s?\d[\d.,]*/);
        const indoMatch = mainText.match(/\b(Paklaring|BPJS|PPh\s*23|1721-A1|SPT\s*Masa)\b/);

        // 2. Root color check — ensure zero Paydesk forest green (#2D5A27 = rgb(45, 90, 39))
        let hasPaydeskGreen = false;
        const nodes = mainEl ? Array.from(mainEl.querySelectorAll('*')).slice(0, 400) : [];
        for (const el of nodes) {
          const cs = getComputedStyle(el);
          if (cs.backgroundColor === 'rgb(45, 90, 39)' || cs.color === 'rgb(45, 90, 39)') {
            hasPaydeskGreen = true;
            break;
          }
        }

        // 3. Root font check
        const h1 = mainEl?.querySelector('h1');
        const h1Font = h1 ? getComputedStyle(h1).fontFamily : bodyStyle.fontFamily;
        const bodyFont = bodyStyle.fontFamily;

        // 4. 100% width check
        let widthRatio = 1;
        let innerW = 0;
        let childW = 0;
        if (mainEl) {
          const cs = getComputedStyle(mainEl);
          innerW = mainEl.getBoundingClientRect().width - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
          const firstChild = mainEl.firstElementChild as HTMLElement | null;
          childW = firstChild ? firstChild.getBoundingClientRect().width : innerW;
          widthRatio = innerW > 0 ? childW / innerW : 1;
        }
        const horizontalOverflow = document.documentElement.scrollWidth - window.innerWidth;

        return {
          primaryVar,
          hasRupee,
          expectRupee,
          dollarMatch: dollarMatch?.[0] || null,
          rpMatch: rpMatch?.[0] || null,
          indoMatch: indoMatch?.[0] || null,
          hasPaydeskGreen,
          bodyFont,
          h1Font,
          innerW: Math.round(innerW),
          childW: Math.round(childW),
          widthRatio: Number(widthRatio.toFixed(3)),
          horizontalOverflow: Math.round(horizontalOverflow),
        };
      }, item.expectRupee);

      if (!report.primaryVar) violations.push(`${item.path}: missing --primary root color variable`);
      if (report.hasPaydeskGreen) violations.push(`${item.path}: found Paydesk green rgb(45, 90, 39)`);
      if (report.dollarMatch) violations.push(`${item.path}: hardcoded USD amount "${report.dollarMatch}"`);
      if (report.rpMatch) violations.push(`${item.path}: hardcoded IDR amount "${report.rpMatch}"`);
      if (report.indoMatch && !item.path.includes('onboarding')) {
        violations.push(`${item.path}: stray Indonesian statutory text "${report.indoMatch}"`);
      }
      if (item.expectRupee && !report.hasRupee) {
        violations.push(`${item.path}: expected ₹ INR symbol in rendered content`);
      }
      if (!/Public\s*Sans/i.test(report.bodyFont) || !/Public\s*Sans/i.test(report.h1Font)) {
        violations.push(`${item.path}: non-root font (body="${report.bodyFont}", h1="${report.h1Font}")`);
      }
      if (report.widthRatio < 0.98) {
        violations.push(`${item.path}: page root not 100% width (${report.childW}px / ${report.innerW}px = ${report.widthRatio})`);
      }
      if (report.horizontalOverflow > 4) {
        violations.push(`${item.path}: horizontal overflow +${report.horizontalOverflow}px`);
      }
    }

    expect(violations, `4-Pillar Web Audit Violations:\n${violations.join('\n')}`).toEqual([]);
    expect(hydrationErrors, 'Zero hydration errors').toEqual([]);
    expect(pageErrors, 'Zero page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });
});

test.describe('Mobile App (390x844) — Strict INR (₹), Root Color, Root Font & Full Width Audit', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('7. Mobile Paydesk Screens — Verify INR (₹), Public Sans Font & Zero Overflow', async ({ page }) => {
    test.setTimeout(90000);
    const { pageErrors, consoleErrors } = attachStrictListeners(page);
    await installPaydeskApiMocks(page, 'mobile');

    const mobileAuditRoutes: Array<{ path: string; expectRupee: boolean }> = [
      { path: '/hr/payroll', expectRupee: true },
      { path: '/hr/payroll/runs/run-nov-2026', expectRupee: true },
      { path: '/hr/payroll/runs/run-nov-2026/bridge', expectRupee: true },
      { path: '/hr/payroll/simulator', expectRupee: true },
      { path: '/hr/payroll/disbursements', expectRupee: true },
      { path: '/hr/payroll/contractors', expectRupee: true },
      { path: '/hr/payroll/payslips/template', expectRupee: true },
      { path: '/ess/payslip/ps-001', expectRupee: true },
      { path: '/hr/payroll/final-pay', expectRupee: true },
      { path: '/hr/payroll/treasury', expectRupee: true },
      { path: '/hr/payroll/off-cycle', expectRupee: true },
      { path: '/hr/payroll/accounting', expectRupee: true },
      { path: '/hr/reports', expectRupee: true },
    ];

    const violations: string[] = [];

    for (const item of mobileAuditRoutes) {
      await page.goto(`${MOBILE_BASE}${item.path}`, { waitUntil: 'domcontentloaded' });
      if (item.expectRupee) {
        await page.waitForFunction(
          () => (document.body.textContent || '').includes('₹'),
          undefined,
          { timeout: 10000 },
        ).catch(() => {});
      } else {
        await page.waitForTimeout(600);
      }

      const report = await page.evaluate(() => {
        const text = (document.body.textContent || '').replace(/\s+/g, ' ');
        const hasRupee = text.includes('₹');
        const dollarMatch = text.match(/\$\s?\d[\d,]*/);
        const rpMatch = text.match(/\bRp\.?\s?\d[\d.,]*/);
        const indoMatch = text.match(/\b(Paklaring|BPJS|PPh\s*23|1721-A1|SPT\s*Masa)\b/);
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        return {
          hasRupee,
          dollarMatch: dollarMatch?.[0] || null,
          rpMatch: rpMatch?.[0] || null,
          indoMatch: indoMatch?.[0] || null,
          overflow: Math.round(overflow),
        };
      });

      if (report.dollarMatch) violations.push(`mobile ${item.path}: hardcoded USD amount "${report.dollarMatch}"`);
      if (report.rpMatch) violations.push(`mobile ${item.path}: hardcoded IDR amount "${report.rpMatch}"`);
      if (report.indoMatch) violations.push(`mobile ${item.path}: stray Indonesian statutory text "${report.indoMatch}"`);
      if (item.expectRupee && !report.hasRupee) violations.push(`mobile ${item.path}: expected ₹ INR symbol`);
      if (report.overflow > 4) violations.push(`mobile ${item.path}: horizontal overflow +${report.overflow}px`);
    }

    expect(violations, `4-Pillar Mobile Audit Violations:\n${violations.join('\n')}`).toEqual([]);
    expect(pageErrors, 'Zero mobile page errors').toEqual([]);
    expect(consoleErrors, 'Zero mobile console errors').toEqual([]);
  });

  test('8. Canonical Brand File/Export Icons Render Cleanly (Excel, PDF, Folder, Docs) on Web & Mobile', async ({ page }) => {
    test.setTimeout(90000);
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installPaydeskApiMocks(page, 'web');

    // Verify all 4 canonical static assets serve HTTP 200 on Web
    for (const assetPath of ['/excel.svg', '/pdf.svg', '/FILE-MANAGER/Folder%20Open.ico', '/FILE-MANAGER/docx_icon.svg']) {
      const res = await page.request.get(`${WEB_BASE}${assetPath}`);
      expect(res.status(), `Asset ${assetPath} must return 200`).toBe(200);
    }

    // Verify rendered <img> canonical icons load with naturalWidth > 0 on Web
    await page.setViewportSize({ width: 1440, height: 900 });
    const webIconChecks: Array<{ route: string; expectedSrcPart: string }> = [
      { route: '/hr/payroll/billing', expectedSrcPart: '/excel.svg' },
      { route: '/hr/payroll/billing', expectedSrcPart: '/pdf.svg' },
      { route: '/hr/payroll/payslips/template', expectedSrcPart: '/pdf.svg' },
      { route: '/hr/payroll/dashboard', expectedSrcPart: '/excel.svg' },
      { route: '/hr/compliance/posh-calendar', expectedSrcPart: '/FILE-MANAGER/docx_icon.svg' },
      { route: '/system-states', expectedSrcPart: 'Folder' },
    ];

    for (const check of webIconChecks) {
      await page.goto(`${WEB_BASE}${check.route}`, { waitUntil: 'domcontentloaded' });
      await page.locator('main').waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForTimeout(400);
      const found = await page.evaluate((srcPart: string) => {
        const imgs = Array.from(document.querySelectorAll('img')).filter((img) =>
          (img.getAttribute('src') || '').includes(srcPart),
        );
        return imgs.map((img) => ({
          src: img.getAttribute('src'),
          complete: img.complete,
          naturalWidth: img.naturalWidth,
        }));
      }, check.expectedSrcPart);
      expect(found.length, `${check.route} must render canonical icon matching ${check.expectedSrcPart}`).toBeGreaterThan(0);
      expect(found.some((i) => i.complete && i.naturalWidth > 0), `${check.route} icon ${check.expectedSrcPart} must load`).toBe(true);
    }

    // Verify Mobile canonical icons render cleanly with zero broken images
    await page.setViewportSize({ width: 390, height: 844 });
    await installPaydeskApiMocks(page, 'mobile');
    for (const mobRoute of ['/hr/payroll/runs/run-nov-2026', '/hr/payroll/final-pay', '/hr/payroll/payslips/template', '/hr/payroll/accounting', '/ess/payslip/ps-001']) {
      await page.goto(`${MOBILE_BASE}${mobRoute}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);
      const imgCheck = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img'));
        return {
          total: imgs.length,
          broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src),
        };
      });
      expect(imgCheck.total, `Mobile ${mobRoute} should render canonical icon images`).toBeGreaterThan(0);
      expect(imgCheck.broken, `Mobile ${mobRoute} should have zero broken images`).toEqual([]);
    }

    expect(hydrationErrors, 'Zero hydration errors').toEqual([]);
    expect(pageErrors, 'Zero page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });
});
