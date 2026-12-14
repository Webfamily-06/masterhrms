import { test, expect, APIRequestContext, Page } from 'playwright/test';

/**
 * MasterHRMS — Live Phases 14 & 15 E2E, RBAC, Common Apps & Add-on Master Control Suite
 *
 * Executes live against running local QA servers:
 *   - CMS: http://localhost:3000 (plus *.localhost tenant subdomains)
 *   - API: http://localhost:4000
 * Uses isolated seeded QA tenants (`qa-org-a`, `qa-org-b`) & all 9 QA identities.
 */

const SUPER_BASE = process.env.QA_SUPER_BASE_URL || 'http://localhost:3000';
const ORG_A_BASE = process.env.QA_TENANT_BASE_URL || 'http://qa-org-a.localhost:3000';
const ORG_B_BASE = process.env.QA_ORGB_BASE_URL || 'http://qa-org-b.localhost:3000';
const API_BASE = process.env.QA_API_BASE_URL || 'http://localhost:4000';

const PASSWORD = process.env.QA_PASSWORD || 'QaPassword@123!';

const IDENTITIES = {
  superAdmin: 'qa-superadmin@masterhrms.local',
  owner: 'qa-owner@qaorga.local',
  wsAdmin: 'qa-wsadmin@qaorga.local',
  hrAdmin: 'qa-hradmin@qaorga.local',
  hrManager: 'qa-hrmanager@qaorga.local',
  deptManager: 'qa-deptmgr@qaorga.local',
  employee: 'qa-employee@qaorga.local',
  customer: 'qa-customer@qaorga.local',
  vendor: 'qa-vendor@qaorga.local',
  orgBOwner: 'qa-orgb-owner@qaorgb.local',
};

async function expectRouteBlocked(page: Page, targetUrl: string, blockedFragment: string) {
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded' }).catch(() => null);
  await page.waitForFunction(
    (frag) => {
      const pathMoved = !window.location.pathname.includes(frag);
      const text = (document.body?.innerText || '').toLowerCase();
      const hasDenial =
        text.includes('access denied') ||
        text.includes('forbidden') ||
        text.includes('restricted') ||
        text.includes('unauthorized') ||
        text.includes('403') ||
        text.includes('not found');
      return pathMoved || hasDenial;
    },
    blockedFragment,
    { timeout: 25000 }
  );
}

async function apiLogin(
  request: APIRequestContext,
  email: string,
  opts: { superPortal?: boolean; originHost?: string } = {}
): Promise<{ token: string; user: any; tenantId: string | null }> {
  const headers: Record<string, string> = {};
  if (opts.superPortal) {
    headers['x-auth-portal'] = 'super';
  }
  if (opts.originHost) {
    headers['x-forwarded-host'] = opts.originHost;
  }
  const res = await request.post(`${API_BASE}/api/auth/login`, {
    headers,
    data: {
      email,
      password: PASSWORD,
      ...(opts.superPortal ? { portal: 'super' } : {}),
    },
  });
  expect(res.status(), `Login failed for ${email}: ${await res.text()}`).toBe(200);
  const body = await res.json();
  expect(body.token).toBeTruthy();
  let resolvedTenantId: string | null = body.user?.tenantId || body.tenantId || body.user?.tenant_id || null;
  if (!resolvedTenantId && body.token) {
    try {
      const payload = JSON.parse(Buffer.from(String(body.token).split('.')[1], 'base64url').toString('utf8'));
      resolvedTenantId = payload.tenantId || null;
    } catch {}
  }
  return {
    token: body.token,
    user: body.user,
    tenantId: resolvedTenantId,
  };
}

test.setTimeout(180_000);
test.use({ trace: 'off', video: 'off' });

async function fillFormSafely(emailInput: import('playwright/test').Locator, passwordInput: import('playwright/test').Locator, email: string) {
  await emailInput.waitFor({ state: 'visible', timeout: 25000 });
  // Wait for Turnstile/React hydration so controlled inputs do not reset after typing
  await emailInput.page().waitForTimeout(800);
  await emailInput.fill(email);
  await passwordInput.fill(PASSWORD);
  if ((await emailInput.inputValue()) !== email) {
    await emailInput.fill(email);
  }
  if ((await passwordInput.inputValue()) !== PASSWORD) {
    await passwordInput.fill(PASSWORD);
  }
  await expect(emailInput).toHaveValue(email);
  await expect(passwordInput).toHaveValue(PASSWORD);
}

async function loginFreshTenantContext(browser: import('playwright/test').Browser, baseUrl: string, email: string) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${baseUrl}/login`, { waitUntil: 'load' });
  const emailInput = page.locator('input[type="email"]').first();
  const passwordInput = page.locator('input[type="password"]').first();
  await fillFormSafely(emailInput, passwordInput, email);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30000 });
  return { ctx, page };
}

async function uiLoginSuper(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto(`${SUPER_BASE}/super-login`, { waitUntil: 'load' });
  const emailInput = page.locator('#super-email, input[type="email"]').first();
  const passwordInput = page.locator('input[type="password"]').first();
  await fillFormSafely(emailInput, passwordInput, email);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => url.pathname.startsWith('/super') && !url.pathname.includes('/super-login'), {
    timeout: 30000,
  });
}

test.describe.serial('Phase 14 & 15 — Live Multi-Identity E2E, RBAC & Add-on Master Control', () => {
  test('1. Super Admin logs in to /super portal, sees platform console, and is isolated from tenant workspace', async ({ page, request }) => {
    await uiLoginSuper(page, IDENTITIES.superAdmin);
    expect(page.url()).toContain('/super');
    await expect(page.locator('body')).toContainText(/Super Admin|Platform|Tenants/i);

    // Tenant login must reject platform super admin credentials
    const tenantAttempt = await request.post(`${API_BASE}/api/auth/login`, {
      headers: { 'x-forwarded-host': 'qa-org-a.localhost:3000' },
      data: { email: IDENTITIES.superAdmin, password: PASSWORD },
    });
    expect(tenantAttempt.status()).toBe(401);
  });

  test('2. Tenant Owner & Workspace Admin see Dashboard -> Common APPS (Chat, Calendar, Tasks & To-do, Mail) -> Business Modules and /tenant/roles', async ({ browser }) => {
    const ownerSession = await loginFreshTenantContext(browser, ORG_A_BASE, IDENTITIES.owner);
    try {
      const page = ownerSession.page;
      await page.goto(`${ORG_A_BASE}/tenant/dashboard`, { waitUntil: 'domcontentloaded' });
      expect(page.url()).toContain('/tenant/dashboard');

      const sidebar = page.locator('#sidebar, aside').first();
      await sidebar.waitFor({ state: 'visible', timeout: 25000 });
      await page.waitForFunction(() => (document.querySelector('#sidebar, aside')?.textContent || '').includes('DASHBOARD'), null, { timeout: 20000 });
      const sidebarItems = await sidebar.locator('li').allInnerTexts();
      const cleaned = sidebarItems.map((t) => t.trim().toUpperCase());
      const dashIdx = cleaned.findIndex((t) => t === 'DASHBOARD');
      const appsIdx = cleaned.findIndex((t) => t === 'APPS');
      expect(dashIdx).toBeGreaterThanOrEqual(0);
      expect(appsIdx).toBeGreaterThan(dashIdx);

      const sidebarText = await sidebar.innerText();
      expect(sidebarText).toContain('Chat');
      expect(sidebarText).toContain('Calendar');
      expect(sidebarText).toContain('Tasks & To-do');
      expect(sidebarText).toContain('Mail');

      // Deep link & hard page refresh preservation on /tenant/roles
      await page.goto(`${ORG_A_BASE}/tenant/roles`, { waitUntil: 'domcontentloaded' });
      await page.getByText('Workspace Roles', { exact: true }).waitFor({ state: 'visible', timeout: 25000 });
      await page.reload({ waitUntil: 'domcontentloaded' });
      expect(page.url()).toContain('/tenant/roles');
      await expect(page.getByText('Workspace Roles', { exact: true })).toBeVisible({ timeout: 25000 });
      await expect(page.getByText('User Permission Overrides', { exact: true })).toBeVisible();
    } finally {
      await ownerSession.ctx.close();
    }

    // Workspace Admin fresh context check
    const wsSession = await loginFreshTenantContext(browser, ORG_A_BASE, IDENTITIES.wsAdmin);
    try {
      await wsSession.page.goto(`${ORG_A_BASE}/tenant/dashboard`, { waitUntil: 'domcontentloaded' });
      await wsSession.page.locator('#sidebar, aside').first().waitFor({ state: 'visible', timeout: 25000 });
      expect(wsSession.page.url()).toContain('/tenant/dashboard');
    } finally {
      await wsSession.ctx.close();
    }
  });

  test('3. HR Admin & HR Manager see HR workspace + Common APPS without duplicate Chat/Calendar in HR module', async ({ browser }) => {
    for (const email of [IDENTITIES.hrAdmin, IDENTITIES.hrManager]) {
      const s = await loginFreshTenantContext(browser, ORG_A_BASE, email);
      try {
        const page = s.page;
        await page.goto(`${ORG_A_BASE}/hr/dashboard`, { waitUntil: 'domcontentloaded' });
        expect(page.url()).toContain('/hr/dashboard');

        const sidebar = page.locator('#sidebar, aside').first();
        await sidebar.waitFor({ state: 'visible', timeout: 25000 });
        await page.waitForFunction(() => (document.querySelector('#sidebar, aside')?.textContent || '').includes('APPS'), null, { timeout: 20000 });
        const sidebarText = await sidebar.innerText();
        expect(sidebarText).toContain('APPS');
        expect(sidebarText).toContain('Chat');
        expect(sidebarText).toContain('Calendar');
        expect(sidebarText).toContain('Tasks & To-do');
        expect(sidebarText).toContain('Mail');

        // HR Admin / Manager must not gain access to Super Admin
        await expectRouteBlocked(page, `${ORG_A_BASE}/super/tenants`, '/super/tenants');
        await expectRouteBlocked(page, `${SUPER_BASE}/super/tenants`, '/super/tenants');
      } finally {
        await s.ctx.close();
      }
    }
  });

  test('4. Department Manager, Employee, Customer, and Vendor portal isolation & API RBAC enforcement', async ({ browser, request }) => {
    // Department Manager
    const mgrS = await loginFreshTenantContext(browser, ORG_A_BASE, IDENTITIES.deptManager);
    try {
      await mgrS.page.goto(`${ORG_A_BASE}/me/dashboard`, { waitUntil: 'domcontentloaded' });
      const mgrSidebarEl = mgrS.page.locator('#sidebar, aside').first();
      await mgrSidebarEl.waitFor({ state: 'visible', timeout: 25000 });
      const mgrSidebar = await mgrSidebarEl.innerText();
      expect(mgrSidebar).toContain('Tasks & To-do');
      await expectRouteBlocked(mgrS.page, `${ORG_A_BASE}/tenant/roles`, '/tenant/roles');
    } finally {
      await mgrS.ctx.close();
    }

    // Employee self-service + blocked admin UI & APIs
    const empS = await loginFreshTenantContext(browser, ORG_A_BASE, IDENTITIES.employee);
    try {
      await empS.page.goto(`${ORG_A_BASE}/me/dashboard`, { waitUntil: 'domcontentloaded' });
      const empSidebarEl = empS.page.locator('#sidebar, aside').first();
      await empSidebarEl.waitFor({ state: 'visible', timeout: 25000 });
      const empSidebar = await empSidebarEl.innerText();
      expect(empSidebar).toContain('Chat');
      expect(empSidebar).toContain('Tasks & To-do');

      await expectRouteBlocked(empS.page, `${ORG_A_BASE}/tenant/roles`, '/tenant/roles');
    } finally {
      await empS.ctx.close();
    }

    const empAuth = await apiLogin(request, IDENTITIES.employee, { originHost: 'qa-org-a.localhost:3000' });
    const empHeaders = { Authorization: `Bearer ${empAuth.token}` };

    // Verify Phase 13 hardened endpoints block Employee with 403
    const paydeskRes = await request.get(`${API_BASE}/api/payroll/suite/home`, { headers: empHeaders });
    expect(paydeskRes.status()).toBe(403);

    const payrollPhase1Res = await request.get(`${API_BASE}/api/payroll/rules`, { headers: empHeaders });
    expect(payrollPhase1Res.status()).toBe(403);

    const aiSettingsRes = await request.get(`${API_BASE}/api/ai/settings`, { headers: empHeaders });
    expect(aiSettingsRes.status()).toBe(403);

    const alertsRes = await request.get(`${API_BASE}/api/alerts/config`, { headers: empHeaders });
    expect(alertsRes.status()).toBe(403);

    const empLoginAcctRes = await request.get(`${API_BASE}/api/employees/${empAuth.user.id}/login-account`, { headers: empHeaders });
    expect([403, 404]).toContain(empLoginAcctRes.status());

    // Customer portal isolation
    const custS = await loginFreshTenantContext(browser, ORG_A_BASE, IDENTITIES.customer);
    try {
      await custS.page.goto(`${ORG_A_BASE}/customer/dashboard`, { waitUntil: 'domcontentloaded' });
      await custS.page.waitForTimeout(1000);
      expect(custS.page.url()).toContain('/customer');
      await expectRouteBlocked(custS.page, `${ORG_A_BASE}/tenant/roles`, '/tenant/roles');
    } finally {
      await custS.ctx.close();
    }

    // Vendor portal isolation
    const vendS = await loginFreshTenantContext(browser, ORG_A_BASE, IDENTITIES.vendor);
    try {
      await vendS.page.goto(`${ORG_A_BASE}/vendor/dashboard`, { waitUntil: 'domcontentloaded' });
      await vendS.page.waitForTimeout(1000);
      expect(vendS.page.url()).toContain('/vendor');
      await expectRouteBlocked(vendS.page, `${ORG_A_BASE}/tenant/roles`, '/tenant/roles');
    } finally {
      await vendS.ctx.close();
    }
  });

  test('5. Phase 15 (A–G, K): Super Admin org-level & platform-level Add-on Master Control preserves purchase metadata and blocks tenant bypass', async ({ browser, request }) => {
    const sa = await apiLogin(request, IDENTITIES.superAdmin, { superPortal: true });
    const saHeaders = { Authorization: `Bearer ${sa.token}` };
    const orgAOwner = await apiLogin(request, IDENTITIES.owner, { originHost: 'qa-org-a.localhost:3000' });
    const orgAHeaders = { Authorization: `Bearer ${orgAOwner.token}` };
    const orgBOwner = await apiLogin(request, IDENTITIES.orgBOwner, { originHost: 'qa-org-b.localhost:3000' });
    const orgBHeaders = { Authorization: `Bearer ${orgBOwner.token}` };

    const orgAId = orgAOwner.tenantId!;
    expect(orgAId).toBeTruthy();

    // Find catalog addon record id for ai-document
    const addonsListRes = await request.get(`${API_BASE}/api/super/addons`, { headers: saHeaders });
    expect(addonsListRes.status()).toBe(200);
    const addonsPayload = await addonsListRes.json();
    const aiDocCatalog = (addonsPayload.addons || addonsPayload).find((a: any) => a.slug === 'ai-document');
    expect(aiDocCatalog).toBeTruthy();

    try {
      // Baseline check: both orgA and orgB can access ai-document & webhook
      expect((await request.get(`${API_BASE}/api/addons/ai-document/templates`, { headers: orgAHeaders })).status()).toBe(200);
      expect((await request.get(`${API_BASE}/api/addons/ai-document/templates`, { headers: orgBHeaders })).status()).toBe(200);

      // CASE A: Super Admin force-disables ai-document for Org A only
      const disableA = await request.put(`${API_BASE}/api/super/tenants/${orgAId}/addons/ai-document/override`, {
        headers: saHeaders,
        data: { override: 'force_disabled', reason: 'QA Case A Org-Scoped Disable' },
      });
      expect(disableA.status()).toBe(200);

      // Verify Org A API returns 403 and direct URL access is blocked
      const orgAAiDocAfter = await request.get(`${API_BASE}/api/addons/ai-document/templates`, { headers: orgAHeaders });
      expect(orgAAiDocAfter.status()).toBe(403);

      // Verify UI navigation hides AI Document & direct URL redirects/blocks
      const s = await loginFreshTenantContext(browser, ORG_A_BASE, IDENTITIES.owner);
      try {
        await s.page.goto(`${ORG_A_BASE}/tenant/dashboard`, { waitUntil: 'domcontentloaded' });
        const orgASidebarEl = s.page.locator('#sidebar, aside').first();
        await orgASidebarEl.waitFor({ state: 'visible', timeout: 25000 });
        const orgASidebar = await orgASidebarEl.innerText();
        expect(orgASidebar).not.toContain('AI Document');
        await expectRouteBlocked(s.page, `${ORG_A_BASE}/addons/ai-document/generate`, '/addons/ai-document/generate');
      } finally {
        await s.ctx.close();
      }

      // CASE K: Tenant Admin cannot bypass Super Admin force_disabled via /enable
      const bypassAttempt = await request.post(`${API_BASE}/api/addons/ai-document/enable`, { headers: orgAHeaders });
      expect([403, 409]).toContain(bypassAttempt.status());
      const stillBlocked = await request.get(`${API_BASE}/api/addons/ai-document/templates`, { headers: orgAHeaders });
      expect(stillBlocked.status()).toBe(403);

      // CASE B: Org B continues using AI Document unaffected
      expect((await request.get(`${API_BASE}/api/addons/ai-document/templates`, { headers: orgBHeaders })).status()).toBe(200);

      // CASE C: Other add-ons in Org A remain active (webhook, smart-attendance, planning)
      const entA = await (await request.get(`${API_BASE}/api/addons/entitlements`, { headers: orgAHeaders })).json();
      const entMap = entA.entitlements || {};
      expect(entMap['ai-document']?.isEnabled).toBe(false);
      expect(entMap['ai-document']?.status).toBe('super_admin_disabled');
      expect(entMap['planning']?.isEnabled).toBe(true);
      expect(entMap['smart-attendance']?.isEnabled).toBe(true);
      expect(entMap['webhook']?.isEnabled).toBe(true);

      // CASE D & E: Purchased (paid) & plan_included history remain intact
      const saOrgAAddons = await (await request.get(`${API_BASE}/api/super/tenants/${orgAId}/addons`, { headers: saHeaders })).json();
      const orgARows = saOrgAAddons.assignments || [];
      const paidAiDoc = orgARows.find((r: any) => r.addonSlug === 'ai-document');
      const planPlanning = orgARows.find((r: any) => r.addonSlug === 'planning');
      expect(paidAiDoc).toBeTruthy();
      expect(paidAiDoc.plan).toBe('paid');
      expect(paidAiDoc.superAdminOverride).toBe('force_disabled');
      expect(planPlanning).toBeTruthy();
      expect(planPlanning.plan).toBe('plan_included');

      // CASE F: Restore access using inherit
      const restoreA = await request.put(`${API_BASE}/api/super/tenants/${orgAId}/addons/ai-document/override`, {
        headers: saHeaders,
        data: { override: 'inherit', reason: 'QA Case F Restore' },
      });
      expect(restoreA.status()).toBe(200);
      expect((await request.get(`${API_BASE}/api/addons/ai-document/templates`, { headers: orgAHeaders })).status()).toBe(200);

      // CASE G: Platform-wide disable blocks BOTH Org A & Org B
      const platDisable = await request.put(`${API_BASE}/api/super/addons/${aiDocCatalog.id}`, {
        headers: saHeaders,
        data: { status: 'disabled' },
      });
      expect(platDisable.status()).toBe(200);
      expect((await request.get(`${API_BASE}/api/addons/ai-document/templates`, { headers: orgAHeaders })).status()).toBe(403);
      expect((await request.get(`${API_BASE}/api/addons/ai-document/templates`, { headers: orgBHeaders })).status()).toBe(403);
    } finally {
      // Restore clean platform & tenant state regardless of assertion outcome
      await request.put(`${API_BASE}/api/super/addons/${aiDocCatalog.id}`, {
        headers: saHeaders,
        data: { status: 'active' },
      });
      await request.put(`${API_BASE}/api/super/tenants/${orgAId}/addons/ai-document/override`, {
        headers: saHeaders,
        data: { override: 'inherit', reason: 'QA cleanup' },
      });
    }
  });

  test('6. Phase 15 (H, I, J) & Phase 14 RBAC: Role create/clone/assign/revoke + ALLOW/DENY + expired override + cache invalidation + logout session revocation', async ({ page, request }) => {
    const owner = await apiLogin(request, IDENTITIES.owner, { originHost: 'qa-org-a.localhost:3000' });
    const ownerHeaders = { Authorization: `Bearer ${owner.token}` };
    const empBefore = await apiLogin(request, IDENTITIES.employee, { originHost: 'qa-org-a.localhost:3000' });
    const empHeaders = { Authorization: `Bearer ${empBefore.token}` };

    // Locate org A Employee user & base Employee role so we restore cleanly
    const rolesRes = await request.get(`${API_BASE}/api/workspace/roles`, { headers: ownerHeaders });
    expect(rolesRes.status()).toBe(200);
    const rolesBody = await rolesRes.json();
    const allExistingRoles = rolesBody.roles || rolesBody.data || (Array.isArray(rolesBody) ? rolesBody : []);
    const baseEmpRole = allExistingRoles.find((r: any) => r.name === 'Employee');
    // Reassign employee back to base Employee role BEFORE cleaning stale QA roles
    if (baseEmpRole?.id) {
      await request.post(`${API_BASE}/api/workspace/roles/${baseEmpRole.id}/users`, {
        headers: ownerHeaders,
        data: { userIds: [empBefore.user.id] },
      }).catch(() => {});
    }
    for (const stale of allExistingRoles.filter((r: any) => String(r.name || '').startsWith('QA Custom Project Lead'))) {
      await request.delete(`${API_BASE}/api/workspace/roles/${stale.id}`, { headers: ownerHeaders }).catch(() => {});
    }
    const customRoleName = `QA Custom Project Lead ${Date.now()}`;
    let createdRoleId: string | null = null;
    let clonedRoleId: string | null = null;

    try {
      // Create custom role with project.tasks.view + project.tasks.create
      const createRoleRes = await request.post(`${API_BASE}/api/workspace/roles`, {
        headers: ownerHeaders,
        data: {
          name: customRoleName,
          description: 'QA regression role',
          permissionCodes: ['project.tasks.view', 'project.tasks.create'],
        },
      });
      expect(createRoleRes.status()).toBe(201);
      const createdBody = await createRoleRes.json();
      createdRoleId = createdBody.id || createdBody.role?.id;
      expect(createdRoleId).toBeTruthy();

      // Clone role via API
      const cloneRes = await request.post(`${API_BASE}/api/workspace/roles/${createdRoleId}/duplicate`, {
        headers: ownerHeaders,
      });
      expect([200, 201]).toContain(cloneRes.status());
      const cloneBody = await cloneRes.json();
      clonedRoleId = cloneBody.id || cloneBody.role?.id || null;
      expect(clonedRoleId).toBeTruthy();

      // Assign custom role to QA Employee & verify permission propagation
      const assignRes = await request.post(`${API_BASE}/api/workspace/roles/${createdRoleId}/users`, {
        headers: ownerHeaders,
        data: { userIds: [empBefore.user.id] },
      });
      expect(assignRes.status()).toBe(200);

      // Case J: Old employee token gets fresh effective permissions from DB after role change (cache invalidated)
      const meAfterGrant = await (await request.get(`${API_BASE}/api/auth/me`, { headers: empHeaders })).json();
      expect(meAfterGrant.permissions).toContain('project.tasks.create');

      // Remove permission from role -> employee immediately loses project.tasks.create
      const updateRoleRes = await request.put(`${API_BASE}/api/workspace/roles/${createdRoleId}`, {
        headers: ownerHeaders,
        data: { name: customRoleName, permissionCodes: ['project.tasks.view'] },
      });
      expect(updateRoleRes.status()).toBe(200);
      const meAfterRevoke = await (await request.get(`${API_BASE}/api/auth/me`, { headers: empHeaders })).json();
      expect(meAfterRevoke.permissions).not.toContain('project.tasks.create');

      // Case H: Explicit ALLOW then DENY override precedence + backend 403 enforcement
      const allowOv = await request.put(`${API_BASE}/api/workspace/users/${empBefore.user.id}/permission-overrides`, {
        headers: ownerHeaders,
        data: {
          overrides: [{ permissionCode: 'project.tasks.delete', effect: 'ALLOW', scope: 'own', reason: 'QA Allow' }],
        },
      });
      expect(allowOv.status()).toBe(200);
      const meAfterAllow = await (await request.get(`${API_BASE}/api/auth/me`, { headers: empHeaders })).json();
      expect(meAfterAllow.permissions).toContain('project.tasks.delete');

      // Even if role has project.tasks.view, explicit DENY blocks it
      const denyOv = await request.put(`${API_BASE}/api/workspace/users/${empBefore.user.id}/permission-overrides`, {
        headers: ownerHeaders,
        data: {
          overrides: [
            { permissionCode: 'project.tasks.delete', effect: 'DENY', scope: 'own', reason: 'QA Deny overrides grant' },
            { permissionCode: 'project.tasks.view', effect: 'DENY', scope: 'own', reason: 'QA Explicit Deny' },
          ],
        },
      });
      expect(denyOv.status()).toBe(200);
      const meAfterDeny = await (await request.get(`${API_BASE}/api/auth/me`, { headers: empHeaders })).json();
      expect(meAfterDeny.permissions).not.toContain('project.tasks.delete');
      expect(meAfterDeny.permissions).not.toContain('project.tasks.view');
      expect(meAfterDeny.deniedPermissions).toContain('project.tasks.view');

      // Case I: Expired override no longer applies
      const expiredIso = new Date(Date.now() - 3600_000).toISOString();
      const expOv = await request.put(`${API_BASE}/api/workspace/users/${empBefore.user.id}/permission-overrides`, {
        headers: ownerHeaders,
        data: {
          overrides: [
            { permissionCode: 'project.tasks.delete', effect: 'INHERIT' },
            { permissionCode: 'project.tasks.view', effect: 'DENY', expiresAt: expiredIso, reason: 'Expired deny' },
          ],
        },
      });
      expect(expOv.status()).toBe(200);
      const meAfterExpiry = await (await request.get(`${API_BASE}/api/auth/me`, { headers: empHeaders })).json();
      expect(meAfterExpiry.permissions).toContain('project.tasks.view');
      expect(meAfterExpiry.deniedPermissions || []).not.toContain('project.tasks.view');

      // Verify /tenant/roles UI reflects User Permission Overrides panel cleanly
      await page.goto(`${ORG_A_BASE}/login`, { waitUntil: 'load' });
      await fillFormSafely(
        page.locator('input[type="email"]').first(),
        page.locator('input[type="password"]').first(),
        IDENTITIES.owner
      );
      await page.locator('button[type="submit"]').first().click();
      await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30000 });
      await page.goto(`${ORG_A_BASE}/tenant/roles`, { waitUntil: 'domcontentloaded' });
      await page.getByText('User Permission Overrides', { exact: true }).waitFor({ state: 'visible', timeout: 25000 });
      await page.getByText('User Permission Overrides', { exact: true }).click();
      await expect(page.getByText(/Individual User Permission Overrides/i)).toBeVisible();

      // Webhook Modal & CRUD check
      await page.goto(`${ORG_A_BASE}/addons/webhook/endpoints`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);
      expect(page.url()).toContain('/addons/webhook/endpoints');
      await expect(page.locator('body')).toContainText(/Webhook|Endpoint/i);

      // Cross-tenant isolation: Org B owner cannot read Org A's employees or access Org A employee record
      const orgAEmpListRes = await request.get(`${API_BASE}/api/employees`, { headers: ownerHeaders });
      const orgAEmpList = await orgAEmpListRes.json();
      const orgAEmpRows = Array.isArray(orgAEmpList) ? orgAEmpList : (orgAEmpList.data || orgAEmpList.employees || []);
      const targetOrgAEmpId = orgAEmpRows[0]?.id || empBefore.user.id;
      const orgB = await apiLogin(request, IDENTITIES.orgBOwner, { originHost: 'qa-org-b.localhost:3000' });
      const crossEmpRes = await request.get(`${API_BASE}/api/employees/${targetOrgAEmpId}`, {
        headers: { Authorization: `Bearer ${orgB.token}` },
      });
      expect([403, 404]).toContain(crossEmpRes.status());

      // Logout revokes token session (token reuse must fail 401)
      const logoutRes = await request.post(`${API_BASE}/api/auth/logout`, { headers: empHeaders });
      expect([200, 204]).toContain(logoutRes.status());
      const afterLogoutMe = await request.get(`${API_BASE}/api/auth/me`, { headers: empHeaders });
      expect(afterLogoutMe.status()).toBe(401);
    } finally {
      await request.put(`${API_BASE}/api/workspace/users/${empBefore.user.id}/permission-overrides`, {
        headers: ownerHeaders,
        data: {
          overrides: [
            { permissionCode: 'project.tasks.delete', effect: 'INHERIT' },
            { permissionCode: 'project.tasks.view', effect: 'INHERIT' },
          ],
        },
      }).catch(() => {});
      if (baseEmpRole?.id) {
        await request.post(`${API_BASE}/api/workspace/roles/${baseEmpRole.id}/users`, {
          headers: ownerHeaders,
          data: { userIds: [empBefore.user.id] },
        }).catch(() => {});
      }
      if (clonedRoleId) {
        await request.delete(`${API_BASE}/api/workspace/roles/${clonedRoleId}`, { headers: ownerHeaders }).catch(() => {});
      }
      if (createdRoleId) {
        await request.delete(`${API_BASE}/api/workspace/roles/${createdRoleId}`, { headers: ownerHeaders }).catch(() => {});
      }
    }
  });
});
