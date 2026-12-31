import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(mobileRoot, rel), "utf8");

describe("Phase 6 — Mobile ESS Accessibility & API Parity", () => {
  const essInputFiles = [
    "app/ess/[module].tsx",
    "components/ess/growth-panels.tsx",
    "components/ess/smart-punch-panel.tsx",
    "components/ess/field-ops-panel.tsx",
    "components/ess/manager-and-parity-panels.tsx",
    "components/ess/ProfileChangeRequestForm.tsx",
  ];

  it("P6-ESS12-002: all mobile ESS input styles enforce >=44pt tap target and 16px font size", () => {
    for (const rel of essInputFiles) {
      const src = read(rel);
      const styleStart = src.indexOf("StyleSheet.create");
      assert.ok(styleStart >= 0, `${rel} missing StyleSheet.create`);
      const styles = src.slice(styleStart);
      const inputMatch = styles.match(/\binput\s*:\s*\{([^}]+)\}/);
      assert.ok(inputMatch, `${rel} missing input style block`);
      const body = inputMatch[1];
      assert.match(body, /fontSize\s*:\s*16/, `${rel} input missing fontSize: 16`);
      assert.match(
        body,
        /(minHeight|height)\s*:\s*(4[4-9]|[5-9]\d)/,
        `${rel} input missing >=44pt minHeight/height`
      );
    }
  });

  it("P6-ESS12-002: mobile hrms-api.ts exposes core ESS endpoint paths", () => {
    const src = read("services/hrms-api.ts");
    const requiredPaths = [
      "/api/v1/me/dashboard",
      "/api/v1/me/profile",
      "/api/v1/me/attendance/records",
      "/api/v1/me/attendance/regularizations",
      "/api/v1/me/leave/applications",
      "/api/v1/me/payslips",
      "/api/v1/me/payroll/statutory-forms",
      "/api/v1/me/documents",
      "/api/v1/me/performance/reviews",
      "/api/v1/me/notifications",
      "/api/helpdesk/tickets",
    ];
    for (const ep of requiredPaths) {
      assert.ok(src.includes(ep), `hrms-api.ts missing endpoint ${ep}`);
    }
  });

  it("mobile login resolves __DEV__ to development and skips stale TENANT_INFO headers on credential auth paths", () => {
    const envSrc = read("services/env.ts");
    assert.ok(
      envSrc.includes("if (explicit === 'production') return 'production';"),
      "env.ts must honor explicit EXPO_PUBLIC_APP_ENV=production"
    );
    assert.ok(
      envSrc.includes("if (typeof __DEV__ !== 'undefined' && __DEV__) return 'development';"),
      "env.ts must detect __DEV__ before falling back to production"
    );

    const apiSrc = read("services/api.ts");
    assert.ok(
      apiSrc.includes("isCredentialAuthPath"),
      "api.ts must guard credential auth paths against stale TENANT_INFO headers"
    );
    assert.ok(
      apiSrc.includes("if (!isCredentialAuthPath)"),
      "api.ts must skip attaching stored TENANT_INFO when calling login/auth routes with skipAuth: true"
    );
  });

  it("mobile login and otp screens strictly gate devOtp display behind __DEV__", () => {
    const loginSrc = read("app/auth/login.tsx");
    assert.ok(
      loginSrc.includes("typeof __DEV__ !== 'undefined' &&") &&
        loginSrc.includes("res.devOtp"),
      "login.tsx must gate devOtp forwarding strictly behind __DEV__"
    );

    const otpSrc = read("app/auth/otp.tsx");
    assert.ok(
      otpSrc.includes("typeof __DEV__ !== 'undefined' && __DEV__ && !isTotp && mfaPending?.devOtp"),
      "otp.tsx must gate devOtp banner strictly behind __DEV__"
    );
    assert.ok(
      otpSrc.includes("LOCAL DEV OTP") && otpSrc.includes("Verify Now"),
      "otp.tsx must render clear dev OTP banner with Verify Now button"
    );
  });
});
