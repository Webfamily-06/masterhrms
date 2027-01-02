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

test("P9-MOB-001: ApiError carries requestId and apiRequest/apiUpload extract Phase 8 requestId", () => {
  const src = readMobile("services/api.ts");
  assert.match(src, /requestId\?:\s*string/);
  assert.match(src, /response\.headers\?\.get\('X-Request-Id'\)/);
  assert.match(src, /xhr\.getResponseHeader\('X-Request-Id'\)/);
  assert.match(src, /throw new ApiError\(msg, response\.status, code, parsed, retryAfterSeconds, requestId\)/);
  assert.match(src, /throw new ApiError\(msg, status, code, parsed, retryAfterSeconds, requestId\)/);
});

test("P9-MOB-002: signOut resets permission version and revokes push token BEFORE deleting AUTH_TOKEN", () => {
  const src = readMobile("store/app-store.ts");
  const signOutIdx = src.indexOf("signOut: async () => {");
  assert.ok(signOutIdx > -1, "signOut must exist");
  const body = src.slice(signOutIdx);
  const resetIdx = body.indexOf("resetObservedPermissionVersion()");
  const revokeIdx = body.indexOf("revokeDevicePushToken()");
  const deleteTokenIdx = body.indexOf("deleteSecureItem(STORAGE_KEYS.AUTH_TOKEN)");
  assert.ok(resetIdx > -1 && revokeIdx > -1 && deleteTokenIdx > -1);
  assert.ok(revokeIdx < deleteTokenIdx, "revokeDevicePushToken must execute BEFORE deleting AUTH_TOKEN");
});

test("P9-MOB-003: pay/index.tsx textInput enforces >=16px fontSize and >=44pt minHeight", () => {
  const src = readMobile("app/(tabs)/pay/index.tsx");
  const match = src.match(/textInput:\s*\{[\s\S]*?\}/);
  assert.ok(match, "Expected textInput style block");
  assert.match(match[0], /fontSize:\s*(1[6-9]|[2-9]\d)/);
  assert.match(match[0], /minHeight:\s*(4[4-9]|[5-9]\d)/);
});

test("P9-MOB-004: paywall.tsx routes public plans fetch through apiRequest instead of raw fetch", () => {
  const src = readMobile("app/paywall.tsx");
  assert.match(src, /apiRequest<Record<string, unknown>>\('\/api\/billing\/public-plans'/);
  assert.doesNotMatch(src, /fetch\(`\$\{baseUrl\}\/api\/billing\/public-plans`/);
});

test("Phase 9 Native Privacy & Security Invariants: no background location, secure biometrics, honest push diagnostics, offline dedupe", () => {
  const appJson = JSON.parse(readMobile("app.json"));
  const androidPerms = appJson?.expo?.android?.permissions || [];
  assert.equal(androidPerms.includes("ACCESS_BACKGROUND_LOCATION"), false);

  const bio = readMobile("services/biometric.ts");
  assert.match(bio, /expo-local-authentication/);
  assert.match(bio, /disableDeviceFallback:\s*false/);
  assert.match(bio, /expo-secure-store/);

  const push = readMobile("services/push-notifications.ts");
  assert.match(push, /getPushConfigDiagnostics/);
  assert.match(push, /revokeDevicePushToken/);

  const offline = readMobile("utils/offline-punch-queue.ts");
  assert.match(offline, /dedupeOfflinePunchQueue/);
  assert.match(offline, /DEFAULT_MAX_OFFLINE_PUNCH_QUEUE/);
  assert.match(offline, /isRetryablePunchRejection/);
});
