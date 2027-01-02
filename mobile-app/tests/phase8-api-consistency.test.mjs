import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, "..");

function readMobile(rel) {
  return fs.readFileSync(path.join(MOBILE_ROOT, rel), "utf8");
}

test("P8-API-002: mobile actionTeamWfh and actionTeamOvertime use canonical PUT /api/wfh|overtime/:id/review", () => {
  const src = readMobile("services/hrms-api.ts");
  assert.match(src, /\/api\/wfh\/\$\{encodeURIComponent\(id\)\}\/review/);
  assert.match(src, /\/api\/overtime\/\$\{encodeURIComponent\(id\)\}\/review/);
  assert.doesNotMatch(src, /\/api\/v1\/hr\/attendance\/wfh-requests\//);
  assert.doesNotMatch(src, /\/api\/v1\/hr\/attendance\/overtime-requests\//);
});

test("P8-API-006: mobile api.ts supports Retry-After on 429, X-Permission-Version on XHR upload, and idempotencyKey", () => {
  const src = readMobile("services/api.ts");
  assert.match(src, /retryAfterSeconds\?:\s*number/);
  assert.match(src, /Retry-After/);
  assert.match(src, /xhr\.getResponseHeader\('X-Permission-Version'\)/);
  assert.match(src, /xhr\.getResponseHeader\('Retry-After'\)/);
  assert.match(src, /idempotencyKey\?:\s*string/);
  assert.match(src, /options\.idempotencyKey \? \{ 'Idempotency-Key': options\.idempotencyKey \}/);
});
