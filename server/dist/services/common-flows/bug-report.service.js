"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BugReportService = exports.bugReportPayloadSchema = exports.BUG_SEVERITIES = exports.BUG_CATEGORIES = void 0;
const crypto_1 = __importDefault(require("crypto"));
const zod_1 = require("zod");
const prisma_1 = require("../../prisma");
const template_renderer_service_1 = require("../global-notifications/template-renderer.service");
exports.BUG_CATEGORIES = [
    "login",
    "attendance",
    "leave",
    "payroll",
    "chat",
    "meetings",
    "documents",
    "notifications",
    "performance",
    "other",
];
exports.BUG_SEVERITIES = ["low", "medium", "high", "critical"];
exports.bugReportPayloadSchema = zod_1.z.object({
    title: zod_1.z.string().trim().min(3, "Bug title must be at least 3 characters").max(180),
    description: zod_1.z.string().trim().min(10, "Please describe the issue in at least 10 characters").max(4000),
    category: zod_1.z.enum(exports.BUG_CATEGORIES).default("other"),
    severity: zod_1.z.enum(exports.BUG_SEVERITIES).default("medium"),
    affectedModule: zod_1.z.string().trim().max(120).optional(),
    screenshotUrl: zod_1.z
        .string()
        .trim()
        .max(1000)
        .nullable()
        .optional(),
    diagnostics: zod_1.z
        .object({
        deviceModel: zod_1.z.string().trim().max(120).optional(),
        appVersion: zod_1.z.string().trim().max(40).optional(),
        platform: zod_1.z.enum(["android", "ios", "web"]).default("web"),
        osVersion: zod_1.z.string().trim().max(80).optional(),
        networkStatus: zod_1.z.string().trim().max(40).optional(),
        screenRoute: zod_1.z.string().trim().max(240).optional(),
        viewport: zod_1.z.string().trim().max(60).optional(),
    })
        .optional(),
});
const SENSITIVE_PATTERNS = [
    /bearer\s+[a-z0-9._~+/-]+/gi,
    /eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/g,
    /(password|secret|token|authorization|apikey|api_key)\s*[:=]\s*\S+/gi,
];
function scrubSensitiveText(input) {
    let clean = (0, template_renderer_service_1.sanitizePlainText)(input);
    for (const rx of SENSITIVE_PATTERNS) {
        clean = clean.replace(rx, "[REDACTED]");
    }
    return clean;
}
function generateReferenceId() {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randPart = crypto_1.default.randomBytes(3).toString("hex").toUpperCase();
    return `BUG-${datePart}-${randPart}`;
}
class BugReportService {
    /**
     * Persists a sanitized Bug Report tied strictly to the authenticated user & tenant.
     * Never stores tokens, passwords, or private payroll data.
     */
    static async submitBugReport(input, actor) {
        const id = crypto_1.default.randomUUID();
        const referenceId = generateReferenceId();
        const nowIso = new Date().toISOString();
        const record = {
            id,
            referenceId,
            tenantId: actor.tenantId || null,
            userId: actor.userId,
            userEmail: actor.email || null,
            title: scrubSensitiveText(input.title),
            description: scrubSensitiveText(input.description),
            category: input.category,
            severity: input.severity,
            affectedModule: (0, template_renderer_service_1.sanitizePlainText)(input.affectedModule || input.category),
            screenshotUrl: (0, template_renderer_service_1.sanitizeSafeUrl)(input.screenshotUrl),
            diagnostics: {
                deviceModel: (0, template_renderer_service_1.sanitizePlainText)(input.diagnostics?.deviceModel || "Unknown"),
                appVersion: (0, template_renderer_service_1.sanitizePlainText)(input.diagnostics?.appVersion || "2.0.6"),
                platform: input.diagnostics?.platform || "web",
                osVersion: (0, template_renderer_service_1.sanitizePlainText)(input.diagnostics?.osVersion || "Unknown"),
                networkStatus: (0, template_renderer_service_1.sanitizePlainText)(input.diagnostics?.networkStatus || "online"),
                screenRoute: (0, template_renderer_service_1.sanitizePlainText)(input.diagnostics?.screenRoute || "/"),
                viewport: input.diagnostics?.viewport ? (0, template_renderer_service_1.sanitizePlainText)(input.diagnostics.viewport) : undefined,
            },
            status: "open",
            createdAt: nowIso,
        };
        const scope = actor.tenantId ? "TENANT" : "PLATFORM";
        const scopeId = actor.tenantId || null;
        await prisma_1.rawPrisma.setting.create({
            data: {
                scope,
                scopeId,
                group: "bug_reports",
                key: `bug_report_${id}`,
                valueJson: record,
                valueType: "JSON",
                isSecret: false,
            },
        });
        return record;
    }
    /**
     * Lists bug reports scoped strictly to the requesting user inside their tenant
     * (or all reports for Super Admin).
     */
    static async listBugReports(actor) {
        const where = { group: "bug_reports" };
        if (!actor.isSuperAdmin) {
            where.scope = actor.tenantId ? "TENANT" : "PLATFORM";
            where.scopeId = actor.tenantId || null;
        }
        const rows = await prisma_1.rawPrisma.setting.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: 100,
        });
        const records = rows
            .map((r) => r.valueJson)
            .filter((x) => Boolean(x && x.id && x.referenceId));
        if (actor.isSuperAdmin)
            return records;
        return records.filter((r) => r.userId === actor.userId && r.tenantId === (actor.tenantId || null));
    }
    /**
     * Super Admin triage/resolution update on any bug report.
     */
    static async updateBugReportStatus(id, updates, actorEmail) {
        const row = await prisma_1.rawPrisma.setting.findFirst({
            where: { group: "bug_reports", key: `bug_report_${id}` },
        });
        if (!row || !row.valueJson || typeof row.valueJson !== "object")
            return null;
        const prev = row.valueJson;
        const next = {
            ...prev,
            status: updates.status,
            resolutionNotes: updates.resolutionNotes ? (0, template_renderer_service_1.sanitizePlainText)(updates.resolutionNotes) : prev.resolutionNotes || null,
            updatedBy: actorEmail || "super_admin",
            updatedAt: new Date().toISOString(),
        };
        await prisma_1.rawPrisma.setting.update({
            where: { id: row.id },
            data: { valueJson: next, updatedAt: new Date() },
        });
        return next;
    }
}
exports.BugReportService = BugReportService;
