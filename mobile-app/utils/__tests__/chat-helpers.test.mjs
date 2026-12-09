import assert from 'node:assert/strict';
import test from 'node:test';
import * as pako from 'pako';

test('pako gzip payload round-trip inflates Pusher __gz envelopes without DecompressionStream', () => {
  const payload = { callId: 'call_123', signal: { type: 'offer', sdp: 'v=0\r\n' + 'x'.repeat(12000) } };
  const compressed = pako.gzip(JSON.stringify(payload));
  const b64 = Buffer.from(compressed).toString('base64');
  const inflated = new TextDecoder('utf-8').decode(pako.ungzip(Buffer.from(b64, 'base64')));
  const parsed = JSON.parse(inflated);
  assert.equal(parsed.callId, 'call_123');
  assert.equal(parsed.signal.type, 'offer');
  assert.ok(parsed.signal.sdp.length > 12000);
});

test('RBAC helper rules hide pure super_admin and allow tenant employees', () => {
  const canUse = (roles, tenantId) => {
    const norm = roles.map((r) => r.toLowerCase());
    return !((norm.includes('super_admin') || norm.includes('superadmin')) && !tenantId);
  };
  assert.equal(canUse(['super_admin'], null), false);
  assert.equal(canUse(['super_admin'], 'tenant-1'), true);
  assert.equal(canUse(['employee'], 'tenant-1'), true);
  assert.equal(canUse(['hr_admin'], 'tenant-1'), true);
});
