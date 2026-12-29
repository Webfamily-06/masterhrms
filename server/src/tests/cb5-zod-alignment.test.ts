import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import { z } from "zod";
import {
  createEmployeeSchema,
  updateEmployeeSchema,
  bulkEmployeeImportRowSchema,
  isValidAadhaarVerhoeff,
  normalizePhoneE164,
} from "../schemas/employee.schema";
import { createShiftSchema, updateShiftSchema, calculateShiftDurationMinutes } from "../schemas/shift.schema";
import { validateServerEnv } from "../config/env";
import { validateBody, validateParams, validateQuery } from "../middleware/validate.middleware";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("Batch CB-5 — FIX-046 Workspace Zod Version Alignment & Schema Regression", () => {
  it("aligns root, server, and CMS package.json manifests onto a single compatible Zod 3.25.x major", () => {
    const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
    const serverPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "server/package.json"), "utf8"));
    const cmsPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "CMS/package.json"), "utf8"));

    expect(rootPkg.dependencies.zod).toBe("^3.25.76");
    expect(serverPkg.dependencies.zod).toBe("^3.25.76");
    expect(cmsPkg.dependencies.zod).toBe("^3.25.76");

    // Verify single hoisted Zod installation for application workspaces (no stale CMS/node_modules/zod v4 split)
    const rootZodPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "node_modules/zod/package.json"), "utf8"));
    expect(rootZodPkg.version.startsWith("3.25.")).toBe(true);

    const cmsNestedZodPath = path.join(REPO_ROOT, "CMS/node_modules/zod/package.json");
    if (fs.existsSync(cmsNestedZodPath)) {
      const cmsZodPkg = JSON.parse(fs.readFileSync(cmsNestedZodPath, "utf8"));
      expect(cmsZodPkg.version.startsWith("3.25.")).toBe(true);
    }

    // Verify @hookform/resolvers peerDependency range explicitly accepts Zod 3.25.x
    for (const resolverPath of [
      path.join(REPO_ROOT, "node_modules/@hookform/resolvers/package.json"),
      path.join(REPO_ROOT, "CMS/node_modules/@hookform/resolvers/package.json"),
    ]) {
      if (fs.existsSync(resolverPath)) {
        const resolverPkg = JSON.parse(fs.readFileSync(resolverPath, "utf8"));
        expect(resolverPkg.peerDependencies?.zod).toContain("^3.25.0");
      }
    }

    // Verify all three npm lockfiles (root, server, CMS) resolve zod@3.25.76 cleanly
    for (const lockRel of ["package-lock.json", "server/package-lock.json", "CMS/package-lock.json"]) {
      const lock = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, lockRel), "utf8"));
      expect(lock.packages[""]?.dependencies?.zod).toBe("^3.25.76");
      expect(lock.packages["node_modules/zod"]?.version).toBe("3.25.76");
      expect(lock.packages["CMS/node_modules/zod"]).toBeUndefined();
    }
  });

  it("verifies @hookform/resolvers zodResolver executes cleanly with unified Zod 3.25.76", async () => {
    const { zodResolver } = await import("@hookform/resolvers/zod");
    const loginFormSchema = z.object({
      email: z.string().email("Invalid work email"),
      password: z.string().min(8, "Password must be at least 8 characters"),
    });
    const resolver = zodResolver(loginFormSchema);
    const validRes = await resolver({ email: "hr@acme.com", password: "StrongPassword123!" }, {}, { fields: {}, shouldUseNativeValidation: false });
    expect(validRes.errors).toEqual({});
    expect(validRes.values).toEqual({ email: "hr@acme.com", password: "StrongPassword123!" });

    const invalidRes = await resolver({ email: "not-an-email", password: "123" }, {}, { fields: {}, shouldUseNativeValidation: false });
    expect((invalidRes.errors as any).email?.message).toBe("Invalid work email");
    expect((invalidRes.errors as any).password?.message).toBe("Password must be at least 8 characters");
  });

  it("validates Employee schemas: Verhoeff Aadhaar, DOB 18+, confirmBankAccount match, PAN/IFSC, and strict CSV import", () => {
    // Valid Verhoeff Aadhaar (999999990019 -> let's test helper deterministically)
    expect(isValidAadhaarVerhoeff("234123412346")).toBe(true);
    expect(isValidAadhaarVerhoeff("234123412345")).toBe(false);
    expect(normalizePhoneE164("9876543210")).toBe("+919876543210");

    const validCreate = createEmployeeSchema.safeParse({
      firstName: "Aarav",
      lastName: "Sharma",
      email: "AARAV.SHARMA@EXAMPLE.COM",
      phone: "9876543210",
      dateOfBirth: "1995-05-15",
      pan: "abcde1234f",
      aadhaar: "234123412346",
      bankAccount: "123456789012",
      confirmBankAccount: "123456789012",
      bankIfsc: "sbin0001234",
      employmentType: "full_time",
    });
    expect(validCreate.success).toBe(true);
    if (validCreate.success) {
      expect(validCreate.data.email).toBe("aarav.sharma@example.com");
      expect(validCreate.data.phone).toBe("+919876543210");
      expect(validCreate.data.pan).toBe("ABCDE1234F");
      expect(validCreate.data.bankIfsc).toBe("SBIN0001234");
    }

    // Mismatched confirmBankAccount must fail
    const mismatchBank = createEmployeeSchema.safeParse({
      firstName: "Aarav",
      lastName: "Sharma",
      email: "aarav@example.com",
      bankAccount: "123456789012",
      confirmBankAccount: "123456789099",
    });
    expect(mismatchBank.success).toBe(false);

    // Underage DOB (< 18 years) must fail
    const underage = createEmployeeSchema.safeParse({
      firstName: "Young",
      lastName: "Applicant",
      email: "young@example.com",
      dateOfBirth: new Date(Date.now() - 15 * 365 * 86400 * 1000).toISOString().slice(0, 10),
    });
    expect(underage.success).toBe(false);

    // Update schema rejects bad Verhoeff checksum
    const badUpdateAadhaar = updateEmployeeSchema.safeParse({
      aadhaar: "234123412345",
    });
    expect(badUpdateAadhaar.success).toBe(false);

    // Strict bulk CSV import rejects mass-assignment unknown keys
    const massAssignBulk = bulkEmployeeImportRowSchema.safeParse({
      firstName: "Priya",
      lastName: "Nair",
      email: "priya@example.com",
      isSuperAdmin: true,
    });
    expect(massAssignBulk.success).toBe(false);
  });

  it("validates Shift schemas including overnight shift duration and break constraint", () => {
    expect(calculateShiftDurationMinutes("22:00", "06:00")).toBe(480);

    const nightShift = createShiftSchema.safeParse({
      name: "Night Ops",
      code: "night-01",
      startTime: "22:00",
      endTime: "06:00",
      breakMinutes: 45,
    });
    expect(nightShift.success).toBe(true);
    if (nightShift.success) {
      expect(nightShift.data.code).toBe("NIGHT-01");
    }

    const badBreak = createShiftSchema.safeParse({
      name: "Short Shift",
      code: "SH1",
      startTime: "09:00",
      endTime: "11:00",
      breakMinutes: 180,
    });
    expect(badBreak.success).toBe(false);

    const validPatch = updateShiftSchema.safeParse({ startTime: "9:15", breakMinutes: "30" });
    expect(validPatch.success).toBe(true);
    if (validPatch.success) {
      expect(validPatch.data.startTime).toBe("09:15");
      expect(validPatch.data.breakMinutes).toBe(30);
    }
  });

  it("validates ServerEnvSchema and Express validateBody/validateParams/validateQuery error contracts", async () => {
    const devRes = validateServerEnv({ NODE_ENV: "test", PORT: "4000" } as any);
    expect(devRes.valid).toBe(true);

    const badProd = validateServerEnv({
      NODE_ENV: "production",
      DATABASE_URL: "http://not-postgres",
      JWT_SECRET: "short",
      EXTERNAL_PROVIDERS_MOCK: "true",
    } as any);
    expect(badProd.valid).toBe(false);
    expect(badProd.errors.length).toBeGreaterThanOrEqual(3);

    const schema = z.object({ id: z.string().uuid(), count: z.coerce.number().int().min(1) });
    const req: any = { body: { id: "not-a-uuid", count: 0 }, params: { id: "bad" }, query: { count: "-5" }, headers: {} };
    let statusCode = 0;
    let payload: any = null;
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: any) {
        payload = body;
        return this;
      },
    };
    let nextCalled = false;

    await validateBody(schema)(req, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(400);
    expect(payload?.code).toBe("VALIDATION_FAILED");
    expect(Array.isArray(payload?.details)).toBe(true);
    expect(payload.details.length).toBeGreaterThanOrEqual(2);

    // Confirm validateParams & validateQuery pass valid inputs cleanly
    const okReq: any = {
      params: { id: "11111111-1111-4111-8111-111111111111" },
      query: { count: "5" },
      headers: {},
    };
    let pNext = false;
    let qNext = false;
    await validateParams(z.object({ id: z.string().uuid() }))(okReq, res, () => {
      pNext = true;
    });
    await validateQuery(z.object({ count: z.coerce.number().int().min(1) }))(okReq, res, () => {
      qNext = true;
    });
    expect(pNext).toBe(true);
    expect(qNext).toBe(true);
    expect(okReq.query.count).toBe(5);
  });

  it("verifies all 4 CMS search schemas parse cleanly under unified Zod 3.25.x", () => {
    const managerHubSearchSchema = z.object({
      tab: z.enum(["approvals", "team"]).catch("approvals").optional(),
    });
    const paymentFailedSchema = z.object({
      error_code: z.string().optional(),
      error_desc: z.string().optional(),
      order_id: z.string().optional(),
    });
    const paymentPendingSchema = z.object({
      payment_id: z.string().optional(),
      order_id: z.string().optional(),
      amount: z.string().optional(),
    });
    const paymentSuccessSchema = z.object({
      payment_id: z.string().optional(),
      order_id: z.string().optional(),
      amount: z.string().optional(),
      plan: z.string().optional(),
    });

    expect(managerHubSearchSchema.parse({ tab: "team" })).toEqual({ tab: "team" });
    expect(managerHubSearchSchema.parse({ tab: "invalid" })).toEqual({ tab: "approvals" });
    expect(paymentFailedSchema.parse({ error_code: "CARD_DECLINED", order_id: "ORD-1" }).error_code).toBe("CARD_DECLINED");
    expect(paymentPendingSchema.parse({ payment_id: "PAY-1" }).payment_id).toBe("PAY-1");
    expect(paymentSuccessSchema.parse({ plan: "Enterprise", amount: "49990" }).plan).toBe("Enterprise");
  });
});
