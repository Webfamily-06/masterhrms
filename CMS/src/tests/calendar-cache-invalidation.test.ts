import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cmsRoot = path.resolve(__dirname, "..");

test("socket.ts binds calendar:* listeners on Socket.IO and unbinds them on cleanup", () => {
  const socketSrc = fs.readFileSync(path.join(cmsRoot, "lib/socket.ts"), "utf8");
  const events = [
    "calendar:reminder-due",
    "calendar:event-shared",
    "calendar:event-updated",
    "calendar:event-cancelled",
    "calendar:event-deleted",
    "calendar:rsvp-updated",
    "calendar:synced",
  ];
  for (const evt of events) {
    assert.equal(socketSrc.includes(`socket.on("${evt}"`), true, `Missing socket.on for ${evt}`);
    assert.equal(socketSrc.includes(`socket.off("${evt}"`), true, `Missing socket.off for ${evt}`);
  }
  assert.equal(socketSrc.includes('queryKey: ["hr-calendar-composite-events"]'), true);
});

test("unified-chat-app.tsx invalidates canonical calendar query keys", () => {
  const chatSrc = fs.readFileSync(
    path.join(cmsRoot, "components/chat/unified-chat-app.tsx"),
    "utf8"
  );
  assert.equal(chatSrc.includes('queryKey: ["calendar", "events"]'), false);
  assert.equal(chatSrc.includes('queryKey: ["calendar-events"]'), true);
  assert.equal(chatSrc.includes('queryKey: ["hr-calendar-composite-events"]'), true);
});
