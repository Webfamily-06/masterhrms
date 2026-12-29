import fs from "fs";
import path from "path";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  validateFinancialYearStartMonth,
  validateIncorporationDate,
} from "../lib/company-fiscal-validation";
import {
  buildScopedDraftKey,
  readScopedDraftFromStorage,
  writeScopedDraftToStorage,
} from "../../../CMS/src/hooks/use-form-draft";
import {
  AUTH_ACCESS_COOKIE,
  AUTH_REFRESH_COOKIE,
  AUTH_SESSION_HINT_COOKIE,
  REFRESH_COOKIE_MAX_AGE_MS,
  buildAuthCookieOptions,
  setAuthCookies,
} from "../lib/auth-cookies";
import { generateMfaToken, verifyMfaToken } from "../lib/jwt";
import {
  formatIsoOffsetFromMinutes,
  hasExplicitIsoTimezoneOffset,
  serializeLocalDateTimeWithOffset,
} from "../../../mobile-app/utils/attendance-timestamp";
import { parseMeWallClockTime } from "../routes/me-attendance.routes";
import {
  DEFAULT_GEOFENCE_RADIUS_METERS,
  validateBranchGeofenceMiddleware,
  validateBranchGeofencePayload,
} from "../lib/branch-geofence-validation";
import { BRANCH_PHYSICAL_COLUMNS_SELECT } from "../routes/organization.routes";
import { validateWorkspaceSlug } from "../lib/workspace-host";

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    size: () => map.size,
  };
}

describe("Wave 5 Completion Sprint — FIX-081, FIX-082, FIX-084, FIX-089, FIX-090", () => {
  // ── FIX-081 ────────────────────────────────────────────────────────────
  describe("FIX-081: Onboarding draft isolation, restoration & Company Profile fiscal rules", () => {
    it("validates incorporationDate (non-future, valid calendar date, >= 1800) and financialYearStartMonth (1..12)", () => {
      const refNow = new Date("2026-12-29T10:00:00.000Z");

      expect(validateIncorporationDate("", refNow)).toEqual({ valid: true, value: null });
      expect(validateIncorporationDate(null, refNow)).toEqual({ valid: true, value: null });
      expect(validateIncorporationDate("2020-04-15", refNow)).toEqual({ valid: true, value: "2020-04-15" });
      expect(validateIncorporationDate("2026-12-29", refNow)).toEqual({ valid: true, value: "2026-12-29" });

      expect(validateIncorporationDate("2026-12-30", refNow).valid).toBe(false); // future
      expect(validateIncorporationDate("2026-02-30", refNow).valid).toBe(false); // invalid calendar day
      expect(validateIncorporationDate("1799-12-31", refNow).valid).toBe(false); // < 1800
      expect(validateIncorporationDate("15/04/2020", refNow).valid).toBe(false); // wrong format

      expect(validateFinancialYearStartMonth(undefined)).toEqual({ valid: true, value: 4 });
      expect(validateFinancialYearStartMonth(1)).toEqual({ valid: true, value: 1 });
      expect(validateFinancialYearStartMonth("4")).toEqual({ valid: true, value: 4 });
      expect(validateFinancialYearStartMonth(12)).toEqual({ valid: true, value: 12 });
      expect(validateFinancialYearStartMonth(0).valid).toBe(false);
      expect(validateFinancialYearStartMonth(13).valid).toBe(false);
      expect(validateFinancialYearStartMonth(4.5).valid).toBe(false);
      expect(validateFinancialYearStartMonth("April").valid).toBe(false);
    });

    it("enforces strict tenant isolation and TTL on useFormDraft storage helpers", () => {
      const storage = createMemoryStorage();
      const keyA = buildScopedDraftKey("onboarding:company-profile", "tenant-a:admin@a.com");
      const keyB = buildScopedDraftKey("onboarding:company-profile", "tenant-b:admin@b.com");
      expect(keyA).not.toBe(keyB);

      const now = 1_700_000_000_000;
      writeScopedDraftToStorage(
        storage,
        keyA,
        { companyName: "Acme India", incorporationDate: "2019-06-01", password: "secret" },
        "tenant-a:admin@a.com",
        ["password"],
        now
      );

      // Same tenant restores draft cleanly without excluded keys
      const restoredA = readScopedDraftFromStorage<any>(storage, keyA, "tenant-a:admin@a.com", ["password"], now + 1000);
      expect(restoredA?.data.companyName).toBe("Acme India");
      expect(restoredA?.data.incorporationDate).toBe("2019-06-01");
      expect(restoredA?.data.password).toBeUndefined();

      // Cross-tenant read against Tenant A's key is strictly rejected and purged
      const crossTenantRead = readScopedDraftFromStorage<any>(
        storage,
        keyA,
        "tenant-b:admin@b.com",
        [],
        now + 1000
      );
      expect(crossTenantRead).toBeNull();
      expect(storage.getItem(keyA)).toBeNull();

      // Expired draft (>24h) is rejected and purged
      writeScopedDraftToStorage(storage, keyB, { companyName: "Stale Co" }, "tenant-b:admin@b.com", [], now);
      const expired = readScopedDraftFromStorage<any>(
        storage,
        keyB,
        "tenant-b:admin@b.com",
        [],
        now + 25 * 60 * 60 * 1000
      );
      expect(expired).toBeNull();
    });

    it("wires useFormDraft, incorporationDate, and financialYearStartMonth on onboarding and settings pages", () => {
      const cpOnboardSrc = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/app/onboarding/company-profile/page.tsx"),
        "utf8"
      );
      const ppOnboardSrc = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/app/onboarding/personal-profile/page.tsx"),
        "utf8"
      );
      const cpSettingsSrc = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/components/settings/company-profile-settings.tsx"),
        "utf8"
      );
      const onboardingRoutesSrc = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/routes/tenant-onboarding.routes.ts"),
        "utf8"
      );

      expect(cpOnboardSrc).toContain('useFormDraft<CompanyProfileDraftState>("onboarding:company-profile"');
      expect(cpOnboardSrc).toContain("cp-incorporation-date");
      expect(cpOnboardSrc).toContain("cp-fy-start-month");
      expect(ppOnboardSrc).toContain('useFormDraft(\n    "onboarding:personal-profile"');
      expect(cpSettingsSrc).toContain('id="incorporationDate"');
      expect(cpSettingsSrc).toContain('id="financialYearStartMonth"');
      expect(onboardingRoutesSrc).toContain("INVALID_INCORPORATION_DATE");
      expect(onboardingRoutesSrc).toContain("INVALID_FINANCIAL_YEAR");
    });
  });

  // ── FIX-082 ────────────────────────────────────────────────────────────
  describe("FIX-082: Personal Profile country dial-code picker & rememberMe session cookie TTL", () => {
    it("sets HttpOnly, Secure, SameSite & conditional maxAge cleanly for rememberMe=true vs rememberMe=false", () => {
      const persistentRefresh = buildAuthCookieOptions({
        kind: "refresh",
        rememberMe: true,
        secure: true,
        sameSite: "lax",
        domain: ".masterhrms.com",
      });
      expect(persistentRefresh.httpOnly).toBe(true);
      expect(persistentRefresh.secure).toBe(true);
      expect(persistentRefresh.sameSite).toBe("lax");
      expect(persistentRefresh.path).toBe("/api");
      expect(persistentRefresh.maxAge).toBe(REFRESH_COOKIE_MAX_AGE_MS);

      const sessionRefresh = buildAuthCookieOptions({
        kind: "refresh",
        rememberMe: false,
        secure: true,
        sameSite: "lax",
        domain: ".masterhrms.com",
      });
      expect(sessionRefresh.httpOnly).toBe(true);
      expect(sessionRefresh.secure).toBe(true);
      expect(sessionRefresh.sameSite).toBe("lax");
      expect(sessionRefresh.path).toBe("/api");
      expect(sessionRefresh.maxAge).toBeUndefined();

      // Verify setAuthCookies passes options to Express response cleanly
      const cookies: Record<string, any> = {};
      const mockRes: any = {
        cookie(name: string, val: string, opts: any) {
          cookies[name] = { val, opts };
        },
        clearCookie() {},
      };
      const mockReq: any = { secure: true, headers: { host: "acme.masterhrms.com" } };

      setAuthCookies(mockRes, "access-jwt", "refresh-tok", mockReq, { rememberMe: false });
      expect(cookies[AUTH_ACCESS_COOKIE].opts.httpOnly).toBe(true);
      expect(cookies[AUTH_ACCESS_COOKIE].opts.secure).toBe(true);
      expect(cookies[AUTH_ACCESS_COOKIE].opts.maxAge).toBeUndefined();
      expect(cookies[AUTH_REFRESH_COOKIE].opts.httpOnly).toBe(true);
      expect(cookies[AUTH_REFRESH_COOKIE].opts.maxAge).toBeUndefined();
      expect(cookies[AUTH_SESSION_HINT_COOKIE].opts.httpOnly).toBe(false);
      expect(cookies[AUTH_SESSION_HINT_COOKIE].opts.maxAge).toBeUndefined();

      setAuthCookies(mockRes, "access-jwt", "refresh-tok", mockReq, { rememberMe: true });
      expect(cookies[AUTH_ACCESS_COOKIE].opts.maxAge).toBeGreaterThanOrEqual(60_000);
      expect(cookies[AUTH_REFRESH_COOKIE].opts.maxAge).toBe(REFRESH_COOKIE_MAX_AGE_MS);
    });

    it("preserves rememberMe cryptographically inside MFA tokens and renders PhoneInput on personal-profile", () => {
      const mfaToken = generateMfaToken({
        userId: "user-123",
        email: "admin@acme.com",
        method: "totp",
        rememberMe: false,
      });
      const decoded = verifyMfaToken(mfaToken);
      expect(decoded.rememberMe).toBe(false);

      const ppSrc = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/app/onboarding/personal-profile/page.tsx"),
        "utf8"
      );
      const authPageSrc = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/components/auth/UnifiedAuthPage.tsx"),
        "utf8"
      );
      const authRoutesSrc = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/routes/auth.routes.ts"),
        "utf8"
      );

      expect(ppSrc).toContain("<PhoneInput");
      expect(ppSrc).toContain('defaultCountry="IN"');
      expect(authPageSrc).toContain("rememberMe,");
      expect(authRoutesSrc).toContain("setAuthCookies(res, token, sessionResult?.refreshToken, req, { rememberMe })");
      expect(authRoutesSrc).toContain("isPersistentSession");
    });
  });

  // ── FIX-084 ────────────────────────────────────────────────────────────
  describe("FIX-084: Mobile attendance regularization explicit ISO-8601 timezone offsets", () => {
    it("formats positive, negative, zero, half-hour & quarter-hour UTC offsets accurately", () => {
      expect(formatIsoOffsetFromMinutes(-330)).toBe("+05:30"); // IST
      expect(formatIsoOffsetFromMinutes(-345)).toBe("+05:45"); // NPT (Nepal)
      expect(formatIsoOffsetFromMinutes(0)).toBe("+00:00"); // UTC
      expect(formatIsoOffsetFromMinutes(300)).toBe("-05:00"); // EST
      expect(formatIsoOffsetFromMinutes(240)).toBe("-04:00"); // EDT
      expect(formatIsoOffsetFromMinutes(570)).toBe("-09:30"); // Marquesas
    });

    it("serializes positive/negative offsets, midnight boundaries, and DST transitions so backend resolves exact UTC instant", () => {
      // Positive offset (IST +05:30): 09:30 IST === 04:00 UTC
      const istIn = serializeLocalDateTimeWithOffset("2026-06-15", "09:30", () => -330);
      expect(istIn).toBe("2026-06-15T09:30:00+05:30");
      expect(hasExplicitIsoTimezoneOffset(istIn!)).toBe(true);
      expect(parseMeWallClockTime("2026-06-15", istIn, "UTC")?.toISOString()).toBe("2026-06-15T04:00:00.000Z");

      // Negative offset (EDT -04:00): 09:30 EDT === 13:30 UTC
      const edtIn = serializeLocalDateTimeWithOffset("2026-06-15", "09:30", () => 240);
      expect(edtIn).toBe("2026-06-15T09:30:00-04:00");
      expect(parseMeWallClockTime("2026-06-15", edtIn, "UTC")?.toISOString()).toBe("2026-06-15T13:30:00.000Z");

      // Midnight boundaries (00:00 and 23:59 IST)
      const midnightStart = serializeLocalDateTimeWithOffset("2026-12-31", "00:00", () => -330);
      const midnightEnd = serializeLocalDateTimeWithOffset("2026-12-31", "23:59", () => -330);
      expect(midnightStart).toBe("2026-12-31T00:00:00+05:30");
      expect(midnightEnd).toBe("2026-12-31T23:59:00+05:30");
      expect(parseMeWallClockTime("2026-12-31", midnightStart, "UTC")?.toISOString()).toBe("2026-12-30T18:30:00.000Z");
      expect(parseMeWallClockTime("2026-12-31", midnightEnd, "UTC")?.toISOString()).toBe("2026-12-31T18:29:00.000Z");

      // DST Spring-Forward day (America/New_York 2026-03-08: 01:30 is EST -05:00, 03:30 is EDT -04:00)
      const dstOffsetResolver = (d: Date) => (d.getHours() < 2 ? 300 : 240);
      const preDst = serializeLocalDateTimeWithOffset("2026-03-08", "01:30", dstOffsetResolver);
      const postDst = serializeLocalDateTimeWithOffset("2026-03-08", "03:30", dstOffsetResolver);
      expect(preDst).toBe("2026-03-08T01:30:00-05:00");
      expect(postDst).toBe("2026-03-08T03:30:00-04:00");
      expect(parseMeWallClockTime("2026-03-08", preDst, "UTC")?.toISOString()).toBe("2026-03-08T06:30:00.000Z");
      expect(parseMeWallClockTime("2026-03-08", postDst, "UTC")?.toISOString()).toBe("2026-03-08T07:30:00.000Z");

      // Backward compatibility: legacy naive ISO without offset resolves in tenantTz (IST), NOT server UTC
      expect(parseMeWallClockTime("2026-06-15", "2026-06-15T09:30:00", "Asia/Kolkata")?.toISOString()).toBe(
        "2026-06-15T04:00:00.000Z"
      );
    });

    it("wires serializeLocalDateTimeWithOffset in mobile-app/services/hrms-api.ts", () => {
      const mobileApiSrc = fs.readFileSync(path.join(REPO_ROOT, "mobile-app/services/hrms-api.ts"), "utf8");
      expect(mobileApiSrc).toContain("serializeLocalDateTimeWithOffset(dateOnly, payload.proposedIn)");
      expect(mobileApiSrc).toContain("serializeLocalDateTimeWithOffset(dateOnly, payload.proposedOut)");
    });
  });

  // ── FIX-089 ────────────────────────────────────────────────────────────
  describe("FIX-089: Branch geofence inputs, validation & tenant-scoped API integration", () => {
    it("validates latitude [-90,90], longitude [-180,180], pairing & integer radius [50,50000]", async () => {
      expect(
        validateBranchGeofencePayload({ latitude: "13.0827", longitude: "80.2707", geofenceRadius: "350" })
      ).toEqual({
        valid: true,
        normalized: { latitude: 13.0827, longitude: 80.2707, geofenceRadius: 350 },
      });

      // Blank coords clear cleanly & default radius preserved
      expect(validateBranchGeofencePayload({ latitude: "", longitude: "", geofenceRadius: "" })).toEqual({
        valid: true,
        normalized: { latitude: null, longitude: null, geofenceRadius: DEFAULT_GEOFENCE_RADIUS_METERS },
      });

      // Invalid bounds and mismatched pairs rejected
      expect(validateBranchGeofencePayload({ latitude: 91, longitude: 80 }).valid).toBe(false);
      expect(validateBranchGeofencePayload({ latitude: 13, longitude: -181 }).valid).toBe(false);
      expect(validateBranchGeofencePayload({ latitude: 13.0827, longitude: "" }).valid).toBe(false);
      expect(validateBranchGeofencePayload({ geofenceRadius: 20 }).valid).toBe(false);
      expect(validateBranchGeofencePayload({ geofenceRadius: 60000 }).valid).toBe(false);
      expect(validateBranchGeofencePayload({ geofenceRadius: 250.5 }).valid).toBe(false);

      // Express middleware integration test
      const app = express();
      app.use(express.json());
      app.put("/branches/:id", validateBranchGeofenceMiddleware as any, (req, res) => {
        res.json({ ok: true, body: req.body });
      });

      const badRes = await request(app)
        .put("/branches/b-1")
        .send({ name: "Chennai HQ", latitude: 13.08, longitude: "" });
      expect(badRes.status).toBe(400);
      expect(badRes.body.code).toBe("INVALID_BRANCH_GEOFENCE");

      const okRes = await request(app)
        .put("/branches/b-1")
        .send({ name: "Chennai HQ", latitude: "13.0827", longitude: "80.2707", geofenceRadius: "400" });
      expect(okRes.status).toBe(200);
      expect(okRes.body.body.latitude).toBe(13.0827);
      expect(okRes.body.body.longitude).toBe(80.2707);
      expect(okRes.body.body.geofenceRadius).toBe(400);
    });

    it("includes latitude, longitude & geofenceRadius in BRANCH_PHYSICAL_COLUMNS_SELECT and Branch UI", () => {
      expect(BRANCH_PHYSICAL_COLUMNS_SELECT.latitude).toBe(true);
      expect(BRANCH_PHYSICAL_COLUMNS_SELECT.longitude).toBe(true);
      expect(BRANCH_PHYSICAL_COLUMNS_SELECT.geofenceRadius).toBe(true);

      const branchesUiSrc = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/app/(workspace)/hr/organization/branches/page.tsx"),
        "utf8"
      );
      expect(branchesUiSrc).toContain('id="branch-latitude"');
      expect(branchesUiSrc).toContain('id="branch-longitude"');
      expect(branchesUiSrc).toContain('id="branch-geofence-radius"');
    });
  });

  // ── FIX-090 ────────────────────────────────────────────────────────────
  describe("FIX-090: Workspace rename integration, RBAC, slug validation & cache consistency", () => {
    it("validates workspace slugs and rejects invalid/reserved slugs cleanly", () => {
      expect(validateWorkspaceSlug("acme-india").valid).toBe(true);
      expect(validateWorkspaceSlug("ab").valid).toBe(false);
      expect(validateWorkspaceSlug("-bad-slug").valid).toBe(false);
      expect(validateWorkspaceSlug("admin").valid).toBe(false);
    });

    it("wires POST /api/workspace/rename with confirmation modal, error handling & cache invalidation", () => {
      const onboardingExpSrc = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/components/tenant/TenantOnboardingExperience.tsx"),
        "utf8"
      );
      const workspaceRoutesSrc = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/routes/workspace-routing.routes.ts"),
        "utf8"
      );

      expect(onboardingExpSrc).toContain('api.post("/workspace/rename", { newSlug: cleanSlug })');
      expect(onboardingExpSrc).toContain("SLUG_TAKEN");
      expect(onboardingExpSrc).toContain("RENAME_THROTTLED");
      expect(onboardingExpSrc).toContain("FORBIDDEN_WORKSPACE_RENAME");
      expect(onboardingExpSrc).toContain("Confirm Workspace Address Rename");
      expect(onboardingExpSrc).toContain("invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY })");

      expect(workspaceRoutesSrc).toContain("tenant_admin");
      expect(workspaceRoutesSrc).toContain("workspace_admin");
      expect(workspaceRoutesSrc).toContain("FORBIDDEN_WORKSPACE_RENAME");
      expect(workspaceRoutesSrc).toContain("invalidateTenantCaches(tenantId)");
    });
  });
});
