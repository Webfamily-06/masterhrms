import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const CMS_ROOT = path.resolve(__dirname, "../..");
const CMS_SRC = path.resolve(__dirname, "..");

function readCms(relPath: string): string {
  return fs.readFileSync(path.join(CMS_SRC, relPath), "utf8");
}

function readCmsRoot(relPath: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, relPath), "utf8");
}

describe("Phase 3 — Cluster C (CA-08 to CA-12): Integrations, Audit, Support, Forms, Workflows & Comms CMS Contracts", () => {
  // =========================================================================
  // 1. P3-CA08-004: Webhook Endpoints, WebDAV Tab Auth & Next.js Redirect
  // =========================================================================
  describe("P3-CA08-004: Webhook endpoints, WebDAV tab authenticated client & /addons/webhook redirect", () => {
    it("removes hardcoded allowLocalhostForTest from webhook Quick Create and Test mutations", () => {
      const src = readCms("app/(workspace)/addons/webhook/endpoints/page.tsx");
      expect(src).not.toContain("allowLocalhostForTest");
      expect(src).toContain('api.post("/addons/webhook/endpoints"');
      expect(src).toContain("api.post(`/addons/webhook/endpoints/${id}/test`");
    });

    it("switches WebDAV tokens tab from raw fetch to shared api client with toast feedback and error banner", () => {
      const src = readCms("app/(workspace)/tenant/integrations/_tabs/files-webdav-tab.tsx");
      expect(src).toContain('import { api } from "@/lib/api"');
      expect(src).toContain('import { toast } from "sonner"');
      expect(src).not.toMatch(/\bfetch\s*\(/);
      expect(src).toContain('api.get<{ tokens?: any[] }>("/v1/files/webdav/tokens")');
      expect(src).toContain('api.post<any>("/v1/files/webdav/tokens"');
      expect(src).toContain("api.delete(`/v1/files/webdav/tokens/${id}`)");
      expect(src).toContain('role="alert"');
      expect(src).toContain("toast.error");
      expect(src).toContain("toast.success");
    });

    it("redirects /addons/webhook to /addons/webhook/endpoints in CMS/next.config.ts", async () => {
      const configSrc = readCmsRoot("next.config.ts");
      expect(configSrc).toMatch(
        /source:\s*['"]\/addons\/webhook['"],\s*destination:\s*['"]\/addons\/webhook\/endpoints['"],\s*permanent:\s*false/
      );
      const mod: any = await import("../../next.config");
      const cfg = mod.default || mod;
      const redirects = await cfg.redirects();
      expect(redirects).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            source: "/addons/webhook",
            destination: "/addons/webhook/endpoints",
            permanent: false,
          }),
        ])
      );
    });
  });

  // =========================================================================
  // 2. P3-CA09-001: Activity Logs & Tenant Audit Logs Console
  // =========================================================================
  describe("P3-CA09-001: Activity Logs Inspect modal & Tenant Audit Logs guard, error banner, full CSV export", () => {
    it("displays beforeJson and afterJson in Activity Logs Inspect modal and surfaces fetch/403 errors", () => {
      const src = readCms("app/(workspace)/activity-logs/page.tsx");
      // Must NOT silently swallow queryFn errors into empty array
      expect(src).not.toMatch(/catch\s*\{\s*return\s*\{\s*logs:\s*\[\]/);
      expect(src).toContain("isError");
      expect(src).toContain('role="alert"');
      expect(src).toContain("(error as any)?.status === 403");
      expect(src).toContain("selectedLogForDetails.beforeJson");
      expect(src).toContain("selectedLogForDetails.afterJson");
      expect(src).toContain("selectedLogForDetails.details");
    });

    it("enforces admin/audit permission guard on /tenant/audit-logs hub", () => {
      const src = readCms("app/(workspace)/tenant/audit-logs/page.tsx");
      expect(src).toContain("useCurrentProfile");
      expect(src).toContain("tenant.audit-logs.view");
      expect(src).toContain("tenant.audit.view");
      expect(src).toContain("activity_logs.view");
      expect(src).toContain("Administrator Access Required");
    });

    it("surfaces isError banners and exports full filtered dataset including beforeJson in audit-logs-console-tab.tsx", () => {
      const src = readCms("app/(workspace)/tenant/audit-logs/_tabs/audit-logs-console-tab.tsx");
      expect(src).toContain("isError: isAuditError");
      expect(src).toContain("isError: isLoginError");
      expect(src).toContain("Failed to load admin audit logs");
      expect(src).toContain("Failed to load login history");
      expect(src).toContain("isExportingCsv");
      expect(src).toContain("while (currentPage <= totalPagesAvailable");
      expect(src).toContain('"Before State"');
      expect(src).toContain('"After State / Details"');
      expect(src).toContain("log.beforeJson");
      expect(src).toContain("log.afterJson");
    });
  });

  // =========================================================================
  // 3. P3-CA10-002: Tickets, Tenant Support Hub, Live SLA Tab & SLA Management
  // =========================================================================
  describe("P3-CA10-002: Tickets, Tenant Support admin guard, live SLA telemetry & SLA active switch", () => {
    it("normalizes ticketCode, priority/status casing, adds isError banner, and links to /me/helpdesk in tickets/page.tsx", () => {
      const src = readCms("app/(workspace)/tickets/page.tsx");
      expect(src).toContain("t.ticketCode || t.ticketNo");
      expect(src).toContain(".toUpperCase()");
      expect(src).toContain("priority === 'HIGH' || priority === 'URGENT' || priority === 'CRITICAL'");
      expect(src).toContain("status === 'RESOLVED' || status === 'CLOSED'");
      expect(src).toContain("isError");
      expect(src).toContain('role="alert"');
      expect(src).toContain('href="/me/helpdesk?action=new"');
      expect(src).toContain("/me/helpdesk?ticket=");
    });

    it("guards /tenant/support hub for Workspace Administrators", () => {
      const src = readCms("app/(workspace)/tenant/support/page.tsx");
      expect(src).toContain("useCurrentProfile");
      expect(src).toContain("canAccessTenantSupportHub");
      expect(src).toContain("Workspace Administrator Access Required");
    });

    it("fetches live SLA & platform summary metrics in support-sla-tab.tsx with zero hardcoded fake 99.95% claims", () => {
      const src = readCms("app/(workspace)/tenant/support/_tabs/support-sla-tab.tsx");
      expect(src).toContain('api.get<HelpdeskSlaResponse>("/api/helpdesk/sla-policies")');
      expect(src).toContain('api.get<PlatformSummaryStats>("/api/support/platform/summary/stats")');
      expect(src).not.toContain("99.95% SLA");
      expect(src).not.toContain("&lt; 15 Minutes");
      expect(src).not.toContain("const SLA_TIERS =");
      expect(src).toContain('role="alert"');
    });

    it("adds isError alert banner and interactive active Switch toggle in sla-management/page.tsx", () => {
      const src = readCms("app/(workspace)/sla-management/page.tsx");
      expect(src).toContain('import { Switch } from "@/components/ui/switch"');
      expect(src).toContain("isError");
      expect(src).toContain('role="alert"');
      expect(src).toContain('updateTierField(idx, "active", checked)');
    });
  });

  // =========================================================================
  // 4. P3-CA11-002 & P3-CA11-004: Forms Submission/Verify & Workflow Pages
  // =========================================================================
  describe("P3-CA11-002 & P3-CA11-004: Forms answers/verify wiring & Workflow raw-array/approval-levels pages", () => {
    it("sends answers payload on form submission and verifies statutory archive hashes via live backend API", () => {
      const src = readCms("app/(workspace)/forms/page.tsx");
      expect(src).toContain("api.post(`/forms/${formId}/submit`, { answers: responses })");
      expect(src).toContain("/forms/statutory/immutable-records/${rec.id}/verify");
      expect(src).toContain("res?.verified === true");
      expect(src).toContain("SHA-256 hash mismatch");
    });

    it("unwraps raw arrays, maps triggerEvent/actionType/isActive, and shows isError in workflow-actions/page.tsx", () => {
      const src = readCms("app/(workspace)/workflow-actions/page.tsx");
      expect(src).toContain("if (Array.isArray(res)) return res;");
      expect(src).toContain("r.triggerEvent || r.event");
      expect(src).toContain("r.actionDescription || r.actionType || r.action");
      expect(src).toContain("r.isActive !== false");
      expect(src).toContain("isError");
      expect(src).toContain('role="alert"');
    });

    it("unwraps raw arrays, maps ruleName/executedAt/triggerEvent/entityDetails, and shows isError in workflow-requests/page.tsx", () => {
      const src = readCms("app/(workspace)/workflow-requests/page.tsx");
      expect(src).toContain("if (Array.isArray(res)) return res;");
      expect(src).toContain("l.ruleName || l.rule?.name || l.module");
      expect(src).toContain("l.executedAt || l.createdAt");
      expect(src).toContain("l.triggerEvent");
      expect(src).toContain("l.entityDetails");
      expect(src).toContain("isError");
      expect(src).toContain('role="alert"');
    });

    it("wires workflow-approval-levels/page.tsx to /v1/hr/workflows with real approval tiers and error banner", () => {
      const src = readCms("app/(workspace)/workflow-approval-levels/page.tsx");
      expect(src).toContain('api.get("/v1/hr/workflows")');
      expect(src).not.toContain('api.get("/workflows/dags")');
      expect(src).not.toMatch(/catch\s*\{\s*return\s*\[\];\s*\}/);
      expect(src).toContain("step.approverType");
      expect(src).toContain("step.approverValue");
      expect(src).toContain("step.slaHours");
      expect(src).toContain("isError");
      expect(src).toContain('role="alert"');
    });
  });

  // =========================================================================
  // 5. P3-CA12-003: Notice Board Expanded Roles, Priority Normalization & Safe Dept Rendering
  // =========================================================================
  describe("P3-CA12-003: Notice Board expanded admin roles, safe department rendering & error UI", () => {
    it("expands isAdmin roles, normalizes priority values, safely renders targetDepartment object/name, and surfaces errors", () => {
      const src = readCms("app/(workspace)/notice-board/page.tsx");
      expect(src).toContain('"workspace_admin"');
      expect(src).toContain('"owner"');
      expect(src).toContain('"company_admin"');
      expect(src).toContain('"manager"');
      expect(src).toContain("normalizeNoticePriority");
      expect(src).toContain("resolveTargetDepartmentLabel");
      expect(src).toContain("notice.targetDepartmentName");
      expect(src).not.toMatch(/catch\s*\{\s*return\s*\[\];\s*\}/);
      expect(src).toContain("isError");
      expect(src).toContain('role="alert"');
    });
  });
});
