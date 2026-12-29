const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { evaluateCliDatabaseOperation, logDecision } = require('../../scripts/db-safety-guard.cjs');

const AFFECTED_TABLES = ['commercial_price_schedules'];
const AFFECTED_INDEXES = ['commercial_price_schedules_product_slug_status_effective_from_idx'];
const AFFECTED_COLUMNS = {
  tenant_subscriptions: [
    'scheduled_plan_id',
    'scheduled_at',
    'scheduled_effective_date',
    'scheduled_by_user_id',
    'scheduled_seats',
  ],
  billing_invoices: ['subscription_id (SET NOT NULL)'],
};

function printAffectedPlan() {
  console.log('Affected tables (DROP TABLE IF EXISTS):');
  for (const tbl of AFFECTED_TABLES) console.log(`  - ${tbl}`);
  console.log('Affected indexes (DROP INDEX IF EXISTS):');
  for (const idx of AFFECTED_INDEXES) console.log(`  - ${idx}`);
  console.log('Affected columns:');
  for (const [tbl, cols] of Object.entries(AFFECTED_COLUMNS)) {
    for (const col of cols) console.log(`  - ${tbl}.${col}`);
  }
}

/**
 * MASTERHRMS — Phase A3.6 Reversible Migration Rollback Tool
 *
 * Safety Rules (Hardened in Batch S-0):
 * 1. DRY-RUN IS NOW THE DEFAULT — never executes destructive SQL unless
 *    `--execute --confirm-destructive-ddl` are both passed.
 * 2. Production execution is blocked unless full maintenance approval env vars
 *    (MASTERHRMS_PROD_MAINTENANCE_APPROVED, MASTERHRMS_PROD_CONFIRM_REF,
 *    MASTERHRMS_PROD_MIGRATION_TICKET) are explicitly provided.
 * 3. Preserves original --force precondition check when rows exist.
 * 4. Enforces 5s lock_timeout to prevent blocking production connection pool.
 */
async function runRollback(args = process.argv.slice(2), env = null) {
  const isForced = args.includes('--force');
  const explicitDryRun = args.includes('--dry-run');

  const decision = evaluateCliDatabaseOperation({
    operation: 'destructive_rollback',
    scriptName: 'server/scripts/revert_a3_6_governance_migration.cjs',
    cliArgs: explicitDryRun ? [] : args,
    env,
    repoRoot: path.resolve(__dirname, '../..'),
  });

  const isDryRun = explicitDryRun || !decision.allowed;

  console.log('=================================================================');
  console.log(' MASTERHRMS — Phase A3.6 Schema Migration Rollback');
  console.log(` Mode: ${isDryRun ? 'DRY-RUN (Default safe preview — zero DDL executed)' : 'CONFIRMED EXECUTE ROLLBACK'}`);
  console.log('=================================================================\n');

  logDecision(decision);
  printAffectedPlan();

  if (isDryRun) {
    console.log('\n--- DRY-RUN ACTIONS SUMMARY ---');
    console.log('1. DROP INDEX IF EXISTS "commercial_price_schedules_product_slug_status_effective_from_idx"');
    console.log('2. DROP TABLE IF EXISTS "commercial_price_schedules"');
    console.log('3. ALTER TABLE "tenant_subscriptions" DROP COLUMN IF EXISTS "scheduled_plan_id", "scheduled_at", "scheduled_effective_date", "scheduled_by_user_id", "scheduled_seats"');
    console.log('4. ALTER TABLE "billing_invoices" ALTER COLUMN "subscription_id" SET NOT NULL (if zero NULL rows)');
    console.log(`\n[DRY-RUN / BLOCKED: ${decision.code}] ${decision.reason}`);
    if (decision.requiredProcedure) {
      console.log(`Required procedure: ${decision.requiredProcedure}`);
    }
    console.log('Dry run completed safely. Zero changes were made to the database.');
    if (!explicitDryRun && (args.includes('--execute') || args.includes('--confirm-destructive-ddl'))) {
      process.exitCode = 1;
    }
    return { executed: false, decision, affectedTables: AFFECTED_TABLES, affectedColumns: AFFECTED_COLUMNS };
  }

  require('dotenv').config();
  const prisma = new PrismaClient();
  try {
    try {
      await prisma.$executeRawUnsafe(`SET lock_timeout = '5s';`);
    } catch (err) {
      console.warn('Note: Could not set lock_timeout (non-PostgreSQL engine or permissions):', err.message);
    }

    // Precondition Check 1: Standalone invoices with NULL subscription_id
    let nullInvoiceCount = 0;
    try {
      const res = await prisma.$queryRawUnsafe(`
        SELECT COUNT(*)::int as count FROM billing_invoices WHERE subscription_id IS NULL;
      `);
      nullInvoiceCount = res[0]?.count || 0;
      console.log(`[Check 1] Standalone invoices with NULL subscription_id: ${nullInvoiceCount}`);
    } catch (err) {
      console.log('[Check 1] billing_invoices table or subscription_id column check skipped:', err.message);
    }

    // Precondition Check 2: Scheduled plan transitions in tenant_subscriptions
    let scheduledSubCount = 0;
    try {
      const res = await prisma.$queryRawUnsafe(`
        SELECT COUNT(*)::int as count FROM tenant_subscriptions WHERE scheduled_plan_id IS NOT NULL;
      `);
      scheduledSubCount = res[0]?.count || 0;
      console.log(`[Check 2] Active scheduled plan transitions: ${scheduledSubCount}`);
    } catch (err) {
      console.log('[Check 2] scheduled_plan_id column check skipped (column may not exist)');
    }

    // Precondition Check 3: Commercial price schedules table data
    let priceScheduleCount = 0;
    let tableExists = false;
    try {
      const regRes = await prisma.$queryRawUnsafe(`
        SELECT to_regclass('public.commercial_price_schedules')::text as tbl;
      `);
      tableExists = Boolean(regRes[0]?.tbl);
      if (tableExists) {
        const countRes = await prisma.$queryRawUnsafe(`
          SELECT COUNT(*)::int as count FROM commercial_price_schedules;
        `);
        priceScheduleCount = countRes[0]?.count || 0;
        console.log(`[Check 3] commercial_price_schedules rows present: ${priceScheduleCount}`);
      } else {
        console.log('[Check 3] commercial_price_schedules table does not exist.');
      }
    } catch (err) {
      console.log('[Check 3] commercial_price_schedules check skipped:', err.message);
    }

    // Evaluate Data Loss Risks
    const hasData = nullInvoiceCount > 0 || scheduledSubCount > 0 || priceScheduleCount > 0;

    if (hasData && !isForced) {
      console.error('\n[ABORTED] Rollback halted to protect data integrity:');
      if (nullInvoiceCount > 0) {
        console.error(` - ${nullInvoiceCount} standalone invoice(s) exist. Re-enforcing NOT NULL will corrupt data.`);
      }
      if (scheduledSubCount > 0) {
        console.error(` - ${scheduledSubCount} active scheduled plan transition(s) exist. Dropping columns will lose state.`);
      }
      if (priceScheduleCount > 0) {
        console.error(` - ${priceScheduleCount} price schedule record(s) exist in commercial_price_schedules.`);
      }
      console.error('\nTo force rollback despite data loss, pass --force along with --execute --confirm-destructive-ddl.');
      process.exitCode = 1;
      return { executed: false, decision, affectedTables: AFFECTED_TABLES, affectedColumns: AFFECTED_COLUMNS };
    }

    console.log('\nExecuting rollback statements...');

    // 1. Drop commercial_price_schedules table & index
    if (tableExists) {
      console.log('1. Dropping commercial_price_schedules table and indexes...');
      await prisma.$executeRawUnsafe(`
        DROP INDEX IF EXISTS "commercial_price_schedules_product_slug_status_effective_from_idx";
      `);
      await prisma.$executeRawUnsafe(`
        DROP TABLE IF EXISTS "commercial_price_schedules";
      `);
    }

    // 2. Drop scheduled plan columns from tenant_subscriptions
    console.log('2. Dropping scheduled columns from tenant_subscriptions...');
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "tenant_subscriptions"
        DROP COLUMN IF EXISTS "scheduled_plan_id",
        DROP COLUMN IF EXISTS "scheduled_at",
        DROP COLUMN IF EXISTS "scheduled_effective_date",
        DROP COLUMN IF EXISTS "scheduled_by_user_id",
        DROP COLUMN IF EXISTS "scheduled_seats";
    `);

    // 3. Reinstate NOT NULL on billing_invoices.subscription_id if safe
    if (nullInvoiceCount === 0) {
      console.log('3. Reinstating NOT NULL on billing_invoices.subscription_id...');
      await prisma.$executeRawUnsafe(`
        ALTER TABLE "billing_invoices" ALTER COLUMN "subscription_id" SET NOT NULL;
      `);
    } else {
      console.warn(`3. Warning: Skipping SET NOT NULL on billing_invoices.subscription_id because ${nullInvoiceCount} rows have NULL values.`);
    }

    console.log('\nRollback completed successfully.');
    return { executed: true, decision, affectedTables: AFFECTED_TABLES, affectedColumns: AFFECTED_COLUMNS };
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runRollback().catch((err) => {
    console.error('Rollback error:', err);
    process.exit(1);
  });
}

module.exports = { runRollback, AFFECTED_TABLES, AFFECTED_INDEXES, AFFECTED_COLUMNS };
