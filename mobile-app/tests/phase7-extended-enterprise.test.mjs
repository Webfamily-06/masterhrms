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

test("P7-EXT02-002: alumni.tsx textInput enforces >=16px font size and >=44pt minHeight", () => {
  const src = readMobile("app/alumni.tsx");
  const match = src.match(/textInput:\s*\{[\s\S]*?\}/);
  assert.ok(match, "Expected textInput style block in app/alumni.tsx");
  assert.match(match[0], /fontSize:\s*(1[6-9]|[2-9]\d)/, "textInput fontSize must be >= 16");
  assert.match(match[0], /minHeight:\s*(4[4-9]|[5-9]\d)/, "textInput minHeight must be >= 44");
});

test("P7-EXT04-002: growth-panels.tsx miniBtn enforces >=44pt touch target", () => {
  const src = readMobile("components/ess/growth-panels.tsx");
  const match = src.match(/miniBtn:\s*\{[\s\S]*?\}/);
  assert.ok(match, "Expected miniBtn style block in components/ess/growth-panels.tsx");
  assert.match(match[0], /minHeight:\s*(4[4-9]|[5-9]\d)/, "miniBtn minHeight must be >= 44");
  assert.match(match[0], /minWidth:\s*(4[4-9]|[5-9]\d)/, "miniBtn minWidth must be >= 44");
});

test("Phase 7 Mobile Parity: hrms-api.ts and phase3.service.ts expose extended enterprise APIs", () => {
  const hrmsApi = readMobile("services/hrms-api.ts");
  assert.match(hrmsApi, /\/api\/v1\/me\/recruitment\//);
  assert.match(hrmsApi, /getMyTrainingPrograms|getTrainings/);
  assert.match(hrmsApi, /getMyBenefits|getHrBenefitsOverview/);
  assert.match(hrmsApi, /getMyPoshCases|createMyPoshCase/);
  assert.match(hrmsApi, /getMyEngagementHub|\/api\/v1\/me\/engagement\//);
  assert.match(hrmsApi, /getMyWhatsappChat|getHrWhatsappBotOverview/);

  const phase3 = readMobile("services/phase3.service.ts");
  assert.match(phase3, /alumni/i);
});
