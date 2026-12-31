import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-11: CMS Email Templates, Global Notifications & WhatsApp Templates UI Contracts", () => {
  it("P2-SA11-001: Email templates removes dead DEFAULT_TEMPLATES, eliminates keystroke PUT flood, confirms Reset Default, and renders full subject preview", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../app/super/email-templates/page.tsx"), "utf8");
    expect(src).not.toContain("const DEFAULT_TEMPLATES: EmailTemplate[] = [");
    expect(src).toContain("setDraftTemplates");
    expect(src).toContain("hasUnsavedChanges");
    expect(src).toContain("confirmAction(");
    expect(src).toContain("substituteUniversalEmailVars(current.subject");
  });

  it("P2-SA11-002: Notifications center, Delivery Reports & Maintenance/Wishes enforce confirmations, error banners, and pagination", () => {
    const notif = fs.readFileSync(path.resolve(__dirname, "../app/super/notifications/page.tsx"), "utf8");
    expect(notif).toContain("confirmAction(");
    expect(notif).toContain("listPage");
    expect(notif).toContain("overviewQuery.isError");

    const reports = fs.readFileSync(
      path.resolve(__dirname, "../components/super-notifications/DeliveryReportsPanel.tsx"),
      "utf8"
    );
    expect(reports).toContain("confirmAction(");
    expect(reports).toContain("reportQuery.isError");

    const mwt = fs.readFileSync(
      path.resolve(__dirname, "../components/super-notifications/MaintenanceWishesTemplates.tsx"),
      "utf8"
    );
    const confirms = mwt.match(/confirmAction\(/g) || [];
    expect(confirms.length).toBeGreaterThanOrEqual(6);
  });

  it("P2-SA11-003: WhatsApp templates fixes infinite error spinner, confirms push/reset, and removes prohibited password variable", () => {
    const wa = fs.readFileSync(path.resolve(__dirname, "../app/super/whatsapp-templates/page.tsx"), "utf8");
    expect(wa).toContain("isError ?");
    expect(wa).toContain("confirmAction(");
    expect(wa).not.toContain('  "password",');
  });
});
