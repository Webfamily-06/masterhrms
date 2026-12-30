"use strict";
/**
 * MASTERHRMS — Batch S-0 Production Database Safety Guardrails
 *
 * Operation-level protection for shared Supabase PostgreSQL architecture.
 *
 * Core design principles:
 * 1. Preserves intentional local development & approved application testing
 *    against the configured database (`normal_app_connection` is allowed in dev).
 * 2. Blocks accidental destructive operations (`db push`, `migrate reset`,
 *    `migrate dev`, unapproved `migrate deploy`, unapproved rollbacks/seeds)
 *    against the production Supabase database.
 * 3. Blocks automated test suites from inheriting production `.env` credentials
 *    or connecting to the production database.
 * 4. Redacts ALL credentials, passwords, tokens, and raw connection strings
 *    from audit logs and error messages.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DatabaseSafetyError = exports.EXTERNAL_DISPATCH_WORKERS = exports.ALL_BACKGROUND_WORKERS = exports.KNOWN_PRODUCTION_SUPABASE_PROJECT_REF = void 0;
exports.isServerlessEnvironment = isServerlessEnvironment;
exports.isTestEnvironment = isTestEnvironment;
exports.detectRuntimeMode = detectRuntimeMode;
exports.sanitizeSafetyText = sanitizeSafetyText;
exports.redactDatabaseUrl = redactDatabaseUrl;
exports.getProductionProjectRefs = getProductionProjectRefs;
exports.getProductionHostPatterns = getProductionHostPatterns;
exports.classifyDatabaseUrl = classifyDatabaseUrl;
exports.isProductionDatabaseUrl = isProductionDatabaseUrl;
exports.evaluateDatabaseOperation = evaluateDatabaseOperation;
exports.emitDatabaseSafetyAuditLog = emitDatabaseSafetyAuditLog;
exports.assertDatabaseOperationAllowed = assertDatabaseOperationAllowed;
exports.resolveBackgroundWorkerConfig = resolveBackgroundWorkerConfig;
exports.createSeedUserIfAbsent = createSeedUserIfAbsent;
exports.KNOWN_PRODUCTION_SUPABASE_PROJECT_REF = "ofzbhbcnizyegroggkxl";
exports.ALL_BACKGROUND_WORKERS = [
    "outbox",
    "email_outbox",
    "mail_worker",
    "webhook_retry",
    "chat_scheduled",
    "scheduler",
];
exports.EXTERNAL_DISPATCH_WORKERS = new Set([
    "email_outbox",
    "mail_worker",
    "webhook_retry",
    "chat_scheduled",
    "scheduler",
]);
class DatabaseSafetyError extends Error {
    code;
    decision;
    constructor(decision) {
        super(sanitizeSafetyText(`[DB-SAFETY:${decision.code}] ${decision.reason}`));
        this.name = "DatabaseSafetyError";
        this.code = decision.code;
        this.decision = decision;
    }
}
exports.DatabaseSafetyError = DatabaseSafetyError;
const LOCAL_HOSTS = new Set([
    "localhost",
    "127.0.0.1",
    "::1",
    "[::1]",
    "host.docker.internal",
    "postgres",
    "db",
]);
function isTruthyFlag(val) {
    if (!val)
        return false;
    const norm = val.trim().toLowerCase();
    return norm === "true" || norm === "1" || norm === "yes";
}
function isFalsyFlag(val) {
    if (!val)
        return false;
    const norm = val.trim().toLowerCase();
    return norm === "false" || norm === "0" || norm === "no";
}
function isServerlessEnvironment(env = process.env) {
    return Boolean(env.VERCEL ||
        env.AWS_LAMBDA_FUNCTION_NAME ||
        env.LAMBDA_TASK_ROOT);
}
function isTestEnvironment(env = process.env) {
    return Boolean(env.NODE_ENV === "test" ||
        env.VITEST === "true" ||
        env.VITEST === "1" ||
        env.VITEST_WORKER_ID ||
        env.JEST_WORKER_ID ||
        env.PLAYWRIGHT_TEST === "1");
}
function detectRuntimeMode(env = process.env) {
    if (isTestEnvironment(env)) {
        return "test";
    }
    if (env.NODE_ENV === "production" || env.VERCEL_ENV === "production") {
        return "production";
    }
    return "development";
}
/**
 * Strips credentials, connection strings, bearer tokens, and secret-like values
 * from any log or error text so secrets can never leak through safety diagnostics.
 */
function sanitizeSafetyText(input) {
    if (!input)
        return "";
    return input
        .replace(/\b(postgres(?:ql)?|mysql|rediss?|mongodb(?:\+srv)?):\/\/[^\s"'`]+/gi, (match) => redactDatabaseUrl(match))
        .replace(/\bBearer\s+[A-Za-z0-9._\-+/=]+/gi, "Bearer <redacted>")
        .replace(/\bgh[pousr]_[A-Za-z0-9_]{10,}\b/g, "<redacted-gh-token>")
        .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "<redacted-jwt>")
        .replace(/((?:password|passwd|pwd|secret|token|apikey|api_key)\s*[=:]\s*)([^\s,;'"`&]+)/gi, "$1<redacted>");
}
/**
 * Produces a credential-free database target string:
 * `postgresql://<redacted>@host:port/database`
 */
function redactDatabaseUrl(rawUrl) {
    if (!rawUrl || !rawUrl.trim()) {
        return "<unset>";
    }
    try {
        const parsed = new URL(rawUrl.trim());
        const portPart = parsed.port ? `:${parsed.port}` : "";
        const dbPart = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "";
        const hasAuth = Boolean(parsed.username || parsed.password);
        const authPart = hasAuth ? "<redacted>@" : "";
        return `${parsed.protocol}//${authPart}${parsed.hostname}${portPart}${dbPart}`;
    }
    catch {
        return "<redacted-unparseable-url>";
    }
}
function getProductionProjectRefs(env = process.env) {
    const refs = new Set([exports.KNOWN_PRODUCTION_SUPABASE_PROJECT_REF]);
    const extra = env.PRODUCTION_DB_PROJECT_REF || env.PRODUCTION_SUPABASE_PROJECT_REF || "";
    for (const part of extra.split(",")) {
        const trimmed = part.trim().toLowerCase();
        if (trimmed)
            refs.add(trimmed);
    }
    return Array.from(refs);
}
function getProductionHostPatterns(env = process.env) {
    const raw = env.PRODUCTION_DB_HOST_PATTERNS || "";
    return raw
        .split(",")
        .map((p) => p.trim().toLowerCase())
        .filter(Boolean);
}
function classifyDatabaseUrl(rawUrl, env = process.env) {
    if (!rawUrl || !rawUrl.trim()) {
        return {
            present: false,
            validUrl: false,
            protocol: null,
            host: null,
            port: null,
            database: null,
            redactedUrl: "<unset>",
            isLocalHost: false,
            isSupabaseCloudHost: false,
            matchedProjectRef: null,
            isProductionTarget: false,
            matchReason: "DATABASE_URL is not set",
        };
    }
    let parsed;
    try {
        parsed = new URL(rawUrl.trim());
    }
    catch {
        return {
            present: true,
            validUrl: false,
            protocol: null,
            host: null,
            port: null,
            database: null,
            redactedUrl: "<redacted-unparseable-url>",
            isLocalHost: false,
            isSupabaseCloudHost: false,
            matchedProjectRef: null,
            isProductionTarget: false,
            matchReason: "Unparseable database URL",
        };
    }
    const host = parsed.hostname.toLowerCase();
    const username = decodeURIComponent(parsed.username || "").toLowerCase();
    const port = parsed.port || null;
    const database = parsed.pathname.replace(/^\/+/, "") || null;
    const redactedUrl = redactDatabaseUrl(rawUrl);
    const isLocalHost = LOCAL_HOSTS.has(host) || host.endsWith(".local") || host.startsWith("127.");
    const isSupabaseCloudHost = host.endsWith(".pooler.supabase.com") ||
        host.endsWith(".supabase.co") ||
        host.endsWith(".supabase.com");
    const prodRefs = getProductionProjectRefs(env);
    let matchedProjectRef = null;
    for (const ref of prodRefs) {
        if (username.includes(ref) || host.includes(ref)) {
            matchedProjectRef = ref;
            break;
        }
    }
    const customHostPatterns = getProductionHostPatterns(env);
    const matchedCustomHost = customHostPatterns.find((pattern) => host === pattern || host.endsWith(`.${pattern}`) || host.includes(pattern));
    let isProductionTarget = false;
    let matchReason = "Non-production database target";
    if (isLocalHost) {
        isProductionTarget = false;
        matchReason = "Localhost database target";
    }
    else if (matchedProjectRef) {
        isProductionTarget = true;
        matchReason = `Matched known production Supabase project ref (${matchedProjectRef})`;
    }
    else if (matchedCustomHost) {
        isProductionTarget = true;
        matchReason = `Matched configured PRODUCTION_DB_HOST_PATTERNS (${matchedCustomHost})`;
    }
    else if (env.MASTERHRMS_DB_TIER?.trim().toLowerCase() === "production") {
        isProductionTarget = true;
        matchReason = "Explicit MASTERHRMS_DB_TIER=production";
    }
    else if (isSupabaseCloudHost && env.MASTERHRMS_NON_PROD_SUPABASE_REF?.trim()) {
        const allowedNonProdRef = env.MASTERHRMS_NON_PROD_SUPABASE_REF.trim().toLowerCase();
        if (!username.includes(allowedNonProdRef) && !host.includes(allowedNonProdRef)) {
            isProductionTarget = true;
            matchReason = "Supabase cloud host does not match approved non-production project ref";
        }
    }
    return {
        present: true,
        validUrl: true,
        protocol: parsed.protocol,
        host,
        port,
        database,
        redactedUrl,
        isLocalHost,
        isSupabaseCloudHost,
        matchedProjectRef,
        isProductionTarget,
        matchReason,
    };
}
function isProductionDatabaseUrl(rawUrl, env = process.env) {
    return classifyDatabaseUrl(rawUrl, env).isProductionTarget;
}
function hasApprovedProductionMaintenance(env, expectedRef) {
    const missing = [];
    if (!isTruthyFlag(env.MASTERHRMS_PROD_MAINTENANCE_APPROVED)) {
        missing.push("MASTERHRMS_PROD_MAINTENANCE_APPROVED=true");
    }
    const confirmedRef = (env.MASTERHRMS_PROD_CONFIRM_REF || "").trim().toLowerCase();
    if (!confirmedRef || confirmedRef !== expectedRef.toLowerCase()) {
        missing.push(`MASTERHRMS_PROD_CONFIRM_REF=${expectedRef}`);
    }
    if (!(env.MASTERHRMS_PROD_MIGRATION_TICKET || "").trim()) {
        missing.push("MASTERHRMS_PROD_MIGRATION_TICKET=<APPROVED-TICKET-ID>");
    }
    return { approved: missing.length === 0, missing };
}
function buildAuditRecord(params) {
    return {
        timestamp: new Date().toISOString(),
        event: "db_safety_guard_decision",
        operation: params.operation,
        scriptName: params.scriptName || null,
        runtimeMode: params.runtimeMode,
        allowed: params.allowed,
        dryRunOnly: params.dryRunOnly,
        code: params.code,
        isProductionTarget: params.isProductionTarget,
        targetRedacted: params.primaryTarget.redactedUrl,
        directTargetRedacted: params.directTarget ? params.directTarget.redactedUrl : null,
        reason: sanitizeSafetyText(params.reason),
    };
}
function evaluateDatabaseOperation(input) {
    const env = input.env || process.env;
    const runtimeMode = detectRuntimeMode(env);
    const cliArgs = input.cliArgs || [];
    const primaryTarget = classifyDatabaseUrl(input.databaseUrl ?? env.DATABASE_URL, env);
    const directTarget = input.directUrl !== undefined || env.DIRECT_URL !== undefined
        ? classifyDatabaseUrl(input.directUrl ?? env.DIRECT_URL, env)
        : null;
    const isProductionTarget = primaryTarget.isProductionTarget || Boolean(directTarget?.isProductionTarget);
    const expectedRef = primaryTarget.matchedProjectRef ||
        directTarget?.matchedProjectRef ||
        exports.KNOWN_PRODUCTION_SUPABASE_PROJECT_REF;
    const decide = (opts) => {
        const dryRunOnly = Boolean(opts.dryRunOnly);
        const auditRecord = buildAuditRecord({
            operation: input.operation,
            scriptName: input.scriptName,
            runtimeMode,
            allowed: opts.allowed,
            dryRunOnly,
            code: opts.code,
            isProductionTarget,
            primaryTarget,
            directTarget,
            reason: opts.reason,
        });
        return {
            allowed: opts.allowed,
            dryRunOnly,
            code: opts.code,
            reason: sanitizeSafetyText(opts.reason),
            runtimeMode,
            operation: input.operation,
            isProductionTarget,
            primaryTarget,
            directTarget,
            requiredProcedure: opts.requiredProcedure,
            auditRecord,
        };
    };
    // Safe non-mutating codegen/audit operations
    if (input.operation === "prisma_generate" || input.operation === "readonly_audit") {
        return decide({
            allowed: true,
            code: "SAFE_READONLY_OPERATION",
            reason: `Operation '${input.operation}' does not mutate production schema or data.`,
        });
    }
    // Test environment must NEVER touch the production database
    if (runtimeMode === "test" || input.operation === "test_database_access") {
        if (isProductionTarget) {
            return decide({
                allowed: false,
                code: "BLOCKED_TEST_PROD_DB_ACCESS",
                reason: `Blocked '${input.operation}' in test mode: target resolves to production database (${primaryTarget.redactedUrl}). Automated tests must use mocked Prisma clients or an isolated local test database.`,
            });
        }
        return decide({
            allowed: true,
            code: "ALLOWED_NON_PROD_TEST_DB",
            reason: "Test database target is non-production.",
        });
    }
    // Normal runtime application connection — PRESERVED in development and production!
    if (input.operation === "normal_app_connection") {
        return decide({
            allowed: true,
            code: isProductionTarget
                ? "ALLOWED_APP_CONNECTION_SHARED_PROD"
                : "ALLOWED_APP_CONNECTION_NON_PROD",
            reason: isProductionTarget
                ? `Allowed normal application connection in '${runtimeMode}' mode (${primaryTarget.redactedUrl}); destructive CLI/seed/rollback operations remain blocked.`
                : `Allowed normal application connection in '${runtimeMode}' mode (${primaryTarget.redactedUrl}).`,
        });
    }
    // Unconditionally prohibited commands against production target via ordinary CLI
    if (input.operation === "prisma_db_push" ||
        input.operation === "prisma_migrate_reset" ||
        input.operation === "prisma_migrate_dev") {
        if (isProductionTarget) {
            return decide({
                allowed: false,
                code: "BLOCKED_DESTRUCTIVE_PRISMA_PROD",
                reason: `Blocked '${input.operation}' against production database (${primaryTarget.redactedUrl}). 'prisma db push', 'prisma migrate dev', and 'prisma migrate reset' are strictly prohibited against production.`,
                requiredProcedure: "Prepare an additive SQL migration in server/prisma/migrations/ and follow the approved production maintenance procedure.",
            });
        }
        return decide({
            allowed: true,
            code: "ALLOWED_NON_PROD_PRISMA_DEV",
            reason: `Allowed '${input.operation}' against non-production target (${primaryTarget.redactedUrl}).`,
        });
    }
    // Production migration deployment requires explicit maintenance procedure
    if (input.operation === "prisma_migrate_deploy") {
        if (isProductionTarget) {
            const check = hasApprovedProductionMaintenance(env, expectedRef);
            if (!check.approved) {
                return decide({
                    allowed: false,
                    code: "BLOCKED_UNAPPROVED_PROD_MIGRATE_DEPLOY",
                    reason: `Blocked 'prisma migrate deploy' against production database (${primaryTarget.redactedUrl}). Missing required maintenance approvals: ${check.missing.join(", ")}.`,
                    requiredProcedure: `Set ${check.missing.join(" ")} only after verified backup and explicit production migration approval.`,
                });
            }
            return decide({
                allowed: true,
                code: "ALLOWED_APPROVED_PROD_MIGRATE_DEPLOY",
                reason: `Approved production migration deploy (ticket: ${env.MASTERHRMS_PROD_MIGRATION_TICKET}) targeting ${primaryTarget.redactedUrl}.`,
            });
        }
        return decide({
            allowed: true,
            code: "ALLOWED_NON_PROD_MIGRATE_DEPLOY",
            reason: `Allowed 'prisma migrate deploy' against non-production target (${primaryTarget.redactedUrl}).`,
        });
    }
    // Prisma Studio against production requires explicit opt-in
    if (input.operation === "prisma_studio") {
        if (isProductionTarget) {
            const confirmedRef = (env.MASTERHRMS_PROD_CONFIRM_REF || "").trim().toLowerCase();
            if (!isTruthyFlag(env.MASTERHRMS_ALLOW_PROD_STUDIO) || confirmedRef !== expectedRef.toLowerCase()) {
                return decide({
                    allowed: false,
                    code: "BLOCKED_UNAPPROVED_PROD_STUDIO",
                    reason: `Blocked 'prisma studio' against production database (${primaryTarget.redactedUrl}) to prevent accidental live edits.`,
                    requiredProcedure: `Set MASTERHRMS_ALLOW_PROD_STUDIO=true and MASTERHRMS_PROD_CONFIRM_REF=${expectedRef} if read/write Studio access is intentionally authorized.`,
                });
            }
            return decide({
                allowed: true,
                code: "ALLOWED_APPROVED_PROD_STUDIO",
                reason: `Explicitly authorized Prisma Studio session against ${primaryTarget.redactedUrl}.`,
            });
        }
        return decide({
            allowed: true,
            code: "ALLOWED_NON_PROD_STUDIO",
            reason: `Allowed 'prisma studio' against non-production target (${primaryTarget.redactedUrl}).`,
        });
    }
    // Destructive rollback scripts: DRY-RUN BY DEFAULT everywhere; prod also requires maintenance approval
    if (input.operation === "destructive_rollback") {
        const wantsExecute = cliArgs.includes("--execute");
        const confirmedDestructive = cliArgs.includes("--confirm-destructive-ddl");
        if (!wantsExecute || !confirmedDestructive) {
            return decide({
                allowed: false,
                dryRunOnly: true,
                code: "ROLLBACK_DRY_RUN_DEFAULT",
                reason: `Rollback script defaults to DRY-RUN mode. Zero destructive SQL executed against ${primaryTarget.redactedUrl}. Pass --execute --confirm-destructive-ddl to execute.`,
                requiredProcedure: isProductionTarget
                    ? `Production execution ALSO requires MASTERHRMS_PROD_MAINTENANCE_APPROVED=true, MASTERHRMS_PROD_CONFIRM_REF=${expectedRef}, and MASTERHRMS_PROD_MIGRATION_TICKET=<TICKET>.`
                    : "Pass --execute --confirm-destructive-ddl against a non-production database.",
            });
        }
        if (isProductionTarget) {
            const check = hasApprovedProductionMaintenance(env, expectedRef);
            if (!check.approved) {
                return decide({
                    allowed: false,
                    dryRunOnly: true,
                    code: "BLOCKED_UNAPPROVED_PROD_ROLLBACK",
                    reason: `Blocked destructive rollback against production database (${primaryTarget.redactedUrl}). Missing required approvals: ${check.missing.join(", ")}.`,
                    requiredProcedure: `Set ${check.missing.join(" ")} and pass --execute --confirm-destructive-ddl.`,
                });
            }
        }
        return decide({
            allowed: true,
            dryRunOnly: false,
            code: isProductionTarget
                ? "ALLOWED_APPROVED_PROD_ROLLBACK"
                : "ALLOWED_CONFIRMED_NON_PROD_ROLLBACK",
            reason: `Confirmed destructive rollback execution targeting ${primaryTarget.redactedUrl}.`,
        });
    }
    // Custom raw DDL scripts
    if (input.operation === "custom_ddl_migration") {
        const wantsApply = cliArgs.includes("--apply") || cliArgs.includes("--execute");
        if (!wantsApply) {
            return decide({
                allowed: false,
                dryRunOnly: true,
                code: "DDL_SCRIPT_DRY_RUN_DEFAULT",
                reason: `Custom DDL migration script defaults to DRY-RUN preview. Zero DDL executed against ${primaryTarget.redactedUrl}.`,
                requiredProcedure: isProductionTarget
                    ? `Pass --apply with MASTERHRMS_PROD_MAINTENANCE_APPROVED=true, MASTERHRMS_PROD_CONFIRM_REF=${expectedRef}, and MASTERHRMS_PROD_MIGRATION_TICKET=<TICKET>.`
                    : "Pass --apply against a non-production database.",
            });
        }
        if (isProductionTarget) {
            const check = hasApprovedProductionMaintenance(env, expectedRef);
            if (!check.approved) {
                return decide({
                    allowed: false,
                    dryRunOnly: true,
                    code: "BLOCKED_UNAPPROVED_PROD_DDL_SCRIPT",
                    reason: `Blocked custom DDL migration against production database (${primaryTarget.redactedUrl}). Missing approvals: ${check.missing.join(", ")}.`,
                    requiredProcedure: `Set ${check.missing.join(" ")} and pass --apply.`,
                });
            }
        }
        return decide({
            allowed: true,
            dryRunOnly: false,
            code: isProductionTarget
                ? "ALLOWED_APPROVED_PROD_DDL_SCRIPT"
                : "ALLOWED_NON_PROD_DDL_SCRIPT",
            reason: `Confirmed custom DDL migration targeting ${primaryTarget.redactedUrl}.`,
        });
    }
    // Seed scripts (default accounts, demo/tutorial tenants, reference seeds)
    if (input.operation === "seed_default_accounts" ||
        input.operation === "seed_demo_tenant" ||
        input.operation === "seed_reference_data") {
        if (isProductionTarget) {
            const approvalVar = input.operation === "seed_demo_tenant"
                ? "MASTERHRMS_ALLOW_PROD_DEMO_SEED"
                : "MASTERHRMS_ALLOW_PROD_SEED";
            const missing = [];
            if (!isTruthyFlag(env[approvalVar])) {
                missing.push(`${approvalVar}=true`);
            }
            const confirmedRef = (env.MASTERHRMS_PROD_CONFIRM_REF || "").trim().toLowerCase();
            if (!confirmedRef || confirmedRef !== expectedRef.toLowerCase()) {
                missing.push(`MASTERHRMS_PROD_CONFIRM_REF=${expectedRef}`);
            }
            if (!(env.MASTERHRMS_PROD_MIGRATION_TICKET || "").trim()) {
                missing.push("MASTERHRMS_PROD_MIGRATION_TICKET=<APPROVED-TICKET-ID>");
            }
            if (missing.length > 0) {
                return decide({
                    allowed: false,
                    dryRunOnly: true,
                    code: "BLOCKED_UNAPPROVED_PROD_SEED",
                    reason: `Blocked '${input.operation}' against production database (${primaryTarget.redactedUrl}) to prevent accidental demo tenants or credential/data overwrites. Missing: ${missing.join(", ")}.`,
                    requiredProcedure: `Set ${missing.join(" ")} only with explicit approval.`,
                });
            }
            return decide({
                allowed: true,
                dryRunOnly: false,
                code: "ALLOWED_APPROVED_PROD_SEED",
                reason: `Explicitly approved production seed '${input.operation}' (ticket: ${env.MASTERHRMS_PROD_MIGRATION_TICKET}) targeting ${primaryTarget.redactedUrl}.`,
            });
        }
        return decide({
            allowed: true,
            dryRunOnly: false,
            code: "ALLOWED_NON_PROD_SEED",
            reason: `Allowed '${input.operation}' against non-production target (${primaryTarget.redactedUrl}).`,
        });
    }
    return decide({
        allowed: false,
        code: "BLOCKED_UNKNOWN_OPERATION",
        reason: `Blocked unrecognized database operation '${String(input.operation)}'.`,
    });
}
function emitDatabaseSafetyAuditLog(decision, logSink = (line) => console.warn(line)) {
    const safePayload = JSON.stringify(decision.auditRecord);
    logSink(`[DB_SAFETY_AUDIT] ${safePayload}`);
    return decision.auditRecord;
}
function assertDatabaseOperationAllowed(input) {
    const decision = evaluateDatabaseOperation(input);
    if (!decision.allowed) {
        throw new DatabaseSafetyError(decision);
    }
    return decision;
}
/**
 * Resolves which background workers & scheduled jobs should run in the current runtime.
 *
 * Rules:
 * - Serverless (`VERCEL` / Lambda) or `test` mode: ALWAYS disabled.
 * - `production` (dedicated/non-serverless): ENABLED by default unless `ENABLE_BACKGROUND_WORKERS=false`.
 * - `development` (local workstation): DISABLED by default (`ENABLE_BACKGROUND_WORKERS` unset/false)
 *   to prevent duplicate background processing, real customer emails, notifications, and webhooks
 *   against the shared production database.
 * - Intentional local testing:
 *   - Set `ENABLE_BACKGROUND_WORKERS=true`
 *   - Optionally scope to specific worker(s) with `LOCAL_ENABLED_WORKERS=outbox` (CSV of worker keys)
 *   - When targeting the shared production database in development, external-dispatch workers
 *     (`email_outbox`, `mail_worker`, `webhook_retry`, `chat_scheduled`, `scheduler`) ALSO require
 *     `ALLOW_LOCAL_EXTERNAL_DISPATCH=true` so developers cannot accidentally send customer emails/webhooks.
 */
function resolveBackgroundWorkerConfig(env = process.env) {
    const runtimeMode = detectRuntimeMode(env);
    const isServerless = isServerlessEnvironment(env);
    const isProductionTarget = isProductionDatabaseUrl(env.DATABASE_URL, env);
    const howToEnableLocally = "To test a specific internal worker locally, set ENABLE_BACKGROUND_WORKERS=true and LOCAL_ENABLED_WORKERS=outbox. " +
        "To intentionally enable external email/webhook/scheduler workers against a shared production DB, also set ALLOW_LOCAL_EXTERNAL_DISPATCH=true.";
    if (isServerless) {
        return {
            runtimeMode,
            isServerless: true,
            isProductionTarget,
            workersEnabled: false,
            externalDispatchAllowed: false,
            enabledWorkers: [],
            pausedWorkers: [...exports.ALL_BACKGROUND_WORKERS],
            reason: "Background workers are disabled in serverless runtimes.",
            howToEnableLocally,
        };
    }
    if (runtimeMode === "test") {
        return {
            runtimeMode,
            isServerless: false,
            isProductionTarget,
            workersEnabled: false,
            externalDispatchAllowed: false,
            enabledWorkers: [],
            pausedWorkers: [...exports.ALL_BACKGROUND_WORKERS],
            reason: "Background workers are disabled during automated test execution.",
            howToEnableLocally,
        };
    }
    // Dedicated production runtime: preserve existing production worker behavior by default
    if (runtimeMode === "production") {
        if (isFalsyFlag(env.ENABLE_BACKGROUND_WORKERS)) {
            return {
                runtimeMode,
                isServerless: false,
                isProductionTarget,
                workersEnabled: false,
                externalDispatchAllowed: false,
                enabledWorkers: [],
                pausedWorkers: [...exports.ALL_BACKGROUND_WORKERS],
                reason: "Background workers explicitly disabled via ENABLE_BACKGROUND_WORKERS=false in production.",
                howToEnableLocally,
            };
        }
        return {
            runtimeMode,
            isServerless: false,
            isProductionTarget,
            workersEnabled: true,
            externalDispatchAllowed: true,
            enabledWorkers: [...exports.ALL_BACKGROUND_WORKERS],
            pausedWorkers: [],
            reason: "Background workers enabled in production runtime.",
            howToEnableLocally,
        };
    }
    // Local development runtime: disabled by default to prevent duplicate prod processing
    if (!isTruthyFlag(env.ENABLE_BACKGROUND_WORKERS)) {
        return {
            runtimeMode,
            isServerless: false,
            isProductionTarget,
            workersEnabled: false,
            externalDispatchAllowed: false,
            enabledWorkers: [],
            pausedWorkers: [...exports.ALL_BACKGROUND_WORKERS],
            reason: "Background workers and scheduled jobs are paused by default in local development (ENABLE_BACKGROUND_WORKERS is not true) to prevent duplicate processing and real customer emails/webhooks against the shared production database.",
            howToEnableLocally,
        };
    }
    // Developer explicitly set ENABLE_BACKGROUND_WORKERS=true in development
    const rawFilter = (env.LOCAL_ENABLED_WORKERS || "").trim();
    const requestedWorkers = rawFilter
        ? rawFilter
            .split(",")
            .map((w) => w.trim().toLowerCase())
            .filter((w) => exports.ALL_BACKGROUND_WORKERS.includes(w))
        : [...exports.ALL_BACKGROUND_WORKERS];
    const externalDispatchAllowed = !isProductionTarget || isTruthyFlag(env.ALLOW_LOCAL_EXTERNAL_DISPATCH);
    const enabledWorkers = requestedWorkers.filter((w) => externalDispatchAllowed || !exports.EXTERNAL_DISPATCH_WORKERS.has(w));
    const enabledSet = new Set(enabledWorkers);
    const pausedWorkers = exports.ALL_BACKGROUND_WORKERS.filter((w) => !enabledSet.has(w));
    const reason = !externalDispatchAllowed
        ? `Local development enabled safe internal worker(s) [${enabledWorkers.join(", ") || "none"}]; paused external email/notification/webhook/scheduler workers [${pausedWorkers.join(", ")}] because DATABASE_URL targets production and ALLOW_LOCAL_EXTERNAL_DISPATCH is not true.`
        : `Local development explicitly enabled worker(s): [${enabledWorkers.join(", ") || "none"}].`;
    return {
        runtimeMode,
        isServerless: false,
        isProductionTarget,
        workersEnabled: enabledWorkers.length > 0,
        externalDispatchAllowed,
        enabledWorkers,
        pausedWorkers,
        reason,
        howToEnableLocally,
    };
}
/**
 * Safe credential-preserving seed helper for default accounts.
 * NEVER overwrites `passwordHash` or `twoFactorEnabled` on existing users.
 */
async function createSeedUserIfAbsent(prismaClient, input) {
    const existing = await prismaClient.user.findUnique({
        where: { email: input.email },
    });
    if (existing) {
        return {
            user: existing,
            created: false,
            passwordPreserved: true,
        };
    }
    const created = await prismaClient.user.create({
        data: {
            id: input.id,
            email: input.email,
            passwordHash: input.passwordHash,
            twoFactorEnabled: input.twoFactorEnabled ?? false,
        },
    });
    return {
        user: created,
        created: true,
        passwordPreserved: false,
    };
}
