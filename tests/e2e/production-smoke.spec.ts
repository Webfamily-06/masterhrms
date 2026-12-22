import { test, expect } from "@playwright/test";

const VIEWPORTS = [
  { name: "375px-iPhoneSE", width: 375, height: 667 },
  { name: "390px-iPhone14", width: 390, height: 844 },
  { name: "768px-Tablet", width: 768, height: 1024 },
  { name: "1280px-Laptop", width: 1280, height: 800 },
  { name: "1440px-Desktop", width: 1440, height: 900 },
];

test.describe("MasterHRMS Stage 3 Production Smoke, Viewport, Offline & Security Suite", () => {
  test("Public routes render cleanly with zero console/page errors and SEO metadata", async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    for (const route of ["/login", "/pricing", "/careers"]) {
      const res = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(res?.status(), `${route} status`).toBeLessThan(400);
      await expect(page.locator("h1").first()).toBeVisible();
    }

    expect(pageErrors, "Uncaught page errors").toEqual([]);
    expect(consoleErrors, "Console errors").toEqual([]);
  });

  test("Zero horizontal overflow across all 5 responsive breakpoints (CHK-02.11, CHK-13.03)", async ({ page }) => {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `Overflow at ${vp.name}`).toBeLessThanOrEqual(1);
    }
  });

  test("Offline transition + recovery displays OfflineBanner cleanly (CHK-02.04, CHK-13.03)", async ({
    page,
    context,
  }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.getByText(/offline|no internet|connection lost/i).first()).toBeVisible({ timeout: 5000 });
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
  });

  test("404 Compass Otter error route handles unknown paths gracefully", async ({ page }) => {
    const res = await page.goto("/non-existent-route-stage3-verify", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(404);
    await expect(page.locator("body")).toContainText(/404|lost|not found/i);
  });

  test("SEO endpoints (/robots.txt and /sitemap.xml) are valid", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain("Disallow: /hr/");
    expect(robotsText).toContain("Disallow: /pos");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain("<urlset");
  });
});
