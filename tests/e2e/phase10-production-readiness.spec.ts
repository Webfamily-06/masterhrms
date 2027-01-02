import { test, expect } from "playwright/test";

const API_BASE = process.env.E2E_API_BASE || "http://127.0.0.1:4000";

test.describe("Phase 10 — Read-Only Security, CORS & Reliability Verification", () => {
  test("Backend /api/health returns 200 with hardening headers and no X-Powered-By", async ({
    request,
  }) => {
    const res = await request.get(`${API_BASE}/api/health`);
    expect(res.status()).toBe(200);
    const headers = res.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("default-src 'none'");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-request-id"]).toBeTruthy();
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("Disallowed Origin receives HTTP 403 CORS_DISALLOWED", async ({ request }) => {
    const res = await request.get(`${API_BASE}/api/health`, {
      headers: { Origin: "https://untrusted-audit-origin.example" },
    });
    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("CORS_DISALLOWED");
  });

  test("Unauthenticated /api/v1/auth/me fails closed with HTTP 401", async ({ request }) => {
    const res = await request.get(`${API_BASE}/api/v1/auth/me`);
    expect(res.status()).toBe(401);
  });

  test("OfflineBanner renders accessible status region with 44px controls and recovers online", async ({
    page,
    context,
  }) => {
    await page.goto("/login", { waitUntil: "load" });
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));

    const banner = page.getByRole("status").filter({ hasText: /Offline Mode Active/i });
    await expect(banner).toBeVisible({ timeout: 5000 });

    const retryBtn = banner.getByRole("button", { name: /Retry/i });
    const dismissBtn = banner.getByRole("button", { name: /Dismiss offline banner/i });
    await expect(retryBtn).toBeVisible();
    await expect(dismissBtn).toBeVisible();

    const retryBox = await retryBtn.boundingBox();
    const dismissBox = await dismissBtn.boundingBox();
    expect(retryBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(dismissBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(dismissBox?.width ?? 0).toBeGreaterThanOrEqual(44);

    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(banner).toBeHidden({ timeout: 5000 });
  });
});
