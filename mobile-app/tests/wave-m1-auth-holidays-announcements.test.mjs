import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('Wave M-1 auth/login.tsx migrates all inputs to AppInput v2 and supports Email + Mobile (+91) sign-in', () => {
  const loginSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/auth/login.tsx'), 'utf8');
  assert.equal(/<TextInput\b/.test(loginSrc), false, 'login.tsx must have 0 raw <TextInput> tags');
  assert.equal(loginSrc.includes('AppInput'), true);
  assert.equal(loginSrc.includes('COUNTRY_DIAL_CODES'), true);
  assert.equal(loginSrc.includes('testID="login-phone-input"'), true);
  assert.equal(loginSrc.includes('testID="login-email-input"'), true);
  assert.equal(loginSrc.includes('mode: credentialMode'), true);
});

test('Wave M-1 biometric-unlock.tsx supports Fingerprint / Face ID RadioCardGroup setup mode', () => {
  const bioSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/auth/biometric-unlock.tsx'), 'utf8');
  assert.equal(bioSrc.includes('RadioCardGroup'), true);
  assert.equal(bioSrc.includes("mode === 'setup'"), true);
  assert.equal(bioSrc.includes('biometric-method-group'), true);
  assert.equal(bioSrc.includes('Enable Biometric Login'), true);
});

test('Wave M-1 hr-announcement.tsx uses AppInput v2 with counters and zero raw TextInput', () => {
  const annSheetSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/sheets/hr-announcement.tsx'), 'utf8');
  assert.equal(annSheetSrc.includes('<TextInput'), false);
  assert.equal(annSheetSrc.includes('AppInput'), true);
  assert.equal(annSheetSrc.includes('showCounter'), true);
  assert.equal(annSheetSrc.includes('showSuccessToast'), true);
});

test('Wave M-1 Announcements Detail & Illustrated Holidays 2026 wire live backend APIs cleanly', () => {
  const panelSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'components/ess/people-holidays-announcements.tsx'),
    'utf8'
  );
  assert.equal(panelSrc.includes('getOrgAnnouncementDetail'), true);
  assert.equal(panelSrc.includes('recordAnnouncementView'), true);
  assert.equal(panelSrc.includes('acknowledgeAnnouncement'), true);
  assert.equal(panelSrc.includes('getOrgHolidaysWithMeta'), true);
  assert.equal(panelSrc.includes('monthCounts'), true);
  assert.equal(panelSrc.includes('upcomingEvents'), true);
  assert.equal(panelSrc.includes('FilterChipBar'), true);

  const apiSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'services/hrms-api.ts'), 'utf8');
  assert.equal(apiSrc.includes('getNotificationDetail'), true);
  assert.equal(apiSrc.includes('getOrgHolidaysWithMeta'), true);
  assert.equal(apiSrc.includes('recordAnnouncementView'), true);
});
