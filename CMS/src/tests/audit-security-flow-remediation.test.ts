import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const cmsRoot = path.resolve(import.meta.dirname, "../..");

test("CMS html-sanitizer escapes HTML and blocks dangerous href/media protocols", async () => {
  const { escapeHtml, sanitizeSafeHref, sanitizeSafeMediaUrl, sanitizeHtml } = await import(
    "../lib/html-sanitizer.ts"
  );

  assert.equal(escapeHtml(`<script>"x"&'y'</script>`), "&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;");
  assert.equal(sanitizeSafeHref("javascript:alert(1)"), "#");
  assert.equal(sanitizeSafeHref("  jAvAsCrIpT:alert(1)"), "#");
  assert.equal(sanitizeSafeHref("vbscript:msgbox(1)"), "#");
  assert.equal(sanitizeSafeHref("//evil.example/phish"), "#");
  assert.equal(sanitizeSafeHref("https://masterhrms.com/docs"), "https://masterhrms.com/docs");
  assert.equal(sanitizeSafeHref("/hr/employees/123"), "/hr/employees/123");
  assert.equal(sanitizeSafeHref("/hr/employees/123", false), "#");
  assert.equal(sanitizeSafeMediaUrl("data:text/html,<script>alert(1)</script>"), "#");
  assert.equal(sanitizeSafeMediaUrl("blob:https://app.masterhrms.com/abc"), "blob:https://app.masterhrms.com/abc");

  const dirty = `<p onclick="alert(1)">Hello</p><scr<script>ipt>alert(2)</scr</script>ipt><a href="javascript:alert(3)">Bad</a>`;
  const clean = sanitizeHtml(dirty);
  assert.ok(!clean.toLowerCase().includes("<script"));
  assert.ok(!clean.toLowerCase().includes("onclick"));
  assert.ok(!clean.toLowerCase().includes("javascript:"));
  assert.ok(clean.includes("Hello"));
});

test("CMS OAuth callback origin resolver rejects spoofed X-Forwarded-Host headers", async () => {
  const { resolveSafePublicOrigin } = await import("../lib/oauth-origin.ts");
  const prevEnv = process.env.NODE_ENV;
  try {
    (process.env as any).NODE_ENV = "production";
    const fakeReq: any = {
      headers: new Headers({
        "x-forwarded-host": "evil.attacker.com",
        "x-forwarded-proto": "https",
      }),
      nextUrl: { origin: "https://app.masterhrms.com" },
    };
    assert.equal(resolveSafePublicOrigin(fakeReq), "https://app.masterhrms.com");

    const validTenantReq: any = {
      headers: new Headers({
        "x-forwarded-host": "acme.masterhrms.com",
        "x-forwarded-proto": "http",
      }),
      nextUrl: { origin: "https://app.masterhrms.com" },
    };
    assert.equal(resolveSafePublicOrigin(validTenantReq), "https://acme.masterhrms.com");
  } finally {
    (process.env as any).NODE_ENV = prevEnv;
  }
});

test("CMS security & flow static guards remain enforced across critical files", () => {
  const nextConfig = fs.readFileSync(path.join(cmsRoot, "next.config.ts"), "utf8");
  assert.ok(!nextConfig.includes("Content-Security-Policy-Report-Only"));
  assert.ok(nextConfig.includes("'Content-Security-Policy'"));

  const firebaseLib = fs.readFileSync(path.join(cmsRoot, "src/lib/firebase.ts"), "utf8");
  assert.ok(!firebaseLib.includes("new Function("));

  const superSettings = fs.readFileSync(path.join(cmsRoot, "src/app/super/settings/page.tsx"), "utf8");
  assert.ok(!superSettings.includes("NEXT_PUBLIC_PUSHER_SECRET"));
  assert.ok(!superSettings.includes("VITE_PUSHER_SECRET"));

  const emailFrame = fs.readFileSync(path.join(cmsRoot, "src/components/email/email-html-frame.tsx"), "utf8");
  assert.ok(!emailFrame.includes("allow-same-origin"));

  const crmDashboard = fs.readFileSync(path.join(cmsRoot, "src/app/(workspace)/crm-dashboard/page.tsx"), "utf8");
  assert.ok(!crmDashboard.includes("Role access bypass"));
  assert.ok(crmDashboard.includes('canAccessModule("crm")'));

  const salesDashboard = fs.readFileSync(path.join(cmsRoot, "src/app/(workspace)/sales-dashboard/page.tsx"), "utf8");
  assert.ok(!salesDashboard.includes("Role access bypass"));
  assert.ok(salesDashboard.includes('canAccessModule("sales")'));

  const portalPage = fs.readFileSync(path.join(cmsRoot, "src/app/portal/page.tsx"), "utf8");
  assert.ok(!portalPage.includes("Apex Enterprise Client"));
  assert.ok(!portalPage.includes("Fallback realistic demo statement"));

  const cronPage = fs.readFileSync(path.join(cmsRoot, "src/app/(workspace)/cronjob/page.tsx"), "utf8");
  assert.ok(cronPage.includes("const canOperateScheduler = isSuperAdmin;"));

  assert.ok(
    fs.existsSync(path.join(cmsRoot, "src/app/oauth/callback/[provider]/page.tsx")),
    "OAuth PKCE callback App Router page must exist"
  );

  const settingsShell = fs.readFileSync(path.join(cmsRoot, "src/components/settings/shared-settings-shell.tsx"), "utf8");
  assert.ok(settingsShell.includes("/api/auth/oauth/google/callback"));
  assert.ok(settingsShell.includes("/api/auth/oauth/github/callback"));
  assert.ok(settingsShell.includes("/api/auth/oauth/microsoft/callback"));
});
