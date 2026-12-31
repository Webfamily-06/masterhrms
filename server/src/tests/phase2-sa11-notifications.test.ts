import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-11: Notification Security, Zod Validation & Bounded Broadcast Fan-Out", () => {
  it("P2-SA11-004: /smtp/test-otp-email uses crypto.randomInt and never echoes plaintext otp; /email-templates/test validates with Zod", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../routes/super.routes.ts"), "utf8");
    const start = src.indexOf('superRouter.post("/smtp/test-otp-email"');
    const end = src.indexOf('superRouter.post("/impersonate/:tenantId"');
    const block = src.slice(start, end);
    expect(block).toContain("crypto.randomInt(100000, 1000000)");
    expect(block).not.toContain("Math.random()");
    const afterSend = block.slice(block.indexOf("if (!result.success)"));
    expect(afterSend).not.toContain("otp:");

    expect(src).toContain("testEmailTemplateSchema.safeParse");
  });

  it("P2-SA11-003: super-whatsapp-templates.routes.ts enforces Zod validation and rejects password variable key", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../routes/super-whatsapp-templates.routes.ts"),
      "utf8"
    );
    expect(src).toContain("putWhatsappTemplatesSchema.safeParse");
    expect(src).toContain('k.toLowerCase() === "password"');
  });

  it("P2-SA11-005: super-broadcasts uses chunked bounded queries and global-notifications uses createBoundedSecurityCache", () => {
    const bc = fs.readFileSync(path.resolve(__dirname, "../routes/super-broadcasts.routes.ts"), "utf8");
    expect(bc).toContain("TENANT_CHUNK_SIZE = 50");
    expect(bc).toContain("MAX_ROWS_PER_CHUNK");

    const gn = fs.readFileSync(path.resolve(__dirname, "../routes/global-notifications.routes.ts"), "utf8");
    expect(gn).toContain("createBoundedSecurityCache");
    expect(gn).not.toContain("new Map<string, number[]>()");
  });
});
