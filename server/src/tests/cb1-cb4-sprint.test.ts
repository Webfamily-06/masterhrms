import fs from "fs";
import path from "path";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

import {
  BoundedMemorySecurityStore,
  createBoundedSecurityCache,
  createSecurityCacheStore,
  getDefaultSecurityCacheStore,
  getSecurityCacheRuntimeStatus,
  isTokenRevokedInSecurityCache,
  resetDefaultSecurityCacheStoreForTest,
  revokeTokenInSecurityCache,
  setDefaultSecurityCacheStoreForTest,
  clearRevokedTokensForTest,
} from "../lib/security-cache";
import {
  checkAccountLockout,
  checkAccountLockoutAsync,
  clearFailedLogins,
  getLockoutTrackerStats,
  recordFailedLogin,
  recordFailedLoginAsync,
  resetAllAccountLockoutsForTest,
} from "../lib/login-protection";
import {
  getPqcSecurityCacheStats,
  recordAndCheckReplay,
  recordAndCheckReplayAsync,
  resetPqcReplayCacheForTest,
} from "../lib/pqc-crypto";
import {
  authAccountCache,
  getAuthSecurityCacheStats,
  invalidateAuthCache,
  requireAuth,
} from "../middleware/auth";
import {
  countWorkingDaysInMonth,
  getPreviousMonthWindow,
  isWorkingDay,
  parseSaturdayPolicy,
  parseWorkingDaysConfig,
  resolveEmployeeWorkingDaysConfig,
} from "../lib/working-days";
import {
  computeEmployeeMonthlyReconciliation,
  computeLopSummary,
} from "../cron/biometric-reconcile.cron";
import {
  validateDocumentUploadPayload,
  resolveCategoryUploadRule,
} from "../lib/document-upload-validation";
import {
  checkCandidateRehireWarning,
  evaluateCandidateRehireScreening,
  hasRehireScreeningVisibility,
  loadTenantRehireHistory,
  TenantRehireHistoryRecord,
} from "../lib/rehire-check";
import { PaydeskPayrollService } from "../services/paydesk-payroll.service";

const REPO_ROOT = path.resolve(__dirname, "../../..");

function makeDataUri(mime: string, buf: Buffer): string {
  return `data:${mime};base64,${buf.toString("base64")}`;
}

const VALID_PDF_BUF = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF");
const VALID_PNG_BUF = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_JPG_BUF = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const VALID_WEBP_BUF = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const VALID_DOC_BUF = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
const VALID_DOCX_BUF = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]);
const FAKE_EXE_BUF = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

describe("CB-1 + CB-4 Sprint Verification Suite", () => {
  // =========================================================================
  // FIX-068 — Security Cache Wiring
  // =========================================================================
  describe("FIX-068: Security Cache Wiring & Bounded Fallback", () => {
    beforeEach(() => {
      resetDefaultSecurityCacheStoreForTest();
      resetAllAccountLockoutsForTest();
      resetPqcReplayCacheForTest();
      clearRevokedTokensForTest();
      invalidateAuthCache();
    });

    afterEach(() => {
      resetDefaultSecurityCacheStoreForTest();
    });

    it("eliminates all raw process-local `new Map()` usages in login-protection, pqc-crypto, and auth", () => {
      const files = [
        path.join(REPO_ROOT, "server/src/lib/login-protection.ts"),
        path.join(REPO_ROOT, "server/src/lib/pqc-crypto.ts"),
        path.join(REPO_ROOT, "server/src/middleware/auth.ts"),
      ];
      for (const file of files) {
        const src = fs.readFileSync(file, "utf8");
        expect(src, `${path.basename(file)} must not declare raw new Map()`).not.toMatch(/\bnew\s+Map\s*[<(]/);
      }
    });

    it("reports honest process-local bounded status when Redis is unavailable", () => {
      const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
      const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;
      try {
        const store = createSecurityCacheStore({ maxKeys: 100 });
        expect(store.backend).toBe("in_memory_bounded");
        expect(store.isDistributed).toBe(false);
        expect(store.getStatus?.().scope).toBe("process_local_bounded");

        const runtimeStatus = getSecurityCacheRuntimeStatus();
        expect(runtimeStatus.backend).toBe("in_memory_bounded");
        expect(runtimeStatus.isDistributed).toBe(false);
        expect(runtimeStatus.scope).toBe("process_local_bounded");
      } finally {
        if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
        if (prevTok !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
      }
    });

    it("tracks login attempt increments, enforces lockout at 5 attempts, and honors tenant isolation", () => {
      const email = "locked.user@acme.test";
      for (let i = 1; i < 5; i++) {
        const r = recordFailedLogin(email, "tenant-a");
        expect(r.locked).toBe(false);
        expect(r.failures).toBe(i);
      }

      const fifth = recordFailedLogin(email, "tenant-a");
      expect(fifth.locked).toBe(true);
      expect(fifth.failures).toBe(5);
      expect(fifth.lockoutTier).toBe(1);

      // Tenant A is locked
      const statusA = checkAccountLockout(email, "tenant-a");
      expect(statusA.locked).toBe(true);
      expect(statusA.retryAfterSeconds).toBeGreaterThan(0);

      // Tenant B with same email is completely isolated and NOT locked
      const statusB = checkAccountLockout(email, "tenant-b");
      expect(statusB.locked).toBe(false);
      expect(statusB.failures).toBe(0);

      clearFailedLogins(email, "tenant-a");
      expect(checkAccountLockout(email, "tenant-a").locked).toBe(false);
    });

    it("expires account lockout automatically after TTL window", () => {
      const nowSpy = vi.spyOn(Date, "now");
      const base = 1_750_000_000_000;
      nowSpy.mockReturnValue(base);

      const email = "expiry.user@acme.test";
      for (let i = 0; i < 5; i++) {
        recordFailedLogin(email, "tenant-exp");
      }
      expect(checkAccountLockout(email, "tenant-exp").locked).toBe(true);

      // Advance 16 minutes past the Tier 1 lockout and 15-minute window
      nowSpy.mockReturnValue(base + 16 * 60 * 1000);
      const afterExpiry = checkAccountLockout(email, "tenant-exp");
      expect(afterExpiry.locked).toBe(false);
      expect(afterExpiry.failures).toBe(0);

      nowSpy.mockRestore();
    });

    it("enforces token revocation with tenant isolation in security cache and requireAuth", async () => {
      await revokeTokenInSecurityCache("sess-revoked-1", 60, "tenant-a");
      expect(await isTokenRevokedInSecurityCache("sess-revoked-1", "tenant-a")).toBe(true);
      expect(await isTokenRevokedInSecurityCache("sess-revoked-1", "tenant-b")).toBe(false);

      // Wire minimal express route protected by requireAuth to verify fail-closed 401
      const secret = process.env.JWT_SECRET || "dev-only-jwt-secret-key-change-in-production";
      const token = jwt.sign(
        { userId: "u-1", email: "u1@acme.test", tenantId: "tenant-a", sessionId: "sess-revoked-1", roles: ["employee"] },
        secret,
        { expiresIn: "15m" }
      );
      const app = express();
      app.get("/protected", requireAuth, (_req, res) => res.json({ ok: true }));
      const resp = await request(app).get("/protected").set("Authorization", `Bearer ${token}`);
      expect(resp.status).toBe(401);
      expect(resp.body?.code).toBe("SESSION_REVOKED");
    });

    it("detects PQC replay attempts synchronously and asynchronously", async () => {
      const sig = "pqc-envelope-sig-unique-001";
      // true = fresh (accepted), false = replay (rejected)
      expect(recordAndCheckReplay(sig)).toBe(true);
      expect(recordAndCheckReplay(sig)).toBe(false);

      const sig2 = "pqc-envelope-sig-async-002";
      expect(await recordAndCheckReplayAsync(sig2)).toBe(true);
      expect(await recordAndCheckReplayAsync(sig2)).toBe(false);

      const stats = getPqcSecurityCacheStats();
      expect(stats.replayCache.size).toBeGreaterThanOrEqual(2);
      expect(stats.replayCache.maxKeys).toBe(10_000);
    });

    it("enforces strict cache TTL expiration, capacity cap, and eviction under burst load", async () => {
      const store = new BoundedMemorySecurityStore(20);
      for (let i = 0; i < 45; i++) {
        await store.set(`k:${i}`, `v:${i}`, 60);
      }
      const status = store.getStatus();
      expect(status.currentKeys).toBeLessThanOrEqual(20);
      expect(status.evictions).toBeGreaterThan(0);
      expect(status.isDistributed).toBe(false);
      expect(status.scope).toBe("process_local_bounded");

      // Bounded state cache TTL expiry
      const nowSpy = vi.spyOn(Date, "now");
      const t0 = 1_800_000_000_000;
      nowSpy.mockReturnValue(t0);
      const cache = createBoundedSecurityCache<{ ok: boolean }>({
        namespace: "test-ttl",
        maxKeys: 10,
        defaultTtlMs: 5_000,
      });
      cache.set("a", { ok: true }, 5_000);
      expect(cache.get("a")).toEqual({ ok: true });
      nowSpy.mockReturnValue(t0 + 6_000);
      expect(cache.get("a")).toBeUndefined();
      nowSpy.mockRestore();
    });

    it("handles concurrent async login lockout increments safely without losing counts", async () => {
      setDefaultSecurityCacheStoreForTest(new BoundedMemorySecurityStore(500));
      const email = "concurrent@acme.test";
      const results = await Promise.all(
        Array.from({ length: 6 }, () => recordFailedLoginAsync(email, "tenant-c"))
      );
      expect(results.some((r) => r.locked)).toBe(true);
      const check = await checkAccountLockoutAsync(email, "tenant-c");
      expect(check.locked).toBe(true);
      expect(check.failures).toBe(6);

      const authStats = getAuthSecurityCacheStats();
      expect(authStats.accountCache.maxKeys).toBe(10_000);
      expect(authStats.tenantModuleCache.maxKeys).toBe(2_000);
      const lockStats = getLockoutTrackerStats();
      expect(lockStats.maxTrackedAccounts).toBe(50_000);
      expect(getDefaultSecurityCacheStore().getStatus?.().scope).toBe("process_local_bounded");
      authAccountCache.set("probe-user", { cachedAt: Date.now(), account: null });
      expect(authAccountCache.get("probe-user")).toBeDefined();
    });
  });

  // =========================================================================
  // FIX-053 — Biometric Working-Day Parity
  // =========================================================================
  describe("FIX-053: Biometric Working-Day Parity", () => {
    it("removes all hardcoded Sunday-only (`!== 0`) working-day loops from biometric-reconcile.cron.ts", () => {
      const src = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/cron/biometric-reconcile.cron.ts"),
        "utf8"
      );
      expect(src).not.toMatch(/getUTCDay\(\)\s*!==\s*0/);
      expect(src).not.toMatch(/dow\s*!==\s*0/);
      expect(src).toMatch(/isWorkingDay\(/);
    });

    it("supports 5-day, 6-day, Sunday-off, Saturday-off, and 2nd/4th Saturday-off policies", () => {
      // March 2026: 31 days; Sundays: 1, 8, 15, 22, 29 (5); Saturdays: 7(1st), 14(2nd), 21(3rd), 28(4th)
      expect(countWorkingDaysInMonth(2026, 3, "Mon,Tue,Wed,Thu,Fri", "all_working")).toBe(22);
      expect(countWorkingDaysInMonth(2026, 3, "Mon,Tue,Wed,Thu,Fri,Sat", "all_working")).toBe(26);
      expect(countWorkingDaysInMonth(2026, 3, "Mon,Tue,Wed,Thu,Fri,Sat", "all_off")).toBe(22);
      expect(countWorkingDaysInMonth(2026, 3, "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(24);

      // Verify exact 1st, 2nd, 3rd, 4th Saturdays of March 2026
      expect(isWorkingDay(new Date(Date.UTC(2026, 2, 7)), "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(true);
      expect(isWorkingDay(new Date(Date.UTC(2026, 2, 14)), "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(false);
      expect(isWorkingDay(new Date(Date.UTC(2026, 2, 21)), "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(true);
      expect(isWorkingDay(new Date(Date.UTC(2026, 2, 28)), "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(false);
      // Sunday is off
      expect(isWorkingDay(new Date(Date.UTC(2026, 2, 15)), "Mon,Tue,Wed,Thu,Fri,Sat", "all_working")).toBe(false);
    });

    it("parses production tenant_system_settings JSON day-map objects accurately", () => {
      const fiveDayMap = {
        monday: true,
        tuesday: true,
        wednesday: true,
        thursday: true,
        friday: true,
        saturday: false,
        sunday: false,
      };
      const parsed = parseWorkingDaysConfig(fiveDayMap);
      expect(Array.from(parsed).sort()).toEqual([1, 2, 3, 4, 5]);
      expect(parseSaturdayPolicy(undefined, { saturday: "second_fourth_off" })).toBe("second_fourth_off");
    });

    it("respects tenant timezone boundaries when computing previous calendar month", () => {
      // 2026-04-01T00:30:00Z is April 1 06:00 in Asia/Kolkata (+05:30) -> previous month = 2026-03
      // but March 31 17:30 in America/Los_Angeles (-07:00) -> previous month = 2026-02
      const instant = new Date("2026-04-01T00:30:00.000Z");
      expect(getPreviousMonthWindow(instant, "Asia/Kolkata").label).toBe("2026-03");
      expect(getPreviousMonthWindow(instant, "America/Los_Angeles").label).toBe("2026-02");
    });

    it("computes accurate LOP with holidays, state/branch filtering, late/wfh, half-day, and leave overlap", () => {
      // March 2026, 5-day week (22 Mon-Fri days)
      // Mandatory public holiday on Wed 2026-03-04 (TN branch-1) -> 21 working days
      // Optional holiday on Thu 2026-03-05 -> NOT subtracted from mandatory working days
      // Other-state holiday on Fri 2026-03-06 (MH only) -> NOT subtracted for TN employee
      const result = computeEmployeeMonthlyReconciliation({
        tenantId: "t-1",
        employee: { id: "emp-1", branchId: "br-1", departmentId: "dep-1", state: "TN", workStateCode: "TN" },
        year: 2026,
        month: 3,
        policies: [{ isDefault: true, workingDays: "Mon,Tue,Wed,Thu,Fri" }],
        tenantTimeZone: "Asia/Kolkata",
        holidays: [
          { date: new Date(Date.UTC(2026, 2, 4)), type: "public", branchIds: ["br-1"], stateCodes: ["TN"], status: "active" },
          { date: new Date(Date.UTC(2026, 2, 5)), type: "optional", branchIds: [], stateCodes: [], status: "active" },
          { date: new Date(Date.UTC(2026, 2, 6)), type: "public", branchIds: [], stateCodes: ["MH"], status: "active" },
        ],
        attendances: [
          { status: "present", checkIn: new Date("2026-03-02T04:00:00Z") },
          { status: "late", checkIn: new Date("2026-03-03T05:00:00Z") },
          { status: "wfh", checkIn: null },
          { status: "half_day", checkIn: new Date("2026-03-09T04:00:00Z") },
        ],
        // Approved leave spanning Fri 2026-03-13 through Mon 2026-03-16 (Sat 14 & Sun 15 are off -> 2 leave working days!)
        approvedLeaves: [
          { startDate: new Date(Date.UTC(2026, 2, 13)), endDate: new Date(Date.UTC(2026, 2, 16)) },
        ],
      });

      expect(result.workingDays).toBe(21);
      expect(result.holidayDays).toBe(1);
      expect(result.presentDays).toBe(3); // present + late + wfh
      expect(result.halfDays).toBe(1);
      expect(result.leaveDays).toBe(2); // Fri 13 + Mon 16 (Sat/Sun excluded)
      expect(result.effectivePaidDays).toBe(5.5);
      expect(result.lopDays).toBe(15.5);
    });

    it("applies distinct tenant working-day configs inside computeLopSummary()", async () => {
      const mockDb = {
        tenant: { findMany: vi.fn().mockResolvedValue([{ id: "tenant-5day" }, { id: "tenant-6day" }]) },
        setting: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where.scopeId === "tenant-5day") {
              return [
                {
                  group: "tenant_system_settings",
                  key: "working_days",
                  value: JSON.stringify({
                    monday: true,
                    tuesday: true,
                    wednesday: true,
                    thursday: true,
                    friday: true,
                    saturday: false,
                    sunday: false,
                  }),
                },
                { group: "tenant_system_settings", key: "system", value: JSON.stringify({ timezone: "Asia/Kolkata" }) },
              ];
            }
            return [
              { group: "tenant_system_settings", key: "saturday_policy", value: "second_fourth_off" },
              { group: "tenant_system_settings", key: "system", value: JSON.stringify({ timezone: "Asia/Kolkata" }) },
            ];
          }),
        },
        attendancePolicy: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where.tenantId === "tenant-6day") {
              return [{ id: "pol-6", branchId: null, departmentId: null, isDefault: true, workingDays: "Mon,Tue,Wed,Thu,Fri,Sat" }];
            }
            return [];
          }),
        },
        holiday: { findMany: vi.fn().mockResolvedValue([]) },
        employee: {
          findMany: vi.fn().mockImplementation(async ({ where }: any) => [
            { id: `emp-${where.tenantId}`, branchId: null, departmentId: null, state: "TN", workStateCode: "TN" },
          ]),
        },
        attendance: { findMany: vi.fn().mockResolvedValue([]) },
        leaveRequest: { findMany: vi.fn().mockResolvedValue([]) },
      };

      const resolvedConfig = resolveEmployeeWorkingDaysConfig({
        policies: [],
        tenantWorkingDaysSetting: { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: false, sunday: false },
      });
      expect(resolvedConfig.source).toBe("tenant_system_settings");

      const summaries = await computeLopSummary({
        db: mockDb,
        referenceDate: new Date("2026-04-02T03:00:00Z"),
      });

      const s5 = summaries.find((s) => s.tenantId === "tenant-5day")!;
      const s6 = summaries.find((s) => s.tenantId === "tenant-6day")!;
      expect(s5.month).toBe("2026-03");
      expect(s5.workingDays).toBe(22);
      expect(s5.policySource).toBe("tenant_system_settings");
      expect(s6.month).toBe("2026-03");
      expect(s6.workingDays).toBe(24); // 26 Mon-Sat minus 2nd & 4th Saturdays
      expect(s6.saturdayPolicy).toBe("second_fourth_off");
      expect(s6.policySource).toBe("attendance_policy");
    });
  });

  // =========================================================================
  // FIX-039 — Employee Document Categories (Resume & Photograph)
  // =========================================================================
  describe("FIX-039: Employee Document Categories & Upload Security Validation", () => {
    it("accepts valid Resume uploads in PDF, DOC, and DOCX with authentic magic bytes", () => {
      expect(resolveCategoryUploadRule("Resume").categoryKey).toBe("resume");

      const pdfRes = validateDocumentUploadPayload({
        category: "Resume",
        fileName: "candidate-resume.pdf",
        fileType: "application/pdf",
        fileUrl: makeDataUri("application/pdf", VALID_PDF_BUF),
      });
      expect(pdfRes.valid).toBe(true);
      expect(pdfRes.detectedFormat).toBe("pdf");

      const docRes = validateDocumentUploadPayload({
        category: "Resume",
        fileName: "candidate-resume.doc",
        fileType: "application/msword",
        fileUrl: makeDataUri("application/msword", VALID_DOC_BUF),
      });
      expect(docRes.valid).toBe(true);
      expect(docRes.detectedFormat).toBe("doc");

      const docxRes = validateDocumentUploadPayload({
        category: "Resume",
        fileName: "candidate-resume.docx",
        fileType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        fileUrl: makeDataUri(
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          VALID_DOCX_BUF
        ),
      });
      expect(docxRes.valid).toBe(true);
      expect(docxRes.detectedFormat).toBe("docx");
    });

    it("rejects invalid Resume extensions, executable payloads, and MIME/magic-byte mismatches", () => {
      // Image extension under Resume
      const pngInResume = validateDocumentUploadPayload({
        category: "Resume",
        fileName: "headshot.png",
        fileType: "image/png",
        fileUrl: makeDataUri("image/png", VALID_PNG_BUF),
      });
      expect(pngInResume.valid).toBe(false);
      expect(pngInResume.code).toBe("INVALID_CATEGORY_EXTENSION");

      // Executable extension
      const exeRes = validateDocumentUploadPayload({
        category: "Resume",
        fileName: "resume.pdf.exe",
        fileType: "application/pdf",
      });
      expect(exeRes.valid).toBe(false);
      expect(exeRes.code).toBe("UNSAFE_DOCUMENT_EXTENSION");

      // MIME mismatch with extension
      const mimeMismatch = validateDocumentUploadPayload({
        category: "Resume",
        fileName: "resume.pdf",
        fileType: "application/msword",
      });
      expect(mimeMismatch.valid).toBe(false);
      expect(mimeMismatch.code).toBe("MIME_EXTENSION_MISMATCH");

      // Spoofed PDF claiming application/pdf but containing PNG bytes (untrusted client MIME)
      const spoofedPdf = validateDocumentUploadPayload({
        category: "Resume",
        fileName: "spoofed.pdf",
        fileType: "application/pdf",
        fileUrl: makeDataUri("application/pdf", VALID_PNG_BUF),
      });
      expect(spoofedPdf.valid).toBe(false);
      expect(spoofedPdf.code).toBe("INVALID_DOCUMENT_SIGNATURE");

      // Executable MZ header disguised as PDF
      const mzDisguised = validateDocumentUploadPayload({
        category: "Resume",
        fileName: "evil.pdf",
        fileType: "application/pdf",
        fileUrl: makeDataUri("application/pdf", FAKE_EXE_BUF),
      });
      expect(mzDisguised.valid).toBe(false);
      expect(mzDisguised.code).toBe("EXECUTABLE_PAYLOAD_BLOCKED");
    });

    it("accepts valid Photograph uploads (JPG, JPEG, PNG, WEBP) and rejects PDF/SVG/oversized files", () => {
      expect(resolveCategoryUploadRule("Photograph").categoryKey).toBe("photograph");

      for (const [fileName, mime, buf] of [
        ["photo.jpg", "image/jpeg", VALID_JPG_BUF],
        ["photo.jpeg", "image/jpeg", VALID_JPG_BUF],
        ["photo.png", "image/png", VALID_PNG_BUF],
        ["photo.webp", "image/webp", VALID_WEBP_BUF],
      ] as const) {
        const res = validateDocumentUploadPayload({
          category: "Photograph",
          fileName,
          fileType: mime,
          fileUrl: makeDataUri(mime, buf),
        });
        expect(res.valid, `${fileName} should be valid`).toBe(true);
      }

      // PDF rejected for Photograph
      const pdfInPhoto = validateDocumentUploadPayload({
        category: "Photograph",
        fileName: "scan.pdf",
        fileType: "application/pdf",
        fileUrl: makeDataUri("application/pdf", VALID_PDF_BUF),
      });
      expect(pdfInPhoto.valid).toBe(false);
      expect(pdfInPhoto.code).toBe("INVALID_CATEGORY_EXTENSION");

      // SVG blocked
      const svgPhoto = validateDocumentUploadPayload({
        category: "Photograph",
        fileName: "xss.svg",
        fileType: "image/svg+xml",
      });
      expect(svgPhoto.valid).toBe(false);
      expect(svgPhoto.code).toBe("UNSAFE_DOCUMENT_EXTENSION");

      // Oversized > 10 MB rejected with 413
      const hugeBuf = Buffer.alloc(10 * 1024 * 1024 + 64, 0x00);
      VALID_PNG_BUF.copy(hugeBuf, 0);
      const oversizeRes = validateDocumentUploadPayload({
        category: "Photograph",
        fileName: "huge.png",
        fileType: "image/png",
        fileBuffer: hugeBuf,
      });
      expect(oversizeRes.valid).toBe(false);
      expect(oversizeRes.statusCode).toBe(413);
      expect(oversizeRes.code).toBe("DOCUMENT_TOO_LARGE");
    });

    it("enforces employee ownership and cross-tenant isolation guards in documents.routes.ts", () => {
      const src = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/routes/documents.routes.ts"),
        "utf8"
      );
      expect(src).toContain("validateDocumentUploadPayload");
      expect(src).toContain("DOCUMENT_ACCESS_DENIED");
      expect(src).toContain("CROSS_TENANT_EMPLOYEE_FORBIDDEN");
      expect(src).toContain("CROSS_TENANT_SHARING_FORBIDDEN");
    });
  });

  // =========================================================================
  // FIX-062 — Read-Only ATS Rehire Warning
  // =========================================================================
  describe("FIX-062: Read-Only ATS Rehire Warning & Privacy Protection", () => {
    const history: TenantRehireHistoryRecord[] = [
      {
        tenantId: "tenant-a",
        employeeId: "emp-eligible",
        employeeCode: "EMP-1001",
        emails: ["anita.sharma@former.test"],
        phones: ["+91-9876543210"],
        rehireEligibility: "eligible",
        lastWorkingDay: "2024-08-31",
        source: "exit_intelligence",
      },
      {
        tenantId: "tenant-a",
        employeeId: "emp-dnr",
        employeeCode: "EMP-1002",
        emails: ["rohit.verma@former.test"],
        phones: ["+91-9123456789"],
        rehireEligibility: "not_eligible",
        lastWorkingDay: "2025-01-15",
        source: "exit_intelligence",
      },
      {
        tenantId: "tenant-a",
        employeeId: "emp-dup-1",
        employeeCode: "EMP-1003",
        emails: ["shared.contact@former.test"],
        phones: ["9000011111"],
        rehireEligibility: "eligible",
        lastWorkingDay: "2023-05-01",
        source: "exit_intelligence",
      },
      {
        tenantId: "tenant-a",
        employeeId: "emp-dup-2",
        employeeCode: "EMP-1004",
        emails: ["other.email@former.test"],
        phones: ["+91 90000 11111"],
        rehireEligibility: "conditional",
        lastWorkingDay: "2024-02-20",
        source: "exit_intelligence",
      },
      {
        tenantId: "tenant-b",
        employeeId: "emp-other-tenant",
        employeeCode: "EMP-B999",
        emails: ["cross.tenant@former.test"],
        phones: ["9999988888"],
        rehireEligibility: "not_eligible",
        lastWorkingDay: "2025-03-01",
        source: "exit_intelligence",
      },
    ];

    it("preserves legacy checkCandidateRehireWarning() backward compatibility", () => {
      const legacy = checkCandidateRehireWarning(
        { email: "rohit.verma@former.test" },
        [{ employeeCode: "EMP-1002", email: "rohit.verma@former.test", rehireEligible: false, exitReason: "Policy" }]
      );
      expect(legacy.matched).toBe(true);
      expect(legacy.rehireEligible).toBe(false);
    });

    it("classifies eligible, restricted, no-match, and multiple historical matches accurately", () => {
      const eligible = evaluateCandidateRehireScreening(
        { tenantId: "tenant-a", email: "ANITA.SHARMA@former.test" },
        history
      );
      expect(eligible.state).toBe("former_employee_eligible");
      expect(eligible.matched).toBe(true);
      expect(eligible.rehireEligible).toBe(true);
      expect(eligible.requiresManualHrReview).toBe(false);
      expect(eligible.formerEmployeeCode).toBe("EMP-1001");
      expect(eligible.readOnly).toBe(true);

      const restricted = evaluateCandidateRehireScreening(
        { tenantId: "tenant-a", phone: "9123456789" },
        history
      );
      expect(restricted.state).toBe("rehire_restricted");
      expect(restricted.matched).toBe(true);
      expect(restricted.rehireEligible).toBe(false);
      expect(restricted.requiresManualHrReview).toBe(true);
      expect(restricted.matchBasis).toBe("phone");

      const none = evaluateCandidateRehireScreening(
        { tenantId: "tenant-a", email: "brand.new@candidate.test", phone: "7777766666" },
        history
      );
      expect(none.state).toBe("none");
      expect(none.matched).toBe(false);
      expect(none.matchCount).toBe(0);

      const multi = evaluateCandidateRehireScreening(
        { tenantId: "tenant-a", email: "shared.contact@former.test", phone: "+919000011111" },
        history
      );
      expect(multi.state).toBe("manual_verification_required");
      expect(multi.matchCount).toBe(2);
      expect(multi.requiresManualHrReview).toBe(true);
      expect(multi.matchBasis).toBe("email_and_phone");
    });

    it("prevents cross-tenant matches, gates unauthorized roles, handles missing history, and strips sensitive PII", async () => {
      // Cross-tenant isolation
      const crossTenant = evaluateCandidateRehireScreening(
        { tenantId: "tenant-a", email: "cross.tenant@former.test", phone: "9999988888" },
        history
      );
      expect(crossTenant.matched).toBe(false);
      expect(crossTenant.state).toBe("none");

      // Role visibility
      expect(hasRehireScreeningVisibility({ roles: ["hr_admin"] })).toBe(true);
      expect(hasRehireScreeningVisibility({ roles: ["recruiter"] })).toBe(true);
      expect(hasRehireScreeningVisibility({ roles: ["employee"] })).toBe(false);
      expect(hasRehireScreeningVisibility({ roles: ["finance_viewer"] })).toBe(false);
      expect(hasRehireScreeningVisibility(null)).toBe(false);

      // Missing historical data handled safely
      const emptyLoaded = await loadTenantRehireHistory(
        {
          exitIntelligenceRecord: { findMany: vi.fn().mockResolvedValue([]) },
          employee: { findMany: vi.fn().mockResolvedValue([]) },
          employeeExit: { findMany: vi.fn().mockResolvedValue([]) },
        },
        "tenant-empty"
      );
      expect(emptyLoaded).toEqual([]);
      expect(evaluateCandidateRehireScreening({ tenantId: "tenant-empty", email: "x@y.com" }, emptyLoaded).state).toBe(
        "none"
      );

      // Privacy guarantee: response object never contains PAN, Aadhaar, bank, salary, or free-text exit notes
      const restricted = evaluateCandidateRehireScreening(
        { tenantId: "tenant-a", email: "rohit.verma@former.test" },
        history
      );
      const keys = Object.keys(restricted);
      for (const forbidden of ["pan", "aadhaar", "bankAccount", "bankIfsc", "salary", "rehireNotes", "exitReason"]) {
        expect(keys).not.toContain(forbidden);
      }
    });
  });

  // =========================================================================
  // FIX-071 — Canonical Route Contracts, Auth/RBAC & Legacy Preservation
  // =========================================================================
  describe("FIX-071: Canonical Endpoint Parity, Auth/RBAC & Legacy Preservation", () => {
    it("registers all canonical endpoints for the 9 migrated CMS callers without deleting legacy mounts", () => {
      const hrPayrollSrc = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/routes/hr-payroll.routes.ts"),
        "utf8"
      );
      const hrAssetsSrc = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/routes/hr-assets.routes.ts"),
        "utf8"
      );
      const hrTrainingSrc = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/routes/hr-training.routes.ts"),
        "utf8"
      );
      const indexSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/index.ts"), "utf8");

      // Canonical HR Payroll routes
      expect(hrPayrollSrc).toContain('hrPayrollRouter.use("/cycles", payrollCyclesRouter)');
      expect(hrPayrollSrc).toContain('hrPayrollRouter.get("/runs"');
      expect(hrPayrollSrc).toContain('hrPayrollRouter.get("/salary-structures"');
      expect(hrPayrollSrc).toContain('hrPayrollRouter.post("/salary-structures/preview"');
      expect(hrPayrollSrc).toContain('hrPayrollRouter.get("/salary-components"');
      expect(hrPayrollSrc).toContain('hrPayrollRouter.get("/people/leave-payroll-impact"');

      // Canonical HR Assets disposals registered BEFORE /:id
      const disposalsIdx = hrAssetsSrc.indexOf('hrAssetsRouter.get("/disposals"');
      const paramIdIdx = hrAssetsSrc.indexOf('hrAssetsRouter.get("/:id"');
      expect(disposalsIdx).toBeGreaterThan(-1);
      expect(paramIdIdx).toBeGreaterThan(disposalsIdx);
      expect(hrAssetsSrc).toContain('hrAssetsRouter.post("/disposals"');
      expect(hrAssetsSrc).toContain('hrAssetsRouter.post("/disposals/:id/approve"');

      // Canonical HR Training routes
      expect(hrTrainingSrc).toContain('hrTrainingRouter.get("/courses"');
      expect(hrTrainingSrc).toContain('hrTrainingRouter.get("/enrollments"');
      expect(hrTrainingSrc).toContain('hrTrainingRouter.get("/summary"');
      expect(hrTrainingSrc).toContain('hrTrainingRouter.get("/certifications"');
      expect(hrTrainingSrc).toContain('hrTrainingRouter.post("/certifications"');
      expect(hrTrainingSrc).toContain('hrTrainingRouter.delete("/certifications/:id"');
      expect(hrTrainingSrc).toContain('hrTrainingRouter.get("/analytics/export"');

      // Legacy routes MUST remain mounted and google-leads.routes.ts MUST remain intact
      expect(indexSrc).toContain('"/api/payroll"');
      expect(indexSrc).toContain('"/api/payroll/suite"');
      expect(indexSrc).toContain('"/api/payroll/cycles"');
      expect(indexSrc).toContain('"/api/assets"');
      expect(indexSrc).toContain('"/api/training"');
      expect(fs.existsSync(path.join(REPO_ROOT, "server/src/routes/google-leads.routes.ts"))).toBe(true);
    });

    it("preserves PaydeskPayrollService.runAutopilotTickForAllTenants() and its cron wiring", () => {
      expect(typeof PaydeskPayrollService.runAutopilotTickForAllTenants).toBe("function");
      const indexSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/index.ts"), "utf8");
      expect(indexSrc).toContain("runAutopilotTickForAllTenants");
    });

    it("enforces authentication (401) and role authorization (403) on canonical payroll, assets, and training routers", async () => {
      const { hrPayrollRouter } = await import("../routes/hr-payroll.routes");
      const { hrAssetsRouter } = await import("../routes/hr-assets.routes");
      const { hrTrainingRouter } = await import("../routes/hr-training.routes");

      const app = express();
      app.use(express.json());
      app.use("/api/v1/hr/payroll", hrPayrollRouter);
      app.use("/api/v1/hr/assets", hrAssetsRouter);
      app.use("/api/hr/training", hrTrainingRouter);

      // Unauthenticated requests MUST fail with 401
      const unauthChecks = await Promise.all([
        request(app).get("/api/v1/hr/payroll/runs"),
        request(app).get("/api/v1/hr/payroll/cycles"),
        request(app).get("/api/v1/hr/payroll/salary-structures"),
        request(app).get("/api/v1/hr/payroll/people/leave-payroll-impact"),
        request(app).get("/api/v1/hr/assets/disposals"),
        request(app).get("/api/hr/training/certifications"),
        request(app).get("/api/hr/training/summary"),
        request(app).get("/api/hr/training/analytics/export?format=csv"),
      ]);
      for (const r of unauthChecks) {
        expect(r.status).toBe(401);
      }

      // Authenticated non-admin employee MUST be blocked (403) on admin payroll/asset/training cert endpoints
      const { rawPrisma } = await import("../prisma");
      const sessionSpy = vi.spyOn(rawPrisma.deviceSession, "findUnique").mockImplementation(async ({ where }: any) => {
        if (where?.id === "sess-rbac-emp") {
          return {
            id: "sess-rbac-emp",
            userId: "emp-rbac-test",
            tenantId: "tenant-rbac",
            revoked: false,
            expiresAt: new Date(Date.now() + 3600_000),
          } as any;
        }
        if (where?.id === "sess-rbac-hr") {
          return {
            id: "sess-rbac-hr",
            userId: "hr-rbac-test",
            tenantId: "tenant-rbac",
            revoked: false,
            expiresAt: new Date(Date.now() + 3600_000),
          } as any;
        }
        return null;
      });
      const touchSpy = vi.spyOn(rawPrisma.deviceSession, "updateMany").mockResolvedValue({ count: 1 } as any);
      const tenantSpy = vi.spyOn(rawPrisma.tenant, "findUnique").mockResolvedValue({
        id: "tenant-rbac",
        slug: "rbac-test",
        status: "active",
      } as any);
      const empFindSpy = vi.spyOn(rawPrisma.employee, "findFirst").mockResolvedValue({
        id: "hr-row-1",
      } as any);

      try {
        const secret = process.env.JWT_SECRET || "dev-only-jwt-secret-key-change-in-production";
        const empToken = jwt.sign(
          {
            userId: "emp-rbac-test",
            email: "emp.rbac@acme.test",
            tenantId: "tenant-rbac",
            sessionId: "sess-rbac-emp",
            roles: ["employee"],
            permissions: [],
          },
          secret,
          { expiresIn: "15m" }
        );
        const hrToken = jwt.sign(
          {
            userId: "hr-rbac-test",
            email: "hr.rbac@acme.test",
            tenantId: "tenant-rbac",
            sessionId: "sess-rbac-hr",
            roles: ["hr_admin"],
            permissions: ["*"],
          },
          secret,
          { expiresIn: "15m" }
        );

        // Seed authAccountCache with `${userId}:${tenantId}` key matching auth.ts
        const expiresAt = Date.now() + 60_000;
        authAccountCache.set("emp-rbac-test:tenant-rbac", {
          account: {
            id: "emp-rbac-test",
            email: "emp.rbac@acme.test",
            isActive: true,
            profile: { tenantId: "tenant-rbac", fullName: "Emp RBAC" },
            roles: [{ role: "employee", tenantId: "tenant-rbac" }],
            employees: [{ id: "emp-row-1", tenantId: "tenant-rbac", status: "active" }],
            workspaceRoleAssignments: [],
          },
          userPermissions: [],
          deniedPermissions: [],
          permissionScopes: {},
          permissionVersion: 1,
          roleAssignmentLoaded: true,
          isWorkspaceDisabled: false,
          expiresAt,
        });
        authAccountCache.set("hr-rbac-test:tenant-rbac", {
          account: {
            id: "hr-rbac-test",
            email: "hr.rbac@acme.test",
            isActive: true,
            profile: { tenantId: "tenant-rbac", fullName: "HR RBAC" },
            roles: [{ role: "hr_admin", tenantId: "tenant-rbac" }],
            employees: [{ id: "hr-row-1", tenantId: "tenant-rbac", status: "active" }],
            workspaceRoleAssignments: [],
          },
          userPermissions: ["*"],
          deniedPermissions: [],
          permissionScopes: {},
          permissionVersion: 1,
          roleAssignmentLoaded: true,
          isWorkspaceDisabled: false,
          expiresAt,
        });

        const rbacChecks = await Promise.all([
          request(app).get("/api/v1/hr/payroll/runs").set("Authorization", `Bearer ${empToken}`),
          request(app).get("/api/v1/hr/payroll/salary-structures").set("Authorization", `Bearer ${empToken}`),
          request(app).get("/api/v1/hr/assets/disposals").set("Authorization", `Bearer ${empToken}`),
          request(app)
            .post("/api/hr/training/certifications")
            .set("Authorization", `Bearer ${empToken}`)
            .send({ employeeId: "e1", courseId: "c1" }),
        ]);
        for (const r of rbacChecks) {
          expect(r.status).toBe(403);
        }

        // Live contract check on canonical POST /api/v1/hr/payroll/salary-structures/preview (no DB needed)
        const previewRes = await request(app)
          .post("/api/v1/hr/payroll/salary-structures/preview")
          .set("Authorization", `Bearer ${hrToken}`)
          .send({
            ctcMonthly: 60000,
            state: "TN",
            items: [
              { code: "BASIC", name: "Basic Salary", type: "earning", calculationType: "percentage_of_ctc", value: 50 },
              { code: "HRA", name: "HRA", type: "earning", calculationType: "percentage_of_ctc", value: 20 },
            ],
          });
        expect(previewRes.status).toBe(200);
        expect(previewRes.body?.monthlyCtc).toBe(60000);
        expect(previewRes.body?.annualCtc).toBe(720000);
        expect(previewRes.body?.breakdown).toBeDefined();

        // Invalid CTC returns 400 cleanly
        const badPreviewRes = await request(app)
          .post("/api/v1/hr/payroll/salary-structures/preview")
          .set("Authorization", `Bearer ${hrToken}`)
          .send({ ctcMonthly: -500 });
        expect(badPreviewRes.status).toBe(400);

        // Live POST /api/documents validation against documentsRouter (invalid Resume format & spoofed bytes rejected 400)
        const { documentsRouter } = await import("../routes/documents.routes");
        const docApp = express();
        docApp.use(express.json({ limit: "15mb" }));
        docApp.use("/api/documents", documentsRouter);

        const badResumeHttp = await request(docApp)
          .post("/api/documents")
          .set("Authorization", `Bearer ${hrToken}`)
          .send({
            title: "Applicant Resume",
            category: "Resume",
            fileName: "spoof.pdf",
            fileType: "application/pdf",
            fileUrl: makeDataUri("application/pdf", VALID_PNG_BUF),
          });
        expect(badResumeHttp.status).toBe(400);
        expect(badResumeHttp.body?.code).toBe("INVALID_DOCUMENT_SIGNATURE");

        const badPhotoHttp = await request(docApp)
          .post("/api/documents")
          .set("Authorization", `Bearer ${hrToken}`)
          .send({
            title: "Employee Photo",
            category: "Photograph",
            fileName: "wrong.pdf",
            fileType: "application/pdf",
            fileUrl: makeDataUri("application/pdf", VALID_PDF_BUF),
          });
        expect(badPhotoHttp.status).toBe(400);
        expect(badPhotoHttp.body?.code).toBe("INVALID_CATEGORY_EXTENSION");
      } finally {
        sessionSpy.mockRestore();
        touchSpy.mockRestore();
        tenantSpy.mockRestore();
        empFindSpy.mockRestore();
        invalidateAuthCache();
      }
    });
  });
});
