import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCompOffDays,
  canCancelLeaveApplication,
  extractLeaveBalances,
  isLeavePending,
  normalizeLeaveStatus,
  summarizeLeaveBalances,
} from '../utils/leave-helpers.ts';
import {
  formatCompactCurrency,
  formatCurrency as formatPaydeskCurrency,
  formatSignedDelta,
  getCurrencyMeta,
  getCurrencySymbol,
  getStatutoryLabels,
  normalizeCurrency,
} from '../components/payroll-ui/CurrencyFormat.ts';
import {
  asNum,
  asStr,
  employeeDisplayName,
  formatCurrency as formatEssInr,
  formatShortDate,
  statusTone,
} from '../components/ess/helpers.ts';

test('extractLeaveBalances and summarizeLeaveBalances aggregate heterogeneous API payloads safely', () => {
  const fromArray = extractLeaveBalances([
    { id: 'cl', available: 6.5, used: 3.5, allocated: 10 },
    { id: 'sl', remaining: '4', taken: '2' },
    { id: 'el', balance: 12, used: 0, entitled: 12 },
  ]);
  assert.equal(fromArray.length, 3);

  const summary = summarizeLeaveBalances(fromArray);
  assert.equal(summary.totalAvailable, 22.5);
  assert.equal(summary.totalUsed, 5.5);
  assert.equal(summary.totalAllocated, 28);
  assert.equal(summary.activeTypesCount, 3);

  const wrapped = extractLeaveBalances({
    balances: [{ id: 'pl', available: -2, used: 'invalid' }],
  });
  assert.equal(wrapped.length, 1);
  const clamped = summarizeLeaveBalances(wrapped);
  assert.equal(clamped.totalAvailable, 0);
  assert.equal(clamped.totalUsed, 0);
  assert.deepEqual(extractLeaveBalances(null), []);
});

test('normalizeLeaveStatus, isLeavePending, canCancelLeaveApplication, and calculateCompOffDays match HR rules', () => {
  assert.equal(normalizeLeaveStatus('Pending Approval'), 'pending');
  assert.equal(normalizeLeaveStatus('IN_REVIEW'), 'pending');
  assert.equal(normalizeLeaveStatus('submitted'), 'pending');
  assert.equal(normalizeLeaveStatus('Partially Approved'), 'partially_approved');
  assert.equal(normalizeLeaveStatus('AUTO_APPROVED'), 'approved');
  assert.equal(normalizeLeaveStatus('Declined'), 'rejected');
  assert.equal(normalizeLeaveStatus('Canceled'), 'cancelled');
  assert.equal(normalizeLeaveStatus('CANCELLED'), 'cancelled');
  assert.equal(normalizeLeaveStatus('Withdrawn'), 'withdrawn');
  assert.equal(normalizeLeaveStatus(''), 'unknown');

  assert.equal(isLeavePending('PENDING_MANAGER'), true);
  assert.equal(isLeavePending('approved'), false);

  assert.equal(canCancelLeaveApplication('Pending'), true);
  assert.equal(canCancelLeaveApplication('Partially Approved'), true);
  assert.equal(canCancelLeaveApplication('Approved'), false);
  assert.equal(canCancelLeaveApplication('Rejected'), false);
  assert.equal(canCancelLeaveApplication('Cancelled'), false);

  assert.equal(calculateCompOffDays(10), 1);
  assert.equal(calculateCompOffDays('8'), 1);
  assert.equal(calculateCompOffDays(6.5), 0.5);
  assert.equal(calculateCompOffDays(4), 0.5);
  assert.equal(calculateCompOffDays(3.5), 0);
  assert.equal(calculateCompOffDays('abc'), 0);
});

test('Paydesk CurrencyFormat formats INR Indian grouping, compact Cr/L/K scale, and multi-currency values', () => {
  assert.equal(normalizeCurrency(' inr '), 'INR');
  assert.equal(normalizeCurrency(null), 'INR');
  assert.equal(getCurrencySymbol('INR'), '₹');
  assert.equal(getCurrencySymbol('USD'), '$');
  assert.equal(getCurrencySymbol('IDR'), 'Rp');
  assert.equal(getCurrencyMeta('SGD').symbol, 'SGD');

  // Indian numbering system & defaults
  assert.equal(formatPaydeskCurrency(125000, 'INR'), '₹1,25,000');
  assert.equal(formatPaydeskCurrency('1250000', 'INR'), '₹12,50,000');
  assert.equal(formatPaydeskCurrency(-45000, 'INR'), '-₹45,000');
  assert.equal(formatPaydeskCurrency(45000, { currency: 'INR', showSign: true }), '+₹45,000');
  assert.equal(formatPaydeskCurrency(null, 'INR'), '₹0');
  assert.equal(formatPaydeskCurrency('not-a-number', 'INR'), '₹0');

  // Compact Indian scale: Cr (1e7), L (1e5), K (1e3)
  assert.equal(formatCompactCurrency(25000000, 'INR'), '₹2.5Cr');
  assert.equal(formatCompactCurrency(150000, 'INR'), '₹1.5L');
  assert.equal(formatCompactCurrency(12500, 'INR'), '₹12.5K');
  assert.equal(formatCompactCurrency(850, 'INR'), '₹850');

  // Global currencies & compact M/B/K scale
  assert.equal(formatPaydeskCurrency(1250.5, 'USD'), '$1,250.50');
  assert.equal(formatCompactCurrency(2450000, 'USD'), '$2.45M');
  assert.equal(formatCompactCurrency(1500000000, 'USD'), '$1.5B');
  assert.equal(formatPaydeskCurrency(5000000, 'IDR').startsWith('Rp '), true);
  assert.equal(formatSignedDelta(150000, 'INR', true), '+₹1.5L');
  assert.equal(formatSignedDelta(-25000, 'INR', false), '-₹25,000');
});

test('getStatutoryLabels resolves regional payroll compliance profiles accurately', () => {
  assert.equal(getStatutoryLabels('IN').taxIdLabel, 'PAN');
  assert.equal(getStatutoryLabels('IN').bankRoutingLabel, 'IFSC Code');
  assert.equal(getStatutoryLabels('UK').countryCode, 'GB');
  assert.equal(getStatutoryLabels('DE').countryCode, 'EU');
  assert.equal(getStatutoryLabels('US').defaultCurrency, 'USD');
  assert.equal(getStatutoryLabels('AE').defaultCurrency, 'AED');
  assert.equal(getStatutoryLabels('ID').defaultCurrency, 'IDR');
  assert.equal(getStatutoryLabels('ZZ').countryCode, 'IN');
});

test('ESS helpers format INR currency, status tones, short dates, and display names cleanly', () => {
  assert.equal(formatEssInr(85400.4), '₹ 85,400');
  assert.equal(formatEssInr(1250000), '₹ 12,50,000');
  assert.equal(asNum('42.5', 0), 42.5);
  assert.equal(asNum('bad', 7), 7);
  assert.equal(asStr('  ok  ', 'fallback'), 'ok');
  assert.equal(asStr('   ', 'fallback'), 'fallback');

  assert.equal(statusTone('Approved'), 'success');
  assert.equal(statusTone('Paid'), 'success');
  assert.equal(statusTone('Rejected'), 'danger');
  assert.equal(statusTone('Urgent'), 'danger');
  assert.equal(statusTone('Pending Approval'), 'warning');
  assert.equal(statusTone('In Progress'), 'warning');
  assert.equal(statusTone('Submitted'), 'info');
  assert.equal(statusTone('Other'), 'neutral');

  assert.equal(formatShortDate('2026-04-15T10:30:00.000Z'), '2026-04-15');
  assert.equal(formatShortDate('', '—'), '—');
  assert.equal(employeeDisplayName({ employee: { firstName: 'Rohan', lastName: 'Verma' } }), 'Rohan Verma');
  assert.equal(employeeDisplayName({ fullName: 'Meera Nair' }), 'Meera Nair');
  assert.equal(employeeDisplayName({}, 'Unknown'), 'Unknown');
});
