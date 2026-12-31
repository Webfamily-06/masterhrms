import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  canSwitchWorkspaceMode,
  isHrAdminRoles,
  isHrPortalGrantPermission,
  isHrUser,
  isSuperAdminUser,
  isTenantAdminRoles,
} from '../utils/roles.ts';
import {
  canAccessHrModule,
  hasPermission,
  isWorkspaceAdmin,
} from '../utils/permissions.ts';
import {
  canOverrideSchedulingConflicts,
  hasElevatedCalendarAccess,
} from '../utils/calendar.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function readMobileFile(relPath) {
  return fs.readFileSync(path.join(MOBILE_ROOT, relPath), 'utf8');
}

function makeUser(overrides = {}) {
  return {
    id: 'u-ca22-1',
    email: 'member@acme.test',
    fullName: 'Test Member',
    employeeCode: 'EMP-100',
    designation: 'Specialist',
    department: 'Operations',
    managerName: 'Lead',
    phone: '',
    tenantId: 'tenant-1',
    roles: ['employee'],
    workspaceRole: { id: 'r-emp', name: 'Employee' },
    permissions: [],
    deniedPermissions: [],
    enabledModules: ['hrms', 'projects', 'crm', 'commerce', 'finance', 'support'],
    activeAddons: [],
    authContextHydrated: true,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// P3-CA22-001 (P0): Admin Role Aliases, Custom Role Non-Escalation, Route &
// In-Screen RBAC Guards, and HR Dashboard Query Gating
// ---------------------------------------------------------------------------
test('P3-CA22-001: company_admin, companyadmin & administrator aliases resolve as Workspace Admin while Super Admin stays fail-closed', () => {
  for (const roleToken of ['company_admin', 'companyadmin', 'administrator', 'Company Admin', 'Administrator']) {
    assert.equal(isTenantAdminRoles([roleToken]), true, `${roleToken} must satisfy isTenantAdminRoles`);
    assert.equal(isHrAdminRoles([roleToken]), true, `${roleToken} must satisfy isHrAdminRoles`);

    const byRoles = makeUser({
      roles: [roleToken],
      workspaceRole: { id: 'r-1', name: 'Member' },
    });
    assert.equal(isWorkspaceAdmin(byRoles), true, `roles:[${roleToken}] must satisfy isWorkspaceAdmin`);
    assert.equal(isHrUser(byRoles), true, `roles:[${roleToken}] must satisfy isHrUser`);
    assert.equal(hasPermission(byRoles, 'tenant.roles.view'), true);

    const byWorkspaceRole = makeUser({
      roles: ['employee'],
      workspaceRole: { id: 'r-2', name: roleToken },
    });
    assert.equal(isWorkspaceAdmin(byWorkspaceRole), true, `workspaceRole:${roleToken} must satisfy isWorkspaceAdmin`);
    assert.equal(isHrUser(byWorkspaceRole), true, `workspaceRole:${roleToken} must satisfy isHrUser`);
  }

  // Super Admin must NEVER pass mobile admin or HR helpers
  const superAdmin = makeUser({
    roles: ['super_admin', 'company_admin'],
    workspaceRole: { id: 'r-sa', name: 'Super Admin' },
    permissions: ['*'],
  });
  assert.equal(isSuperAdminUser(superAdmin), true);
  assert.equal(isTenantAdminRoles(superAdmin.roles), false);
  assert.equal(isWorkspaceAdmin(superAdmin), false);
  assert.equal(isHrUser(superAdmin), false);
  assert.equal(hasPermission(superAdmin, 'hrm.dashboard.view'), false);
});

test('P3-CA22-001: Custom non-HR roles with only self-service hrm.* perms NEVER escalate to isHrUser', () => {
  const selfServicePerms = [
    'hrm.leave.create',
    'hrm.leave.view',
    'hrm.attendance.clock_in',
    'hrm.attendance.clock_out',
    'hrm.attendance.view_own',
    'hrm.payroll.view_own',
    'hrm.expenses.create',
    'hrm.documents.view_own',
    'hrm.profile.manage_own',
  ];

  for (const perm of selfServicePerms) {
    assert.equal(
      isHrPortalGrantPermission(perm),
      false,
      `Self-service permission "${perm}" must NOT grant HR portal access`
    );
  }

  const customSalesRep = makeUser({
    roles: ['sales_executive'],
    workspaceRole: { id: 'r-sales', name: 'Sales Executive' },
    permissions: selfServicePerms,
  });
  assert.equal(isHrUser(customSalesRep), false, 'Custom Sales Executive with self-service hrm.* perms must NOT escalate to isHrUser');
  assert.equal(canSwitchWorkspaceMode(customSalesRep), false);

  const customFieldAgent = makeUser({
    roles: ['field_ops'],
    workspaceRole: { id: 'r-field', name: 'Field Representative' },
    permissions: ['hrm.attendance.clock_in', 'hrm.leave.create', 'crm.leads.manage'],
  });
  assert.equal(isHrUser(customFieldAgent), false);

  // Genuine HR portal / admin management permissions on a custom role DO grant HR portal access
  for (const grantPerm of [
    'hrm.dashboard.view',
    'hrm.employees.view',
    'hrm.leave.manage',
    'hrm.leave.approve',
    'hrm.payroll.run',
    'hrm.organization.manage',
  ]) {
    assert.equal(isHrPortalGrantPermission(grantPerm), true, `${grantPerm} should qualify as HR portal grant`);
    const customHrCoordinator = makeUser({
      roles: ['people_partner'],
      workspaceRole: { id: 'r-pp', name: 'People Partner' },
      permissions: [grantPerm],
    });
    assert.equal(isHrUser(customHrCoordinator), true, `Custom role with ${grantPerm} must be isHrUser`);
  }

  // Standard Manager role still does NOT escalate to HR Admin even with leave.approve
  const reportingManager = makeUser({
    roles: ['manager'],
    workspaceRole: { id: 'r-mgr', name: 'Reporting Manager' },
    permissions: ['hrm.leave.approve', 'hrm.attendance.approve'],
  });
  assert.equal(isHrUser(reportingManager), false);
});

test('P3-CA22-001: Root layout guards privileged sheets & attendance-status; screens enforce fail-closed RBAC; Home gates hrDashQuery', () => {
  const layoutSrc = readMobileFile('app/_layout.tsx');
  for (const route of [
    '/sheets/company-setup',
    '/sheets/add-employee',
    '/sheets/bank-top-up',
    '/sheets/hr-announcement',
    '/talento/attendance-status',
  ]) {
    assert.ok(layoutSrc.includes(`'${route}'`), `_layout.tsx must guard ${route}`);
  }
  assert.ok(layoutSrc.includes('if (!routeAllowed)'), '_layout.tsx must redirect unauthorized routes');
  assert.ok(layoutSrc.includes("router.replace('/(tabs)/home')"));

  // In-screen fail-closed RBAC guards preventing queries from firing & rendering Access Restricted
  const companySetupSrc = readMobileFile('app/sheets/company-setup.tsx');
  assert.ok(companySetupSrc.includes('canAccessCompanySetup'), 'company-setup must compute canAccessCompanySetup');
  assert.ok(companySetupSrc.includes('enabled: canAccessCompanySetup'), 'company-setup must gate queries');
  assert.ok(companySetupSrc.includes('Access Restricted'), 'company-setup must render Access Restricted fallback');

  const addEmpSrc = readMobileFile('app/sheets/add-employee.tsx');
  assert.ok(addEmpSrc.includes('canManageEmployees'), 'add-employee must compute canManageEmployees');
  assert.ok(addEmpSrc.includes('enabled: canManageEmployees'), 'add-employee must gate queries');
  assert.ok(addEmpSrc.includes('Access Restricted'), 'add-employee must render Access Restricted fallback');

  const bankTopUpSrc = readMobileFile('app/sheets/bank-top-up.tsx');
  assert.ok(bankTopUpSrc.includes('canFundPayroll'), 'bank-top-up must compute canFundPayroll');
  assert.ok(bankTopUpSrc.includes('enabled: canFundPayroll'), 'bank-top-up must gate queries');
  assert.ok(bankTopUpSrc.includes('Access Restricted'), 'bank-top-up must render Access Restricted fallback');

  const approvalConfirmSrc = readMobileFile('app/sheets/approval-confirm.tsx');
  assert.ok(approvalConfirmSrc.includes('canApprovePayroll'), 'approval-confirm must guard payroll approvals');
  assert.ok(approvalConfirmSrc.includes('enabled: isPayrollMode && canApprovePayroll'));
  assert.ok(approvalConfirmSrc.includes('if (isPayrollKind && !canApprovePayroll)'));
  assert.ok(approvalConfirmSrc.includes('Access Restricted'));

  const attStatusSrc = readMobileFile('app/talento/attendance-status.tsx');
  assert.ok(attStatusSrc.includes('canViewLiveAttendance'));
  assert.ok(attStatusSrc.includes('enabled: canViewLiveAttendance'));
  assert.ok(attStatusSrc.includes('Access Restricted'));

  // Home dashboard gates hrDashQuery so recruiter / payroll_admin without dashboard permission don't hit 403
  const homeSrc = readMobileFile('app/(tabs)/home/index.tsx');
  assert.ok(homeSrc.includes('canViewHrDashboard'), 'home/index.tsx must compute canViewHrDashboard');
  assert.ok(homeSrc.includes('enabled: canViewHrDashboard'), 'hrDashQuery must be gated by enabled: canViewHrDashboard');

  const recruiter = makeUser({
    roles: ['recruiter'],
    workspaceRole: { id: 'r-rec', name: 'Recruiter' },
    permissions: ['hrm.recruitment.manage', 'hrm.candidates.view'],
  });
  const payrollOnly = makeUser({
    roles: ['payroll_admin'],
    workspaceRole: { id: 'r-pay', name: 'Payroll Admin' },
    permissions: ['hrm.payroll.manage', 'hrm.payroll.run'],
  });
  assert.equal(canAccessHrModule(recruiter, 'reports'), false);
  assert.equal(hasPermission(recruiter, 'hrm.dashboard.view'), false);
  assert.equal(canAccessHrModule(payrollOnly, 'reports'), false);
  assert.equal(hasPermission(payrollOnly, 'hrm.dashboard.view'), false);
});

// ---------------------------------------------------------------------------
// P3-CA22-002 (P0): Company Setup & Talento Company Profile / Manage Admins
// ---------------------------------------------------------------------------
test('P3-CA22-002: company-setup.tsx persists Step 1 to /company-profile, surfaces Step 2 errors, calls Step 6 guardrails, and is honest in Steps 3 & 5', () => {
  const src = readMobileFile('app/sheets/company-setup.tsx');

  // Step 1 calls PUT /api/v1/company-profile via hrmsApi.updateCompanyProfile with canonical fields
  assert.ok(src.includes('hrmsApi.updateCompanyProfile('), 'Step 1 must persist to PUT /api/v1/company-profile');
  assert.ok(src.includes('legalName: cleanedName'));
  assert.ok(src.includes('email: cleanedEmail'));
  assert.ok(src.includes('registeredAddress:'));
  assert.ok(src.includes('panNumber:'));
  assert.ok(src.includes('tanNumber:'));
  assert.ok(src.includes('gstin:'));

  // Step 2 must NOT swallow savePayCalendar errors
  const step2Idx = src.indexOf('const saveStep2Mutation =');
  assert.ok(step2Idx !== -1);
  const step2Block = src.slice(step2Idx, step2Idx + 900);
  assert.ok(step2Block.includes('await paydeskApi.savePayCalendar('));
  assert.equal(
    step2Block.includes('.catch(() => null)'),
    false,
    'Step 2 must NOT swallow savePayCalendar errors with .catch(() => null)'
  );

  // Step 6 persists dual-approval guardrail via PUT /api/v1/payroll/suite/guardrails
  const step6Idx = src.indexOf('const saveApproversMutation =');
  assert.ok(step6Idx !== -1);
  const step6Block = src.slice(step6Idx, step6Idx + 900);
  assert.ok(
    step6Block.includes('paydeskApi.updateApprovalGuardrails('),
    'Step 6 must call PUT /api/v1/payroll/suite/guardrails'
  );
  assert.ok(step6Block.includes('requireTwoApproversAbove'));

  // Steps 3 & 5 honestly reflect web-portal flows without fake backend persistence
  assert.equal(src.includes('AnimatedMobileFileUpload'), false, 'Step 3 must not render fake local CSV upload claiming import');
  assert.ok(src.includes('/hr/employees/import'), 'Step 3 must reference MasterHRMS Web bulk importer');
  assert.ok(src.includes('/hr/payroll/setup'), 'Step 5 must reference MasterHRMS Web Payroll Setup');
  assert.equal(src.includes('statutory salary template applied.'), false, 'Step 5 must not falsely claim template mutated backend');
});

test('P3-CA22-002: talento/[section].tsx uses canonical CompanyProfileSchema and authoritative /api/workspace/roles for manage-admins', () => {
  const src = readMobileFile('app/talento/[section].tsx');

  // updateCompanyProfile sends canonical CompanyProfileSchema fields (not displayName / address)
  const mutIdx = src.indexOf('const updateCompanyMutation =');
  assert.ok(mutIdx !== -1);
  const mutBlock = src.slice(mutIdx, mutIdx + 700);
  assert.ok(mutBlock.includes('legalName:'));
  assert.ok(mutBlock.includes('tradeName:'));
  assert.ok(mutBlock.includes('email:'));
  assert.ok(mutBlock.includes('phone:'));
  assert.ok(mutBlock.includes('registeredAddress:'));
  assert.equal(mutBlock.includes('displayName:'), false, 'Must not send non-canonical displayName');
  assert.equal(/\baddress:\s*companyAddress/.test(mutBlock), false, 'Must not send non-canonical address key');

  // Email validation enforced before mutation
  assert.ok(src.includes('Enter a valid company contact email address.'));

  // manage-admins loads authoritative roles from /api/workspace/roles instead of inferring from free-text designation
  assert.ok(src.includes('hrmsApi.getWorkspaceRoles()'), 'manage-admins must call hrmsApi.getWorkspaceRoles()');
  assert.equal(src.includes("desig.includes('admin')"), false, 'manage-admins must NOT infer admin from designation text');
  assert.equal(src.includes("desig.includes('hr ')"), false, 'manage-admins must NOT infer HR from designation text');
});

// ---------------------------------------------------------------------------
// P3-CA22-003 (P1): Shared API Parity, Payload Alignment, Idempotency & Tenant
// ---------------------------------------------------------------------------
test('P3-CA22-003: paydesk-api.ts, hrms-api.ts, api.ts, add-employee.tsx, and bank-top-up.tsx match backend contracts', () => {
  const paydeskSrc = readMobileFile('services/paydesk-api.ts');

  const varIdx = paydeskSrc.indexOf('async getVariableInputs(');
  assert.ok(varIdx !== -1);
  const varBlock = paydeskSrc.slice(varIdx, varIdx + 420);
  assert.ok(varBlock.includes('payrollRunId:'), 'getVariableInputs must send payrollRunId');
  assert.ok(varBlock.includes('inputType:'), 'getVariableInputs must send inputType');

  const fyIdx = paydeskSrc.indexOf('async getYearEndTaxTrueUp(');
  assert.ok(fyIdx !== -1);
  const fyBlock = paydeskSrc.slice(fyIdx, fyIdx + 300);
  assert.ok(fyBlock.includes('buildQuery({ financialYear })'), 'getYearEndTaxTrueUp must send financialYear');
  assert.equal(fyBlock.includes('buildQuery({ fy })'), false);

  const laborIdx = paydeskSrc.indexOf('async getLaborCostReport(');
  assert.ok(laborIdx !== -1);
  const laborBlock = paydeskSrc.slice(laborIdx, laborIdx + 420);
  assert.ok(laborBlock.includes('buildQuery({ year: resolvedYear })'), 'getLaborCostReport must send year');
  assert.equal(laborBlock.includes('buildQuery({ months })'), false);

  const hrmsSrc = readMobileFile('services/hrms-api.ts');
  const actIdx = hrmsSrc.indexOf('async actSharedApproval(');
  assert.ok(actIdx !== -1);
  const actBlock = hrmsSrc.slice(actIdx, actIdx + 320);
  assert.ok(actBlock.includes('comment, comments: comment, remarks: comment'), 'actSharedApproval must send comment alongside comments/remarks');

  const apiSrc = readMobileFile('services/api.ts');
  assert.ok(
    apiSrc.includes('invoices|employees|addons'),
    'api.ts Idempotency-Key regex must include employees and addons'
  );
  const reqIdx = apiSrc.indexOf('export async function apiRequest');
  const authHeaderIdx = apiSrc.indexOf('export async function getAuthHeaders');
  const apiRequestBlock = apiSrc.slice(reqIdx, authHeaderIdx);
  assert.ok(apiRequestBlock.includes('STORAGE_KEYS.TENANT_INFO'), 'apiRequest must read stored TENANT_INFO');
  assert.ok(apiRequestBlock.includes("headers['x-tenant-slug']"), 'apiRequest must auto-attach x-tenant-slug');
  assert.ok(apiRequestBlock.includes("headers['x-tenant-id']"), 'apiRequest must auto-attach x-tenant-id');

  const addEmpSrc = readMobileFile('app/sheets/add-employee.tsx');
  assert.ok(
    addEmpSrc.includes("const MARITAL_STATUSES = ['Single', 'Married', 'Divorced', 'Widowed'] as const;"),
    'MARITAL_STATUSES must match backend enum values'
  );
  assert.ok(
    addEmpSrc.includes('STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,128}$/'),
    'add-employee must enforce strong 8+ char password complexity'
  );
  assert.equal(addEmpSrc.includes("const currency = 'INR';"), false, 'add-employee must not hardcode currency');
  assert.equal(addEmpSrc.includes("getStatutoryLabels('IN')"), false, 'add-employee must not hardcode IN statutory country');
  assert.ok(addEmpSrc.includes('hrmsApi.getCompanyProfile()'), 'add-employee must resolve workspace profile');

  const bankTopUpSrc = readMobileFile('app/sheets/bank-top-up.tsx');
  assert.equal(bankTopUpSrc.includes("const currency = 'INR';"), false, 'bank-top-up must not hardcode currency');
  assert.ok(bankTopUpSrc.includes('payrollHomeQuery.data?.currency'), 'bank-top-up must resolve tenant currency dynamically');
});

// ---------------------------------------------------------------------------
// P3-CA22-004 (P1): Eliminate Fabricated Metrics, Gate Payroll Overlays,
// Restrict Billing/Trial to Workspace Admins, and Remove super_admin from Calendar
// ---------------------------------------------------------------------------
test('P3-CA22-004: attendance-status removes ESS directory fallback and filters not_clocked_in & clock_out', () => {
  const src = readMobileFile('app/talento/attendance-status.tsx');
  assert.equal(src.includes('getDirectory'), false, 'attendance-status must NOT fall back to ESS directory');
  assert.equal(src.includes('ess-directory'), false);
  assert.ok(src.includes("statusKey === 'not_clocked_in'"));
  assert.ok(src.includes("statusKey === 'clock_out'"));
});

test('P3-CA22-004: roles.tsx removes synthetic 60%/100% 2FA math and gates PUT /guardrails controls on isWorkspaceAdmin', () => {
  const src = readMobileFile('app/hr/settings/roles.tsx');
  assert.equal(src.includes('twoFaCoveragePct'), false, 'roles.tsx must remove synthetic 2FA percentage');
  assert.equal(src.includes('activeRoleCount * 0.6'), false, 'roles.tsx must remove synthetic 60% role math');
  assert.ok(src.includes('canEditGuardrails'), 'roles.tsx must gate guardrail editing');
  assert.ok(src.includes('isWorkspaceAdmin(user)'));
  assert.ok(src.includes('disabled={!canEditGuardrails}'));
  assert.ok(src.includes('editable={canEditGuardrails}'));
  assert.ok(src.includes('{canEditGuardrails ? ('));
});

test('P3-CA22-004: org-chart.tsx, employees/[id].tsx, and talent-org-panels.tsx gate payroll calls and eliminate fabricated pay splits', () => {
  const orgSrc = readMobileFile('app/hr/organization/org-chart.tsx');
  assert.ok(orgSrc.includes("const canViewPayroll = allowed && canAccessHrModule(user, 'payroll')"));
  assert.ok(orgSrc.includes('enabled: canViewPayroll'), 'org-chart must gate getOrgChartMetrics on payroll permission');
  assert.equal(orgSrc.includes('0.62'), false, 'org-chart must remove hardcoded 62% base pay mix');
  assert.equal(orgSrc.includes('0.16'), false, 'org-chart must remove hardcoded 16% variable pay mix');
  assert.equal(orgSrc.includes('Pay Mix Overlay'), false);

  const empDetailSrc = readMobileFile('app/hr/employees/[id].tsx');
  assert.ok(
    empDetailSrc.includes('enabled: allowed && canPayroll && Boolean(employeeId)'),
    'employees/[id].tsx must gate payroll suite queries on canPayroll'
  );
  assert.equal(empDetailSrc.includes('/ 0.96'), false, 'employees/[id].tsx must remove synthetic bandMid / 0.96 fabrication');
  assert.equal(empDetailSrc.includes('net * 0.72'), false, 'employees/[id].tsx must remove synthetic 72% chart fabrication');
  assert.equal(empDetailSrc.includes('net * 0.28'), false, 'employees/[id].tsx must remove synthetic 28% chart fabrication');

  const panelsSrc = readMobileFile('components/hr/talent-org-panels.tsx');
  assert.equal(panelsSrc.includes('gross * 0.72'), false, 'talent-org-panels must remove synthetic 72% labor split');
  assert.equal(panelsSrc.includes('gross * 0.06'), false, 'talent-org-panels must remove synthetic 6% overtime split');
  assert.ok(panelsSrc.includes('paydeskApi.getLaborCostReport(currentYear)'));
});

test('P3-CA22-004: profile & paywall restrict billing/trial to Workspace Admins and show ErrorState instead of fake fallback prices', () => {
  const profileSrc = readMobileFile('app/(tabs)/profile/index.tsx');
  assert.ok(profileSrc.includes('const canManageBilling = isWorkspaceAdmin(user);'));
  assert.ok(profileSrc.includes('{canManageBilling ? ('));

  const paywallSrc = readMobileFile('app/paywall.tsx');
  assert.ok(paywallSrc.includes('isWorkspaceAdmin(user)'), 'paywall.tsx must check isWorkspaceAdmin');
  assert.ok(paywallSrc.includes('paywall-contact-admin-banner'), 'paywall.tsx must show Contact Admin banner for non-admins');
  assert.ok(paywallSrc.includes('Contact Your Workspace Administrator'));
  assert.equal(paywallSrc.includes('DEFAULT_PRICING'), false, 'paywall.tsx must NOT use hardcoded DEFAULT_PRICING fallback');
  assert.equal(paywallSrc.includes('monthlyPrice: 399'), false, 'paywall.tsx must NOT contain fake fallback price 399');
  assert.equal(paywallSrc.includes('yearlyPrice: 3799'), false, 'paywall.tsx must NOT contain fake fallback price 3799');
  assert.ok(paywallSrc.includes('<ErrorState'), 'paywall.tsx must render ErrorState when plans fail to load');
});

test('P3-CA22-004: calendar.ts removes super_admin from elevated/override role sets and fails closed for Super Admin', () => {
  const calSrc = readMobileFile('utils/calendar.ts');
  const elevatedBlock = calSrc.slice(
    calSrc.indexOf('const ELEVATED_CALENDAR_ROLES'),
    calSrc.indexOf('const CONFLICT_OVERRIDE_ROLES')
  );
  const overrideBlock = calSrc.slice(
    calSrc.indexOf('const CONFLICT_OVERRIDE_ROLES'),
    calSrc.indexOf('const BLOCKED_MOBILE_SUPER_ROLES')
  );
  assert.equal(elevatedBlock.includes("'super_admin'"), false, 'ELEVATED_CALENDAR_ROLES must not include super_admin');
  assert.equal(overrideBlock.includes("'super_admin'"), false, 'CONFLICT_OVERRIDE_ROLES must not include super_admin');

  const superAdmin = { role: 'super_admin', roles: ['super_admin'], permissions: ['*'], deniedPermissions: [] };
  assert.equal(hasElevatedCalendarAccess(superAdmin), false, 'Super Admin must be denied elevated calendar access');
  assert.equal(canOverrideSchedulingConflicts(superAdmin), false, 'Super Admin must be denied conflict override');

  const companyAdmin = { role: 'company_admin', roles: ['company_admin'], permissions: [], deniedPermissions: [] };
  assert.equal(hasElevatedCalendarAccess(companyAdmin), true);
  assert.equal(canOverrideSchedulingConflicts(companyAdmin), true);
});
