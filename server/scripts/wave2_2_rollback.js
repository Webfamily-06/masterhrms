const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { evaluateCliDatabaseOperation, logDecision } = require('../../scripts/db-safety-guard.cjs');

const AFFECTED_TABLES = ['fbp_declaration_items', 'fbp_declarations'];
const AFFECTED_COLUMNS = {
  expense_claims: ['approved_by', 'finance_approved_by', 'finance_approved_at', 'payroll_run_id'],
  employee_tax_declarations: ['is_regime_locked', 'regime_locked_at', 'regime_lock_reason'],
  tax_declaration_proofs: ['stored_document_id'],
};

function printAffectedPlan() {
  console.log('Affected tables (DROP TABLE IF EXISTS):');
  for (const tbl of AFFECTED_TABLES) {
    console.log(`  - ${tbl}`);
  }
  console.log('Affected columns (ALTER TABLE ... DROP COLUMN):');
  for (const [tbl, cols] of Object.entries(AFFECTED_COLUMNS)) {
    for (const col of cols) {
      console.log(`  - ${tbl}.${col}`);
    }
  }
}

async function main(cliArgs = process.argv.slice(2), env = null) {
  console.log('================================================================');
  console.log('ADVANCED PAYROLL WAVE 2.2 — DATABASE ROLLBACK SCRIPT');
  console.log('================================================================\n');

  const decision = evaluateCliDatabaseOperation({
    operation: 'destructive_rollback',
    scriptName: 'server/scripts/wave2_2_rollback.js',
    cliArgs,
    env,
    repoRoot: path.resolve(__dirname, '../..'),
  });

  logDecision(decision);
  printAffectedPlan();

  if (!decision.allowed) {
    console.log(`\n[DRY-RUN / BLOCKED: ${decision.code}] ${decision.reason}`);
    if (decision.requiredProcedure) {
      console.log(`Required procedure: ${decision.requiredProcedure}`);
    }
    console.log('Zero destructive SQL statements were executed.');
    if (cliArgs.includes('--execute') || cliArgs.includes('--confirm-destructive-ddl')) {
      process.exitCode = 1;
    }
    return { executed: false, decision, affectedTables: AFFECTED_TABLES, affectedColumns: AFFECTED_COLUMNS };
  }

  const prisma = new PrismaClient();
  try {
    console.log('Rolling back Wave 2.2 schema additions...');

    // 1. Drop tables
    await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS fbp_declaration_items;`);
    console.log('✔ Dropped fbp_declaration_items table');

    await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS fbp_declarations;`);
    console.log('✔ Dropped fbp_declarations table');

    // 2. Drop columns from expense_claims
    for (const col of AFFECTED_COLUMNS.expense_claims) {
      try {
        await prisma.$executeRawUnsafe(`ALTER TABLE expense_claims DROP COLUMN ${col};`);
        console.log('✔ Dropped expense_claims column', col);
      } catch (e) {
        console.warn('Drop column notice:', col, e.message);
      }
    }

    // 3. Drop columns from employee_tax_declarations
    for (const col of AFFECTED_COLUMNS.employee_tax_declarations) {
      try {
        await prisma.$executeRawUnsafe(`ALTER TABLE employee_tax_declarations DROP COLUMN ${col};`);
        console.log('✔ Dropped employee_tax_declarations column', col);
      } catch (e) {
        console.warn('Drop column notice:', col, e.message);
      }
    }

    // 4. Drop columns from tax_declaration_proofs
    for (const col of AFFECTED_COLUMNS.tax_declaration_proofs) {
      try {
        await prisma.$executeRawUnsafe(`ALTER TABLE tax_declaration_proofs DROP COLUMN ${col};`);
        console.log('✔ Dropped tax_declaration_proofs column', col);
      } catch (e) {
        console.warn('Drop column notice:', col, e.message);
      }
    }

    console.log('✔ Wave 2.2 rollback complete.');
    return { executed: true, decision, affectedTables: AFFECTED_TABLES, affectedColumns: AFFECTED_COLUMNS };
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error('Rollback failed:', e);
    process.exit(1);
  });
}

module.exports = { main, AFFECTED_TABLES, AFFECTED_COLUMNS };
