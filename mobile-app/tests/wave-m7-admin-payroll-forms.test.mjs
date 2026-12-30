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

test('Wave FS-7: Zero raw <TextInput> across all 13 swept Admin, ESS, Pay, CRM, POS, HR Payroll & Calendar screens', () => {
  const files = [
    'app/sheets/add-employee.tsx',
    'app/sheets/company-setup.tsx',
    'components/ess/ess-parity-panels.tsx',
    'components/ess/workforce-panels.tsx',
    'components/ess/workspace-panels.tsx',
    'app/(tabs)/pay/index.tsx',
    'app/sheets/create-lead.tsx',
    'app/sheets/create-order.tsx',
    'app/hr/payroll/contractors.tsx',
    'app/hr/payroll/off-cycle.tsx',
    'app/hr/payroll/shift-rules.tsx',
    'app/hr/payroll/treasury.tsx',
    'app/sheets/calendar-event-form.tsx',
  ];

  for (const rel of files) {
    const src = readMobileFile(rel);
    assert.equal(
      /<TextInput\b/.test(src),
      false,
      `${rel} must use AppInput v2 instead of raw <TextInput>`
    );
    assert.ok(
      /<AppInput\b/.test(src),
      `${rel} must render standardized <AppInput> controls`
    );
  }
});

test('Wave FS-7: Indian statutory inline validation (PAN, IFSC, Aadhaar) wired on Add Employee, Company Setup, Contractors & Treasury', () => {
  const addEmp = readMobileFile('app/sheets/add-employee.tsx');
  assert.ok(addEmp.includes('variant="password"'), 'Initial Login Password must use password variant with show/hide');
  assert.ok(addEmp.includes('IFSC_REGEX.test'), 'Add Employee must validate IFSC inline');
  assert.ok(addEmp.includes('PAN_REGEX.test'), 'Add Employee must validate PAN inline');
  assert.ok(addEmp.includes('Aadhaar must be 12 digits.'), 'Add Employee must validate 12-digit Aadhaar inline');

  const companySetup = readMobileFile('app/sheets/company-setup.tsx');
  assert.ok(companySetup.includes('11-char IFSC required.'), 'Company Setup must validate IFSC inline');

  const treasury = readMobileFile('app/hr/payroll/treasury.tsx');
  assert.ok(treasury.includes('11-char IFSC required.'), 'Treasury must validate IFSC inline');

  const contractors = readMobileFile('app/hr/payroll/contractors.tsx');
  assert.ok(contractors.includes('Format: ABCDE1234F'), 'Contractors must validate PAN format inline');
});
