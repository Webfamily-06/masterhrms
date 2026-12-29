import { isProductionDatabaseUrl } from "../lib/db-safety-guard";

const ISOLATED_TEST_DATABASE_URL =
  "postgresql://test_blocked:test_blocked@127.0.0.1:1/masterhrms_vitest_isolated";

/**
 * Batch S-0 Test Environment Safety Setup:
 * Ensures no Vitest worker can silently inherit production Supabase credentials
 * from `.env` files, `@prisma/client`'s internal dotenv loader, or shell variables.
 */
if (!process.env.DATABASE_URL || isProductionDatabaseUrl(process.env.DATABASE_URL, process.env)) {
  process.env.DATABASE_URL = ISOLATED_TEST_DATABASE_URL;
}
if (!process.env.DIRECT_URL || isProductionDatabaseUrl(process.env.DIRECT_URL, process.env)) {
  process.env.DIRECT_URL = ISOLATED_TEST_DATABASE_URL;
}
