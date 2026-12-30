"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const auth_identifier_1 = require("../lib/auth-identifier");
(0, vitest_1.describe)("Wave FS-1: Phone/Email Auth Identifier & ESS Holidays/Announcements/Notifications API", () => {
    (0, vitest_1.it)("normalizes Indian (+91) local, leading-zero, and E.164 phone numbers into lookup candidates", () => {
        const local = (0, auth_identifier_1.buildPhoneLookupCandidates)("98765 43210", "+91");
        (0, vitest_1.expect)(local).not.toBeNull();
        (0, vitest_1.expect)(local.canonicalE164).toBe("+919876543210");
        (0, vitest_1.expect)(local.localDigits).toBe("9876543210");
        (0, vitest_1.expect)(local.candidates).toContain("+919876543210");
        (0, vitest_1.expect)(local.candidates).toContain("9876543210");
        (0, vitest_1.expect)(local.candidates).toContain("+91 9876543210");
        (0, vitest_1.expect)(local.candidates).toContain("09876543210");
        const withLeadingZero = (0, auth_identifier_1.buildPhoneLookupCandidates)("09876543210", "+91");
        (0, vitest_1.expect)(withLeadingZero?.canonicalE164).toBe("+919876543210");
        (0, vitest_1.expect)(withLeadingZero?.localDigits).toBe("9876543210");
        const fullE164 = (0, auth_identifier_1.buildPhoneLookupCandidates)("+919876543210", "+91");
        (0, vitest_1.expect)(fullE164?.canonicalE164).toBe("+919876543210");
        (0, vitest_1.expect)(fullE164?.localDigits).toBe("9876543210");
    });
    (0, vitest_1.it)("handles international dial codes and rejects malformed phone numbers", () => {
        (0, vitest_1.expect)((0, auth_identifier_1.normalizeDialCode)("971")).toBe("+971");
        (0, vitest_1.expect)((0, auth_identifier_1.normalizeDialCode)("")).toBe("+91");
        const uae = (0, auth_identifier_1.buildPhoneLookupCandidates)("501234567", "+971");
        (0, vitest_1.expect)(uae?.canonicalE164).toBe("+971501234567");
        (0, vitest_1.expect)(uae?.candidates).toContain("+971501234567");
        (0, vitest_1.expect)((0, auth_identifier_1.buildPhoneLookupCandidates)("123", "+91")).toBeNull();
        (0, vitest_1.expect)((0, auth_identifier_1.buildPhoneLookupCandidates)("123456789012345678", "+91")).toBeNull();
        (0, vitest_1.expect)((0, auth_identifier_1.buildPhoneLookupCandidates)("   ", "+91")).toBeNull();
    });
    (0, vitest_1.it)("wires tenant-scoped phone login, holiday monthCounts/events, announcement detail, and notification detail endpoints", () => {
        const routesDir = node_path_1.default.resolve(__dirname, "../routes");
        const authSrc = node_fs_1.default.readFileSync(node_path_1.default.join(routesDir, "auth.routes.ts"), "utf8");
        (0, vitest_1.expect)(authSrc).toContain("buildPhoneLookupCandidates");
        (0, vitest_1.expect)(authSrc).toContain("AMBIGUOUS_PHONE_IDENTIFIER");
        (0, vitest_1.expect)(authSrc).toContain("lockoutKey");
        const essSrc = node_fs_1.default.readFileSync(node_path_1.default.join(routesDir, "employee-self-service.routes.ts"), "utf8");
        (0, vitest_1.expect)(essSrc).toContain("monthCounts");
        (0, vitest_1.expect)(essSrc).toContain("upcomingEvents");
        (0, vitest_1.expect)(essSrc).toContain('employeeSelfServiceRouter.get("/organization/announcements/:id"');
        const collabSrc = node_fs_1.default.readFileSync(node_path_1.default.join(routesDir, "me-collaboration.routes.ts"), "utf8");
        (0, vitest_1.expect)(collabSrc).toContain('meCollaborationRouter.get("/notifications/:id"');
        (0, vitest_1.expect)(collabSrc).toContain("attachmentUrl");
    });
});
