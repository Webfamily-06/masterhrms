import fs from "fs";
import path from "path";
import { describe, expect, it, vi } from "vitest";
import { WorkflowOutboxConsumerService } from "../services/workflow-outbox-consumer.service";
import { resolveHrDashboardDateWindow } from "../routes/hr-dashboard.routes";

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

describe("Target 1 Batch 1 — FIX-030 (Workflow Outbox Sync), FIX-044 (Expense OCR), FIX-045 (HR Dashboard & Alerts)", () => {
  describe("FIX-030: WorkflowOutboxConsumerService transactional idempotent sync", () => {
    function createMockDomainDb() {
      const state = {
        leave: new Map<string, any>([
          ["lv-1", { id: "lv-1", tenantId: "t-1", status: "pending" }],
          ["lv-other", { id: "lv-other", tenantId: "t-2", status: "pending" }],
        ]),
        expense: new Map<string, any>([
          ["exp-1", { id: "exp-1", tenantId: "t-1", status: "submitted" }],
        ]),
        exit: new Map<string, any>([
          ["ex-1", { id: "ex-1", tenantId: "t-1", status: "pending_approval" }],
        ]),
      };

      const makeUpdateMany = (bucket: Map<string, any>) =>
        vi.fn(async ({ where, data }: any) => {
          const rec = bucket.get(where.id);
          if (!rec || rec.tenantId !== where.tenantId) return { count: 0 };
          if (where.status?.notIn?.includes(rec.status)) return { count: 0 };
          bucket.set(where.id, { ...rec, ...data });
          return { count: 1 };
        });

      return {
        state,
        db: {
          leaveRequest: { updateMany: makeUpdateMany(state.leave) },
          expenseClaim: { updateMany: makeUpdateMany(state.expense) },
          employeeExit: { updateMany: makeUpdateMany(state.exit) },
          auditLog: { create: vi.fn(async () => ({ id: "aud-1" })) },
        },
      };
    }

    it("syncs LeaveRequest, ExpenseClaim & EmployeeExit approvals/rejections idempotently with tenant isolation", async () => {
      const { state, db } = createMockDomainDb();

      // 1. Cross-tenant event rejected cleanly (0 updates)
      const crossTenant = await WorkflowOutboxConsumerService.consumeWorkflowEvent(
        {
          tenantId: "t-1",
          eventType: "workflow.approved",
          entityType: "LeaveRequest",
          entityId: "lv-other",
          actorId: "mgr-1",
        },
        db
      );
      expect(crossTenant.applied).toBe(false);
      expect(state.leave.get("lv-other").status).toBe("pending");

      // 2. Valid Leave approval transitions pending -> approved; duplicate replay is idempotent no-op
      const lvFirst = await WorkflowOutboxConsumerService.consumeWorkflowEvent(
        {
          tenantId: "t-1",
          eventType: "workflow.approved",
          entityType: "LeaveRequest",
          entityId: "lv-1",
          actorId: "mgr-1",
        },
        db
      );
      expect(lvFirst).toMatchObject({ handled: true, applied: true, domain: "LeaveRequest", targetStatus: "approved" });
      expect(state.leave.get("lv-1").status).toBe("approved");

      const lvReplay = await WorkflowOutboxConsumerService.consumeWorkflowEvent(
        {
          tenantId: "t-1",
          eventType: "workflow.rejected",
          entityType: "LeaveRequest",
          entityId: "lv-1",
          actorId: "mgr-2",
        },
        db
      );
      expect(lvReplay.applied).toBe(false);
      expect(state.leave.get("lv-1").status).toBe("approved");

      // 3. Expense rejection transitions submitted -> rejected
      const expRej = await WorkflowOutboxConsumerService.consumeWorkflowEvent(
        {
          tenantId: "t-1",
          eventType: "workflow.rejected",
          entityType: "ExpenseClaim",
          entityId: "exp-1",
          actorId: "fin-1",
        },
        db
      );
      expect(expRej).toMatchObject({ handled: true, applied: true, domain: "ExpenseClaim", targetStatus: "rejected" });
      expect(state.expense.get("exp-1").status).toBe("rejected");

      // 4. Resignation approval transitions pending_approval -> serving_notice
      const exitApp = await WorkflowOutboxConsumerService.consumeWorkflowEvent(
        {
          tenantId: "t-1",
          eventType: "workflow.approved",
          entityType: "Resignation",
          entityId: "ex-1",
          actorId: "hr-1",
        },
        db
      );
      expect(exitApp).toMatchObject({ handled: true, applied: true, domain: "EmployeeExit", targetStatus: "serving_notice" });
      expect(state.exit.get("ex-1").status).toBe("serving_notice");

      // 5. OutboxService wires consumer before marking PROCESSED
      const outboxSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/services/outbox.service.ts"), "utf8");
      expect(outboxSrc).toContain("WorkflowOutboxConsumerService.consumeWorkflowEvent(event, db)");
    });
  });

  describe("FIX-044: CMS OCR Receipt Upload & Mobile R2 Receipt Upload", () => {
    it("wires CMS expenses claim modal to /expenses/claims/upload-receipt and mobile submit-claim to R2 uploadExpenseReceipt", () => {
      const cmsExpSrc = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/app/(workspace)/expenses/page.tsx"), "utf8");
      const mobSheetSrc = fs.readFileSync(path.join(REPO_ROOT, "mobile-app/app/sheets/submit-claim.tsx"), "utf8");
      const mobApiSrc = fs.readFileSync(path.join(REPO_ROOT, "mobile-app/services/hrms-api.ts"), "utf8");

      expect(cmsExpSrc).toContain('api.upload("/expenses/claims/upload-receipt", fd)');
      expect(cmsExpSrc).toContain("handleOcrReceiptUpload");
      expect(cmsExpSrc).toContain("Retry Upload");
      expect(mobSheetSrc).toContain("hrmsApi.uploadExpenseReceipt");
      expect(mobSheetSrc).not.toContain("receiptUrl: receipt?.dataUrl");
      expect(mobApiSrc).toContain("async uploadExpenseReceipt(");
    });
  });

  describe("FIX-045: HR Dashboard dateRange + payroll.history shape & Notification Drawer .data alignment", () => {
    it("resolves explicit from/to and preset dateRange windows accurately", () => {
      const now = new Date("2026-06-15T12:00:00.000Z");

      const explicit = resolveHrDashboardDateWindow({ from: "2026-06-01", to: "2026-06-10" }, now);
      expect(explicit.startDate.toISOString().slice(0, 10)).toBe("2026-06-01");
      expect(explicit.endDate.toISOString().slice(0, 10)).toBe("2026-06-10");
      expect(explicit.trendDays).toBe(10);

      const week = resolveHrDashboardDateWindow({ dateRange: "last_7_days" }, now);
      expect(week.startDate.toISOString().slice(0, 10)).toBe("2026-06-09");
      expect(week.trendDays).toBe(7);

      const ytd = resolveHrDashboardDateWindow({ dateRange: "ytd" }, now);
      expect(ytd.startDate.toISOString().slice(0, 10)).toBe("2026-01-01");
      expect(ytd.trendDays).toBe(14);
    });

    it("returns structured payroll.history objects and reads retailAlertsData.data in Notification Drawer", () => {
      const dashRouteSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/routes/hr-dashboard.routes.ts"), "utf8");
      const drawerSrc = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/components/realtime-notification-drawer.tsx"),
        "utf8"
      );

      expect(dashRouteSrc).toContain("resolveHrDashboardDateWindow");
      expect(dashRouteSrc).toContain("totalNet: net,");
      expect(drawerSrc).toContain("Array.isArray(retailAlertsData?.data)");
    });
  });
});
