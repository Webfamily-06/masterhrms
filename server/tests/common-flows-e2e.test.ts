/**
 * MasterHRMS — Cross-Platform Common App Flows E2E & Security Verification Suite
 */
import "dotenv/config";
import assert from "assert";
import express from "express";
import type { AddressInfo } from "net";
import { rawPrisma as prisma } from "../src/prisma";
import { generateToken } from "../src/lib/jwt";
import {
  compareSemver,
  VersionPolicyService,
} from "../src/services/common-flows/version-policy.service";
import {
  commonFlowsPublicRouter,
  commonFlowsAuthRouter,
  commonFlowsSuperRouter,
} from "../src/routes/common-flows.routes";

const createdSessionIds: string[] = [];
const createdBugKeys: string[] = [];
const results: Array<{ id: string; name: string; passed: boolean; detail: string }> = [];

async function runCase(id: string, name: string, fn: () => Promise<string | void>) {
  try {
    const detail = (await fn()) || "PASS";
    results.push({ id, name, passed: true, detail });
    console.log(`  [PASS] ${id}: ${name} — ${detail}`);
  } catch (err: any) {
    results.push({ id, name, passed: false, detail: err?.message || String(err) });
    console.error(`  [FAIL] ${id}: ${name} — ${err?.message || err}`);
  }
}

async function main() {
  console.log("=== MasterHRMS Cross-Platform Common App Flows — E2E Verification ===\n");

  const superRole = await prisma.userRole.findFirst({
    where: { role: "super_admin" },
    include: { user: true },
  });
  const tenantRoles = await prisma.userRole.findMany({
    where: { tenantId: { not: null }, role: { not: "super_admin" } },
    include: { user: true },
    take: 40,
  });
  const empRole = tenantRoles.find((r) => String(r.role) === "employee") || tenantRoles[0];
  const otherUserRole = tenantRoles.find((r) => r.userId !== empRole?.userId && r.tenantId);

  assert(superRole?.user && empRole?.user && empRole.tenantId, "Seeded super_admin and employee required");

  const makeSessionToken = async (userId: string, email: string, roles: string[], tenantId?: string | null) => {
    const sess = await prisma.deviceSession.create({
      data: {
        userId,
        tenantId: tenantId || null,
        deviceName: "CommonFlows QA",
        deviceType: "mobile",
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    createdSessionIds.push(sess.id);
    return generateToken({ userId, email, roles, tenantId: tenantId || undefined, sessionId: sess.id });
  };

  const superToken = await makeSessionToken(superRole.userId, superRole.user.email, ["super_admin"], superRole.tenantId);
  const empToken = await makeSessionToken(empRole.userId, empRole.user.email, [String(empRole.role)], empRole.tenantId);
  const otherToken = otherUserRole
    ? await makeSessionToken(otherUserRole.userId, otherUserRole.user.email, [String(otherUserRole.role)], otherUserRole.tenantId)
    : null;

  const app = express();
  app.use(express.json());
  app.use("/api/v1/public", commonFlowsPublicRouter);
  app.use("/api/v1/common", commonFlowsAuthRouter);
  app.use("/api/v1/super/version-policy", commonFlowsSuperRouter);

  const server = await new Promise<import("http").Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Semantic Versioning Comparator (non-lexicographical!)
    await runCase("CF-01", "Semantic version comparator evaluates numeric tuples accurately", async () => {
      assert.strictEqual(compareSemver("2.10.0", "2.2.0"), 1, "2.10.0 must be > 2.2.0 (not lexicographical!)");
      assert.strictEqual(compareSemver("1.9.9", "2.0.0"), -1);
      assert.strictEqual(compareSemver("2.0.6", "2.0.6"), 0);
      assert.strictEqual(compareSemver("2.0.6-beta.1", "2.0.6"), -1, "prerelease < stable");
      return "2.10.0 > 2.2.0, 1.9.9 < 2.0.0, prerelease < stable";
    });

    // 2. All 5 Version Policy Decisions (Minimum Block, Force Update, Deprecated, Optional, Latest)
    await runCase("CF-02", "Version policy evaluates min-block, force-update, deprecated, optional, and latest", async () => {
      const mockPolicy = {
        platform: "android" as const,
        latestVersion: "2.1.0",
        minimumSupportedVersion: "2.0.0",
        recommendedVersion: "2.1.0",
        forceUpdate: false,
        deprecatedVersions: ["2.0.1"],
        releaseNotes: ["Release note"],
        storeUrl: "https://play.google.com/store/apps/details?id=com.masterhrms.app",
        androidPackageId: "com.masterhrms.app",
        updateDeadline: new Date(Date.now() + 7 * 86400_000).toISOString(),
        rolloutPercentage: 100,
        policyUpdatedAt: new Date().toISOString(),
      };

      const minBlock = VersionPolicyService.evaluateVersion(mockPolicy, "1.9.5");
      assert.strictEqual(minBlock.decision, "minimum_version_block");
      assert.strictEqual(minBlock.blocking, true);

      const deprecated = VersionPolicyService.evaluateVersion(mockPolicy, "2.0.1");
      assert.strictEqual(deprecated.decision, "version_deprecated");
      assert.strictEqual(deprecated.blocking, false);

      const optional = VersionPolicyService.evaluateVersion(mockPolicy, "2.0.6");
      assert.strictEqual(optional.decision, "optional_update");
      assert.strictEqual(optional.blocking, false);

      const latest = VersionPolicyService.evaluateVersion(mockPolicy, "2.1.0");
      assert.strictEqual(latest.decision, "latest");

      const forced = VersionPolicyService.evaluateVersion({ ...mockPolicy, forceUpdate: true }, "2.0.6");
      assert.strictEqual(forced.decision, "force_update");
      assert.strictEqual(forced.blocking, true);

      // Live public HTTP check
      const httpRes = await fetch(`${base}/api/v1/public/version-policy?platform=android&currentVersion=1.5.0`);
      assert.strictEqual(httpRes.status, 200);
      const body: any = await httpRes.json();
      assert.strictEqual(body.data?.decision, "minimum_version_block");
      return "All 5 version decisions + live HTTP /public/version-policy verified";
    });

    // 3. Super Admin Version Policy RBAC
    await runCase("CF-03", "Super Admin version-policy endpoint enforces 401/403/200 RBAC", async () => {
      const rUnauth = await fetch(`${base}/api/v1/super/version-policy`);
      assert.strictEqual(rUnauth.status, 401);
      const rEmp = await fetch(`${base}/api/v1/super/version-policy`, {
        headers: { Authorization: `Bearer ${empToken}` },
      });
      assert.strictEqual(rEmp.status, 403);
      const rSuper = await fetch(`${base}/api/v1/super/version-policy`, {
        headers: { Authorization: `Bearer ${superToken}` },
      });
      assert.strictEqual(rSuper.status, 200);
      return "401 unauth, 403 employee, 200 super_admin";
    });

    // 4. Unified Cross-Platform Bootstrap (Tenant, Roles, Permissions, Feature Flags, Subscription, Super Admin Mobile Block)
    await runCase("CF-04", "Unified bootstrap returns tenant/roles/flags/subscription and blocks Super Admin on mobile", async () => {
      const rEmp = await fetch(`${base}/api/v1/common/bootstrap?platform=android&currentVersion=2.0.6`, {
        headers: { Authorization: `Bearer ${empToken}` },
      });
      assert.strictEqual(rEmp.status, 200);
      const empBody: any = await rEmp.json();
      assert(empBody.data?.tenant?.id === empRole.tenantId, "Tenant mismatch in bootstrap");
      assert(Array.isArray(empBody.data?.roles) && empBody.data.roles.length > 0, "Roles missing");
      assert(typeof empBody.data?.featureFlags === "object", "Feature flags missing");
      assert(empBody.data?.subscription?.lifecycle, "Subscription lifecycle missing");

      const rSuperMobile = await fetch(`${base}/api/v1/common/bootstrap?platform=ios&currentVersion=2.0.6`, {
        headers: { Authorization: `Bearer ${superToken}` },
      });
      assert.strictEqual(rSuperMobile.status, 403);
      const smBody: any = await rSuperMobile.json();
      assert.strictEqual(smBody.code, "SUPER_ADMIN_MOBILE_ACCESS_DENIED");

      const rSuperWeb = await fetch(`${base}/api/v1/common/bootstrap?platform=web&currentVersion=2.0.6`, {
        headers: { Authorization: `Bearer ${superToken}` },
      });
      assert.strictEqual(rSuperWeb.status, 200);
      return `emp-bootstrap=200 (sub=${empBody.data.subscription.lifecycle}, modules=${empBody.data.coreModules.length}), super-ios=403, super-web=200`;
    });

    // 5. Bug Report Submission, Sensitive Token Scrubbing & User/Tenant Isolation
    await runCase("CF-05", "Bug report scrubs sensitive tokens, returns BUG reference ID, and isolates users", async () => {
      const rCreate = await fetch(`${base}/api/v1/common/bug-reports`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${empToken}`,
        },
        body: JSON.stringify({
          title: "QA Attendance crash test",
          description: "Token leak check Bearer eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyIjoiMSJ9.sig password=SuperSecret123 on punch screen.",
          category: "attendance",
          severity: "high",
          diagnostics: {
            deviceModel: "Pixel 8 QA",
            appVersion: "2.0.6",
            platform: "android",
            osVersion: "Android 15",
            networkStatus: "online",
            screenRoute: "/(tabs)/attendance",
          },
        }),
      });
      assert.strictEqual(rCreate.status, 201);
      const created: any = await rCreate.json();
      assert(/^BUG-\d{8}-[A-F0-9]{6}$/.test(created.data?.referenceId || ""), "Invalid reference ID format");
      createdBugKeys.push(`bug_report_${created.data.id}`);

      // Verify scrubbing in stored DB record
      const storedRow = await prisma.setting.findFirst({ where: { key: `bug_report_${created.data.id}` } });
      const storedVal = JSON.stringify(storedRow?.valueJson || {});
      assert(!storedVal.includes("SuperSecret123"), "Password was NOT scrubbed!");
      assert(!storedVal.includes("eyJhbGciOiJIUzI1NiJ9"), "JWT was NOT scrubbed!");
      assert(storedVal.includes("[REDACTED]"), "Expected [REDACTED] marker");

      // Verify another user cannot see empRole's bug report
      if (otherToken) {
        const rOther = await fetch(`${base}/api/v1/common/bug-reports`, {
          headers: { Authorization: `Bearer ${otherToken}` },
        });
        const otherBody: any = await rOther.json();
        const leaked = (otherBody.data?.reports || []).some((r: any) => r.id === created.data.id);
        assert(!leaked, "Cross-user/tenant bug report leakage detected!");
      }
      return `ref=${created.data.referenceId}, tokens/passwords scrubbed, isolation verified`;
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (createdBugKeys.length > 0) {
      await prisma.setting.deleteMany({ where: { key: { in: createdBugKeys } } }).catch(() => {});
    }
    if (createdSessionIds.length > 0) {
      await prisma.deviceSession.deleteMany({ where: { id: { in: createdSessionIds } } }).catch(() => {});
    }
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\n=== SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===`);
  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

main().catch(async (err) => {
  console.error("Fatal error:", err);
  await prisma.$disconnect();
  process.exit(1);
});
