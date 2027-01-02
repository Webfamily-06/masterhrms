import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { generateBarcodeSvg } from "../lib/barcode";

const ROOT = path.resolve(__dirname, "../../..");

describe("Phase 10 — CMS Reliability, Accessibility, XSS & Config Verification", () => {
  it("P10-REL-001: OfflineBanner uses client directive, pre-hydration flag, live region, and 44px controls", () => {
    const banner = fs.readFileSync(
      path.join(ROOT, "CMS/src/components/system-states/offline-banner.tsx"),
      "utf8"
    );
    const layout = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/layout.tsx"),
      "utf8"
    );

    expect(banner.startsWith("'use client';")).toBe(true);
    expect(banner).toContain('role="status"');
    expect(banner).toContain('aria-live="polite"');
    expect(banner).toContain("min-h-11 px-4 text-sm");
    expect(banner).toContain("min-h-11 min-w-11 inline-flex items-center justify-center");
    expect(banner).toContain('aria-label="Dismiss offline banner"');
    expect(banner).toContain("__MHRMS_OFFLINE__");
    expect(layout).toContain("window.__MHRMS_OFFLINE__");
    expect(layout).toContain("window.addEventListener('offline'");
    expect(layout).toContain("window.addEventListener('online'");
  });

  it("generateBarcodeSvg escapes XML/script payloads and sanitizes SVG color", () => {
    const svg = generateBarcodeSvg('"><script>alert(1)</script>', {
      color: 'red" onclick="alert(1)',
      showText: true,
    });
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).not.toContain('onclick="alert(1)');
  });

  it("P10-QA-001: CMS vitest config includes phase10 tests and excludes legacy node:test suite", () => {
    const cfg = fs.readFileSync(path.join(ROOT, "CMS/vitest.config.ts"), "utf8");
    expect(cfg).toContain('"src/tests/phase10-*.test.{ts,tsx}"');
    expect(cfg).toContain('exclude: ["src/tests/phase2-web-remediation.test.ts"]');
  });
});
