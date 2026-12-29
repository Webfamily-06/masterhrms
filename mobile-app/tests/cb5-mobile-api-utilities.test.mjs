import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeApiOrigin,
  isAllowedRuntimeApiOriginForEnv,
  extractHostFromDevUri,
} from '../utils/host-normalization.ts';
import {
  asRecordList,
  extractEmailAddress,
  normalizeHelpdeskStatus,
} from '../utils/contract-helpers.ts';

test('CB-5 Mobile API Utilities: normalizes API origins and enforces HTTPS in production environments', () => {
  assert.equal(normalizeApiOrigin('https://api.masterhrms.com/api/v1/'), 'https://api.masterhrms.com');
  assert.equal(normalizeApiOrigin('https://api.masterhrms.com/api'), 'https://api.masterhrms.com');
  assert.equal(normalizeApiOrigin('http://192.168.1.50:4000///'), 'http://192.168.1.50:4000');

  // Production MUST reject insecure http:// origins and private LANs
  assert.equal(isAllowedRuntimeApiOriginForEnv('http://evil.example.com', 'production'), false);
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://192.168.1.50:4000', 'production'), false);
  assert.equal(isAllowedRuntimeApiOriginForEnv('https://api.masterhrms.com', 'production'), true);

  // Dev LAN host extraction works cleanly
  const host = extractHostFromDevUri('exp://192.168.1.25:8081', 'ios');
  assert.equal(host, '192.168.1.25');
});

test('CB-5 Mobile API Utilities: safely handles envelope parsing, malformed payloads, and status normalization', () => {
  assert.deepEqual(asRecordList({ data: [{ id: '1' }] }, ['data', 'items']), [{ id: '1' }]);
  assert.deepEqual(asRecordList({ items: [{ id: '2' }] }, ['records', 'items']), [{ id: '2' }]);
  assert.deepEqual(asRecordList(undefined, ['data']), []);
  assert.deepEqual(asRecordList('bad-payload', ['data']), []);

  assert.equal(extractEmailAddress('HR Ops <hr@acme.in>'), 'hr@acme.in');
  assert.equal(normalizeHelpdeskStatus('Waiting on Employee'), 'waiting_on_employee');
});
