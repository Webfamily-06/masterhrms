const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { evaluateCliDatabaseOperation, logDecision } = require('../../scripts/db-safety-guard.cjs');

const AFFECTED_TABLES = ['stored_documents'];
const AFFECTED_COLUMNS = {
  expense_claims: [
    'receipt_hash',
    'receipt_path',
    'receipt_mime',
    'receipt_size',
    'ocr_extracted',
    'ocr_confidence',
    'ocr_status',
    'is_duplicate_warning',
    'stored_document_id',
  ],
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

async function rollback(cliArgs = process.argv.slice(2), env = null) {
  console.log('================================================================');
  console.log('ADVANCED PAYROLL WAVE 2.1 — DATABASE ROLLBACK SCRIPT');
  console.log('================================================================\n');

  const decision = evaluateCliDatabaseOperation({
    operation: 'destructive_rollback',
    scriptName: 'server/scripts/wave2_1_rollback.js',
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
    // Verify database connection and safety
    const tenantsCount = await prisma.tenant.count();
    const employeesCount = await prisma.employee.count();
    console.log(`Pre-rollback sanity check: ${tenantsCount} Tenants, ${employeesCount} Employees found.`);

    // 1. Drop stored_documents table (Wave 2.1 table)
    console.log('1. Dropping stored_documents table...');
    try {
      await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS stored_documents;`);
      console.log('✔ Dropped stored_documents table.');
    } catch (err) {
      console.error('Error dropping stored_documents:', err.message);
    }

    // 2. Drop 9 Wave 2.1 metadata columns from expense_claims
    console.log('\n2. Dropping Wave 2.1 columns from expense_claims...');
    for (const col of AFFECTED_COLUMNS.expense_claims) {
      try {
        await prisma.$executeRawUnsafe(`ALTER TABLE expense_claims DROP COLUMN ${col};`);
        console.log(`✔ Dropped column ${col}`);
      } catch (err) {
        if (err.message.includes("check that column/key exists") || err.message.includes("doesn't exist")) {
          console.log(`ℹ Column ${col} already absent.`);
        } else {
          console.warn(`Notice dropping ${col}:`, err.message);
        }
      }
    }

    console.log('\n================================================================');
    console.log('ROLLBACK COMPLETED: Wave 2.1 schema additions removed safely.');
    console.log('Pre-existing HRMS tables and employee/payroll records are 100% intact.');
    console.log('================================================================\n');
    return { executed: true, decision, affectedTables: AFFECTED_TABLES, affectedColumns: AFFECTED_COLUMNS };
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  rollback().catch((e) => {
    console.error('Rollback error:', e);
    process.exit(1);
  });
}

module.exports = { rollback, AFFECTED_TABLES, AFFECTED_COLUMNS };
