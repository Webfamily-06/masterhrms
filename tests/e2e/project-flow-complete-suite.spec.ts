import { test, expect, type Page } from 'playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const WEB_BASE = process.env.PROJECTS_WEB_URL || 'http://localhost:3010';
const MOBILE_BASE = process.env.PROJECTS_MOBILE_URL || 'http://localhost:8089';
const SHOT_DIR = path.resolve(
  '/Users/apple/.gemini/antigravity/brain/b2d91ea3-6cc4-4a02-99e7-39a9e354fea1/scratch/projects-e2e-shots',
);
fs.mkdirSync(SHOT_DIR, { recursive: true });

type QaRole = 'admin' | 'hr' | 'manager' | 'employee' | 'customer';

function makeJwt(role: QaRole): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const roleList =
    role === 'admin'
      ? ['ADMIN', 'HR_ADMIN', 'EMPLOYEE']
      : role === 'hr'
        ? ['HR_MANAGER', 'EMPLOYEE']
        : role === 'manager'
          ? ['MANAGER', 'EMPLOYEE']
          : role === 'customer'
            ? ['CUSTOMER']
            : ['EMPLOYEE'];
  const payload = Buffer.from(
    JSON.stringify({
      sub: `user-${role}`,
      userId: `user-${role}`,
      email: `${role}@kiranatech.in`,
      tenantId: 'tenant-projects-qa',
      roles: roleList,
      exp: Math.floor(Date.now() / 1000) + 86400,
    }),
  ).toString('base64url');
  return `${header}.${payload}.sig`;
}

function makeProfile(role: QaRole) {
  const perms =
    role === 'admin'
      ? ['*']
      : role === 'hr'
        ? ['hrm.*', 'project.*', 'reports.view']
        : role === 'manager'
          ? ['project.*', 'hrm.attendance.approve', 'hrm.leave.approve']
          : role === 'customer'
            ? ['client.portal.view']
            : [
                'project.dashboard.view',
                'project.projects.view',
                'project.tasks.view',
                'project.tasks.create',
                'project.tasks.edit',
                'project.discussions.view',
                'project.discussions.create',
                'project.files.view',
                'project.files.create',
                'project.notifications.view',
                'project.notifications.manage',
              ];
  const roles =
    role === 'admin'
      ? ['ADMIN', 'HR_ADMIN', 'EMPLOYEE']
      : role === 'hr'
        ? ['HR_MANAGER', 'EMPLOYEE']
        : role === 'manager'
          ? ['MANAGER', 'EMPLOYEE']
          : role === 'customer'
            ? ['CUSTOMER']
            : ['EMPLOYEE'];

  const fullName =
    role === 'admin'
      ? 'Adi Pratama'
      : role === 'hr'
        ? 'Maya Kusuma'
        : role === 'manager'
          ? 'Bima Prasetyo'
          : role === 'customer'
            ? 'Rohan Mehta (Acme Client)'
            : 'Dewi Lestari';

  return {
    id: `user-${role}`,
    userId: `user-${role}`,
    tenantId: 'tenant-projects-qa',
    tenant_id: 'tenant-projects-qa',
    fullName,
    full_name: fullName,
    email: `${role}@kiranatech.in`,
    profile: {
      fullName,
      avatarUrl: null,
      tenantId: 'tenant-projects-qa',
      tenant: {
        id: 'tenant-projects-qa',
        name: 'Kirana Tech India',
        slug: 'kirana-qa',
        timezone: 'Asia/Kolkata',
        primaryColor: '#0D6EFD',
        currency: 'INR',
        countryCode: 'IN',
      },
    },
    tenant: {
      id: 'tenant-projects-qa',
      name: 'Kirana Tech India',
      slug: 'kirana-qa',
      timezone: 'Asia/Kolkata',
      primaryColor: '#0D6EFD',
      currency: 'INR',
      countryCode: 'IN',
    },
    roles,
    workspaceRole: {
      id: `role-${role}`,
      name: role === 'admin' ? 'Owner' : role === 'hr' ? 'HR Manager' : role,
      isActive: true,
      isSystem: true,
    },
    permissions: perms,
    enabledModules: ['HRMS', 'HR', 'PROJECTS', 'PAYROLL', 'ATTENDANCE', 'LEAVE', 'FILES', 'DOCUMENTS', 'CHAT'],
    coreModules: [
      { key: 'hrms', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
      { key: 'crm', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
      { key: 'projects', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
      { key: 'commerce', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
      { key: 'finance', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
      { key: 'support', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    ],
    activeAddons: ['projects', 'smart-attendance'],
    allowedDashboards:
      role === 'customer'
        ? ['CUSTOMER']
        : role === 'employee'
          ? ['EMPLOYEE']
          : role === 'hr' || role === 'admin'
            ? ['ADMIN', 'HR', 'EMPLOYEE']
            : ['MANAGER', 'EMPLOYEE'],
    subscription: { status: 'ACTIVE', planName: 'Enterprise' },
  };
}

const SAMPLE_PROJECT = {
  id: 'proj-1',
  name: 'FY27 Payroll & Mobile Rollout',
  description: 'End-to-end delivery of HRMS & INR payroll across regional hubs.',
  status: 'active',
  priority: 'high',
  color: '#0D6EFD',
  section: 'all',
  isFavorite: true,
  isArchived: false,
  isDeleted: false,
  clientName: 'Kirana Enterprise Client',
  budget: 1250000,
  hourlyRate: 1500,
  currency: 'INR',
  healthStatus: 'on_track',
  healthSummary: 'Sprint 3 velocity on schedule',
  progress: 50,
  startDate: '2026-11-01',
  dueDate: '2027-01-31',
  taskCount: 2,
  doneCount: 1,
  shareToken: 'qa-share-token',
  taskStates: [
    { key: 'todo', label: 'To Do', color: '#64748b', hidden: false, order: 0 },
    { key: 'in_progress', label: 'In Progress', color: '#f59e0b', hidden: false, order: 1 },
    { key: 'done', label: 'Done', color: '#16a34a', hidden: false, order: 2 },
  ],
  tagsCatalog: [
    { id: 'tg-1', label: 'Payroll', color: '#0d6efd' },
    { id: 'tg-2', label: 'Mobile', color: '#7c3aed' },
  ],
  members: [
    {
      id: 'mem-1',
      userId: 'user-admin',
      name: 'Adi Pratama',
      email: 'admin@kiranatech.in',
      avatarUrl: null,
      accessLevel: 'can_edit',
      inviteStatus: 'active',
      createdAt: '2026-11-01T08:00:00Z',
    },
    {
      id: 'mem-2',
      userId: 'user-employee',
      name: 'Dewi Lestari',
      email: 'employee@kiranatech.in',
      avatarUrl: null,
      accessLevel: 'can_edit',
      inviteStatus: 'active',
      createdAt: '2026-11-02T08:00:00Z',
    },
  ],
  createdAt: '2026-11-01T08:00:00Z',
  updatedAt: '2026-12-10T08:00:00Z',
};

const SAMPLE_TASKS = [
  {
    id: 'tsk-1',
    projectId: 'proj-1',
    taskKey: 'PRJ-101',
    title: 'Finalize INR Timesheet Billing Engine',
    description: 'Link approved timesheets with GST sale creation.',
    status: 'in_progress',
    priority: 'high',
    assignee: 'Dewi Lestari',
    assignees: [{ userId: 'user-employee', name: 'Dewi Lestari', email: 'employee@kiranatech.in', avatarUrl: null }],
    viewers: [],
    tags: ['Payroll'],
    subtasks: [{ id: 'sub-1', title: 'Verify IGST breakdown', done: true }],
    sprintId: 'spr-1',
    storyPoints: 5,
    estimatedHours: 8,
    billable: true,
    blockedByTaskIds: [],
    attachments: [{ id: 'f-1', name: 'Billing_Spec.pdf', url: '/files/Billing_Spec.pdf', sizeBytes: 120400 }],
    progress: 60,
    createdBy: 'Adi Pratama',
    comments: [{ id: 'c-1', author: 'Adi Pratama', content: 'Ready for review', createdAt: '2026-12-09T10:00:00Z' }],
    activities: [],
    isFavorite: true,
    dueDate: '2026-12-20T16:30:00Z',
    scheduledStart: '2026-12-01T09:00:00Z',
    scheduledEnd: '2026-12-20T17:00:00Z',
    closedAt: '',
    createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-10T09:00:00Z',
  },
  {
    id: 'tsk-2',
    projectId: 'proj-1',
    taskKey: 'PRJ-102',
    title: 'Deploy iOS 26 Shared Element Portfolio',
    description: 'Implement Reanimated hero transitions & RAID log.',
    status: 'done',
    priority: 'medium',
    assignee: 'Adi Pratama',
    assignees: [{ userId: 'user-admin', name: 'Adi Pratama', email: 'admin@kiranatech.in', avatarUrl: null }],
    viewers: [],
    tags: ['Mobile'],
    subtasks: [],
    sprintId: 'spr-1',
    storyPoints: 3,
    estimatedHours: 6,
    billable: true,
    blockedByTaskIds: [],
    attachments: [],
    progress: 100,
    createdBy: 'Adi Pratama',
    comments: [],
    activities: [],
    isFavorite: false,
    dueDate: '2026-12-18T16:30:00Z',
    scheduledStart: '2026-11-28T09:00:00Z',
    scheduledEnd: '2026-12-12T17:00:00Z',
    closedAt: '2026-12-12T17:00:00Z',
    createdAt: '2026-11-28T09:00:00Z',
    updatedAt: '2026-12-12T17:00:00Z',
  },
];

const SAMPLE_MILESTONES = [
  {
    id: 'ms-1',
    projectId: 'proj-1',
    title: 'Phase 1 Discovery & Schema',
    description: 'Sign off additive Prisma schema & RBAC matrix',
    cost: 450000,
    status: 'completed',
    dueDate: '2026-12-15',
    saleId: null,
    invoicedAt: null,
    clientApprovalStatus: 'pending',
    progress: 100,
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

async function installProjectMocks(page: Page, mode: 'web' | 'mobile', role: QaRole | 'public') {
  const effectiveRole: QaRole = role === 'public' ? 'employee' : role;
  const jwt = makeJwt(effectiveRole);
  const profile = makeProfile(effectiveRole);

  if (role !== 'public') {
    if (mode === 'web') {
      await page.addInitScript((token: string) => {
        localStorage.setItem('hrms_auth_token', token);
        localStorage.setItem('auth_token', token);
        localStorage.setItem('token', token);
      }, jwt);
    } else {
      await page.addInitScript(
        (args: { token: string; profile: any; modeKey: string }) => {
          localStorage.setItem('mhrms_onboarding_v2_done', 'true');
          localStorage.setItem('mhrms_permissions_v1_done', 'true');
          localStorage.setItem('mhrms_has_logged_in_before', 'true');
          localStorage.setItem('mhrms_auth_token', args.token);
          localStorage.setItem('mhrms_workspace_mode', args.modeKey);
          localStorage.setItem('mhrms_user_profile', JSON.stringify(args.profile));
          localStorage.setItem(
            'mhrms_tenant_info',
            JSON.stringify({
              resolved: true,
              id: 'tenant-projects-qa',
              name: 'Kirana Tech India',
              slug: 'kirana-qa',
              primaryColor: '#0D6EFD',
              timezone: 'Asia/Kolkata',
            }),
          );
        },
        { token: jwt, profile, modeKey: role === 'hr' || role === 'admin' ? 'hr' : 'ess' },
      );
    }
  }

  let activeTimer: any = {
    id: 'tmr-1',
    projectId: 'proj-1',
    taskId: 'tsk-1',
    startedAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    notes: 'PRJ-101 Finalize INR Timesheet Billing Engine',
    task: { id: 'tsk-1', title: 'Finalize INR Timesheet Billing Engine', taskKey: 'PRJ-101', projectId: 'proj-1' },
  };

  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    const ok = (data: any, extra: Record<string, any> = {}) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data, ...extra }),
      });
    const raw = (payload: any, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) });

    if (url.includes('/subdomain-check')) {
      return raw({ reachable: false, ok: false }, 404);
    }
    if (url.includes('/auth/me')) {
      return raw({ success: true, ...profile, data: profile });
    }
    if (url.includes('/mobile/bootstrap')) {
      return ok({
        enabledModuleKeys: ['attendance', 'ess', 'projects', 'sales', 'leads', 'tickets', 'calendar'],
        modules: [
          { key: 'projects', label: 'Projects', description: 'Boards, sprints & RAID', route: '/apps/projects' },
        ],
      });
    }
    if (url.includes('/app-config') || url.includes('/branding') || url.includes('/workspace/system-settings')) {
      return ok({
        companyName: 'Kirana Tech India',
        primaryColor: '#0D6EFD',
        currency: 'INR',
        countryCode: 'IN',
        subscriptionStatus: 'ACTIVE',
        settings: { currency: 'INR', country: 'IN' },
      });
    }
    if (url.includes('/projects/public/')) {
      return raw({
        project: SAMPLE_PROJECT,
        milestones: SAMPLE_MILESTONES,
        tasks: SAMPLE_TASKS,
      });
    }
    if (url.includes('/client/my-projects')) {
      return raw({
        projects: [SAMPLE_PROJECT],
        milestones: SAMPLE_MILESTONES,
      });
    }
    if (url.includes('/projects/workspace')) {
      return raw({
        favorites: [SAMPLE_PROJECT],
        allProjects: [SAMPLE_PROJECT],
        companyStuff: [],
        projects: [SAMPLE_PROJECT],
        templates: [],
      });
    }
    if (url.includes('/projects/portfolio/summary')) {
      return raw({
        projects: [
          {
            ...SAMPLE_PROJECT,
            actualCost: 225000,
            billedRevenue: 450000,
            loggedHours: 140,
            variance: 1025000,
          },
        ],
        totals: { totalBudget: 1250000, totalCost: 225000, totalRevenue: 450000, activeCount: 1 },
      });
    }
    if (url.includes('/workspace-detail')) {
      return raw({
        project: SAMPLE_PROJECT,
        tasks: SAMPLE_TASKS,
        milestones: SAMPLE_MILESTONES,
        myAccessLevel: role === 'customer' ? 'can_view' : 'can_edit',
        orgUsers: [
          { userId: 'user-admin', employeeId: 'emp-1', name: 'Adi Pratama', email: 'admin@kiranatech.in', position: 'Director' },
          { userId: 'user-employee', employeeId: 'emp-2', name: 'Dewi Lestari', email: 'employee@kiranatech.in', position: 'Engineer' },
          { userId: 'user-hr', employeeId: 'emp-3', name: 'Maya Kusuma', email: 'hr@kiranatech.in', position: 'HR Manager' },
        ],
      });
    }
    if (url.includes('/projects/timer/active')) {
      return raw({ timer: activeTimer });
    }
    if (url.includes('/projects/timer/start')) {
      activeTimer = {
        id: 'tmr-1',
        projectId: 'proj-1',
        taskId: 'tsk-1',
        startedAt: new Date().toISOString(),
        notes: 'Started mobile timer',
      };
      return raw({ success: true, timer: activeTimer });
    }
    if (url.includes('/projects/timer/stop')) {
      activeTimer = null;
      return raw({ success: true, message: 'Stopped timer and logged 0.8h to Timesheets.' });
    }
    if (url.includes('/sprints')) {
      if (method === 'POST') return raw({ id: 'spr-new', name: 'Sprint 4', status: 'planning' }, 201);
      return raw({
        sprints: [
          {
            id: 'spr-1',
            projectId: 'proj-1',
            name: 'Sprint 3 · Billing & Mobile',
            goal: 'Complete INR invoicing & mobile parity',
            status: 'active',
            startDate: '2026-12-01',
            endDate: '2026-12-15',
            velocityTarget: 13,
            taskCount: 2,
            doneCount: 1,
            totalPoints: 8,
            completedPoints: 3,
            remainingPoints: 5,
          },
        ],
      });
    }
    if (url.includes('/risks')) {
      if (method === 'POST') {
        return raw(
          {
            id: 'risk-new',
            title: 'Payment gateway sandbox latency',
            type: 'risk',
            severity: 'high',
            status: 'open',
            mitigation: 'Use retry queue',
          },
          201,
        );
      }
      return raw({
        risks: [
          {
            id: 'risk-1',
            projectId: 'proj-1',
            title: 'GST E-Invoice schema validation delay',
            description: 'External GSP sandbox intermittent timeouts',
            type: 'risk',
            severity: 'high',
            status: 'open',
            mitigation: 'Buffer failed GST IRN payloads in queue',
            ownerName: 'Adi Pratama',
            createdAt: '2026-12-05T10:00:00Z',
          },
        ],
      });
    }
    if (url.includes('/files')) {
      return raw({
        files: [
          {
            id: 'f-1',
            name: 'Billing_Spec.pdf',
            extension: 'pdf',
            sizeBytes: 120400,
            url: '/files/Billing_Spec.pdf',
            uploadedBy: 'Adi Pratama',
            createdAt: '2026-12-02T10:00:00Z',
            updatedAt: '2026-12-02T10:00:00Z',
          },
          {
            id: 'f-2',
            name: 'Sprint_Velocity.xlsx',
            extension: 'xlsx',
            sizeBytes: 45200,
            url: '/files/Sprint_Velocity.xlsx',
            uploadedBy: 'Dewi Lestari',
            createdAt: '2026-12-08T10:00:00Z',
            updatedAt: '2026-12-08T10:00:00Z',
          },
        ],
      });
    }
    if (url.includes('/discussions')) {
      if (method === 'POST') {
        return raw({ id: 'disc-new', authorName: profile.fullName, content: 'Posted!', createdAt: new Date().toISOString() }, 201);
      }
      return raw({
        discussions: [
          { id: 'disc-1', authorName: 'Adi Pratama', content: 'Milestone 1 invoice ready to cut.', createdAt: '2026-12-10T09:00:00Z' },
        ],
      });
    }
    if (url.includes('/integrations')) {
      return raw({ integrations: [] });
    }
    if (url.includes('/notifications/preferences')) {
      return raw({
        mentionedMode: 'in_app',
        replyMode: 'in_app',
        assignedMode: 'in_app',
        overdueMode: 'in_app',
        dailySummaryMode: 'none',
        weeklySummaryMode: 'in_app',
        monthlySummaryMode: 'none',
      });
    }
    if (url.includes('/projects/capacity') || url.includes('/workload/')) {
      return raw({
        employees: [
          {
            employeeId: 'emp-2',
            name: 'Dewi Lestari',
            department: 'Engineering',
            weeklyCapacityHours: 40,
            assignedHours: 32,
            utilizationPct: 80,
            dailyHours: [6, 8, 6, 6, 6],
          },
        ],
        summary: { totalEmployees: 1, overloadedCount: 0, avgUtilizationPct: 80 },
      });
    }
    if (url.includes('/timesheets/lock-period')) {
      return raw({ success: true, lockedCount: 2, overtimeEmployees: 1, message: 'Period locked & overtime synced to Payroll.' });
    }
    if (url.includes('/approve') || url.includes('/reject')) {
      return raw({ success: true, status: url.includes('/approve') ? 'APPROVED' : 'REJECTED' });
    }
    if (url.includes('/timesheets')) {
      if (method === 'POST') return raw({ id: 'ts-new', hours: 4, status: 'PENDING' }, 201);
      return raw({
        items: [
          {
            id: 'ts-1',
            date: '2026-12-12',
            hours: 8,
            hoursWorked: 8,
            billable: true,
            billingRate: 1500,
            description: 'Implemented RAID Log & Timeline Gantt',
            status: 'PENDING',
            employee: { id: 'emp-2', firstName: 'Dewi', lastName: 'Lestari' },
            project: { id: 'proj-1', name: 'FY27 Payroll & Mobile Rollout' },
            task: { id: 'tsk-1', title: 'Finalize INR Timesheet Billing Engine' },
          },
        ],
        timesheets: [
          {
            id: 'ts-1',
            date: '2026-12-12',
            hours: 8,
            hoursWorked: 8,
            billable: true,
            billingRate: 1500,
            description: 'Implemented RAID Log & Timeline Gantt',
            status: 'PENDING',
            employee: { id: 'emp-2', firstName: 'Dewi', lastName: 'Lestari' },
            project: { id: 'proj-1', name: 'FY27 Payroll & Mobile Rollout' },
          },
        ],
      });
    }
    if (url.includes('/projects/proj-1/tasks')) {
      if (method === 'POST') return raw({ id: 'tsk-new', projectId: 'proj-1', title: 'New QA Task', status: 'todo', priority: 'medium' }, 201);
      if (method === 'PUT') return raw({ success: true, status: 'done' });
    }
    if (url.includes('/api/projects') && method === 'POST') {
      return raw({ ...SAMPLE_PROJECT, id: 'proj-new' }, 201);
    }
    if (url.includes('/api/projects') && method === 'GET') {
      return raw({ projects: [SAMPLE_PROJECT], items: [SAMPLE_PROJECT] });
    }
    if (url.includes('/v1/reports/run')) {
      return ok({
        columns: ['Project', 'Budget', 'Progress', 'Tasks'],
        rows: [{ Project: SAMPLE_PROJECT.name, Budget: 1250000, Progress: '50%', Tasks: 2 }],
        summary: { totalProjects: 1, totalBudget: 1250000 },
      });
    }
    if (url.includes('/v1/me/dashboard')) {
      return ok({
        employee: { id: 'emp-2', firstName: 'Dewi', lastName: 'Lestari' },
        projects: [SAMPLE_PROJECT],
        tasks: SAMPLE_TASKS,
      });
    }
    if (url.includes('/todos')) {
      return raw([{ id: 'td-1', title: 'Review sprint backlog', completed: false, priority: 'medium' }]);
    }
    if (url.includes('/search/global')) {
      return ok({
        query: 'project',
        people: [],
        payslips: [],
        runs: [],
        actions: [],
      });
    }
    return ok({});
  });
}

test.describe('MasterHRMS Webapp — Complete Project Flow & Multi-Role Verification', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('1. Admin: Sidebar, Projects Workspace (Overview, Kanban, Gantt Timeline, Sprints, RAID, Members, Files, Integrations), Command Palette & Theme', async ({
    page,
  }) => {
    test.setTimeout(90000);
    const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(page);
    await installProjectMocks(page, 'web', 'admin');

    // Open Projects Workspace
    await page.goto(`${WEB_BASE}/projects`, { waitUntil: 'domcontentloaded' });
    const overviewPanel = page.locator('div[data-testid="project-tab-overview"]');
    await overviewPanel.waitFor({ state: 'visible', timeout: 15000 });

    // Assert Overview renders INR ₹ and Edit Project + Bill Timesheets controls
    const overviewText = await overviewPanel.innerText();
    expect(overviewText).toContain('₹');
    expect(overviewText).not.toMatch(/\$\s?\d/);
    await page.locator('[data-testid="btn-edit-project"]').waitFor({ state: 'visible' });

    // Check Tasks Kanban + Switch to Timeline Gantt + Switch to Sprints
    await page.locator('[data-testid="project-tab-tasks"]').click();
    await page.locator('[data-testid="kanban-card-tsk-1"]').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByRole('button', { name: /Timeline/i }).click();
    await page.locator('[data-testid="tasks-timeline-view"]').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByRole('button', { name: /Sprints/i }).click();
    await page.getByText(/Sprint 3/i).first().waitFor({ state: 'visible', timeout: 10000 });

    // Check RAID Log Tab
    await page.locator('[data-testid="project-tab-risks"]').first().click();
    await page.locator('div[data-testid="project-tab-risks"]').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByText('GST E-Invoice').first().waitFor({ state: 'visible', timeout: 10000 });

    // Check Files Tab renders canonical icons cleanly
    await page.locator('[data-testid="project-tab-files"]').first().click();
    await page.locator('div[data-testid="project-tab-files"]').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByText('Billing_Spec.pdf').first().waitFor({ state: 'visible', timeout: 10000 });

    // Check Project Sub-Pages (/project-dashboard, /timesheets, /milestones, /resource-allocation, /project-analytics, /projects/settings/notifications)
    for (const subRoute of [
      '/project-dashboard',
      '/timesheets',
      '/milestones',
      '/resource-allocation',
      '/project-analytics',
      '/projects/settings/notifications',
    ]) {
      await page.goto(`${WEB_BASE}${subRoute}`, { waitUntil: 'domcontentloaded' });
      await page.locator('main').waitFor({ state: 'visible', timeout: 12000 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${subRoute} horizontal overflow`).toBeLessThanOrEqual(4);
    }

    // Check Command Palette -> Open Task Kanban Board points cleanly to /projects?tab=tasks&view=kanban
    await page.keyboard.press('Meta+k');
    await page.keyboard.type('Kanban Board');
    await page.getByText('Open Task Kanban Board').waitFor({ state: 'visible', timeout: 8000 });
    await page.getByText('Open Task Kanban Board').click();
    await page.waitForURL(/\/projects\?tab=tasks&view=kanban/, { timeout: 10000 });

    await page.screenshot({ path: path.join(SHOT_DIR, 'web-admin-projects.png') });
    expect(hydrationErrors, 'Zero hydration errors').toEqual([]);
    expect(pageErrors, 'Zero page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });

  test('2. HR, Employee, Customer & Public Token Roles: Sidebar Visibility & Portals', async ({ browser }) => {
    test.setTimeout(90000);

    // HR Role -> HR Delivery routes
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const p = await ctx.newPage();
      const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(p);
      await installProjectMocks(p, 'web', 'hr');
      await p.goto(`${WEB_BASE}/hr/attendance/timesheets`, { waitUntil: 'domcontentloaded' });
      await p.locator('main').waitFor({ state: 'visible', timeout: 12000 });
      expect(hydrationErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      await ctx.close();
    }

    // Employee Role -> /me/projects & /me/attendance/timesheet
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const p = await ctx.newPage();
      const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(p);
      await installProjectMocks(p, 'web', 'employee');
      await p.goto(`${WEB_BASE}/me/projects`, { waitUntil: 'domcontentloaded' });
      await p.locator('main').waitFor({ state: 'visible', timeout: 12000 });
      await p.goto(`${WEB_BASE}/me/attendance/timesheet`, { waitUntil: 'domcontentloaded' });
      await p.locator('main').waitFor({ state: 'visible', timeout: 12000 });
      expect(hydrationErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      await ctx.close();
    }

    // Customer Role -> /customer/projects
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const p = await ctx.newPage();
      const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(p);
      await installProjectMocks(p, 'web', 'customer');
      await p.goto(`${WEB_BASE}/customer/projects`, { waitUntil: 'domcontentloaded' });
      await p.locator('main').waitFor({ state: 'visible', timeout: 12000 });
      expect(hydrationErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      await ctx.close();
    }

    // Public Unauthenticated Share View -> /share/project/qa-share-token
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const p = await ctx.newPage();
      const { pageErrors, consoleErrors, hydrationErrors } = attachStrictListeners(p);
      await installProjectMocks(p, 'web', 'public');
      await p.goto(`${WEB_BASE}/share/project/qa-share-token`, { waitUntil: 'domcontentloaded' });
      await p.getByText('FY27 Payroll & Mobile Rollout').first().waitFor({ state: 'visible', timeout: 12000 });
      await p.screenshot({ path: path.join(SHOT_DIR, 'web-public-share.png') });
      expect(hydrationErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      await ctx.close();
    }
  });
});

test.describe('MasterHRMS Mobile App (390x844) — Complete Project Management Parity', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('3. Mobile Portfolio Hub -> Shared Element Project Detail -> Tasks/Sprints/RAID/Files -> Sheets & Timesheets -> Search & Reduced Motion', async ({
    page,
  }) => {
    test.setTimeout(90000);
    const { pageErrors, consoleErrors } = attachStrictListeners(page);
    await installProjectMocks(page, 'mobile', 'hr');

    // 1. Portfolio Hub (/apps/projects)
    await page.goto(`${MOBILE_BASE}/apps/projects`, { waitUntil: 'domcontentloaded' });
    await page.getByText('FY27 Payroll & Mobile Rollout').first().waitFor({ state: 'visible', timeout: 15000 });
    const portfolioBody = await page.evaluate(() => document.body.innerText);
    expect(portfolioBody).toContain('₹');
    expect(portfolioBody).not.toMatch(/\$\s?\d/);
    await page.screenshot({ path: path.join(SHOT_DIR, 'mobile-projects-hub.png') });

    // 2. Tap Project Card -> Navigate to /apps/projects/proj-1 & check sections
    await page.locator('[data-testid="project-card-proj-1"]').click();
    await page.waitForURL(/\/apps\/projects\/proj-1/, { timeout: 10000 });
    await page.locator('[data-testid="project-task-row-tsk-1"]').waitFor({ state: 'visible', timeout: 10000 });

    await page.getByRole('tab', { name: 'Sprints' }).click();
    await page.getByText('Sprint 3').last().waitFor({ state: 'visible', timeout: 8000 });

    await page.getByRole('tab', { name: 'RAID' }).click();
    await page.getByText('GST E-Invoice schema validation delay').last().waitFor({ state: 'visible', timeout: 8000 });

    await page.getByRole('tab', { name: 'Team' }).click();
    await page.getByText('Billing_Spec.pdf').last().waitFor({ state: 'visible', timeout: 8000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'mobile-project-detail.png') });

    // 3. Check Sheets (/sheets/create-task, /sheets/create-project, /sheets/task-detail)
    await page.goto(`${MOBILE_BASE}/sheets/create-task?projectId=proj-1`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Assignees (Organization Team)').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.goto(`${MOBILE_BASE}/sheets/create-project`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Budget (INR ₹)').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.goto(`${MOBILE_BASE}/sheets/task-detail?projectId=proj-1&taskId=tsk-1`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByText(/Timer Running on This Task|Live Time Tracker/).first().waitFor({
      state: 'visible',
      timeout: 10000,
    });

    // 4. ESS Timesheet with Project Picker + Active Timer & HR Timesheet Approvals
    await page.goto(`${MOBILE_BASE}/hr/timesheets`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Lock Current Period').first().waitFor({ state: 'visible', timeout: 12000 });
    await page.goto(`${MOBILE_BASE}/ess/timesheet`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Timesheet' }).click();
    await page.getByText('Project (Optional)').first().waitFor({ state: 'visible', timeout: 10000 });

    // Search Command Palette includes Projects actions
    await page.goto(`${MOBILE_BASE}/search`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Projects Portfolio').first().waitFor({ state: 'visible', timeout: 10000 });

    // 5. Reduced Motion verification
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${MOBILE_BASE}/apps/projects`, { waitUntil: 'domcontentloaded' });
    await page.getByText('FY27 Payroll & Mobile Rollout').first().waitFor({ state: 'visible', timeout: 10000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(4);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
