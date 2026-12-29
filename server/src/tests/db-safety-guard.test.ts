import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { execFileSync } from "child_process";
import path from "path";
import {
  KNOWN_PRODUCTION_SUPABASE_PROJECT_REF,
  classifyDatabaseUrl,
  isProductionDatabaseUrl,
  detectRuntimeMode,
  evaluateDatabaseOperation,
  assertDatabaseOperationAllowed,
  emitDatabaseSafetyAuditLog,
  resolveBackgroundWorkerConfig,
  redactDatabaseUrl,
  sanitizeSafetyText,
  createSeedUserIfAbsent,
  DatabaseSafetyError,
} from "../lib/db-safety-guard";
import { shouldLoadLocalEnvFiles, buildPooledDatabaseUrl } from "../lib/db-url";
import {
  validateDisposableSchemaName,
  verifyBackupIntegrityAndDisposableRestore,
  RESERVED_POSTGRES_SCHEMAS,
} from "../services/backup.service";
import { rawPrisma } from "../prisma";

// Synthetic test-only URLs (NO real credentials)
const SYNTHETIC_PROD_POOLER_URL =
  `postgresql://postgres.${KNOWN_PRODUCTION_SUPABASE_PROJECT_REF}:FAKE_SUPER_SECRET_PASS_999@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true`;
const SYNTHETIC_PROD_DIRECT_URL =
  `postgresql://postgres.${KNOWN_PRODUCTION_SUPABASE_PROJECT_REF}:FAKE_DIRECT_SECRET_888@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`;
const SYNTHETIC_PROD_DBHOST_URL =
  `postgresql://postgres:FAKE_PASS_777@db.${KNOWN_PRODUCTION_SUPABASE_PROJECT_REF}.supabase.co:5432/postgres`;
const SYNTHETIC_LOCAL_URL =
  "postgresql://postgres:localdevpass@localhost:5432/masterhrms_dev";

const repoRoot = path.resolve(__dirname, "../../..");

describe("Batch S-0 — Production Database Safety Guardrails", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // 1. Production database target detection
  describe("1. Production database target detection", () => {
    it("identifies known production Supabase pooler, direct, and db-host URLs", () => {
      const pooler = classifyDatabaseUrl(SYNTHETIC_PROD_POOLER_URL, {});
      expect(pooler.isProductionTarget).toBe(true);
      expect(pooler.isSupabaseCloudHost).toBe(true);
      expect(pooler.matchedProjectRef).toBe(KNOWN_PRODUCTION_SUPABASE_PROJECT_REF);
      expect(pooler.host).toBe("aws-0-ap-south-1.pooler.supabase.com");
      expect(pooler.port).toBe("6543");

      const direct = classifyDatabaseUrl(SYNTHETIC_PROD_DIRECT_URL, {});
      expect(direct.isProductionTarget).toBe(true);
      expect(direct.port).toBe("5432");

      const dbHost = classifyDatabaseUrl(SYNTHETIC_PROD_DBHOST_URL, {});
      expect(dbHost.isProductionTarget).toBe(true);
      expect(dbHost.matchedProjectRef).toBe(KNOWN_PRODUCTION_SUPABASE_PROJECT_REF);
    });

    it("recognizes localhost and non-production URLs as non-production", () => {
      const local = classifyDatabaseUrl(SYNTHETIC_LOCAL_URL, {});
      expect(local.isLocalHost).toBe(true);
      expect(local.isProductionTarget).toBe(false);
      expect(isProductionDatabaseUrl("postgresql://dev:dev@127.0.0.1:54322/test", {})).toBe(false);
    });

    it("supports additional PRODUCTION_DB_HOST_PATTERNS and MASTERHRMS_DB_TIER=production", () => {
      expect(
        isProductionDatabaseUrl("postgresql://u:p@prod-db.internal.example:5432/hrms", {
          PRODUCTION_DB_HOST_PATTERNS: "prod-db.internal.example",
        })
      ).toBe(true);

      expect(
        isProductionDatabaseUrl("postgresql://u:p@custom-cloud.example:5432/hrms", {
          MASTERHRMS_DB_TIER: "production",
        })
      ).toBe(true);
    });
  });

  // 2. Local development connection preservation
  describe("2. Local development connection preservation", () => {
    it("allows normal_app_connection in development even against shared production Supabase DB", () => {
      const decision = evaluateDatabaseOperation({
        operation: "normal_app_connection",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        env: { NODE_ENV: "development" },
      });

      expect(decision.allowed).toBe(true);
      expect(decision.isProductionTarget).toBe(true);
      expect(decision.runtimeMode).toBe("development");
      expect(decision.code).toBe("ALLOWED_APP_CONNECTION_SHARED_PROD");
    });

    it("allows normal_app_connection in production mode and safe prisma_generate everywhere", () => {
      const prodDecision = evaluateDatabaseOperation({
        operation: "normal_app_connection",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        env: { NODE_ENV: "production" },
      });
      expect(prodDecision.allowed).toBe(true);

      const genDecision = evaluateDatabaseOperation({
        operation: "prisma_generate",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        env: { NODE_ENV: "development" },
      });
      expect(genDecision.allowed).toBe(true);
    });

    it("preserves local .env loading for ordinary local development while disabling in prod/serverless", () => {
      expect(shouldLoadLocalEnvFiles({ NODE_ENV: "development" })).toBe(true);
      expect(shouldLoadLocalEnvFiles({})).toBe(true);
      expect(shouldLoadLocalEnvFiles({ NODE_ENV: "production" })).toBe(false);
      expect(shouldLoadLocalEnvFiles({ NODE_ENV: "development", VERCEL: "1" })).toBe(false);
    });
  });

  // 3. Test environment protection
  describe("3. Test environment protection", () => {
    it("prevents automatic .env loading during automated test execution", () => {
      expect(shouldLoadLocalEnvFiles({ NODE_ENV: "test" })).toBe(false);
      expect(shouldLoadLocalEnvFiles({ NODE_ENV: "development", VITEST: "true" })).toBe(false);
      expect(shouldLoadLocalEnvFiles({ VITEST_WORKER_ID: "1" })).toBe(false);
      expect(shouldLoadLocalEnvFiles({ JEST_WORKER_ID: "1" })).toBe(false);
      expect(shouldLoadLocalEnvFiles({ PLAYWRIGHT_TEST: "1" })).toBe(false);
      expect(detectRuntimeMode({ NODE_ENV: "test" })).toBe("test");
      expect(detectRuntimeMode({ VITEST: "true" })).toBe("test");
    });

    it("isolates Vitest worker process.env from production Supabase credentials automatically", () => {
      expect(isProductionDatabaseUrl(process.env.DATABASE_URL, process.env)).toBe(false);
      expect(isProductionDatabaseUrl(process.env.DIRECT_URL, process.env)).toBe(false);
    });

    it("blocks test_database_access and buildPooledDatabaseUrl when given a production DB URL in test mode", () => {
      const decision = evaluateDatabaseOperation({
        operation: "normal_app_connection",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        env: { NODE_ENV: "test" },
      });
      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe("BLOCKED_TEST_PROD_DB_ACCESS");

      expect(() => buildPooledDatabaseUrl(SYNTHETIC_PROD_POOLER_URL)).toThrow(DatabaseSafetyError);

      // Localhost dummy test URL remains allowed in test mode
      const localUrl = buildPooledDatabaseUrl(SYNTHETIC_LOCAL_URL);
      expect(localUrl).toContain("localhost:5432/masterhrms_dev");
    });
  });

  // 4. Destructive Prisma command rejection
  describe("4. Destructive Prisma CLI command rejection", () => {
    it.each(["prisma_db_push", "prisma_migrate_dev", "prisma_migrate_reset"] as const)(
      "unconditionally blocks %s against production target even if maintenance env vars are set",
      (operation) => {
        const decision = evaluateDatabaseOperation({
          operation,
          databaseUrl: SYNTHETIC_PROD_POOLER_URL,
          directUrl: SYNTHETIC_PROD_DIRECT_URL,
          env: {
            NODE_ENV: "development",
            MASTERHRMS_PROD_MAINTENANCE_APPROVED: "true",
            MASTERHRMS_PROD_CONFIRM_REF: KNOWN_PRODUCTION_SUPABASE_PROJECT_REF,
            MASTERHRMS_PROD_MIGRATION_TICKET: "CHG-999",
          },
        });
        expect(decision.allowed).toBe(false);
        expect(decision.code).toBe("BLOCKED_DESTRUCTIVE_PRISMA_PROD");
        expect(() =>
          assertDatabaseOperationAllowed({
            operation,
            databaseUrl: SYNTHETIC_PROD_POOLER_URL,
            env: { NODE_ENV: "development" },
          })
        ).toThrow(DatabaseSafetyError);
      }
    );

    it("fails closed when invoking scripts/guard-db-command.cjs with prisma_db_push against synthetic prod URL", () => {
      const guardScript = path.join(repoRoot, "scripts", "guard-db-command.cjs");
      let exitStatus = 0;
      let combinedOutput = "";
      try {
        execFileSync(process.execPath, [guardScript, "prisma_db_push", "--", "db", "push"], {
          env: {
            ...process.env,
            NODE_ENV: "development",
            DATABASE_URL: SYNTHETIC_PROD_POOLER_URL,
            DIRECT_URL: SYNTHETIC_PROD_DIRECT_URL,
          },
          stdio: ["ignore", "pipe", "pipe"],
          encoding: "utf8",
        });
      } catch (err: any) {
        exitStatus = err.status;
        combinedOutput = `${err.stdout || ""}\n${err.stderr || ""}`;
      }
      expect(exitStatus).toBe(1);
      expect(combinedOutput).toContain("BLOCKED_DESTRUCTIVE_PRISMA_PROD");
      expect(combinedOutput).not.toContain("FAKE_SUPER_SECRET_PASS_999");
      expect(combinedOutput).not.toContain("FAKE_DIRECT_SECRET_888");
    });
  });

  // 5. Migration deployment & Studio approval requirements
  describe("5. Migration deployment and Studio approval requirements", () => {
    it("blocks prisma_migrate_deploy against production without complete maintenance approval", () => {
      const blocked = evaluateDatabaseOperation({
        operation: "prisma_migrate_deploy",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        directUrl: SYNTHETIC_PROD_DIRECT_URL,
        env: { NODE_ENV: "development" },
      });
      expect(blocked.allowed).toBe(false);
      expect(blocked.code).toBe("BLOCKED_UNAPPROVED_PROD_MIGRATE_DEPLOY");

      // Partial approval still fails closed
      const partial = evaluateDatabaseOperation({
        operation: "prisma_migrate_deploy",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        env: {
          NODE_ENV: "development",
          MASTERHRMS_PROD_MAINTENANCE_APPROVED: "true",
          MASTERHRMS_PROD_CONFIRM_REF: "wrong-ref",
          MASTERHRMS_PROD_MIGRATION_TICKET: "CHG-2026-01",
        },
      });
      expect(partial.allowed).toBe(false);

      // Complete explicit maintenance approval succeeds
      const approved = evaluateDatabaseOperation({
        operation: "prisma_migrate_deploy",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        directUrl: SYNTHETIC_PROD_DIRECT_URL,
        env: {
          NODE_ENV: "development",
          MASTERHRMS_PROD_MAINTENANCE_APPROVED: "true",
          MASTERHRMS_PROD_CONFIRM_REF: KNOWN_PRODUCTION_SUPABASE_PROJECT_REF,
          MASTERHRMS_PROD_MIGRATION_TICKET: "CHG-2026-01",
        },
      });
      expect(approved.allowed).toBe(true);
      expect(approved.code).toBe("ALLOWED_APPROVED_PROD_MIGRATE_DEPLOY");
    });

    it("blocks prisma_studio against production by default and requires explicit Studio authorization", () => {
      const blocked = evaluateDatabaseOperation({
        operation: "prisma_studio",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        env: { NODE_ENV: "development" },
      });
      expect(blocked.allowed).toBe(false);
      expect(blocked.code).toBe("BLOCKED_UNAPPROVED_PROD_STUDIO");

      const allowed = evaluateDatabaseOperation({
        operation: "prisma_studio",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        env: {
          NODE_ENV: "development",
          MASTERHRMS_ALLOW_PROD_STUDIO: "true",
          MASTERHRMS_PROD_CONFIRM_REF: KNOWN_PRODUCTION_SUPABASE_PROJECT_REF,
        },
      });
      expect(allowed.allowed).toBe(true);
    });
  });

  // 6. Rollback dry-run enforcement
  describe("6. Rollback dry-run enforcement", () => {
    it("enforces dry-run by default across wave2_1, wave2_2, and revert_a3_6 rollback scripts without touching DB", async () => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const wave21 = require(path.join(repoRoot, "server", "scripts", "wave2_1_rollback.js"));
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const wave22 = require(path.join(repoRoot, "server", "scripts", "wave2_2_rollback.js"));
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const revertA36 = require(path.join(repoRoot, "server", "scripts", "revert_a3_6_governance_migration.cjs"));

      const syntheticProdEnv = {
        NODE_ENV: "development",
        DATABASE_URL: SYNTHETIC_PROD_POOLER_URL,
        DIRECT_URL: SYNTHETIC_PROD_DIRECT_URL,
      };

      const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const res21 = await wave21.rollback([], syntheticProdEnv);
      expect(res21.executed).toBe(false);
      expect(res21.decision.dryRunOnly).toBe(true);
      expect(res21.decision.code).toBe("ROLLBACK_DRY_RUN_DEFAULT");
      expect(res21.affectedTables).toContain("stored_documents");
      expect(res21.affectedColumns.expense_claims).toContain("receipt_hash");

      const res22 = await wave22.main([], syntheticProdEnv);
      expect(res22.executed).toBe(false);
      expect(res22.decision.code).toBe("ROLLBACK_DRY_RUN_DEFAULT");
      expect(res22.affectedTables).toEqual(["fbp_declaration_items", "fbp_declarations"]);

      const resA36 = await revertA36.runRollback([], syntheticProdEnv);
      expect(resA36.executed).toBe(false);
      expect(resA36.decision.code).toBe("ROLLBACK_DRY_RUN_DEFAULT");
      expect(resA36.affectedTables).toContain("commercial_price_schedules");

      // Even with --execute --confirm-destructive-ddl, production rollback stays blocked without maintenance approval
      const blockedProdExec = await wave21.rollback(
        ["--execute", "--confirm-destructive-ddl"],
        syntheticProdEnv
      );
      expect(blockedProdExec.executed).toBe(false);
      expect(blockedProdExec.decision.code).toBe("BLOCKED_UNAPPROVED_PROD_ROLLBACK");
      process.exitCode = 0;

      logSpy.mockRestore();
      errSpy.mockRestore();
    });
  });

  // 7. Seed credential overwrite protection
  describe("7. Seed credential overwrite protection", () => {
    it("NEVER overwrites existing user passwordHash via createSeedUserIfAbsent or seed.js helper", async () => {
      const existingAdmin = {
        id: "user-admin-001",
        email: "admin@masterhrms.com",
        passwordHash: "$2a$10$REAL_PRODUCTION_ADMIN_HASH_MUST_NOT_CHANGE",
        twoFactorEnabled: true,
      };

      const mockPrisma = {
        user: {
          findUnique: vi.fn(async ({ where }: any) =>
            where.email === "admin@masterhrms.com" ? existingAdmin : null
          ),
          create: vi.fn(async ({ data }: any) => data),
          update: vi.fn(),
          upsert: vi.fn(),
        },
      };

      const existingRes = await createSeedUserIfAbsent(mockPrisma, {
        id: "user-admin-001",
        email: "admin@masterhrms.com",
        passwordHash: "$2a$10$DUMMY_ADMIN123_HASH",
      });
      expect(existingRes.created).toBe(false);
      expect(existingRes.passwordPreserved).toBe(true);
      expect(existingRes.user.passwordHash).toBe("$2a$10$REAL_PRODUCTION_ADMIN_HASH_MUST_NOT_CHANGE");
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
      expect(mockPrisma.user.upsert).not.toHaveBeenCalled();

      // New user is created cleanly when absent
      const newRes = await createSeedUserIfAbsent(mockPrisma, {
        id: "user-new-001",
        email: "newuser@example.test",
        passwordHash: "$2a$10$NEW_HASH",
      });
      expect(newRes.created).toBe(true);
      expect(mockPrisma.user.create).toHaveBeenCalledTimes(1);

      // Verify server/scripts/seed.js blocks unapproved production execution AND preserves passwords on non-prod
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const seedScript = require(path.join(repoRoot, "server", "scripts", "seed.js"));
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      const blockedSeed = await seedScript.main([], {
        NODE_ENV: "development",
        DATABASE_URL: SYNTHETIC_PROD_POOLER_URL,
      });
      expect(blockedSeed.executed).toBe(false);
      expect(blockedSeed.decision.code).toBe("BLOCKED_UNAPPROVED_PROD_SEED");
      process.exitCode = 0;

      const helperRes = await seedScript.ensureSeedUserPreservingPassword(mockPrisma, {
        id: "user-admin-001",
        email: "admin@masterhrms.com",
        passwordHash: "$2a$10$ATTEMPTED_OVERWRITE",
      });
      expect(helperRes.created).toBe(false);
      expect(helperRes.passwordPreserved).toBe(true);
      expect(helperRes.user.passwordHash).toBe("$2a$10$REAL_PRODUCTION_ADMIN_HASH_MUST_NOT_CHANGE");

      errSpy.mockRestore();
      logSpy.mockRestore();
    });

    it("blocks demo tenant seeding against production without explicit MASTERHRMS_ALLOW_PROD_DEMO_SEED approval", () => {
      const blocked = evaluateDatabaseOperation({
        operation: "seed_demo_tenant",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        env: { NODE_ENV: "development" },
      });
      expect(blocked.allowed).toBe(false);
      expect(blocked.code).toBe("BLOCKED_UNAPPROVED_PROD_SEED");
      expect(blocked.reason).toContain("MASTERHRMS_ALLOW_PROD_DEMO_SEED=true");
    });
  });

  // 8. Background worker configuration
  describe("8. Background worker configuration", () => {
    it("pauses all background workers by default in local development", () => {
      const plan = resolveBackgroundWorkerConfig({
        NODE_ENV: "development",
        DATABASE_URL: SYNTHETIC_PROD_POOLER_URL,
      });
      expect(plan.workersEnabled).toBe(false);
      expect(plan.enabledWorkers).toEqual([]);
      expect(plan.pausedWorkers).toEqual([
        "outbox",
        "email_outbox",
        "mail_worker",
        "webhook_retry",
        "chat_scheduled",
        "scheduler",
      ]);
    });

    it("preserves all background workers by default in non-serverless production", () => {
      const plan = resolveBackgroundWorkerConfig({
        NODE_ENV: "production",
        DATABASE_URL: SYNTHETIC_PROD_POOLER_URL,
      });
      expect(plan.workersEnabled).toBe(true);
      expect(plan.externalDispatchAllowed).toBe(true);
      expect(plan.enabledWorkers).toHaveLength(6);
      expect(plan.pausedWorkers).toEqual([]);

      // Explicit production opt-out works
      const disabledProd = resolveBackgroundWorkerConfig({
        NODE_ENV: "production",
        ENABLE_BACKGROUND_WORKERS: "false",
        DATABASE_URL: SYNTHETIC_PROD_POOLER_URL,
      });
      expect(disabledProd.workersEnabled).toBe(false);
    });

    it("prevents local worker testing from accidentally sending real customer emails/webhooks against shared prod DB", () => {
      // Developer enables ENABLE_BACKGROUND_WORKERS=true in dev against shared prod DB
      const safeLocal = resolveBackgroundWorkerConfig({
        NODE_ENV: "development",
        DATABASE_URL: SYNTHETIC_PROD_POOLER_URL,
        ENABLE_BACKGROUND_WORKERS: "true",
      });
      expect(safeLocal.externalDispatchAllowed).toBe(false);
      expect(safeLocal.enabledWorkers).toEqual(["outbox"]);
      expect(safeLocal.pausedWorkers).toContain("email_outbox");
      expect(safeLocal.pausedWorkers).toContain("mail_worker");
      expect(safeLocal.pausedWorkers).toContain("webhook_retry");
      expect(safeLocal.pausedWorkers).toContain("scheduler");

      // Intentional targeted local test WITH explicit external opt-in
      const targeted = resolveBackgroundWorkerConfig({
        NODE_ENV: "development",
        DATABASE_URL: SYNTHETIC_PROD_POOLER_URL,
        ENABLE_BACKGROUND_WORKERS: "true",
        LOCAL_ENABLED_WORKERS: "email_outbox",
        ALLOW_LOCAL_EXTERNAL_DISPATCH: "true",
      });
      expect(targeted.externalDispatchAllowed).toBe(true);
      expect(targeted.enabledWorkers).toEqual(["email_outbox"]);
    });

    it("always disables workers in serverless and test modes", () => {
      expect(
        resolveBackgroundWorkerConfig({
          NODE_ENV: "production",
          VERCEL: "1",
          ENABLE_BACKGROUND_WORKERS: "true",
        }).workersEnabled
      ).toBe(false);

      expect(
        resolveBackgroundWorkerConfig({
          NODE_ENV: "test",
          ENABLE_BACKGROUND_WORKERS: "true",
        }).workersEnabled
      ).toBe(false);
    });
  });

  // 9. Disposable schema reserved-name rejection
  describe("9. Backup disposable schema reserved-name rejection", () => {
    it.each([
      "public",
      "PUBLIC",
      "auth",
      "storage",
      "extensions",
      "pg_catalog",
      "information_schema",
      "pg_temp_1",
      "custom_schema",
      "",
      "disposable_audit_",
      "disposable_audit_BadCase",
      'disposable_audit_1"; DROP SCHEMA public;--',
    ])("rejects reserved or invalid disposable schema name '%s' without issuing SQL", async (badName) => {
      expect(() => validateDisposableSchemaName(badName)).toThrow();

      const execSpy = vi.spyOn(rawPrisma, "$executeRawUnsafe").mockResolvedValue(0 as any);
      const querySpy = vi.spyOn(rawPrisma, "$queryRawUnsafe").mockResolvedValue([] as any);

      await expect(
        verifyBackupIntegrityAndDisposableRestore("nonexistent_test.sql.gz", {
          disposableSchema: badName,
        })
      ).rejects.toThrow();

      expect(execSpy).not.toHaveBeenCalled();
      expect(querySpy).not.toHaveBeenCalled();
    });

    it("accepts strictly formatted disposable_audit_* schema names", () => {
      expect(RESERVED_POSTGRES_SCHEMAS.has("public")).toBe(true);
      expect(validateDisposableSchemaName("disposable_audit_1735499999000")).toBe(
        "disposable_audit_1735499999000"
      );
      expect(validateDisposableSchemaName("disposable_audit_smoke_01")).toBe(
        "disposable_audit_smoke_01"
      );
    });
  });

  // 10. Secret redaction in safety logs
  describe("10. Secret redaction in safety logs", () => {
    it("redacts passwords, usernames, bearer tokens, JWTs, and GitHub PATs in URLs, errors, and audit logs", () => {
      const redacted = redactDatabaseUrl(SYNTHETIC_PROD_POOLER_URL);
      expect(redacted).toBe("postgresql://<redacted>@aws-0-ap-south-1.pooler.supabase.com:6543/postgres");
      expect(redacted).not.toContain("FAKE_SUPER_SECRET_PASS_999");
      expect(redacted).not.toContain(KNOWN_PRODUCTION_SUPABASE_PROJECT_REF);

      const scrubbed = sanitizeSafetyText(
        `Failed on ${SYNTHETIC_PROD_POOLER_URL} with Bearer secretToken12345 and password=MyPassword! and token=ghp_1234567890abcdef123456`
      );
      expect(scrubbed).not.toContain("FAKE_SUPER_SECRET_PASS_999");
      expect(scrubbed).not.toContain("secretToken12345");
      expect(scrubbed).not.toContain("MyPassword!");
      expect(scrubbed).not.toContain("ghp_1234567890abcdef123456");

      const capturedLogs: string[] = [];
      const decision = evaluateDatabaseOperation({
        operation: "prisma_db_push",
        databaseUrl: SYNTHETIC_PROD_POOLER_URL,
        directUrl: SYNTHETIC_PROD_DIRECT_URL,
        env: { NODE_ENV: "development" },
      });
      emitDatabaseSafetyAuditLog(decision, (line) => capturedLogs.push(line));

      expect(capturedLogs).toHaveLength(1);
      const logLine = capturedLogs[0];
      expect(logLine).toContain("[DB_SAFETY_AUDIT]");
      expect(logLine).toContain("BLOCKED_DESTRUCTIVE_PRISMA_PROD");
      expect(logLine).not.toContain("FAKE_SUPER_SECRET_PASS_999");
      expect(logLine).not.toContain("FAKE_DIRECT_SECRET_888");
    });
  });
});
