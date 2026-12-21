import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractHostFromDevUri,
  isAllowedRuntimeApiOriginForEnv,
  isLocalLoopbackOrigin,
  isPrivateLanOrigin,
  mapLoginUserPayload,
  normalizeApiOrigin,
  normalizeTenantSlug,
  shouldClearPersistedRuntimeOrigin,
  swapStaleLanHostWithLiveHost,
} from '../utils/host-normalization.ts';
import {
  canSwitchWorkspaceMode,
  isHrAdminRoles,
  isHrUser,
  isManagerUser,
  isSuperAdminRoles,
  isSuperAdminUser,
  isTenantAdminRoles,
  normalizeRole,
} from '../utils/roles.ts';

test('normalizeApiOrigin strips trailing slashes and /api or /api/v1 suffixes cleanly', () => {
  assert.equal(normalizeApiOrigin('https://www.masterhrms.com/'), 'https://www.masterhrms.com');
  assert.equal(normalizeApiOrigin('https://www.masterhrms.com/api/v1/'), 'https://www.masterhrms.com');
  assert.equal(normalizeApiOrigin('https://www.masterhrms.com/API/V1'), 'https://www.masterhrms.com');
  assert.equal(normalizeApiOrigin('http://192.168.1.45:4000/api///'), 'http://192.168.1.45:4000');
  assert.equal(normalizeApiOrigin('   '), '');
  assert.equal(normalizeApiOrigin(null), '');
  assert.equal(normalizeApiOrigin(undefined), '');
});

test('extractHostFromDevUri resolves private LAN IPs and platform-aware loopback hosts', () => {
  assert.equal(extractHostFromDevUri('exp://192.168.1.42:8081', 'ios'), '192.168.1.42');
  assert.equal(extractHostFromDevUri('http://10.0.1.9:8081/index.bundle', 'android'), '10.0.1.9');
  assert.equal(extractHostFromDevUri('http://172.16.4.18:8081', 'ios'), '172.16.4.18');
  assert.equal(extractHostFromDevUri('http://localhost:8081', 'ios'), '127.0.0.1');
  assert.equal(extractHostFromDevUri('http://localhost:8081', 'android'), '10.0.2.2');
  assert.equal(extractHostFromDevUri('http://127.0.0.1:8081', 'android'), '10.0.2.2');
  assert.equal(extractHostFromDevUri('https://www.masterhrms.com', 'ios'), null);
  assert.equal(extractHostFromDevUri('http://172.32.0.1:8081', 'ios'), null);
  assert.equal(extractHostFromDevUri('', 'ios'), null);
});

test('isAllowedRuntimeApiOriginForEnv enforces HTTPS allowlisted origins in production', () => {
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://www.masterhrms.com', 'production'), true);
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://acme.masterhrms.com/api/v1', 'production'), true);
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://api.acme-hr.io/api/v1', 'production'), false);
  assert.equal(
    isAllowedRuntimeApiOriginForEnv('https://api.acme-hr.io/api/v1', 'production', ['api.acme-hr.io']),
    true
  );
  assert.equal(isAllowedRuntimeApiOriginForEnv('http://www.masterhrms.com', 'production'), false);
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://localhost:4000', 'production'), false);
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://127.0.0.1:4000', 'production'), false);
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://10.0.2.2:4000', 'production'), false);
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://192.168.1.15:4000', 'production'), false);
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://10.20.30.40:4000', 'production'), false);
  assert.equal(isAllowedRuntimeApiOriginForEnv('ftp://files.masterhrms.com', 'production'), false);

  assert.equal(isAllowedRuntimeApiOriginForEnv('http://192.168.1.15:4000', 'development'), true);
  assert.equal(isAllowedRuntimeApiOriginForEnv('http://localhost:4000', 'development'), true);
  assert.equal(isAllowedRuntimeApiOriginForEnv('http://staging.masterhrms.com', 'staging'), true);
  assert.equal(isAllowedRuntimeApiOriginForEnv('', 'development'), false);
});

test('swapStaleLanHostWithLiveHost and shouldClearPersistedRuntimeOrigin handle DHCP IP changes safely', () => {
  assert.equal(isLocalLoopbackOrigin('http://10.0.2.2:4000'), true);
  assert.equal(isPrivateLanOrigin('http://192.168.0.105:4000'), true);
  assert.equal(isPrivateLanOrigin('https://www.masterhrms.com'), false);

  assert.equal(
    swapStaleLanHostWithLiveHost('http://192.168.1.10:4000', '192.168.1.99', 4000),
    'http://192.168.1.99:4000'
  );
  assert.equal(
    swapStaleLanHostWithLiveHost('http://192.168.1.99:4000', '192.168.1.99', 4000),
    'http://192.168.1.99:4000'
  );
  assert.equal(
    swapStaleLanHostWithLiveHost('https://www.masterhrms.com', '192.168.1.99', 4000),
    'https://www.masterhrms.com'
  );
  assert.equal(
    swapStaleLanHostWithLiveHost('http://10.0.0.5', '10.0.0.8', 3000),
    'http://10.0.0.8:3000'
  );

  assert.equal(shouldClearPersistedRuntimeOrigin('http://localhost:4000', 'development', '192.168.1.99'), true);
  assert.equal(shouldClearPersistedRuntimeOrigin('http://192.168.1.10:4000', 'development', '192.168.1.99'), true);
  assert.equal(shouldClearPersistedRuntimeOrigin('http://192.168.1.99:4000', 'development', '192.168.1.99'), false);
  assert.equal(shouldClearPersistedRuntimeOrigin('http://192.168.1.99:4000', 'production', null), true);
  assert.equal(shouldClearPersistedRuntimeOrigin('https://tenant.masterhrms.com', 'production', null), false);
});

test('normalizeTenantSlug handles plain slugs, mixed case, and pasted subdomain URLs', () => {
  assert.equal(normalizeTenantSlug('  Acme-Corp  '), 'acme-corp');
  assert.equal(normalizeTenantSlug('https://acme-corp.masterhrms.com/login?next=/hr'), 'acme-corp');
  assert.equal(normalizeTenantSlug('http://BETA.masterhrms.com:3000/'), 'beta');
  assert.equal(normalizeTenantSlug('--bad_slug!--'), 'badslug');
  assert.equal(normalizeTenantSlug('   '), '');
  assert.equal(normalizeTenantSlug(null), '');
});

test('mapLoginUserPayload normalizes nested user/profile fields and fallbacks', () => {
  const mapped = mapLoginUserPayload(
    {
      roles: ['HR_MANAGER', 'employee'],
      tenantId: 'tenant-fallback',
      user: {
        id: 'u-101',
        email: 'priya@acme.com',
        tenantId: 'tenant-primary',
        profile: {
          fullName: 'Priya Sharma',
          employeeCode: 'EMP-0042',
          designation: 'HR Lead',
          department: 'People Ops',
          managerName: 'Vikram Rao',
          phone: '+91-9876543210',
          avatarUrl: '/uploads/priya.png',
        },
      },
    },
    'fallback@acme.com'
  );

  assert.equal(mapped.id, 'u-101');
  assert.equal(mapped.email, 'priya@acme.com');
  assert.equal(mapped.fullName, 'Priya Sharma');
  assert.equal(mapped.employeeCode, 'EMP-0042');
  assert.equal(mapped.designation, 'HR Lead');
  assert.equal(mapped.department, 'People Ops');
  assert.equal(mapped.avatarUrl, '/uploads/priya.png');
  assert.equal(mapped.tenantId, 'tenant-primary');
  assert.deepEqual(mapped.roles, ['HR_MANAGER', 'employee']);

  const minimal = mapLoginUserPayload({}, 'arjun.k@acme.com');
  assert.equal(minimal.email, 'arjun.k@acme.com');
  assert.equal(minimal.fullName, 'arjun.k');
  assert.equal(minimal.designation, 'Employee');
  assert.deepEqual(minimal.roles, ['employee']);
  assert.equal(minimal.tenantId, null);
});

test('RBAC role helpers enforce Super Admin block, non-escalation, and manager/HR separation', () => {
  assert.equal(normalizeRole('Super_Admin'), 'superadmin');
  assert.equal(isSuperAdminRoles(['SUPER_ADMIN']), true);
  assert.equal(isSuperAdminRoles(['HR_ADMIN']), false);
  assert.equal(isTenantAdminRoles(['WORKSPACE_ADMIN']), true);
  assert.equal(isTenantAdminRoles(['SUPER_ADMIN', 'ADMIN']), false);
  assert.equal(isHrAdminRoles(['HR_MANAGER']), true);
  assert.equal(isHrAdminRoles(['SUPER_ADMIN', 'HR_ADMIN']), false);

  const superAdmin = mapLoginUserPayload(
    { roles: ['super_admin'], user: { id: 'sa-1', email: 'root@masterhrms.com' } },
    'root@masterhrms.com'
  );
  assert.equal(isSuperAdminUser(superAdmin), true);
  assert.equal(isHrUser(superAdmin), false);
  assert.equal(isManagerUser(superAdmin), false);
  assert.equal(canSwitchWorkspaceMode(superAdmin), false);

  // Standard employee with self-service hrm.* permissions must NOT escalate to HR portal
  const employee = {
    ...mapLoginUserPayload({ roles: ['employee'], user: { id: 'e-1' } }, 'emp@acme.com'),
    workspaceRole: { name: 'Employee' },
    permissions: ['hrm.leave.create', 'hrm.attendance.view'],
    deniedPermissions: ['hrm.payroll.view'],
    authContextHydrated: true,
  };
  assert.equal(isHrUser(employee), false);
  assert.equal(canSwitchWorkspaceMode(employee), false);
  assert.equal(isManagerUser(employee), false);

  // Manager with team approval permission gets Manager hub without HR Admin escalation
  const manager = {
    ...employee,
    id: 'm-1',
    workspaceRole: { name: 'Reporting Manager' },
    permissions: ['hrm.leave.approve', 'hrm.attendance.*'],
  };
  assert.equal(isManagerUser(manager), true);
  assert.equal(isHrUser(manager), false);
  assert.equal(canSwitchWorkspaceMode(manager), false);

  // HR Admin can switch between HR Workspace and Employee ESS mode
  const hrAdmin = {
    ...mapLoginUserPayload({ roles: ['hr_admin', 'employee'], user: { id: 'hr-1' } }, 'hr@acme.com'),
    workspaceRole: { name: 'HR Admin' },
  };
  assert.equal(isHrUser(hrAdmin), true);
  assert.equal(isManagerUser(hrAdmin), true);
  assert.equal(canSwitchWorkspaceMode(hrAdmin), true);
});
