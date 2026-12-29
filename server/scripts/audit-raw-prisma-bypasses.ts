/**
 * FIX-022 (GAP-021): Read-only audit scanner for `rawPrisma || prisma` tenant-isolation bypasses.
 *
 * Usage:
 *   node node_modules/tsx/dist/cli.mjs server/scripts/audit-raw-prisma-bypasses.ts
 */
import fs from "node:fs";
import path from "node:path";

const ROUTES_DIR = path.resolve(__dirname, "../src/routes");
const PATTERN = /const\s+db\s*=\s*rawPrisma\s*\|\|/g;

const results: Array<{ file: string; count: number }> = [];
let total = 0;

for (const name of fs.readdirSync(ROUTES_DIR)) {
  if (!name.endsWith(".ts")) continue;
  const content = fs.readFileSync(path.join(ROUTES_DIR, name), "utf8");
  const matches = content.match(PATTERN);
  if (matches && matches.length > 0) {
    results.push({ file: name, count: matches.length });
    total += matches.length;
  }
}

results.sort((a, b) => b.count - a.count);
console.log(JSON.stringify({ totalRouteBypasses: total, filesAffected: results.length, breakdown: results }, null, 2));
