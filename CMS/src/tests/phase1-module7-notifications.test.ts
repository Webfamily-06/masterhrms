import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  mapUrlForEmployeePortal,
  resolveSafeNotificationHref,
  sanitizeNotificationUrl,
} from "../lib/safe-notification-url";

const CMS_ROOT = path.resolve(__dirname, "../..");

function readCmsFile(relPath: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, relPath), "utf8");
}

describe("Phase 1 — Module 7: CMS Notification Security, Live Alerts & Realtime Sync", () => {
  describe("P1-NOTIF-006: safe-notification-url.ts XSS, Open-Redirect & Cross-Portal Defense", () => {
    it("blocks javascript:, data:, vbscript:, file:, control chars, and protocol-relative // URLs", () => {
      const dangerous = [
        "javascript:alert(1)",
        "JAVASCRIPT:fetch('https://evil.com')",
        "data:text/html,<script>alert(1)</script>",
        "vbscript:msgbox(1)",
        "file:///etc/passwd",
        "//evil.com/phish",
        "/\\evil.com/phish",
        "/me/notifications\r\nSet-Cookie: a=b",
      ];
      for (const raw of dangerous) {
        const res = sanitizeNotificationUrl(raw, { isEmployeeOnly: false });
        expect(res.blocked).toBe(true);
        expect(res.safeUrl).toBeNull();
      }
    });

    it("blocks untrusted external http(s) origins while allowing trusted MasterHRMS origins", () => {
      const untrusted = sanitizeNotificationUrl("https://attacker.example/login?next=/hr", {
        isEmployeeOnly: false,
      });
      expect(untrusted.blocked).toBe(true);
      expect(untrusted.safeUrl).toBeNull();
      expect(untrusted.reason).toBe("untrusted_external_origin");

      const trusted = sanitizeNotificationUrl("https://app.masterhrms.com/me/notifications", {
        isEmployeeOnly: true,
      });
      expect(trusted.blocked).toBe(false);
      expect(trusted.isExternal).toBe(true);
      expect(trusted.safeUrl).toBe("https://app.masterhrms.com/me/notifications");
    });

    it("rewrites /hr/* and blocks /super/* for employee-only (/me/*) users", () => {
      expect(mapUrlForEmployeePortal("/hr/notifications")).toBe("/me/notifications");
      expect(mapUrlForEmployeePortal("/hr/payroll/runs")).toBe("/me/payroll/payslips");
      expect(mapUrlForEmployeePortal("/hr/leave/requests")).toBe("/me/leave/applications");
      expect(mapUrlForEmployeePortal("/hr/attendance/logs")).toBe("/me/attendance");
      expect(mapUrlForEmployeePortal("/hr/secret-admin")).toBe("/me/notifications");
      expect(mapUrlForEmployeePortal("/super/audit-logs")).toBe("/me/notifications");

      const empHrRes = sanitizeNotificationUrl("/hr/payroll/approvals", { isEmployeeOnly: true });
      expect(empHrRes.safeUrl).toBe("/me/payroll/payslips");
      expect(empHrRes.blocked).toBe(true);

      const empSuperRes = sanitizeNotificationUrl("/super/notifications", {
        isEmployeeOnly: true,
        isSuperAdmin: false,
      });
      expect(empSuperRes.safeUrl).toBe("/me/notifications");
      expect(empSuperRes.blocked).toBe(true);

      const hrAllowed = sanitizeNotificationUrl("/hr/payroll/approvals", { isEmployeeOnly: false });
      expect(hrAllowed.safeUrl).toBe("/hr/payroll/approvals");
      expect(hrAllowed.blocked).toBe(false);

      expect(
        resolveSafeNotificationHref("/me/leave/applications?id=12", { isEmployeeOnly: true })
      ).toBe("/me/leave/applications?id=12");
    });
  });

  describe("P1-NOTIF-006: Service Worker (CMS/public/sw.js) Navigation Validation", () => {
    it("strictly enforces same-origin relative path before client.navigate / clients.openWindow", () => {
      const swSrc = readCmsFile("public/sw.js");
      expect(swSrc).toContain('trimmed.startsWith("/")');
      expect(swSrc).toContain('!trimmed.startsWith("//")');
      expect(swSrc).toContain('if (!targetPath.startsWith("/") || targetPath.startsWith("//"))');
      expect(swSrc).toContain('targetPath = "/"');
    });
  });

  describe("GAP-M003 & P1-NOTIF-009: Alert & PlatformBroadcastBanner Wiring", () => {
    it("alert.tsx renders close button only when dismissible !== false && (dismissible || onDismiss)", () => {
      const alertSrc = readCmsFile("src/components/ui/alert.tsx");
      expect(alertSrc).toContain("dismissible !== false && (dismissible || onDismiss)");
    });

    it("PlatformBroadcastBanner passes conditional onDismiss, filters dismissedAt, listens to hrms:pusher, and sanitizes CTA URLs", () => {
      const bannerSrc = readCmsFile("src/components/layout/PlatformBroadcastBanner.tsx");
      expect(bannerSrc).toContain("onDismiss={b.dismissible ? () => void handleDismiss(b) : undefined}");
      expect(bannerSrc).toContain("!b.dismissedAt && (!b.dismissible || !localDismissed.includes(b.id))");
      expect(bannerSrc).toContain('window.addEventListener("hrms:pusher", onPusherEvent)');
      expect(bannerSrc).toContain('evtName === "popup:new"');
      expect(bannerSrc).toContain('evtName === "maintenance:updated"');
      expect(bannerSrc).toContain('evtName === "notification:ack"');
      expect(bannerSrc).toContain('evtName === "notification:dismissed"');
      expect(bannerSrc).toContain("sanitizeNotificationUrl(rawTarget");
    });
  });

  describe("GAP-M024, P1-NOTIF-004, P1-NOTIF-006 & P2-NOTIF-010: RealtimeNotificationDrawer", () => {
    it("fixes retail alert href, gates query and digest toggle for ESS, preserves requireAcknowledgement, sanitizes URLs, and enforces 44px targets", () => {
      const drawerSrc = readCmsFile("src/components/realtime-notification-drawer.tsx");
      expect(drawerSrc).toContain('al.href || al.linkTo || "/manage-stock?tab=low-stock"');
      expect(drawerSrc).toContain("enabled: open && !isEmployeeOnly");
      expect(drawerSrc).toContain("const requireAcknowledgement = Boolean(meta.requireAcknowledgement)");
      expect(drawerSrc).not.toContain("dismissible: true,");
      expect(drawerSrc).toContain("sanitizeNotificationUrl(");
      expect(drawerSrc).toContain("{!isEmployeeOnly ? (");
      expect(drawerSrc).toContain("min-h-11 min-w-11");
    });
  });

  describe("P1-NOTIF-009: CMS Socket & Pusher Cross-Device Notification Sync", () => {
    it("handles notification:read/unread/read-all/dismissed/deleted/cleared on both Socket.IO and Pusher", () => {
      const socketSrc = readCmsFile("src/lib/socket.ts");
      for (const evt of [
        "notification:read",
        "notification:unread",
        "notification:read-all",
        "notification:dismissed",
        "notification:deleted",
        "notification:cleared",
      ]) {
        expect(socketSrc).toContain(`socket.on("${evt}"`);
        expect(socketSrc).toContain(`userChannel.bind("${evt}"`);
        expect(socketSrc).toContain(`socket.off("${evt}"`);
      }
    });
  });
});
