import { test, expect, type Page } from 'playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const WEB_BASE = process.env.STARLOOM_WEB_URL || 'http://localhost:3000';
const MOBILE_BASE = process.env.STARLOOM_MOBILE_URL || 'http://localhost:8081';
const SCREENSHOT_DIR = path.resolve(
  '/Users/apple/.gemini/antigravity/brain/b2d91ea3-6cc4-4a02-99e7-39a9e354fea1/scratch/playwright-screenshots',
);

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

// Minimal valid JWT structure (header.payload.sig) with admin/hr roles so extractRolesFromToken works cleanly
const MOCK_JWT_HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
const MOCK_JWT_PAYLOAD = Buffer.from(
  JSON.stringify({
    sub: 'emp-qa-001',
    userId: 'emp-qa-001',
    email: 'alex.morgan@masterhrms.com',
    tenantId: 'tenant-qa-001',
    roles: ['ADMIN', 'HR_ADMIN', 'EMPLOYEE'],
    exp: Math.floor(Date.now() / 1000) + 86400,
  }),
).toString('base64url');
const MOCK_JWT = `${MOCK_JWT_HEADER}.${MOCK_JWT_PAYLOAD}.signature`;

const MOCK_PROFILE_DATA = {
  id: 'emp-qa-001',
  userId: 'emp-qa-001',
  tenant_id: 'tenant-qa-001',
  tenantId: 'tenant-qa-001',
  full_name: 'Alex Morgan',
  fullName: 'Alex Morgan',
  email: 'alex.morgan@masterhrms.com',
  avatar_url: null,
  profile: {
    fullName: 'Alex Morgan',
    avatarUrl: null,
    tenantId: 'tenant-qa-001',
    tenant: {
      id: 'tenant-qa-001',
      name: 'Master HRMS QA Org',
      slug: 'masterhrms-qa',
      timezone: 'Asia/Kolkata',
      primaryColor: '#0D6EFD',
    },
  },
  tenant: {
    id: 'tenant-qa-001',
    name: 'Master HRMS QA Org',
    slug: 'masterhrms-qa',
    timezone: 'Asia/Kolkata',
    primaryColor: '#0D6EFD',
  },
  roles: ['ADMIN', 'HR_ADMIN', 'EMPLOYEE'],
  workspaceRole: { id: 'role-admin', name: 'Workspace Admin', isActive: true, isSystem: true },
  permissions: ['*'],
  enabledModules: [
    'HRMS', 'HR', 'PAYROLL', 'ATTENDANCE', 'LEAVE', 'DOCUMENTS', 'FILES', 'AI', 'OCR', 'TALLY',
    'PROJECTS', 'CRM', 'POS', 'FINANCE', 'ACCOUNTING', 'CHAT', 'RECRUITMENT', 'PERFORMANCE',
    'TRAINING', 'ASSETS', 'EXPENSES', 'HELPDESK', 'SETTINGS',
  ],
  coreModules: [
    { key: 'hrms', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'crm', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'projects', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'commerce', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'finance', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
    { key: 'support', entitled: true, isEnabled: true, effectiveEnabled: true, globallyAvailable: true },
  ],
  activeAddons: ['ai-ocr', 'tally-importer', 'projects', 'chat', 'biometric'],
  allowedDashboards: ['ADMIN', 'HR', 'EMPLOYEE'],
  twoFactorEnabled: false,
  subscription: { status: 'ACTIVE', planName: 'Enterprise' },
};

const MOCK_PROFILE_RESPONSE = {
  success: true,
  ...MOCK_PROFILE_DATA,
  data: MOCK_PROFILE_DATA,
};

function attachErrorCollectors(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const hydrationErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });
  page.on('console', (msg) => {
    const text = msg.text();
    if (/hydrat|did not match|text content does not match/i.test(text)) {
      hydrationErrors.push(text);
    }
    if (msg.type() === 'error') {
      // Ignore expected network errors from unbacked optional polling/telemetry when testing offline
      if (/Failed to fetch|ERR_CONNECTION_REFUSED|net::ERR|404 \(Not Found\)/i.test(text)) return;
      consoleErrors.push(text);
    }
  });

  return { pageErrors, consoleErrors, hydrationErrors };
}

async function setupCmsAuthMock(page: Page) {
  await page.addInitScript((token: string) => {
    localStorage.setItem('hrms_auth_token', token);
    localStorage.setItem('auth_token', token);
    localStorage.setItem('token', token);
  }, MOCK_JWT);

  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/subdomain-check')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ reachable: false }),
      });
    }
    if (url.includes('/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_PROFILE_RESPONSE),
      });
    }
    if (url.includes('/app-config') || url.includes('/branding') || url.includes('/tenant/branding')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            companyName: 'Master HRMS QA Org',
            primaryColor: '#0D6EFD',
            subscriptionStatus: 'ACTIVE',
          },
        }),
      });
    }
    if (url.includes('/subscription') || url.includes('/entitlements') || url.includes('/core-modules')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            status: 'ACTIVE',
            planName: 'Enterprise',
            isActive: true,
            modules: MOCK_PROFILE_RESPONSE.data.coreModules,
          },
        }),
      });
    }
    if (url.includes('/notifications') || url.includes('/broadcast')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [], items: [], unreadCount: 0 }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [], items: [], total: 0 }),
    });
  });
}

test.describe('Website (CMS) — Starloom Animated Upload, OTP & Password Strength', () => {
  test('1. /password-strength Vault — weak warning, Suggest Strong scramble, padlock close, green liquid', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachErrorCollectors(page);
    await page.goto(`${WEB_BASE}/password-strength`, { waitUntil: 'networkidle' });

    const vault = page.locator('[data-starloom-password="vault"]');
    await expect(vault).toBeVisible();

    const pwInput = vault.locator('input[autocomplete="new-password"]');
    await expect(pwInput).toBeVisible();

    // Type a common weak password
    await pwInput.fill('hello123');
    await expect(vault.getByText(/leaked passwords|common/i)).toBeVisible();

    // Click "Suggest strong" and verify scramble settles on strong password
    await vault.getByRole('button', { name: /suggest strong/i }).click();
    await expect(vault.getByText('Strong', { exact: true }).first()).toBeVisible({ timeout: 5000 });

    const metRules = vault.locator('[data-met="true"]');
    await expect(metRules).toHaveCount(4);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'web-password-strength-vault.png'), fullPage: true });

    // Submit the vault password
    await vault.getByRole('button', { name: /lock & save password/i }).click();
    await expect(vault.getByText(/vault secured|password secured/i).first()).toBeVisible({ timeout: 5000 });

    expect(hydrationErrors, 'Zero hydration warnings').toEqual([]);
    expect(pageErrors, 'Zero uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });

  test('2. Public Auth Pages (/register, /verify-email, /verify-2fa) render Starloom OTP & Password Strength', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachErrorCollectors(page);

    // /register — Starloom Password Strength
    await page.goto(`${WEB_BASE}/register`, { waitUntil: 'domcontentloaded' });
    const regPw = page.locator('[data-starloom-password]').first();
    await expect(regPw).toBeVisible({ timeout: 15000 });
    await expect(regPw.locator('input[autocomplete="new-password"]')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'web-register-password.png') });

    // /verify-email — Starloom 3D Shield OTP
    await page.goto(`${WEB_BASE}/verify-email?email=alex%40masterhrms.com`, { waitUntil: 'domcontentloaded' });
    const emailOtp = page.locator('[data-starloom-otp]').first();
    await expect(emailOtp).toBeVisible({ timeout: 15000 });
    const otpInput = emailOtp.locator('input[autocomplete="one-time-code"]');
    await expect(otpInput).toBeVisible();
    await expect(otpInput).toHaveAttribute('inputmode', 'numeric');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'web-verify-email-otp.png') });

    // /verify-2fa — Starloom 3D Shield OTP (with mocked sessionStorage MFA session)
    await page.evaluate(() => {
      sessionStorage.setItem('mfa_temp_token', 'qa-demo-token');
      sessionStorage.setItem('mfa_masked_email', 'a***@masterhrms.com');
      sessionStorage.setItem('mfa_method', 'EMAIL_OTP');
    });
    await page.goto(`${WEB_BASE}/verify-2fa`, { waitUntil: 'domcontentloaded' });
    const mfaOtp = page.locator('[data-starloom-otp]').first();
    await expect(mfaOtp).toBeVisible({ timeout: 15000 });
    await expect(mfaOtp.locator('input[autocomplete="one-time-code"]')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'web-verify-2fa-otp.png') });

    expect(hydrationErrors, 'Zero hydration warnings').toEqual([]);
    expect(pageErrors, 'Zero uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });

  test('3. /form-elements Root Showcase — Interactive File Upload Cloud, 3D Shield OTP (error + verified), and Password Strength', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachErrorCollectors(page);
    await setupCmsAuthMock(page);
    await page.goto(`${WEB_BASE}/form-elements`, { waitUntil: 'domcontentloaded' });

    // A) Animated Cloud File Upload
    const uploadWidget = page.locator('[data-starloom-upload]').first();
    await uploadWidget.scrollIntoViewIfNeeded();
    await expect(uploadWidget).toBeVisible();
    await expect(uploadWidget.locator('svg').first()).toBeVisible();

    const fileInput = page.getByTestId('showcase-file-upload-input');
    await fileInput.setInputFiles({
      name: 'employee-handbook-2026.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'),
    });

    await expect(uploadWidget.getByText('employee-handbook-2026.pdf')).toBeVisible({ timeout: 5000 });
    // Wait for upload conveyor + completion animation
    await expect(uploadWidget.getByText(/uploaded|complete|done/i).first()).toBeVisible({ timeout: 10000 });

    // B) Animated 3D Shield OTP — test failure shake then verified celebration
    const otpWidget = page.locator('[data-starloom-otp]').first();
    await otpWidget.scrollIntoViewIfNeeded();
    await expect(otpWidget).toBeVisible();
    const showcaseOtpInput = page.getByTestId('showcase-otp-input');

    // Wrong code -> red error feedback
    await showcaseOtpInput.fill('999999');
    await otpWidget.getByRole('button', { name: /verify identity/i }).click();
    await expect(otpWidget.getByText(/incorrect code/i).first()).toBeVisible({ timeout: 6000 });

    // Correct code 123456 -> green verified celebration
    await page.waitForTimeout(900);
    await showcaseOtpInput.fill('123456');
    await otpWidget.getByRole('button', { name: /verify identity/i }).click();
    await expect(otpWidget.getByText(/identity verified|code accepted/i).first()).toBeVisible({ timeout: 6000 });

    // C) Inline Password Strength Field
    const inlinePwInput = page.getByTestId('showcase-inline-password-input');
    await inlinePwInput.scrollIntoViewIfNeeded();
    await expect(inlinePwInput).toBeVisible();
    const inlineContainer = inlinePwInput.locator('xpath=ancestor::*[@data-starloom-password][1]');
    await inlineContainer.getByRole('button', { name: /suggest strong/i }).click();
    await expect(inlineContainer.getByText('Strong', { exact: true })).toBeVisible({ timeout: 5000 });

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'web-form-elements-showcase.png'), fullPage: true });

    expect(hydrationErrors, 'Zero hydration warnings').toEqual([]);
    expect(pageErrors, 'Zero uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });

  test('4. Workspace Upload Modules (/ai-ocr, /tally-importer, /hr/employees/import, /hr/employees/new, /profile) all use Starloom Cloud Upload', async ({ page }) => {
    const { pageErrors, consoleErrors, hydrationErrors } = attachErrorCollectors(page);
    await setupCmsAuthMock(page);

    const routesToCheck = [
      { path: '/ai-ocr', expectPassword: false, shot: 'web-module-ai-ocr.png' },
      { path: '/tally-importer', expectPassword: false, shot: 'web-module-tally-importer.png' },
      { path: '/hr/employees/import', expectPassword: false, shot: 'web-module-employee-import.png' },
      { path: '/hr/employees/new', expectPassword: true, shot: 'web-module-employee-new.png' },
      { path: '/profile', expectPassword: false, shot: 'web-module-profile.png' },
    ];

    for (const r of routesToCheck) {
      await page.goto(`${WEB_BASE}${r.path}`, { waitUntil: 'domcontentloaded' });
      const uploadBox = page.locator('[data-starloom-upload]').first();
      await expect(uploadBox, `${r.path} should render AnimatedFileUpload`).toBeVisible({ timeout: 15000 });
      await expect(uploadBox.locator('svg').first(), `${r.path} should render 3D Cloud SVG`).toBeVisible();

      if (r.expectPassword) {
        const pwBox = page.locator('[data-starloom-password]').first();
        await expect(pwBox, `${r.path} should render PasswordStrengthField`).toBeVisible();
      }
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, r.shot) });
    }

    expect(hydrationErrors, 'Zero hydration warnings').toEqual([]);
    expect(pageErrors, 'Zero uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });
});

test.describe('Mobile App (Expo Web 390x844) — Starloom Reanimated Upload, OTP & Password Strength', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  async function setupMobileAuthMock(page: Page) {
    await page.addInitScript((token: string) => {
      localStorage.setItem('mhrms_onboarding_v2_done', 'true');
      localStorage.setItem('mhrms_permissions_v1_done', 'true');
      localStorage.setItem('mhrms_has_logged_in_before', 'true');
      localStorage.setItem('mhrms_auth_token', token);
      localStorage.setItem(
        'mhrms_user_profile',
        JSON.stringify({
          id: 'emp-qa-001',
          email: 'alex.morgan@masterhrms.com',
          fullName: 'Alex Morgan',
          employeeCode: 'EMP001',
          designation: 'Product Engineer',
          department: 'Engineering',
          managerName: 'Jordan Lee',
          phone: '+91 9876543210',
          tenantId: 'tenant-qa-001',
          roles: ['EMPLOYEE', 'HR_ADMIN'],
          permissions: ['*'],
          enabledModules: ['HRMS', 'LEAVE', 'EXPENSES', 'DOCUMENTS', 'CHAT'],
          authContextHydrated: true,
        }),
      );
      localStorage.setItem(
        'mhrms_tenant_info',
        JSON.stringify({
          resolved: true,
          id: 'tenant-qa-001',
          name: 'Master HRMS QA Org',
          slug: 'masterhrms-qa',
          primaryColor: '#0D6EFD',
          timezone: 'Asia/Kolkata',
        }),
      );
    }, MOCK_JWT);

    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      if (url.includes('/auth/forgot-password')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, message: 'OTP sent to your email.' }),
        });
      }
      if (url.includes('/auth/verify-reset-otp')) {
        const postBody = route.request().postDataJSON?.() || {};
        if (postBody.code === '123456') {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ success: true, verified: true }),
          });
        }
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, message: 'Invalid verification code' }),
        });
      }
      if (url.includes('/auth/reset-password')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, message: 'Password updated successfully.' }),
        });
      }
      if (url.includes('/auth/change-password/request-otp')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, message: 'Verification code sent.' }),
        });
      }
      if (url.includes('/subdomain-check')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ reachable: false }),
      });
    }
    if (url.includes('/auth/me')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(MOCK_PROFILE_RESPONSE),
        });
      }
      if (url.includes('/leave/catalog') || url.includes('/leave/types') || url.includes('/leave-types')) {
        const leaveTypes = [
          { id: 'lt-1', leaveTypeId: 'lt-1', name: 'Casual Leave', code: 'CL', balance: 8, remaining: 8, requiresDocument: false },
          { id: 'lt-2', leaveTypeId: 'lt-2', name: 'Sick Leave', code: 'SL', balance: 6, remaining: 6, requiresDocument: true },
        ];
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            leaveTypes,
            types: leaveTypes,
            data: { leaveTypes, types: leaveTypes },
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });
  }

  test('5. Mobile /auth/otp renders Starloom 3D Shield + 6 recessed glass OTP slots', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorCollectors(page);
    await setupMobileAuthMock(page);
    await page.goto(`${MOBILE_BASE}/auth/otp`, { waitUntil: 'networkidle' });

    await expect(page.getByText(/verification code/i).first()).toBeVisible({ timeout: 20000 });
    await expect(page.locator('svg').first()).toBeVisible();

    const otpInput = page.locator('input').first();
    await expect(otpInput).toBeVisible();
    await otpInput.fill('482910');
    await expect(page.getByText('4', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('0', { exact: true }).first()).toBeVisible();

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-auth-otp.png') });
    expect(pageErrors, 'Zero uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });

  test('6. Mobile /auth/forgot-password — Complete 3-step Email -> 3D Shield OTP -> Password Strength Vault flow', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorCollectors(page);
    await setupMobileAuthMock(page);
    await page.goto(`${MOBILE_BASE}/auth/forgot-password`, { waitUntil: 'networkidle' });

    // Step 1: Email
    const emailInput = page.locator('input[type="email"], input[inputmode="email"], input').first();
    await expect(emailInput).toBeVisible({ timeout: 20000 });
    await emailInput.fill('alex.morgan@masterhrms.com');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-forgot-step1-email.png') });

    await page.getByText(/send verification code|send code|continue/i).first().click();

    // Step 2: 3D Shield OTP
    await expect(page.getByText(/check your email/i).first()).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-forgot-step2-otp.png') });

    const otpInput = page.getByRole('textbox', { name: /6-digit verification code/i });
    await expect(otpInput).toBeVisible({ timeout: 5000 });
    await otpInput.fill('123456');
    await page.getByText('Verify code', { exact: true }).click();

    // Step 3: Password Strength Vault (Lock + FluidTube + Suggest strong)
    await expect(page.getByText(/suggest strong/i).first()).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-forgot-step3-password-empty.png') });

    // Tap "Suggest strong"
    await page.getByText(/suggest strong/i).first().click();
    await expect(page.getByText('Strong', { exact: true }).first()).toBeVisible({ timeout: 6000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-forgot-step3-password-strong.png') });

    expect(pageErrors, 'Zero uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });

  test('7. Mobile Upload & Change Password Sheets (/sheets/apply-leave, /sheets/submit-claim, /sheets/bug-report, /sheets/change-password)', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorCollectors(page);
    await setupMobileAuthMock(page);

    // Apply Leave sheet — Starloom Cloud File Upload
    await page.goto(`${MOBILE_BASE}/sheets/apply-leave`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/supporting document/i).first()).toBeVisible({ timeout: 20000 });
    await expect(page.locator('svg').first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-sheet-apply-leave.png') });

    // Submit Claim sheet — Starloom Cloud File Upload
    await page.goto(`${MOBILE_BASE}/sheets/submit-claim`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/receipt proof/i).first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-sheet-submit-claim.png') });

    // Bug Report sheet — Starloom Cloud File Upload
    await page.goto(`${MOBILE_BASE}/sheets/bug-report`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/attach screenshot/i).first()).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-sheet-bug-report.png') });

    // Change Password sheet -> enter current password -> Step 2 shows BOTH AnimatedMobileOtp & AnimatedMobilePasswordStrength
    await page.goto(`${MOBILE_BASE}/sheets/change-password`, { waitUntil: 'networkidle' });
    const currentPwInput = page.locator('input').first();
    await expect(currentPwInput).toBeVisible({ timeout: 15000 });
    await currentPwInput.fill('CurrentPass!2026');
    await page.getByText(/send email confirmation otp|send otp/i).first().click();

    await expect(page.getByText(/suggest strong/i).first()).toBeVisible({ timeout: 10000 });
    await page.getByText(/suggest strong/i).first().click();
    await expect(page.getByText('Strong', { exact: true }).first()).toBeVisible({ timeout: 6000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-sheet-change-password.png') });

    expect(pageErrors, 'Zero uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Zero console errors').toEqual([]);
  });
});
