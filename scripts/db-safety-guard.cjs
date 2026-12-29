"use strict";

/**
 * MASTERHRMS — Batch S-0 Production Database Safety Guard (CommonJS CLI Helper)
 *
 * Shared zero-dependency guard used by:
 * - Prisma CLI wrappers (scripts/guard-db-command.cjs)
 * - Destructive rollback scripts (wave2_1_rollback.js, wave2_2_rollback.js, revert_a3_6_governance_migration.cjs)
 * - Custom raw DDL scripts (apply_*_migration.cjs, wave2_*_migration.js)
 * - Seed & demo scripts (server/scripts/seed.js, video-studio/scripts/seed-*.mjs)
 *
 * Never prints, logs, or returns connection strings, passwords, or secrets.
 */

const fs = require("fs");
const path = require("path");

const KNOWN_PRODUCTION_SUPABASE_PROJECT_REF = "ofzbhbcnizyegroggkxl";

const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "host.docker.internal",
  "postgres",
  "db",
]);

function isTruthy(val) {
  if (!val) return false;
  const s = String(val).trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes";
}

function sanitizeSafetyText(input) {
  if (!input) return "";
  return String(input)
    .replace(/\b(postgres(?:ql)?|mysql|rediss?|mongodb(?:\+srv)?):\/\/[^\s"'`]+/gi, (m) =>
      redactDatabaseUrl(m)
    )
    .replace(/\bBearer\s+[A-Za-z0-9._\-+/=]+/gi, "Bearer <redacted>")
    .replace(/\bgh[pousr]_[A-Za-z0-9_]{10,}\b/g, "<redacted-gh-token>")
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "<redacted-jwt>")
    .replace(/((?:password|passwd|pwd|secret|token|apikey|api_key)\s*[=:]\s*)([^\s,;'"`&]+)/gi, "$1<redacted>");
}

function redactDatabaseUrl(rawUrl) {
  if (!rawUrl || !String(rawUrl).trim()) return "<unset>";
  try {
    const parsed = new URL(String(rawUrl).trim());
    const portPart = parsed.port ? `:${parsed.port}` : "";
    const dbPart = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "";
    const authPart = parsed.username || parsed.password ? "<redacted>@" : "";
    return `${parsed.protocol}//${authPart}${parsed.hostname}${portPart}${dbPart}`;
  } catch {
    return "<redacted-unparseable-url>";
  }
}

/**
 * Lightweight, secret-safe `.env` parser for CLI guard evaluation only.
 * Reads DATABASE_URL / DIRECT_URL / safety metadata into an evaluation copy
 * without mutating or printing secrets.
 */
function parseEnvFileSafe(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function resolveEffectiveDbEnv(baseEnv = process.env, repoRoot = path.resolve(__dirname, "..")) {
  const rootEnv = parseEnvFileSafe(path.join(repoRoot, ".env"));
  const serverEnv = parseEnvFileSafe(path.join(repoRoot, "server", ".env"));
  // Precedence mirrors Prisma & server/src/lib/db-url.ts: process.env > server/.env > root .env
  return {
    ...rootEnv,
    ...serverEnv,
    ...baseEnv,
  };
}

function classifyDatabaseUrl(rawUrl, env = process.env) {
  if (!rawUrl || !String(rawUrl).trim()) {
    return {
      present: false,
      validUrl: false,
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
    parsed = new URL(String(rawUrl).trim());
  } catch {
    return {
      present: true,
      validUrl: false,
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
  const redactedUrl = redactDatabaseUrl(rawUrl);
  const isLocalHost = LOCAL_HOSTS.has(host) || host.endsWith(".local") || host.startsWith("127.");
  const isSupabaseCloudHost =
    host.endsWith(".pooler.supabase.com") ||
    host.endsWith(".supabase.co") ||
    host.endsWith(".supabase.com");

  const refs = new Set([KNOWN_PRODUCTION_SUPABASE_PROJECT_REF]);
  const extraRefs = env.PRODUCTION_DB_PROJECT_REF || env.PRODUCTION_SUPABASE_PROJECT_REF || "";
  for (const r of extraRefs.split(",")) {
    const t = r.trim().toLowerCase();
    if (t) refs.add(t);
  }

  let matchedProjectRef = null;
  for (const ref of refs) {
    if (username.includes(ref) || host.includes(ref)) {
      matchedProjectRef = ref;
      break;
    }
  }

  const customPatterns = (env.PRODUCTION_DB_HOST_PATTERNS || "")
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const matchedCustom = customPatterns.find(
    (p) => host === p || host.endsWith(`.${p}`) || host.includes(p)
  );

  let isProductionTarget = false;
  let matchReason = "Non-production database target";

  if (isLocalHost) {
    isProductionTarget = false;
    matchReason = "Localhost database target";
  } else if (matchedProjectRef) {
    isProductionTarget = true;
    matchReason = `Matched known production Supabase project ref (${matchedProjectRef})`;
  } else if (matchedCustom) {
    isProductionTarget = true;
    matchReason = `Matched configured PRODUCTION_DB_HOST_PATTERNS (${matchedCustom})`;
  } else if (String(env.MASTERHRMS_DB_TIER || "").trim().toLowerCase() === "production") {
    isProductionTarget = true;
    matchReason = "Explicit MASTERHRMS_DB_TIER=production";
  }

  return {
    present: true,
    validUrl: true,
    host,
    port: parsed.port || null,
    database: parsed.pathname.replace(/^\/+/, "") || null,
    redactedUrl,
    isLocalHost,
    isSupabaseCloudHost,
    matchedProjectRef,
    isProductionTarget,
    matchReason,
  };
}

function checkMaintenanceApproval(env, expectedRef) {
  const missing = [];
  if (!isTruthy(env.MASTERHRMS_PROD_MAINTENANCE_APPROVED)) {
    missing.push("MASTERHRMS_PROD_MAINTENANCE_APPROVED=true");
  }
  const confirmedRef = String(env.MASTERHRMS_PROD_CONFIRM_REF || "").trim().toLowerCase();
  if (!confirmedRef || confirmedRef !== expectedRef.toLowerCase()) {
    missing.push(`MASTERHRMS_PROD_CONFIRM_REF=${expectedRef}`);
  }
  if (!String(env.MASTERHRMS_PROD_MIGRATION_TICKET || "").trim()) {
    missing.push("MASTERHRMS_PROD_MIGRATION_TICKET=<APPROVED-TICKET-ID>");
  }
  return { approved: missing.length === 0, missing };
}

function evaluateCliDatabaseOperation({
  operation,
  scriptName = null,
  cliArgs = process.argv.slice(2),
  env = null,
  repoRoot = path.resolve(__dirname, ".."),
}) {
  const effectiveEnv = env ? env : resolveEffectiveDbEnv(process.env, repoRoot);
  const runtimeMode =
    effectiveEnv.NODE_ENV === "test" || effectiveEnv.VITEST === "true"
      ? "test"
      : effectiveEnv.NODE_ENV === "production"
      ? "production"
      : "development";

  const primaryTarget = classifyDatabaseUrl(effectiveEnv.DATABASE_URL, effectiveEnv);
  const directTarget = effectiveEnv.DIRECT_URL
    ? classifyDatabaseUrl(effectiveEnv.DIRECT_URL, effectiveEnv)
    : null;

  const isProductionTarget =
    primaryTarget.isProductionTarget || Boolean(directTarget && directTarget.isProductionTarget);
  const expectedRef =
    primaryTarget.matchedProjectRef ||
    (directTarget && directTarget.matchedProjectRef) ||
    KNOWN_PRODUCTION_SUPABASE_PROJECT_REF;

  const build = (allowed, dryRunOnly, code, reason, requiredProcedure = null) => ({
    allowed,
    dryRunOnly,
    code,
    reason: sanitizeSafetyText(reason),
    requiredProcedure,
    runtimeMode,
    operation,
    isProductionTarget,
    primaryTarget,
    directTarget,
    auditRecord: {
      timestamp: new Date().toISOString(),
      event: "db_safety_guard_decision",
      operation,
      scriptName,
      runtimeMode,
      allowed,
      dryRunOnly,
      code,
      isProductionTarget,
      targetRedacted: primaryTarget.redactedUrl,
      directTargetRedacted: directTarget ? directTarget.redactedUrl : null,
      reason: sanitizeSafetyText(reason),
    },
  });

  if (
    operation === "prisma_db_push" ||
    operation === "prisma_migrate_reset" ||
    operation === "prisma_migrate_dev"
  ) {
    if (isProductionTarget) {
      return build(
        false,
        false,
        "BLOCKED_DESTRUCTIVE_PRISMA_PROD",
        `Blocked '${operation}' against production database (${primaryTarget.redactedUrl}). 'prisma db push', 'prisma migrate dev', and 'prisma migrate reset' are strictly prohibited against production.`,
        "Author an additive migration in server/prisma/migrations/ and follow the approved production maintenance procedure."
      );
    }
    return build(true, false, "ALLOWED_NON_PROD_PRISMA_DEV", `Allowed '${operation}' on non-production database (${primaryTarget.redactedUrl}).`);
  }

  if (operation === "prisma_migrate_deploy") {
    if (isProductionTarget) {
      const check = checkMaintenanceApproval(effectiveEnv, expectedRef);
      if (!check.approved) {
        return build(
          false,
          false,
          "BLOCKED_UNAPPROVED_PROD_MIGRATE_DEPLOY",
          `Blocked 'prisma migrate deploy' against production database (${primaryTarget.redactedUrl}). Missing required approvals: ${check.missing.join(", ")}.`,
          `Set ${check.missing.join(" ")} only after verified backup and explicit production migration approval.`
        );
      }
      return build(
        true,
        false,
        "ALLOWED_APPROVED_PROD_MIGRATE_DEPLOY",
        `Approved production 'prisma migrate deploy' (ticket: ${effectiveEnv.MASTERHRMS_PROD_MIGRATION_TICKET}) targeting ${primaryTarget.redactedUrl}.`
      );
    }
    return build(true, false, "ALLOWED_NON_PROD_MIGRATE_DEPLOY", `Allowed 'prisma migrate deploy' on non-production database (${primaryTarget.redactedUrl}).`);
  }

  if (operation === "prisma_studio") {
    if (isProductionTarget) {
      const confirmedRef = String(effectiveEnv.MASTERHRMS_PROD_CONFIRM_REF || "").trim().toLowerCase();
      if (!isTruthy(effectiveEnv.MASTERHRMS_ALLOW_PROD_STUDIO) || confirmedRef !== expectedRef.toLowerCase()) {
        return build(
          false,
          false,
          "BLOCKED_UNAPPROVED_PROD_STUDIO",
          `Blocked 'prisma studio' against production database (${primaryTarget.redactedUrl}) to prevent accidental live record edits.`,
          `Set MASTERHRMS_ALLOW_PROD_STUDIO=true and MASTERHRMS_PROD_CONFIRM_REF=${expectedRef} to intentionally authorize Studio.`
        );
      }
      return build(true, false, "ALLOWED_APPROVED_PROD_STUDIO", `Authorized Prisma Studio targeting ${primaryTarget.redactedUrl}.`);
    }
    return build(true, false, "ALLOWED_NON_PROD_STUDIO", `Allowed 'prisma studio' on non-production database (${primaryTarget.redactedUrl}).`);
  }

  if (operation === "destructive_rollback") {
    const wantsExecute = cliArgs.includes("--execute");
    const confirmedDestructive = cliArgs.includes("--confirm-destructive-ddl");
    if (!wantsExecute || !confirmedDestructive) {
      return build(
        false,
        true,
        "ROLLBACK_DRY_RUN_DEFAULT",
        `Rollback script is DRY-RUN by default. Zero destructive SQL executed against ${primaryTarget.redactedUrl}. Pass --execute --confirm-destructive-ddl to execute.`,
        isProductionTarget
          ? `Production execution ALSO requires MASTERHRMS_PROD_MAINTENANCE_APPROVED=true, MASTERHRMS_PROD_CONFIRM_REF=${expectedRef}, and MASTERHRMS_PROD_MIGRATION_TICKET=<TICKET>.`
          : "Pass --execute --confirm-destructive-ddl against a non-production database."
      );
    }
    if (isProductionTarget) {
      const check = checkMaintenanceApproval(effectiveEnv, expectedRef);
      if (!check.approved) {
        return build(
          false,
          true,
          "BLOCKED_UNAPPROVED_PROD_ROLLBACK",
          `Blocked destructive rollback against production database (${primaryTarget.redactedUrl}). Missing approvals: ${check.missing.join(", ")}.`,
          `Set ${check.missing.join(" ")} and pass --execute --confirm-destructive-ddl.`
        );
      }
    }
    return build(true, false, isProductionTarget ? "ALLOWED_APPROVED_PROD_ROLLBACK" : "ALLOWED_CONFIRMED_NON_PROD_ROLLBACK", `Confirmed rollback execution targeting ${primaryTarget.redactedUrl}.`);
  }

  if (operation === "custom_ddl_migration") {
    const wantsApply = cliArgs.includes("--apply") || cliArgs.includes("--execute");
    if (!wantsApply) {
      return build(
        false,
        true,
        "DDL_SCRIPT_DRY_RUN_DEFAULT",
        `Custom DDL migration script is DRY-RUN by default. Zero DDL executed against ${primaryTarget.redactedUrl}. Pass --apply to execute.`,
        isProductionTarget
          ? `Production execution requires --apply plus MASTERHRMS_PROD_MAINTENANCE_APPROVED=true, MASTERHRMS_PROD_CONFIRM_REF=${expectedRef}, and MASTERHRMS_PROD_MIGRATION_TICKET=<TICKET>.`
          : "Pass --apply against a non-production database."
      );
    }
    if (isProductionTarget) {
      const check = checkMaintenanceApproval(effectiveEnv, expectedRef);
      if (!check.approved) {
        return build(
          false,
          true,
          "BLOCKED_UNAPPROVED_PROD_DDL_SCRIPT",
          `Blocked custom DDL migration against production database (${primaryTarget.redactedUrl}). Missing approvals: ${check.missing.join(", ")}.`,
          `Set ${check.missing.join(" ")} and pass --apply.`
        );
      }
    }
    return build(true, false, isProductionTarget ? "ALLOWED_APPROVED_PROD_DDL_SCRIPT" : "ALLOWED_NON_PROD_DDL_SCRIPT", `Confirmed custom DDL migration targeting ${primaryTarget.redactedUrl}.`);
  }

  if (
    operation === "seed_default_accounts" ||
    operation === "seed_demo_tenant" ||
    operation === "seed_reference_data"
  ) {
    if (isProductionTarget) {
      const approvalVar =
        operation === "seed_demo_tenant"
          ? "MASTERHRMS_ALLOW_PROD_DEMO_SEED"
          : "MASTERHRMS_ALLOW_PROD_SEED";
      const missing = [];
      if (!isTruthy(effectiveEnv[approvalVar])) {
        missing.push(`${approvalVar}=true`);
      }
      const confirmedRef = String(effectiveEnv.MASTERHRMS_PROD_CONFIRM_REF || "").trim().toLowerCase();
      if (!confirmedRef || confirmedRef !== expectedRef.toLowerCase()) {
        missing.push(`MASTERHRMS_PROD_CONFIRM_REF=${expectedRef}`);
      }
      if (!String(effectiveEnv.MASTERHRMS_PROD_MIGRATION_TICKET || "").trim()) {
        missing.push("MASTERHRMS_PROD_MIGRATION_TICKET=<APPROVED-TICKET-ID>");
      }
      if (missing.length > 0) {
        return build(
          false,
          true,
          "BLOCKED_UNAPPROVED_PROD_SEED",
          `Blocked '${operation}' against production database (${primaryTarget.redactedUrl}) to prevent accidental demo tenants or credential/data overwrites. Missing: ${missing.join(", ")}.`,
          `Set ${missing.join(" ")} only with explicit approval.`
        );
      }
      return build(true, false, "ALLOWED_APPROVED_PROD_SEED", `Approved production seed '${operation}' (ticket: ${effectiveEnv.MASTERHRMS_PROD_MIGRATION_TICKET}) targeting ${primaryTarget.redactedUrl}.`);
    }
    return build(true, false, "ALLOWED_NON_PROD_SEED", `Allowed '${operation}' on non-production database (${primaryTarget.redactedUrl}).`);
  }

  return build(false, false, "BLOCKED_UNKNOWN_OPERATION", `Blocked unrecognized CLI database operation '${operation}'.`);
}

function logDecision(decision) {
  console.error(`[DB_SAFETY_AUDIT] ${JSON.stringify(decision.auditRecord)}`);
  if (decision.requiredProcedure) {
    console.error(`[DB_SAFETY_PROCEDURE] ${sanitizeSafetyText(decision.requiredProcedure)}`);
  }
}

module.exports = {
  KNOWN_PRODUCTION_SUPABASE_PROJECT_REF,
  sanitizeSafetyText,
  redactDatabaseUrl,
  resolveEffectiveDbEnv,
  classifyDatabaseUrl,
  evaluateCliDatabaseOperation,
  logDecision,
};
