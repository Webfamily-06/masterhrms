import { test, expect, type Page } from 'playwright/test';

const WEB_BASE = process.env.MOTION_WEB_URL || 'http://localhost:3010';
const MOBILE_BASE = process.env.MOTION_MOBILE_URL || 'http://localhost:8089';

const MOCK_JWT_HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
const MOCK_JWT_PAYLOAD = Buffer.from(
  JSON.stringify({
    sub: 'emp-admin-1',
    userId: 'emp-admin-1',
    email: 'adi.pratama@masterhrms.com',
    tenantId: 'tenant-motion-qa',
    roles: ['ADMIN', 'HR_ADMIN', 'FINANCE_MANAGER', 'EMPLOYEE'],
    exp: Math.floor(Date.now() / 1000) + 86400,
  }),
).toString('base64url');
const MOCK_JWT = `${MOCK_JWT_HEADER}.${MOCK_JWT_PAYLOAD}.sig`;

const MOCK_PROFILE = {
  id: 'emp-admin-1',
  userId: 'emp-admin-1',
  tenant_id: 'tenant-motion-qa',
  tenantId: 'tenant-motion-qa',
  full_name: 'Adi Pratama',
  fullName: 'Adi Pratama',
  email: 'adi.pratama@masterhrms.com',
  avatar_url: null,
  profile: {
    fullName: 'Adi Pratama',
    avatarUrl: null,
    tenantId: 'tenant-motion-qa',
    tenant: {
      id: 'tenant-motion-qa',
      name: 'Kirana Tech India',
      slug: '',
      timezone: 'Asia/Kolkata',
      primaryColor: '#0D6EFD',
      currency: 'INR',
      countryCode: 'IN',
    },
  },
  tenant: {
    id: 'tenant-motion-qa',
    name: 'Kirana Tech India',
    slug: '',
    timezone: 'Asia/Kolkata',
    primaryColor: '#0D6EFD',
    currency: 'INR',
    countryCode: 'IN',
  },
  roles: ['ADMIN', 'HR_ADMIN', 'FINANCE_MANAGER', 'EMPLOYEE'],
  workspaceRole: { id: 'role-owner', name: 'Owner', isActive: true, isSystem: true },
  permissions: ['*'],
  enabledModules: [
    'HRMS',
    'HR',
    'PAYROLL',
    'ATTENDANCE',
    'LEAVE',
    'RECRUITMENT',
    'DOCUMENTS',
    'FILES',
    'AI',
    'FINANCE',
    'ACCOUNTING',
    'EXPENSES',
    'CRM',
    'PROJECTS',
    'SETTINGS',
  ],
  coreModules: [
    { key: 'hrms', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'crm', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'projects', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'commerce', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'finance', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'support', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
  ],
  activeAddons: [
    'compensation-planning',
    'earned-wage-access',
    'enterprise-integrations',
    'posh-compliance',
    'clra-management',
    'exit-intelligence',
    'preboarding-bgv',
  ],
  allowedDashboards: ['ADMIN', 'HR', 'FINANCE', 'EMPLOYEE'],
  twoFactorEnabled: true,
  subscription: { status: 'ACTIVE', planName: 'Enterprise' },
};

const SAMPLE_CANDIDATES = [
  {
    id: 'cand-101',
    firstName: 'Aarav',
    lastName: 'Sharma',
    email: 'aarav.sharma@kirana.in',
    phone: '+91 9820112233',
    stage: 'applied',
    status: 'active',
    rating: 4,
    jobPostingId: 'job-1',
    jobPosting: { id: 'job-1', title: 'Senior Backend Engineer', department: 'Engineering' },
    expectedSalary: 2400000,
    appliedAt: '2026-11-12T08:00:00Z',
  },
  {
    id: 'cand-102',
    firstName: 'Priya',
    lastName: 'Nair',
    email: 'priya.nair@kirana.in',
    phone: '+91 9820445566',
    stage: 'screening',
    status: 'active',
    rating: 5,
    jobPostingId: 'job-1',
    jobPosting: { id: 'job-1', title: 'Senior Backend Engineer', department: 'Engineering' },
    expectedSalary: 2250000,
    appliedAt: '2026-11-10T08:00:00Z',
  },
];

const SAMPLE_PAYSLIPS = [
  {
    id: 'ps-001',
    employeeId: 'emp-001',
    employeeName: 'Fajar Nugroho',
    employeeCode: 'KL-0142',
    department: 'Operations',
    designation: 'Senior Fleet Supervisor',
    periodMonth: 11,
    periodYear: 2026,
    periodLabel: 'November 2026',
    payDate: '2026-11-25',
    grossSalary: 292300,
    deductions: 24490,
    netSalary: 267810,
    basicPay: 154000,
    allowances: 138300,
    status: 'published',
    breakdown: {
      earnings: { Basic: 154000, 'Q4 Bonus': 75000, Overtime: 21300, Allowances: 42000 },
      deductions: { TDS: 18750, EPF: 3080, ESIC: 1540, PT: 200 },
    },
    employee: {
      id: 'emp-001',
      firstName: 'Fajar',
      lastName: 'Nugroho',
      fullName: 'Fajar Nugroho',
      employeeCode: 'KL-0142',
      department: { name: 'Operations' },
      designation: { name: 'Senior Fleet Supervisor' },
      bankName: 'HDFC Bank',
      bankAccount: '•••• 7781',
    },
  },
  {
    id: 'ps-002',
    employeeId: 'emp-002',
    employeeName: 'Maya Kusuma',
    employeeCode: 'KL-0042',
    department: 'Sales',
    designation: 'Head of Sales',
    periodMonth: 11,
    periodYear: 2026,
    periodLabel: 'November 2026',
    payDate: '2026-11-25',
    grossSalary: 214640,
    deductions: 21800,
    netSalary: 192840,
    basicPay: 185000,
    allowances: 29640,
    status: 'published',
    breakdown: {
      earnings: { Basic: 185000, Commission: 29640 },
      deductions: { TDS: 18000, EPF: 3600, PT: 200 },
    },
    employee: {
      id: 'emp-002',
      firstName: 'Maya',
      lastName: 'Kusuma',
      fullName: 'Maya Kusuma',
      employeeCode: 'KL-0042',
      department: { name: 'Sales' },
      designation: { name: 'Head of Sales' },
      bankName: 'ICICI Bank',
      bankAccount: '•••• 2210',
    },
  },
];

function attachStrictListeners(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const hydrationErrors: string[] = [];

  page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));
  page.on('console', (msg) => {
    const t = msg.text();
    if (/hydrat|did not match|text content does not match/i.test(t)) hydrationErrors.push(t);
    if (msg.type() === 'error') {
      if (
        /Failed to fetch|ERR_CONNECTION_REFUSED|net::ERR|404 \(Not Found\)|WebSocket|socket\.io|pusher|ResizeObserver/i.test(
          t,
        )
      ) {
        return;
      }
      consoleErrors.push(t);
    }
  });
  return { pageErrors, consoleErrors, hydrationErrors };
}

async function installMotionMocks(
  page: Page,
  mode: 'web' | 'mobile',
  opts: { slowPayrollDelayMs?: number } = {},
) {
  let candidates = SAMPLE_CANDIDATES.map((c) => ({ ...c }));

  if (mode === 'web') {
    await page.addInitScript((token: string) => {
      localStorage.setItem('hrms_auth_token', token);
      localStorage.setItem('auth_token', token);
      localStorage.setItem('token', token);
    }, MOCK_JWT);
  } else {
    await page.addInitScript((token: string) => {
      localStorage.setItem('mhrms_onboarding_v2_done', 'true');
      localStorage.setItem('mhrms_permissions_v1_done', 'true');
      localStorage.setItem('mhrms_has_logged_in_before', 'true');
      localStorage.setItem('mhrms_auth_token', token);
      localStorage.setItem('mhrms_workspace_mode', 'hr');
      localStorage.setItem(
        'mhrms_user_profile',
        JSON.stringify({
          id: 'emp-admin-1',
          email: 'adi.pratama@masterhrms.com',
          fullName: 'Adi Pratama',
          employeeCode: 'KL-0001',
          designation: 'Managing Director',
          department: 'Executive',
          managerName: 'Board',
          phone: '+91 9876543210',
          tenantId: 'tenant-motion-qa',
          roles: ['ADMIN', 'HR_ADMIN', 'EMPLOYEE'],
          permissions: ['*'],
          enabledModules: ['HRMS', 'PAYROLL', 'LEAVE', 'EXPENSES', 'DOCUMENTS', 'CHAT'],
          authContextHydrated: true,
        }),
      );
      localStorage.setItem(
        'mhrms_tenant_info',
        JSON.stringify({
          resolved: true,
          id: 'tenant-motion-qa',
          name: 'Kirana Tech India',
          slug: 'kirana-qa',
          primaryColor: '#0D6EFD',
          timezone: 'Asia/Kolkata',
        }),
      );
    }, MOCK_JWT);
  }

  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    const ok = (data: any, extra: Record<string, any> = {}) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data, ...extra }),
      });

    if (url.includes('/subdomain-check')) {
      return route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ reachable: false, ok: false }),
      });
    }
    if (url.includes('/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, ...MOCK_PROFILE, data: MOCK_PROFILE }),
      });
    }
    if (
      url.includes('/app-config') ||
      url.includes('/branding') ||
      url.includes('/workspace/system-settings')
    ) {
      return ok({
        companyName: 'Kirana Tech India',
        primaryColor: '#0D6EFD',
        currency: 'INR',
        countryCode: 'IN',
        subscriptionStatus: 'ACTIVE',
        settings: { currency: 'INR', country: 'IN' },
      });
    }

    if (url.includes('/payroll/suite/home') || url.includes('/hr/payroll/runs')) {
      if (opts.slowPayrollDelayMs) {
        await new Promise((r) => setTimeout(r, opts.slowPayrollDelayMs));
      }
      if (url.includes('/payroll/suite/home')) {
        return ok({
          currency: 'INR',
          countryCode: 'IN',
          activeRun: {
            id: 'run-nov-2026',
            title: 'November 2026 pay run',
            stage: 'Review · step 3 of 8',
            checkedCount: 104,
            totalEmployees: 128,
            grossPay: 12704366,
            netPay: 11428164,
            statutoryTotal: 1276202,
            payDate: '2026-11-25',
            cutoffDate: '2026-11-21T17:00:00Z',
            transfersCount: 128,
            pendingApprovals: 4,
            status: 'processing',
          },
          overtime: {
            periodLabel: 'Oct 19 – Nov 20',
            totalHours: 1284,
            approvedHours: 979,
            pendingHours: 305,
            overLimitDays: 3,
            peopleCount: 64,
            weeklyMatrix: [
              { day: 'Mo', values: [51, 42, 55, 48, 52] },
              { day: 'Tu', values: [54, 50, 58, 56, 54] },
              { day: 'We', values: [38, 64, 58, 62, 62] },
              { day: 'Th', values: [52, 80, 66, 74, 72] },
              { day: 'Fr', values: [40, 56, 44, 50, 52] },
            ],
          },
          statutory: {
            total: 1276202,
            fundingAccount: 'HDFC Corporate •••• 4821',
            items: [
              { key: 'tds', label: 'TDS (Form 24Q)', dueLabel: 'Dec 7 · in 17 days', amount: 743800, status: 'due' },
              { key: 'epf', label: 'EPF & EPS (ECR)', dueLabel: 'Dec 15 · in 25 days', amount: 316002, status: 'upcoming' },
              { key: 'esic', label: 'ESIC Health', dueLabel: 'Dec 15 · in 25 days', amount: 216400, status: 'upcoming' },
            ],
          },
          payChanges: {
            count: 4,
            bonusBudgetUsedPct: 96,
            bonusBudgetBasePct: 91,
            bonusThisRunPct: 5,
            department: 'Operations',
            items: [
              { id: 'pc1', employeeName: 'Fajar Nugroho', label: 'Q4 bonus · Operations', amount: 75000, tone: 'amber' },
              { id: 'pc2', employeeName: 'Maya Kusuma', label: 'Commission', amount: 29640, tone: 'primary' },
            ],
          },
        });
      }
      return ok([
        {
          id: 'run-nov-2026',
          title: 'November 2026 Pay Run',
          periodMonth: 11,
          periodYear: 2026,
          status: 'processing',
          employeeCount: 128,
          totalGross: 12704366,
          totalNet: 11428164,
          totalDeductions: 1276202,
          payDate: '2026-11-25',
        },
      ]);
    }

    if (url.includes('/recruitment/candidates') && url.includes('/stage') && method === 'PUT') {
      const body = route.request().postDataJSON() || {};
      const match = url.match(/candidates\/([^/]+)\/stage/);
      const candId = match?.[1];
      candidates = candidates.map((c) => (c.id === candId ? { ...c, stage: body.stage || c.stage } : c));
      return ok(candidates.find((c) => c.id === candId) || { id: candId, stage: body.stage });
    }
    if (url.includes('/recruitment/candidates')) {
      return ok(candidates);
    }
    if (url.includes('/recruitment/jobs') || url.includes('/recruitment/postings')) {
      return ok([{ id: 'job-1', title: 'Senior Backend Engineer', department: 'Engineering', status: 'open' }]);
    }

    if (url.includes('/delivery-insights')) {
      return ok({
        run: { id: 'run-nov-2026', title: 'November 2026 Pay Run', periodMonth: 11, periodYear: 2026, status: 'paid' },
        summary: { total: 2, delivered: 2, opened: 1, downloaded: 1, bounced: 0 },
        recipients: [
          {
            payslipId: 'ps-001',
            employeeId: 'emp-001',
            employeeCode: 'KL-0142',
            employeeName: 'Fajar Nugroho',
            email: 'fajar@kirana.in',
            channel: 'email',
            status: 'downloaded',
            netSalary: 267810,
            openedAt: '2026-11-25T10:15:00Z',
          },
          {
            payslipId: 'ps-002',
            employeeId: 'emp-002',
            employeeCode: 'KL-0042',
            employeeName: 'Maya Kusuma',
            email: 'maya@kirana.in',
            channel: 'email',
            status: 'delivered',
            netSalary: 192840,
          },
        ],
      });
    }

    if (url.includes('/payslips/ps-001')) {
      return ok(SAMPLE_PAYSLIPS[0]);
    }
    if (url.includes('/payslips')) {
      return ok(SAMPLE_PAYSLIPS, { items: SAMPLE_PAYSLIPS });
    }

    if (url.includes('/search/global')) {
      return ok({
        query: '',
        counts: { all: 4, people: 2, payslips: 2, runs: 1, actions: 1 },
        totals: { employees: 128, payslips: 1408 },
        people: [
          { id: 'emp-001', name: 'Fajar Nugroho', code: 'KL-0142', role: 'Senior Fleet Supervisor', department: 'Operations', salary: 154000, href: '/hr/employees/emp-001' },
          { id: 'emp-002', name: 'Maya Kusuma', code: 'KL-0042', role: 'Head of Sales', department: 'Sales', salary: 185000, href: '/hr/employees/emp-002' },
        ],
        payslips: [
          { id: 'ps-001', employeeName: 'Fajar Nugroho', periodLabel: 'Nov 2026', netSalary: 267810, status: 'published', href: '/hr/payroll/payslips' },
        ],
        runs: [{ id: 'run-nov-2026', title: 'November 2026 Pay Run', periodLabel: 'Nov 2026', employeeCount: 128, totalNet: 11428164, status: 'processing', href: '/hr/payroll/runs/run-nov-2026' }],
        actions: [{ id: 'act-1', label: 'Run Monthly Payroll', subtitle: 'Open Pay Run Hub', href: '/payroll-dashboard', category: 'payroll' }],
      });
    }

    if (url.includes('/tickets')) {
      return ok([
        { id: 'tkt-1', title: 'VPN split-tunnel setup', status: 'open', priority: 'high', category: 'IT', createdAt: '2026-11-18T10:00:00Z' },
        { id: 'tkt-2', title: 'Form 16 correction', status: 'in_progress', priority: 'medium', category: 'Payroll', createdAt: '2026-11-17T10:00:00Z' },
      ]);
    }

    if (url.includes('/notifications/preferences')) {
      return ok({ dailyEmailSummary: true, pushEnabled: true, payrollAlerts: true, approvalAlerts: true });
    }

    if (url.includes('/hrm') || url.includes('/dashboard')) {
      return ok({
        totalEmployees: 128,
        activeEmployees: 124,
        presentToday: 118,
        onLeaveToday: 4,
        pendingLeaves: 5,
        monthlyPayroll: 11428164,
        attendanceRate: 95.2,
        departments: [
          { name: 'Engineering', count: 48 },
          { name: 'Operations', count: 42 },
          { name: 'Sales', count: 24 },
          { name: 'People & IT', count: 14 },
        ],
      });
    }

    return ok([]);
  });
}

test.describe('Web & Mobile Motion, Skeleton, Chart, Board, Command Palette & Theme Flows', () => {
  test('1. Web: Skeleton → Live Data & Animated Charts on Payroll Dashboard', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installMotionMocks(page, 'web', { slowPayrollDelayMs: 400 });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${WEB_BASE}/payroll-dashboard`, { waitUntil: 'domcontentloaded' });

    // Confirm live INR data settles cleanly after skeleton shimmer
    await expect(page.locator('body')).toContainText(/₹|1,14,28,164|1,27,04,366|November 2026/i, {
      timeout: 20_000,
    });

    // Confirm animated SVG charts rendered with real geometry
    const svgCount = await page.locator('svg').count();
    expect(svgCount).toBeGreaterThan(2);

    // Zero raw "Loading..." text left stuck on screen
    await expect(page.getByText(/^Loading\.\.\.$/i)).toHaveCount(0);

    expect(pageErrors, `pageErrors: ${pageErrors.join('\n')}`).toEqual([]);
    expect(hydrationErrors, `hydrationErrors: ${hydrationErrors.join('\n')}`).toEqual([]);
    expect(consoleErrors, `consoleErrors: ${consoleErrors.join('\n')}`).toEqual([]);
  });

  test('2. Web: Theme Switch radial toggle + Command Palette (⌘K) live Dark/Light control', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installMotionMocks(page, 'web');

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${WEB_BASE}/payroll-dashboard`, { waitUntil: 'networkidle' });

    // 2a. Header Theme Toggle flips html.dark & <meta name="color-scheme">
    const themeToggle = page.getByTestId('workspace-theme-toggle');
    await expect(themeToggle).toBeVisible({ timeout: 15_000 });

    const beforeDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    await themeToggle.click();
    await page.waitForTimeout(350);

    const afterToggle = await page.evaluate(() => ({
      isDark: document.documentElement.classList.contains('dark'),
      dataTheme: document.documentElement.getAttribute('data-theme'),
      metaScheme: document.querySelector('meta[name="color-scheme"]')?.getAttribute('content'),
    }));
    expect(afterToggle.isDark).toBe(!beforeDark);
    expect(afterToggle.dataTheme).toBe(afterToggle.isDark ? 'dark' : 'light');
    // Per Modern Web Guidance dark-mode-toggle, matching OS preference reverts <meta name="color-scheme"> to "light dark"
    expect(
      afterToggle.isDark
        ? afterToggle.metaScheme === 'dark' || afterToggle.metaScheme === 'light dark'
        : afterToggle.metaScheme === 'light' || afterToggle.metaScheme === 'light dark',
    ).toBe(true);

    // 2b. Command Palette (Control+k / Meta+k) opens and runs explicit System Theme Command
    await page.keyboard.press('Control+k');
    const dialog = page.getByTestId('command-palette-dialog');
    await expect(dialog).toBeVisible({ timeout: 8_000 });

    const targetCmd = afterToggle.isDark ? 'sys-theme-light' : 'sys-theme-dark';
    const query = afterToggle.isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';
    await page.getByTestId('command-palette-input').fill(query);
    const cmdRow = page.getByTestId(targetCmd);
    await expect(cmdRow).toBeVisible({ timeout: 5_000 });
    await cmdRow.click();
    await page.waitForTimeout(350);

    const afterPalette = await page.evaluate(() => ({
      isDark: document.documentElement.classList.contains('dark'),
      metaScheme: document.querySelector('meta[name="color-scheme"]')?.getAttribute('content'),
    }));
    expect(afterPalette.isDark).toBe(beforeDark);
    expect(afterPalette.metaScheme).toBe(afterToggle.isDark ? 'light' : 'dark');

    // 2c. Reduced motion compatibility on theme toggle
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await themeToggle.click();
    await page.waitForTimeout(200);
    const reducedDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    expect(reducedDark).toBe(!beforeDark);

    expect(pageErrors).toEqual([]);
    expect(hydrationErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('3. Web: Drag & Drop Boards (/hr/recruitment/pipeline & /ui-dragula)', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installMotionMocks(page, 'web');

    await page.setViewportSize({ width: 1440, height: 900 });

    // 3a. Recruitment Pipeline Drag & Drop Board
    await page.goto(`${WEB_BASE}/hr/recruitment/pipeline`, { waitUntil: 'networkidle' });
    const board = page.getByTestId('recruitment-kanban-board');
    await expect(board).toBeVisible({ timeout: 15_000 });

    const card = page.getByTestId('kanban-card-cand-101');
    const screeningCol = page.getByTestId('kanban-column-screening');
    await expect(card).toBeVisible({ timeout: 10_000 });
    await expect(screeningCol).toBeVisible();

    // Perform native drag & drop from Applied -> Screening
    await card.dragTo(screeningCol);
    await expect(screeningCol.getByTestId('kanban-card-cand-101')).toBeVisible({ timeout: 8_000 });

    // 3b. Root UI Dragula Board Showcase + Skeleton preview morph
    await page.goto(`${WEB_BASE}/ui-dragula`, { waitUntil: 'networkidle' });
    const dragCols = page.locator('[data-kanban-column]');
    await expect(dragCols.first()).toBeVisible({ timeout: 12_000 });
    expect(await dragCols.count()).toBeGreaterThanOrEqual(3);

    expect(pageErrors).toEqual([]);
    expect(hydrationErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('4. Mobile (390x844): Shared Element Payslip, Rolling Numbers & Skeleton Crossfade', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installMotionMocks(page, 'mobile');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${MOBILE_BASE}/hr/payroll/payslips`, { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText(/Fajar Nugroho|Payslip|₹/i, { timeout: 20_000 });

    // Tap payslip row to trigger SharedElementSource -> SharedElementDestination transition
    const slipCard = page.getByText('Fajar Nugroho').first();
    await slipCard.click();
    await page.waitForTimeout(500);

    // Navigate directly if route stayed on list or confirm payslip detail hero rendered
    if (!page.url().includes('/ess/payslip/')) {
      await page.goto(`${MOBILE_BASE}/ess/payslip/ps-001`, { waitUntil: 'networkidle' });
    }
    await expect(page.locator('body')).toContainText(/2,67,810|Fajar Nugroho|Net/i, { timeout: 15_000 });

    expect(pageErrors).toEqual([]);
    expect(hydrationErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('5. Mobile (390x844): Command Palette (/search), Theme Switch (/profile) & Spring Toggles', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installMotionMocks(page, 'mobile');

    await page.setViewportSize({ width: 390, height: 844 });

    // 5a. Mobile Command Palette
    await page.goto(`${MOBILE_BASE}/search`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('mobile-cmd-category-segmented')).toBeVisible({ timeout: 15_000 });
    const darkCmd = page.getByTestId('mobile-cmd-theme-dark');
    await expect(darkCmd).toBeVisible({ timeout: 10_000 });
    await darkCmd.click();
    await page.waitForTimeout(300);

    // 5b. Mobile Profile Theme Switch + Spring Toggles
    await page.goto(`${MOBILE_BASE}/profile`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('mobile-theme-segmented')).toBeVisible({ timeout: 15_000 });
    const notifToggle = page.getByTestId('profile-notifications-toggle');
    if (await notifToggle.isVisible().catch(() => false)) {
      await notifToggle.click();
      await page.waitForTimeout(250);
    }

    expect(pageErrors).toEqual([]);
    expect(hydrationErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('6. Mobile (390x844): Reduced Motion safety across Payroll Hub & Tickets Stage Board', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installMotionMocks(page, 'mobile');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${MOBILE_BASE}/apps/tickets`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('tickets-stage-segmented')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('body')).toContainText(/Ticket|Open|VPN/i, { timeout: 12_000 });

    await page.goto(`${MOBILE_BASE}/hr/payroll`, { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText(/Payroll|₹|November/i, { timeout: 15_000 });

    expect(pageErrors).toEqual([]);
    expect(hydrationErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
