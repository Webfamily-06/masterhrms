"use strict";
/**
 * FIX-022 & FIX-069: Security & Scalability Static CI Scanners
 *
 * 1. Tracks the explicit system-level allowlist for `rawPrisma || proxiedPrisma`
 *    (strictly limited to pre-auth, public link, webhook, cron, startup/bootstrap,
 *    and cross-tenant Super Admin infrastructure files).
 * 2. Repository-aware scanner for bounded vs documented-exception vs unbounded
 *    Prisma `.findMany()` calls with line-level references, canonical pagination
 *    recognition (`parsePaginationParams`, `parseBoundedListParams`, `resolveSafeTake`,
 *    `parsePagination`, `paginate`), `@bounded-exception:` rationale tracking, and
 *    tenant-filter hygiene checks.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NON_TENANT_SCOPED_ROUTE_ALLOWLIST = exports.RAW_PRISMA_SYSTEM_ALLOWLIST = void 0;
exports.scanUnallowlistedRawPrismaFallback = scanUnallowlistedRawPrismaFallback;
exports.scanBoundedFindManyCoverage = scanBoundedFindManyCoverage;
exports.scanUnboundedRouteQueries = scanUnboundedRouteQueries;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
exports.RAW_PRISMA_SYSTEM_ALLOWLIST = new Set([
    // Pre-auth, host routing, bootstrap, public files & cross-tenant platform routes
    "auth.routes.ts",
    "public-files.routes.ts",
    "tenant-domain.routes.ts",
    "tenant-onboarding.routes.ts",
    "workspace-bootstrap.routes.ts",
    "workspace-routing.routes.ts",
    "platform-support.routes.ts",
    "supergroups-scim.routes.ts",
    "index.ts",
    // Middleware / infra / RBAC / startup / background workers / webhooks / storage admin
    "domain-rbac.middleware.ts",
    "store-scope.middleware.ts",
    "uploads-security.middleware.ts",
    "workspace-host.middleware.ts",
    "hrm-permissions-catalog.ts",
    "retail-roles-sync.ts",
    "backfill_media_to_file_manager.ts",
    "ai-gateway.service.ts",
    "booking-conferencing.service.ts",
    "cloud-drive-vault.service.ts",
    "commerce-webhook.service.ts",
    "conferencing-entitlement.service.ts",
    "conferencing-sync.service.ts",
    "conferencing-token.service.ts",
    "conferencing-webhook.service.ts",
    "employee-system-id.service.ts",
    "esignature-envelope.service.ts",
    "external-connectors.service.ts",
    "file-invariants.service.ts",
    "idempotency.service.ts",
    "media.service.ts",
    "meeting-oauth-bridge.service.ts",
    "omnichannel-broker.service.ts",
    "outbound-webhooks.service.ts",
    "partner-portal-auth.service.ts",
    "payment-orchestrator.service.ts",
    "project-connectors.service.ts",
    "public-api.service.ts",
    "quota.service.ts",
    "quota-governance.service.ts",
    "r2-tenant-storage.service.ts",
    "settings.service.ts",
    "sidebar-menu.service.ts",
    "sms-gateway.service.ts",
    "storage-admin.service.ts",
    "storage-forecast.service.ts",
    "storage-migration.service.ts",
    "storage-reconciliation.service.ts",
    "storage-retention.service.ts",
    "storage-usage.engine.ts",
    "strategy-studio.service.ts",
    "streaming-archival.service.ts",
    "supergroups.service.ts",
    "system-folder.service.ts",
    "tenant-lifecycle-sync.service.ts",
    "tenant-onboarding.service.ts",
    "tenant-sequence.service.ts",
    "vertical-pack-engine.service.ts",
    "webhook-retry.worker.ts",
    "whatsapp-embedded-signup.service.ts",
    "whatsapp-template.service.ts",
    "workflow-dag.service.ts",
    "zero-trust-sso.service.ts",
    "zoom-webhook.service.ts",
]);
/**
 * Route files legitimately operating at platform / pre-auth / public-catalog scope
 * where cross-tenant or global queries without a tenantId clause are intentional.
 */
exports.NON_TENANT_SCOPED_ROUTE_ALLOWLIST = new Set([
    "auth.routes.ts",
    "super.routes.ts",
    "super-api-keys.routes.ts",
    "super-broadcasts.routes.ts",
    "super-insights.routes.ts",
    "super-tenant-lifecycle.routes.ts",
    "supergroups-scim.routes.ts",
    "platform-foundation.routes.ts",
    "platform-support.routes.ts",
    "public-files.routes.ts",
    "tenant-domain.routes.ts",
    "tenant-onboarding.routes.ts",
    "workspace-bootstrap.routes.ts",
    "workspace-routing.routes.ts",
    "addons.routes.ts",
    "billing.routes.ts",
    "cms.routes.ts",
    "common-flows.routes.ts",
    "global-notifications.routes.ts",
]);
function walkTs(dir, out = []) {
    if (!fs_1.default.existsSync(dir))
        return out;
    for (const entry of fs_1.default.readdirSync(dir, { withFileTypes: true })) {
        const full = path_1.default.join(dir, entry.name);
        if (entry.isDirectory())
            walkTs(full, out);
        else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts"))
            out.push(full);
    }
    return out;
}
function lineNumberAt(txt, idx) {
    let line = 1;
    for (let i = 0; i < idx && i < txt.length; i++) {
        if (txt.charCodeAt(i) === 10)
            line++;
    }
    return line;
}
function extractBalancedObjectWindow(txt, callIdx) {
    const openParen = txt.indexOf("(", callIdx);
    if (openParen < 0)
        return "";
    const openBrace = txt.indexOf("{", openParen);
    if (openBrace < 0 || openBrace - openParen > 25) {
        return txt.slice(openParen, Math.min(txt.length, openParen + 400));
    }
    let depth = 0;
    let quote = null;
    for (let i = openBrace; i < txt.length && i < openBrace + 5000; i++) {
        const ch = txt[i];
        if (quote) {
            if (ch === "\\" && i + 1 < txt.length) {
                i++;
                continue;
            }
            if (ch === quote)
                quote = null;
            continue;
        }
        if (ch === "'" || ch === '"' || ch === "`") {
            quote = ch;
            continue;
        }
        if (ch === "{")
            depth++;
        else if (ch === "}") {
            depth--;
            if (depth === 0)
                return txt.slice(openBrace, i + 1);
        }
    }
    return txt.slice(openBrace, Math.min(txt.length, openBrace + 1500));
}
function scanUnallowlistedRawPrismaFallback(srcRoot = path_1.default.resolve("server/src")) {
    const violations = [];
    for (const file of walkTs(srcRoot)) {
        const base = path_1.default.basename(file);
        if (base === "security-ci-scanners.ts" || exports.RAW_PRISMA_SYSTEM_ALLOWLIST.has(base))
            continue;
        const txt = fs_1.default.readFileSync(file, "utf8");
        if (/\brawPrisma\s*\|\|\s*proxiedPrisma\b/.test(txt)) {
            violations.push(path_1.default.relative(process.cwd(), file));
        }
    }
    return violations;
}
const CANONICAL_PAGINATION_RE = /\b(parsePaginationParams|parseBoundedListParams|resolveSafeTake|resolveSafeSkip|parsePagination|paginate)\b/;
function scanBoundedFindManyCoverage(routesDir = path_1.default.resolve("server/src/routes")) {
    let totalFindMany = 0;
    let explicitlyBoundedFindMany = 0;
    let documentedExceptionFindMany = 0;
    let unboundedFindMany = 0;
    const unboundedFiles = [];
    const missingTenantFilterWarnings = [];
    const findings = [];
    for (const file of walkTs(routesDir)) {
        const txt = fs_1.default.readFileSync(file, "utf8");
        const base = path_1.default.basename(file);
        const relativePath = path_1.default.relative(process.cwd(), file).replace(/\\/g, "/");
        const matches = [...txt.matchAll(/([a-zA-Z0-9_$]+)\.findMany\s*\(/g)];
        if (matches.length === 0)
            continue;
        const fileUnboundedLines = [];
        for (const m of matches) {
            const idx = m.index ?? 0;
            const lineStart = txt.lastIndexOf("\n", idx) + 1;
            const linePrefix = txt.slice(lineStart, idx);
            if (/^\s*(\/\/|\*|\/\*)/.test(linePrefix))
                continue;
            totalFindMany++;
            const model = m[1] || "unknown";
            const line = lineNumberAt(txt, idx);
            const windowSlice = extractBalancedObjectWindow(txt, idx);
            const preSlice = txt.slice(Math.max(0, idx - 350), idx);
            const handlerPreSlice = txt.slice(Math.max(0, idx - 1800), idx);
            const exceptionMatch = preSlice.match(/@bounded-exception:\s*([^\r\n]+)/);
            const hasTake = /\btake\s*(?::|,|\s*\})/.test(windowSlice);
            const usesCanonicalHelper = CANONICAL_PAGINATION_RE.test(windowSlice) ||
                (hasTake && CANONICAL_PAGINATION_RE.test(handlerPreSlice));
            const hasLegacyBoundedSignal = /\btake\s*(?::|,|\s*\})|\bparsePaginationParams\b|\bparseBoundedListParams\b|\bresolveSafeTake\b|\bpagination\b|\blimit\b/.test(windowSlice);
            // Tenant scoping check (req.tenantId, where.tenantId, tenantPrisma proxy, or explicit tenant_id)
            const usesTenantProxy = /\b(prisma|tx|tenantPrisma|db)\b/.test(txt.slice(Math.max(0, idx - 60), idx));
            const hasExplicitTenantFilter = /\b(tenantId|tenant_id|organizationId)\b/.test(windowSlice) ||
                /\b(tenantId|getTenantId|requireTenant|tenantScope)\b/.test(handlerPreSlice) ||
                (/\bprisma\./.test(txt.slice(Math.max(0, idx - 25), idx + 15)) &&
                    !/rawPrisma\./.test(txt.slice(Math.max(0, idx - 25), idx + 15)));
            const hasTenantFilter = hasExplicitTenantFilter || usesTenantProxy;
            let status;
            if (hasTake || hasLegacyBoundedSignal) {
                status = "bounded";
                explicitlyBoundedFindMany++;
            }
            else if (exceptionMatch) {
                status = "exception";
                documentedExceptionFindMany++;
            }
            else {
                status = "unbounded";
                unboundedFindMany++;
                fileUnboundedLines.push(line);
            }
            if (!exports.NON_TENANT_SCOPED_ROUTE_ALLOWLIST.has(base) && !hasExplicitTenantFilter) {
                missingTenantFilterWarnings.push({ file: base, relativePath, line, model });
            }
            findings.push({
                file: base,
                relativePath,
                line,
                model,
                status,
                exceptionReason: exceptionMatch ? exceptionMatch[1].trim() : undefined,
                usesCanonicalHelper,
                hasTenantFilter,
            });
        }
        if (fileUnboundedLines.length > 0) {
            unboundedFiles.push({
                file: base,
                count: fileUnboundedLines.length,
                lines: fileUnboundedLines,
            });
        }
    }
    unboundedFiles.sort((a, b) => b.count - a.count);
    return {
        totalFindMany,
        // Preserve backward-compatible `boundedFindMany` field representing total covered (bounded + documented exceptions)
        boundedFindMany: explicitlyBoundedFindMany + documentedExceptionFindMany,
        explicitlyBoundedFindMany,
        documentedExceptionFindMany,
        unboundedFindMany,
        unboundedFiles,
        missingTenantFilterWarnings,
        findings,
    };
}
/**
 * CI Guard helper: returns actionable `file:line` strings for any unguarded `.findMany()`
 * lacking both explicit pagination (`take:`) and a documented `@bounded-exception:` justification.
 */
function scanUnboundedRouteQueries(routesDir = path_1.default.resolve("server/src/routes")) {
    const report = scanBoundedFindManyCoverage(routesDir);
    return report.findings
        .filter((f) => f.status === "unbounded")
        .map((f) => `${f.relativePath}:${f.line} (${f.model}.findMany)`);
}
