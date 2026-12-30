import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

test('Wave M-2 submit-regularization.tsx uses AppInput v2, RadioCardGroup, and auto-computed Overtime duration with 0 raw TextInput', () => {
  const src = fs.readFileSync(path.join(MOBILE_ROOT, 'app/sheets/submit-regularization.tsx'), 'utf8');
  assert.equal(/<TextInput\b/.test(src), false, 'submit-regularization.tsx must have 0 raw <TextInput> tags');
  assert.equal(src.includes('RadioCardGroup'), true);
  assert.equal(src.includes('AppInput'), true);
  assert.equal(src.includes('Total Overtime'), true);
  assert.equal(src.includes('maxLength={200}'), true);
  assert.equal(src.includes('showCounter'), true);
  assert.equal(src.includes('startTime: otStart.trim()'), true);
});

test('Wave M-2 apply-leave.tsx uses AppInput v2, CircularProgress balance ring, and 0 raw TextInput', () => {
  const src = fs.readFileSync(path.join(MOBILE_ROOT, 'app/sheets/apply-leave.tsx'), 'utf8');
  assert.equal(/<TextInput\b/.test(src), false, 'apply-leave.tsx must have 0 raw <TextInput> tags');
  assert.equal(src.includes('CircularProgress'), true);
  assert.equal(src.includes('AppInput'), true);
  assert.equal(src.includes('maxLength={200}'), true);
  assert.equal(src.includes('showCounter'), true);
  assert.equal(src.includes('exceedsBalance'), true);
});

test('Wave M-2 Attendance tab wires concentric ring, Break Stopwatch, Monthly Summary Donut, Leave Balances & Leave Cancel Stepper Modal', () => {
  const tabSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/attendance/index.tsx'), 'utf8');
  assert.equal(tabSrc.includes('secondaryProgress='), true);
  assert.equal(tabSrc.includes('showThumbDot'), true);
  assert.equal(tabSrc.includes('<BreakStopwatchCard'), true);
  assert.equal(tabSrc.includes('<MonthlyAttendanceSummaryCard'), true);
  assert.equal(tabSrc.includes('<LeaveBalanceProgressCard'), true);
  assert.equal(tabSrc.includes('<LeaveDetailAndCancelModal'), true);

  const widgetsSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, 'components/ess/attendance-break-leave-widgets.tsx'),
    'utf8'
  );
  assert.equal(widgetsSrc.includes('ApprovalStepper'), true);
  assert.equal(widgetsSrc.includes('cancelLeaveApplication'), true);
  assert.equal(widgetsSrc.includes('formatStopwatchSeconds'), true);

  const apiSrc = fs.readFileSync(path.join(MOBILE_ROOT, 'services/hrms-api.ts'), 'utf8');
  assert.equal(apiSrc.includes('async cancelLeaveApplication('), true);
});
