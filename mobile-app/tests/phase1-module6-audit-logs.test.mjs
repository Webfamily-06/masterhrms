import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function readMobileFile(relPath) {
  return fs.readFileSync(path.join(MOBILE_ROOT, relPath), 'utf8');
}

test('P1-AUDIT-008: hrms-api.ts defines getMySecurityActivity calling /api/v1/auth/security-activity', () => {
  const apiSrc = readMobileFile('services/hrms-api.ts');
  assert.ok(
    apiSrc.includes('async getMySecurityActivity('),
    'hrms-api.ts must define getMySecurityActivity'
  );
  assert.ok(
    apiSrc.includes('/api/v1/auth/security-activity'),
    'getMySecurityActivity must call /api/v1/auth/security-activity'
  );
  assert.ok(
    apiSrc.includes('data.activities'),
    'getMySecurityActivity must unwrap activities array'
  );
});

test('P1-AUDIT-008: active-sessions.tsx renders Recent Security Activity section with 44pt tap targets and refreshes on session revoke', () => {
  const sheetSrc = readMobileFile('app/sheets/active-sessions.tsx');
  assert.ok(
    sheetSrc.includes('hrmsApi.getMySecurityActivity'),
    'active-sessions.tsx must fetch recent security activity via hrmsApi.getMySecurityActivity'
  );
  assert.ok(
    sheetSrc.includes('header="Recent Security Activity"'),
    'active-sessions.tsx must render "Recent Security Activity" GroupedSection'
  );
  assert.ok(
    sheetSrc.includes("queryKey: ['auth-security-activity']"),
    'active-sessions.tsx must cache and invalidate auth-security-activity query'
  );
  assert.ok(
    sheetSrc.includes('minHeight: 44'),
    'active-sessions.tsx must enforce 44pt minimum tap targets'
  );
  assert.ok(
    sheetSrc.includes('securityActivities.slice(0, 7)'),
    'active-sessions.tsx must group/cap flat activity lists over 7 items'
  );
});
