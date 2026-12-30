import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildPhoneLookupCandidates, normalizeDialCode } from "../lib/auth-identifier";

describe("Wave FS-1: Phone/Email Auth Identifier & ESS Holidays/Announcements/Notifications API", () => {
  it("normalizes Indian (+91) local, leading-zero, and E.164 phone numbers into lookup candidates", () => {
    const local = buildPhoneLookupCandidates("98765 43210", "+91");
    expect(local).not.toBeNull();
    expect(local!.canonicalE164).toBe("+919876543210");
    expect(local!.localDigits).toBe("9876543210");
    expect(local!.candidates).toContain("+919876543210");
    expect(local!.candidates).toContain("9876543210");
    expect(local!.candidates).toContain("+91 9876543210");
    expect(local!.candidates).toContain("09876543210");

    const withLeadingZero = buildPhoneLookupCandidates("09876543210", "+91");
    expect(withLeadingZero?.canonicalE164).toBe("+919876543210");
    expect(withLeadingZero?.localDigits).toBe("9876543210");

    const fullE164 = buildPhoneLookupCandidates("+919876543210", "+91");
    expect(fullE164?.canonicalE164).toBe("+919876543210");
    expect(fullE164?.localDigits).toBe("9876543210");
  });

  it("handles international dial codes and rejects malformed phone numbers", () => {
    expect(normalizeDialCode("971")).toBe("+971");
    expect(normalizeDialCode("")).toBe("+91");

    const uae = buildPhoneLookupCandidates("501234567", "+971");
    expect(uae?.canonicalE164).toBe("+971501234567");
    expect(uae?.candidates).toContain("+971501234567");

    expect(buildPhoneLookupCandidates("123", "+91")).toBeNull();
    expect(buildPhoneLookupCandidates("123456789012345678", "+91")).toBeNull();
    expect(buildPhoneLookupCandidates("   ", "+91")).toBeNull();
  });

  it("wires tenant-scoped phone login, holiday monthCounts/events, announcement detail, and notification detail endpoints", () => {
    const routesDir = path.resolve(__dirname, "../routes");

    const authSrc = fs.readFileSync(path.join(routesDir, "auth.routes.ts"), "utf8");
    expect(authSrc).toContain("buildPhoneLookupCandidates");
    expect(authSrc).toContain("AMBIGUOUS_PHONE_IDENTIFIER");
    expect(authSrc).toContain("lockoutKey");

    const essSrc = fs.readFileSync(path.join(routesDir, "employee-self-service.routes.ts"), "utf8");
    expect(essSrc).toContain("monthCounts");
    expect(essSrc).toContain("upcomingEvents");
    expect(essSrc).toContain('employeeSelfServiceRouter.get("/organization/announcements/:id"');

    const collabSrc = fs.readFileSync(path.join(routesDir, "me-collaboration.routes.ts"), "utf8");
    expect(collabSrc).toContain('meCollaborationRouter.get("/notifications/:id"');
    expect(collabSrc).toContain("attachmentUrl");
  });
});
