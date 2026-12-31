import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function readMobile(rel) {
  return fs.readFileSync(path.join(MOBILE_ROOT, rel), 'utf8');
}

test('P5-MGR09-001: MANAGER_ROLES includes head/store/ops/project managers without elevating isHrUser', () => {
  const rolesSrc = readMobile('utils/roles.ts');
  const mgrMatch = rolesSrc.match(/const MANAGER_ROLES = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(mgrMatch, 'MANAGER_ROLES set must exist');
  const mgrBlock = mgrMatch[1];
  for (const role of ['departmenthead', 'depthead', 'storemanager', 'operationsmanager', 'projectmanager']) {
    assert.ok(mgrBlock.includes(`'${role}'`), `Expected ${role} in MANAGER_ROLES`);
  }

  const hrSection = rolesSrc.slice(0, rolesSrc.indexOf('const MANAGER_ROLES'));
  for (const role of ['departmenthead', 'depthead', 'storemanager', 'operationsmanager', 'projectmanager']) {
    assert.ok(!hrSection.includes(`'${role}'`), `${role} must NOT be promoted into HR roles`);
  }
});

test('P5-MGR09-002: translateWebRouteToMobile maps all manager portal web routes safely', () => {
  const dlSrc = readMobile('utils/notification-deep-link.ts');
  for (const route of [
    "'/manager-hub'",
    "'/me/team/hub'",
    "'/me/approvals'",
    "'/me/team'",
    "'/me/leave/team-calendar'",
    "'/me/performance'",
    "'/hr/approvals'",
  ]) {
    assert.ok(dlSrc.includes(route), `Expected ${route} mapping in notification-deep-link.ts`);
  }
  assert.ok(dlSrc.includes("canUseHrRoutes ? '/hr/approvals' : '/ess/manager-hub'"));
});

test('P5-MGR09-003: EssManagerHubPanel fixes blocked /hr/timesheets CTA, adds 4 tabs, masked PII & AppInput', () => {
  const panelSrc = readMobile('components/ess/manager-and-parity-panels.tsx');
  assert.ok(panelSrc.includes('canOpenHrTimesheets = isHrUser(activeUser)'));
  assert.ok(panelSrc.includes("setTab('attendance')"));
  assert.ok(panelSrc.includes("key: 'history'"));
  assert.ok(panelSrc.includes('MASKED PII'));
  assert.ok(panelSrc.includes('platformApprovalsQ.isError'));
  assert.ok(panelSrc.includes('<AppInput'));
  assert.ok(/<AppInput\r?\n/.test(panelSrc), 'Expected <AppInput component in EssManagerHubPanel');
});

test('P5-MGR09-004: hrms-api exposes dashboard, attendance, shifts, bulkAction and queue action helpers', () => {
  const apiSrc = readMobile('services/hrms-api.ts');
  for (const fn of [
    'getMyTeamDashboard',
    'getMyTeamAttendance',
    'getMyTeamShifts',
    'bulkActionTeamApprovals',
    'getTeamApprovalsBundle',
    'actionTeamShiftSwap',
    'actionTeamWfh',
    'actionTeamOvertime',
    'actionTeamExpense',
  ]) {
    assert.ok(apiSrc.includes(fn), `Expected ${fn} in hrms-api.ts`);
  }
});

test('DEP-004: push-notifications supports EXPO_PUBLIC_EAS_PROJECT_ID and exports diagnostics', () => {
  const pushSrc = readMobile('services/push-notifications.ts');
  assert.ok(pushSrc.includes('EXPO_PUBLIC_EAS_PROJECT_ID'));
  assert.ok(pushSrc.includes('export function getPushConfigDiagnostics()'));
});
