import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildChallengeProofHeaders,
  buildStaticMobileAttestationHeaders,
  hmacSha256Hex,
  resolveTurnstileActionForPath,
  sha256Hex,
} from '../utils/mobile-attestation.ts';
import {
  isStrongPassword,
  STRONG_PASSWORD_MESSAGE,
  STRONG_PASSWORD_REGEX,
} from '../utils/password-policy.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function readMobileFile(relPath) {
  return fs.readFileSync(path.join(MOBILE_ROOT, relPath), 'utf8');
}

test('P0-AUTH-003: Mobile OAuth uses masterhrms://auth/login, exchanges ?code= via /exchange-handoff, handles 2FA, guards Super Admin, and fixes phone biometric email', () => {
  const loginSrc = readMobileFile('app/auth/login.tsx');
  const hrmsApiSrc = readMobileFile('services/hrms-api.ts');

  assert.ok(hrmsApiSrc.includes('/api/v1/auth/exchange-handoff'), 'hrms-api must implement exchangeHandoff');
  assert.ok(hrmsApiSrc.includes("client: 'mobile'"), 'exchangeHandoff must pass client: mobile');

  assert.ok(loginSrc.includes("'masterhrms://auth/login'"), 'native OAuth must use masterhrms://auth/login redirectUri');
  assert.ok(loginSrc.includes('client=mobile'), 'native OAuth start URL must pass client=mobile');
  assert.ok(loginSrc.includes('hrmsApi.exchangeHandoff'), 'OAuth completion must exchange ?code= via exchangeHandoff');
  assert.ok(loginSrc.includes('exchanged.requires2FA && exchanged.mfaToken'), 'OAuth handoff must route to /auth/otp when 2FA is required');
  assert.ok(loginSrc.includes('parsed.searchParams.get(\'token\')'), 'legacy ?token= fallback must remain supported');
  assert.ok(loginSrc.includes('completeOAuthHandoffOrToken'), 'native WebBrowser and URL callback must share Super Admin + session handoff logic');
  assert.ok(loginSrc.includes('isSuperAdminUser(mappedUser)'), 'OAuth completion must block Super Admin accounts on mobile');
  assert.ok(loginSrc.includes('refreshToken,'), 'OAuth completion must persist refreshToken in setSession');
  assert.ok(loginSrc.includes('sessionId,'), 'OAuth completion must persist sessionId in setSession');

  // Phone login must store resolved user email in biometric vault (never blank `email.trim()`)
  assert.ok(
    loginSrc.includes('const biometricEmail = (mappedUser.email || resolvedUserEmail || email).trim()'),
    'biometric credential storage must use resolved user email for phone login'
  );
});

test('P0-AUTH-004: Pure-JS SHA-256 & HMAC-SHA256 attestation helpers match Node crypto byte-for-byte and wire into api.ts', () => {
  const sampleMsg = '1735584000000:/api/v1/auth/login';
  const sampleKey = 'mobile-attestation-test-secret-2026';

  assert.equal(
    sha256Hex(sampleMsg),
    crypto.createHash('sha256').update(sampleMsg).digest('hex')
  );
  assert.equal(
    hmacSha256Hex(sampleKey, sampleMsg),
    crypto.createHmac('sha256', sampleKey).update(sampleMsg).digest('hex')
  );

  // Test long key (> 64 bytes) HMAC path
  const longKey = 'k'.repeat(96);
  assert.equal(
    hmacSha256Hex(longKey, sampleMsg),
    crypto.createHmac('sha256', longKey).update(sampleMsg).digest('hex')
  );

  assert.equal(resolveTurnstileActionForPath('/api/v1/auth/login'), 'login');
  assert.equal(resolveTurnstileActionForPath('/api/v1/auth/forgot-password'), 'forgot_password');
  assert.equal(resolveTurnstileActionForPath('/api/v1/auth/verify-reset-otp'), 'verify_reset_otp');
  assert.equal(resolveTurnstileActionForPath('/api/v1/auth/resend-verification'), 'resend_verification');
  assert.equal(resolveTurnstileActionForPath('/api/v1/me/dashboard'), null);

  const staticHdrs = buildStaticMobileAttestationHeaders(sampleKey, '/api/v1/auth/login', 1735584000000);
  assert.equal(
    staticHdrs['x-mobile-attestation'],
    crypto.createHmac('sha256', sampleKey).update('1735584000000:/api/v1/auth/login').digest('hex')
  );
  assert.equal(staticHdrs['x-mobile-attestation-ts'], '1735584000000');

  const chalHdrs = buildChallengeProofHeaders('tok.jwt.val', 'chal123', 'login', 1735584000000);
  assert.equal(chalHdrs['x-mobile-attestation-token'], 'tok.jwt.val');
  assert.equal(
    chalHdrs['x-mobile-attestation-proof'],
    crypto.createHash('sha256').update('chal123:login:1735584000000').digest('hex')
  );

  const apiSrc = readMobileFile('services/api.ts');
  assert.ok(apiSrc.includes('EXPO_PUBLIC_MOBILE_ATTESTATION_KEY'));
  assert.ok(apiSrc.includes('/api/v1/auth/mobile-attestation/challenge'));
  assert.ok(apiSrc.includes('resolveMobileAttestationHeaders'));
});

test('P2-AUTH-014 & P3-AUTH-016: Strong password policy enforced on mobile forgot-password & change-password, plus OTP autofill on two-factor-auth', () => {
  assert.equal(isStrongPassword('short1A!'), true);
  assert.equal(isStrongPassword('alllowercase1!'), false);
  assert.equal(isStrongPassword('ALLUPPERCASE1!'), false);
  assert.equal(isStrongPassword('NoNumbersHere!'), false);
  assert.equal(isStrongPassword('NoSpecialChar1'), false);
  assert.equal(isStrongPassword('1234567'), false);
  assert.equal(STRONG_PASSWORD_REGEX.test('MasterHRMS#2026'), true);
  assert.ok(STRONG_PASSWORD_MESSAGE.includes('uppercase'));

  const forgotSrc = readMobileFile('app/auth/forgot-password.tsx');
  assert.ok(forgotSrc.includes('isStrongPassword(newPassword)'));
  assert.ok(forgotSrc.includes('onBlur={() => setEmail((prev) => prev.trim())}'));

  const changePwdSrc = readMobileFile('app/sheets/change-password.tsx');
  assert.ok(changePwdSrc.includes('isStrongPassword(newPassword)'));
  assert.equal(changePwdSrc.includes('!currentPassword.trim()'), false, 'must preserve spaces in current password');

  const twoFaSrc = readMobileFile('app/sheets/two-factor-auth.tsx');
  assert.ok(twoFaSrc.includes('textContentType="oneTimeCode"'), 'TOTP confirm & regen inputs must support iOS oneTimeCode autofill');
  assert.ok(twoFaSrc.includes('autoComplete="one-time-code"'), 'TOTP confirm & regen inputs must support Android one-time-code autofill');
});
