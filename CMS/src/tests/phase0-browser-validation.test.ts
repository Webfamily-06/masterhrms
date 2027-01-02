import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import {
  fetchPlatformSettingsCached,
  clearPlatformSettingsCache,
} from "../components/shared/layout/footer/platform-settings-cache";

const ROOT = path.resolve(__dirname, "../../..");

describe("Phase 0 — Browser Validation Fixes (P0-VAL-001 to P0-VAL-003)", () => {
  beforeEach(() => {
    clearPlatformSettingsCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearPlatformSettingsCache();
  });

  it("P0-VAL-001: fetchPlatformSettingsCached deduplicates concurrent calls and serves cached response", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: { footerTagline: "Cached Tagline Value" } }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const [a, b, c] = await Promise.all([
      fetchPlatformSettingsCached(),
      fetchPlatformSettingsCached(),
      fetchPlatformSettingsCached(),
    ]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(a?.content?.footerTagline).toBe("Cached Tagline Value");
    expect(b).toEqual(a);
    expect(c).toEqual(a);

    const d = await fetchPlatformSettingsCached();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(d).toEqual(a);
  });

  it("P0-VAL-001: footer components all use fetchPlatformSettingsCached instead of raw fetch", () => {
    const files = [
      "CMS/src/components/shared/layout/footer/footer.tsx",
      "CMS/src/components/shared/layout/footer/footer-bottom.tsx",
      "CMS/src/components/shared/layout/footer/footer-social-links.tsx",
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src).toContain("fetchPlatformSettingsCached");
      expect(src).not.toContain("fetch('/api/cms/pages/system-platform-settings'");
    }
  });

  it("P0-VAL-002: UnifiedAuthPage login inputs have htmlFor/id/name/autoComplete attributes", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "CMS/src/components/auth/UnifiedAuthPage.tsx"),
      "utf8"
    );
    expect(src).toContain('htmlFor="login-email"');
    expect(src).toContain('id="login-email"');
    expect(src).toContain('autoComplete="username"');
    expect(src).toContain('htmlFor="login-phone"');
    expect(src).toContain('id="login-phone"');
    expect(src).toContain('autoComplete="tel"');
    expect(src).toContain('htmlFor="login-password"');
    expect(src).toContain('id="login-password"');
  });

  it("P0-VAL-003: /careers and /faq form controls have associated labels, ids, and names", () => {
    const careers = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/careers/page.tsx"),
      "utf8"
    );
    expect(careers).toContain('htmlFor="careers-sort"');
    expect(careers).toContain('id="careers-sort"');
    expect(careers).toContain('id="careers-search"');
    expect(careers).toContain('htmlFor="careers-location"');
    expect(careers).toContain('id="careers-location"');
    expect(careers).toContain('htmlFor="careers-salary"');
    expect(careers).toContain('id="careers-salary"');

    const faq = fs.readFileSync(
      path.join(ROOT, "CMS/src/app/faq/page.tsx"),
      "utf8"
    );
    expect(faq).toContain('id="faq-search"');
    expect(faq).toContain('name="faqSearch"');
  });
});
