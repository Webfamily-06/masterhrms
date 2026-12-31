import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canAccessHrModule,
  hasAnyPermission,
  hasPermission,
  isWorkspaceAdmin,
  normalizeCanonicalPermissionCode,
} from '../utils/permissions.ts';
import { evaluateMobileRouteAccess } from '../utils/navigation-registry.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function readMobileFile(relPath) {
  return fs.readFileSync(path.join(MOBILE_ROOT, relPath), 'utf8');
}

function makeUser(overrides = {}) {
  return {
    id: 'u-1',
    email: 'user@acme.test',
    name: 'Test User',
    tenantId: 't-1',
    roles: ['employee'],
    workspaceRole: { id: 'r-emp', name: 'Employee' },
    permissions: [],
    deniedPermissions: [],
    enabledModules: ['hrms', 'projects', 'crm', 'commerce', 'finance', 'support'],
    activeAddons: ['smart-attendance', 'benefits-admin'],
    authContextHydrated: true,
    ...overrides,
  };
}

test('P1-RBAC-010: hasPermission NEVER escalates hrm.payroll.view_own -> hrm.payroll and enforces DENY before Workspace Admin', () => {
  const employeeOwnOnly = makeUser({
    roles: ['employee'],
    workspaceRole: { id: 'r-emp', name: 'Employee' },
    permissions: ['hrm.payroll.view_own', 'hrm.attendance.clock_in'],
  });

  // NEG: narrow self-service permissions MUST NOT escalate to domain admin or tenant-wide view
  assert.equal(hasPermission(employeeOwnOnly, 'hrm.payroll'), false);
  assert.equal(hasPermission(employeeOwnOnly, 'hrm.payroll.view'), false);
  assert.equal(hasPermission(employeeOwnOnly, 'hrm.payroll.manage'), false);
  assert.equal(hasPermission(employeeOwnOnly, 'hrm.attendance'), false);
  // POS: exact self-service permission still succeeds
  assert.equal(hasPermission(employeeOwnOnly, 'hrm.payroll.view_own'), true);

  // POS: canonical aliases & action-aware matches work cleanly
  const hrSpecialist = makeUser({
    roles: ['hr_admin'],
    workspaceRole: { id: 'r-hr', name: 'HR Admin' },
    permissions: ['hrm.payrolls.view', 'hrm.attendances.manage_all', 'meetings.view', 'hrm.tasks.manage'],
  });
  assert.equal(hasPermission(hrSpecialist, 'hrm.payroll.view'), true);
  assert.equal(hasPermission(hrSpecialist, 'hrm.payroll.manage'), false);
  assert.equal(hasPermission(hrSpecialist, 'hrm.attendance'), true);
  assert.equal(hasPermission(hrSpecialist, 'hrm.calendar.view'), true);
  assert.equal(hasPermission(hrSpecialist, 'hrm.todo.view'), true);
  assert.equal(normalizeCanonicalPermissionCode('hr:employees:read'), 'hrm.employees.view');

  // NEG: explicit DENY overrides EVEN Workspace Admin
  const deniedAdmin = makeUser({
    roles: ['tenant_admin'],
    workspaceRole: { id: 'r-admin', name: 'Workspace Admin' },
    permissions: ['*'],
    deniedPermissions: ['hrm.payroll.view', 'hrm.payroll.manage', 'hrm.payroll.run', 'hrm.payroll.approve'],
  });
  assert.equal(isWorkspaceAdmin(deniedAdmin), true);
  assert.equal(hasPermission(deniedAdmin, 'hrm.payroll.view'), false);
  assert.equal(hasPermission(deniedAdmin, 'hrm.payroll'), false);
  assert.equal(canAccessHrModule(deniedAdmin, 'payroll'), false);
  // Non-denied module still permitted for Workspace Admin
  assert.equal(hasPermission(deniedAdmin, 'hrm.employees.view'), true);
  assert.equal(canAccessHrModule(deniedAdmin, 'employees'), true);

  // NEG: Super Admin always denied on mobile
  const superAdmin = makeUser({
    roles: ['super_admin'],
    workspaceRole: { id: 'r-super', name: 'Super Admin' },
    permissions: ['*'],
  });
  assert.equal(hasPermission(superAdmin, 'hrm.employees.view'), false);
  assert.equal(hasAnyPermission(superAdmin, ['hrm.employees.view']), false);
});

test('GAP-M033, P1-RBAC-013 & GAP-M032: Fail-closed /hr/_layout.tsx guard & role matrix across all 5 roles', () => {
  const layoutPath = path.join(MOBILE_ROOT, 'app/hr/_layout.tsx');
  assert.equal(fs.existsSync(layoutPath), true, 'mobile-app/app/hr/_layout.tsx must exist');

  const hrLayoutSrc = readMobileFile('app/hr/_layout.tsx');
  assert.ok(hrLayoutSrc.includes('!user?.authContextHydrated'), '/hr/_layout.tsx must gate pre-hydration rendering');
  assert.ok(hrLayoutSrc.includes('evaluateMobileRouteAccess'), '/hr/_layout.tsx must synchronously evaluate route RBAC');
  assert.ok(hrLayoutSrc.includes('Go to Home'), '/hr/_layout.tsx must provide a safe fallback action on deny');

  const rootLayoutSrc = readMobileFile('app/_layout.tsx');
  assert.ok(rootLayoutSrc.includes('name="hr"'), 'root _layout.tsx must mount nested hr layout without double headers');

  const employee = makeUser({ roles: ['employee'], workspaceRole: { id: 'r-emp', name: 'Employee' }, permissions: ['hrm.payroll.view_own'] });
  const manager = makeUser({ roles: ['manager'], workspaceRole: { id: 'r-mgr', name: 'Manager' }, permissions: ['hrm.attendance.approve'] });
  const hrAdmin = makeUser({
    roles: ['hr_admin'],
    workspaceRole: { id: 'r-hr', name: 'HR Admin' },
    permissions: ['hrm.employees.view', 'hrm.attendance.manage', 'hrm.organization.manage'],
  });
  const companyAdmin = makeUser({
    roles: ['tenant_admin'],
    workspaceRole: { id: 'r-admin', name: 'Workspace Admin' },
    permissions: ['*'],
  });
  const superAdmin = makeUser({ roles: ['super_admin'], permissions: ['*'] });

  // Employee blocked on all /hr/* routes
  assert.equal(evaluateMobileRouteAccess('/hr/payroll', employee).allowed, false);
  assert.equal(evaluateMobileRouteAccess('/hr/payroll/runs', employee).allowed, false);
  assert.equal(evaluateMobileRouteAccess('/hr/settings/roles', employee).allowed, false);
  assert.equal(evaluateMobileRouteAccess('/hr/organization/org-chart', employee).allowed, false);
  assert.equal(evaluateMobileRouteAccess('/hr/timesheets', employee).allowed, false);

  // Manager allowed on /hr/timesheets, blocked on /hr/payroll & /hr/settings/roles
  assert.equal(evaluateMobileRouteAccess('/hr/timesheets', manager).allowed, true);
  assert.equal(evaluateMobileRouteAccess('/hr/payroll', manager).allowed, false);
  assert.equal(evaluateMobileRouteAccess('/hr/settings/roles', manager).allowed, false);

  // HR Admin allowed on /hr/employees & /hr/organization/org-chart, denied on /hr/payroll (no payroll perm) & /hr/settings/roles (no tenant.roles.view)
  assert.equal(evaluateMobileRouteAccess('/hr/employees', hrAdmin).allowed, true);
  assert.equal(evaluateMobileRouteAccess('/hr/organization/org-chart', hrAdmin).allowed, true);
  assert.equal(evaluateMobileRouteAccess('/hr/payroll', hrAdmin).allowed, false);
  assert.equal(evaluateMobileRouteAccess('/hr/settings/roles', hrAdmin).allowed, false);

  // Company Admin allowed across /hr/payroll, /hr/settings/roles, /hr/timesheets
  assert.equal(evaluateMobileRouteAccess('/hr/payroll', companyAdmin).allowed, true);
  assert.equal(evaluateMobileRouteAccess('/hr/settings/roles', companyAdmin).allowed, true);
  assert.equal(evaluateMobileRouteAccess('/hr/timesheets', companyAdmin).allowed, true);

  // Super Admin blocked on all mobile routes
  assert.equal(evaluateMobileRouteAccess('/hr/payroll', superAdmin).allowed, false);
  assert.equal(evaluateMobileRouteAccess('/hr/timesheets', superAdmin).allowed, false);

  // Mobile timesheets screen allows Manager while gating Lock Period button to HR Admin
  const tsSrc = readMobileFile('app/hr/timesheets.tsx');
  assert.ok(tsSrc.includes('isManagerUser(user) || canLockPeriod'), 'timesheets.tsx must allow managers');
  assert.ok(tsSrc.includes('{canLockPeriod ? ('), 'timesheets.tsx must gate period lock button to HR Admin');

  // org-chart screen enforces enabled: allowed
  const orgChartSrc = readMobileFile('app/hr/organization/org-chart.tsx');
  assert.ok(orgChartSrc.includes("canAccessHrModule(user, 'organization')"));
  assert.ok(orgChartSrc.includes('enabled: allowed'));
});

test('GAP-M058 / P1-RBAC-000: Mobile global search hides HR & privileged shortcuts for ESS and filters serverActions', () => {
  const searchSrc = readMobileFile('app/(tabs)/search/index.tsx');

  // liveTypingSuggestions must iterate filteredActions (NOT unfiltered QUICK_ACTIONS)
  assert.ok(searchSrc.includes('for (const act of filteredActions)'), 'liveTypingSuggestions must iterate filteredActions');
  assert.equal(
    searchSrc.includes('for (const act of QUICK_ACTIONS)'),
    false,
    'liveTypingSuggestions must NOT iterate unfiltered QUICK_ACTIONS'
  );
  // Gated actions & serverActions filtering
  assert.ok(searchSrc.includes("hrefStr === '/sheets/company-setup'"));
  assert.ok(searchSrc.includes("hasPermission(user, 'project.projects.create')"));
  assert.ok(searchSrc.includes("isManagerUser(user) || canAccessHrModule(user, 'timesheets')"));
  assert.ok(searchSrc.includes("srvHref.startsWith('/hr/')"));
});

test('GAP-M041 & P1-RBAC-002 (Mobile): roles.tsx fetches live /api/workspace/roles and api.ts refreshes on X-Permission-Version drift', () => {
  const hrmsApiSrc = readMobileFile('services/hrms-api.ts');
  assert.ok(hrmsApiSrc.includes("'/api/workspace/roles'"), 'hrms-api must call /api/workspace/roles');
  assert.ok(hrmsApiSrc.includes('async getWorkspaceRoles()'), 'hrms-api must expose getWorkspaceRoles');

  const rolesSrc = readMobileFile('app/hr/settings/roles.tsx');
  assert.ok(rolesSrc.includes('hrmsApi.getWorkspaceRoles()'), 'roles.tsx must fetch live workspace roles');
  assert.ok(rolesSrc.includes("hasPermission(user, 'tenant.roles.view')"), 'roles.tsx must check tenant.roles.view');
  assert.ok(rolesSrc.includes('enabled: allowed'), 'roles.tsx must gate queries with enabled: allowed');
  assert.equal(rolesSrc.includes('const ROLE_MATRIX'), false, 'roles.tsx must not rely on static fake ROLE_MATRIX');

  const apiSrc = readMobileFile('services/api.ts');
  assert.ok(apiSrc.includes('X-Permission-Version'), 'mobile api.ts must inspect X-Permission-Version header');
  assert.ok(apiSrc.includes('registerPermissionVersionChangeHandler'));

  const rootLayoutSrc = readMobileFile('app/_layout.tsx');
  assert.ok(rootLayoutSrc.includes('registerPermissionVersionChangeHandler'));
});
