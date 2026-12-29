import { describe, it, expect, vi } from "vitest";
import fs from "fs";
import path from "path";
import { RecruitmentService } from "../services/recruitment.service";

describe("Target 1 — Batch 5 (FIX-075, FIX-077, FIX-078)", () => {
  it("FIX-077: enforces offer status === 'sent', rejects expired offers, and blocks concurrent duplicate acceptance", async () => {
    const baseOffer = {
      id: "off-1",
      tenantId: "t1",
      candidateId: "cand-1",
      joiningDate: new Date("2026-06-01"),
      candidate: { id: "cand-1", fullName: "Meena K" },
      jobPosting: { id: "job-1", title: "Staff Engineer" },
    };

    // 1. Draft offer must be rejected (must be 'sent' first)
    const draftDb: any = {
      candidateOffer: { findFirst: vi.fn().mockResolvedValue({ ...baseOffer, status: "draft", expiresAt: null }) },
    };
    await expect(
      RecruitmentService.acceptOfferAndInitOnboarding("t1", "actor-1", "off-1", draftDb)
    ).rejects.toMatchObject({ code: "OFFER_NOT_SENT", statusCode: 409 });

    // 2. Expired offer must be rejected with 410 OFFER_EXPIRED
    const expiredDb: any = {
      candidateOffer: {
        findFirst: vi.fn().mockResolvedValue({
          ...baseOffer,
          status: "sent",
          expiresAt: new Date(Date.now() - 86_400_000),
        }),
      },
    };
    await expect(
      RecruitmentService.acceptOfferAndInitOnboarding("t1", "actor-1", "off-1", expiredDb)
    ).rejects.toMatchObject({ code: "OFFER_EXPIRED", statusCode: 410 });

    // 3. Concurrent acceptance where conditional updateMany returns count: 0 must fail cleanly
    const concurrentTx: any = {
      candidateOffer: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    };
    const concurrentDb: any = {
      candidateOffer: {
        findFirst: vi.fn().mockResolvedValue({
          ...baseOffer,
          status: "sent",
          expiresAt: new Date(Date.now() + 86_400_000),
        }),
      },
      $transaction: vi.fn(async (cb: any) => cb(concurrentTx)),
    };
    await expect(
      RecruitmentService.acceptOfferAndInitOnboarding("t1", "actor-1", "off-1", concurrentDb)
    ).rejects.toMatchObject({ code: "OFFER_CONCURRENT_ACCEPTANCE", statusCode: 409 });

    // 4. Valid unexpired 'sent' offer succeeds atomically and creates onboarding + audit log
    const validTx: any = {
      candidateOffer: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findFirst: vi.fn().mockResolvedValue({ ...baseOffer, status: "accepted" }),
      },
      jobCandidate: { update: vi.fn().mockResolvedValue({}) },
      onboardingChecklistTemplate: { findFirst: vi.fn().mockResolvedValue(null) },
      candidateOnboarding: { create: vi.fn().mockResolvedValue({ id: "onb-1", status: "pending" }) },
      documentType: { findMany: vi.fn().mockResolvedValue([]) },
      candidateOnboardingTask: { create: vi.fn().mockResolvedValue({}) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: "aud-1" }) },
    };
    const validDb: any = {
      candidateOffer: {
        findFirst: vi.fn().mockResolvedValue({
          ...baseOffer,
          status: "sent",
          expiresAt: new Date(Date.now() + 86_400_000),
        }),
      },
      $transaction: vi.fn(async (cb: any) => cb(validTx)),
    };

    const accepted = await RecruitmentService.acceptOfferAndInitOnboarding("t1", "actor-1", "off-1", validDb);
    expect(accepted.offer.status).toBe("accepted");
    expect(accepted.onboarding.id).toBe("onb-1");
    expect(validTx.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("FIX-075 & FIX-077 & FIX-078: verifies source guards for EmployeeService sync, Job Publishing approval, and Employee Wizard UX", () => {
    const empSvcSrc = fs.readFileSync(path.resolve("server/src/services/employee.service.ts"), "utf8");
    expect(empSvcSrc).toContain("lockWorkspaceCapacity(tx, tenantId, \"employees\", 1)");
    expect(empSvcSrc).toContain("contractEndDate");
    expect(empSvcSrc).toContain("employmentCategory");
    expect(empSvcSrc).toContain("userUpdateData.email = updateData.email");

    const recRouteSrc = fs.readFileSync(path.resolve("server/src/routes/hr-recruitment.routes.ts"), "utf8");
    expect(recRouteSrc).toContain("JOB_APPROVAL_REQUIRED");
    expect(recRouteSrc).toContain("!existing.isApproved");

    const newEmpSrc = fs.readFileSync(path.resolve("CMS/src/app/(workspace)/hr/employees/new/page.tsx"), "utf8");
    expect(newEmpSrc).toContain("File <span className=\"text-muted-foreground font-normal\">(Optional)</span>");

    const editEmpSrc = fs.readFileSync(path.resolve("CMS/src/app/(workspace)/hr/employees/[id]/edit/page.tsx"), "utf8");
    expect(editEmpSrc).toContain("handleBranchChange");
    expect(editEmpSrc).toContain("handleDepartmentChange");
    expect(editEmpSrc).toContain("filteredDepartments");
    expect(editEmpSrc).toContain("filteredDesignations");

    const emp360Src = fs.readFileSync(path.resolve("CMS/src/app/(workspace)/hr/employees/[id]/page.tsx"), "utf8");
    expect(emp360Src).toContain("emp.personalEmail || emp.metadata?.personalEmail || null");
    expect(emp360Src).toContain("Login Account Identity");
  });
});
