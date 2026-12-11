import crypto from "crypto";
import { z } from "zod";
import { rawPrisma as prisma } from "../../prisma";
import { sanitizePlainText, sanitizeSafeUrl } from "../global-notifications/template-renderer.service";

export const BUG_CATEGORIES = [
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
] as const;

export const BUG_SEVERITIES = ["low", "medium", "high", "critical"] as const;

export const bugReportPayloadSchema = z.object({
  title: z.string().trim().min(3, "Bug title must be at least 3 characters").max(180),
  description: z.string().trim().min(10, "Please describe the issue in at least 10 characters").max(4000),
  category: z.enum(BUG_CATEGORIES).default("other"),
  severity: z.enum(BUG_SEVERITIES).default("medium"),
  affectedModule: z.string().trim().max(120).optional(),
  screenshotUrl: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .optional(),
  diagnostics: z
    .object({
      deviceModel: z.string().trim().max(120).optional(),
      appVersion: z.string().trim().max(40).optional(),
      platform: z.enum(["android", "ios", "web"]).default("web"),
      osVersion: z.string().trim().max(80).optional(),
      networkStatus: z.string().trim().max(40).optional(),
      screenRoute: z.string().trim().max(240).optional(),
      viewport: z.string().trim().max(60).optional(),
    })
    .optional(),
});

export interface StoredBugReport {
  id: string;
  referenceId: string;
  tenantId: string | null;
  userId: string;
  userEmail: string | null;
  title: string;
  description: string;
  category: (typeof BUG_CATEGORIES)[number];
  severity: (typeof BUG_SEVERITIES)[number];
  affectedModule: string;
  screenshotUrl: string | null;
  diagnostics: {
    deviceModel: string;
    appVersion: string;
    platform: "android" | "ios" | "web";
    osVersion: string;
    networkStatus: string;
    screenRoute: string;
    viewport?: string;
  };
  status: "open" | "triaged" | "resolved" | "closed";
  createdAt: string;
}

const SENSITIVE_PATTERNS = [
  /bearer\s+[a-z0-9._~+/-]+/gi,
  /eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/g,
  /(password|secret|token|authorization|apikey|api_key)\s*[:=]\s*\S+/gi,
];

function scrubSensitiveText(input: string): string {
  let clean = sanitizePlainText(input);
  for (const rx of SENSITIVE_PATTERNS) {
    clean = clean.replace(rx, "[REDACTED]");
  }
  return clean;
}

function generateReferenceId(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `BUG-${datePart}-${randPart}`;
}

export class BugReportService {
  /**
   * Persists a sanitized Bug Report tied strictly to the authenticated user & tenant.
   * Never stores tokens, passwords, or private payroll data.
   */
  public static async submitBugReport(
    input: z.infer<typeof bugReportPayloadSchema>,
    actor: { userId: string; email?: string | null; tenantId?: string | null }
  ): Promise<StoredBugReport> {
    const id = crypto.randomUUID();
    const referenceId = generateReferenceId();
    const nowIso = new Date().toISOString();

    const record: StoredBugReport = {
      id,
      referenceId,
      tenantId: actor.tenantId || null,
      userId: actor.userId,
      userEmail: actor.email || null,
      title: scrubSensitiveText(input.title),
      description: scrubSensitiveText(input.description),
      category: input.category,
      severity: input.severity,
      affectedModule: sanitizePlainText(input.affectedModule || input.category),
      screenshotUrl: sanitizeSafeUrl(input.screenshotUrl),
      diagnostics: {
        deviceModel: sanitizePlainText(input.diagnostics?.deviceModel || "Unknown"),
        appVersion: sanitizePlainText(input.diagnostics?.appVersion || "2.0.6"),
        platform: input.diagnostics?.platform || "web",
        osVersion: sanitizePlainText(input.diagnostics?.osVersion || "Unknown"),
        networkStatus: sanitizePlainText(input.diagnostics?.networkStatus || "online"),
        screenRoute: sanitizePlainText(input.diagnostics?.screenRoute || "/"),
        viewport: input.diagnostics?.viewport ? sanitizePlainText(input.diagnostics.viewport) : undefined,
      },
      status: "open",
      createdAt: nowIso,
    };

    const scope = actor.tenantId ? "TENANT" : "PLATFORM";
    const scopeId = actor.tenantId || null;

    await prisma.setting.create({
      data: {
        scope,
        scopeId,
        group: "bug_reports",
        key: `bug_report_${id}`,
        valueJson: record as any,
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
  public static async listBugReports(actor: {
    userId: string;
    tenantId?: string | null;
    isSuperAdmin?: boolean;
  }): Promise<StoredBugReport[]> {
    const where: any = { group: "bug_reports" };
    if (!actor.isSuperAdmin) {
      where.scope = actor.tenantId ? "TENANT" : "PLATFORM";
      where.scopeId = actor.tenantId || null;
    }

    const rows = await prisma.setting.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const records = rows
      .map((r) => r.valueJson as unknown as StoredBugReport | null)
      .filter((x): x is StoredBugReport => Boolean(x && x.id && x.referenceId));

    if (actor.isSuperAdmin) return records;
    return records.filter((r) => r.userId === actor.userId && r.tenantId === (actor.tenantId || null));
  }

  /**
   * Super Admin triage/resolution update on any bug report.
   */
  public static async updateBugReportStatus(
    id: string,
    updates: { status: "open" | "triaged" | "resolved" | "closed"; resolutionNotes?: string | null },
    actorEmail?: string | null
  ): Promise<(StoredBugReport & { resolutionNotes?: string | null; updatedBy?: string | null; updatedAt?: string }) | null> {
    const row = await prisma.setting.findFirst({
      where: { group: "bug_reports", key: `bug_report_${id}` },
    });
    if (!row || !row.valueJson || typeof row.valueJson !== "object") return null;
    const prev = row.valueJson as unknown as StoredBugReport;
    const next = {
      ...prev,
      status: updates.status,
      resolutionNotes: updates.resolutionNotes ? sanitizePlainText(updates.resolutionNotes) : (prev as any).resolutionNotes || null,
      updatedBy: actorEmail || "super_admin",
      updatedAt: new Date().toISOString(),
    };
    await prisma.setting.update({
      where: { id: row.id },
      data: { valueJson: next as any, updatedAt: new Date() },
    });
    return next;
  }
}
