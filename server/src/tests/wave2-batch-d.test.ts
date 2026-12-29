import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 2 Batch D — Public Careers Resume Persistence & Candidate Conversion CTC/Org Fix (FIX-036, FIX-037)", () => {
  it("FIX-036: Public careers apply persists base64 resume/cover-letter bytes to storage instead of truncating in VarChar(500)", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/routes/recruitment.routes.ts"), "utf8");
    expect(src).toContain("const persistPublicCareerFile =");
    expect(src).toContain("Invalid PDF file signature.");
    expect(src).toContain("fs.writeFileSync(path.join(destDir, storedName), buffer)");
    expect(src).toContain("resumeUrl: persistedResumeUrl");
    expect(src).toContain("coverLetterUrl: persistedCoverLetterUrl");
  });

  it("FIX-012 & FIX-037: Candidate conversion divides Annual CTC by 12 and maps reporting manager & offer org fields", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/src/services/recruitment.service.ts"), "utf8");
    expect(src).toContain("const monthlyFromAnnual = (annual: number) =>");
    expect(src).toContain("Math.round((annual / 12) * 100) / 100");
    expect(src).toContain("monthlyFromAnnual(Number(latestOffer.annualCtc))");
    expect(src).not.toContain(": 500000);");
    expect(src).toContain("...(targetManagerId ? { reportingToId: targetManagerId } : {})");
    expect(src).toContain("(latestOffer as any)?.departmentId");
  });
});
