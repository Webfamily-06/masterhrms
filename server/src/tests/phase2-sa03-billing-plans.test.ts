import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";

const mockSettings = new Map<string, any>();
const auditLogs: any[] = [];

vi.mock("../prisma", () => {
  const client: any = {
    setting: {
      findFirst: vi.fn(async ({ where }: any) => mockSettings.get(`${where?.group}:${where?.key}`) || null),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `set-${mockSettings.size + 1}`, version: 1, ...data };
        mockSettings.set(`${data.group}:${data.key}`, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        for (const [k, v] of mockSettings.entries()) {
          if (v.id === where.id) {
            const next = { ...v, ...data };
            mockSettings.set(k, next);
            return next;
          }
        }
        return { id: where.id, ...data };
      }),
    },
    tenant: {
      findMany: vi.fn(async () => [
        { id: "t-1", name: "Real Prod Tenant 1", slug: "real-1", createdAt: new Date() },
        { id: "t-2", name: "Real Prod Tenant 2", slug: "real-2", createdAt: new Date() },
      ]),
    },
  };
  return { prisma: client, rawPrisma: client };
});

vi.mock("../lib/super-audit", () => ({
  writeSuperAuditLog: vi.fn(async (_req: any, entry: any) => {
    auditLogs.push(entry);
  }),
}));

import { ReferralService } from "../services/referral.service";

describe("Phase 2 — Module SA-03: Billing Integrity, Referral Honesty & Socket/Pagination Guards", () => {
  beforeEach(() => {
    mockSettings.clear();
    auditLogs.length = 0;
  });

  it("P2-SA03-002: ReferralService NEVER auto-seeds fake referrals or fabricated bank payouts into DB when empty", async () => {
    const overview = await ReferralService.getOverview();
    expect(overview.referredTenants).toEqual([]);
    expect(overview.payoutRequests).toEqual([]);
    expect(overview.stats.totalCommissionEarned).toBe(0);
    expect(overview.stats.totalPaidOut).toBe(0);
    expect(mockSettings.size).toBe(0);
  });

  it("P2-SA03-002: approvePayout & rejectPayout enforce pending-only state transitions and write super audit logs", async () => {
    await ReferralService.savePayoutRequests([
      {
        id: "pay-real-1",
        tenantId: "t-1",
        tenantName: "Acme Corp",
        tenantSlug: "acme",
        amount: 2500,
        currency: "INR",
        payoutMethod: "bank_transfer",
        payoutDetails: { accountHolder: "Acme Corp" },
        status: "pending",
        requestedAt: new Date().toISOString(),
      },
    ]);

    const approved = await ReferralService.approvePayout("pay-real-1", "UTR-12345", "u-super");
    expect(approved.status).toBe("approved");
    expect(auditLogs.some((a) => a.action === "REFERRAL_PAYOUT_APPROVED")).toBe(true);

    // Re-approving or rejecting an already-approved payout MUST be blocked
    await expect(ReferralService.approvePayout("pay-real-1", "DUP", "u-super")).rejects.toThrow(
      /current status is 'approved'/
    );
    await expect(ReferralService.rejectPayout("pay-real-1", "Too late", "u-super")).rejects.toThrow(
      /current status is 'approved'/
    );
  });

  it("P2-SA03-003, P2-SA03-004 & P2-SA03-005: super.routes.ts scopes transaction Socket events to platform:super_admin, caps pagination, and locks automatic/paid invoices on PATCH", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../routes/super.routes.ts"), "utf8");
    expect(src).not.toContain('getIO()?.emit("super:transaction_updated"');
    expect(src).toContain('getIO()?.to("platform:super_admin").emit("super:transaction_updated"');
    expect(src).toContain("const limitNum = Math.min(100, Math.max(1, parseInt(String(limit || pageSize), 10) || 10));");
    expect(src).toContain('code: "AUTOMATIC_GATEWAY_LOCKED"');
    expect(src).toContain('code: "IMMUTABLE_PAID_INVOICE"');
  });
});
