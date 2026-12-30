"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.figmaSuiteRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const speakeasy_1 = __importDefault(require("speakeasy"));
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const hr_rbac_middleware_1 = require("../middleware/hr-rbac.middleware");
const super_audit_1 = require("../lib/super-audit");
const tenant_1 = require("../lib/tenant");
const audit_service_1 = require("../services/audit.service");
const employee_change_request_service_1 = require("../services/employee-change-request.service");
const permission_matcher_1 = require("../lib/permission-matcher");
const leave_service_1 = require("../services/leave.service");
const leave_encashment_compoff_service_1 = require("../services/leave-encashment-compoff.service");
const attendance_service_1 = require("../services/attendance.service");
const otp_1 = require("../lib/otp");
const hr_copilot_1on1_routes_1 = require("./hr-copilot-1on1.routes");
const pagination_1 = require("../lib/pagination");
exports.figmaSuiteRouter = (0, express_1.Router)();
exports.figmaSuiteRouter.use("/copilot", hr_copilot_1on1_routes_1.copilotAgentRouter);
exports.figmaSuiteRouter.use(auth_1.requireAuth);
// M-P0-05: Enforce HR/Admin RBAC on tenant-wide sourcing, AI agent governance, and unified approval inbox routes
const requireHrSuiteAccess = (0, hr_rbac_middleware_1.requireHrOrAdmin)({
    allowedPermissions: ["hrm.approvals.manage", "hrm.recruitment.manage", "hrm.payroll.manage"],
    allowedRoles: ["recruiter", "talent_acquisition", "recruitment_manager", "payroll_admin", "payroll_manager"],
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required.",
});
exports.figmaSuiteRouter.use("/sourcing", requireHrSuiteAccess);
exports.figmaSuiteRouter.use("/agents", requireHrSuiteAccess);
exports.figmaSuiteRouter.use("/inbox/unified", requireHrSuiteAccess);
// ---------------------------------------------------------------------------
// Generic Tenant Setting JSON Store Helper
// ---------------------------------------------------------------------------
async function readTenantSetting(tenantId, group, key, fallback) {
    const row = await prisma_1.rawPrisma.setting.findUnique({
        where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key } },
    });
    if (!row || row.valueJson === null || row.valueJson === undefined)
        return fallback;
    return row.valueJson;
}
async function writeTenantSetting(tenantId, group, key, value, updatedBy) {
    await prisma_1.rawPrisma.setting.upsert({
        where: { scope_scopeId_key: { scope: "TENANT", scopeId: tenantId, key } },
        create: {
            scope: "TENANT",
            scopeId: tenantId,
            group,
            key,
            valueJson: value,
            valueType: Array.isArray(value) ? "array" : typeof value,
            updatedBy: updatedBy || null,
        },
        update: {
            group,
            valueJson: value,
            valueType: Array.isArray(value) ? "array" : typeof value,
            updatedBy: updatedBy || null,
            version: { increment: 1 },
        },
    });
    return value;
}
async function resolveActorEmployee(tenantId, req) {
    const userId = req.user?.userId || req.user?.id;
    if (!userId)
        return null;
    return prisma_1.rawPrisma.employee.findFirst({
        where: { tenantId, userId },
        select: { id: true, firstName: true, lastName: true, email: true, departmentId: true, branchId: true, dateOfBirth: true },
    });
}
// ===========================================================================
// 1. AI-HR & RECRUITMENT SUITE (Sourcing, Collections, Contacts, Sequences, Agents)
// ===========================================================================
exports.figmaSuiteRouter.post("/sourcing/search", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { prompt = "", skipInOrg = true, visibility = "team", sharedContext = "", } = req.body || {};
        const tokens = String(prompt)
            .toLowerCase()
            .split(/[\s,;]+/)
            .map((t) => t.trim())
            .filter((t) => t.length >= 2);
        const [candidates, employees, contacts] = await Promise.all([
            prisma_1.rawPrisma.jobCandidate.findMany({
                where: { tenantId },
                include: { jobPosting: { select: { title: true, department: { select: { name: true } } } } },
                take: 100,
                orderBy: { createdAt: "desc" },
            }),
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /sourcing/search (employee) requires complete scoped set for transactional/business integrity
            prisma_1.rawPrisma.employee.findMany({
                where: { tenantId, status: "active" },
                select: { id: true, email: true, firstName: true, lastName: true, position: true },
            }),
            readTenantSetting(tenantId, "figma_sourcing", "sourcing_contacts", []),
        ]);
        const activeEmails = new Set(employees.map((e) => e.email.toLowerCase()));
        const pool = [
            ...candidates.map((c) => ({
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
            ...contacts.map((c) => ({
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
                if (hay.includes(tok))
                    hits += 1;
            }
            const matchScore = tokens.length === 0 ? 84 : Math.min(99, Math.max(48, Math.round(52 + (hits / tokens.length) * 47)));
            return { ...item, matchScore, matchedTokens: hits };
        });
        scored.sort((a, b) => b.matchScore - a.matchScore);
        const history = await readTenantSetting(tenantId, "figma_sourcing", "sourcing_search_history", []);
        const searchEntry = {
            id: crypto_1.default.randomUUID(),
            prompt: String(prompt).trim() || "All available talent",
            skipInOrg: Boolean(skipInOrg),
            visibility,
            sharedContext: String(sharedContext || ""),
            resultCount: scored.length,
            topMatch: scored[0]?.matchScore || 0,
            createdBy: req.user?.email || "HR",
            createdAt: new Date().toISOString(),
        };
        await writeTenantSetting(tenantId, "figma_sourcing", "sourcing_search_history", [searchEntry, ...history].slice(0, 30), req.user?.userId);
        return res.json({ matches: scored.slice(0, 40), searchEntry });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/sourcing/history", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const history = await readTenantSetting(tenantId, "figma_sourcing", "sourcing_search_history", []);
        return res.json({ history });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/sourcing/collections", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const collections = await readTenantSetting(tenantId, "figma_sourcing", "sourcing_collections", []);
        return res.json({ collections });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/sourcing/collections", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, description = "", visibility = "team", attributes = [] } = req.body || {};
        if (!name || !String(name).trim())
            return res.status(400).json({ error: "Collection name is required" });
        const existing = await readTenantSetting(tenantId, "figma_sourcing", "sourcing_collections", []);
        const created = {
            id: crypto_1.default.randomUUID(),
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/sourcing/collections/:id/members", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const collections = await readTenantSetting(tenantId, "figma_sourcing", "sourcing_collections", []);
        const idx = collections.findIndex((c) => c.id === req.params.id);
        if (idx < 0)
            return res.status(404).json({ error: "Collection not found" });
        const member = {
            id: req.body?.id || crypto_1.default.randomUUID(),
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
        collections[idx].members = [member, ...existingMembers.filter((m) => m.email !== member.email || !member.email)];
        await writeTenantSetting(tenantId, "figma_sourcing", "sourcing_collections", collections, req.user?.userId);
        return res.json({ collection: collections[idx] });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/sourcing/contacts", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const contacts = await readTenantSetting(tenantId, "figma_sourcing", "sourcing_contacts", []);
        return res.json({ contacts });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/sourcing/contacts", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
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
        if (!derivedName)
            return res.status(400).json({ error: "Candidate name or profile URL is required" });
        const contact = {
            id: crypto_1.default.randomUUID(),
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
        const contacts = await readTenantSetting(tenantId, "figma_sourcing", "sourcing_contacts", []);
        const next = [contact, ...contacts];
        await writeTenantSetting(tenantId, "figma_sourcing", "sourcing_contacts", next, req.user?.userId);
        return res.status(201).json({ contact });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/sourcing/contacts/:id/enrich", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const contacts = await readTenantSetting(tenantId, "figma_sourcing", "sourcing_contacts", []);
        const idx = contacts.findIndex((c) => c.id === req.params.id);
        if (idx < 0)
            return res.status(404).json({ error: "Contact not found" });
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/sourcing/sequences", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const sequences = await readTenantSetting(tenantId, "figma_sourcing", "outreach_sequences", []);
        return res.json({ sequences });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/sourcing/sequences", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, targetRole = "Engineering", channel = "email+linkedin", steps = [] } = req.body || {};
        if (!name)
            return res.status(400).json({ error: "Sequence name is required" });
        const existing = await readTenantSetting(tenantId, "figma_sourcing", "outreach_sequences", []);
        const seq = {
            id: crypto_1.default.randomUUID(),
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/sourcing/sequences/generate-ai", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/sourcing/recruiting-agents", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const agents = await readTenantSetting(tenantId, "figma_sourcing", "recruiting_agents", []);
        return res.json({ agents });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/sourcing/recruiting-agents", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, template = "Inbound Passive Sourcer", targetRole = "Full-Stack Engineer", dailySendCap = 25, requireApprovalBeforeInterview = true, schedule = "Weekdays 09:00", } = req.body || {};
        if (!name)
            return res.status(400).json({ error: "Agent name is required" });
        const existing = await readTenantSetting(tenantId, "figma_sourcing", "recruiting_agents", []);
        const created = {
            id: crypto_1.default.randomUUID(),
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
    }
    catch (err) {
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
exports.figmaSuiteRouter.get("/agents/overview", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const savedConfigs = await readTenantSetting(tenantId, "figma_agents", "hr_agent_configs", {});
        const actionLog = await readTenantSetting(tenantId, "figma_agents", "hr_agent_action_log", []);
        const [pendingLeaves, draftRuns, activeCandidates] = await Promise.all([
            prisma_1.rawPrisma.leaveRequest.count({ where: { tenantId, status: "pending" } }),
            prisma_1.rawPrisma.payrollRun.count({ where: { tenantId, approvalStatus: { not: "approved" } } }),
            prisma_1.rawPrisma.jobCandidate.count({ where: { tenantId } }),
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
                liveQueueCount: base.key === "leave_agent"
                    ? pendingLeaves
                    : base.key === "payroll_agent"
                        ? draftRuns
                        : base.key === "recruiting_agent"
                            ? activeCandidates
                            : 0,
            };
        });
        return res.json({ agents, actionLog: actionLog.slice(0, 60) });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.put("/agents/:agentKey/config", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const savedConfigs = await readTenantSetting(tenantId, "figma_agents", "hr_agent_configs", {});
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/agents/actions/record", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { agentKey = "payroll_agent", agentName = "Payroll Agent", actionText, evidence = "Verified against live database records", status = "Waiting", } = req.body || {};
        if (!actionText)
            return res.status(400).json({ error: "actionText is required" });
        const log = await readTenantSetting(tenantId, "figma_agents", "hr_agent_action_log", []);
        const item = {
            id: crypto_1.default.randomUUID(),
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/agents/actions/:id/undo", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const log = await readTenantSetting(tenantId, "figma_agents", "hr_agent_action_log", []);
        const idx = log.findIndex((a) => a.id === req.params.id);
        if (idx < 0)
            return res.status(404).json({ error: "Agent action not found" });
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
        const savedConfigs = await readTenantSetting(tenantId, "figma_agents", "hr_agent_configs", {});
        const cfg = savedConfigs[target.agentKey] || { autoPauseOnUndoCount: 3 };
        const recentUndos = log.filter((a) => a.agentKey === target.agentKey && a.status === "Undone" && new Date(a.undoneAt || a.createdAt).getTime() >= weekAgo).length;
        let autoPaused = false;
        if (recentUndos >= Number(cfg.autoPauseOnUndoCount || 3)) {
            savedConfigs[target.agentKey] = { ...cfg, status: "PAUSED", pausedReason: "Auto-paused: 7-day undo limit reached" };
            await writeTenantSetting(tenantId, "figma_agents", "hr_agent_configs", savedConfigs, req.user?.userId);
            autoPaused = true;
        }
        await audit_service_1.AuditService.log({
            tenantId,
            actorId: req.user?.userId || "hr_admin",
            action: "AI_AGENT_ACTION_UNDONE",
            entityType: "AiAgentAction",
            entityId: target.id,
            details: { agentKey: target.agentKey, autoPaused },
        });
        return res.json({ action: log[idx], autoPaused });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/policy-assistant/ask", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const q = String(req.body?.question || "").trim();
        if (!q)
            return res.status(400).json({ error: "Question is required" });
        const [docs, announcements, leavePolicies] = await Promise.all([
            prisma_1.rawPrisma.companyDocument.findMany({
                where: { tenantId },
                select: { id: true, title: true, notes: true, category: true, updatedAt: true },
                take: 15,
                orderBy: { updatedAt: "desc" },
            }),
            prisma_1.rawPrisma.announcement.findMany({
                where: { tenantId, status: "published" },
                select: { id: true, title: true, summary: true, content: true },
                take: 10,
                orderBy: { publishDate: "desc" },
            }),
            prisma_1.rawPrisma.leavePolicy.findMany({ where: { tenantId }, take: 10 }),
        ]);
        const lower = q.toLowerCase();
        const sources = [];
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
        const answer = sources.length > 0
            ? `Based on your organization's published HR records (${sources.map((s) => s.title).slice(0, 2).join(", ")}), please review the cited clause below. Leave policies currently define ${leavePolicies.length} active configuration rule(s).`
            : `No exact document title match found for "${q}", however ${docs.length} company document(s) and ${leavePolicies.length} leave policy rule(s) are active in your HR repository. Contact People Ops via Ask Payroll or HR Helpdesk for formal exceptions.`;
        return res.json({ answer, citations: sources.slice(0, 4) });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// ===========================================================================
// 3. UNIFIED CROSS-MODULE DECISION INBOX (Lumen HR Flow 03)
// ===========================================================================
exports.figmaSuiteRouter.get("/inbox/unified", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const canViewSensitive = Boolean(req.user?.roles?.includes("super_admin") ||
            (0, permission_matcher_1.matchesPermissionCode)("hrm.employees.view_sensitive", req.user?.permissions || []));
        const [leaves, overtime, regularizations, swaps, payrollRuns, offers, approvals, expiringDocs, profileChangesRes, decisionAudits, wfhRequests, timesheets, assetRequests, encashmentAndCompOffs, helpdeskTickets,] = await Promise.all([
            prisma_1.rawPrisma.leaveRequest.findMany({
                where: { tenantId },
                include: { employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } }, leaveType: true },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            prisma_1.rawPrisma.overtimeRequest.findMany({
                where: { tenantId },
                include: { employee: { select: { firstName: true, lastName: true } } },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            prisma_1.rawPrisma.attendanceRegularization.findMany({
                where: { tenantId },
                include: { employee: { select: { firstName: true, lastName: true } } },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            prisma_1.rawPrisma.shiftSwapRequest.findMany({
                where: { tenantId },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            prisma_1.rawPrisma.payrollRun.findMany({
                where: { tenantId },
                orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
                take: 50,
            }),
            prisma_1.rawPrisma.candidateOffer.findMany({
                where: { tenantId },
                include: { candidate: { select: { fullName: true } } },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            prisma_1.rawPrisma.approvalRequest.findMany({
                where: { tenantId },
                include: { workflow: true },
                orderBy: { createdAt: "desc" },
                take: 100,
            }),
            prisma_1.rawPrisma.employee.findMany({
                where: { tenantId, status: "active", OR: [{ bankAccount: null }, { bankAccount: "" }] },
                select: { id: true, firstName: true, lastName: true, employeeCode: true },
                take: 25,
            }),
            employee_change_request_service_1.EmployeeChangeRequestService.listHrRequests(tenantId, {
                status: "ALL",
                page: 1,
                limit: 100,
                canViewSensitive,
            }),
            prisma_1.rawPrisma.auditLog.findMany({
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
            prisma_1.rawPrisma.wfhRequest?.findMany
                ? prisma_1.rawPrisma.wfhRequest
                    .findMany({
                    where: { tenantId },
                    include: { employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } } },
                    orderBy: { createdAt: "desc" },
                    take: 100,
                })
                    .catch(() => [])
                : Promise.resolve([]),
            prisma_1.rawPrisma.timesheet?.findMany
                ? prisma_1.rawPrisma.timesheet
                    .findMany({
                    where: { tenantId },
                    include: {
                        employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } },
                        project: { select: { name: true } },
                    },
                    orderBy: { createdAt: "desc" },
                    take: 100,
                })
                    .catch(() => [])
                : Promise.resolve([]),
            prisma_1.rawPrisma.assetRequest?.findMany
                ? prisma_1.rawPrisma.assetRequest
                    .findMany({
                    where: { tenantId },
                    include: { employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } } },
                    orderBy: { requestedAt: "desc" },
                    take: 100,
                })
                    .catch(() => [])
                : Promise.resolve([]),
            prisma_1.rawPrisma.leaveEncashmentRequest?.findMany
                ? prisma_1.rawPrisma.leaveEncashmentRequest
                    .findMany({
                    where: { tenantId },
                    include: {
                        employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } },
                        leaveType: { select: { name: true } },
                    },
                    orderBy: { createdAt: "desc" },
                    take: 100,
                })
                    .catch(() => [])
                : Promise.resolve([]),
            prisma_1.rawPrisma.helpdeskTicket?.findMany
                ? prisma_1.rawPrisma.helpdeskTicket
                    .findMany({
                    where: {
                        tenantId,
                        status: { in: ["open", "in_progress", "pending", "escalated", "reopened"] },
                    },
                    include: { employee: { select: { firstName: true, lastName: true, department: { select: { name: true } } } } },
                    orderBy: { createdAt: "desc" },
                    take: 100,
                })
                    .catch(() => [])
                : Promise.resolve([]),
        ]);
        const actorIds = Array.from(new Set([
            ...decisionAudits.map((a) => a.actorId).filter(Boolean),
            ...profileChangesRes.items.map((p) => p.reviewedBy).filter(Boolean),
        ]));
        const actorUsers = actorIds.length
            // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for user in GET /inbox/unified is bounded by parent ID set
            ? await prisma_1.rawPrisma.user.findMany({
                where: { id: { in: actorIds } },
                select: {
                    id: true,
                    email: true,
                    employees: { select: { firstName: true, lastName: true }, take: 1 },
                },
            })
            : [];
        const actorMap = new Map(actorUsers.map((u) => {
            const emp = u.employees?.[0];
            const fullName = emp ? `${emp.firstName || ""} ${emp.lastName || ""}`.trim() : "";
            return [u.id, fullName || u.email];
        }));
        // Build latest decision lookup per entityId so items retain decision actor/comment/timestamp
        const latestAuditByEntity = new Map();
        for (const log of decisionAudits) {
            if (log.entityId && !latestAuditByEntity.has(log.entityId)) {
                latestAuditByEntity.set(log.entityId, log);
            }
        }
        const extractAuditDetails = (log) => {
            if (!log)
                return null;
            const meta = (log.afterJson && typeof log.afterJson === "object" ? log.afterJson : {});
            return {
                decidedAt: log.createdAt,
                decidedBy: (log.actorId && actorMap.get(log.actorId)) || log.actorEmail || log.actorId || "Admin",
                decisionComment: meta.comment || meta.reviewComments || meta.reason || null,
                decisionAction: log.action,
            };
        };
        const items = [];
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
                decidedAt: auditMeta?.decidedAt || null,
                decidedBy: auditMeta?.decidedBy || null,
                decisionComment: auditMeta?.decisionComment || null,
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
                title: `Offer — ${off.candidate?.fullName || "Candidate"}`,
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
        const decisionLogs = decisionAudits.map((log) => {
            const meta = (log.afterJson && typeof log.afterJson === "object" ? log.afterJson : {});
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
        const loggedEntityIds = new Set(decisionAudits.map((l) => l.entityId).filter(Boolean));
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
        decisionLogs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return res.json({ items, decisionLogs });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/inbox/unified/:source/:id/decision", requireHrSuiteAccess, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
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
        if (source === "profile_change") {
            const reviewerEmployee = await prisma_1.rawPrisma.employee.findFirst({
                where: { tenantId, userId: req.user.userId },
                select: { id: true },
            });
            const canViewSensitive = Boolean(req.user?.roles?.includes("super_admin") ||
                (0, permission_matcher_1.matchesPermissionCode)("hrm.employees.view_sensitive", req.user?.permissions || []));
            const pcAction = normalizedAction === "changes" ? "request_correction" : normalizedAction === "reject" ? "reject" : "approve";
            const result = await employee_change_request_service_1.EmployeeChangeRequestService.processReviewDecision({
                tenantId,
                reviewerUserId: req.user.userId,
                reviewerEmployeeId: reviewerEmployee?.id || null,
                isHrAdmin: true,
                requestId: id,
                action: pcAction,
                reviewComments: remarksText,
                canViewSensitive,
            });
            return res.json({ ok: true, status: result?.data?.status || statusValue, data: result?.data });
        }
        // M-P0-16: Delegate Leave approvals/rejections to LeaveService (balances, ledger DEBIT, attendance on_leave sync)
        if (source === "leave") {
            if (normalizedAction === "approve" || normalizedAction === "reject") {
                const updatedLeave = await leave_service_1.LeaveService.decideApplication(tenantId, id, normalizedAction, req.user.userId, remarksText || undefined, req.user?.roles || []);
                await audit_service_1.AuditService.log({
                    tenantId,
                    actorId: req.user?.userId || "hr_admin",
                    actorEmail: req.user?.email || null,
                    action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
                    entityType: source,
                    entityId: id,
                    details: { comment: remarksText, checklist },
                }).catch(() => { });
                return res.json({ ok: true, status: updatedLeave?.status || statusValue, data: updatedLeave });
            }
            const existingLeave = await prisma_1.rawPrisma.leaveRequest.findFirst({ where: { id, tenantId } });
            if (!existingLeave)
                return res.status(404).json({ error: "Leave request not found." });
            await prisma_1.rawPrisma.leaveRequest.update({
                where: { id: existingLeave.id },
                data: { rejectionReason: remarksText || null },
            });
        }
        else if (source === "regularization") {
            // M-P0-16: Delegate Regularization approvals/rejections to AttendanceService (month-lock + Attendance punch upsert)
            const reviewerEmp = await prisma_1.rawPrisma.employee.findFirst({
                where: { tenantId, userId: req.user.userId },
                select: { id: true },
            });
            if (normalizedAction === "approve" || normalizedAction === "reject") {
                const updatedReg = await attendance_service_1.AttendanceService.decideRegularization(tenantId, id, normalizedAction, reviewerEmp?.id || req.user.userId, req.user.userId, req.user?.roles || [], remarksText || (normalizedAction === "reject" ? "Rejected via Unified Inbox" : undefined));
                await audit_service_1.AuditService.log({
                    tenantId,
                    actorId: req.user?.userId || "hr_admin",
                    actorEmail: req.user?.email || null,
                    action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
                    entityType: source,
                    entityId: id,
                    details: { comment: remarksText, checklist },
                }).catch(() => { });
                return res.json({ ok: true, status: updatedReg?.status || statusValue, data: updatedReg });
            }
            const existingReg = await prisma_1.rawPrisma.attendanceRegularization.findFirst({ where: { id, tenantId } });
            if (!existingReg)
                return res.status(404).json({ error: "Regularization request not found." });
            await prisma_1.rawPrisma.attendanceRegularization.update({
                where: { id: existingReg.id },
                data: {
                    status: "CHANGES_REQUESTED",
                    approverId: reviewerEmp?.id || req.user?.userId || null,
                    reviewedAt: new Date(),
                    reviewComments: remarksText || null,
                },
            });
        }
        else if (source === "shift_swap") {
            // M-P0-16: Atomically swap ShiftRoster records on approval instead of bare status flip
            const swap = await prisma_1.rawPrisma.shiftSwapRequest.findFirst({ where: { id, tenantId } });
            if (!swap)
                return res.status(404).json({ error: "Shift swap request not found." });
            if (normalizedAction === "approve") {
                if (swap.status === "pending_peer") {
                    return res.status(409).json({
                        error: "Shift swap cannot be approved before peer acceptance.",
                        code: "PEER_ACCEPTANCE_REQUIRED",
                    });
                }
                await prisma_1.rawPrisma.$transaction(async (tx) => {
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
                    await tx.shiftSwapRequest.update({
                        where: { id: swap.id },
                        data: {
                            status: "approved",
                            managerNotes: remarksText || "Approved via Unified Inbox",
                            approvedAt: new Date(),
                        },
                    });
                });
            }
            else {
                await prisma_1.rawPrisma.shiftSwapRequest.update({
                    where: { id: swap.id },
                    data: {
                        status: normalizedAction === "changes" ? "changes_requested" : "rejected",
                        managerNotes: remarksText || null,
                    },
                });
            }
        }
        else if (source === "overtime") {
            const updated = await prisma_1.rawPrisma.overtimeRequest.updateMany({ where: { id, tenantId }, data: { status: statusValue } });
            if (updated.count === 0)
                return res.status(404).json({ error: "Overtime request not found." });
        }
        else if (source === "payroll_run") {
            const updated = await prisma_1.rawPrisma.payrollRun.updateMany({
                where: { id, tenantId },
                data: {
                    approvalStatus: normalizedAction === "approve" ? "approved" : normalizedAction === "changes" ? "changes_requested" : "rejected",
                    approvedBy: normalizedAction === "approve" ? req.user?.email || req.user?.userId : undefined,
                    approvedAt: normalizedAction === "approve" ? new Date() : undefined,
                },
            });
            if (updated.count === 0)
                return res.status(404).json({ error: "Payroll run not found." });
        }
        else if (source === "offer") {
            const updated = await prisma_1.rawPrisma.candidateOffer.updateMany({
                where: { id, tenantId },
                data: {
                    status: normalizedAction === "approve" ? "approved" : normalizedAction === "changes" ? "draft" : "rejected",
                    approvedBy: req.user?.email || req.user?.userId,
                    approvedAt: normalizedAction === "approve" ? new Date() : undefined,
                    comments: remarksText || null,
                },
            });
            if (updated.count === 0)
                return res.status(404).json({ error: "Candidate offer not found." });
        }
        else if (source === "workflow") {
            const updated = await prisma_1.rawPrisma.approvalRequest.updateMany({
                where: { id, tenantId },
                data: {
                    status: normalizedAction === "approve" ? "APPROVED" : normalizedAction === "changes" ? "CHANGES_REQUESTED" : "REJECTED",
                    completedAt: normalizedAction === "changes" ? undefined : new Date(),
                },
            });
            if (updated.count === 0)
                return res.status(404).json({ error: "Approval request not found." });
        }
        else if (source === "wfh") {
            const existingWfh = await prisma_1.rawPrisma.wfhRequest.findFirst({ where: { id, tenantId } });
            if (!existingWfh)
                return res.status(404).json({ error: "WFH request not found." });
            await prisma_1.rawPrisma.wfhRequest.update({
                where: { id: existingWfh.id },
                data: {
                    status: statusValue,
                    reviewedBy: req.user?.userId || null,
                    reviewedAt: new Date(),
                    reviewRemarks: remarksText || null,
                },
            });
        }
        else if (source === "timesheet") {
            const existingTs = await prisma_1.rawPrisma.timesheet.findFirst({ where: { id, tenantId } });
            if (!existingTs)
                return res.status(404).json({ error: "Timesheet entry not found." });
            await prisma_1.rawPrisma.timesheet.update({
                where: { id: existingTs.id },
                data: {
                    status: statusValue,
                    reviewedBy: req.user?.userId || null,
                    reviewedAt: new Date(),
                    reviewNotes: remarksText || null,
                },
            });
        }
        else if (source === "asset_request") {
            const existingAr = await prisma_1.rawPrisma.assetRequest.findFirst({ where: { id, tenantId } });
            if (!existingAr)
                return res.status(404).json({ error: "Asset request not found." });
            await prisma_1.rawPrisma.assetRequest.update({
                where: { id: existingAr.id },
                data: {
                    status: statusValue,
                    adminNotes: remarksText || null,
                    reviewedAt: new Date(),
                    reviewedBy: req.user?.email || req.user?.userId || "HR Admin",
                },
            });
            await prisma_1.rawPrisma.assetActivityLog
                ?.create?.({
                data: {
                    tenantId,
                    actionType: "request_review",
                    performedBy: req.user?.email || "HR Admin",
                    details: `Unified Inbox marked asset request for ${existingAr.itemName} as '${statusValue}'`,
                },
            })
                ?.catch?.(() => { });
        }
        else if (source === "leave_encashment") {
            const callerProfile = await leave_encashment_compoff_service_1.LeaveEncashmentCompOffService.resolveCallerProfile(tenantId, {
                userId: req.user.userId,
                email: req.user?.email,
                roles: req.user?.roles || [],
                permissions: req.user?.permissions || [],
            });
            const encAction = normalizedAction === "approve"
                ? "approve"
                : normalizedAction === "changes"
                    ? "request_clarification"
                    : "reject";
            const encRes = await leave_encashment_compoff_service_1.LeaveEncashmentCompOffService.decideEncashmentRequest(tenantId, id, callerProfile, { action: encAction, comments: remarksText || undefined });
            await audit_service_1.AuditService.log({
                tenantId,
                actorId: req.user?.userId || "hr_admin",
                actorEmail: req.user?.email || null,
                action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
                entityType: source,
                entityId: id,
                details: { comment: remarksText, checklist },
            }).catch(() => { });
            return res.json({ ok: true, status: encRes?.status || statusValue, data: encRes });
        }
        else if (source === "comp_off") {
            const callerProfile = await leave_encashment_compoff_service_1.LeaveEncashmentCompOffService.resolveCallerProfile(tenantId, {
                userId: req.user.userId,
                email: req.user?.email,
                roles: req.user?.roles || [],
                permissions: req.user?.permissions || [],
            });
            if (normalizedAction === "changes") {
                const existingComp = await prisma_1.rawPrisma.leaveEncashmentRequest.findFirst({
                    where: { id, tenantId, type: "COMP_OFF" },
                });
                if (!existingComp)
                    return res.status(404).json({ error: "Comp-Off request not found." });
                await prisma_1.rawPrisma.leaveEncashmentRequest.update({
                    where: { id: existingComp.id },
                    data: {
                        clarificationNote: remarksText || null,
                        hrComments: remarksText || null,
                    },
                });
            }
            else {
                const compRes = await leave_encashment_compoff_service_1.LeaveEncashmentCompOffService.decideCompOffRequest(tenantId, id, callerProfile, { action: normalizedAction, comments: remarksText || undefined });
                await audit_service_1.AuditService.log({
                    tenantId,
                    actorId: req.user?.userId || "hr_admin",
                    actorEmail: req.user?.email || null,
                    action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
                    entityType: source,
                    entityId: id,
                    details: { comment: remarksText, checklist },
                }).catch(() => { });
                return res.json({ ok: true, status: compRes?.status || statusValue, data: compRes });
            }
        }
        else if (source === "helpdesk_ticket") {
            const existingTicket = await prisma_1.rawPrisma.helpdeskTicket.findFirst({ where: { id, tenantId } });
            if (!existingTicket)
                return res.status(404).json({ error: "Helpdesk ticket not found." });
            const nextTicketStatus = normalizedAction === "approve" ? "resolved" : normalizedAction === "changes" ? "in_progress" : "closed";
            await prisma_1.rawPrisma.helpdeskTicket.update({
                where: { id: existingTicket.id },
                data: {
                    status: nextTicketStatus,
                    resolutionNotes: remarksText || existingTicket.resolutionNotes || null,
                    resolvedAt: normalizedAction === "changes" ? null : new Date(),
                    assignedAgent: req.user?.email || existingTicket.assignedAgent || "HR Admin",
                },
            });
        }
        await audit_service_1.AuditService.log({
            tenantId,
            actorId: req.user?.userId || "hr_admin",
            actorEmail: req.user?.email || null,
            action: `UNIFIED_INBOX_${normalizedAction.toUpperCase()}`,
            entityType: source,
            entityId: id,
            details: { comment: remarksText, checklist },
        });
        return res.json({ ok: true, status: statusValue });
    }
    catch (err) {
        if (err instanceof leave_service_1.LeaveHttpError) {
            return res.status(err.status).json({ error: err.message, code: err.code });
        }
        const msg = String(err?.message || "");
        if (/not found/i.test(msg))
            return res.status(404).json({ error: msg });
        if (/forbidden|segregation of duties|not authorized/i.test(msg))
            return res.status(403).json({ error: msg });
        if (/already been|already processed/i.test(msg))
            return res.status(409).json({ error: msg });
        if (err?.code === "PERIOD_LOCKED")
            return res.status(423).json({ error: msg, code: "PERIOD_LOCKED" });
        if (/required/i.test(msg))
            return res.status(400).json({ error: msg });
        return res.status(500).json({ error: "Failed to process approval decision." });
    }
});
// ===========================================================================
// 4. SENSITIVE SALARY REVEAL AUDIT & ARCHIVE LIFECYCLE + CSV MAPPER + ANALYTICS
// ===========================================================================
exports.figmaSuiteRouter.post("/employees/:id/reveal-salary", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const reason = String(req.body?.reason || "").trim();
        if (reason.length < 4) {
            return res.status(400).json({ error: "A short business reason is required to reveal compensation." });
        }
        const employee = await prisma_1.rawPrisma.employee.findFirst({
            where: { id: req.params.id, tenantId },
            select: { id: true, userId: true, firstName: true, lastName: true, salary: true, bankName: true, bankAccount: true, taxRegime: true },
        });
        if (!employee)
            return res.status(404).json({ error: "Employee not found" });
        // FIX-004 (P3-01): Enforce explicit compensation FLS/RBAC check (allow self or authorized HR/Payroll/Admin only)
        const userRoles = (req.user?.roles || []).map((r) => String(r || "").toLowerCase().trim());
        const userPerms = (req.user?.permissions || []).map((p) => String(p || "").toLowerCase().trim());
        const isSelf = Boolean(employee.userId && employee.userId === req.user?.userId);
        const hasCompRole = userRoles.some((r) => [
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
        ].includes(r));
        const hasCompPerm = (0, permission_matcher_1.hasAnyMappedPermission)([
            "hrm.payrolls.view",
            "hrm.payrolls.manage",
            "hrm.payroll.view",
            "hrm.payroll.manage",
            "hrm.employees.salary.view",
            "hrm.employees.view_sensitive",
            "hrm.employees.manage",
            "hrm.employees.manage_all",
        ], userPerms);
        if (!isSelf && !hasCompRole && !hasCompPerm) {
            return res.status(403).json({
                error: "Forbidden: Compensation reveal requires HR/Payroll authorization.",
                code: "SALARY_REVEAL_FORBIDDEN",
            });
        }
        const activeAssignment = await prisma_1.rawPrisma.employeeSalaryAssignment.findFirst({
            where: { tenantId, employeeId: employee.id, isCurrent: true },
            include: { items: true },
        });
        await audit_service_1.AuditService.log({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/employees/:id/archive-with-access", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { lastWorkingDay, revokeAccess = true, notifyManager = true, reason = "Offboarding" } = req.body || {};
        const emp = await prisma_1.rawPrisma.employee.findFirst({ where: { id: req.params.id, tenantId } });
        if (!emp)
            return res.status(404).json({ error: "Employee not found" });
        await prisma_1.rawPrisma.employee.update({
            where: { id: emp.id },
            data: { status: "inactive" },
        });
        if (emp.managerId && notifyManager) {
            const mgr = await prisma_1.rawPrisma.employee.findFirst({ where: { id: emp.managerId, tenantId }, select: { userId: true } });
            if (mgr?.userId) {
                await prisma_1.rawPrisma.notification.create({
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
        await audit_service_1.AuditService.log({
            tenantId,
            actorId: req.user?.userId || "hr_admin",
            action: "EMPLOYEE_ARCHIVED",
            entityType: "Employee",
            entityId: emp.id,
            details: { lastWorkingDay, revokeAccess, notifyManager, reason },
        });
        return res.json({ ok: true, employeeId: emp.id, status: "inactive" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/employees/import-mapped/dry-run", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { rawRows = [], columnMap = {} } = req.body || {};
        if (!Array.isArray(rawRows) || rawRows.length === 0) {
            return res.status(400).json({ error: "rawRows array is required" });
        }
        const [existingEmployees, branches, departments] = await Promise.all([
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /employees/import-mapped/dry-run (employee) requires complete scoped set for transactional/business integrity
            prisma_1.rawPrisma.employee.findMany({ where: { tenantId }, select: { email: true, employeeCode: true } }),
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /employees/import-mapped/dry-run (branch) requires complete scoped set for transactional/business integrity
            prisma_1.rawPrisma.branch.findMany({ where: { tenantId }, select: { id: true, name: true, code: true } }),
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /employees/import-mapped/dry-run (department) requires complete scoped set for transactional/business integrity
            prisma_1.rawPrisma.department.findMany({ where: { tenantId }, select: { id: true, name: true } }),
        ]);
        const existingEmails = new Set(existingEmployees.map((e) => e.email.toLowerCase()));
        const existingCodes = new Set(existingEmployees.map((e) => e.employeeCode.toLowerCase()));
        const branchMap = new Map();
        for (const b of branches) {
            branchMap.set(b.name.toLowerCase(), b.id);
            if (b.code)
                branchMap.set(b.code.toLowerCase(), b.id);
        }
        const deptMap = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));
        const batchEmails = new Set();
        const batchCodes = new Set();
        const mappedRows = [];
        const errors = [];
        rawRows.forEach((raw, idx) => {
            const getVal = (targetField) => {
                const mappedHeader = Object.keys(columnMap).find((k) => columnMap[k] === targetField);
                if (mappedHeader && raw[mappedHeader] !== undefined)
                    return String(raw[mappedHeader]).trim();
                if (raw[targetField] !== undefined)
                    return String(raw[targetField]).trim();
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
            if (!firstName)
                errors.push({ row: idx + 1, field: "firstName", message: "Missing first name" });
            if (!lastName)
                errors.push({ row: idx + 1, field: "lastName", message: "Missing last name" });
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                errors.push({ row: idx + 1, field: "email", message: "Invalid or missing email address" });
            }
            else if (existingEmails.has(email)) {
                errors.push({ row: idx + 1, field: "email", message: "Email already exists in directory" });
            }
            else if (batchEmails.has(email)) {
                errors.push({ row: idx + 1, field: "email", message: `Duplicate email '${email}' in uploaded sheet` });
            }
            else {
                batchEmails.add(email);
            }
            const lowerCode = employeeCode.toLowerCase();
            if (existingCodes.has(lowerCode)) {
                errors.push({ row: idx + 1, field: "employeeCode", message: `Employee code '${employeeCode}' already exists` });
            }
            else if (batchCodes.has(lowerCode)) {
                errors.push({ row: idx + 1, field: "employeeCode", message: `Duplicate employee code '${employeeCode}' in uploaded sheet` });
            }
            else {
                batchCodes.add(lowerCode);
            }
            let departmentId;
            if (departmentName) {
                departmentId = deptMap.get(departmentName.toLowerCase());
                if (!departmentId) {
                    errors.push({ row: idx + 1, field: "department", message: `Department '${departmentName}' not found in workspace` });
                }
            }
            let branchId;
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/analytics/preferences", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const widgets = await readTenantSetting(tenantId, "figma_analytics", "analytics_widgets", ["movement", "flight_risk", "enps", "diversity", "dept_cost"]);
        const schedules = await readTenantSetting(tenantId, "figma_analytics", "analytics_schedules", []);
        return res.json({ widgets, schedules });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.put("/analytics/widgets", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const widgets = Array.isArray(req.body?.widgets) ? req.body.widgets : [];
        await writeTenantSetting(tenantId, "figma_analytics", "analytics_widgets", widgets, req.user?.userId);
        return res.json({ widgets });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/analytics/schedules", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, frequency = "Weekly (Mon 08:00)", format = "PDF", recipients = "" } = req.body || {};
        if (!name || !recipients)
            return res.status(400).json({ error: "Report name and recipients are required" });
        const schedules = await readTenantSetting(tenantId, "figma_analytics", "analytics_schedules", []);
        const item = {
            id: crypto_1.default.randomUUID(),
            name,
            frequency,
            format,
            recipients,
            createdAt: new Date().toISOString(),
        };
        await writeTenantSetting(tenantId, "figma_analytics", "analytics_schedules", [item, ...schedules], req.user?.userId);
        return res.status(201).json({ schedule: item });
    }
    catch (err) {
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
exports.figmaSuiteRouter.get("/documents/folders", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const folders = await readTenantSetting(tenantId, "figma_documents", "doc_folders", DEFAULT_DOC_FOLDERS);
        return res.json({ folders });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/documents/folders", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, retentionDays = 1095, access } = req.body || {};
        if (!name)
            return res.status(400).json({ error: "Folder name required" });
        const folders = await readTenantSetting(tenantId, "figma_documents", "doc_folders", DEFAULT_DOC_FOLDERS);
        const created = {
            id: String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString().slice(-4),
            name: String(name).trim(),
            fileCount: 0,
            retentionDays: Number(retentionDays) || 1095,
            access: access || { viewers: "All Employees", editors: "HR Admin", approvers: "HR Lead" },
        };
        await writeTenantSetting(tenantId, "figma_documents", "doc_folders", [...folders, created], req.user?.userId);
        return res.status(201).json({ folder: created });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.put("/documents/folders/:id/access", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const folders = await readTenantSetting(tenantId, "figma_documents", "doc_folders", DEFAULT_DOC_FOLDERS);
        const idx = folders.findIndex((f) => f.id === req.params.id);
        if (idx < 0)
            return res.status(404).json({ error: "Folder not found" });
        folders[idx] = {
            ...folders[idx],
            retentionDays: req.body?.retentionDays !== undefined ? Number(req.body.retentionDays) : folders[idx].retentionDays,
            access: req.body?.access || folders[idx].access,
        };
        await writeTenantSetting(tenantId, "figma_documents", "doc_folders", folders, req.user?.userId);
        return res.json({ folder: folders[idx] });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/documents/:docId/workspace", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const key = `doc_ws_${req.params.docId}`;
        const ws = await readTenantSetting(tenantId, "figma_documents", key, {
            markups: [],
            approvals: [
                { role: "Author", name: "People Operations", status: "Approved" },
                { role: "Legal Review", name: "Legal Counsel", status: "Pending" },
                { role: "HR Approval", name: "HR Admin", status: "Pending" },
            ],
        });
        return res.json(ws);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/documents/:docId/markup", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const key = `doc_ws_${req.params.docId}`;
        const ws = await readTenantSetting(tenantId, "figma_documents", key, { markups: [], approvals: [] });
        const entry = {
            id: crypto_1.default.randomUUID(),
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/documents/:docId/signoff", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { role = "HR Approval", status = "Approved" } = req.body || {};
        const key = `doc_ws_${req.params.docId}`;
        const ws = await readTenantSetting(tenantId, "figma_documents", key, {
            markups: [],
            approvals: [
                { role: "Author", name: "People Operations", status: "Approved" },
                { role: "Legal Review", name: "Legal Counsel", status: "Pending" },
                { role: "HR Approval", name: "HR Admin", status: "Pending" },
            ],
        });
        ws.approvals = (ws.approvals || []).map((a) => a.role === role ? { ...a, status, signedBy: req.user?.email, signedAt: new Date().toISOString() } : a);
        await writeTenantSetting(tenantId, "figma_documents", key, ws, req.user?.userId);
        return res.json({ workspace: ws });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// ===========================================================================
// 6. ANNOUNCEMENTS EVENTS & RSVP + DEPARTMENT ACKNOWLEDGMENT BREAKDOWN
// ===========================================================================
exports.figmaSuiteRouter.get("/events/rsvps", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const rsvps = await readTenantSetting(tenantId, "figma_events", "announcement_rsvps", {});
        const departments = await prisma_1.rawPrisma.department.findMany({ where: { tenantId }, select: { id: true, name: true }, take: (0, pagination_1.resolveSafeTake)(req) });
        const empCounts = await prisma_1.rawPrisma.employee.groupBy({
            by: ["departmentId"],
            where: { tenantId, status: "active" },
            _count: { _all: true },
        });
        const acks = await prisma_1.rawPrisma.announcementAcknowledgement.findMany({
            where: { announcement: { tenantId } },
            include: { employee: { select: { departmentId: true } } },
            take: (0, pagination_1.resolveSafeTake)(req),
        });
        const deptBreakdown = departments.map((d) => {
            const total = empCounts.find((e) => e.departmentId === d.id)?._count._all || 0;
            const ackCount = acks.filter((a) => a.employee?.departmentId === d.id).length;
            return { departmentId: d.id, name: d.name, total, ackCount, pct: total > 0 ? Math.min(100, Math.round((ackCount / total) * 100)) : 0 };
        });
        return res.json({ rsvps, deptBreakdown });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/events/:announcementId/rsvp", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const status = String(req.body?.status || "going");
        const rsvps = await readTenantSetting(tenantId, "figma_events", "announcement_rsvps", {});
        const list = rsvps[req.params.announcementId] || [];
        const actorEmail = req.user?.email || req.user?.userId || "anonymous";
        const updatedList = [
            { email: actorEmail, status, updatedAt: new Date().toISOString() },
            ...list.filter((r) => r.email !== actorEmail),
        ];
        rsvps[req.params.announcementId] = updatedList;
        await writeTenantSetting(tenantId, "figma_events", "announcement_rsvps", rsvps, req.user?.userId);
        return res.json({ announcementId: req.params.announcementId, entries: updatedList });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// ===========================================================================
// 7. ATTENDANCE MISSING NUDGE, GEOFENCE SLIDER, SERVER BREAKS & SHIFT TEMPLATES
// ===========================================================================
exports.figmaSuiteRouter.post("/attendance/remind-missing", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const today = new Date();
        today.setUTCHours(0, 0, 0, 0);
        const [activeEmployees, checkedInToday] = await Promise.all([
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /attendance/remind-missing (employee) requires complete scoped set for transactional/business integrity
            prisma_1.rawPrisma.employee.findMany({
                where: { tenantId, status: "active", userId: { not: null } },
                select: { id: true, userId: true, firstName: true, lastName: true },
            }),
            // @bounded-exception: mutation-batch-or-cascade — Internal POST /attendance/remind-missing (attendance) requires complete scoped set for transactional/business integrity
            prisma_1.rawPrisma.attendance.findMany({
                where: { tenantId, date: today },
                select: { employeeId: true },
            }),
        ]);
        const presentSet = new Set(checkedInToday.map((a) => a.employeeId));
        const missing = activeEmployees.filter((e) => !presentSet.has(e.id) && e.userId);
        for (const emp of missing.slice(0, 100)) {
            await prisma_1.rawPrisma.notification.create({
                data: {
                    tenantId,
                    userId: emp.userId,
                    title: "Attendance Check-In Reminder",
                    body: "Your shift has started and no check-in has been recorded yet today.",
                    module: "attendance",
                    linkTo: "/me/attendance",
                },
            });
        }
        return res.json({ notifiedCount: missing.length });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/attendance/locations", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const [branches, methodsMap] = await Promise.all([
            prisma_1.rawPrisma.branch.findMany({ where: { tenantId }, orderBy: { name: "asc" }, take: (0, pagination_1.resolveSafeTake)(req), skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)) }),
            readTenantSetting(tenantId, "figma_attendance", "branch_checkin_methods", {}),
        ]);
        return res.json({
            locations: branches.map((b) => ({
                ...b,
                allowedMethods: methodsMap[b.id] || { faceId: true, qr: true, gps: true, web: true },
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.put("/attendance/locations/:branchId", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const radius = Math.min(1000, Math.max(50, Number(req.body?.geofenceRadius || 150)));
        const branch = await prisma_1.rawPrisma.branch.findFirst({ where: { id: req.params.branchId, tenantId } });
        if (!branch)
            return res.status(404).json({ error: "Branch not found" });
        const updated = await prisma_1.rawPrisma.branch.update({
            where: { id: branch.id },
            data: {
                geofenceRadius: radius,
                latitude: req.body?.latitude !== undefined ? Number(req.body.latitude) : branch.latitude,
                longitude: req.body?.longitude !== undefined ? Number(req.body.longitude) : branch.longitude,
            },
        });
        if (req.body?.allowedMethods) {
            const methodsMap = await readTenantSetting(tenantId, "figma_attendance", "branch_checkin_methods", {});
            methodsMap[branch.id] = req.body.allowedMethods;
            await writeTenantSetting(tenantId, "figma_attendance", "branch_checkin_methods", methodsMap, req.user?.userId);
        }
        return res.json({ location: updated, allowedMethods: req.body?.allowedMethods });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// Server-Synced Employee Breaks (replaces localStorage-only breaks for CMS & Mobile)
exports.figmaSuiteRouter.get("/me/break", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const emp = await resolveActorEmployee(tenantId, req);
        const dateKey = new Date().toISOString().slice(0, 10);
        const key = `emp_break_${emp?.id || req.user?.userId}_${dateKey}`;
        const state = await readTenantSetting(tenantId, "figma_attendance", key, {
            breakStartedAt: null,
            totalBreakSeconds: 0,
            logs: [],
        });
        return res.json(state);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/me/break/start", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const emp = await resolveActorEmployee(tenantId, req);
        const dateKey = new Date().toISOString().slice(0, 10);
        const key = `emp_break_${emp?.id || req.user?.userId}_${dateKey}`;
        const state = await readTenantSetting(tenantId, "figma_attendance", key, {
            breakStartedAt: null,
            totalBreakSeconds: 0,
            logs: [],
        });
        if (!state.breakStartedAt) {
            state.breakStartedAt = Date.now();
        }
        await writeTenantSetting(tenantId, "figma_attendance", key, state, req.user?.userId);
        return res.json(state);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/me/break/end", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const emp = await resolveActorEmployee(tenantId, req);
        const dateKey = new Date().toISOString().slice(0, 10);
        const key = `emp_break_${emp?.id || req.user?.userId}_${dateKey}`;
        const state = await readTenantSetting(tenantId, "figma_attendance", key, {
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/shifts/templates", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const templates = await readTenantSetting(tenantId, "figma_shifts", "shift_roster_templates", []);
        return res.json({ templates });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/shifts/templates", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, sourceWeekStart, entries = [] } = req.body || {};
        if (!name)
            return res.status(400).json({ error: "Template name is required" });
        const existing = await readTenantSetting(tenantId, "figma_shifts", "shift_roster_templates", []);
        const tpl = {
            id: crypto_1.default.randomUUID(),
            name: String(name).trim(),
            sourceWeekStart,
            entryCount: Array.isArray(entries) ? entries.length : 0,
            entries: Array.isArray(entries) ? entries : [],
            createdAt: new Date().toISOString(),
        };
        await writeTenantSetting(tenantId, "figma_shifts", "shift_roster_templates", [tpl, ...existing], req.user?.userId);
        return res.status(201).json({ template: tpl });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/shifts/check-conflicts", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { plannedWeeklyHours = 0, previousShiftEndHour = null, nextShiftStartHour = null } = req.body || {};
        const warnings = [];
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// ===========================================================================
// 8. PAYROLL OFF-CYCLE SPLIT, LOCK/WITHDRAW & 2FA SUBMIT + ASK PAYROLL + TAX
// ===========================================================================
exports.figmaSuiteRouter.post("/payroll/runs/:id/exclude-offcycle", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { employeeIds = [], reason = "Missing bank details" } = req.body || {};
        if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
            return res.status(400).json({ error: "Select at least one employee to exclude into Off-Cycle" });
        }
        const run = await prisma_1.rawPrisma.payrollRun.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!run) {
            return res.status(404).json({ error: "Payroll run not found" });
        }
        const normalizedEmpIds = Array.from(new Set(employeeIds.map((id) => String(id).trim()).filter(Boolean)));
        const excludedAt = new Date().toISOString();
        const excludedBy = req.user?.email || req.user?.userId || "Payroll Admin";
        // M-P1-08(2): Persist off-cycle exclusions directly on actual Payslip & PayrollRun records (not dead tenantSettings keys)
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /payroll/runs/:id/exclude-offcycle (payslip) requires complete scoped set for transactional/business integrity
        const runPayslips = await prisma_1.rawPrisma.payslip.findMany({
            where: { tenantId, payrollRunId: run.id },
        });
        const targetPayslips = runPayslips.filter((ps) => normalizedEmpIds.includes(ps.employeeId));
        for (const ps of targetPayslips) {
            const existingBreakdown = ps.breakdown && typeof ps.breakdown === "object" && !Array.isArray(ps.breakdown)
                ? ps.breakdown
                : {};
            await prisma_1.rawPrisma.payslip.update({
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
        const existingVariance = run.varianceSummary && typeof run.varianceSummary === "object" && !Array.isArray(run.varianceSummary)
            ? run.varianceSummary
            : {};
        const prevExcluded = Array.isArray(existingVariance.excludedOffCycle)
            ? existingVariance.excludedOffCycle
            : [];
        const additions = normalizedEmpIds.map((empId) => ({
            employeeId: empId,
            reason: String(reason),
            excludedAt,
            excludedBy,
        }));
        const mergedByEmp = new Map();
        for (const entry of [...prevExcluded, ...additions]) {
            mergedByEmp.set(entry.employeeId, entry);
        }
        const nextExcluded = Array.from(mergedByEmp.values());
        const excludedEmpSet = new Set(nextExcluded.map((e) => e.employeeId));
        // Recompute active PayrollRun totals excluding off-cycle payslips
        const activePayslips = runPayslips.filter((ps) => ps.status !== "excluded_offcycle" && !excludedEmpSet.has(ps.employeeId));
        const recalculatedGross = activePayslips.reduce((sum, ps) => sum + Number(ps.grossSalary || 0), 0);
        const recalculatedDeductions = activePayslips.reduce((sum, ps) => sum + Number(ps.deductions || 0), 0);
        const recalculatedNet = activePayslips.reduce((sum, ps) => sum + Number(ps.netSalary || 0), 0);
        const updatedRun = await prisma_1.rawPrisma.payrollRun.update({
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
        await prisma_1.rawPrisma.payrollRunComment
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
            ?.catch?.(() => { });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId: req.user?.userId || "payroll_admin",
            action: "PAYROLL_EXCLUDE_OFFCYCLE",
            entityType: "PayrollRun",
            entityId: run.id,
            details: { count: normalizedEmpIds.length, employeeIds: normalizedEmpIds, excludedPayslipCount: targetPayslips.length, reason },
        }).catch(() => { });
        return res.json({
            excluded: nextExcluded,
            excludedPayslipCount: targetPayslips.length,
            run: updatedRun,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/payroll/runs/:id/submit-2fa", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const code = String(req.body?.code || "").trim();
        if (!/^\d{6}$/.test(code) || code === "000000") {
            return res.status(400).json({
                error: "A valid 6-digit verification code is required. Placeholder codes such as 000000 are not accepted.",
                code: "INVALID_2FA_CODE",
            });
        }
        const userId = req.user?.userId;
        const user = userId
            ? await prisma_1.rawPrisma.user.findUnique({
                where: { id: userId },
                select: { id: true, twoFactorEnabled: true, twoFactorSecret: true },
            })
            : null;
        if (!user) {
            return res.status(401).json({ error: "Authenticated user account not found." });
        }
        let verified = false;
        let verificationMethod = null;
        if (user.twoFactorEnabled && user.twoFactorSecret) {
            const ok = speakeasy_1.default.totp.verify({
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
        }
        else {
            // M-P0-10: Never bypass 2FA when TOTP is disabled — require a real verified Email OTP
            const otpResult = await (0, otp_1.verifyOtpCode)(user.id, code, "login_2fa");
            if (!otpResult.valid) {
                return res.status(403).json({
                    error: otpResult.error ||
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
        const run = await prisma_1.rawPrisma.payrollRun.findFirst({ where: { id: req.params.id, tenantId } });
        if (!run)
            return res.status(404).json({ error: "Payroll run not found" });
        const updated = await prisma_1.rawPrisma.payrollRun.update({
            where: { id: run.id },
            data: {
                approvalStatus: "approved",
                approvedBy: req.user?.email || req.user?.userId || "payroll_admin",
                approvedAt: new Date(),
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId: req.user?.userId || "payroll_admin",
            action: "PAYROLL_2FA_SUBMITTED",
            entityType: "PayrollRun",
            entityId: run.id,
            details: { twoFactorVerified: true, verificationMethod },
        });
        return res.json({ run: updated, twoFactorVerified: true, verificationMethod });
    }
    catch (err) {
        return res.status(500).json({ error: "Failed to submit payroll 2FA verification." });
    }
});
exports.figmaSuiteRouter.post("/payroll/runs/:id/request-changes", super_audit_1.requireTenantAdmin, async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { items = [], note = "" } = req.body || {};
        const run = await prisma_1.rawPrisma.payrollRun.findFirst({ where: { id: req.params.id, tenantId } });
        if (!run)
            return res.status(404).json({ error: "Payroll run not found" });
        const requestedAt = new Date().toISOString();
        const requestedBy = req.user?.email || req.user?.userId || "Payroll Reviewer";
        const normalizedItems = Array.isArray(items) ? items.map((i) => String(i).trim()).filter(Boolean) : [];
        const normalizedNote = String(note || "").trim();
        const changeSummary = [
            normalizedNote,
            normalizedItems.length > 0 ? `Items: ${normalizedItems.join("; ")}` : "",
        ]
            .filter(Boolean)
            .join(" | ");
        // M-P1-08(2): Persist change request directly on PayrollRun & PayrollRunComment (not dead tenantSettings keys)
        const existingVariance = run.varianceSummary && typeof run.varianceSummary === "object" && !Array.isArray(run.varianceSummary)
            ? run.varianceSummary
            : {};
        const changeRequest = {
            items: normalizedItems,
            note: normalizedNote,
            requestedBy,
            requestedAt,
        };
        const prevHistory = Array.isArray(existingVariance.changeRequests)
            ? existingVariance.changeRequests
            : [];
        const updated = await prisma_1.rawPrisma.payrollRun.update({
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
        await prisma_1.rawPrisma.payrollRunComment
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
            ?.catch?.(() => { });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId: req.user?.userId || "payroll_admin",
            action: "PAYROLL_REQUEST_CHANGES",
            entityType: "PayrollRun",
            entityId: run.id,
            details: changeRequest,
        }).catch(() => { });
        return res.json({ run: updated, changeRequest });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/me/payslips/:id/ask", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const messages = await readTenantSetting(tenantId, "figma_payroll", `ask_payroll_${req.params.id}`, []);
        return res.json({ messages });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/me/payslips/:id/ask", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const text = String(req.body?.message || "").trim();
        if (!text)
            return res.status(400).json({ error: "Message cannot be empty" });
        const key = `ask_payroll_${req.params.id}`;
        const messages = await readTenantSetting(tenantId, "figma_payroll", key, []);
        const msg = {
            id: crypto_1.default.randomUUID(),
            sender: req.user?.email || "Employee",
            role: req.body?.role || "employee",
            message: text,
            resolved: false,
            createdAt: new Date().toISOString(),
        };
        const next = [...messages, msg];
        await writeTenantSetting(tenantId, "figma_payroll", key, next, req.user?.userId);
        return res.status(201).json({ messages: next });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// ===========================================================================
// 9. PERFORMANCE BIAS LINTER, PROJECT WIDGET CONFIG & NOTIFICATION TRIAGE
// ===========================================================================
exports.figmaSuiteRouter.post("/performance/lint-text", async (req, res) => {
    try {
        const text = String(req.body?.text || "").trim();
        const warnings = [];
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/projects/:projectId/config", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const cfg = await readTenantSetting(tenantId, "figma_projects", `proj_cfg_${req.params.projectId}`, {
            hiddenWidgets: [],
            columnSettings: [
                { key: "TODO", label: "To Do", wipLimit: 0, color: "#64748b" },
                { key: "IN_PROGRESS", label: "In Progress", wipLimit: 6, color: "#0d6efd" },
                { key: "IN_REVIEW", label: "In Review", wipLimit: 4, color: "#f59e0b" },
                { key: "DONE", label: "Done", wipLimit: 0, color: "#16a34a" },
            ],
        });
        return res.json(cfg);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.put("/projects/:projectId/config", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const key = `proj_cfg_${req.params.projectId}`;
        const existing = await readTenantSetting(tenantId, "figma_projects", key, {});
        const updated = {
            hiddenWidgets: req.body?.hiddenWidgets ?? existing.hiddenWidgets ?? [],
            columnSettings: req.body?.columnSettings ?? existing.columnSettings ?? [],
            updatedAt: new Date().toISOString(),
        };
        await writeTenantSetting(tenantId, "figma_projects", key, updated, req.user?.userId);
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.get("/notifications/triage", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const triage = await readTenantSetting(tenantId, "figma_notifications", `notif_triage_${req.user?.userId || "all"}`, {});
        return res.json({ triage });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.figmaSuiteRouter.post("/notifications/:id/triage", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const bucket = String(req.body?.bucket || "important");
        const key = `notif_triage_${req.user?.userId || "all"}`;
        const triage = await readTenantSetting(tenantId, "figma_notifications", key, {});
        triage[req.params.id] = bucket;
        await writeTenantSetting(tenantId, "figma_notifications", key, triage, req.user?.userId);
        return res.json({ triage });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
