import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-15: Support Operations & Platform Maintenance Backend Hardening", () => {
  let superSrc = "";
  let supportSrc = "";
  let commonFlowsSrc = "";
  let hrmExtSrc = "";

  beforeAll(() => {
    superSrc = fs.readFileSync(path.resolve(__dirname, "../routes/super.routes.ts"), "utf8");
    supportSrc = fs.readFileSync(path.resolve(__dirname, "../routes/platform-support.routes.ts"), "utf8");
    commonFlowsSrc = fs.readFileSync(path.resolve(__dirname, "../routes/common-flows.routes.ts"), "utf8");
    hrmExtSrc = fs.readFileSync(path.resolve(__dirname, "../routes/hrm-extensions.routes.ts"), "utf8");
  });

  it("P2-SA15-001: removes fake DEFAULT_AGENTS auto-seeding and rejects unmapped cron jobs with 501 instead of fake latency", () => {
    const getAgentsIdx = superSrc.indexOf('superRouter.get("/support/agents"');
    const postAgentsIdx = superSrc.indexOf('superRouter.post("/support/agents"');
    const getAgentsBlock = superSrc.slice(getAgentsIdx, postAgentsIdx);
    expect(getAgentsBlock).not.toContain("DEFAULT_AGENTS");
    expect(getAgentsBlock).not.toContain("prisma.cmsPage.upsert");

    expect(hrmExtSrc).toContain('code: "UNMAPPED_CRON_JOB"');
    expect(hrmExtSrc).toContain("res.status(501)");
    expect(hrmExtSrc).not.toContain("Math.floor(100 + Math.random() * 200)");
  });

  it("P2-SA15-002: accepts full UI payload fields in PUT handlers for support agents, SLA policies, and escalation rules", () => {
    const putAgentIdx = superSrc.indexOf('superRouter.put("/support/agents/:id"');
    const delAgentIdx = superSrc.indexOf('superRouter.delete("/support/agents/:id"');
    const putAgentBlock = superSrc.slice(putAgentIdx, delAgentIdx);
    expect(putAgentBlock).toContain("availability");
    expect(putAgentBlock).toContain("ticketsAssigned");
    expect(putAgentBlock).toContain("ticketsResolved");

    const putSlaIdx = superSrc.indexOf('superRouter.put("/support/sla-policies/:id"');
    const delSlaIdx = superSrc.indexOf('superRouter.delete("/support/sla-policies/:id"');
    const putSlaBlock = superSrc.slice(putSlaIdx, delSlaIdx);
    expect(putSlaBlock).toContain("firstResponseTime");
    expect(putSlaBlock).toContain("resolutionTime");
    expect(putSlaBlock).toContain("escalationTime");
    expect(putSlaBlock).toContain("escalatesTo");

    const putEscIdx = superSrc.indexOf('superRouter.put("/support/escalation-rules/:id"');
    const delEscIdx = superSrc.indexOf('superRouter.delete("/support/escalation-rules/:id"');
    const putEscBlock = superSrc.slice(putEscIdx, delEscIdx);
    expect(putEscBlock).toContain("triggerType");
    expect(putEscBlock).toContain("condition");
    expect(putEscBlock).toContain("escalationLevel");
    expect(putEscBlock).toContain("escalatesTo");
    expect(putEscBlock).toContain("timeThreshold");
    expect(putEscBlock).toContain("actionType");
  });

  it("P2-SA15-003: bounds platform support tickets, persists adminNotes, audits POST routes, and invalidates caches on addon activation", () => {
    expect(supportSrc).toContain("pagination.limit : 200");
    expect(supportSrc).toContain("adminNotes");
    expect(supportSrc).toContain('action: "PLATFORM_TICKET_CREATED"');
    expect(supportSrc).toContain('action: "PLATFORM_TICKET_MESSAGE_POSTED"');
    expect(supportSrc).toContain("invalidateAuthCache(undefined, ticket.tenantId)");
    expect(supportSrc).toContain("invalidateCmsAddonsCache");
    expect(supportSrc).toContain('broadcastToTenant(ticket.tenantId, "addon:updated"');
  });

  it("P2-SA15-005: bounds tenant lookup in GET /super/bug-reports and mounts superAuditMiddleware on systemMaintenanceRouter", () => {
    const bugIdx = commonFlowsSrc.indexOf('commonFlowsSuperBugReportsRouter.get("/",');
    expect(bugIdx).toBeGreaterThan(-1);
    const bugBlock = commonFlowsSrc.slice(bugIdx, bugIdx + 900);
    expect(bugBlock).toContain("take: 500");
    expect(bugBlock).toContain("tenantIds.slice(0, 500)");

    expect(hrmExtSrc).toContain('systemMaintenanceRouter.use(requireAuth, superAuditMiddleware("system-maintenance"))');
  });
});
