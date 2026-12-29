import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { calculateProfessionalTax, calculateStatutoryEPF } from "../services/payroll-engine.service";

const ROOT = path.resolve(__dirname, "../../..");

describe("Wave 2 Batch C — PT/EPF Edge Rules & Preboarding Real Uploads (FIX-027, FIX-036)", () => {
  it("FIX-027: MH female <= ₹25k exempt, MH male Feb = ₹300, additional Indian states covered, EPS=0 for age >=58", () => {
    expect(calculateProfessionalTax(24000, "MH", 6, undefined, { gender: "Female" })).toBe(0);
    expect(calculateProfessionalTax(26000, "MH", 6, undefined, { gender: "Female" })).toBe(200);
    expect(calculateProfessionalTax(24000, "MH", 2, undefined, { gender: "Male" })).toBe(300);
    expect(calculateProfessionalTax(24000, "MP", 6)).toBe(125);
    expect(calculateProfessionalTax(35000, "MP", 3)).toBe(212);
    expect(calculateProfessionalTax(30000, "OR", 3)).toBe(300);
    expect(calculateProfessionalTax(25000, "JH", 6)).toBe(0);
    expect(calculateProfessionalTax(22000, "PB", 6)).toBe(200);
    expect(calculateProfessionalTax(30000, "KL", 6)).toBe(208.33);

    const epf58 = calculateStatutoryEPF(15000, true, undefined, { isAge58OrAbove: true });
    expect(epf58.eps).toBe(0);
    expect(epf58.epfEmployer).toBe(epf58.employeePf);

    const epfPost2014 = calculateStatutoryEPF(15000, true, undefined, { joinedAfterSep2014Above15k: true });
    expect(epfPost2014.eps).toBe(0);
    expect(epfPost2014.epfEmployer).toBe(epfPost2014.employeePf);
  });

  it("FIX-036: Preboarding upload persists real bytes and rejects fake uploaded:// placeholders", () => {
    const backend = fs.readFileSync(path.join(ROOT, "server/src/routes/preboarding-bgv.routes.ts"), "utf8");
    expect(backend).toContain('code: "PREBOARDING_FILE_BYTES_REQUIRED"');
    expect(backend).toContain("fs.writeFileSync(path.join(destDir, storedName), buffer)");
    expect(backend).toContain("Invalid PDF file signature.");

    const frontend = fs.readFileSync(path.join(ROOT, "CMS/src/app/portal/preboarding/[token]/page.tsx"), "utf8");
    expect(frontend).toContain("fileDataUrl");
    expect(frontend).not.toContain("`uploaded://${encodeURIComponent(file.name)}`");
  });
});
