import { rawPrisma as prisma } from "../prisma";
import { writeSuperAuditLog } from "../lib/super-audit";

export interface ReferralSettings {
  enabled: boolean;
  commissionPercent: number;
  minimumPayout: number;
  currency: string;
  guidelines: string;
  autoApproveThreshold: number;
}

export interface ReferredTenantRecord {
  id: string;
  referrerTenantId: string;
  referrerTenantName: string;
  referrerTenantSlug: string;
  referredTenantId: string;
  referredTenantName: string;
  referredTenantSlug: string;
  referredEmail?: string;
  planName: string;
  planAmount: number;
  commissionEarned: number;
  currency: string;
  status: "registered" | "active" | "churned";
  convertedAt: string;
}

export interface PayoutRequest {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  amount: number;
  currency: string;
  payoutMethod: "bank_transfer" | "upi" | "paypal";
  payoutDetails: {
    accountHolder?: string;
    accountNumber?: string;
    ifscCode?: string;
    bankName?: string;
    upiId?: string;
    paypalEmail?: string;
  };
  status: "pending" | "approved" | "rejected";
  requestedAt: string;
  processedAt?: string;
  processedBy?: string;
  referenceNote?: string;
  rejectionReason?: string;
}

export interface ReferralOverview {
  settings: ReferralSettings;
  stats: {
    totalCommissionEarned: number;
    totalPaidOut: number;
    pendingPayoutAmount: number;
    pendingPayoutRequestsCount: number;
    totalReferredTenantsCount: number;
    activeReferredTenantsCount: number;
  };
  referredTenants: ReferredTenantRecord[];
  payoutRequests: PayoutRequest[];
}

const DEFAULT_SETTINGS: ReferralSettings = {
  enabled: true,
  commissionPercent: 15,
  minimumPayout: 1000,
  currency: "INR",
  guidelines: "Earn 15% recurring commission for every company referred that upgrades to any paid plan. Minimum payout threshold is ₹1,000.",
  autoApproveThreshold: 5000,
};

export class ReferralService {
  /**
   * Fetch current referral program settings
   */
  static async getSettings(): Promise<ReferralSettings> {
    try {
      const setting = await prisma.setting.findFirst({
        where: {
          scope: "PLATFORM",
          group: "referral",
          key: "settings",
        },
      });

      if (!setting || !setting.valueJson) {
        return DEFAULT_SETTINGS;
      }

      return {
        ...DEFAULT_SETTINGS,
        ...(setting.valueJson as unknown as Partial<ReferralSettings>),
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  /**
   * Update referral program settings
   */
  static async updateSettings(
    input: Partial<ReferralSettings>,
    updatedByUserId?: string
  ): Promise<ReferralSettings> {
    const current = await this.getSettings();
    const merged: ReferralSettings = {
      ...current,
      ...input,
      commissionPercent:
        typeof input.commissionPercent === "number"
          ? Math.max(1, Math.min(100, input.commissionPercent))
          : current.commissionPercent,
      minimumPayout:
        typeof input.minimumPayout === "number"
          ? Math.max(0, input.minimumPayout)
          : current.minimumPayout,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : current.enabled,
      currency: input.currency || current.currency,
      guidelines: input.guidelines || current.guidelines,
    };

    const existing = await prisma.setting.findFirst({
      where: {
        scope: "PLATFORM",
        group: "referral",
        key: "settings",
      },
    });

    if (existing) {
      await prisma.setting.update({
        where: { id: existing.id },
        data: {
          valueJson: merged as any,
          updatedBy: updatedByUserId || null,
          version: existing.version + 1,
        },
      });
    } else {
      await prisma.setting.create({
        data: {
          scope: "PLATFORM",
          scopeId: "platform",
          group: "referral",
          key: "settings",
          valueType: "json",
          valueJson: merged as any,
          updatedBy: updatedByUserId || null,
        },
      });
    }

    await writeSuperAuditLog(
      { user: { userId: updatedByUserId || "SYSTEM" }, ip: "", headers: {} } as any,
      {
        action: "REFERRAL_SETTINGS_UPDATED",
        entityType: "ReferralSettings",
        before: current,
        after: merged,
      }
    ).catch(() => {});

    return merged;
  }

  /**
   * Retrieve all recorded referred tenants (never fabricates mock/sample financial data)
   */
  static async getReferredTenants(): Promise<ReferredTenantRecord[]> {
    try {
      const setting = await prisma.setting.findFirst({
        where: {
          scope: "PLATFORM",
          group: "referral",
          key: "referred_tenants",
        },
      });

      if (setting && Array.isArray(setting.valueJson)) {
        return setting.valueJson as unknown as ReferredTenantRecord[];
      }

      return [];
    } catch {
      return [];
    }
  }

  static async saveReferredTenants(records: ReferredTenantRecord[]): Promise<void> {
    const existing = await prisma.setting.findFirst({
      where: {
        scope: "PLATFORM",
        group: "referral",
        key: "referred_tenants",
      },
    });

    if (existing) {
      await prisma.setting.update({
        where: { id: existing.id },
        data: { valueJson: records as any },
      });
    } else {
      await prisma.setting.create({
        data: {
          scope: "PLATFORM",
          scopeId: "platform",
          group: "referral",
          key: "referred_tenants",
          valueType: "json",
          valueJson: records as any,
        },
      });
    }
  }

  /**
   * Retrieve persisted payout requests (never fabricates fake bank/UPI payouts)
   */
  static async getPayoutRequests(): Promise<PayoutRequest[]> {
    try {
      const setting = await prisma.setting.findFirst({
        where: {
          scope: "PLATFORM",
          group: "referral",
          key: "payout_requests",
        },
      });

      if (setting && Array.isArray(setting.valueJson)) {
        return setting.valueJson as unknown as PayoutRequest[];
      }

      return [];
    } catch {
      return [];
    }
  }

  static async savePayoutRequests(requests: PayoutRequest[]): Promise<void> {
    const existing = await prisma.setting.findFirst({
      where: {
        scope: "PLATFORM",
        group: "referral",
        key: "payout_requests",
      },
    });

    if (existing) {
      await prisma.setting.update({
        where: { id: existing.id },
        data: { valueJson: requests as any },
      });
    } else {
      await prisma.setting.create({
        data: {
          scope: "PLATFORM",
          scopeId: "platform",
          group: "referral",
          key: "payout_requests",
          valueType: "json",
          valueJson: requests as any,
        },
      });
    }
  }

  /**
   * Approve a pending payout request (enforces strict state transition guard & audit trail)
   */
  static async approvePayout(
    requestId: string,
    notes?: string,
    adminId?: string
  ): Promise<PayoutRequest> {
    const requests = await this.getPayoutRequests();
    const idx = requests.findIndex((r) => r.id === requestId);
    if (idx === -1) {
      throw new Error("Payout request not found.");
    }
    if (requests[idx].status !== "pending") {
      throw new Error(`Cannot approve payout request: current status is '${requests[idx].status}'.`);
    }

    const before = { ...requests[idx] };
    requests[idx].status = "approved";
    requests[idx].processedAt = new Date().toISOString();
    requests[idx].processedBy = adminId || "super-admin";
    requests[idx].referenceNote = notes || "Payout approved for manual disbursement.";

    await this.savePayoutRequests(requests);
    await writeSuperAuditLog(
      { user: { userId: adminId || "SYSTEM" }, ip: "", headers: {} } as any,
      {
        action: "REFERRAL_PAYOUT_APPROVED",
        entityType: "ReferralPayoutRequest",
        entityId: requestId,
        tenantId: requests[idx].tenantId,
        before,
        after: requests[idx],
      }
    ).catch(() => {});
    return requests[idx];
  }

  /**
   * Reject a pending payout request (enforces strict state transition guard & audit trail)
   */
  static async rejectPayout(
    requestId: string,
    reason: string,
    adminId?: string
  ): Promise<PayoutRequest> {
    const requests = await this.getPayoutRequests();
    const idx = requests.findIndex((r) => r.id === requestId);
    if (idx === -1) {
      throw new Error("Payout request not found.");
    }
    if (requests[idx].status !== "pending") {
      throw new Error(`Cannot reject payout request: current status is '${requests[idx].status}'.`);
    }

    const before = { ...requests[idx] };
    requests[idx].status = "rejected";
    requests[idx].processedAt = new Date().toISOString();
    requests[idx].processedBy = adminId || "super-admin";
    requests[idx].rejectionReason = reason || "Request rejected by platform administrator.";

    await this.savePayoutRequests(requests);
    await writeSuperAuditLog(
      { user: { userId: adminId || "SYSTEM" }, ip: "", headers: {} } as any,
      {
        action: "REFERRAL_PAYOUT_REJECTED",
        entityType: "ReferralPayoutRequest",
        entityId: requestId,
        tenantId: requests[idx].tenantId,
        before,
        after: requests[idx],
      }
    ).catch(() => {});
    return requests[idx];
  }

  /**
   * Aggregated Overview for Super-Admin Dashboard
   */
  static async getOverview(): Promise<ReferralOverview> {
    const [settings, referredTenants, payoutRequests] = await Promise.all([
      this.getSettings(),
      this.getReferredTenants(),
      this.getPayoutRequests(),
    ]);

    const totalCommissionEarned = referredTenants.reduce((sum, r) => sum + (Number(r.commissionEarned) || 0), 0);
    const totalPaidOut = payoutRequests
      .filter((p) => p.status === "approved")
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const pendingPayoutRequests = payoutRequests.filter((p) => p.status === "pending");
    const pendingPayoutAmount = pendingPayoutRequests.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    return {
      settings,
      stats: {
        totalCommissionEarned: Math.round(totalCommissionEarned * 100) / 100,
        totalPaidOut: Math.round(totalPaidOut * 100) / 100,
        pendingPayoutAmount: Math.round(pendingPayoutAmount * 100) / 100,
        pendingPayoutRequestsCount: pendingPayoutRequests.length,
        totalReferredTenantsCount: referredTenants.length,
        activeReferredTenantsCount: referredTenants.filter((r) => r.status === "active").length,
      },
      referredTenants,
      payoutRequests,
    };
  }
}
