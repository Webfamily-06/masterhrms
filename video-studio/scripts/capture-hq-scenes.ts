/**
 * MasterHRMS HQ 2x Retina Asset Capture (ZERO Blur · ZERO Loading Spinners · ZERO Super Admin)
 *
 * Captures BOTH:
 *  1. Desktop 2x Retina (1440x810 @ 2x DPR = 2880x1620 PNGs) for Model 1: YouTube 16:9 @ 60fps
 *  2. Native Mobile 2x Retina (390x844 iPhone 15 Pro @ 2x DPR = 780x1688 PNGs, including tall
 *     full-page scrolls!) for Model 2: Instagram Reels / Shorts 9:16 @ 60fps
 *
 * All data is 100% synthetic demo data (ApexNova Tech Pvt Ltd) — NO blurring applied.
 * Hard route guard still enforces ZERO /super* or /super06 exposure.
 */
import { chromium, Page } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { assertNoSuperAdminUrl } from "./blur-selectors";

const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3000";
const OWNER_EMAIL = "owner@apexnova-demo.test";
const OWNER_PASS = process.env.TUTORIAL_DEMO_PASSWORD || "DemoPass#2026";

const OUT_DIR = path.resolve(
  process.cwd(),
  "video-studio",
  "remotion-studio",
  "public",
  "episodes",
  "s1-e1-v2",
  "shots"
);

// Clean studio CSS: hides Next.js dev indicator + scrollbars ONLY (ZERO credential blur!)
const CLEAN_STUDIO_CSS = `
nextjs-portal,
#__next-build-indicator,
[data-nextjs-toast],
[data-nextjs-dialog-overlay],
[data-testid="demo-credentials-box"] {
  display: none !important;
}
::-webkit-scrollbar {
  display: none !important;
}
* {
  scrollbar-width: none !important;
}
`;

function resetCompanyFresh() {
  execFileSync(
    process.execPath,
    [
      path.resolve(process.cwd(), "video-studio", "scripts", "seed-tutorial-tenant.mjs"),
      "--recreate",
      "--reset-onboarding",
    ],
    { stdio: "inherit" }
  );
}

async function prepCleanPage(page: Page) {
  await page.addStyleTag({ content: CLEAN_STUDIO_CSS }).catch(() => {});
  await page.evaluate(() => {
    document.querySelectorAll("nextjs-portal").forEach((el) => el.remove());
  });
}

async function waitSettled(page: Page, ms = 750) {
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  await prepCleanPage(page);
  await page.waitForTimeout(ms);
}

async function runFlowAndCapture(mode: "desktop" | "mobile") {
  console.log(`\n=== Resetting ApexNova fresh for ${mode.toUpperCase()} 2x Retina capture ===`);
  resetCompanyFresh();

  const isMobile = mode === "mobile";
  const viewport = isMobile ? { width: 390, height: 844 } : { width: 1440, height: 810 };

  const browser = await chromium.launch({
    headless: true,
    args: ["--font-render-hinting=none", "--force-color-profile=srgb"],
  });

  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    isMobile,
    hasTouch: isMobile,
    colorScheme: "light",
    reducedMotion: "no-preference",
  });

  await context.addInitScript((css) => {
    const inject = () => {
      if (document.getElementById("mh-clean-studio-css")) return;
      const s = document.createElement("style");
      s.id = "mh-clean-studio-css";
      s.textContent = css;
      (document.head || document.documentElement).appendChild(s);
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", inject);
    } else {
      inject();
    }
    new MutationObserver(inject).observe(document.documentElement, { childList: true, subtree: true });
  }, CLEAN_STUDIO_CSS);

  const page = await context.newPage();
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) assertNoSuperAdminUrl(f.url());
  });

  const snap = async (name: string, fullPage = false) => {
    await prepCleanPage(page);
    const outPath = path.join(OUT_DIR, `${mode}_${name}.png`);
    await page.screenshot({ path: outPath, fullPage });
    console.log(`Captured ${mode}_${name}.png${fullPage ? " (fullPage)" : ""}`);
  };

  try {
    // 1. Login Page (Clean Demo Credentials — NO Blur!)
    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    await waitSettled(page, 900);
    await page.locator('input[type="email"][placeholder="you@example.com"]').first().fill(OWNER_EMAIL);
    await page.locator('input[autocomplete="current-password"]').first().fill(OWNER_PASS);
    await page.waitForTimeout(300);
    await snap("01_login");

    await page.getByRole("button", { name: /^Sign In$/i }).first().click();

    // 2. Stage 1: Personal Profile
    await page.waitForURL(/\/onboarding\/personal-profile/, { timeout: 30_000 });
    await page.locator('[data-testid="onboarding-personal-profile-page"]').waitFor({ state: "visible", timeout: 20_000 });
    await waitSettled(page, 800);

    await page.locator("#pp-full-name").fill("Vikram Menon");
    await page.locator("#pp-phone").fill("+91 98401 55210");
    await page.getByRole("button", { name: "Founder & CEO" }).click();
    await page.waitForTimeout(450);
    await snap("02_personal", isMobile);
    if (isMobile) await snap("02_personal_view", false);

    await page.locator('[data-testid="personal-profile-continue-btn"]').click();

    // 3. Stage 2: Company Profile (Top Brand + Locale/Working Days)
    await page.waitForURL(/\/onboarding\/company-profile/, { timeout: 25_000 });
    await page.locator('[data-testid="onboarding-company-profile-page"]').waitFor({ state: "visible", timeout: 20_000 });
    await waitSettled(page, 800);

    await page.locator("#cp-company-name").fill("ApexNova Tech Pvt Ltd");
    await page.locator("#cp-website").fill("https://apexnova.example.com");
    await page.locator("#cp-phone").fill("+91 80 4123 9000");
    await page.locator("#cp-email").fill("hello@apexnova-demo.test");
    await page.locator("#cp-addr1").fill("Outer Ring Road, Bellandur Tech Park");
    await page.locator("#cp-state").fill("Karnataka");
    await page.locator("#cp-city").fill("Bengaluru");
    await page.locator("#cp-pincode").fill("560103");
    await page.waitForTimeout(400);

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(350);
    await snap("03_company_top", false);

    if (isMobile) {
      // Scroll smoothly to Locale & Working Days section on Mobile
      await page.locator('[data-testid="company-regional-locale-section"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await snap("04_company_locale", false);
      // Capture full tall Company Profile for silky 60fps scroll animation!
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(250);
      await snap("03_company_full", true);
    } else {
      await page.locator('[data-testid="company-regional-locale-section"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(450);
      await snap("04_company_locale", false);
    }

    await page.locator('[data-testid="company-profile-continue-btn"]').click();

    // 4. Stage 3: Live Server Initialization (0% -> 100% + Lottie Tick!)
    await page.waitForURL(/\/onboarding\/initializing/, { timeout: 25_000 });
    await page.locator('[data-testid="onboarding-initializing-page"]').waitFor({ state: "visible", timeout: 20_000 });
    await prepCleanPage(page);
    await page.waitForTimeout(650);
    await snap("05_init_running", false);

    const continueBtn = page.locator('[data-testid="continue-to-masterhrms-btn"]');
    await continueBtn.waitFor({ state: "visible", timeout: 45_000 });
    await waitSettled(page, 950); // Let Lottie tick finish drawing!
    await snap("06_init_complete", false);

    await continueBtn.click();

    // 5. Stage 4: Welcome Launchpad
    await page.waitForURL(/\/onboarding\/welcome/, { timeout: 25_000 });
    await page.locator('[data-testid="onboarding-welcome-page"]').waitFor({ state: "visible", timeout: 20_000 });
    await waitSettled(page, 850);
    await snap("07_welcome", false);
    if (isMobile) await snap("07_welcome_full", true);

    await page.locator('[data-testid="welcome-start-tour-btn"]').click();

    // 6. Stage 5: Guided Product Tour on Live Tenant Dashboard
    await page.waitForURL(/\/tenant\/dashboard/, { timeout: 30_000 });
    await page.locator('[data-testid="guided-product-tour"]').waitFor({ state: "visible", timeout: 20_000 });
    await waitSettled(page, 850);
    await snap("08_tour_step1", false);

    // Advance to Step 2 (Dynamic Role Switcher)
    const nextBtn = page.locator('[data-testid="tour-next-btn"]');
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click();
      await page.waitForTimeout(550);
      await snap("09_tour_step2", false);
    }

    // Advance to Step 5 (Attendance Tracking)
    for (let k = 0; k < 3; k++) {
      if (await nextBtn.isVisible().catch(() => false)) {
        await nextBtn.click();
        await page.waitForTimeout(350);
      }
    }
    await page.waitForTimeout(450);
    await snap("10_tour_step5", false);

    // Finish or skip tour to reveal clean Live Tenant Dashboard
    const finishBtn = page.locator('[data-testid="tour-finish-btn"]');
    const skipBtn = page.locator('[data-testid="tour-skip-btn"]');
    if (await finishBtn.isVisible().catch(() => false)) {
      await finishBtn.click();
    } else if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
    }
    await waitSettled(page, 1000);
    await snap("11_dashboard", false);
    if (isMobile) await snap("11_dashboard_full", true);
  } finally {
    await context.close();
    await browser.close();
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  await runFlowAndCapture("desktop");
  await runFlowAndCapture("mobile");

  const files = fs.readdirSync(OUT_DIR).sort();
  console.log(`\n=== CAPTURED ${files.length} CRISP 2x RETINA SHOTS (ZERO BLUR, ZERO SUPER ADMIN) ===`);
  console.log(files.join("\n"));
}

main().catch((err) => {
  console.error("HQ Capture failed:", err);
  process.exit(1);
});
