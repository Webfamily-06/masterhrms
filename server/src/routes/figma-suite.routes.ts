import { Router, Response } from "express";
import crypto from "crypto";
import speakeasy from "speakeasy";
import { rawPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireHrOrAdmin, isHrOrAdminUser } from "../middleware/hr-rbac.middleware";
import { FileAclService } from "../services/files/file-acl.service";
import { requireTenantAdmin } from "../lib/super-audit";
import { resolveTenantId } from "../lib/tenant";
import { AuditService } from "../services/audit.service";
import { EmployeeChangeRequestService } from "../services/employee-change-request.service";
import { hasAnyMappedPermission, matchesPermissionCode } from "../lib/permission-matcher";
import { LeaveService, LeaveHttpError } from "../services/leave.service";
import { LeaveEncashmentCompOffService } from "../services/leave-encashment-compoff.service";
import { AttendanceService } from "../services/attendance.service";
import { WorkflowService } from "../services/workflow.service";
import { LifecycleService } from "../services/lifecycle.service";
import { verifyOtpCode } from "../lib/otp";
import { copilotAgentRouter } from "./hr-copilot-1on1.routes";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const figmaSuiteRouter = Router();
figmaSuiteRouter.use("/copilot", copilotAgentRouter);
figmaSuiteRouter.use(requireAuth, resolveTenantContext);

// M-P0-05: Enforce HR/Admin RBAC on tenant-wide sourcing, AI agent governance, and unified approval inbox routes
const requireHrSuiteAccess = requireHrOrAdmin({
  allowedPermissions: ["hrm.approvals.manage", "hrm.recruitment.manage", "hrm.payroll.manage"],
  allowedRoles: ["recruiter", "talent_acquisition", "recruitment_manager", "payroll_admin", "payroll_manager"],
  deniedMessage: "Access denied: HR Administrator or Manager privileges are required.",
});

figmaSuiteRouter.use("/sourcing", requireHrSuiteAccess);
figmaSuiteRouter.use("/agents", requireHrSuiteAccess);
figmaSuiteRouter.use("/inbox/unified", requireHrSuiteAccess);

// ---------------------------------------------------------------------------
// Generic Tenant Setting JSON Store Helper
// ---------------------------------------------------------------------------
async function readTenantSetting<T>(tenantId: string, group: string, key: string, fallback: T): Promise<T> {
  const row = await rawPrisma.setting.findUnique({
    where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key } },
  });
  if (!row || row.valueJson === null || row.valueJson === undefined) return fallback;
  return row.valueJson as unknown as T;
}

async function writeTenantSetting<T>(
  tenantId: string,
  group: string,
  key: string,
  value: T,
  updatedBy?: string
): Promise<T> {
  await rawPrisma.setting.upsert({
    where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key } },
    create: {
      scope: "TENANT",
      scopeId: tenantId,
      group,
      key,
      valueJson: value as any,
      valueType: Array.isArray(value) ? "array" : typeof value,
      updatedBy: updatedBy || null,
    },
    update: {
      group,
      valueJson: value as any,
      valueType: Array.isArray(value) ? "array" : typeof value,
      updatedBy: updatedBy || null,
      version: { increment: 1 },
    },
  });
  return value;
}

async function resolveActorEmployee(tenantId: string, req: AuthRequest) {
  const userId = req.user?.userId || (req.user as any)?.id;
  if (!userId) return null;
  return rawPrisma.employee.findFirst({
    where: { tenantId, userId },
    select: { id: true, firstName: true, lastName: true, email: true, departmentId: true, branchId: true, dateOfBirth: true },
  });
}

// ===========================================================================
// 1. AI-HR & RECRUITMENT SUITE (Sourcing, Collections, Contacts, Sequences, Agents)
// ===========================================================================

figmaSuiteRouter.post("/sourcing/search", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const {
      prompt = "",
      skipInOrg = true,
      visibility = "team",
      sharedContext = "",
    } = req.body || {};

    const tokens = String(prompt)
      .toLowerCase()
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);

    const [candidates, employees, contacts] = await Promise.all([
      rawPrisma.jobCandidate.findMany({
        where: { tenantId },
        include: { jobPosting: { select: { title: true, department: { select: { name: true } } } } },
        take: 100,
        orderBy: { createdAt: "desc" },
      }),
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /sourcing/search (employee) requires complete scoped set for transactional/business integrity
      rawPrisma.employee.findMany({
        where: { tenantId, status: "active" },
        select: { id: true, email: true, firstName: true, lastName: true, position: true },
      }),
      readTenantSetting<any[]>(tenantId, "figma_sourcing", "sourcing_contacts", []),
    ]);

    const activeEmails = new Set(employees.map((e) => e.email.toLowerCase()));
    const pool = [
      ...candidates.map((c: any) => ({
        id: c.id,
        sourceType: "ats",
        name: c.fullName || c.email,
        email: c.email,
        title: c.jobPosting?.title || "Candidate",
        department: c.jobPosting?.department?.name || "",
        skills: c.skills || "",
        location: c.location || "Remote",
        stage: c.stage || "applied",
        linkedinUrl: c.portfolioUrl || "",
      })),
      ...contacts.map((c: any) => ({
        id: c.id,
        sourceType: c.sourceType || "sourced",
        name: c.name,
        email: c.email,
        title: c.title || "",
        department: c.company || "",
        skills: c.skills || c.notes || "",
        location: c.location || "Remote",
        stage: c.stage || "Sourced",
        linkedinUrl: c.linkedinUrl || "",
      })),
    ];

    const filtered = pool.filter((item) => {
      if (skipInOrg && item.email && activeEmails.has(item.email.toLowerCase())) {
        return false;
      }
      return true;
    });

    const scored = filtered.map((item) => {
      const hay = `${item.name} ${item.title} ${item.department} ${item.skills} ${item.location}`.toLowerCase();
      let hits = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) hits += 1;
      }
      const matchScore = tokens.length === 0 ? 84 : Math.min(99, Math.max(48, Math.round(52 + (hits / tokens.length) * 47)));
      return { ...item, matchScore, matchedTokens: hits };
    });

    scored.sort((a, b) => b.matchScore - a.matchScore);

    const history = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "sourcing_search_history", []);
    const searchEntry = {
      id: crypto.randomUUID(),
      prompt: String(prompt).trim() || "All available talent",
      skipInOrg: Boolean(skipInOrg),
      visibility,
      sharedContext: String(sharedContext || ""),
      resultCount: scored.length,
      topMatch: scored[0]?.matchScore || 0,
      createdBy: req.user?.email || "HR",
      createdAt: new Date().toISOString(),
    };
    await writeTenantSetting(
      tenantId,
      "figma_sourcing",
      "sourcing_search_history",
      [searchEntry, ...history].slice(0, 30),
      req.user?.userId
    );

    return res.json({ matches: scored.slice(0, 40), searchEntry });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.get("/sourcing/history", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const history = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "sourcing_search_history", []);
    return res.json({ history });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.get("/sourcing/collections", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const collections = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "sourcing_collections", []);
    return res.json({ collections });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/sourcing/collections", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, description = "", visibility = "team", attributes = [] } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: "Collection name is required" });
    const existing = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "sourcing_collections", []);
    const created = {
      id: crypto.randomUUID(),
      name: String(name).trim(),
      description: String(description),
      visibility,
      attributes: Array.isArray(attributes) ? attributes : ["Email Verified", "Stage", "Priority"],
      members: [],
      createdAt: new Date().toISOString(),
      createdBy: req.user?.email || "Recruiter",
    };
    const next = [created, ...existing];
    await writeTenantSetting(tenantId, "figma_sourcing", "sourcing_collections", next, req.user?.userId);
    return res.status(201).json({ collection: created });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/sourcing/collections/:id/members", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const collections = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "sourcing_collections", []);
    const idx = collections.findIndex((c) => c.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Collection not found" });
    const member = {
      id: req.body?.id || crypto.randomUUID(),
      name: req.body?.name || "Unnamed Candidate",
      email: req.body?.email || "",
      title: req.body?.title || "",
      company: req.body?.company || "",
      location: req.body?.location || "",
      linkedinUrl: req.body?.linkedinUrl || "",
      stage: req.body?.stage || "Sourced",
      notes: req.body?.notes || "",
      addedAt: new Date().toISOString(),
    };
    const existingMembers = Array.isArray(collections[idx].members) ? collections[idx].members : [];
    collections[idx].members = [member, ...existingMembers.filter((m: any) => m.email !== member.email || !member.email)];
    await writeTenantSetting(tenantId, "figma_sourcing", "sourcing_collections", collections, req.user?.userId);
    return res.json({ collection: collections[idx] });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.get("/sourcing/contacts", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const contacts = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "sourcing_contacts", []);
    return res.json({ contacts });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/sourcing/contacts", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { mode = "manual", name, email, linkedinUrl, title, company, location, phone, skills } = req.body || {};
    let derivedName = String(name || "").trim();
    let derivedCompany = String(company || "").trim();
    let derivedEmail = String(email || "").trim();

    if (mode === "url" && linkedinUrl && !derivedName) {
      const slugMatch = String(linkedinUrl).match(/\/in\/([^/?#]+)/i);
      const slug = slugMatch ? slugMatch[1].replace(/[-_0-9]+$/g, "").replace(/-/g, " ") : "LinkedIn Profile";
      derivedName = slug
        .split(" ")
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
      derivedCompany = derivedCompany || "External Profile";
    }
    if (!derivedName) return res.status(400).json({ error: "Candidate name or profile URL is required" });

    const contact = {
      id: crypto.randomUUID(),
      sourceType: mode === "url" ? "linkedin_url" : "manual",
      name: derivedName,
      email: derivedEmail,
      phone: phone || "",
      title: title || "Candidate",
      company: derivedCompany,
      location: location || "Remote",
      skills: skills || "",
      linkedinUrl: linkedinUrl || "",
      enriched: Boolean(derivedEmail),
      stage: "Sourced",
      createdAt: new Date().toISOString(),
    };

    const contacts = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "sourcing_contacts", []);
    const next = [contact, ...contacts];
    await writeTenantSetting(tenantId, "figma_sourcing", "sourcing_contacts", next, req.user?.userId);
    return res.status(201).json({ contact });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/sourcing/contacts/:id/enrich", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const contacts = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "sourcing_contacts", []);
    const idx = contacts.findIndex((c) => c.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Contact not found" });
    const c = contacts[idx];
    const parts = String(c.name || "candidate").toLowerCase().replace(/[^a-z\s]/g, "").trim().split(/\s+/);
    const first = parts[0] || "talent";
    const last = parts[1] || "profile";
    const domain = String(c.company || "company.com")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 18) || "company";
    contacts[idx] = {
      ...c,
      email: c.email || `${first}.${last}@${domain}.com`,
      linkedinUrl: c.linkedinUrl || `https://www.linkedin.com/in/${first}-${last}`,
      enriched: true,
      enrichedAt: new Date().toISOString(),
    };
    await writeTenantSetting(tenantId, "figma_sourcing", "sourcing_contacts", contacts, req.user?.userId);
    return res.json({ contact: contacts[idx] });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.get("/sourcing/sequences", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const sequences = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "outreach_sequences", []);
    return res.json({ sequences });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/sourcing/sequences", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, targetRole = "Engineering", channel = "email+linkedin", steps = [] } = req.body || {};
    if (!name) return res.status(400).json({ error: "Sequence name is required" });
    const existing = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "outreach_sequences", []);
    const seq = {
      id: crypto.randomUUID(),
      name: String(name).trim(),
      targetRole,
      channel,
      status: "ACTIVE",
      steps: Array.isArray(steps) && steps.length > 0
        ? steps
        : [
            {
              day: 1,
              channel: "email",
              subject: `Exploring ${targetRole} opportunities`,
              body: `Hi {{first_name}}, we noticed your background in ${targetRole} and would love to connect.`,
            },
            {
              day: 3,
              channel: "linkedin",
              subject: "LinkedIn Follow-up",
              body: `Hi {{first_name}}, shared a quick note via email about our ${targetRole} team.`,
            },
          ],
      metrics: { enrolled: 0, opened: 0, replied: 0, interviewed: 0, hired: 0 },
      createdAt: new Date().toISOString(),
    };
    const next = [seq, ...existing];
    await writeTenantSetting(tenantId, "figma_sourcing", "outreach_sequences", next, req.user?.userId);
    return res.status(201).json({ sequence: seq });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/sourcing/sequences/generate-ai", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { role = "Senior Engineer", tone = "warm", valueProp = "high-ownership product team" } = req.body || {};
    return res.json({
      steps: [
        {
          day: 1,
          channel: "email",
          subject: `{{first_name}} — ${role} at our engineering org`,
          body: `Hi {{first_name}},\n\nI saw your work and thought our ${role} role might resonate given our focus on ${valueProp}. Open to a quick 15-min chat this week?`,
        },
        {
          day: 3,
          channel: "linkedin",
          subject: "Connection Request",
          body: `Hi {{first_name}}, reaching out with a ${tone} note regarding our ${role} opening.`,
        },
        {
          day: 7,
          channel: "email",
          subject: `Quick follow-up: ${role}`,
          body: `Hi {{first_name}}, bumping this once in case timing makes sense later this quarter.`,
        },
      ],
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.get("/sourcing/recruiting-agents", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const agents = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "recruiting_agents", []);
    return res.json({ agents });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/sourcing/recruiting-agents", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const {
      name,
      template = "Inbound Passive Sourcer",
      targetRole = "Full-Stack Engineer",
      dailySendCap = 25,
      requireApprovalBeforeInterview = true,
      schedule = "Weekdays 09:00",
    } = req.body || {};
    if (!name) return res.status(400).json({ error: "Agent name is required" });
    const existing = await readTenantSetting<any[]>(tenantId, "figma_sourcing", "recruiting_agents", []);
    const created = {
      id: crypto.randomUUID(),
      name: String(name).trim(),
      template,
      targetRole,
      dailySendCap: Number(dailySendCap) || 25,
      requireApprovalBeforeInterview: Boolean(requireApprovalBeforeInterview),
      schedule,
      status: "RUNNING",
      actionsCount: 0,
      createdAt: new Date().toISOString(),
    };
    await writeTenantSetting(tenantId, "figma_sourcing", "recruiting_agents", [created, ...existing], req.user?.userId);
    return res.status(201).json({ agent: created });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ===========================================================================
// 2. LUMEN HR ENTERPRISE AI GOVERNANCE, 7-DAY UNDO & POLICY ASSISTANT
// ===========================================================================

const DEFAULT_HR_AGENTS = [
  {
    key: "payroll_agent",
    name: "Payroll Agent",
    description: "Checks inputs, matches overtime against signed attendance logs, and flags anomalies before each run.",
    status: "RUNNING",
    maxChangePerPayslip: 15000,
    maxActionsPerRun: 100,
    autoPauseOnUndoCount: 3,
    permissions: ["Read timesheets and payroll inputs", "Correct overtime lines", "Flag missing bank details"],
    restrictedActions: ["Submit payroll without 2FA", "Alter base CTC"],
  },
  {
    key: "leave_agent",
    name: "Leave Agent",
    description: "Checks shift/team coverage and recommends leave approvals when team cover stays above threshold.",
    status: "RUNNING",
    maxChangePerPayslip: 0,
    maxActionsPerRun: 50,
    autoPauseOnUndoCount: 3,
    permissions: ["Check team coverage", "Recommend leave approval when cover >= 85%"],
    restrictedActions: ["Approve unpaid leave overrides"],
  },
  {
    key: "recruiting_agent",
    name: "Recruiting Agent",
    description: "Screens inbound profiles, schedules panels, and checks offer letters against pay band percentiles.",
    status: "RUNNING",
    maxChangePerPayslip: 0,
    maxActionsPerRun: 40,
    autoPauseOnUndoCount: 3,
    permissions: ["Shortlist matches", "Check band percentiles", "Propose interview slots"],
    restrictedActions: ["Send above-band offers without executive sign-off"],
  },
  {
    key: "onboarding_agent",
    name: "Onboarding Agent",
    description: "Tracks checklist completion, laptop provisioning, and chases overdue day-1 verification docs.",
    status: "RUNNING",
    maxChangePerPayslip: 0,
    maxActionsPerRun: 60,
    autoPauseOnUndoCount: 3,
    permissions: ["Assign checklists", "Send welcome nudges", "Track BGV status"],
    restrictedActions: ["Revoke production SSO"],
  },
  {
    key: "policy_assistant",
    name: "Policy Assistant",
    description: "Answers employee policy questions with explicit citations from published HR documents and announcements.",
    status: "PAUSED",
    maxChangePerPayslip: 0,
    maxActionsPerRun: 200,
    autoPauseOnUndoCount: 3,
    permissions: ["Read-only policy search", "Cite company handbook clauses"],
    restrictedActions: ["Write/modify records"],
  },
];

figmaSuiteRouter.get("/agents/overview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const savedConfigs = await readTenantSetting<Record<string, any>>(tenantId, "figma_agents", "hr_agent_configs", {});
    const actionLog = await readTenantSetting<any[]>(tenantId, "figma_agents", "hr_agent_action_log", []);

    const [pendingLeaves, draftRuns, activeCandidates] = await Promise.all([
      rawPrisma.leaveRequest.count({ where: { tenantId, status: "pending" } }),
      rawPrisma.payrollRun.count({ where: { tenantId, approvalStatus: { not: "approved" } } }),
      rawPrisma.jobCandidate.count({ where: { tenantId } }),
    ]);

    const agents = DEFAULT_HR_AGENTS.map((base) => {
      const cfg = savedConfigs[base.key] || {};
      const actionsForAgent = actionLog.filter((a) => a.agentKey === base.key);
      const undoneCount = actionsForAgent.filter((a) => a.status === "Undone").length;
      return {
        ...base,
        ...cfg,
        actions30d: actionsForAgent.length,
        undoneCount,
        liveQueueCount:
          base.key === "leave_agent"
            ? pendingLeaves
            : base.key === "payroll_agent"
            ? draftRuns
            : base.key === "recruiting_agent"
            ? activeCandidates
            : 0,
      };
    });

    return res.json({ agents, actionLog: actionLog.slice(0, 60) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.put("/agents/:agentKey/config", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const savedConfigs = await readTenantSetting<Record<string, any>>(tenantId, "figma_agents", "hr_agent_configs", {});
    savedConfigs[req.params.agentKey] = {
      ...(savedConfigs[req.params.agentKey] || {}),
      status: req.body?.status,
      maxChangePerPayslip: Number(req.body?.maxChangePerPayslip ?? 15000),
      maxActionsPerRun: Number(req.body?.maxActionsPerRun ?? 100),
      autoPauseOnUndoCount: Number(req.body?.autoPauseOnUndoCount ?? 3),
      updatedAt: new Date().toISOString(),
    };
    await writeTenantSetting(tenantId, "figma_agents", "hr_agent_configs", savedConfigs, req.user?.userId);
    return res.json({ config: savedConfigs[req.params.agentKey] });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/agents/actions/record", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const {
      agentKey = "payroll_agent",
      agentName = "Payroll Agent",
      actionText,
      evidence = "Verified against live database records",
      status = "Waiting",
    } = req.body || {};
    if (!actionText) return res.status(400).json({ error: "actionText is required" });
    const log = await readTenantSetting<any[]>(tenantId, "figma_agents", "hr_agent_action_log", []);
    const item = {
      id: crypto.randomUUID(),
      agentKey,
      agentName,
      actionText,
      evidence,
      status,
      approvedBy: status === "Done" ? req.user?.email || "HR Admin" : null,
      reversibleUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
    };
    await writeTenantSetting(tenantId, "figma_agents", "hr_agent_action_log", [item, ...log].slice(0, 150), req.user?.userId);
    return res.status(201).json({ action: item });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/agents/actions/:id/undo", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const log = await readTenantSetting<any[]>(tenantId, "figma_agents", "hr_agent_action_log", []);
    const idx = log.findIndex((a) => a.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Agent action not found" });

    const target = log[idx];
    if (new Date(target.reversibleUntil).getTime() < Date.now()) {
      return res.status(400).json({ error: "7-day reversal window has expired for this action." });
    }
    log[idx] = {
      ...target,
      status: "Undone",
      undoneAt: new Date().toISOString(),
      undoneBy: req.user?.email || "HR Admin",
      undoReason: req.body?.reason || "Manual HR reversal",
    };
    await writeTenantSetting(tenantId, "figma_agents", "hr_agent_action_log", log, req.user?.userId);

    // Check 7-day auto-pause threshold
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const savedConfigs = await readTenantSetting<Record<string, any>>(tenantId, "figma_agents", "hr_agent_configs", {});
    const cfg = savedConfigs[target.agentKey] || { autoPauseOnUndoCount: 3 };
    const recentUndos = log.filter(
      (a) => a.agentKey === target.agentKey && a.status === "Undone" && new Date(a.undoneAt || a.createdAt).getTime() >= weekAgo
    ).length;

    let autoPaused = false;
    if (recentUndos >= Number(cfg.autoPauseOnUndoCount || 3)) {
      savedConfigs[target.agentKey] = { ...cfg, status: "PAUSED", pausedReason: "Auto-paused: 7-day undo limit reached" };
      await writeTenantSetting(tenantId, "figma_agents", "hr_agent_configs", savedConfigs, req.user?.userId);
      autoPaused = true;
    }

    await AuditService.log({
      tenantId,
      actorId: req.user?.userId || "hr_admin",
      action: "AI_AGENT_ACTION_UNDONE",
      entityType: "AiAgentAction",
      entityId: target.id,
      details: { agentKey: target.agentKey, autoPaused },
    });

    return res.json({ action: log[idx], autoPaused });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/policy-assistant/ask", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const q = String(req.body?.question || "").trim();
    if (!q) return res.status(400).json({ error: "Question is required" });

    const [docs, announcements, leavePolicies] = await Promise.all([
      rawPrisma.companyDocument.findMany({
        where: { tenantId },
        select: { id: true, title: true, notes: true, category: true, updatedAt: true },
        take: 15,
        orderBy: { updatedAt: "desc" },
      }),
      rawPrisma.announcement.findMany({
        where: { tenantId, status: "published" },
        select: { id: true, title: true, summary: true, content: true },
        take: 10,
        orderBy: { publishDate: "desc" },
      }),
      rawPrisma.leavePolicy.findMany({ where: { tenantId }, take: 10 }),
    ]);

    const lower = q.toLowerCase();
    const sources: Array<{ title: string; type: string; snippet: string }> = [];
    for (const d of docs) {
      if (lower.split(/\s+/).some((w) => w.length > 2 && `${d.title} ${d.notes || ""}`.toLowerCase().includes(w))) {
        sources.push({ title: d.title, type: "Document", snippet: (d.notes || "Published HR policy").slice(0, 140) });
      }
    }
    for (const a of announcements) {
      if (lower.split(/\s+/).some((w) => w.length > 2 && `${a.title} ${a.content}`.toLowerCase().includes(w))) {
        sources.push({ title: a.title, type: "Announcement", snippet: (a.summary || a.content).slice(0, 140) });
      }
    }

    const answer =
      sources.length > 0
        ? `Based on your organization's published HR records (${sources.map((s) => s.title).slice(0, 2).join(", ")}), please review the cited clause below. Leave policies currently define ${leavePolicies.length} active configuration rule(s).`
        : `No exact document title match found for "${q}", however ${docs.length} company document(s) and ${leavePolicies.length} leave policy rule(s) are active in your HR repository. Contact People Ops via Ask Payroll or HR Helpdesk for formal exceptions.`;

    return res.json({ answer, citations: sources.slice(0, 4) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ===========================================================================
// 3. UNIFIED CROSS-MODULE DECISION INBOX (Lumen HR Flow 03)
// ===========================================================================

figmaSuiteRouter.get("/inbox/unified", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const canViewSensitive = Boolean(
      req.user?.roles?.includes("super_admin") ||
      matchesPermissionCode("hrm.employees.view_sensitive", req.user?.permissions || [])
    );

    const rawPage = req.query.page !== undefined ? Number(req.query.page) : null;
    const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : null;
    const isPaginatedRequest = (rawPage !== null && Number.isFinite(rawPage)) || (rawLimit !== null && Number.isFinite(rawLimit));
    const safeLimit = Math.min(Math.max(Number.isFinite(rawLimit) && rawLimit ? Math.trunc(rawLimit) : 100, 1), 200);
    const safePage = Math.max(Number.isFinite(rawPage) && rawPage ? Math.trunc(rawPage) : 1, 1);
    const perSourceTake = Math.min(Math.max(safeLimit, 50), 100);

    const [
      leaves,
      overtime,
      regularizations,
      swaps,
      payrollRuns,
      offers,
      approvals,
      expiringDocs,
      profileChangesRes,
      decisionAudits,
      wfhRequests,
      timesheets,
      assetRequests,
      encashmentAndCompOffs,
      helpdeskTickets,
      expenseClaims,
      employeeExits,
    ] = await Promise.all([
      rawPrisma.leaveRequest.findMany({
        where: { tenantId },
        include: { employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } }, leaveType: true },
        orderBy: { createdAt: "desc" },
        take: perSourceTake,
      }),
      rawPrisma.overtimeRequest.findMany({
        where: { tenantId },
        include: { employee: { select: { firstName: true, lastName: true } } },
        orderBy: { createdAt: "desc" },
        take: perSourceTake,
      }),
      rawPrisma.attendanceRegularization.findMany({
        where: { tenantId },
        include: { employee: { select: { firstName: true, lastName: true } } },
        orderBy: { createdAt: "desc" },
        take: perSourceTake,
      }),
      rawPrisma.shiftSwapRequest.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: perSourceTake,
      }),
      rawPrisma.payrollRun.findMany({
        where: { tenantId },
        orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
        take: Math.min(perSourceTake, 50),
      }),
      rawPrisma.candidateOffer.findMany({
        where: { tenantId },
        include: { candidate: { select: { fullName: true } } },
        orderBy: { createdAt: "desc" },
        take: perSourceTake,
      }),
      rawPrisma.approvalRequest.findMany({
        where: { tenantId },
        include: { workflow: true },
        orderBy: { createdAt: "desc" },
        take: perSourceTake,
      }),
      rawPrisma.employee.findMany({
        where: { tenantId, status: "active", OR: [{ bankAccount: null }, { bankAccount: "" }] },
        select: { id: true, firstName: true, lastName: true, employeeCode: true },
        take: 25,
      }),
      EmployeeChangeRequestService.listHrRequests(tenantId, {
        status: "ALL",
        page: 1,
        limit: perSourceTake,
        canViewSensitive,
      }),
      rawPrisma.auditLog.findMany({
        where: {
          tenantId,
          OR: [
            { action: { startsWith: "UNIFIED_INBOX_" } },
            { action: { startsWith: "PROFILE_CHANGE_REQUEST_" } },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      rawPrisma.wfhRequest?.findMany
        ? rawPrisma.wfhRequest
            .findMany({
              where: { tenantId },
              include: { employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } } },
              orderBy: { createdAt: "desc" },
              take: perSourceTake,
            })
            .catch(() => [])
        : Promise.resolve([]),
      rawPrisma.timesheet?.findMany
        ? rawPrisma.timesheet
            .findMany({
              where: { tenantId },
              include: {
                employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } },
                project: { select: { name: true } },
              },
              orderBy: { createdAt: "desc" },
              take: perSourceTake,
            })
            .catch(() => [])
        : Promise.resolve([]),
      rawPrisma.assetRequest?.findMany
        ? rawPrisma.assetRequest
            .findMany({
              where: { tenantId },
              include: { employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } } },
              orderBy: { requestedAt: "desc" },
              take: perSourceTake,
            })
            .catch(() => [])
        : Promise.resolve([]),
      rawPrisma.leaveEncashmentRequest?.findMany
        ? rawPrisma.leaveEncashmentRequest
            .findMany({
              where: { tenantId },
              include: {
                employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } },
                leaveType: { select: { name: true } },
              },
              orderBy: { createdAt: "desc" },
              take: perSourceTake,
            })
            .catch(() => [])
        : Promise.resolve([]),
      rawPrisma.helpdeskTicket?.findMany
        ? rawPrisma.helpdeskTicket
            .findMany({
              where: {
                tenantId,
                status: { in: ["open", "in_progress", "pending", "escalated", "reopened"] },
              },
              include: { employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } } },
              orderBy: { createdAt: "desc" },
              take: perSourceTake,
            })
            .catch(() => [])
        : Promise.resolve([]),
      rawPrisma.expenseClaim?.findMany
        ? rawPrisma.expenseClaim
            .findMany({
              where: { tenantId },
              include: {
                employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } },
                category: { select: { name: true } },
              },
              orderBy: { createdAt: "desc" },
              take: perSourceTake,
            })
            .catch(() => [])
        : Promise.resolve([]),
      rawPrisma.employeeExit?.findMany
        ? rawPrisma.employeeExit
            .findMany({
              where: { tenantId },
              include: {
                employee: { select: { firstName: true, lastName: true, employeeCode: true, department: { select: { name: true } } } },
              },
              orderBy: { createdAt: "desc" },
              take: perSourceTake,
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const actorIds = Array.from(
      new Set([
        ...decisionAudits.map((a: any) => a.actorId).filter(Boolean),
        ...profileChangesRes.items.map((p: any) => p.reviewedBy).filter(Boolean),
      ])
    ) as string[];

    const actorUsers = actorIds.length
      // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for user in GET /inbox/unified is bounded by parent ID set
      ? await rawPrisma.user.findMany({
          where: { id: { in: actorIds } },
          select: {
            id: true,
            email: true,
            employees: { select: { firstName: true, lastName: true }, take: 1 },
          },
        })
      : [];
    const actorMap = new Map(
      actorUsers.map((u: any) => {
        const emp = u.employees?.[0];
        const fullName = emp ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim() : "";
        return [u.id, fullName || u.email];
      })
    );

    // Build latest decision lookup per entityId so items retain decision actor/comment/timestamp
    const latestAuditByEntity = new Map<string, any>();
    for (const log of decisionAudits) {
      if (log.entityId && !latestAuditByEntity.has(log.entityId)) {
        latestAuditByEntity.set(log.entityId, log);
      }
    }

    const extractAuditDetails = (log: any) => {
      if (!log) return null;
      const meta = (log.afterJson && typeof log.afterJson === "object" ? log.afterJson : {}) as Record<string, any>;
      return {
        decidedAt: log.createdAt,
        decidedBy: (log.actorId && actorMap.get(log.actorId)) || log.actorEmail || log.actorId || "Admin",
        decisionComment: meta.comment || meta.reviewComments || meta.reason || null,
        decisionAction: log.action,
      };
    };

    const items: any[] = [];

    for (const l of leaves) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(l.id));
      items.push({
        id: l.id,
        source: "leave",
        category: "Approvals",
        module: "Time Off",
        title: `${l.employee?.firstName || ""} ${l.employee?.lastName || ""} — ${l.leaveType?.name || "Leave"}`.trim(),
        subtitle: `${new Date(l.startDate).toISOString().slice(0, 10)} to ${new Date(l.endDate).toISOString().slice(0, 10)}`,
        department: l.employee?.department?.name || "Workforce",
        status: String(l.status || "pending").toUpperCase(),
        reason: l.reason || "Time-off request",
        createdAt: l.createdAt,
        decidedAt: l.approvedAt || auditMeta?.decidedAt || null,
        decidedBy: auditMeta?.decidedBy || null,
        decisionComment: l.rejectionReason || auditMeta?.decisionComment || null,
        approvalChain: ["Direct Manager", "People Ops (if >5 days)"],
      });
    }

    for (const o of overtime) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(o.id));
      items.push({
        id: o.id,
        source: "overtime",
        category: "Requests",
        module: "Attendance",
        title: `${o.employee?.firstName || ""} ${o.employee?.lastName || ""} — Overtime (${o.hoursRequested}h)`.trim(),
        subtitle: new Date(o.overtimeDate).toISOString().slice(0, 10),
        department: "Operations",
        status: String(o.status || "pending").toUpperCase(),
        reason: o.reason,
        createdAt: o.createdAt,
        decidedAt: o.reviewedAt || auditMeta?.decidedAt || null,
        decidedBy: (o.reviewedBy && actorMap.get(o.reviewedBy)) || auditMeta?.decidedBy || o.reviewedBy || null,
        decisionComment: o.reviewRemarks || auditMeta?.decisionComment || null,
        approvalChain: ["Shift Lead", "Payroll Admin"],
      });
    }

    for (const r of regularizations) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(r.id));
      items.push({
        id: r.id,
        source: "regularization",
        category: "Requests",
        module: "Attendance",
        title: `${r.employee?.firstName || ""} ${r.employee?.lastName || ""} — Correction`.trim(),
        subtitle: new Date(r.attendanceDate).toISOString().slice(0, 10),
        department: "Attendance",
        status: String(r.status || "pending").toUpperCase(),
        reason: r.reason || "Clock-in/out adjustment",
        createdAt: r.createdAt,
        decidedAt: r.reviewedAt || auditMeta?.decidedAt || null,
        decidedBy: auditMeta?.decidedBy || null,
        decisionComment: r.reviewComments || auditMeta?.decisionComment || null,
        approvalChain: ["Reporting Manager"],
      });
    }

    for (const s of swaps) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(s.id));
      const swapStatusUpper = String(s.status || "pending_peer").toUpperCase();
      items.push({
        id: s.id,
        source: "shift_swap",
        category: "Requests",
        module: "Shifts",
        title: `Shift Swap Request (${new Date(s.shiftDate).toISOString().slice(0, 10)})`,
        subtitle: s.reason,
        department: "Operations",
        status: swapStatusUpper,
        actionable: swapStatusUpper !== "PENDING_PEER",
        requiresPeerAcceptance: swapStatusUpper === "PENDING_PEER",
        reason: s.reason,
        createdAt: s.createdAt,
        decidedAt: s.approvedAt || auditMeta?.decidedAt || null,
        decidedBy: auditMeta?.decidedBy || null,
        decisionComment: s.managerNotes || auditMeta?.decisionComment || null,
        approvalChain: ["Peer Acceptance", "Shift Supervisor"],
      });
    }

    // M-P1-22: WFH Requests
    for (const w of wfhRequests || []) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(w.id));
      const empName = `${w.employee?.firstName || ""} ${w.employee?.lastName || ""}`.trim() || "Employee";
      items.push({
        id: w.id,
        source: "wfh",
        category: "Requests",
        module: "Work From Home",
        title: `${empName} — Work From Home`,
        subtitle: `${new Date(w.fromDate).toISOString().slice(0, 10)} to ${new Date(w.toDate).toISOString().slice(0, 10)}`,
        department: w.employee?.department?.name || "Workforce",
        status: String(w.status || "pending").toUpperCase(),
        reason: w.reason || "Remote work request",
        createdAt: w.createdAt,
        decidedAt: w.reviewedAt || auditMeta?.decidedAt || null,
        decidedBy: (w.reviewedBy && actorMap.get(w.reviewedBy)) || auditMeta?.decidedBy || null,
        decisionComment: w.reviewRemarks || auditMeta?.decisionComment || null,
        approvalChain: ["Reporting Manager", "HR Admin"],
      });
    }

    // M-P1-22: Timesheets
    for (const ts of timesheets || []) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(ts.id));
      const empName = `${ts.employee?.firstName || ""} ${ts.employee?.lastName || ""}`.trim() || "Employee";
      items.push({
        id: ts.id,
        source: "timesheet",
        category: "Requests",
        module: "Timesheets",
        title: `${empName} — Timesheet (${Number(ts.hours || 0)}h)`,
        subtitle: `${new Date(ts.date).toISOString().slice(0, 10)}${ts.project?.name ? ` • ${ts.project.name}` : ""}`,
        department: ts.employee?.department?.name || "Operations",
        status: String(ts.status || "pending").toUpperCase(),
        reason: ts.description || "Logged work hours",
        createdAt: ts.createdAt,
        decidedAt: ts.reviewedAt || auditMeta?.decidedAt || null,
        decidedBy: (ts.reviewedBy && actorMap.get(ts.reviewedBy)) || auditMeta?.decidedBy || null,
        decisionComment: ts.reviewNotes || auditMeta?.decisionComment || null,
        approvalChain: ["Project / Reporting Manager", "HR Payroll"],
      });
    }

    // M-P1-22: Asset Requests
    for (const ar of assetRequests || []) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(ar.id));
      const empName = `${ar.employee?.firstName || ""} ${ar.employee?.lastName || ""}`.trim() || "Employee";
      items.push({
        id: ar.id,
        source: "asset_request",
        category: "Requests",
        module: "Assets",
        title: `${empName} — ${ar.itemName} (×${ar.quantity || 1})`,
        subtitle: `${ar.categoryName || "Equipment"} • Priority: ${ar.priority || "medium"}`,
        department: ar.employee?.department?.name || "IT & Assets",
        status: String(ar.status || "pending").toUpperCase(),
        reason: ar.purpose || "Asset allocation request",
        createdAt: ar.requestedAt,
        decidedAt: ar.reviewedAt || auditMeta?.decidedAt || null,
        decidedBy: ar.reviewedBy || auditMeta?.decidedBy || null,
        decisionComment: ar.adminNotes || auditMeta?.decisionComment || null,
        approvalChain: ["IT / Asset Admin", "HR Operations"],
      });
    }

    // M-P1-22: Leave Encashment & Comp-Off Requests
    for (const ec of encashmentAndCompOffs || []) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(ec.id));
      const empName = `${ec.employee?.firstName || ""} ${ec.employee?.lastName || ""}`.trim() || "Employee";
      const isCompOff = String(ec.type || "").toUpperCase() === "COMP_OFF";
      items.push({
        id: ec.id,
        source: isCompOff ? "comp_off" : "leave_encashment",
        category: "Approvals",
        module: isCompOff ? "Comp-Off" : "Leave Encashment",
        title: `${empName} — ${isCompOff ? "Comp-Off Credit" : "Leave Encashment"} (${Number(ec.days || 0)}d)`,
        subtitle: ec.leaveType?.name || (isCompOff ? "Compensatory Off" : "Paid Leave"),
        department: ec.employee?.department?.name || "Time & Payroll",
        status: String(ec.status || "PENDING").toUpperCase(),
        reason: ec.reason || (isCompOff ? "Comp-Off credit request" : "Leave encashment request"),
        createdAt: ec.createdAt,
        decidedAt: ec.approvedAt || ec.hrApprovedAt || auditMeta?.decidedAt || null,
        decidedBy: auditMeta?.decidedBy || null,
        decisionComment: ec.hrComments || ec.rejectionReason || auditMeta?.decisionComment || null,
        approvalChain: ["Reporting Manager", "HR / Payroll Admin"],
      });
    }

    // M-P1-22: Open HR & Payroll Helpdesk Tickets
    for (const tk of helpdeskTickets || []) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(tk.id));
      const empName = `${tk.employee?.firstName || ""} ${tk.employee?.lastName || ""}`.trim() || "Employee";
      items.push({
        id: tk.id,
        source: "helpdesk_ticket",
        category: "Requests",
        module: "HR Helpdesk",
        title: `${tk.ticketCode ? `[${tk.ticketCode}] ` : ""}${tk.subject}`,
        subtitle: `${empName} • ${tk.category || "HR"} • Priority: ${tk.priority || "medium"}`,
        department: tk.employee?.department?.name || "HR Helpdesk",
        status: String(tk.status || "open").toUpperCase(),
        reason: tk.description || "Employee support ticket",
        createdAt: tk.createdAt,
        decidedAt: tk.resolvedAt || auditMeta?.decidedAt || null,
        decidedBy: tk.assignedAgent || auditMeta?.decidedBy || null,
        decisionComment: tk.resolutionNotes || auditMeta?.decisionComment || null,
        approvalChain: ["HR / Payroll Service Desk"],
      });
    }

    for (const p of payrollRuns) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(p.id));
      items.push({
        id: p.id,
        source: "payroll_run",
        category: "Approvals",
        module: "Payroll",
        title: `Payroll Run ${p.periodMonth}/${p.periodYear} (${p.employeeCount} staff)`,
        subtitle: `Total Gross: ${Number(p.totalAmount || 0).toLocaleString()}`,
        department: "Finance & Payroll",
        status: String(p.approvalStatus || p.status || "draft").toUpperCase(),
        reason: "Monthly payroll release gate",
        createdAt: p.createdAt,
        decidedAt: p.approvedAt || auditMeta?.decidedAt || null,
        decidedBy: p.approvedBy || auditMeta?.decidedBy || null,
        decisionComment: auditMeta?.decisionComment || null,
        approvalChain: ["Payroll Admin Prepare", "CFO / People Ops Approve", "2FA Bank Disbursement"],
      });
    }

    for (const off of offers) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(off.id));
      items.push({
        id: off.id,
        source: "offer",
        category: "Approvals",
        module: "Recruiting",
        title: `Offer — ${(off as any).candidate?.fullName || "Candidate"}`,
        subtitle: `CTC: ${Number(off.annualCtc || 0).toLocaleString()}`,
        department: "Talent",
        status: String(off.status || "draft").toUpperCase(),
        reason: "Candidate offer release approval",
        createdAt: off.createdAt,
        decidedAt: off.approvedAt || auditMeta?.decidedAt || null,
        decidedBy: off.approvedBy || auditMeta?.decidedBy || null,
        decisionComment: off.comments || auditMeta?.decisionComment || null,
        approvalChain: ["Hiring Manager", "People Ops", "Executive (if above band)"],
      });
    }

    for (const a of approvals) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(a.id));
      items.push({
        id: a.id,
        source: "workflow",
        category: "Approvals",
        module: a.entityType,
        title: `${a.workflow?.name || a.entityType} (#${a.entityId.slice(0, 8)})`,
        subtitle: `Step ${a.currentStep}`,
        department: "Workflow",
        status: String(a.status || "PENDING").toUpperCase(),
        reason: "Workflow approval item",
        createdAt: a.createdAt,
        decidedAt: a.completedAt || auditMeta?.decidedAt || null,
        decidedBy: auditMeta?.decidedBy || null,
        decisionComment: auditMeta?.decisionComment || null,
        approvalChain: ["Workflow Step " + a.currentStep],
      });
    }

    for (const pc of profileChangesRes.items) {
      const empName = pc.employee
        ? `${pc.employee.firstName || ""} ${pc.employee.lastName || ""}`.trim()
        : "Employee";
      const categoryLabel = String(pc.fieldCategory || "profile").replace(/_/g, " ");
      const changedKeys = pc.newValues ? Object.keys(pc.newValues) : [];
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(pc.id));
      items.push({
        id: pc.id,
        source: "profile_change",
        category: "Requests",
        module: "Profile Changes",
        title: `${empName} — ${categoryLabel.charAt(0).toUpperCase() + categoryLabel.slice(1)} Update`,
        subtitle: `${pc.employee?.employeeCode || "EMP"}${changedKeys.length ? ` • ${changedKeys.join(", ")}` : ""}`,
        department: pc.employee?.department?.name || "Workforce",
        status: String(pc.status || "PENDING").toUpperCase(),
        reason: pc.reason || "Self-service profile change request",
        createdAt: pc.createdAt,
        decidedAt: pc.reviewedAt || auditMeta?.decidedAt || null,
        decidedBy: (pc.reviewedBy && actorMap.get(pc.reviewedBy)) || auditMeta?.decidedBy || pc.reviewedBy || null,
        decisionComment: pc.reviewComments || auditMeta?.decisionComment || null,
        approvalChain: ["Direct Manager / Reporting Lead", "People Ops / HR Admin"],
        profileChange: {
          fieldCategory: pc.fieldCategory,
          fieldKey: pc.fieldKey,
          oldValues: pc.oldValues || {},
          newValues: pc.newValues || {},
          proofMediaId: pc.proofMediaId || null,
          employeeCode: pc.employee?.employeeCode || null,
          employeeName: empName,
        },
      });
    }

    // P4-HR07-002: Include ExpenseClaims in Unified Approvals Inbox
    for (const ec of expenseClaims || []) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(ec.id));
      const empName = `${ec.employee?.firstName || ""} ${ec.employee?.lastName || ""}`.trim() || "Employee";
      items.push({
        id: ec.id,
        source: "expense_claim",
        category: "Approvals",
        module: "Expenses",
        title: `${empName} — ${ec.title} (₹${Number(ec.amount || 0).toLocaleString()})`,
        subtitle: `${ec.claimCode || "EXP"} • ${ec.merchant || ec.category?.name || "Expense Claim"}`,
        department: ec.employee?.department?.name || "Finance",
        status: String(ec.status || "pending").toUpperCase(),
        reason: ec.description || `Expense claim at ${ec.merchant || "merchant"}`,
        createdAt: ec.createdAt,
        decidedAt: ec.approvedAt || ec.financeApprovedAt || auditMeta?.decidedAt || null,
        decidedBy: (ec.approvedBy && actorMap.get(ec.approvedBy)) || ec.approvedBy || auditMeta?.decidedBy || null,
        decisionComment: ec.approverNotes || auditMeta?.decisionComment || null,
        approvalChain: ["Reporting Manager", "Finance Admin"],
      });
    }

    // P4-HR07-002: Include EmployeeExits / Resignations in Unified Approvals Inbox
    for (const ex of employeeExits || []) {
      const auditMeta = extractAuditDetails(latestAuditByEntity.get(ex.id));
      const empName = `${ex.employee?.firstName || ""} ${ex.employee?.lastName || ""}`.trim() || "Employee";
      const exitLabel = String(ex.exitType || "resignation").replace(/_/g, " ");
      items.push({
        id: ex.id,
        source: "employee_exit",
        category: "Approvals",
        module: "Offboarding",
        title: `${empName} — ${exitLabel.charAt(0).toUpperCase() + exitLabel.slice(1)} (${ex.exitCode})`,
        subtitle: `LWD: ${ex.lastWorkingDay ? new Date(ex.lastWorkingDay).toISOString().slice(0, 10) : "TBD"}`,
        department: ex.employee?.department?.name || "HR Lifecycle",
        status: String(ex.status || "pending").toUpperCase(),
        reason: ex.reason || "Employee separation request",
        createdAt: ex.createdAt,
        decidedAt: ex.hrApprovedAt || ex.managerApprovedAt || auditMeta?.decidedAt || null,
        decidedBy:
          (ex.hrApprovedBy && actorMap.get(ex.hrApprovedBy)) ||
          (ex.managerApprovedBy && actorMap.get(ex.managerApprovedBy)) ||
          auditMeta?.decidedBy ||
          null,
        decisionComment: ex.hrApprovalRemarks || ex.managerRemarks || auditMeta?.decisionComment || null,
        approvalChain: ["Reporting Manager", "HR Admin"],
      });
    }

    for (const emp of expiringDocs) {
      items.push({
        id: `bank-${emp.id}`,
        source: "alert",
        category: "Alerts",
        module: "Compliance",
        title: `Missing bank details — ${emp.firstName} ${emp.lastName} (${emp.employeeCode})`,
        subtitle: "Blocks upcoming payroll transfer unless excluded or updated",
        department: "Compliance",
        status: "ATTENTION",
        reason: "Pre-flight compliance check",
        createdAt: new Date(),
        approvalChain: ["Employee Self-Service / HR Update"],
      });
    }

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // Build permanent decision log feed combining audit logs and finalized inbox records
    const itemById = new Map(items.map((it) => [it.id, it]));
    const decisionLogs = decisionAudits.map((log: any) => {
      const meta = (log.afterJson && typeof log.afterJson === "object" ? log.afterJson : {}) as Record<string, any>;
      const linked = log.entityId ? itemById.get(log.entityId) : null;
      return {
        id: log.id,
        entityId: log.entityId,
        source: linked?.source || log.entityType,
        module: linked?.module || log.entityType,
        title: linked?.title || `${log.entityType} (${log.entityId?.slice(0, 8) || ""})`,
        action: log.action,
        status: linked?.status || (log.action.includes("APPROV") ? "APPROVED" : log.action.includes("REJECT") ? "REJECTED" : "UPDATED"),
        actor: (log.actorId && actorMap.get(log.actorId)) || log.actorEmail || log.actorId || "Admin",
        comment: meta.comment || meta.reviewComments || linked?.decisionComment || null,
        checklist: Array.isArray(meta.checklist) ? meta.checklist : [],
        createdAt: log.createdAt,
      };
    });

    // Also include finalized items that do not have an AuditLog row yet so every decision stays visible
    const loggedEntityIds = new Set(decisionAudits.map((l: any) => l.entityId).filter(Boolean));
    for (const it of items) {
      if (["APPROVED", "REJECTED", "CORRECTION_REQUESTED", "CHANGES_REQUESTED"].includes(it.status) && !loggedEntityIds.has(it.id)) {
        decisionLogs.push({
          id: `final-${it.source}-${it.id}`,
          entityId: it.id,
          source: it.source,
          module: it.module,
          title: it.title,
          action: it.status,
          status: it.status,
          actor: it.decidedBy || "HR Reviewer",
          comment: it.decisionComment || null,
          checklist: [],
          createdAt: it.decidedAt || it.createdAt,
        });
      }
    }
    decisionLogs.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const totalItems = items.length;
    const responseItems = isPaginatedRequest
      ? items.slice((safePage - 1) * safeLimit, safePage * safeLimit)
      : items;

    return res.json({
      items: responseItems,
      decisionLogs,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total: totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / safeLimit)),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/inbox/unified/:source/:id/decision", requireHrSuiteAccess, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { source, id } = req.params;
    const { action = "approve", comment = "", checklist = [] } = req.body || {};

    const allowedSources = new Set([
      "profile_change",
      "leave",
      "overtime",
      "regularization",
      "shift_swap",
      "payroll_run",
      "offer",
      "workflow",
      "wfh",
      "timesheet",
      "asset_request",
      "leave_encashment",
      "comp_off",
      "helpdesk_ticket",
      "expense_claim",
      "employee_exit",
    ]);
    if (!allowedSources.has(source)) {
      return res.status(400).json({
        error: `Unsupported approval source '${source}'.`,
        code: "INVALID_APPROVAL_SOURCE",
      });
    }

    const normalizedAction = String(action || "approve").toLowerCase().trim();
    if (!["approve", "reject", "changes"].includes(normalizedAction)) {
      return res.status(400).json({
        error: `Invalid decision action '${action}'. Expected approve, reject, or changes.`,
        code: "INVALID_ACTION",
      });
    }

    const statusValue = normalizedAction === "approve" ? "approved" : normalizedAction === "changes" ? "changes_requested" : "rejected";
    const remarksText = [comment, Array.isArray(checklist) && checklist.length ? `Checklist: ${checklist.join("; ")}` : ""]
      .filter(Boolean)
      .join(" | ");

    const actorEmployee = await resolveActorEmployee(tenantId, req);
    const actorUserId = req.user!.userId;
    const actorRoles = [
      ...(Array.isArray(req.user?.roles) ? req.user!.roles : []),
      ...((req.user as any)?.workspaceRole ? [String((req.user as any).workspaceRole)] : []),
    ];

    const assertNotSelfDecision = (targetEmployeeId?: string | null, targetUserId?: string | null) => {
      if (
        (actorEmployee?.id && targetEmployeeId && actorEmployee.id === targetEmployeeId) ||
        (actorUserId && targetUserId && actorUserId === targetUserId)
      ) {
        const err: any = new Error("Segregation of duties violation: You cannot approve, reject, or decide on your own request.");
        err.statusCode = 403;
        err.code = "SELF_APPROVAL_FORBIDDEN";
        throw err;
      }
    };

    if (source === "profile_change") {
      const canViewSensitive = Boolean(
        req.user?.roles?.includes("super_admin") ||
        matchesPermissionCode("hrm.employees.view_sensitive", req.user?.permissions || [])
      );
      const pcAction = normalizedAction === "changes" ? "request_correction" : normalizedAction === "reject" ? "reject" : "approve";
      const result = await EmployeeChangeRequestService.processReviewDecision({
        tenantId,
        reviewerUserId: actorUserId,
        reviewerEmployeeId: actorEmployee?.id || null,
        isHrAdmin: true,
        requestId: id,
        action: pcAction,
        reviewComments: remarksText,
        canViewSensitive,
      });
      return res.json({ ok: true, status: result?.data?.status || statusValue, data: result?.data });
    }

    // M-P0-16 + P4-HR07-002: Delegate Leave approvals/rejections to LeaveService; reject unsupported "changes" honestly
    if (source === "leave") {
      if (normalizedAction === "changes") {
        return res.status(400).json({
          error: "Leave requests do not support 'request changes'. Please approve or reject with comments.",
          code: "CHANGES_NOT_SUPPORTED_FOR_LEAVE",
        });
      }
      const updatedLeave = await LeaveService.decideApplication(
        tenantId,
        id,
        normalizedAction as "approve" | "reject",
        actorUserId,
        remarksText || undefined,
        req.user?.roles || []
      );
      await AuditService.log({
        tenantId,
        actorId: actorUserId || "hr_admin",
        actorEmail: req.user?.email || null,
        action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
        entityType: source,
        entityId: id,
        details: { comment: remarksText, checklist },
      }).catch(() => {});
      return res.json({ ok: true, status: updatedLeave?.status || statusValue, data: updatedLeave });
    } else if (source === "regularization") {
      // M-P0-16: Delegate Regularization approvals/rejections to AttendanceService (month-lock + Attendance punch upsert)
      if (normalizedAction === "approve" || normalizedAction === "reject") {
        const updatedReg = await AttendanceService.decideRegularization(
          tenantId,
          id,
          normalizedAction as "approve" | "reject",
          actorEmployee?.id || actorUserId,
          actorUserId,
          req.user?.roles || [],
          remarksText || (normalizedAction === "reject" ? "Rejected via Unified Inbox" : undefined)
        );
        await AuditService.log({
          tenantId,
          actorId: actorUserId || "hr_admin",
          actorEmail: req.user?.email || null,
          action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
          entityType: source,
          entityId: id,
          details: { comment: remarksText, checklist },
        }).catch(() => {});
        return res.json({ ok: true, status: updatedReg?.status || statusValue, data: updatedReg });
      }
      const existingReg = await rawPrisma.attendanceRegularization.findFirst({ where: { id, tenantId } });
      if (!existingReg) return res.status(404).json({ error: "Regularization request not found." });
      assertNotSelfDecision(existingReg.employeeId);
      if (["APPROVED", "REJECTED", "CANCELLED"].includes(String(existingReg.status || "").toUpperCase())) {
        return res.status(409).json({
          error: `Regularization request is already finalized (${existingReg.status}).`,
          code: "ALREADY_FINALIZED",
        });
      }
      if (existingReg.attendanceDate) {
        await AttendanceService.assertMonthUnlocked(tenantId, existingReg.attendanceDate);
      }
      await rawPrisma.attendanceRegularization.update({
        where: { id: existingReg.id },
        data: {
          status: "CHANGES_REQUESTED",
          approverId: actorEmployee?.id || actorUserId || null,
          reviewedAt: new Date(),
          reviewComments: remarksText || null,
        },
      });
    } else if (source === "shift_swap") {
      // M-P0-16 + P4-HR07-002: Enforce pending_manager + non-terminal + SoD + atomic claim to prevent double-swap reversal
      const swap = await rawPrisma.shiftSwapRequest.findFirst({ where: { id, tenantId } });
      if (!swap) return res.status(404).json({ error: "Shift swap request not found." });
      assertNotSelfDecision(swap.requesterEmployeeId);
      assertNotSelfDecision(swap.targetEmployeeId);

      const currentSwapStatus = String(swap.status || "").toLowerCase();
      if (["approved", "rejected", "cancelled"].includes(currentSwapStatus)) {
        return res.status(409).json({
          error: `Shift swap request has already been finalized (${swap.status}).`,
          code: "ALREADY_FINALIZED",
        });
      }
      if (swap.shiftDate) {
        await AttendanceService.assertMonthUnlocked(tenantId, swap.shiftDate);
      }

      if (normalizedAction === "approve") {
        if (currentSwapStatus === "pending_peer") {
          return res.status(409).json({
            error: "Shift swap cannot be approved before peer acceptance.",
            code: "PEER_ACCEPTANCE_REQUIRED",
          });
        }
        if (currentSwapStatus !== "pending_manager") {
          return res.status(409).json({
            error: `Shift swap must be in 'pending_manager' state to approve (current: '${swap.status}').`,
            code: "INVALID_SWAP_STATE",
          });
        }
        await rawPrisma.$transaction(async (tx: any) => {
          if (typeof tx.shiftSwapRequest?.updateMany === "function") {
            const claimed = await tx.shiftSwapRequest.updateMany({
              where: { id: swap.id, tenantId, status: "pending_manager" },
              data: {
                status: "approved",
                managerNotes: remarksText || "Approved via Unified Inbox",
                approvedAt: new Date(),
              },
            });
            if (!claimed || Number(claimed.count || 0) === 0) {
              const err: any = new Error("Shift swap request has already been processed by another approver.");
              err.statusCode = 409;
              err.code = "ALREADY_FINALIZED";
              throw err;
            }
          } else {
            await tx.shiftSwapRequest.update({
              where: { id: swap.id },
              data: {
                status: "approved",
                managerNotes: remarksText || "Approved via Unified Inbox",
                approvedAt: new Date(),
              },
            });
          }
          const requesterRoster = await tx.shiftRoster.findUnique({
            where: {
              tenantId_employeeId_rosterDate: {
                tenantId: swap.tenantId,
                employeeId: swap.requesterEmployeeId,
                rosterDate: swap.shiftDate,
              },
            },
          });
          const targetRoster = await tx.shiftRoster.findUnique({
            where: {
              tenantId_employeeId_rosterDate: {
                tenantId: swap.tenantId,
                employeeId: swap.targetEmployeeId,
                rosterDate: swap.shiftDate,
              },
            },
          });
          if (requesterRoster && targetRoster) {
            await tx.shiftRoster.update({
              where: { id: requesterRoster.id },
              data: { shiftId: targetRoster.shiftId, status: "swapped" },
            });
            await tx.shiftRoster.update({
              where: { id: targetRoster.id },
              data: { shiftId: requesterRoster.shiftId, status: "swapped" },
            });
          }
        });
      } else {
        const claimed = await rawPrisma.shiftSwapRequest.updateMany({
          where: { id: swap.id, tenantId, status: { notIn: ["approved", "rejected", "cancelled"] } },
          data: {
            status: normalizedAction === "changes" ? "changes_requested" : "rejected",
            managerNotes: remarksText || null,
          },
        });
        if (!claimed || Number(claimed.count || 0) === 0) {
          return res.status(409).json({ error: "Shift swap request has already been finalized.", code: "ALREADY_FINALIZED" });
        }
      }
    } else if (source === "overtime") {
      const existingOt = await rawPrisma.overtimeRequest.findFirst({
        where: { id, tenantId },
        include: { employee: { select: { userId: true } } },
      });
      if (!existingOt) return res.status(404).json({ error: "Overtime request not found." });
      assertNotSelfDecision(existingOt.employeeId, existingOt.employee?.userId);
      if (["approved", "rejected", "cancelled", "paid"].includes(String(existingOt.status || "").toLowerCase())) {
        return res.status(409).json({
          error: `Overtime request is already finalized (${existingOt.status}).`,
          code: "ALREADY_FINALIZED",
        });
      }
      if (existingOt.overtimeDate) {
        await AttendanceService.assertMonthUnlocked(tenantId, existingOt.overtimeDate);
      }
      const updated = await rawPrisma.overtimeRequest.updateMany({
        where: { id, tenantId, status: { notIn: ["approved", "rejected", "cancelled", "paid"] } },
        data: {
          status: statusValue,
          reviewedBy: actorUserId || null,
          reviewedAt: new Date(),
          reviewRemarks: remarksText || null,
        },
      });
      if (updated.count === 0) {
        return res.status(409).json({ error: "Overtime request has already been finalized.", code: "ALREADY_FINALIZED" });
      }
    } else if (source === "payroll_run") {
      const existingRun = await rawPrisma.payrollRun.findFirst({ where: { id, tenantId } });
      if (!existingRun) return res.status(404).json({ error: "Payroll run not found." });
      const runStatus = String(existingRun.status || "").toLowerCase();
      const approvalStatus = String(existingRun.approvalStatus || "").toLowerCase();
      if (
        existingRun.isPublished ||
        ["paid", "completed", "locked", "disbursed", "processed"].includes(runStatus) ||
        ["approved", "rejected"].includes(approvalStatus)
      ) {
        return res.status(409).json({
          error: `Payroll run is already finalized (${existingRun.status}/${existingRun.approvalStatus}) and cannot be modified.`,
          code: "PAYROLL_RUN_IMMUTABLE",
        });
      }
      if (
        existingRun.publishedBy &&
        (existingRun.publishedBy === actorUserId || existingRun.publishedBy === req.user?.email)
      ) {
        return res.status(403).json({
          error: "Segregation of duties violation: Payroll preparer/publisher cannot approve the same run.",
          code: "PAYROLL_SOD_VIOLATION",
        });
      }
      const updated = await rawPrisma.payrollRun.updateMany({
        where: {
          id,
          tenantId,
          isPublished: false,
          status: { notIn: ["paid", "completed", "locked", "disbursed", "processed"] as any },
          approvalStatus: { notIn: ["approved", "rejected"] },
        },
        data: {
          approvalStatus: normalizedAction === "approve" ? "approved" : normalizedAction === "changes" ? "changes_requested" : "rejected",
          approvedBy: req.user?.email || actorUserId,
          approvedAt: new Date(),
          ...(remarksText ? { notes: remarksText } : {}),
        },
      });
      if (updated.count === 0) {
        return res.status(409).json({ error: "Payroll run has already been finalized.", code: "PAYROLL_RUN_IMMUTABLE" });
      }
    } else if (source === "offer") {
      const existingOffer = await rawPrisma.candidateOffer.findFirst({ where: { id, tenantId } });
      if (!existingOffer) return res.status(404).json({ error: "Candidate offer not found." });
      if (
        ["approved", "rejected", "sent", "accepted", "declined", "withdrawn", "expired"].includes(
          String(existingOffer.status || "").toLowerCase()
        )
      ) {
        return res.status(409).json({
          error: `Candidate offer is already finalized (${existingOffer.status}).`,
          code: "OFFER_ALREADY_FINALIZED",
        });
      }
      const updated = await rawPrisma.candidateOffer.updateMany({
        where: {
          id,
          tenantId,
          status: { notIn: ["approved", "rejected", "sent", "accepted", "declined", "withdrawn", "expired"] },
        },
        data: {
          status: normalizedAction === "approve" ? "approved" : normalizedAction === "changes" ? "draft" : "rejected",
          approvedBy: actorUserId,
          approvedAt: new Date(),
          comments: remarksText || null,
        },
      });
      if (updated.count === 0) {
        return res.status(409).json({ error: "Candidate offer has already been finalized.", code: "OFFER_ALREADY_FINALIZED" });
      }
    } else if (source === "workflow") {
      // P4-HR07-002: Delegate workflow decisions to authoritative WorkflowService (multi-step, SoD, outbox, terminal guards)
      if (normalizedAction === "changes") {
        return res.status(400).json({
          error: "Workflow approval steps support approve or reject actions only.",
          code: "CHANGES_NOT_SUPPORTED_FOR_WORKFLOW",
        });
      }
      const wfResult =
        normalizedAction === "approve"
          ? await WorkflowService.approveStep({
              tenantId,
              requestId: id,
              actorId: actorUserId,
              actorRoles,
              comment: remarksText || undefined,
            })
          : await WorkflowService.rejectStep({
              tenantId,
              requestId: id,
              actorId: actorUserId,
              actorRoles,
              comment: remarksText || undefined,
            });
      await AuditService.log({
        tenantId,
        actorId: actorUserId || "hr_admin",
        actorEmail: req.user?.email || null,
        action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
        entityType: source,
        entityId: id,
        details: { comment: remarksText, checklist, workflowStatus: wfResult?.status },
      }).catch(() => {});
      return res.json({ ok: true, status: wfResult?.status || statusValue, data: wfResult });
    } else if (source === "wfh") {
      const existingWfh = await rawPrisma.wfhRequest.findFirst({ where: { id, tenantId } });
      if (!existingWfh) return res.status(404).json({ error: "WFH request not found." });
      assertNotSelfDecision(existingWfh.employeeId);
      if (["approved", "rejected", "cancelled"].includes(String(existingWfh.status || "").toLowerCase())) {
        return res.status(409).json({ error: `WFH request is already finalized (${existingWfh.status}).`, code: "ALREADY_FINALIZED" });
      }
      if (existingWfh.fromDate) {
        await AttendanceService.assertMonthUnlocked(tenantId, existingWfh.fromDate);
      }
      if (typeof (rawPrisma.wfhRequest as any)?.updateMany === "function") {
        const updated = await rawPrisma.wfhRequest.updateMany({
          where: { id: existingWfh.id, tenantId, status: { notIn: ["approved", "rejected", "cancelled"] } },
          data: {
            status: statusValue,
            reviewedBy: actorUserId || null,
            reviewedAt: new Date(),
            reviewRemarks: remarksText || null,
          },
        });
        if (updated.count === 0) {
          return res.status(409).json({ error: "WFH request has already been finalized.", code: "ALREADY_FINALIZED" });
        }
      } else {
        await rawPrisma.wfhRequest.update({
          where: { id: existingWfh.id },
          data: {
            status: statusValue,
            reviewedBy: actorUserId || null,
            reviewedAt: new Date(),
            reviewRemarks: remarksText || null,
          },
        });
      }
    } else if (source === "timesheet") {
      const existingTs = await rawPrisma.timesheet.findFirst({ where: { id, tenantId } });
      if (!existingTs) return res.status(404).json({ error: "Timesheet entry not found." });
      assertNotSelfDecision(existingTs.employeeId);
      if (["approved", "rejected", "billed", "locked"].includes(String(existingTs.status || "").toLowerCase())) {
        return res.status(409).json({ error: `Timesheet entry is already finalized (${existingTs.status}).`, code: "ALREADY_FINALIZED" });
      }
      if (existingTs.date) {
        await AttendanceService.assertMonthUnlocked(tenantId, existingTs.date);
      }
      if (typeof (rawPrisma.timesheet as any)?.updateMany === "function") {
        const updated = await rawPrisma.timesheet.updateMany({
          where: { id: existingTs.id, tenantId, status: { notIn: ["approved", "rejected", "billed", "locked"] } },
          data: {
            status: statusValue,
            reviewedBy: actorUserId || null,
            reviewedAt: new Date(),
            reviewNotes: remarksText || null,
          },
        });
        if (updated.count === 0) {
          return res.status(409).json({ error: "Timesheet entry has already been finalized.", code: "ALREADY_FINALIZED" });
        }
      } else {
        await rawPrisma.timesheet.update({
          where: { id: existingTs.id },
          data: {
            status: statusValue,
            reviewedBy: actorUserId || null,
            reviewedAt: new Date(),
            reviewNotes: remarksText || null,
          },
        });
      }
    } else if (source === "asset_request") {
      const existingAr = await rawPrisma.assetRequest.findFirst({ where: { id, tenantId } });
      if (!existingAr) return res.status(404).json({ error: "Asset request not found." });
      assertNotSelfDecision(existingAr.employeeId);
      if (["approved", "rejected", "fulfilled", "cancelled"].includes(String(existingAr.status || "").toLowerCase())) {
        return res.status(409).json({ error: `Asset request is already finalized (${existingAr.status}).`, code: "ALREADY_FINALIZED" });
      }
      if (typeof (rawPrisma.assetRequest as any)?.updateMany === "function") {
        const updated = await rawPrisma.assetRequest.updateMany({
          where: { id: existingAr.id, tenantId, status: { notIn: ["approved", "rejected", "fulfilled", "cancelled"] } },
          data: {
            status: statusValue,
            adminNotes: remarksText || null,
            reviewedAt: new Date(),
            reviewedBy: req.user?.email || actorUserId || "HR Admin",
          },
        });
        if (updated.count === 0) {
          return res.status(409).json({ error: "Asset request has already been finalized.", code: "ALREADY_FINALIZED" });
        }
      } else {
        await rawPrisma.assetRequest.update({
          where: { id: existingAr.id },
          data: {
            status: statusValue,
            adminNotes: remarksText || null,
            reviewedAt: new Date(),
            reviewedBy: req.user?.email || actorUserId || "HR Admin",
          },
        });
      }
      await rawPrisma.assetActivityLog
        ?.create?.({
          data: {
            tenantId,
            actionType: "request_review",
            performedBy: req.user?.email || "HR Admin",
            details: `Unified Inbox marked asset request for ${existingAr.itemName} as '${statusValue}'`,
          },
        })
        ?.catch?.(() => {});
    } else if (source === "expense_claim") {
      const existingClaim = await rawPrisma.expenseClaim.findFirst({ where: { id, tenantId } });
      if (!existingClaim) return res.status(404).json({ error: "Expense claim not found." });
      assertNotSelfDecision(existingClaim.employeeId);
      if (
        ["approved", "finance_approved", "rejected", "paid", "reimbursed", "settled"].includes(
          String(existingClaim.status || "").toLowerCase()
        )
      ) {
        return res.status(409).json({ error: `Expense claim is already finalized (${existingClaim.status}).`, code: "ALREADY_FINALIZED" });
      }
      const updated = await rawPrisma.expenseClaim.updateMany({
        where: {
          id: existingClaim.id,
          tenantId,
          status: { notIn: ["approved", "finance_approved", "rejected", "paid", "reimbursed", "settled"] },
        },
        data: {
          status: statusValue,
          approvedBy: req.user?.email || actorUserId,
          approvedAt: normalizedAction === "changes" ? undefined : new Date(),
          approverNotes: remarksText || null,
        },
      });
      if (updated.count === 0) {
        return res.status(409).json({ error: "Expense claim has already been finalized.", code: "ALREADY_FINALIZED" });
      }
    } else if (source === "employee_exit") {
      const existingExit = await rawPrisma.employeeExit.findFirst({ where: { id, tenantId } });
      if (!existingExit) return res.status(404).json({ error: "Employee exit request not found." });
      assertNotSelfDecision(existingExit.employeeId);
      if (["completed", "exited", "rejected", "withdrawn", "cancelled"].includes(String(existingExit.status || "").toLowerCase())) {
        return res.status(409).json({ error: `Employee exit record is already finalized (${existingExit.status}).`, code: "ALREADY_FINALIZED" });
      }
      if (normalizedAction === "changes" && !remarksText) {
        return res.status(400).json({ error: "Comment is required when requesting changes on an exit request." });
      }
      const nextExitStatus =
        normalizedAction === "approve"
          ? "serving_notice"
          : normalizedAction === "reject"
          ? "rejected"
          : existingExit.status;
      const updated = await rawPrisma.employeeExit.updateMany({
        where: {
          id: existingExit.id,
          tenantId,
          status: { notIn: ["completed", "exited", "rejected", "withdrawn", "cancelled"] },
        },
        data: {
          status: nextExitStatus,
          hrApprovalStatus: normalizedAction === "approve" ? "approved" : normalizedAction === "reject" ? "rejected" : "pending",
          hrApprovedBy: actorUserId,
          hrApprovedAt: new Date(),
          hrApprovalRemarks: remarksText || null,
        },
      });
      if (updated.count === 0) {
        return res.status(409).json({ error: "Employee exit record has already been finalized.", code: "ALREADY_FINALIZED" });
      }
      if (normalizedAction === "approve") {
        await LifecycleService.seedDefaultExitChecklist(rawPrisma, existingExit.id).catch(() => []);
      }
    } else if (source === "leave_encashment") {
      const callerProfile = await LeaveEncashmentCompOffService.resolveCallerProfile(tenantId, {
        userId: actorUserId,
        email: req.user?.email,
        roles: req.user?.roles || [],
        permissions: req.user?.permissions || [],
      });
      const encAction =
        normalizedAction === "approve"
          ? "approve"
          : normalizedAction === "changes"
          ? "request_clarification"
          : "reject";
      const encRes = await LeaveEncashmentCompOffService.decideEncashmentRequest(
        tenantId,
        id,
        callerProfile,
        { action: encAction, comments: remarksText || undefined }
      );
      await AuditService.log({
        tenantId,
        actorId: actorUserId || "hr_admin",
        actorEmail: req.user?.email || null,
        action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
        entityType: source,
        entityId: id,
        details: { comment: remarksText, checklist },
      }).catch(() => {});
      return res.json({ ok: true, status: (encRes as any)?.status || statusValue, data: encRes });
    } else if (source === "comp_off") {
      const callerProfile = await LeaveEncashmentCompOffService.resolveCallerProfile(tenantId, {
        userId: actorUserId,
        email: req.user?.email,
        roles: req.user?.roles || [],
        permissions: req.user?.permissions || [],
      });
      if (normalizedAction === "changes") {
        const existingComp = await rawPrisma.leaveEncashmentRequest.findFirst({
          where: { id, tenantId, type: "COMP_OFF" },
        });
        if (!existingComp) return res.status(404).json({ error: "Comp-Off request not found." });
        assertNotSelfDecision(existingComp.employeeId);
        if (["APPROVED", "REJECTED", "USED", "EXPIRED", "CANCELLED"].includes(String(existingComp.status || "").toUpperCase())) {
          return res.status(409).json({ error: "Comp-Off request is already finalized.", code: "ALREADY_FINALIZED" });
        }
        await rawPrisma.leaveEncashmentRequest.update({
          where: { id: existingComp.id },
          data: {
            clarificationNote: remarksText || null,
            hrComments: remarksText || null,
          },
        });
      } else {
        const compRes = await LeaveEncashmentCompOffService.decideCompOffRequest(
          tenantId,
          id,
          callerProfile,
          { action: normalizedAction as "approve" | "reject", comments: remarksText || undefined }
        );
        await AuditService.log({
          tenantId,
          actorId: actorUserId || "hr_admin",
          actorEmail: req.user?.email || null,
          action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
          entityType: source,
          entityId: id,
          details: { comment: remarksText, checklist },
        }).catch(() => {});
        return res.json({ ok: true, status: (compRes as any)?.status || statusValue, data: compRes });
      }
    } else if (source === "helpdesk_ticket") {
      const existingTicket = await rawPrisma.helpdeskTicket.findFirst({ where: { id, tenantId } });
      if (!existingTicket) return res.status(404).json({ error: "Helpdesk ticket not found." });
      assertNotSelfDecision(existingTicket.employeeId);
      if (["resolved", "closed"].includes(String(existingTicket.status || "").toLowerCase())) {
        return res.status(409).json({ error: `Helpdesk ticket is already finalized (${existingTicket.status}).`, code: "ALREADY_FINALIZED" });
      }
      const nextTicketStatus =
        normalizedAction === "approve" ? "resolved" : normalizedAction === "changes" ? "in_progress" : "closed";
      await rawPrisma.helpdeskTicket.update({
        where: { id: existingTicket.id },
        data: {
          status: nextTicketStatus,
          resolutionNotes: remarksText || existingTicket.resolutionNotes || null,
          resolvedAt: normalizedAction === "changes" ? null : new Date(),
          assignedAgent: req.user?.email || existingTicket.assignedAgent || "HR Admin",
        },
      });
    }

    await AuditService.log({
      tenantId,
      actorId: actorUserId || "hr_admin",
      actorEmail: req.user?.email || null,
      action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
      entityType: source,
      entityId: id,
      details: { comment: remarksText, checklist },
    });

    return res.json({ ok: true, status: statusValue });
  } catch (err: any) {
    if (err instanceof LeaveHttpError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    if (err?.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
      return res.status(err.statusCode).json({ error: err.message, ...(err?.code ? { code: err.code } : {}) });
    }
    const msg = String(err?.message || "");
    if (/not found/i.test(msg)) return res.status(404).json({ error: msg });
    if (/forbidden|segregation of duties|not authorized/i.test(msg)) return res.status(403).json({ error: msg });
    if (/already been|already processed|already finalized|not pending/i.test(msg)) return res.status(409).json({ error: msg });
    if (err?.code === "PERIOD_LOCKED") return res.status(423).json({ error: msg, code: "PERIOD_LOCKED" });
    if (/required/i.test(msg)) return res.status(400).json({ error: msg });
    return res.status(500).json({ error: "Failed to process approval decision." });
  }
});

// ===========================================================================
// 4. SENSITIVE SALARY REVEAL AUDIT & ARCHIVE LIFECYCLE + CSV MAPPER + ANALYTICS
// ===========================================================================

figmaSuiteRouter.post("/employees/:id/reveal-salary", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const reason = String(req.body?.reason || "").trim();
    if (reason.length < 4) {
      return res.status(400).json({ error: "A short business reason is required to reveal compensation." });
    }
    const employee = await rawPrisma.employee.findFirst({
      where: { id: req.params.id, tenantId },
      select: { id: true, userId: true, firstName: true, lastName: true, salary: true, bankName: true, bankAccount: true, taxRegime: true },
    });
    if (!employee) return res.status(404).json({ error: "Employee not found" });

    // FIX-004 (P3-01): Enforce explicit compensation FLS/RBAC check (allow self or authorized HR/Payroll/Admin only)
    const userRoles = (req.user?.roles || []).map((r) => String(r || "").toLowerCase().trim());
    const userPerms = (req.user?.permissions || []).map((p) => String(p || "").toLowerCase().trim());
    const isSelf = Boolean(employee.userId && employee.userId === req.user?.userId);
    const hasCompRole = userRoles.some((r) =>
      [
        "super_admin",
        "tenant_admin",
        "workspace_admin",
        "admin",
        "owner",
        "company_admin",
        "hr_admin",
        "hr_manager",
        "hr",
        "payroll_admin",
        "payroll_manager",
        "payroll_officer",
      ].includes(r)
    );
    const hasCompPerm = hasAnyMappedPermission(
      [
        "hrm.payrolls.view",
        "hrm.payrolls.manage",
        "hrm.payroll.view",
        "hrm.payroll.manage",
        "hrm.employees.salary.view",
        "hrm.employees.view_sensitive",
        "hrm.employees.manage",
        "hrm.employees.manage_all",
      ],
      userPerms
    );
    if (!isSelf && !hasCompRole && !hasCompPerm) {
      return res.status(403).json({
        error: "Forbidden: Compensation reveal requires HR/Payroll authorization.",
        code: "SALARY_REVEAL_FORBIDDEN",
      });
    }

    const activeAssignment = await rawPrisma.employeeSalaryAssignment.findFirst({
      where: { tenantId, employeeId: employee.id, isCurrent: true },
      include: { items: true },
    });

    await AuditService.log({
      tenantId,
      actorId: req.user?.userId || "hr_user",
      action: "SALARY_REVEAL",
      entityType: "Employee",
      entityId: employee.id,
      details: { reason, actorEmail: req.user?.email },
    });

    return res.json({
      salary: Number(employee.salary || activeAssignment?.ctcMonthly || 0),
      ctcAnnual: Number(activeAssignment?.ctcAnnual || Number(employee.salary || 0) * 12),
      ctcMonthly: Number(activeAssignment?.ctcMonthly || employee.salary || 0),
      taxRegime: activeAssignment?.taxRegime || employee.taxRegime,
      bankName: employee.bankName,
      bankAccount: employee.bankAccount,
      revealedAt: new Date().toISOString(),
      reason,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/employees/:id/archive-with-access", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { lastWorkingDay, revokeAccess = true, notifyManager = true, reason = "Offboarding" } = req.body || {};
    const emp = await rawPrisma.employee.findFirst({ where: { id: req.params.id, tenantId } });
    if (!emp) return res.status(404).json({ error: "Employee not found" });

    await rawPrisma.employee.update({
      where: { id: emp.id },
      data: { status: "inactive" as any },
    });

    if (emp.managerId && notifyManager) {
      const mgr = await rawPrisma.employee.findFirst({ where: { id: emp.managerId, tenantId }, select: { userId: true } });
      if (mgr?.userId) {
        await rawPrisma.notification.create({
          data: {
            tenantId,
            userId: mgr.userId,
            title: `Offboarding scheduled: ${emp.firstName} ${emp.lastName}`,
            body: `Last working day: ${lastWorkingDay || "Immediate"}. Access revocation: ${revokeAccess ? "Enabled" : "Manual"}.`,
            module: "hr",
            linkTo: `/hr/lifecycle/exits`,
          },
        });
      }
    }

    await AuditService.log({
      tenantId,
      actorId: req.user?.userId || "hr_admin",
      action: "EMPLOYEE_ARCHIVED",
      entityType: "Employee",
      entityId: emp.id,
      details: { lastWorkingDay, revokeAccess, notifyManager, reason },
    });

    return res.json({ ok: true, employeeId: emp.id, status: "inactive" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/employees/import-mapped/dry-run", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { rawRows = [], columnMap = {} } = req.body || {};
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return res.status(400).json({ error: "rawRows array is required" });
    }

    const [existingEmployees, branches, departments] = await Promise.all([
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /employees/import-mapped/dry-run (employee) requires complete scoped set for transactional/business integrity
      rawPrisma.employee.findMany({ where: { tenantId }, select: { email: true, employeeCode: true } }),
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /employees/import-mapped/dry-run (branch) requires complete scoped set for transactional/business integrity
      rawPrisma.branch.findMany({ where: { tenantId }, select: { id: true, name: true, code: true } }),
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /employees/import-mapped/dry-run (department) requires complete scoped set for transactional/business integrity
      rawPrisma.department.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    ]);

    const existingEmails = new Set(existingEmployees.map((e) => e.email.toLowerCase()));
    const existingCodes = new Set(existingEmployees.map((e) => e.employeeCode.toLowerCase()));
    const branchMap = new Map<string, string>();
    for (const b of branches) {
      branchMap.set(b.name.toLowerCase(), b.id);
      if (b.code) branchMap.set(b.code.toLowerCase(), b.id);
    }
    const deptMap = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));

    const batchEmails = new Set<string>();
    const batchCodes = new Set<string>();
    const mappedRows: any[] = [];
    const errors: Array<{ row: number; field: string; message: string }> = [];

    rawRows.forEach((raw: Record<string, any>, idx: number) => {
      const getVal = (targetField: string) => {
        const mappedHeader = Object.keys(columnMap).find((k) => columnMap[k] === targetField);
        if (mappedHeader && raw[mappedHeader] !== undefined) return String(raw[mappedHeader]).trim();
        if (raw[targetField] !== undefined) return String(raw[targetField]).trim();
        return "";
      };

      const firstName = getVal("firstName");
      const lastName = getVal("lastName");
      const email = getVal("email").toLowerCase();
      const employeeCode = getVal("employeeCode") || `EMP-${1000 + idx}`;
      const phone = getVal("phone") || undefined;
      const position = getVal("position") || undefined;
      const departmentName = getVal("department");
      const branchName = getVal("branch");
      const employmentType = getVal("employmentType") || "full_time";
      const joinedAt = getVal("joinedAt") || new Date().toISOString().split("T")[0];
      const status = getVal("status") || "active";
      const rawSalary = getVal("salary");
      const salary = rawSalary !== "" ? Number(rawSalary) || 0 : undefined;
      const pan = getVal("pan") ? getVal("pan").toUpperCase() : undefined;
      const aadhaar = getVal("aadhaar") || undefined;
      const bankName = getVal("bankName") || undefined;
      const bankAccount = getVal("bankAccount") || undefined;
      const bankIfsc = getVal("bankIfsc") ? getVal("bankIfsc").toUpperCase() : undefined;

      if (!firstName) errors.push({ row: idx + 1, field: "firstName", message: "Missing first name" });
      if (!lastName) errors.push({ row: idx + 1, field: "lastName", message: "Missing last name" });

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ row: idx + 1, field: "email", message: "Invalid or missing email address" });
      } else if (existingEmails.has(email)) {
        errors.push({ row: idx + 1, field: "email", message: "Email already exists in directory" });
      } else if (batchEmails.has(email)) {
        errors.push({ row: idx + 1, field: "email", message: `Duplicate email '${email}' in uploaded sheet` });
      } else {
        batchEmails.add(email);
      }

      const lowerCode = employeeCode.toLowerCase();
      if (existingCodes.has(lowerCode)) {
        errors.push({ row: idx + 1, field: "employeeCode", message: `Employee code '${employeeCode}' already exists` });
      } else if (batchCodes.has(lowerCode)) {
        errors.push({ row: idx + 1, field: "employeeCode", message: `Duplicate employee code '${employeeCode}' in uploaded sheet` });
      } else {
        batchCodes.add(lowerCode);
      }

      let departmentId: string | undefined;
      if (departmentName) {
        departmentId = deptMap.get(departmentName.toLowerCase());
        if (!departmentId) {
          errors.push({ row: idx + 1, field: "department", message: `Department '${departmentName}' not found in workspace` });
        }
      }

      let branchId: string | undefined;
      if (branchName) {
        branchId = branchMap.get(branchName.toLowerCase());
        if (!branchId) {
          errors.push({ row: idx + 1, field: "branch", message: `Branch '${branchName}' not found in workspace` });
        }
      }

      mappedRows.push({
        rowIndex: idx + 1,
        firstName,
        lastName,
        email,
        employeeCode,
        phone,
        position,
        departmentId,
        branchId,
        employmentType,
        joinedAt,
        status,
        salary,
        pan,
        aadhaar,
        bankName,
        bankAccount,
        bankIfsc,
      });
    });

    return res.json({
      totalRecords: rawRows.length,
      validCount: rawRows.length - new Set(errors.map((e) => e.row)).size,
      errorCount: errors.length,
      errors,
      canCommit: errors.length === 0,
      validatedRows: mappedRows,
      preview: mappedRows.slice(0, 10),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.get("/analytics/preferences", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const widgets = await readTenantSetting<string[]>(
      tenantId,
      "figma_analytics",
      "analytics_widgets",
      ["movement", "flight_risk", "enps", "diversity", "dept_cost"]
    );
    const schedules = await readTenantSetting<any[]>(tenantId, "figma_analytics", "analytics_schedules", []);
    return res.json({ widgets, schedules });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

const requireAnalyticsAdminAccess = requireHrOrAdmin({
  allowedPermissions: ["hrm.analytics.manage", "hrm.reports.manage"],
  deniedMessage: "Access denied: HR Analytics administration privileges are required.",
});

figmaSuiteRouter.put("/analytics/widgets", requireAnalyticsAdminAccess, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const widgets = Array.isArray(req.body?.widgets) ? req.body.widgets : [];
    await writeTenantSetting(tenantId, "figma_analytics", "analytics_widgets", widgets, req.user?.userId);
    return res.json({ widgets });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/analytics/schedules", requireAnalyticsAdminAccess, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, frequency = "Weekly (Mon 08:00)", format = "PDF", recipients = "" } = req.body || {};
    if (!name || !recipients) return res.status(400).json({ error: "Report name and recipients are required" });
    const schedules = await readTenantSetting<any[]>(tenantId, "figma_analytics", "analytics_schedules", []);
    const item = {
      id: crypto.randomUUID(),
      name,
      frequency,
      format,
      recipients,
      createdAt: new Date().toISOString(),
    };
    await writeTenantSetting(tenantId, "figma_analytics", "analytics_schedules", [item, ...schedules], req.user?.userId);
    return res.status(201).json({ schedule: item });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ===========================================================================
// 5. DOCUMENTS FOLDER RBAC, RETENTION & REDLINE MARKUP (HumaniZen 06)
// ===========================================================================

const DEFAULT_DOC_FOLDERS = [
  { id: "hr-policies", name: "HR Policies", fileCount: 0, retentionDays: 1095, access: { viewers: "All Employees", editors: "People & Culture", approvers: "Legal & HR Lead" } },
  { id: "contracts", name: "Employment Contracts", fileCount: 0, retentionDays: 2555, access: { viewers: "HR Admin", editors: "HR Admin", approvers: "HR Director" } },
  { id: "payroll-exports", name: "Payroll Exports", fileCount: 0, retentionDays: 2555, access: { viewers: "Payroll Admin", editors: "Payroll Admin", approvers: "CFO" } },
  { id: "legal", name: "Legal & Compliance", fileCount: 0, retentionDays: 3650, access: { viewers: "Management", editors: "Legal", approvers: "General Counsel" } },
];

figmaSuiteRouter.get("/documents/folders", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const folders = await readTenantSetting<any[]>(tenantId, "figma_documents", "doc_folders", DEFAULT_DOC_FOLDERS);
    return res.json({ folders });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/documents/folders", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, retentionDays = 1095, access } = req.body || {};
    if (!name) return res.status(400).json({ error: "Folder name required" });
    const folders = await readTenantSetting<any[]>(tenantId, "figma_documents", "doc_folders", DEFAULT_DOC_FOLDERS);
    const created = {
      id: String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString().slice(-4),
      name: String(name).trim(),
      fileCount: 0,
      retentionDays: Number(retentionDays) || 1095,
      access: access || { viewers: "All Employees", editors: "HR Admin", approvers: "HR Lead" },
    };
    await writeTenantSetting(tenantId, "figma_documents", "doc_folders", [...folders, created], req.user?.userId);
    return res.status(201).json({ folder: created });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.put("/documents/folders/:id/access", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const folders = await readTenantSetting<any[]>(tenantId, "figma_documents", "doc_folders", DEFAULT_DOC_FOLDERS);
    const idx = folders.findIndex((f) => f.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: "Folder not found" });
    folders[idx] = {
      ...folders[idx],
      retentionDays: req.body?.retentionDays !== undefined ? Number(req.body.retentionDays) : folders[idx].retentionDays,
      access: req.body?.access || folders[idx].access,
    };
    await writeTenantSetting(tenantId, "figma_documents", "doc_folders", folders, req.user?.userId);
    return res.json({ folder: folders[idx] });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

async function verifyDocumentWorkspaceAccess(
  req: AuthRequest,
  tenantId: string,
  docId: string,
  mode: "view" | "edit"
): Promise<{ allowed: boolean; status: number; error?: string }> {
  const isDocAdmin = isHrOrAdminUser(
    req,
    mode === "view"
      ? ["hrm.documents.view", "hrm.hrm-documents.view", "hrm.documents.manage", "hrm.hrm-documents.manage"]
      : ["hrm.documents.manage", "hrm.hrm-documents.manage"]
  );
  if (isDocAdmin) {
    return { allowed: true, status: 200 };
  }

  const userId = req.user?.userId || (req.user as any)?.id || "";
  const userEmail = String(req.user?.email || "").toLowerCase().trim();
  const actorEmp = await resolveActorEmployee(tenantId, req);

  const [companyDoc, storedDoc, mediaFile] = await Promise.all([
    rawPrisma.companyDocument
      ?.findFirst?.({
        where: { id: docId, tenantId },
        select: { id: true, employeeId: true, uploadedByEmail: true },
      })
      .catch(() => null),
    rawPrisma.storedDocument
      ?.findFirst?.({
        where: { id: docId, tenantId },
        select: { id: true, uploadedById: true, entityType: true, entityId: true },
      })
      .catch(() => null),
    rawPrisma.mediaFile
      ?.findFirst?.({
        where: { id: docId, tenantId },
        select: { id: true, ownerId: true, uploadedBy: true },
      })
      .catch(() => null),
  ]);

  if (companyDoc) {
    const ownsByEmployee = Boolean(actorEmp && companyDoc.employeeId && companyDoc.employeeId === actorEmp.id);
    const ownsByEmail = Boolean(
      userEmail && companyDoc.uploadedByEmail && companyDoc.uploadedByEmail.toLowerCase().trim() === userEmail
    );
    if (ownsByEmployee || ownsByEmail) {
      return { allowed: true, status: 200 };
    }
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: You do not have permission to access this document workspace.",
    };
  }

  if (storedDoc) {
    const ownsByUploader = Boolean(userId && storedDoc.uploadedById === userId);
    const ownsByEntity = Boolean(
      actorEmp && storedDoc.entityType === "employee" && storedDoc.entityId === actorEmp.id
    );
    if (ownsByUploader || ownsByEntity) {
      return { allowed: true, status: 200 };
    }
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: You do not have permission to access this document workspace.",
    };
  }

  if (mediaFile) {
    if (userId && (mediaFile.ownerId === userId || mediaFile.uploadedBy === userId)) {
      return { allowed: true, status: 200 };
    }
    try {
      await FileAclService.verifyPermission({
        fileId: docId,
        tenantId,
        userId,
        action: mode === "edit" ? "comment" : "view",
        isSuper: Boolean(req.user?.roles?.includes("super_admin")),
        userRoles: req.user?.roles || [],
        userPermissions: req.user?.permissions || [],
      });
      return { allowed: true, status: 200 };
    } catch {
      return {
        allowed: false,
        status: 403,
        error: "Forbidden: You do not have ACL permission for this document.",
      };
    }
  }

  return {
    allowed: false,
    status: 403,
    error: "Forbidden: Document workspace access requires document ownership, File ACL, or HR permissions.",
  };
}

figmaSuiteRouter.get("/documents/:docId/workspace", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const access = await verifyDocumentWorkspaceAccess(req, tenantId, req.params.docId, "view");
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }
    const key = `doc_ws_${req.params.docId}`;
    const ws = await readTenantSetting<any>(tenantId, "figma_documents", key, {
      markups: [],
      approvals: [
        { role: "Author", name: "People Operations", status: "Approved" },
        { role: "Legal Review", name: "Legal Counsel", status: "Pending" },
        { role: "HR Approval", name: "HR Admin", status: "Pending" },
      ],
    });
    return res.json(ws);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/documents/:docId/markup", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const access = await verifyDocumentWorkspaceAccess(req, tenantId, req.params.docId, "edit");
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }
    const key = `doc_ws_${req.params.docId}`;
    const ws = await readTenantSetting<any>(tenantId, "figma_documents", key, { markups: [], approvals: [] });
    const entry = {
      id: crypto.randomUUID(),
      page: Number(req.body?.page || 1),
      type: req.body?.type || "suggest",
      originalText: req.body?.originalText || "",
      suggestedText: req.body?.suggestedText || "",
      comment: req.body?.comment || "",
      author: req.user?.email || "Reviewer",
      createdAt: new Date().toISOString(),
    };
    ws.markups = [entry, ...(ws.markups || [])];
    await writeTenantSetting(tenantId, "figma_documents", key, ws, req.user?.userId);
    return res.status(201).json({ markup: entry, workspace: ws });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/documents/:docId/signoff", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { role = "HR Approval", status = "Approved" } = req.body || {};
    const key = `doc_ws_${req.params.docId}`;
    const ws = await readTenantSetting<any>(tenantId, "figma_documents", key, {
      markups: [],
      approvals: [
        { role: "Author", name: "People Operations", status: "Approved" },
        { role: "Legal Review", name: "Legal Counsel", status: "Pending" },
        { role: "HR Approval", name: "HR Admin", status: "Pending" },
      ],
    });
    ws.approvals = (ws.approvals || []).map((a: any) =>
      a.role === role ? { ...a, status, signedBy: req.user?.email, signedAt: new Date().toISOString() } : a
    );
    await writeTenantSetting(tenantId, "figma_documents", key, ws, req.user?.userId);
    return res.json({ workspace: ws });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ===========================================================================
// 6. ANNOUNCEMENTS EVENTS & RSVP + DEPARTMENT ACKNOWLEDGMENT BREAKDOWN
// ===========================================================================

figmaSuiteRouter.get("/events/rsvps", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const rsvps = await readTenantSetting<Record<string, any[]>>(tenantId, "figma_events", "announcement_rsvps", {});
    const departments = await rawPrisma.department.findMany({ where: { tenantId }, select: { id: true, name: true } , take: resolveSafeTake(req) });
    const empCounts = await rawPrisma.employee.groupBy({
      by: ["departmentId"],
      where: { tenantId, status: "active" },
      _count: { _all: true },
    });
    const acks = await rawPrisma.announcementAcknowledgement.findMany({
      where: { announcement: { tenantId } },
      include: { employee: { select: { departmentId: true } } },
      take: resolveSafeTake(req),
    });

    const deptBreakdown = departments.map((d) => {
      const total = empCounts.find((e) => e.departmentId === d.id)?._count._all || 0;
      const ackCount = acks.filter((a: any) => a.employee?.departmentId === d.id).length;
      return { departmentId: d.id, name: d.name, total, ackCount, pct: total > 0 ? Math.min(100, Math.round((ackCount / total) * 100)) : 0 };
    });

    return res.json({ rsvps, deptBreakdown });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/events/:announcementId/rsvp", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const status = String(req.body?.status || "going");
    const rsvps = await readTenantSetting<Record<string, any[]>>(tenantId, "figma_events", "announcement_rsvps", {});
    const list = rsvps[req.params.announcementId] || [];
    const actorEmail = req.user?.email || req.user?.userId || "anonymous";
    const updatedList = [
      { email: actorEmail, status, updatedAt: new Date().toISOString() },
      ...list.filter((r) => r.email !== actorEmail),
    ];
    rsvps[req.params.announcementId] = updatedList;
    await writeTenantSetting(tenantId, "figma_events", "announcement_rsvps", rsvps, req.user?.userId);
    return res.json({ announcementId: req.params.announcementId, entries: updatedList });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ===========================================================================
// 7. ATTENDANCE MISSING NUDGE, GEOFENCE SLIDER, SERVER BREAKS & SHIFT TEMPLATES
// ===========================================================================

figmaSuiteRouter.post("/attendance/remind-missing", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const [activeEmployees, checkedInToday] = await Promise.all([
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /attendance/remind-missing (employee) requires complete scoped set for transactional/business integrity
      rawPrisma.employee.findMany({
        where: { tenantId, status: "active", userId: { not: null } },
        select: { id: true, userId: true, firstName: true, lastName: true },
      }),
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /attendance/remind-missing (attendance) requires complete scoped set for transactional/business integrity
      rawPrisma.attendance.findMany({
        where: { tenantId, date: today },
        select: { employeeId: true },
      }),
    ]);

    const presentSet = new Set(checkedInToday.map((a) => a.employeeId));
    const missing = activeEmployees.filter((e) => !presentSet.has(e.id) && e.userId);

    for (const emp of missing.slice(0, 100)) {
      await rawPrisma.notification.create({
        data: {
          tenantId,
          userId: emp.userId!,
          title: "Attendance Check-In Reminder",
          body: "Your shift has started and no check-in has been recorded yet today.",
          module: "attendance",
          linkTo: "/me/attendance",
        },
      });
    }

    return res.json({ notifiedCount: missing.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.get("/attendance/locations", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const [branches, methodsMap] = await Promise.all([
      rawPrisma.branch.findMany({ where: { tenantId }, orderBy: { name: "asc" } , take: resolveSafeTake(req), skip: resolveSafeSkip(req, resolveSafeTake(req)) }),
      readTenantSetting<Record<string, any>>(tenantId, "figma_attendance", "branch_checkin_methods", {}),
    ]);
    return res.json({
      locations: branches.map((b) => ({
        ...b,
        allowedMethods: methodsMap[b.id] || { faceId: true, qr: true, gps: true, web: true },
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.put("/attendance/locations/:branchId", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const radius = Math.min(1000, Math.max(50, Number(req.body?.geofenceRadius || 150)));
    const branch = await rawPrisma.branch.findFirst({ where: { id: req.params.branchId, tenantId } });
    if (!branch) return res.status(404).json({ error: "Branch not found" });

    const updated = await rawPrisma.branch.update({
      where: { id: branch.id },
      data: {
        geofenceRadius: radius,
        latitude: req.body?.latitude !== undefined ? Number(req.body.latitude) : branch.latitude,
        longitude: req.body?.longitude !== undefined ? Number(req.body.longitude) : branch.longitude,
      },
    });

    if (req.body?.allowedMethods) {
      const methodsMap = await readTenantSetting<Record<string, any>>(tenantId, "figma_attendance", "branch_checkin_methods", {});
      methodsMap[branch.id] = req.body.allowedMethods;
      await writeTenantSetting(tenantId, "figma_attendance", "branch_checkin_methods", methodsMap, req.user?.userId);
    }

    return res.json({ location: updated, allowedMethods: req.body?.allowedMethods });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Server-Synced Employee Breaks (replaces localStorage-only breaks for CMS & Mobile)
figmaSuiteRouter.get("/me/break", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const emp = await resolveActorEmployee(tenantId, req);
    const dateKey = new Date().toISOString().slice(0, 10);
    const key = `emp_break_${emp?.id || req.user?.userId}_${dateKey}`;
    const state = await readTenantSetting<any>(tenantId, "figma_attendance", key, {
      breakStartedAt: null,
      totalBreakSeconds: 0,
      logs: [],
    });
    return res.json(state);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/me/break/start", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const emp = await resolveActorEmployee(tenantId, req);
    const dateKey = new Date().toISOString().slice(0, 10);
    const key = `emp_break_${emp?.id || req.user?.userId}_${dateKey}`;
    const state = await readTenantSetting<any>(tenantId, "figma_attendance", key, {
      breakStartedAt: null,
      totalBreakSeconds: 0,
      logs: [],
    });
    if (!state.breakStartedAt) {
      state.breakStartedAt = Date.now();
    }
    await writeTenantSetting(tenantId, "figma_attendance", key, state, req.user?.userId);
    return res.json(state);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/me/break/end", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const emp = await resolveActorEmployee(tenantId, req);
    const dateKey = new Date().toISOString().slice(0, 10);
    const key = `emp_break_${emp?.id || req.user?.userId}_${dateKey}`;
    const state = await readTenantSetting<any>(tenantId, "figma_attendance", key, {
      breakStartedAt: null,
      totalBreakSeconds: 0,
      logs: [],
    });
    if (state.breakStartedAt) {
      const elapsedSec = Math.max(0, Math.floor((Date.now() - state.breakStartedAt) / 1000));
      state.totalBreakSeconds = Number(state.totalBreakSeconds || 0) + elapsedSec;
      state.logs = [
        ...(state.logs || []),
        { startedAt: state.breakStartedAt, endedAt: Date.now(), durationMinutes: Math.ceil(elapsedSec / 60) },
      ];
      state.breakStartedAt = null;
      await writeTenantSetting(tenantId, "figma_attendance", key, state, req.user?.userId);
    }
    return res.json({
      ...state,
      exceedsSixtyMinutes: Number(state.totalBreakSeconds || 0) > 3600,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.get("/shifts/templates", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const templates = await readTenantSetting<any[]>(tenantId, "figma_shifts", "shift_roster_templates", []);
    return res.json({ templates });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/shifts/templates", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { name, sourceWeekStart, entries = [] } = req.body || {};
    if (!name) return res.status(400).json({ error: "Template name is required" });
    const existing = await readTenantSetting<any[]>(tenantId, "figma_shifts", "shift_roster_templates", []);
    const tpl = {
      id: crypto.randomUUID(),
      name: String(name).trim(),
      sourceWeekStart,
      entryCount: Array.isArray(entries) ? entries.length : 0,
      entries: Array.isArray(entries) ? entries : [],
      createdAt: new Date().toISOString(),
    };
    await writeTenantSetting(tenantId, "figma_shifts", "shift_roster_templates", [tpl, ...existing], req.user?.userId);
    return res.status(201).json({ template: tpl });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/shifts/check-conflicts", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { plannedWeeklyHours = 0, previousShiftEndHour = null, nextShiftStartHour = null } = req.body || {};
    const warnings: string[] = [];
    if (Number(plannedWeeklyHours) > 48) {
      warnings.push(`Exceeds 48h weekly cap (${plannedWeeklyHours}h scheduled).`);
    }
    if (previousShiftEndHour !== null && nextShiftStartHour !== null) {
      const restHours = (Number(nextShiftStartHour) - Number(previousShiftEndHour) + 24) % 24;
      if (restHours > 0 && restHours < 11) {
        warnings.push(`Minimum rest rule violation: only ${restHours}h rest between shifts (11h required).`);
      }
    }
    return res.json({ hasConflicts: warnings.length > 0, warnings });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ===========================================================================
// 8. PAYROLL OFF-CYCLE SPLIT, LOCK/WITHDRAW & 2FA SUBMIT + ASK PAYROLL + TAX
// ===========================================================================

figmaSuiteRouter.post("/payroll/runs/:id/exclude-offcycle", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { employeeIds = [], reason = "Missing bank details" } = req.body || {};
    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
      return res.status(400).json({ error: "Select at least one employee to exclude into Off-Cycle" });
    }

    const run = await rawPrisma.payrollRun.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!run) {
      return res.status(404).json({ error: "Payroll run not found" });
    }

    const normalizedEmpIds = Array.from(new Set(employeeIds.map((id: any) => String(id).trim()).filter(Boolean)));
    const excludedAt = new Date().toISOString();
    const excludedBy = req.user?.email || req.user?.userId || "Payroll Admin";

    // M-P1-08(2): Persist off-cycle exclusions directly on actual Payslip & PayrollRun records (not dead tenantSettings keys)
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /payroll/runs/:id/exclude-offcycle (payslip) requires complete scoped set for transactional/business integrity
    const runPayslips = await rawPrisma.payslip.findMany({
      where: { tenantId, payrollRunId: run.id },
    });

    const targetPayslips = runPayslips.filter((ps: any) => normalizedEmpIds.includes(ps.employeeId));
    for (const ps of targetPayslips) {
      const existingBreakdown =
        ps.breakdown && typeof ps.breakdown === "object" && !Array.isArray(ps.breakdown)
          ? (ps.breakdown as Record<string, any>)
          : {};
      await rawPrisma.payslip.update({
        where: { id: ps.id },
        data: {
          status: "excluded_offcycle",
          isPublished: false,
          breakdown: {
            ...existingBreakdown,
            offCycleExcluded: true,
            offCycleReason: String(reason),
            excludedAt,
            excludedBy,
          },
        },
      });
    }

    const existingVariance =
      run.varianceSummary && typeof run.varianceSummary === "object" && !Array.isArray(run.varianceSummary)
        ? (run.varianceSummary as Record<string, any>)
        : {};
    const prevExcluded: any[] = Array.isArray(existingVariance.excludedOffCycle)
      ? existingVariance.excludedOffCycle
      : [];
    const additions = normalizedEmpIds.map((empId: string) => ({
      employeeId: empId,
      reason: String(reason),
      excludedAt,
      excludedBy,
    }));
    const mergedByEmp = new Map<string, any>();
    for (const entry of [...prevExcluded, ...additions]) {
      mergedByEmp.set(entry.employeeId, entry);
    }
    const nextExcluded = Array.from(mergedByEmp.values());
    const excludedEmpSet = new Set(nextExcluded.map((e) => e.employeeId));

    // Recompute active PayrollRun totals excluding off-cycle payslips
    const activePayslips = runPayslips.filter(
      (ps: any) => ps.status !== "excluded_offcycle" && !excludedEmpSet.has(ps.employeeId)
    );
    const recalculatedGross = activePayslips.reduce((sum: number, ps: any) => sum + Number(ps.grossSalary || 0), 0);
    const recalculatedDeductions = activePayslips.reduce((sum: number, ps: any) => sum + Number(ps.deductions || 0), 0);
    const recalculatedNet = activePayslips.reduce((sum: number, ps: any) => sum + Number(ps.netSalary || 0), 0);

    const updatedRun = await rawPrisma.payrollRun.update({
      where: { id: run.id },
      data: {
        ...(runPayslips.length > 0
          ? {
              employeeCount: activePayslips.length,
              totalAmount: recalculatedGross,
              totalDeductions: recalculatedDeductions,
              totalNet: recalculatedNet,
            }
          : {}),
        varianceSummary: {
          ...existingVariance,
          excludedOffCycle: nextExcluded,
          lastOffCycleExclusionAt: excludedAt,
        },
        notes: [run.notes, `Off-cycle excluded (${normalizedEmpIds.length} employee(s)): ${reason}`]
          .filter(Boolean)
          .join("\n"),
      },
    });

    await rawPrisma.payrollRunComment
      ?.create?.({
        data: {
          tenantId,
          payrollRunId: run.id,
          authorId: req.user?.userId || "payroll_admin",
          authorName: excludedBy,
          authorRole: req.user?.roles?.[0] || "payroll_admin",
          message: `Excluded ${normalizedEmpIds.length} employee(s) to Off-Cycle payroll. Reason: ${reason}`,
        },
      })
      ?.catch?.(() => {});

    await AuditService.log({
      tenantId,
      actorId: req.user?.userId || "payroll_admin",
      action: "PAYROLL_EXCLUDE_OFFCYCLE",
      entityType: "PayrollRun",
      entityId: run.id,
      details: { count: normalizedEmpIds.length, employeeIds: normalizedEmpIds, excludedPayslipCount: targetPayslips.length, reason },
    }).catch(() => {});

    return res.json({
      excluded: nextExcluded,
      excludedPayslipCount: targetPayslips.length,
      run: updatedRun,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/payroll/runs/:id/submit-2fa", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const code = String(req.body?.code || "").trim();
    if (!/^\d{6}$/.test(code) || code === "000000") {
      return res.status(400).json({
        error: "A valid 6-digit verification code is required. Placeholder codes such as 000000 are not accepted.",
        code: "INVALID_2FA_CODE",
      });
    }

    const userId = req.user?.userId;
    const user = userId
      ? await rawPrisma.user.findUnique({
          where: { id: userId },
          select: { id: true, twoFactorEnabled: true, twoFactorSecret: true },
        })
      : null;

    if (!user) {
      return res.status(401).json({ error: "Authenticated user account not found." });
    }

    let verified = false;
    let verificationMethod: "totp" | "email_otp" | null = null;

    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const ok = speakeasy.totp.verify({
        secret: user.twoFactorSecret,
        encoding: "base32",
        token: code,
        window: 2,
      });
      if (!ok) {
        return res.status(401).json({
          error: "Invalid 6-digit 2FA authenticator code.",
          code: "INVALID_2FA_CODE",
        });
      }
      verified = true;
      verificationMethod = "totp";
    } else {
      // M-P0-10: Never bypass 2FA when TOTP is disabled — require a real verified Email OTP
      const otpResult = await verifyOtpCode(user.id, code, "login_2fa");
      if (!otpResult.valid) {
        return res.status(403).json({
          error:
            otpResult.error ||
            "Two-factor verification is required to approve payroll. Enable authenticator 2FA or verify with a valid Email OTP.",
          code: "TWO_FACTOR_REQUIRED",
        });
      }
      verified = true;
      verificationMethod = "email_otp";
    }

    if (!verified || !verificationMethod) {
      return res.status(403).json({
        error: "Two-factor verification did not pass.",
        code: "TWO_FACTOR_REQUIRED",
      });
    }

    const run = await rawPrisma.payrollRun.findFirst({ where: { id: req.params.id, tenantId } });
    if (!run) return res.status(404).json({ error: "Payroll run not found" });

    const updated = await rawPrisma.payrollRun.update({
      where: { id: run.id },
      data: {
        approvalStatus: "approved",
        approvedBy: req.user?.email || req.user?.userId || "payroll_admin",
        approvedAt: new Date(),
      },
    });

    await AuditService.log({
      tenantId,
      actorId: req.user?.userId || "payroll_admin",
      action: "PAYROLL_2FA_SUBMITTED",
      entityType: "PayrollRun",
      entityId: run.id,
      details: { twoFactorVerified: true, verificationMethod },
    });

    return res.json({ run: updated, twoFactorVerified: true, verificationMethod });
  } catch (err: any) {
    return res.status(500).json({ error: "Failed to submit payroll 2FA verification." });
  }
});

figmaSuiteRouter.post("/payroll/runs/:id/request-changes", requireTenantAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const { items = [], note = "" } = req.body || {};
    const run = await rawPrisma.payrollRun.findFirst({ where: { id: req.params.id, tenantId } });
    if (!run) return res.status(404).json({ error: "Payroll run not found" });

    const requestedAt = new Date().toISOString();
    const requestedBy = req.user?.email || req.user?.userId || "Payroll Reviewer";
    const normalizedItems = Array.isArray(items) ? items.map((i: any) => String(i).trim()).filter(Boolean) : [];
    const normalizedNote = String(note || "").trim();
    const changeSummary = [
      normalizedNote,
      normalizedItems.length > 0 ? `Items: ${normalizedItems.join("; ")}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    // M-P1-08(2): Persist change request directly on PayrollRun & PayrollRunComment (not dead tenantSettings keys)
    const existingVariance =
      run.varianceSummary && typeof run.varianceSummary === "object" && !Array.isArray(run.varianceSummary)
        ? (run.varianceSummary as Record<string, any>)
        : {};
    const changeRequest = {
      items: normalizedItems,
      note: normalizedNote,
      requestedBy,
      requestedAt,
    };
    const prevHistory: any[] = Array.isArray(existingVariance.changeRequests)
      ? existingVariance.changeRequests
      : [];

    const updated = await rawPrisma.payrollRun.update({
      where: { id: run.id },
      data: {
        approvalStatus: "changes_requested",
        notes: [run.notes, changeSummary ? `[Changes Requested by ${requestedBy}] ${changeSummary}` : null]
          .filter(Boolean)
          .join("\n"),
        varianceSummary: {
          ...existingVariance,
          latestChangeRequest: changeRequest,
          changeRequests: [changeRequest, ...prevHistory].slice(0, 20),
        },
      },
    });

    await rawPrisma.payrollRunComment
      ?.create?.({
        data: {
          tenantId,
          payrollRunId: run.id,
          authorId: req.user?.userId || "payroll_admin",
          authorName: requestedBy,
          authorRole: req.user?.roles?.[0] || "payroll_admin",
          message: changeSummary || "Changes requested on payroll run.",
        },
      })
      ?.catch?.(() => {});

    await AuditService.log({
      tenantId,
      actorId: req.user?.userId || "payroll_admin",
      action: "PAYROLL_REQUEST_CHANGES",
      entityType: "PayrollRun",
      entityId: run.id,
      details: changeRequest,
    }).catch(() => {});

    return res.json({ run: updated, changeRequest });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

async function verifyPayslipAskAccess(
  req: AuthRequest,
  tenantId: string,
  payslipId: string
): Promise<{ allowed: boolean; status: number; error?: string; derivedRole: string }> {
  const isPayrollOrHrAdmin = isHrOrAdminUser(
    req,
    ["hrm.payroll.view", "hrm.payroll.manage", "payroll.manage"],
    ["payroll_admin", "payroll_manager", "payroll_officer"]
  );
  const slip = await rawPrisma.payslip.findFirst({
    where: { id: payslipId, tenantId },
    select: { id: true, employeeId: true },
  });
  if (!slip) {
    return { allowed: false, status: 404, error: "Payslip not found.", derivedRole: "employee" };
  }
  if (isPayrollOrHrAdmin) {
    const lowerRoles = (req.user?.roles || []).map((r) => String(r).toLowerCase());
    const derivedRole = lowerRoles.includes("payroll_admin")
      ? "payroll_admin"
      : lowerRoles.includes("hr_admin") || lowerRoles.includes("hr_manager")
        ? "hr_admin"
        : "admin";
    return { allowed: true, status: 200, derivedRole };
  }
  const actorEmp = await resolveActorEmployee(tenantId, req);
  if (!actorEmp || slip.employeeId !== actorEmp.id) {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: You can only view or post questions on your own payslips.",
      derivedRole: "employee",
    };
  }
  return { allowed: true, status: 200, derivedRole: "employee" };
}

figmaSuiteRouter.get("/me/payslips/:id/ask", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const access = await verifyPayslipAskAccess(req, tenantId, req.params.id);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }
    const messages = await readTenantSetting<any[]>(tenantId, "figma_payroll", `ask_payroll_${req.params.id}`, []);
    return res.json({ messages });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/me/payslips/:id/ask", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const access = await verifyPayslipAskAccess(req, tenantId, req.params.id);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }
    const text = String(req.body?.message || "").trim();
    if (!text) return res.status(400).json({ error: "Message cannot be empty" });
    const key = `ask_payroll_${req.params.id}`;
    const messages = await readTenantSetting<any[]>(tenantId, "figma_payroll", key, []);
    // P1-RBAC-005: Always derive sender role from authenticated req.user.roles — never trust req.body.role
    const msg = {
      id: crypto.randomUUID(),
      sender: req.user?.email || "Employee",
      role: access.derivedRole,
      message: text,
      resolved: false,
      createdAt: new Date().toISOString(),
    };
    const next = [...messages, msg];
    await writeTenantSetting(tenantId, "figma_payroll", key, next, req.user?.userId);
    return res.status(201).json({ messages: next });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ===========================================================================
// 9. PERFORMANCE BIAS LINTER, PROJECT WIDGET CONFIG & NOTIFICATION TRIAGE
// ===========================================================================

figmaSuiteRouter.post("/performance/lint-text", async (req: AuthRequest, res: Response) => {
  try {
    const text = String(req.body?.text || "").trim();
    const warnings: string[] = [];
    if (text.length < 100) {
      warnings.push(`Minimum 100 characters recommended for evidence-based reviews (${text.length}/100).`);
    }
    const vagueWords = ["nice", "good job", "great", "helpful", "always"];
    const hitVague = vagueWords.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(text));
    if (hitVague.length > 0 && text.split(/\s+/).length < 25) {
      warnings.push(`Avoid vague descriptors (${hitVague.join(", ")}); add concrete outcomes or metrics.`);
    }
    const genderedTerms = ["bossy", "abrasive", "aggressive", "emotional", "rockstar", "ninja"];
    const hitGendered = genderedTerms.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(text));
    if (hitGendered.length > 0) {
      warnings.push(`Potentially biased or coded phrasing detected: ${hitGendered.join(", ")}. Replace with observable behavior.`);
    }
    return res.json({ ok: warnings.length === 0, charCount: text.length, warnings });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

async function verifyProjectConfigAccess(
  req: AuthRequest,
  tenantId: string,
  projectId: string,
  isWrite: boolean
): Promise<{ allowed: boolean; status: number; error?: string }> {
  const project = await rawPrisma.project.findFirst({
    where: { id: projectId, tenantId, isDeleted: false },
    select: { id: true, tenantId: true, ownerId: true },
  });
  if (!project) {
    return { allowed: false, status: 404, error: "Project not found in this workspace." };
  }

  const isWorkspaceOrProjectAdmin = isHrOrAdminUser(
    req,
    isWrite
      ? ["project.projects.manage_all", "project.projects.edit"]
      : ["project.projects.view", "project.projects.manage_all"]
  );
  const userId = req.user?.userId || (req.user as any)?.id || "";
  if (isWorkspaceOrProjectAdmin || (project.ownerId && project.ownerId === userId)) {
    return { allowed: true, status: 200 };
  }

  const member = await rawPrisma.projectMember.findFirst({
    where: {
      tenantId,
      projectId: project.id,
      OR: [
        ...(userId ? [{ userId }] : []),
        ...(req.user?.email ? [{ email: req.user.email }] : []),
      ],
    },
    select: { id: true, accessLevel: true },
  });

  if (!member) {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: Only project owners, members, or administrators can access this project configuration.",
    };
  }
  if (isWrite && String(member.accessLevel || "").toLowerCase() === "view_only") {
    return {
      allowed: false,
      status: 403,
      error: "Forbidden: View-only members cannot modify project configuration.",
    };
  }
  return { allowed: true, status: 200 };
}

figmaSuiteRouter.get("/projects/:projectId/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const access = await verifyProjectConfigAccess(req, tenantId, req.params.projectId, false);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }
    const cfg = await readTenantSetting<any>(tenantId, "figma_projects", `proj_cfg_${req.params.projectId}`, {
      hiddenWidgets: [],
      columnSettings: [
        { key: "TODO", label: "To Do", wipLimit: 0, color: "#64748b" },
        { key: "IN_PROGRESS", label: "In Progress", wipLimit: 6, color: "#0d6efd" },
        { key: "IN_REVIEW", label: "In Review", wipLimit: 4, color: "#f59e0b" },
        { key: "DONE", label: "Done", wipLimit: 0, color: "#16a34a" },
      ],
    });
    return res.json(cfg);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.put("/projects/:projectId/config", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const access = await verifyProjectConfigAccess(req, tenantId, req.params.projectId, true);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }
    const key = `proj_cfg_${req.params.projectId}`;
    const existing = await readTenantSetting<any>(tenantId, "figma_projects", key, {});
    const updated = {
      hiddenWidgets: req.body?.hiddenWidgets ?? existing.hiddenWidgets ?? [],
      columnSettings: req.body?.columnSettings ?? existing.columnSettings ?? [],
      updatedAt: new Date().toISOString(),
    };
    await writeTenantSetting(tenantId, "figma_projects", key, updated, req.user?.userId);
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.get("/notifications/triage", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const triage = await readTenantSetting<Record<string, string>>(
      tenantId,
      "figma_notifications",
      `notif_triage_${req.user?.userId || "all"}`,
      {}
    );
    return res.json({ triage });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

figmaSuiteRouter.post("/notifications/:id/triage", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;
    const bucket = String(req.body?.bucket || "important");
    const key = `notif_triage_${req.user?.userId || "all"}`;
    const triage = await readTenantSetting<Record<string, string>>(tenantId, "figma_notifications", key, {});
    triage[req.params.id] = bucket;
    await writeTenantSetting(tenantId, "figma_notifications", key, triage, req.user?.userId);
    return res.json({ triage });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
