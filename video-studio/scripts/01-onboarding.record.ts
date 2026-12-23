/**
 * Pilot Episode S1-E1 (Redesigned Standalone Onboarding + Guided App Tour)
 * Perspective: 100% Tenant Owner ONLY (ZERO Super Admin / Super06 routes!)
 *
 * Full Flow Recorded:
 *   1. /login (Owner credentials blurred live)
 *   2. /onboarding/personal-profile (Personal Profile + Role Preset + Live Preview Card)
 *   3. /onboarding/company-profile (Company Identity, Currency/Date/Time Locale, Working Days,
 *      Contact & Address, Statutory IDs blurred + Sticky Live Preview Card)
 *   4. /onboarding/initializing (Real-Time 6-Task Server Provisioning + Lottie Check + Confetti!)
 *   5. /onboarding/welcome (Personalized Welcome Launchpad + Live Workspace Card -> Start Guided Tour)
 *   6. /tenant/dashboard?tour=1 (Interactive Guided Product Tour spotlighting key workspace modules -> Finish Tour!)
 */
import { StudioRecorder } from "./record-helpers";

async function run() {
  const rec = new StudioRecorder({
    episodeId: "s1-e1-onboarding",
    title: "Onboarding & Guided App Tour",
    perspective: "tenant",
  });

  const ownerEmail = "owner@apexnova-demo.test";
  const ownerPass = process.env.TUTORIAL_DEMO_PASSWORD || "DemoPass#2026";

  await rec.start();

  try {
    // Beat 1: Tenant Sign In (Credentials Blurred Live!)
    rec.markBeat("Tenant Sign In", "Secure workspace login with credentials blurred", 1.04);
    await rec.goto("/login", 1000);

    const emailInput = rec.page.locator('input[type="email"][placeholder="you@example.com"]').first();
    const passInput = rec.page.locator('input[autocomplete="current-password"]').first();
    const signInBtn = rec.page.getByRole("button", { name: /^Sign In$/i }).first();

    await rec.focusFill(emailInput, ownerEmail, {
      zoom: 1.46,
      label: "login-email",
      sensitive: true,
      delayMs: 32,
    });
    await rec.focusFill(passInput, ownerPass, {
      zoom: 1.46,
      label: "login-password",
      sensitive: true,
      delayMs: 34,
    });

    await signInBtn.waitFor({ state: "visible", timeout: 10_000 });
    await rec.focusClick(signInBtn, {
      zoom: 1.42,
      spotlight: true,
      label: "sign-in-submit",
      holdAfterMs: 900,
    });

    // Wait for automatic handoff to standalone /onboarding/personal-profile
    await rec.page.waitForURL(/\/onboarding\/personal-profile/, { timeout: 30_000 });
    await rec.page.locator('[data-testid="onboarding-personal-profile-page"]').waitFor({ state: "visible", timeout: 20_000 });
    rec.resetCamera();
    await rec.hold(1100);

    // Beat 2: Stage 1 — Personal Profile Setup + Live Preview Card
    rec.markBeat("Personal Profile", "Administrator identity & live preview card", 1.04);

    await rec.focusFill(rec.page.locator("#pp-full-name"), "Vikram Menon", {
      zoom: 1.38,
      label: "pp-full-name",
      delayMs: 32,
    });
    await rec.focusFill(rec.page.locator("#pp-phone"), "+91 98401 55210", {
      zoom: 1.38,
      label: "pp-phone",
      sensitive: true,
      delayMs: 28,
    });

    const ceoPreset = rec.page.getByRole("button", { name: "Founder & CEO" });
    await rec.focusClick(ceoPreset, {
      zoom: 1.36,
      spotlight: true,
      label: "role-preset-ceo",
      holdAfterMs: 700,
    });

    // Pull back briefly to showcase the Live Preview Card updating on the right
    rec.resetCamera();
    await rec.hold(900);

    const ppContinue = rec.page.locator('[data-testid="personal-profile-continue-btn"]');
    await rec.focusClick(ppContinue, {
      zoom: 1.4,
      spotlight: true,
      label: "pp-continue",
      holdAfterMs: 800,
    });

    // Beat 3: Stage 2 — Company Profile, Regional Locale & Working Days
    await rec.page.waitForURL(/\/onboarding\/company-profile/, { timeout: 20_000 });
    await rec.page.locator('[data-testid="onboarding-company-profile-page"]').waitFor({ state: "visible", timeout: 20_000 });
    rec.resetCamera();
    rec.markBeat("Company Profile", "Brand identity, currency, locale & working days", 1.03);
    await rec.hold(950);

    await rec.focusFill(rec.page.locator("#cp-company-name"), "ApexNova Tech Pvt Ltd", {
      zoom: 1.36,
      label: "cp-company-name",
      delayMs: 28,
    });
    await rec.focusFill(rec.page.locator("#cp-website"), "https://apexnova.example.com", {
      zoom: 1.34,
      label: "cp-website",
      delayMs: 24,
    });

    // Scroll to Regional, Currency & Date/Time section
    rec.resetCamera();
    await rec.smoothScroll(480, 14, 30);
    await rec.hold(650);

    const time24Btn = rec.page.locator('[data-testid="time-format-24h"]');
    await rec.focusClick(time24Btn, { zoom: 1.38, spotlight: true, label: "time-24h", holdAfterMs: 450 });
    const time12Btn = rec.page.locator('[data-testid="time-format-12h"]');
    await rec.focusClick(time12Btn, { zoom: 1.38, spotlight: true, label: "time-12h", holdAfterMs: 600 });

    // Scroll to Working Days & Legal Entity
    rec.resetCamera();
    await rec.smoothScroll(460, 14, 30);
    await rec.hold(550);

    const workingDaysStrip = rec.page.locator('[data-testid="working-days-selector"]');
    await rec.smoothMoveTo(workingDaysStrip, { zoom: 1.36, spotlight: false, label: "working-days" });
    await rec.hold(700);

    // Scroll to Contact & Address
    rec.resetCamera();
    await rec.smoothScroll(540, 14, 30);
    await rec.hold(400);

    await rec.focusFill(rec.page.locator("#cp-phone"), "+91 80 4123 9000", {
      zoom: 1.38,
      label: "cp-phone",
      sensitive: true,
      delayMs: 22,
    });
    await rec.focusFill(rec.page.locator("#cp-email"), "hello@apexnova-demo.test", {
      zoom: 1.38,
      label: "cp-email",
      sensitive: true,
      delayMs: 22,
    });
    await rec.focusFill(rec.page.locator("#cp-addr1"), "Outer Ring Road, Bellandur Tech Park", {
      zoom: 1.36,
      label: "cp-addr1",
      delayMs: 20,
    });
    await rec.focusFill(rec.page.locator("#cp-state"), "Karnataka", {
      zoom: 1.36,
      label: "cp-state",
      delayMs: 22,
    });
    await rec.focusFill(rec.page.locator("#cp-city"), "Bengaluru", {
      zoom: 1.36,
      label: "cp-city",
      delayMs: 22,
    });
    await rec.focusFill(rec.page.locator("#cp-pincode"), "560103", {
      zoom: 1.36,
      label: "cp-pincode",
      delayMs: 24,
    });

    // Submit Company Profile -> Live Initialization
    rec.resetCamera();
    const cpContinue = rec.page.locator('[data-testid="company-profile-continue-btn"]');
    await rec.focusClick(cpContinue, {
      zoom: 1.42,
      spotlight: true,
      label: "cp-continue",
      holdAfterMs: 700,
    });

    // Beat 4: Stage 3 — Real-Time Workspace Initialization (6 Live Tasks + Confetti!)
    await rec.page.waitForURL(/\/onboarding\/initializing/, { timeout: 25_000 });
    await rec.page.locator('[data-testid="onboarding-initializing-page"]').waitFor({ state: "visible", timeout: 20_000 });
    rec.resetCamera();
    rec.markBeat("Live Provisioning", "Real-time workspace, RBAC & module initialization", 1.06);

    // Wait for real backend initialization to finish and reveal Continue button
    const continueToAppBtn = rec.page.locator('[data-testid="continue-to-masterhrms-btn"]');
    await continueToAppBtn.waitFor({ state: "visible", timeout: 45_000 });
    rec.markSuccess("Workspace Initialized!");
    await rec.hold(1800); // Let viewer enjoy Lottie tick + confetti celebration

    await rec.focusClick(continueToAppBtn, {
      zoom: 1.42,
      spotlight: true,
      label: "continue-to-welcome",
      holdAfterMs: 800,
    });

    // Beat 5: Stage 4 — Welcome Launchpad -> Start Guided Tour
    await rec.page.waitForURL(/\/onboarding\/welcome/, { timeout: 20_000 });
    await rec.page.locator('[data-testid="onboarding-welcome-page"]').waitFor({ state: "visible", timeout: 20_000 });
    rec.resetCamera();
    rec.markBeat("Welcome Launchpad", "Workspace ready — launch the Guided App Tour", 1.04);
    await rec.hold(1600);

    const startTourBtn = rec.page.locator('[data-testid="welcome-start-tour-btn"]');
    await rec.focusClick(startTourBtn, {
      zoom: 1.46,
      spotlight: true,
      label: "welcome-start-tour",
      holdAfterMs: 900,
    });

    // Beat 6: Stage 5 — Interactive Guided App Tour on Live Tenant Dashboard
    await rec.page.waitForURL(/\/tenant\/dashboard/, { timeout: 30_000 });
    await rec.page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => {});
    rec.resetCamera();
    rec.markBeat("Guided App Tour", "Interactive spotlight walkthrough of workspace modules", 1.04);

    const tourDialog = rec.page.locator('[data-testid="guided-product-tour"]');
    await tourDialog.waitFor({ state: "visible", timeout: 15_000 });
    await rec.hold(1400);

    // Step through every interactive Guided Tour card cleanly!
    for (let step = 0; step < 12; step++) {
      const finishBtn = rec.page.locator('[data-testid="tour-finish-btn"]');
      if (await finishBtn.isVisible().catch(() => false)) {
        await rec.hold(900);
        await rec.focusClick(finishBtn, {
          zoom: 1.38,
          spotlight: false,
          label: "tour-finish",
          holdAfterMs: 900,
        });
        rec.markSuccess("Guided Tour Complete!");
        break;
      }

      const nextBtn = rec.page.locator('[data-testid="tour-next-btn"]');
      if (await nextBtn.isVisible().catch(() => false)) {
        await rec.focusClick(nextBtn, {
          zoom: step % 2 === 0 ? 1.32 : 1.08,
          spotlight: false,
          label: `tour-step-${step + 1}`,
          holdAfterMs: 950,
        });
      } else {
        break;
      }
    }

    // Final showcase on live Tenant Command Center (ZERO Super Admin!)
    rec.resetCamera();
    await rec.hold(2200);
  } finally {
    const out = await rec.finish();
    console.log("Raw recording saved:", JSON.stringify(out));
  }
}

run().catch((err) => {
  console.error("Recording failed:", err);
  process.exit(1);
});
