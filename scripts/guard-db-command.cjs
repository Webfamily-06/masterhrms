#!/usr/bin/env node
"use strict";

/**
 * MASTERHRMS — Batch S-0 Guarded Prisma CLI Command Wrapper
 *
 * Usage (from server/ or repo root):
 *   node ../scripts/guard-db-command.cjs <operation> -- <prisma args...>
 *
 * Operations:
 *   prisma_db_push
 *   prisma_migrate_dev
 *   prisma_migrate_reset
 *   prisma_migrate_deploy
 *   prisma_studio
 *
 * Fails closed against the production Supabase database unless an approved
 * maintenance procedure is explicitly satisfied (and unconditionally blocks
 * `db push`, `migrate dev`, and `migrate reset` against production).
 */

const { execFileSync } = require("child_process");
const path = require("path");
const { evaluateCliDatabaseOperation, logDecision } = require("./db-safety-guard.cjs");

function main() {
  const argv = process.argv.slice(2);
  const sepIndex = argv.indexOf("--");
  const operation = argv[0];
  const prismaArgs = sepIndex >= 0 ? argv.slice(sepIndex + 1) : argv.slice(1);

  if (!operation || prismaArgs.length === 0) {
    console.error(
      "[DB-SAFETY] Usage: node scripts/guard-db-command.cjs <operation> -- <prisma args...>"
    );
    process.exit(2);
  }

  // Forward any additional CLI args passed after `npm run ... -- <extra>`
  const decision = evaluateCliDatabaseOperation({
    operation,
    scriptName: `prisma ${prismaArgs.join(" ")}`,
    cliArgs: prismaArgs,
    repoRoot: path.resolve(__dirname, ".."),
  });

  logDecision(decision);

  if (!decision.allowed) {
    console.error(`\n[DB-SAFETY:${decision.code}] ${decision.reason}`);
    if (decision.requiredProcedure) {
      console.error(`Required procedure: ${decision.requiredProcedure}`);
    }
    process.exit(1);
  }

  const repoRoot = path.resolve(__dirname, "..");
  const prismaBin = require.resolve("prisma/build/index.js", {
    paths: [process.cwd(), path.join(repoRoot, "server"), repoRoot],
  });

  try {
    execFileSync(process.execPath, [prismaBin, ...prismaArgs], {
      stdio: "inherit",
      env: process.env,
    });
  } catch (err) {
    process.exit(typeof err.status === "number" ? err.status : 1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
