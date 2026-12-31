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

test('P1-SESS-004 / GAP-M026: storage.ts defines DEVICE_UID and exports stable getOrCreateStableDeviceUid using SecureStore + crypto UUID', () => {
  const storageSrc = readMobileFile('services/storage.ts');
  assert.ok(storageSrc.includes("DEVICE_UID: 'mhrms_device_uid'"), 'STORAGE_KEYS must include DEVICE_UID');
  assert.ok(storageSrc.includes('export async function getOrCreateStableDeviceUid(): Promise<string>'));
  assert.ok(storageSrc.includes("from 'expo-crypto'"), 'storage.ts must use expo-crypto');
  assert.ok(storageSrc.includes('STORAGE_KEYS.DEVICE_UID'), 'getOrCreateStableDeviceUid must persist under STORAGE_KEYS.DEVICE_UID');
  assert.equal(storageSrc.includes('Date.now()'), false, 'storage.ts must never use Date.now() to generate deviceUid');
});

test('P1-SESS-004: api.ts attaches cached X-Device-Uid header on authenticated requests, refresh, and apiUpload (getAuthHeaders)', () => {
  const apiSrc = readMobileFile('services/api.ts');
  assert.ok(apiSrc.includes('getOrCreateStableDeviceUid'), 'api.ts must import getOrCreateStableDeviceUid');
  assert.ok(apiSrc.includes("'X-Device-Uid'"), 'api.ts must attach X-Device-Uid header');
  assert.ok(apiSrc.includes('resolveCachedDeviceUid'), 'api.ts must cache device UID resolution');
  assert.ok(apiSrc.includes("code === 'DEVICE_REVOKED'"), 'api.ts must intercept 403 DEVICE_REVOKED');
});

test('P1-SESS-004 / GAP-M026: field-ops-panel.tsx uses getOrCreateStableDeviceUid instead of Date.now()', () => {
  const fieldOpsSrc = readMobileFile('components/ess/field-ops-panel.tsx');
  assert.ok(fieldOpsSrc.includes('getOrCreateStableDeviceUid'), 'field-ops-panel must call getOrCreateStableDeviceUid');
  assert.equal(
    /deviceUid:\s*`[^`]*Date\.now\(\)/.test(fieldOpsSrc),
    false,
    'field-ops-panel must NOT generate deviceUid using Date.now()'
  );
});

test('P2-SESS-005: Mobile Active Devices & Sessions sheet, hrmsApi methods, profile link, and _layout registration', () => {
  const hrmsApiSrc = readMobileFile('services/hrms-api.ts');
  assert.ok(hrmsApiSrc.includes('async getActiveSessions()'), 'hrms-api must expose getActiveSessions');
  assert.ok(hrmsApiSrc.includes("'/api/v1/auth/sessions'"), 'getActiveSessions must call /api/v1/auth/sessions');
  assert.ok(hrmsApiSrc.includes('async revokeSession(sessionId: string)'), 'hrms-api must expose revokeSession');
  assert.ok(hrmsApiSrc.includes('async revokeAllSessions(exceptCurrent = true)'), 'hrms-api must expose revokeAllSessions');

  const sheetPath = path.join(MOBILE_ROOT, 'app/sheets/active-sessions.tsx');
  assert.equal(fs.existsSync(sheetPath), true, 'mobile-app/app/sheets/active-sessions.tsx must exist');
  const sheetSrc = readMobileFile('app/sheets/active-sessions.tsx');
  assert.ok(sheetSrc.includes('This device'), 'active-sessions sheet must show "This device" badge');
  assert.ok(sheetSrc.includes('Sign Out Other Devices'), 'active-sessions sheet must show "Sign Out Other Devices" action');
  assert.ok(sheetSrc.includes('hrmsApi.revokeSession'), 'active-sessions sheet must support revoking individual sessions');
  assert.ok(sheetSrc.includes('hrmsApi.revokeAllSessions(true)'), 'active-sessions sheet must pass exceptCurrent=true');
  assert.ok(sheetSrc.includes('minHeight: 44'), 'active-sessions sheet must maintain 44pt minimum tap targets');

  const profileSrc = readMobileFile('app/(tabs)/profile/index.tsx');
  assert.ok(profileSrc.includes('/sheets/active-sessions'), 'profile tab must link to /sheets/active-sessions');

  const layoutSrc = readMobileFile('app/_layout.tsx');
  assert.ok(layoutSrc.includes('name="sheets/active-sessions"'), '_layout.tsx must register sheets/active-sessions');
});

test('P2-SESS-005: biometric-unlock.tsx revokes server DeviceSession via hrmsApi.logout before signOut on switch account', () => {
  const bioSrc = readMobileFile('app/auth/biometric-unlock.tsx');
  const switchIdx = bioSrc.indexOf('const handleSwitchAccount');
  assert.ok(switchIdx !== -1, 'handleSwitchAccount must exist in biometric-unlock.tsx');
  const switchBlock = bioSrc.slice(switchIdx, switchIdx + 400);
  const logoutIdx = switchBlock.indexOf('hrmsApi.logout');
  const signOutIdx = switchBlock.indexOf('await signOut()');
  assert.ok(logoutIdx !== -1, 'handleSwitchAccount must call hrmsApi.logout');
  assert.ok(signOutIdx !== -1 && logoutIdx < signOutIdx, 'hrmsApi.logout must be called BEFORE signOut()');
});
