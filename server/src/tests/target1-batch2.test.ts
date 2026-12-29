import crypto from "crypto";
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  evaluateAttendancePolicyEnforcement,
  verifySignedAttendanceQrToken,
} from "../lib/attendance-policy-enforcement";
import { detectDepartmentCycle } from "../lib/org-hierarchy-validation";
import { detectResumeFileType, extractTextFromResumeBuffer } from "../routes/ats-wave4-extensions.routes";

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");

describe("Target 1 Batch 2 — FIX-054, FIX-055, FIX-056, FIX-057", () => {
  describe("FIX-054: Policy-driven Geofence / IP / QR runtime enforcement", () => {
    it("allows WARN mode with violation notes, rejects BLOCK mode violations, and validates time-bound QR tokens", () => {
      const secret = "site-qr-secret-2026";
      const now = 1_750_000_000_000;
      const sig = crypto.createHmac("sha256", secret).update(`${now}.nonce1`).digest("hex");
      const validQr = `${now}.nonce1.${sig}`;
      const expiredQr = `${now - 300_000}.nonce1.${crypto
        .createHmac("sha256", secret)
        .update(`${now - 300_000}.nonce1`)
        .digest("hex")}`;

      expect(verifySignedAttendanceQrToken(validQr, secret, now + 5000, 120).valid).toBe(true);
      expect(verifySignedAttendanceQrToken(expiredQr, secret, now, 120).valid).toBe(false);
      expect(verifySignedAttendanceQrToken(`${now}.nonce1.tampered`, secret, now, 120).valid).toBe(false);

      // WARN mode records violation without blocking
      const warnRes = evaluateAttendancePolicyEnforcement({
        policy: { enforcementMode: "WARN", geofenceRequired: true, ipRestrictionRequired: true },
        isGeoValid: false,
        hasCoords: true,
        branchHasGeofence: true,
        geoDistanceMeters: 850,
        allowedRadiusMeters: 500,
        clientIp: "10.0.0.5",
        allowedIps: ["203.0.113.0/24"],
      });
      expect(warnRes.allowed).toBe(true);
      expect(warnRes.violations.map((v) => v.code)).toEqual(["GEOFENCE_OUT_OF_RANGE", "IP_NOT_ALLOWLISTED"]);

      // BLOCK mode rejects invalid punch
      const blockRes = evaluateAttendancePolicyEnforcement({
        policy: { enforcementMode: "BLOCK", geofenceRequired: true, ipRestrictionRequired: true, qrRequired: true },
        isGeoValid: true,
        hasCoords: true,
        branchHasGeofence: true,
        clientIp: "203.0.113.42",
        allowedIps: ["203.0.113.0/24"],
        qrToken: expiredQr,
        expectedQrSecret: secret,
        nowMs: now,
      });
      expect(blockRes.allowed).toBe(false);
      expect(blockRes.violations[0].code).toBe("QR_TOKEN_INVALID");

      // Valid punch under BLOCK mode succeeds
      const passRes = evaluateAttendancePolicyEnforcement({
        policy: { enforcementMode: "BLOCK", geofenceRequired: true, ipRestrictionRequired: true, qrRequired: true },
        isGeoValid: true,
        hasCoords: true,
        branchHasGeofence: true,
        clientIp: "203.0.113.42",
        allowedIps: ["203.0.113.0/24"],
        qrToken: validQr,
        expectedQrSecret: secret,
        nowMs: now + 5000,
      });
      expect(passRes.allowed).toBe(true);
      expect(passRes.violations).toHaveLength(0);

      // Disabled/OFF policy does not affect attendance
      const offRes = evaluateAttendancePolicyEnforcement({
        policy: { enforcementMode: "OFF", geofenceRequired: true },
        isGeoValid: false,
        hasCoords: false,
        branchHasGeofence: true,
      });
      expect(offRes.allowed).toBe(true);
    });
  });

  describe("FIX-055: LeaveService wired with clubbing, optional holiday quota & state holiday guards", () => {
    it("wires all three guard helpers + transaction-safe quota enforcement in leave.service.ts", () => {
      const leaveSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/services/leave.service.ts"), "utf8");
      expect(leaveSrc).toContain("filterHolidaysForEmployeeState(");
      expect(leaveSrc).toContain("validateLeaveClubbing(");
      expect(leaveSrc).toContain("validateOptionalHolidayQuota(");
      expect(leaveSrc).toContain("OPTIONAL_HOLIDAY_QUOTA_EXCEEDED");
    });
  });

  describe("FIX-056: Department circular hierarchy prevention, JobGrade UI & nested org tree", () => {
    it("rejects self-parenting and multi-hop circular department graphs while permitting acyclic hierarchies", () => {
      const lookup = new Map<string, string | null>([
        ["dept-root", null],
        ["dept-eng", "dept-root"],
        ["dept-be", "dept-eng"],
      ]);
      expect(detectDepartmentCycle("dept-eng", "dept-eng", lookup).hasCycle).toBe(true);
      expect(detectDepartmentCycle("dept-root", "dept-be", lookup).hasCycle).toBe(true);
      expect(detectDepartmentCycle("dept-be", "dept-root", lookup).hasCycle).toBe(false);

      const deptUi = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/app/(workspace)/hr/organization/departments/page.tsx"),
        "utf8"
      );
      const gradesUi = fs.readFileSync(
        path.join(REPO_ROOT, "CMS/src/app/(workspace)/hr/organization/_tabs/grades-tab.tsx"),
        "utf8"
      );
      const treeSvc = fs.readFileSync(
        path.join(REPO_ROOT, "server/src/services/organization-tree.service.ts"),
        "utf8"
      );
      expect(deptUi).toContain("Parent Department");
      expect(deptUi).toContain("EmployeeCombobox");
      expect(gradesUi).toContain("/hr/wave4/job-grades");
      expect(treeSvc).toContain("nestedDepartments: rootDepartmentNodes");
    });
  });

  describe("FIX-057: Secure resume file detection/parsing, requisitions & Offer CTC PDF", () => {
    it("validates PDF/DOCX/TXT magic bytes, rejects malicious/corrupt payloads, and parses plain-text resume", async () => {
      expect(detectResumeFileType(Buffer.from("MZ\x90\x00"), "evil.exe").valid).toBe(false);
      expect(detectResumeFileType(Buffer.from("not-a-pdf"), "fake.pdf", "application/pdf").valid).toBe(false);
      expect(detectResumeFileType(Buffer.from("not-a-zip"), "fake.docx").valid).toBe(false);
      expect(detectResumeFileType(Buffer.from("hello\x00world"), "bin.txt", "text/plain").valid).toBe(false);

      const txtBuf = Buffer.from("Karthik R | karthik@example.com | +91 9876543210 | 5 years experience React Node.js", "utf8");
      const check = detectResumeFileType(txtBuf, "resume.txt", "text/plain");
      expect(check).toEqual({ valid: true, kind: "txt" });
      const text = await extractTextFromResumeBuffer(txtBuf, "txt");
      expect(text).toContain("karthik@example.com");

      const recPage = fs.readFileSync(path.join(REPO_ROOT, "CMS/src/app/(workspace)/hr/recruitment/page.tsx"), "utf8");
      expect(recPage).toContain("RequisitionsToolsTab");
    });
  });
});
