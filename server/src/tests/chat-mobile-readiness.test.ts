import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(__dirname, "..");

test("chat-extensions.routes.ts enforces authorizeThread and never broadcasts DM edits/replies to tenant room", () => {
  const src = fs.readFileSync(path.join(ROOT, "routes", "chat-extensions.routes.ts"), "utf8");
  assert.match(src, /ChatService\.authorizeThread/, "Must enforce ChatService.authorizeThread");
  assert.doesNotMatch(
    src,
    /\.to\(`tenant:\$\{tenantId\}`\)\.emit\(["']chat:(message|thread)/,
    "Private message/thread events must NEVER emit to tenant-wide room"
  );
  assert.match(src, /organizerAvatar/, "upcoming-meetings must include organizerAvatar");
});

test("chat.routes.ts always fetches Profile.avatarUrl for contacts even with departmentId/branchId filter", () => {
  const src = fs.readFileSync(path.join(ROOT, "routes", "chat.routes.ts"), "utf8");
  assert.match(src, /managerAvatarUrl/, "contacts must include managerAvatarUrl");
  assert.match(src, /lastMessageSenderAvatar/, "conversations/groups must include lastMessageSenderAvatar");
  assert.doesNotMatch(
    src,
    /hasDepartmentOrBranchFilter\s*\?\s*Promise\.resolve\(\[\]\)/,
    "Must not skip profile avatar query when departmentId/branchId filter is active"
  );
});

test("incoming-call-push.service.ts dispatches native mobile pushes via NativePushDispatcher independently of web subs", () => {
  const src = fs.readFileSync(path.join(ROOT, "services", "incoming-call-push.service.ts"), "utf8");
  assert.match(src, /NativePushDispatcher/, "Must invoke NativePushDispatcher");
  assert.match(src, /NativePushStore\.getActiveDeviceTokens/, "Must load native device tokens");
  assert.match(src, /channelId:\s*["']incoming_calls["']/, "Must target incoming_calls Android channel");
});

test("socket.ts enforces blocklist on call:invite and call.routes.ts applies resolveTenantContext", () => {
  const sockSrc = fs.readFileSync(path.join(ROOT, "socket.ts"), "utf8");
  assert.match(sockSrc, /CALL_USER_BLOCKED/, "Socket call:invite must reject blocked users");
  const callSrc = fs.readFileSync(path.join(ROOT, "routes", "call.routes.ts"), "utf8");
  assert.match(callSrc, /resolveTenantContext/, "callRouter must enforce resolveTenantContext");
  assert.match(callSrc, /targetAvatar/, "call routes must include targetAvatar");
});

test("chat-scheduled-messages.ts cron exists and is wired into server/src/index.ts", () => {
  const cronPath = path.join(ROOT, "cron", "chat-scheduled-messages.ts");
  assert.equal(fs.existsSync(cronPath), true, "Scheduled messages cron file must exist");
  const indexSrc = fs.readFileSync(path.join(ROOT, "index.ts"), "utf8");
  assert.match(indexSrc, /startChatScheduledMessagesCron/, "index.ts must start scheduled messages cron");
});
