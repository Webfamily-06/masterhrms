"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const mockCustomerFindFirst = vitest_1.vi.hoisted(() => vitest_1.vi.fn());
const mockSupplierFindFirst = vitest_1.vi.hoisted(() => vitest_1.vi.fn());
vitest_1.vi.mock("../../prisma", () => {
    const client = {
        customer: { findFirst: mockCustomerFindFirst },
        supplier: { findFirst: mockSupplierFindFirst },
    };
    return { prisma: client, rawPrisma: client };
});
vitest_1.vi.mock("../../lib/password-worker-pool", () => ({
    hashPasswordQueued: vitest_1.vi.fn(async (pw) => `hashed:${pw}`),
}));
const partner_portal_auth_service_1 = require("../partner-portal-auth.service");
(0, vitest_1.describe)("Partner Portal Login Approval Enforcement", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
    });
    (0, vitest_1.it)("allows internal employee/admin users without checking customer/vendor records", async () => {
        const res = await (0, partner_portal_auth_service_1.checkPartnerLoginApproval)({
            userId: "u-emp",
            email: "emp@company.com",
            tenantId: "t-1",
            effectiveRoles: ["employee"],
        });
        (0, vitest_1.expect)(res.allowed).toBe(true);
        (0, vitest_1.expect)(mockCustomerFindFirst).not.toHaveBeenCalled();
        (0, vitest_1.expect)(mockSupplierFindFirst).not.toHaveBeenCalled();
    });
    (0, vitest_1.it)("blocks pending (unapproved) customer login", async () => {
        mockCustomerFindFirst.mockResolvedValue({
            id: "cust-1",
            portalApprovalStatus: "pending",
            portalLoginEnabled: false,
        });
        const res = await (0, partner_portal_auth_service_1.checkPartnerLoginApproval)({
            userId: "u-cust",
            email: "buyer@acme.com",
            tenantId: "t-1",
            effectiveRoles: ["customer", "client"],
        });
        (0, vitest_1.expect)(res.allowed).toBe(false);
        (0, vitest_1.expect)(res.code).toBe("CUSTOMER_APPROVAL_REQUIRED");
    });
    (0, vitest_1.it)("allows tenant-approved and login-enabled customer", async () => {
        mockCustomerFindFirst.mockResolvedValue({
            id: "cust-1",
            portalApprovalStatus: "approved",
            portalLoginEnabled: true,
        });
        const res = await (0, partner_portal_auth_service_1.checkPartnerLoginApproval)({
            userId: "u-cust",
            email: "buyer@acme.com",
            tenantId: "t-1",
            effectiveRoles: ["customer", "client"],
        });
        (0, vitest_1.expect)(res.allowed).toBe(true);
        (0, vitest_1.expect)(res.partnerType).toBe("customer");
        (0, vitest_1.expect)(res.partnerId).toBe("cust-1");
    });
    (0, vitest_1.it)("blocks suspended vendor login", async () => {
        mockSupplierFindFirst.mockResolvedValue({
            id: "vend-1",
            portalApprovalStatus: "suspended",
            portalLoginEnabled: false,
        });
        const res = await (0, partner_portal_auth_service_1.checkPartnerLoginApproval)({
            userId: "u-vend",
            email: "supply@vendor.com",
            tenantId: "t-1",
            effectiveRoles: ["vendor"],
        });
        (0, vitest_1.expect)(res.allowed).toBe(false);
        (0, vitest_1.expect)(res.code).toBe("VENDOR_APPROVAL_REQUIRED");
    });
    (0, vitest_1.it)("allows tenant-approved and login-enabled vendor", async () => {
        mockSupplierFindFirst.mockResolvedValue({
            id: "vend-1",
            portalApprovalStatus: "approved",
            portalLoginEnabled: true,
        });
        const res = await (0, partner_portal_auth_service_1.checkPartnerLoginApproval)({
            userId: "u-vend",
            email: "supply@vendor.com",
            tenantId: "t-1",
            effectiveRoles: ["vendor"],
        });
        (0, vitest_1.expect)(res.allowed).toBe(true);
        (0, vitest_1.expect)(res.partnerType).toBe("vendor");
        (0, vitest_1.expect)(res.partnerId).toBe("vend-1");
    });
    (0, vitest_1.it)("scopes customer queries strictly to their own tenantId + customerId", async () => {
        mockCustomerFindFirst.mockResolvedValue({ id: "cust-t1" });
        const scope = await (0, partner_portal_auth_service_1.resolvePartnerScope)({
            userId: "u-cust",
            email: "customer@masterhrms.com",
            tenantId: "tenant-default-001",
            roles: ["customer", "client"],
        });
        (0, vitest_1.expect)(scope).toEqual({ isPartner: true, kind: "customer", customerId: "cust-t1" });
        (0, vitest_1.expect)(mockCustomerFindFirst).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
            where: vitest_1.expect.objectContaining({
                tenantId: "tenant-default-001",
                portalApprovalStatus: "approved",
                portalLoginEnabled: true,
            }),
        }));
    });
    (0, vitest_1.it)("blocks cross-tenant vendor access when no approved supplier exists in requested tenant", async () => {
        mockSupplierFindFirst.mockResolvedValue(null);
        const scope = await (0, partner_portal_auth_service_1.resolvePartnerScope)({
            userId: "u-vend",
            email: "vendor@masterhrms.com",
            tenantId: "tenant-other-999",
            roles: ["vendor"],
        });
        (0, vitest_1.expect)(scope).toEqual({ isPartner: true, kind: "vendor", blocked: true });
    });
});
