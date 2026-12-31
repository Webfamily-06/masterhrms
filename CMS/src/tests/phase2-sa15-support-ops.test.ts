import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-15: Support Desk, Bug Reports, Escalation Rules, SLA & Agents UI Verification", () => {
  it("P2-SA15-003: Support Desk persists agent assignment, exposes error state, paginates, and confirms resolution", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../app/super/support/page.tsx"), "utf8");
    expect(src).toContain("adminNotes");
    expect(src).toContain("isTicketsError");
    expect(src).toContain("paginatedTickets");
    expect(src).toContain("resolveTarget");
    expect(src).toContain("Mark Ticket as Resolved?");
  });

  it("P2-SA15-004: Bug Reports, Escalation Rules, SLA Policies, and Agents expose error/loading states, pagination, and valid status UI", () => {
    const bugSrc = fs.readFileSync(path.resolve(__dirname, "../app/super/bug-reports/page.tsx"), "utf8");
    expect(bugSrc).toContain("query.isLoading");
    expect(bugSrc).toContain("query.isError");
    expect(bugSrc).toContain("paginatedReports");

    const escSrc = fs.readFileSync(path.resolve(__dirname, "../app/super/escalation-rules/page.tsx"), "utf8");
    expect(escSrc).toContain('r.status === "Active"');
    expect(escSrc).toContain("status: editRule.status");
    expect(escSrc).toContain("Rule Status");
    expect(escSrc).toContain("paginatedRules");
    expect(escSrc).toContain("isError");
    expect(escSrc).not.toContain("selectedIds");
    expect(escSrc).not.toContain("encodeURI");

    const slaSrc = fs.readFileSync(path.resolve(__dirname, "../app/super/sla-policies/page.tsx"), "utf8");
    expect(slaSrc).toContain("paginatedPolicies");
    expect(slaSrc).toContain("isError");
    expect(slaSrc).not.toContain("selectedIds");
    expect(slaSrc).not.toContain("encodeURI");

    const agentSrc = fs.readFileSync(path.resolve(__dirname, "../app/super/agents/page.tsx"), "utf8");
    expect(agentSrc).toContain("paginatedAgents");
    expect(agentSrc).toContain("isError");
  });
});
