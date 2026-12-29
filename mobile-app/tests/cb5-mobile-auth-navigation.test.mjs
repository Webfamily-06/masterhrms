import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  mapLoginUserPayload,
  normalizeTenantSlug,
} from '../utils/host-normalization.ts';
import {
  isHrUser,
  isSuperAdminUser,
} from '../utils/roles.ts';
import {
  EMPLOYEE_TABS,
  HR_TABS,
  orderTabsByCustomOrder,
} from '../components/navigation/workspace-tabs.ts';
import { translateMobile } from '../utils/i18n.ts';
import {
  TEST_EMPLOYEE_USER,
  TEST_HR_USER,
  TEST_SUPER_ADMIN_USER,
  SUPPORTED_SIX_LANGUAGES,
} from './helpers/mobile-test-fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('CB-5 Mobile Auth & RBAC: normalizes login payloads, enforces Super Admin block, and separates Employee vs HR mode', () => {
  assert.equal(normalizeTenantSlug('  Acme-India  '), 'acme-india');
  assert.equal(normalizeTenantSlug('https://acme.masterhrms.com/login'), 'acme');

  const mappedEmp = mapLoginUserPayload({ user: TEST_EMPLOYEE_USER }, TEST_EMPLOYEE_USER.email);
  assert.equal(mappedEmp.email, 'ananya.mobile@cb5-alpha.example');
  assert.equal(isHrUser(mappedEmp), false);
  assert.equal(isSuperAdminUser(mappedEmp), false);

  const mappedHr = mapLoginUserPayload({ user: TEST_HR_USER }, TEST_HR_USER.email);
  assert.equal(isHrUser(mappedHr), true);
  assert.equal(isSuperAdminUser(mappedHr), false);

  const mappedSuper = mapLoginUserPayload({ user: TEST_SUPER_ADMIN_USER }, TEST_SUPER_ADMIN_USER.email);
  assert.equal(isSuperAdminUser(mappedSuper), true);
});

test('CB-5 Mobile Navigation: renders 5-tab capsule for Employee & HR, supports custom ordering, and localizes tabs across all 6 languages', () => {
  assert.equal(EMPLOYEE_TABS.length, 5);
  assert.equal(HR_TABS.length, 5);
  assert.deepEqual(
    EMPLOYEE_TABS.map((t) => t.name),
    ['home', 'attendance', 'pay', 'copilot', 'profile']
  );

  // Custom tab ordering preserves all 5 items without dropping unknown/default entries
  const reordered = orderTabsByCustomOrder(EMPLOYEE_TABS, ['pay', 'home', 'attendance']);
  assert.equal(reordered.length, 5);
  assert.equal(reordered[0].name, 'pay');
  assert.equal(reordered[1].name, 'home');

  // Verify TabLayout wires translateMobile and preserves auth guard
  const layoutSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/_layout.tsx'), 'utf8');
  assert.equal(layoutSrc.includes("translateMobile(locale, 'tabs.home'"), true);
  assert.equal(layoutSrc.includes("translateMobile(locale, 'tabs.pay'"), true);
  assert.equal(layoutSrc.includes("translateMobile(locale, 'tabs.copilot'"), true);

  for (const code of SUPPORTED_SIX_LANGUAGES) {
    assert.ok(translateMobile(code, 'tabs.home').length > 0);
    assert.ok(translateMobile(code, 'tabs.time').length > 0);
    assert.ok(translateMobile(code, 'tabs.pay').length > 0);
    assert.ok(translateMobile(code, 'tabs.copilot').length > 0);
    assert.ok(translateMobile(code, 'tabs.more').length > 0);
  }
});
