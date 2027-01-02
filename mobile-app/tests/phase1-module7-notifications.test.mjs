import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAuthorizedMobileDeepLink } from '../utils/notification-deep-link.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function readMobileFile(relPath) {
  return fs.readFileSync(path.join(MOBILE_ROOT, relPath), 'utf8').replace(/\r\n/g, '\n');
}

const EMPLOYEE_USER = {
  id: 'user-emp-1',
  email: 'emp@tenant-a.com',
  fullName: 'Asha Employee',
  tenantId: 'tenant-a',
  roles: ['employee'],
  permissions: ['ess.view'],
  authContextHydrated: true,
};

const HR_ADMIN_USER = {
  id: 'user-hr-1',
  email: 'hr@tenant-a.com',
  fullName: 'Ravi HR',
  tenantId: 'tenant-a',
  roles: ['hr_admin', 'employee'],
  permissions: ['hrm.employees.view', 'hrm.payroll', 'hrm.manage'],
  authContextHydrated: true,
};

const SUPER_ADMIN_USER = {
  id: 'user-super-1',
  email: 'super@masterhrms.com',
  fullName: 'Root Super',
  tenantId: 'tenant-a',
  roles: ['super_admin'],
  permissions: ['*'],
  authContextHydrated: true,
};

test('P1-NOTIF-006: resolveAuthorizedMobileDeepLink rejects cross-tenant, untrusted schemes, /super/*, and unauthorized /hr/* routes', () => {
  // 1. Cross-tenant mismatch rejected
  const crossTenant = resolveAuthorizedMobileDeepLink(
    '/ess/leave',
    'tenant-b',
    EMPLOYEE_USER,
    'ess',
    null
  );
  assert.equal(crossTenant.allowed, false);
  assert.equal(crossTenant.route, '/ess/notifications');
  assert.equal(crossTenant.reason, 'cross_tenant_deep_link_blocked');

  // 2. Dangerous schemes & external open-redirect URLs rejected
  for (const badUrl of [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'https://evil.example/steal',
    '//evil.example/phish',
    '/super/notifications',
  ]) {
    const res = resolveAuthorizedMobileDeepLink(badUrl, 'tenant-a', HR_ADMIN_USER, 'hr', null);
    assert.equal(res.allowed, false, `Expected ${badUrl} to be blocked`);
    assert.equal(res.route, '/ess/notifications');
  }

  // 3. ESS employee blocked from /hr/* routes
  const essToHr = resolveAuthorizedMobileDeepLink(
    '/hr/payroll',
    'tenant-a',
    EMPLOYEE_USER,
    'ess',
    null
  );
  assert.equal(essToHr.allowed, false);
  assert.equal(essToHr.route, '/ess/notifications');

  // 4. HR user in ESS mode blocked from /hr/* routes
  const hrInEssMode = resolveAuthorizedMobileDeepLink(
    '/hr/employees',
    'tenant-a',
    HR_ADMIN_USER,
    'ess',
    null
  );
  assert.equal(hrInEssMode.allowed, false);
  assert.equal(hrInEssMode.route, '/ess/notifications');

  // 5. HR user in HR mode allowed on authorized /hr/employees route
  const hrAllowed = resolveAuthorizedMobileDeepLink(
    '/hr/employees',
    'tenant-a',
    HR_ADMIN_USER,
    'hr',
    null
  );
  assert.equal(hrAllowed.allowed, true);
  assert.equal(hrAllowed.route, '/hr/employees');

  // 6. Super Admin blocked on mobile
  const superBlocked = resolveAuthorizedMobileDeepLink(
    '/ess/notifications',
    'tenant-a',
    SUPER_ADMIN_USER,
    'ess',
    null
  );
  assert.equal(superBlocked.allowed, false);

  // 7. masterhrms:// internal app scheme normalized and authorized cleanly
  const appScheme = resolveAuthorizedMobileDeepLink(
    'masterhrms:///ess/leave',
    'tenant-a',
    EMPLOYEE_USER,
    'ess',
    null
  );
  assert.equal(appScheme.allowed, true);
  assert.equal(appScheme.route, '/ess/leave');
});

test('GAP-M001, GAP-M003, GAP-M022 & P2-NOTIF-010: reanimated-notifications-center.tsx modal always closable, clearAll checks failures, ESS hides HR digest, 44pt targets', () => {
  const src = readMobileFile('components/notifications/reanimated-notifications-center.tsx');
  assert.ok(src.includes('testID="notification-detail-close-btn"'), 'Detail modal must render explicit 44x44 Close X button');
  assert.ok(src.includes('label="Close"'), 'Detail modal must render explicit Footer Close button');
  assert.ok(src.includes('onPress={() => setDetailCard(null)}\n            style={styles.modalBackdrop}'), 'Detail modal backdrop must be pressable to dismiss');
  assert.ok(src.includes('dismissLegacyId'), 'Must persist dismissed legacy broadcast IDs');
  assert.ok(src.includes("res.status === 'rejected'"), 'clearAllMutation must inspect rejected promises instead of faking success');
  assert.ok(src.includes('{canUseHrRoutes ? ('), 'HR daily summary toggle must be gated by canUseHrRoutes');
  assert.ok(src.includes('minHeight: 44'), 'Action buttons must meet 44pt minimum tap targets');
});

test('GAP-M002: broadcast-popup.tsx enforces disableBackdropDismiss, unmount cleanup, and safe home fallback when !router.canGoBack()', () => {
  const src = readMobileFile('app/sheets/broadcast-popup.tsx');
  assert.ok(src.includes('disableBackdropDismiss={activePopup.dismissible === false}'), 'Must forward disableBackdropDismiss');
  assert.ok(src.includes('clearActivePopupOnUnmount'), 'Must clean up activePopup state on unmount (iOS swipe-down fix)');
  assert.ok(src.includes("router.replace('/(tabs)/home'"), 'Must fall back to /(tabs)/home when !router.canGoBack()');
  assert.ok(src.includes('resolveAuthorizedMobileDeepLink'), 'Must authorize CTA links via resolveAuthorizedMobileDeepLink');
});

test('GAP-M004: broadcast-popup-store.ts and platform-broadcast-listener.tsx key dismissals by contentVersion, NOT volatile updatedAt', () => {
  const storeSrc = readMobileFile('store/broadcast-popup-store.ts');
  const listenerSrc = readMobileFile('components/notifications/platform-broadcast-listener.tsx');
  assert.ok(storeSrc.includes('buildBroadcastDismissKey'), 'Store must export buildBroadcastDismissKey');
  assert.ok(storeSrc.includes('item.contentVersion'), 'Dismiss key must use contentVersion');
  assert.ok(!storeSrc.includes('item.updatedAt'), 'Store must NEVER key dismissals by volatile updatedAt');
  assert.ok(storeSrc.includes('dismissedLegacyIds'), 'Store must persist dismissedLegacyIds');
  assert.ok(listenerSrc.includes('buildBroadcastDismissKey'), 'Listener must use buildBroadcastDismissKey');
  assert.ok(!listenerSrc.includes('b.updatedAt'), 'Listener must NEVER use volatile b.updatedAt');
});

test('GAP-M023: DynamicIslandHost.tsx includes 44x44 Close X button, swipe-up PanResponder, and stale-task watchdog', () => {
  const src = readMobileFile('components/dynamic-island/DynamicIslandHost.tsx');
  assert.ok(src.includes('testID="dynamic-island-close-btn"'), 'Must render explicit Close X button');
  assert.ok(src.includes('PanResponder.create'), 'Must support swipe-up dismiss gesture');
  assert.ok(src.includes('STALE_RUNNING_TASK_TIMEOUT_MS'), 'Must run stale-task auto-dismiss watchdog');
  assert.ok(src.includes('minWidth: 44') && src.includes('minHeight: 44'), 'Close button must be at least 44x44pt');
});

test('GAP-M024: HrFieldOpsPanel & hrms-api.ts support SOS live polling, employeeName, Acknowledge/Resolve/Reopen, GPS Map & Call CTAs', () => {
  const panelSrc = readMobileFile('components/hr/enterprise-addon-panels.tsx');
  const apiSrc = readMobileFile('services/hrms-api.ts');
  assert.ok(panelSrc.includes('refetchInterval: 15_000'), 'SOS query must poll every 15s');
  assert.ok(panelSrc.includes('al.employeeName'), 'SOS card must render al.employeeName');
  assert.ok(panelSrc.includes('label="Acknowledge"'), 'SOS card must expose Acknowledge action');
  assert.ok(panelSrc.includes('label="Resolve SOS"'), 'SOS card must expose Resolve action');
  assert.ok(panelSrc.includes('label="Reopen SOS"'), 'SOS card must expose Reopen action');
  assert.ok(panelSrc.includes('label="Open GPS Map"'), 'SOS card must expose GPS Map CTA');
  assert.ok(panelSrc.includes('label="Call Employee"'), 'SOS card must expose Call CTA');
  assert.ok(apiSrc.includes("status?: 'acknowledged' | 'resolved' | 'open'"), 'resolveHrFieldSos must accept status + resolutionNotes');
});

test('GAP-M030 & P1-NOTIF-009: chat-realtime.ts checks socketIoEnabled & subscribes to notification/SOS/broadcast events; provider invalidates queries', () => {
  const rtSrc = readMobileFile('services/chat-realtime.ts');
  const provSrc = readMobileFile('components/chat/chat-realtime-provider.tsx');
  assert.ok(rtSrc.includes('realtimeCfg.socketIoEnabled !== false'), 'Must skip Socket.IO when server advertises socketIoEnabled: false');
  for (const evt of [
    'punch:new',
    'notification:new',
    'notification:ack',
    'notification:read',
    'notification:unread',
    'notification:dismissed',
    'notification:deleted',
    'notification:cleared',
    'popup:new',
    'maintenance:updated',
    'announcement:published',
    'settings.updated',
    'field:sos:triggered',
    'field:sos:updated',
  ]) {
    assert.ok(rtSrc.includes(`'${evt}'`), `SERVER_EVENTS must include ${evt}`);
  }
  for (const qk of [
    "['ess-notifications']",
    "['platform-active-popups']",
    "['platform-active-broadcasts']",
    "['hr-field-sos']",
    "['me-leaves']",
    "['hr-unified-inbox']",
    "['ess-dashboard']",
  ]) {
    assert.ok(provSrc.includes(qk), `ChatRealtimeProvider must invalidate ${qk}`);
  }
});

test('GAP-M042 & P0-NOTIF-007: push-notifications.ts gates handleResponse at top, tracks userId+tenantId; _layout.tsx preserves all pendingDeepLinks; ess/[module].tsx removes duplicate query', () => {
  const pushSrc = readMobileFile('services/push-notifications.ts');
  const layoutSrc = readMobileFile('app/_layout.tsx');
  const essModSrc = readMobileFile('app/ess/[module].tsx');

  const hydrateCheckIdx = pushSrc.indexOf('if (!state.token || !state.user?.authContextHydrated)');
  const aiTaskIdx = pushSrc.indexOf("upperType === 'AI_TASK_CHECKIN'");
  assert.ok(hydrateCheckIdx > 0 && aiTaskIdx > hydrateCheckIdx, 'Hydration gate must run BEFORE AI_TASK_CHECKIN / CALL_INCOMING / chat routing');
  assert.ok(pushSrc.includes('userId: currentUserId') && pushSrc.includes('tenantId: currentTenantId'), 'Push session metadata must include userId and tenantId');
  assert.ok(pushSrc.includes('resolveAuthorizedMobileDeepLink'), 'push-notifications.ts must route deep links through resolveAuthorizedMobileDeepLink');

  assert.ok(layoutSrc.includes('setPendingDeepLink(pathname)'), '_layout.tsx must preserve all authenticated routes in pendingDeepLink');
  assert.ok(layoutSrc.includes('resolveAuthorizedMobileDeepLink'), '_layout.tsx must replay pendingDeepLink via resolveAuthorizedMobileDeepLink');
  assert.ok(!essModSrc.includes('const notificationsQuery = useQuery'), 'ess/[module].tsx must not keep redundant unused notificationsQuery');
});

test('P0-NOTIF-005: profile/index.tsx stops mutating channels.push on digest toggle and exposes independent channel & quiet-hours controls', () => {
  const profileSrc = readMobileFile('app/(tabs)/profile/index.tsx');
  assert.ok(!profileSrc.includes('channels: { ...currentChannels, push: nextVal }'), 'Daily digest toggle must NOT overwrite channels.push');
  assert.ok(profileSrc.includes('testID="profile-channel-push-toggle"'), 'Must expose independent Push Alerts toggle');
  assert.ok(profileSrc.includes('testID="profile-channel-inapp-toggle"'), 'Must expose independent In-App Alerts toggle');
  assert.ok(profileSrc.includes('testID="profile-channel-email-toggle"'), 'Must expose independent Email Notifications toggle');
  assert.ok(profileSrc.includes('testID="profile-quiet-hours-toggle"'), 'Must expose Quiet Hours toggle');
});
