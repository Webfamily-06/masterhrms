import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  DEPRECATED_PERMISSION_ALIASES,
  matchesPermissionCode,
  normalizeCanonicalPermissionCode,
} from "../lib/permission-matcher";

function walkFiles(dir: string, exts: string[], out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, exts, out);
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

describe("Target 1 — Batch 6 (FIX-079 DatePickerInput & FIX-088 Canonical Permissions CI Guards)", () => {
  it("FIX-079: verifies zero raw <input type='date'> remain in CMS/src outside DatePickerInput and zero react-day-picker imports", () => {
    const cmsFiles = walkFiles(path.resolve("CMS/src"), [".tsx", ".ts"]);
    const rawDateMatches: string[] = [];
    const rdpMatches: string[] = [];

    for (const file of cmsFiles) {
      if (file.endsWith("date-picker-input.tsx")) continue;
      const content = fs.readFileSync(file, "utf8");
      if (/<(?:input|Input)\b[^>]*\btype\s*=\s*(?:["']date["']|\{\s*["']date["']\s*\})/s.test(content)) {
        rawDateMatches.push(path.relative(process.cwd(), file));
      }
      if (/react-day-picker/.test(content)) {
        rdpMatches.push(path.relative(process.cwd(), file));
      }
    }

    expect(rawDateMatches).toEqual([]);
    expect(rdpMatches).toEqual([]);

    const cmsPkg = JSON.parse(fs.readFileSync(path.resolve("CMS/package.json"), "utf8"));
    expect(cmsPkg.dependencies?.["react-day-picker"]).toBeUndefined();
    expect(cmsPkg.devDependencies?.["react-day-picker"]).toBeUndefined();
  });

  it("FIX-088: preserves backward-compatible legacy RolePermission matching while enforcing zero legacy colon HR permission literals in server/src/routes", () => {
    // 1. Existing DB RolePermission rows containing deprecated colon/2-part literals continue working
    expect(normalizeCanonicalPermissionCode("hr:employee:sensitive:read")).toBe("hrm.employees.view_sensitive");
    expect(normalizeCanonicalPermissionCode("hr:documents:verify")).toBe("hrm.documents.verify");
    expect(normalizeCanonicalPermissionCode("meetings.view")).toBe("hrm.meetings.view");
    expect(matchesPermissionCode("hrm.employees.view_sensitive", ["hr:employee:sensitive:read"])).toBe(true);
    expect(matchesPermissionCode("hrm.documents.verify", ["hr:documents:verify"])).toBe(true);
    expect(matchesPermissionCode("hrm.documents.delete", ["documents:delete"])).toBe(true);
    expect(matchesPermissionCode("hrm.meetings.manage", ["meetings.manage"])).toBe(true);
    expect(Object.keys(DEPRECATED_PERMISSION_ALIASES).length).toBeGreaterThanOrEqual(15);

    // 2. CI Guard: No server route file should introduce deprecated `hr:...` colon permission literals
    const routeFiles = walkFiles(path.resolve("server/src/routes"), [".ts"]);
    const legacyRouteHits: string[] = [];
    const LEGACY_HR_PERM_RE = /["']hr:(?:employee|employees|documents|payroll|statutory|sensitive):[a-z_:]+["']/;

    for (const file of routeFiles) {
      const content = fs.readFileSync(file, "utf8");
      if (LEGACY_HR_PERM_RE.test(content)) {
        legacyRouteHits.push(path.relative(process.cwd(), file));
      }
    }
    expect(legacyRouteHits).toEqual([]);
  });
});
