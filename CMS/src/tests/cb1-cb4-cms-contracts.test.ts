import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import {
  EMPLOYEE_DOCUMENT_CATEGORIES,
  getAcceptAttributeForCategory,
  getAllowedFormatSummaryForCategory,
  getDocumentCategoryByName,
  validateClientDocumentFile,
} from "../lib/constants/employee-documents";
import {
  getRehireWarningPresentation,
  type CandidateRehireScreening,
} from "../app/(workspace)/hr/recruitment/_components/rehire-warning-badge";

const CMS_ROOT = path.resolve(__dirname, "../..");

describe("CB-1 + CB-4 CMS Contracts (FIX-039, FIX-062, FIX-071)", () => {
  describe("FIX-039: Employee Document Categories (Resume & Photograph)", () => {
    it("exposes Resume and Photograph categories with exact allowed formats", () => {
      const resume = getDocumentCategoryByName("Resume");
      const photo = getDocumentCategoryByName("Photograph");

      expect(resume).toBeDefined();
      expect(resume?.allowedExtensions).toEqual([".pdf", ".doc", ".docx"]);
      expect(getAcceptAttributeForCategory("Resume")).toBe(".pdf,.doc,.docx");
      expect(getAllowedFormatSummaryForCategory("Resume")).toBe("PDF, DOC, DOCX");

      expect(photo).toBeDefined();
      expect(photo?.allowedExtensions).toEqual([".jpg", ".jpeg", ".png", ".webp"]);
      expect(getAcceptAttributeForCategory("Photograph")).toBe(".jpg,.jpeg,.png,.webp");
      expect(getAllowedFormatSummaryForCategory("Photograph")).toBe("JPG, JPEG, PNG, WEBP");

      expect(EMPLOYEE_DOCUMENT_CATEGORIES.some((c) => c.name === "Resume")).toBe(true);
      expect(EMPLOYEE_DOCUMENT_CATEGORIES.some((c) => c.name === "Photograph")).toBe(true);
    });

    it("validates client-side file selections for Resume and Photograph", () => {
      expect(
        validateClientDocumentFile("Resume", {
          name: "jane-doe.pdf",
          type: "application/pdf",
          size: 250_000,
        }).valid
      ).toBe(true);

      expect(
        validateClientDocumentFile("Resume", {
          name: "selfie.jpg",
          type: "image/jpeg",
          size: 120_000,
        }).valid
      ).toBe(false);

      expect(
        validateClientDocumentFile("Photograph", {
          name: "passport.webp",
          type: "image/webp",
          size: 180_000,
        }).valid
      ).toBe(true);

      expect(
        validateClientDocumentFile("Photograph", {
          name: "cv.docx",
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          size: 180_000,
        }).valid
      ).toBe(false);

      expect(
        validateClientDocumentFile("Photograph", {
          name: "huge.png",
          type: "image/png",
          size: 12 * 1024 * 1024,
        }).valid
      ).toBe(false);
    });

    it("wires dynamic category accept filters in Employee Create and Edit pages", () => {
      const createSrc = fs.readFileSync(
        path.join(CMS_ROOT, "src/app/(workspace)/hr/employees/new/page.tsx"),
        "utf8"
      );
      const editSrc = fs.readFileSync(
        path.join(CMS_ROOT, "src/app/(workspace)/hr/employees/[id]/edit/page.tsx"),
        "utf8"
      );

      expect(createSrc).toContain("getAcceptAttributeForCategory");
      expect(createSrc).toContain("validateClientDocumentFile");
      expect(editSrc).toContain("getAcceptAttributeForCategory");
      expect(editSrc).toContain("validateClientDocumentFile");
    });
  });

  describe("FIX-062: Candidate Rehire Warning UI Presentation", () => {
    const base: Omit<CandidateRehireScreening, "state" | "matched" | "rehireEligible" | "requiresManualHrReview" | "label" | "message"> = {
      matchCount: 1,
      matchBasis: "email",
      formerEmployeeCode: "EMP-042",
      lastWorkingDate: "2024-11-30",
      readOnly: true,
    };

    it("returns null for unmatched / none state and renders high-contrast states for matched records", () => {
      expect(getRehireWarningPresentation(null)).toBeNull();
      expect(
        getRehireWarningPresentation({
          ...base,
          state: "none",
          matched: false,
          rehireEligible: null,
          requiresManualHrReview: false,
          label: "No rehire warning",
          message: "No match",
        })
      ).toBeNull();

      const restricted = getRehireWarningPresentation({
        ...base,
        state: "rehire_restricted",
        matched: true,
        rehireEligible: false,
        requiresManualHrReview: true,
        label: "Rehire eligibility restricted",
        message: "Restricted",
      });
      expect(restricted?.shortLabel).toBe("Rehire Restricted");
      expect(restricted?.heading).toBe("Rehire Eligibility Restricted");

      const manual = getRehireWarningPresentation({
        ...base,
        state: "manual_verification_required",
        matched: true,
        rehireEligible: null,
        requiresManualHrReview: true,
        label: "Manual HR verification required",
        message: "Manual check",
      });
      expect(manual?.shortLabel).toBe("HR Rehire Review");

      const eligible = getRehireWarningPresentation({
        ...base,
        state: "former_employee_eligible",
        matched: true,
        rehireEligible: true,
        requiresManualHrReview: false,
        label: "Potential former employee match",
        message: "Eligible",
      });
      expect(eligible?.shortLabel).toBe("Former Employee");
    });

    it("integrates RehireWarningBadge in Candidate list/kanban and RehireWarningBanner in Candidate detail", () => {
      const listSrc = fs.readFileSync(
        path.join(CMS_ROOT, "src/app/(workspace)/hr/recruitment/candidates/page.tsx"),
        "utf8"
      );
      const detailSrc = fs.readFileSync(
        path.join(CMS_ROOT, "src/app/(workspace)/hr/recruitment/candidates/[id]/page.tsx"),
        "utf8"
      );

      expect(listSrc).toContain("RehireWarningBadge");
      expect(detailSrc).toContain("RehireWarningBanner");
    });
  });

  describe("FIX-071: Nine Migrated CMS Callers Use Canonical Endpoints", () => {
    const cases: Array<{
      label: string;
      relPath: string;
      requiredCanonical: string[];
      forbiddenLegacy: RegExp[];
    }> = [
      {
        label: "1. Analytics page (/api/v1/hr/payroll/runs)",
        relPath: "src/app/(workspace)/analytics/page.tsx",
        requiredCanonical: ["/api/v1/hr/payroll/runs"],
        forbiddenLegacy: [/["'`]\/api\/payroll\/runs/],
      },
      {
        label: "2. Payroll Command Hub (/api/v1/hr/payroll/cycles)",
        relPath: "src/app/(workspace)/hr/payroll/command-hub/page.tsx",
        requiredCanonical: ["/api/v1/hr/payroll/cycles"],
        forbiddenLegacy: [/["'`]\/api\/payroll\/cycles/],
      },
      {
        label: "3. Employee Salaries (/api/v1/hr/payroll/salary-structures)",
        relPath: "src/app/(workspace)/hr/payroll/employee-salaries/page.tsx",
        requiredCanonical: ["/api/v1/hr/payroll/salary-structures"],
        forbiddenLegacy: [/["'`]\/api\/payroll\/salary-structures/],
      },
      {
        label: "4. Payroll Structures (/api/v1/hr/payroll/salary-structures & salary-components)",
        relPath: "src/app/(workspace)/hr/payroll/structures/page.tsx",
        requiredCanonical: [
          "/api/v1/hr/payroll/salary-structures",
          "/api/v1/hr/payroll/salary-components",
          "/api/v1/hr/payroll/salary-structures/preview",
        ],
        forbiddenLegacy: [/["'`]\/api\/payroll\/salary-structures/, /["'`]\/api\/payroll\/salary-components/],
      },
      {
        label: "5 & 6. Step 1 Verify Inputs (salary-structures + leave-payroll-impact)",
        relPath: "src/app/(workspace)/hr/payroll/_tabs/step1-verify-inputs.tsx",
        requiredCanonical: [
          "/api/v1/hr/payroll/salary-structures",
          "/api/v1/hr/payroll/people/leave-payroll-impact",
        ],
        forbiddenLegacy: [/["'`]\/api\/payroll\/salary-structures/, /\/api\/payroll\/suite\/people\/leave-payroll-impact/],
      },
      {
        label: "7. Asset Disposal (/api/v1/hr/assets & /api/v1/hr/assets/disposals)",
        relPath: "src/app/(workspace)/disposal/page.tsx",
        requiredCanonical: [
          "/api/v1/hr/assets/disposals",
          '"/api/v1/hr/assets"',
        ],
        forbiddenLegacy: [/["'`]\/api\/assets(["'`/])/],
      },
      {
        label: "8. HR Training Certifications (/api/hr/training/certifications & /courses)",
        relPath: "src/app/(workspace)/hr/training/certifications/page.tsx",
        requiredCanonical: [
          "/api/hr/training/certifications",
          "/api/hr/training/courses",
        ],
        forbiddenLegacy: [/["'`]\/api\/training\//],
      },
      {
        label: "9. Learning Analytics (/api/hr/training/summary, /enrollments, /analytics/export)",
        relPath: "src/app/(workspace)/learning-analytics/page.tsx",
        requiredCanonical: [
          "/hr/training/analytics/export",
          "/api/hr/training/summary",
          "/api/hr/training/enrollments",
        ],
        forbiddenLegacy: [/["'`]\/training\/summary/, /["'`]\/training\/enrollments/, /\$\{API_URL\}\/training\//],
      },
    ];

    for (const tc of cases) {
      it(tc.label, () => {
        const fullPath = path.join(CMS_ROOT, tc.relPath);
        expect(fs.existsSync(fullPath), `${tc.relPath} must remain present`).toBe(true);
        const src = fs.readFileSync(fullPath, "utf8");
        for (const reqStr of tc.requiredCanonical) {
          expect(src).toContain(reqStr);
        }
        for (const rx of tc.forbiddenLegacy) {
          expect(src).not.toMatch(rx);
        }
      });
    }
  });
});
