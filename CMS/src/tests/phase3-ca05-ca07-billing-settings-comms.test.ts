import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const cmsSrcRoot = path.resolve(__dirname, "..");

function readCms(relPath: string): string {
  return fs.readFileSync(path.join(cmsSrcRoot, relPath), "utf8");
}

describe("Phase 3 Cluster B (CA-05, CA-06, CA-07) Frontend Billing, Settings & Communications Guards", () => {
  it("P3-CA05-004: billing tabs preserve ?tab=addons via URLSearchParams, fix stale links, and render honest error states", () => {
    const addonsTab = readCms("app/(workspace)/tenant/billing/_tabs/billing-addons-store-tab.tsx");
    expect(addonsTab).toContain("new URLSearchParams(window.location.search)");
    expect(addonsTab).toContain('params.set("tab", params.get("tab") || "addons")');
    expect(addonsTab).toContain('"/tenant/billing?tab=subscription"');
    expect(addonsTab).not.toContain('to={"/subscription"');
    expect(addonsTab).toContain("isSuitesError");

    const coreTab = readCms("app/(workspace)/tenant/billing/_tabs/billing-core-modules-tab.tsx");
    expect(coreTab).toContain('to="/tenant/billing?tab=addons"');
    expect(coreTab).toContain("`/tenant/billing?tab=addons&coreModule=${mod.key}`");
    expect(coreTab).not.toContain('to="/tenant/addon"');
    expect(coreTab).not.toContain("/tenant/addon?coreModule=");
    expect(coreTab).toContain("isError");

    const overviewTab = readCms("app/(workspace)/tenant/billing/_tabs/billing-overview-tab.tsx");
    expect(overviewTab).toContain('href="/tenant/billing?tab=subscription"');
    expect(overviewTab).not.toContain('href="/tenant/subscription"');
    expect(overviewTab).toContain("isError");
    expect(overviewTab).toContain('credentials: "include"');
    expect(overviewTab).toContain("billingCycle:");
  });

  it("P3-CA06-003: ban-ip-address/page.tsx restricts firewall UI to Workspace Admin only (excludes hr_admin)", () => {
    const banIpSrc = readCms("app/(workspace)/ban-ip-address/page.tsx");
    expect(banIpSrc).not.toContain('"hr_admin"');
    expect(banIpSrc).toContain('"workspace_admin"');
    expect(banIpSrc).toContain('"owner"');
    expect(banIpSrc).toContain('"company_admin"');
  });

  it("P3-CA06-004: file-security-tab.tsx uses apiRequest + credentials:'include', honest loadError banner, and action toasts", () => {
    const fileSecSrc = readCms("app/(workspace)/tenant/settings/_tabs/file-security-tab.tsx");
    expect(fileSecSrc).toContain("apiRequest");
    expect(fileSecSrc).toContain('credentials: "include"');
    expect(fileSecSrc).toContain("loadError");
    expect(fileSecSrc).toContain("toast.success");
    expect(fileSecSrc).toContain("toast.error");
    expect(fileSecSrc).toContain("Quarantine status unavailable");
  });

  it("P3-CA06-004: backup-restore/page.tsx guards with Workspace Admin, surfaces 403/entitlement errors, uses authenticated apiRequestBlob ?redirect=true, and fixes retention typo", () => {
    const backupSrc = readCms("app/(workspace)/backup-restore/page.tsx");
    expect(backupSrc).toContain("usePermissions");
    expect(backupSrc).toContain("<AccessDenied");
    expect(backupSrc).toContain("isBackupsError");
    expect(backupSrc).toContain("isPolicyError");
    expect(backupSrc).toContain("apiRequestBlob");
    expect(backupSrc).toContain("?redirect=true");
    expect(backupSrc).not.toContain("retention retention periods");
    expect(backupSrc).toContain("retention periods");
  });

  it("P3-CA06-005: custom-domain-settings.tsx has error UI, dialog accessibility (role/aria-modal/Escape/aria-label), and min-h-11 tap targets; use-invoice-template-settings exposes errors", () => {
    const domainSrc = readCms("components/custom-domain-settings.tsx");
    expect(domainSrc).toContain("isError");
    expect(domainSrc).toContain('role="dialog"');
    expect(domainSrc).toContain('aria-modal="true"');
    expect(domainSrc).toContain('e.key === "Escape"');
    expect(domainSrc).toContain('aria-label="Close modal"');
    expect(domainSrc).toContain("min-h-11");

    const tplHookSrc = readCms("components/invoice-templates/use-invoice-template-settings.ts");
    const hookFnBody = tplHookSrc.slice(
      tplHookSrc.indexOf("export function useInvoiceTemplateSettings"),
      tplHookSrc.indexOf("export function useSaveInvoiceTemplateSettings")
    );
    expect(hookFnBody).toContain('api.get("/invoices/template-settings")');
    expect(hookFnBody).not.toContain("catch");
  });

  it("P3-CA07-003: whatsapp-alerts/page.tsx includes Template Dialog, guards query by tenant_id, preserves saved apiKey safely, and fires toasts in onSuccess", () => {
    const waSrc = readCms("app/(workspace)/whatsapp-alerts/page.tsx");
    expect(waSrc).toContain("open={isTemplateModalOpen}");
    expect(waSrc).toContain("function saveTemplate()");
    expect(waSrc).toContain("enabled: Boolean(profile?.tenant_id)");
    expect(waSrc).toContain("hasSavedApiKey");
    expect(waSrc).toContain("delete nextConfig.apiKey");
    expect(waSrc).toContain("onSuccess:");
    expect(waSrc).toContain("isStoreError");
  });

  it("P3-CA07-003: comms-email-server-tab.tsx and comms-notifications-tab.tsx block form writes while loading or errored", () => {
    const emailTabSrc = readCms("app/(workspace)/tenant/communications/_tabs/comms-email-server-tab.tsx");
    expect(emailTabSrc).toContain("isSettingsLoading");
    expect(emailTabSrc).toContain("isSettingsError");
    expect(emailTabSrc).toContain("isSmtpBlocked");
    expect(emailTabSrc).toContain("disabled={saveSmtpMutation.isPending || isSmtpBlocked}");

    const notifTabSrc = readCms("app/(workspace)/tenant/communications/_tabs/comms-notifications-tab.tsx");
    expect(notifTabSrc).toContain("isSettingsLoading");
    expect(notifTabSrc).toContain("isSettingsError");
    expect(notifTabSrc).toContain("isNotificationsBlocked");
    expect(notifTabSrc).toContain("disabled={saveMutation.isPending || isNotificationsBlocked}");
  });
});
