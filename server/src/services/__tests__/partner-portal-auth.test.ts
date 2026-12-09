import { describe, it, expect, beforeEach, vi } from "vitest";

const mockCustomerFindFirst = vi.hoisted(() => vi.fn());
const mockSupplierFindFirst = vi.hoisted(() => vi.fn());

vi.mock("../../prisma", () => ({
  prisma: {
    customer: { findFirst: mockCustomerFindFirst },
    supplier: { findFirst: mockSupplierFindFirst },
  },
}));

vi.mock("../../lib/password-worker-pool", () => ({
  hashPasswordQueued: vi.fn(async (pw: string) => `hashed:${pw}`),
}));

import { checkPartnerLoginApproval } from "../partner-portal-auth.service";

describe("Partner Portal Login Approval Enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows internal employee/admin users without checking customer/vendor records", async () => {
    const res = await checkPartnerLoginApproval({
      userId: "u-emp",
      email: "emp@company.com",
      tenantId: "t-1",
      effectiveRoles: ["employee"],
    });
    expect(res.allowed).toBe(true);
    expect(mockCustomerFindFirst).not.toHaveBeenCalled();
    expect(mockSupplierFindFirst).not.toHaveBeenCalled();
  });

  it("blocks pending (unapproved) customer login", async () => {
    mockCustomerFindFirst.mockResolvedValue({
      id: "cust-1",
      portalApprovalStatus: "pending",
      portalLoginEnabled: false,
    });
    const res = await checkPartnerLoginApproval({
      userId: "u-cust",
      email: "buyer@acme.com",
      tenantId: "t-1",
      effectiveRoles: ["customer", "client"],
    });
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("CUSTOMER_APPROVAL_REQUIRED");
  });

  it("allows tenant-approved and login-enabled customer", async () => {
    mockCustomerFindFirst.mockResolvedValue({
      id: "cust-1",
      portalApprovalStatus: "approved",
      portalLoginEnabled: true,
    });
    const res = await checkPartnerLoginApproval({
      userId: "u-cust",
      email: "buyer@acme.com",
      tenantId: "t-1",
      effectiveRoles: ["customer", "client"],
    });
    expect(res.allowed).toBe(true);
    expect(res.partnerType).toBe("customer");
    expect(res.partnerId).toBe("cust-1");
  });

  it("blocks suspended vendor login", async () => {
    mockSupplierFindFirst.mockResolvedValue({
      id: "vend-1",
      portalApprovalStatus: "suspended",
      portalLoginEnabled: false,
    });
    const res = await checkPartnerLoginApproval({
      userId: "u-vend",
      email: "supply@vendor.com",
      tenantId: "t-1",
      effectiveRoles: ["vendor"],
    });
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("VENDOR_APPROVAL_REQUIRED");
  });

  it("allows tenant-approved and login-enabled vendor", async () => {
    mockSupplierFindFirst.mockResolvedValue({
      id: "vend-1",
      portalApprovalStatus: "approved",
      portalLoginEnabled: true,
    });
    const res = await checkPartnerLoginApproval({
      userId: "u-vend",
      email: "supply@vendor.com",
      tenantId: "t-1",
      effectiveRoles: ["vendor"],
    });
    expect(res.allowed).toBe(true);
    expect(res.partnerType).toBe("vendor");
    expect(res.partnerId).toBe("vend-1");
  });
});
