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

test('Wave FS-3: Zero raw <TextInput> across all upgraded Profile, Tax, Claim, Ticket & Settings screens', () => {
  const targets = [
    'app/sheets/my-profile.tsx',
    'app/sheets/change-password.tsx',
    'app/sheets/submit-claim.tsx',
    'app/sheets/create-ticket.tsx',
    'app/apps/ticket-detail.tsx',
    'components/ess/finance-panels.tsx',
    'app/(tabs)/profile/index.tsx',
    'components/ess/payroll-expense-widgets.tsx',
    'components/settings/settings-bottom-sheets.tsx',
  ];

  for (const rel of targets) {
    const src = readMobileFile(rel);
    assert.equal(
      /<TextInput\b/.test(src),
      false,
      `${rel} must use AppInput v2 instead of raw <TextInput>`
    );
  }
});

test('Wave FS-3: My Profile wires biometric-gated eye unmask with 30s auto-relock & IFSC validation', () => {
  const src = readMobileFile('app/sheets/my-profile.tsx');
  assert.ok(src.includes('promptBiometricUnlock'), 'my-profile must invoke promptBiometricUnlock');
  assert.ok(src.includes('revealSensitiveProfile'), 'my-profile must call audited revealSensitiveProfile API');
  assert.ok(src.includes('revealSecondsLeft'), 'my-profile must display 30s auto-relock countdown');
  assert.ok(src.includes('IFSC_REGEX'), 'my-profile must validate Indian IFSC format');
});

test('Wave FS-3: Indian Tax Wizard, Expense Donut/NEFT Stepper & Document Preview Viewer stay India-first', () => {
  const widgetsSrc = readMobileFile('components/ess/payroll-expense-widgets.tsx');
  assert.ok(widgetsSrc.includes('IndianTaxDeclarationWizard'));
  assert.ok(widgetsSrc.includes('ExpenseDonutAndPayoutCard'));
  assert.ok(widgetsSrc.includes('ExpenseClaimDetailModal'));
  assert.ok(widgetsSrc.includes('DocumentPreviewModal'));
  assert.ok(widgetsSrc.includes('ApprovalStepper'), 'must render ApprovalStepper for Tax & NEFT payout');
  assert.ok(widgetsSrc.includes('NEFT / IMPS'), 'payout stepper must reflect Indian NEFT/IMPS rails');
  assert.equal(/\b(401\(k\)|W-2|FICA|Roth IRA)\b/i.test(widgetsSrc), false, 'no US payroll jargon allowed');

  const financeSrc = readMobileFile('components/ess/finance-panels.tsx');
  assert.ok(financeSrc.includes('IndianTaxDeclarationWizard'));
  assert.ok(financeSrc.includes('ExpenseDonutAndPayoutCard'));
  assert.ok(financeSrc.includes('ExpenseClaimDetailModal'));

  const wsSrc = readMobileFile('components/ess/workspace-panels.tsx');
  assert.ok(wsSrc.includes('DocumentPreviewModal'));
});

test('Wave FS-3: Ticket Create & Detail support cascading taxonomy, 3-tab switcher & SLA stepper', () => {
  const createSrc = readMobileFile('app/sheets/create-ticket.tsx');
  assert.ok(createSrc.includes('getHelpdeskTaxonomy'));
  assert.ok(createSrc.includes('Sub-Category'));
  assert.ok(createSrc.includes('maxLength={500}'));
  assert.ok(createSrc.includes('AnimatedMobileFileUpload'));

  const detailSrc = readMobileFile('app/apps/ticket-detail.tsx');
  assert.ok(detailSrc.includes("type DetailTab = 'conversation' | 'details' | 'attachments'"));
  assert.ok(detailSrc.includes('ApprovalStepper'));
  assert.ok(detailSrc.includes('MorphSegmentedControl'));
});

test('Wave FS-3: Settings Hub has Searchable Settings + all 9 Settings Bottom Sheets', () => {
  const sheetsSrc = readMobileFile('components/settings/settings-bottom-sheets.tsx');
  const expectedSheets = [
    "'language'",
    "'appearance'",
    "'datetime'",
    "'accessibility'",
    "'cache'",
    "'logout'",
    "'delete_account'",
    "'about'",
    "'confirm'",
  ];
  for (const kind of expectedSheets) {
    assert.ok(sheetsSrc.includes(kind), `settings-bottom-sheets must implement ${kind} sheet`);
  }
  assert.ok(sheetsSrc.includes('MOBILE_LANGUAGE_REGISTRY'), 'language sheet must use MOBILE_LANGUAGE_REGISTRY');
  assert.ok(sheetsSrc.includes('DPDP'), 'delete_account sheet must preserve Indian statutory / DPDP safeguard');

  const profileTabSrc = readMobileFile('app/(tabs)/profile/index.tsx');
  assert.ok(profileTabSrc.includes('profile-settings-search'), 'Settings tab must include live search bar');
  assert.ok(profileTabSrc.includes('SettingsBottomSheetHost'), 'Settings tab must mount SettingsBottomSheetHost');
});
