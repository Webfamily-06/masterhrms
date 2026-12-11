/**
 * MasterHRMS Global Notification & Communication Center
 * Automated Functional, Security & Multi-Tenant Isolation Verification Suite
 */
import "dotenv/config";
import assert from "assert";
import express from "express";
import type { AddressInfo } from "net";
import { rawPrisma as prisma } from "../src/prisma";
import { generateToken } from "../src/lib/jwt";
import { getPlatformMaintenanceConfig } from "../src/middleware/maintenance";
import {
  superGlobalNotificationsRouter,
  platformGlobalNotificationsRouter,
} from "../src/routes/global-notifications.routes";
import {
  renderSafeTemplate,
  sanitizePlainText,
  sanitizeSafeUrl,
} from "../src/services/global-notifications/template-renderer.service";
import { AudienceResolverService } from "../src/services/global-notifications/audience-resolver.service";
import { GlobalNotificationQueueService } from "../src/services/global-notifications/global-notification-queue.service";
import { GlobalNotificationService } from "../src/services/global-notifications/global-notification.service";

const API_BASE = "http://127.0.0.1:4000";
const createdNotificationIds: string[] = [];
const createdTemplateIds: string[] = [];
const createdSessionIds: string[] = [];

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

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
  console.log("=== MasterHRMS Global Notification Center — E2E & Security Verification ===\n");

  // Discover real seeded users from DB for authentic multi-role & multi-tenant tests
  const superRole = await prisma.userRole.findFirst({
    where: { role: "super_admin" },
    include: { user: true },
  });
  const tenantRoles = await prisma.userRole.findMany({
    where: { tenantId: { not: null }, role: { not: "super_admin" } },
    include: { user: true, tenant: true },
    take: 50,
  });

  const empRole = tenantRoles.find((r) => String(r.role) === "employee") || tenantRoles[0];
  const hrRole =
    tenantRoles.find((r) => String(r.role) === "hr" && r.tenantId === empRole?.tenantId) ||
    tenantRoles.find((r) => String(r.role) === "hr");
  const otherTenantRole = tenantRoles.find((r) => r.tenantId && empRole?.tenantId && r.tenantId !== empRole.tenantId);

  assert(superRole?.user, "Seeded super_admin user required in DB");
  assert(empRole?.user && empRole.tenantId, "Seeded employee user with tenantId required in DB");

  const makeSessionToken = async (
    userId: string,
    email: string,
    roles: string[],
    tenantId?: string | null
  ) => {
    const sess = await prisma.deviceSession.create({
      data: {
        userId,
        tenantId: tenantId || null,
        deviceName: "E2E QA Runner",
        deviceType: "desktop",
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    createdSessionIds.push(sess.id);
    return generateToken({
      userId,
      email,
      roles,
      tenantId: tenantId || undefined,
      sessionId: sess.id,
    });
  };

  const superToken = await makeSessionToken(
    superRole.userId,
    superRole.user.email,
    ["super_admin"],
    superRole.tenantId
  );
  const empToken = await makeSessionToken(
    empRole.userId,
    empRole.user.email,
    [String(empRole.role)],
    empRole.tenantId
  );
  const hrToken = hrRole
    ? await makeSessionToken(hrRole.userId, hrRole.user.email, [String(hrRole.role)], hrRole.tenantId)
    : null;

  // ── 1. TEMPLATE XSS & URL SANITIZATION ──
  await runCase("SEC-01", "Template renderer strips XSS & javascript: URLs and substitutes whitelisted tokens", async () => {
    const rendered = renderSafeTemplate(
      "Hello {{employee_name}} at {{tenant_name}}! <script>alert(1)</script><b>Safe</b> {{unknown_var}}",
      { employee_name: "Alex <img src=x onerror=alert(1)>", tenant_name: "MasterHRMS" }
    );
    assert(!rendered.includes("<script>"), "Script tag leaked");
    assert(!rendered.includes("onerror"), "HTML attribute leaked");
    assert(rendered.includes("Alex"), "Expected employee_name substituted");
    assert(rendered.includes("MasterHRMS"), "Expected tenant_name substituted");
    assert(rendered.includes("{{unknown_var}}"), "Unknown placeholders should remain inert literal text");
    assert.strictEqual(sanitizeSafeUrl("javascript:alert(1)"), null, "javascript: URL must be blocked");
    assert.strictEqual(sanitizeSafeUrl("//evil.com/x"), null, "protocol-relative URL must be blocked");
    assert.strictEqual(sanitizeSafeUrl("/me/notifications"), "/me/notifications");
    assert.strictEqual(sanitizePlainText("<svg onload=alert(1)>Clean"), "Clean");
    return "XSS/script/javascript: stripped; safe placeholders verified";
  });

  // ── 2. RBAC AUTHORIZATION (HTTP LAYER) ──
  await runCase("SEC-02", "Unauthenticated, Employee, and HR users blocked from /api/v1/super/notifications; live port 4000 mounted", async () => {
    // 1. Verify live port 4000 has routes mounted and rejects unauthenticated requests with 401
    const rLiveUnauth = await fetch(`${API_BASE}/api/v1/super/notifications/overview`);
    assert.strictEqual(rLiveUnauth.status, 401, `Expected 401 on live port 4000, got ${rLiveUnauth.status}`);

    // 2. Spin up ephemeral Express server sharing this process's PQC key ring to test exact RBAC middleware
    const app = express();
    app.use(express.json());
    app.use("/api/v1/super/notifications", superGlobalNotificationsRouter);
    app.use("/api/v1/platform/notifications", platformGlobalNotificationsRouter);

    const server = await new Promise<import("http").Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      const rUnauth = await fetch(`${base}/api/v1/super/notifications/overview`);
      assert.strictEqual(rUnauth.status, 401, `Expected 401 unauth, got ${rUnauth.status}`);

      const rEmp = await fetch(`${base}/api/v1/super/notifications/overview`, {
        headers: { Authorization: `Bearer ${empToken}` },
      });
      assert.strictEqual(rEmp.status, 403, `Expected 403 for employee, got ${rEmp.status}`);

      const rEmpPopups = await fetch(`${base}/api/v1/platform/notifications/popups/active`, {
        headers: { Authorization: `Bearer ${empToken}` },
      });
      assert.strictEqual(rEmpPopups.status, 200, `Expected 200 for employee active popups, got ${rEmpPopups.status}`);

      if (hrToken) {
        const rHr = await fetch(`${base}/api/v1/super/notifications/overview`, {
          headers: { Authorization: `Bearer ${hrToken}` },
        });
        assert.strictEqual(rHr.status, 403, `Expected 403 for HR, got ${rHr.status}`);
      }

      const rSuper = await fetch(`${base}/api/v1/super/notifications/overview`, {
        headers: { Authorization: `Bearer ${superToken}` },
      });
      assert.strictEqual(rSuper.status, 200, `Expected 200 for super_admin, got ${rSuper.status}`);
      const body: any = await rSuper.json();
      assert(body.success && body.data?.kpis && body.data?.channelHealth, "Overview KPIs & channelHealth missing");
      return `live:4000=401, unauth=401, emp/HR=403, emp-popups=200, super=200 (FCM=${body.data.channelHealth.mobilePush.fcmConfigured})`;
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  // ── 3. AUDIENCE RESOLVER & TENANT BOUNDARY ──
  await runCase("FUNC-01", "Server audience resolver honors tenant, role, and individual scopes without super_admin leakage", async () => {
    const allPreview = await AudienceResolverService.previewAudience({ mode: "global_all_tenants" });
    const hrPreview = await AudienceResolverService.previewAudience({ mode: "global_all_hr" });
    const singleTenant = await AudienceResolverService.resolveRecipients({
      mode: "tenant_selected",
      tenantIds: [empRole.tenantId!],
    });
    assert(singleTenant.every((r) => r.tenantId === empRole.tenantId), "Cross-tenant leak detected in tenant_selected");
    assert(singleTenant.every((r) => !r.roles.includes("super_admin")), "Super admin leaked into tenant recipients");

    const enforcedCross = await AudienceResolverService.resolveRecipients(
      { mode: "global_all_tenants" },
      { enforcedTenantId: empRole.tenantId! }
    );
    assert(enforcedCross.every((r) => r.tenantId === empRole.tenantId), "Enforced tenant boundary bypassed");
    return `global=${allPreview.userCount} users/${allPreview.tenantCount} tenants, hr=${hrPreview.userCount}, tenantScoped=${singleTenant.length}`;
  });

  // ── 4. CAMPAIGN CREATION, ASYNC FAN-OUT & IDEMPOTENCY ──
  let testNotifId = "";
  await runCase("FUNC-02", "Create notification + idempotent fan-out creates zero duplicates on re-run", async () => {
    const created = await GlobalNotificationService.createNotification(
      {
        title: "E2E QA Mandatory Security Advisory",
        shortDescription: "Verify 2FA & active devices.",
        message: "Hello {{employee_name}} at {{tenant_name}}, please acknowledge this E2E verification notice.",
        category: "security_alerts",
        priority: "critical",
        imageUrl: "/uploads/platform/broadcasts/test-banner.png",
        actionLabel: "Open Notifications",
        actionUrl: "/me/notifications",
        audience: { mode: "individual", tenantIds: [empRole.tenantId!], userIds: [empRole.userId] },
        channels: { inApp: true, mobilePush: true, inAppPopup: true, webPush: false, email: false },
        displayConfig: {
          showInNotificationCenter: true,
          showAsPopup: true,
          showAsPush: true,
          showOnDashboard: true,
          showOnLogin: true,
          pinAnnouncement: true,
          allowDismiss: false,
          requireAcknowledgement: true,
          popupFrequency: "every_login_until_acknowledged",
          popupType: "critical_emergency",
        },
        publishMode: "draft",
      },
      { userId: superRole.userId, email: superRole.user.email }
    );
    testNotifId = created.notification.id;
    createdNotificationIds.push(testNotifId);

    // Run fan-out twice to prove strict idempotency
    const run1 = await GlobalNotificationQueueService.processNotificationFanOut(testNotifId);
    const run2 = await GlobalNotificationQueueService.processNotificationFanOut(testNotifId);
    assert.strictEqual(run1.targetUserCount, 1, `Expected 1 recipient, got ${run1.targetUserCount}`);
    const recCount = await prisma.globalNotificationRecipient.count({ where: { notificationId: testNotifId } });
    const delCount = await prisma.globalNotificationDelivery.count({ where: { notificationId: testNotifId } });
    assert.strictEqual(recCount, 1, `Duplicate recipients created: ${recCount}`);
    assert.strictEqual(delCount, 3, `Expected 3 channel deliveries (in_app, in_app_popup, mobile_push), got ${delCount}`);
    return `recipient=1, deliveries=${delCount}, idempotent re-run delivered=${run2.delivered}`;
  });

  // ── 5. POPUP QUEUE, MANDATORY ACKNOWLEDGEMENT & CROSS-TENANT IDOR GUARD ──
  await runCase("SEC-03", "Popup queue enforces mandatory acknowledgement and blocks cross-tenant IDOR access", async () => {
    const activeBefore = await GlobalNotificationService.getActivePopupsForUser(empRole.userId, empRole.tenantId!);
    assert(activeBefore.popups.some((p) => p.id === testNotifId), "Expected popup to be active for target employee");

    // Cross-tenant IDOR check: another tenant user MUST NOT see this notification detail
    if (otherTenantRole?.tenantId) {
      const leaked = await GlobalNotificationService.getRecipientNotificationDetail(
        testNotifId,
        otherTenantRole.userId,
        otherTenantRole.tenantId
      );
      assert.strictEqual(leaked, null, "IDOR VIOLATION: Cross-tenant user read another tenant's notification!");
    }

    // Attempting to dismiss when requireAcknowledgement=true & allowDismiss=false MUST fail
    let dismissBlocked = false;
    try {
      await GlobalNotificationService.recordRecipientAction({
        notificationId: testNotifId,
        userId: empRole.userId,
        tenantId: empRole.tenantId!,
        action: "dismiss",
      });
    } catch {
      dismissBlocked = true;
    }
    assert(dismissBlocked, "Dismiss should be blocked until acknowledged");

    // Acknowledge succeeds and removes popup from future active list (no infinite popup loop!)
    await GlobalNotificationService.recordRecipientAction({
      notificationId: testNotifId,
      userId: empRole.userId,
      tenantId: empRole.tenantId!,
      action: "acknowledge",
    });

    const activeAfter = await GlobalNotificationService.getActivePopupsForUser(empRole.userId, empRole.tenantId!);
    assert(!activeAfter.popups.some((p) => p.id === testNotifId), "Acknowledged popup re-appeared (loop bug!)");

    const updatedCampaign = await prisma.globalNotification.findUnique({ where: { id: testNotifId } });
    assert.strictEqual(updatedCampaign?.acknowledgedCount, 1, "Campaign acknowledgedCount not incremented");
    return "IDOR blocked, mandatory ack enforced, popup cleared after ack";
  });

  // ── 6. EXPIRED NOTIFICATION GUARD ──
  await runCase("FUNC-03", "Expired notifications never appear in active popups and report isExpired=true", async () => {
    const past = new Date(Date.now() - 3600_000).toISOString();
    const exp = await GlobalNotificationService.createNotification(
      {
        title: "E2E Expired Notice",
        message: "Already expired test notice.",
        category: "general_announcement",
        priority: "normal",
        audience: { mode: "individual", tenantIds: [empRole.tenantId!], userIds: [empRole.userId] },
        channels: { inApp: true, mobilePush: false, inAppPopup: true, webPush: false, email: false },
        displayConfig: {
          showInNotificationCenter: true,
          showAsPopup: true,
          showAsPush: false,
          showOnDashboard: true,
          showOnLogin: false,
          pinAnnouncement: false,
          allowDismiss: true,
          requireAcknowledgement: false,
          popupFrequency: "until_expiry",
        },
        expiresAt: past,
        publishMode: "draft",
      },
      { userId: superRole.userId, email: superRole.user.email }
    );
    createdNotificationIds.push(exp.notification.id);
    await GlobalNotificationQueueService.processNotificationFanOut(exp.notification.id);

    const active = await GlobalNotificationService.getActivePopupsForUser(empRole.userId, empRole.tenantId!);
    assert(!active.popups.some((p) => p.id === exp.notification.id), "Expired popup leaked into active popups!");
    const detail = await GlobalNotificationService.getRecipientNotificationDetail(
      exp.notification.id,
      empRole.userId,
      empRole.tenantId!
    );
    assert.strictEqual(detail?.isExpired, true, "Expected isExpired=true");
    return "Expired popup suppressed and detail flagged isExpired=true";
  });

  // ── 7. MAINTENANCE ANNOUNCEMENT DECOUPLED FROM SYSTEM LOCKOUT ──
  await runCase("FUNC-04", "Maintenance announcement lifecycle runs independently without activating HTTP 503 lockout", async () => {
    const lockoutBefore = await getPlatformMaintenanceConfig();
    const maint = await GlobalNotificationService.createNotification(
      {
        title: "E2E Scheduled DB Index Upgrade",
        message: "Planned maintenance window.",
        category: "maintenance",
        priority: "high",
        audience: { mode: "individual", tenantIds: [empRole.tenantId!], userIds: [empRole.userId] },
        channels: { inApp: true, mobilePush: false, inAppPopup: false, webPush: false, email: false },
        displayConfig: {
          showInNotificationCenter: true,
          showAsPopup: false,
          showAsPush: false,
          showOnDashboard: true,
          showOnLogin: false,
          pinAnnouncement: true,
          allowDismiss: true,
          requireAcknowledgement: false,
          popupFrequency: "once_per_user",
        },
        maintenance: {
          maintenanceType: "database_maintenance",
          severity: "high",
          affectedApplication: "all",
          affectedModules: ["Payroll", "Reports"],
          instructions: "Save edits early.",
          supportContact: "support@masterhrms.com",
          lifecycleStatus: "scheduled",
          startAt: new Date(Date.now() + 3600_000).toISOString(),
          expectedEndAt: new Date(Date.now() + 7200_000).toISOString(),
        },
        publishMode: "draft",
      },
      { userId: superRole.userId, email: superRole.user.email }
    );
    createdNotificationIds.push(maint.notification.id);

    await GlobalNotificationService.updateMaintenanceLifecycle(maint.notification.id, "maintenance_active");
    const lockoutDuring = await getPlatformMaintenanceConfig();
    assert.strictEqual(
      lockoutDuring.maintenanceMode,
      lockoutBefore.maintenanceMode,
      "Maintenance announcement MUST NOT toggle platform maintenanceMode lockout!"
    );
    await GlobalNotificationService.updateMaintenanceLifecycle(maint.notification.id, "maintenance_completed");
    return "Lifecycle transitioned draft->active->completed with zero impact on lockout mode";
  });

  // ── 8. WISHES OPT-IN ISOLATION & TEMPLATES CRUD & DELIVERY REPORT ──
  await runCase("FUNC-05", "Templates CRUD, Delivery Report & Wishes dry-run execute cleanly", async () => {
    const tpl = await GlobalNotificationService.createTemplate(
      {
        name: "E2E Test Template",
        category: "product_updates",
        title: "Update for {{tenant_name}}",
        message: "New release on {{event_date}}.",
        defaultPriority: "normal",
        language: "en",
      },
      superRole.userId
    );
    createdTemplateIds.push(tpl.id);

    const report = await GlobalNotificationService.getDeliveryReport({ notificationId: testNotifId });
    assert(report.summary.totalRecipients >= 1, "Delivery report missing recipients");
    assert(report.summary.inAppCreated >= 1, "Delivery report missing in-app delivery count");

    const wishesDry = await GlobalNotificationQueueService.processAutomatedWishes({ dryRun: true });
    const health = GlobalNotificationQueueService.getChannelHealth();
    assert(typeof health.mobilePush.fcmConfigured === "boolean", "Channel health missing fcmConfigured");
    return `template=${tpl.id.slice(0, 8)}, reportRows=${report.rows.length}, wishesTenantsOptedIn=${wishesDry.tenantsChecked}, fcm=${health.mobilePush.fcmConfigured}`;
  });

  // ── CLEANUP ──
  for (const id of createdNotificationIds) {
    const recs = await prisma.globalNotificationRecipient.findMany({
      where: { notificationId: id },
      select: { inAppNotificationId: true },
    });
    const inAppIds = recs.map((r) => r.inAppNotificationId).filter(Boolean) as string[];
    if (inAppIds.length > 0) {
      await prisma.notification.deleteMany({ where: { id: { in: inAppIds } } });
    }
    await prisma.globalNotification.delete({ where: { id } }).catch(() => {});
  }
  for (const tid of createdTemplateIds) {
    await prisma.globalNotificationTemplate.delete({ where: { id: tid } }).catch(() => {});
  }
  if (createdSessionIds.length > 0) {
    await prisma.deviceSession.deleteMany({ where: { id: { in: createdSessionIds } } }).catch(() => {});
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`\n=== SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED ===`);
  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

main().catch(async (err) => {
  console.error("Fatal test error:", err);
  await prisma.$disconnect();
  process.exit(1);
});
