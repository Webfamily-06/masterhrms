import path from "path";
import { defineConfig } from "vitest/config";

export const ISOLATED_TEST_DATABASE_URL =
  "postgresql://test_blocked:test_blocked@127.0.0.1:1/masterhrms_vitest_isolated";
export const ISOLATED_TEST_JWT_SECRET =
  "vitest-isolated-test-only-jwt-secret-never-use-in-production";

/**
 * MASTERHRMS — Batch S-0 Vitest Configuration
 *
 * 1. Points Vite's `envDir` to an isolated directory containing zero `.env` files.
 * 2. Pre-populates `DATABASE_URL`, `DIRECT_URL`, and a test-only `JWT_SECRET`
 *    BEFORE `@prisma/client` loads, preventing Prisma's internal `dotenv` loader
 *    from silently reading production credentials out of `.env` / `server/.env`
 *    during automated test runs.
 * 3. Attaches `vitest-safety.setup.ts` as defense-in-depth to scrub any
 *    shell-inherited production DB URLs before test modules execute.
 */
export default defineConfig({
  envDir: path.resolve(__dirname, "src/tests"),
  test: {
    env: {
      DATABASE_URL: ISOLATED_TEST_DATABASE_URL,
      DIRECT_URL: ISOLATED_TEST_DATABASE_URL,
      JWT_SECRET: ISOLATED_TEST_JWT_SECRET,
    },
    setupFiles: ["./src/tests/vitest-safety.setup.ts"],
  },
});
