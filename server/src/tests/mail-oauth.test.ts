import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import jwt from "jsonwebtoken";
import { AppRole } from "@prisma/client";
import { getJwtSecret } from "../lib/crypto-config";

const { mockSharedClient, mockGetGroup, mockGetClientForTenant } = vi.hoisted(() => {
  const shared = {
    userEmailAccount: {
      findFirst: vi.fn(async () => null),
      count: vi.fn(async () => 0),
      create: vi.fn(async ({ data }: any) => ({ id: "acc-1", ...data })),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
  };
  const getGroup = vi.fn(async () => ({
    values: {
      "oauth.microsoft_enabled": true,
      "oauth.microsoft_client_id": "ms-client-id",
      "oauth.microsoft_client_secret": "ms-client-secret",
      "oauth.microsoft_tenant_id": "common",
    },
  }));
  const getClientForTenant = vi.fn(async () => ({
    client: shared,
    strategy: "SHARED_SCHEMA",
    status: "ACTIVE",
  }));
  return {
    mockSharedClient: shared,
    mockGetGroup: getGroup,
    mockGetClientForTenant: getClientForTenant,
  };
});

vi.mock("../services/tenant-connection-manager.service", () => ({
  TenantConnectionManager: {
    getInstance: () => ({
      getClientForTenant: mockGetClientForTenant,
      getSharedClient: () => mockSharedClient,
    }),
  },
}));

vi.mock("../services/settings/settings.service", () => ({
  SettingsService: {
    getGroup: mockGetGroup,
  },
}));

import { prisma, rawPrisma } from "../prisma";
import { runWithTenantContext } from "../context/tenant-context";
import { MailOAuthService } from "../services/email/mail-oauth.service";
import { PaydeskPayrollService } from "../services/paydesk-payroll.service";

describe("Mail OAuth & Dynamic Prisma Proxy Recursion Guard", () => {
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    vi.restoreAllMocks();
  });

  it("does not throw Maximum call stack size exceeded if ctx.db is accidentally the proxy facade itself", async () => {
    const res = await runWithTenantContext(
      {
        tenantId: "tenant-1",
        userId: "user-1",
        roles: [],
        status: "ACTIVE",
        tenancyStrategy: "SHARED_SCHEMA",
        db: prisma as any,
      },
      async () => {
        return prisma.userEmailAccount.findFirst({
          where: { userId: "user-1", tenantId: "tenant-1", email: "alex@outlook.com" },
        });
      }
    );

    expect(res).toBeNull();
    expect(mockSharedClient.userEmailAccount.findFirst).toHaveBeenCalledTimes(1);
  });

  it("completes Microsoft Outlook handleOAuthCallback without Maximum call stack size exceeded", async () => {
    vi.spyOn(rawPrisma.tenant, "findUnique").mockResolvedValue({ id: "tenant-1" } as any);

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("login.microsoftonline.com") && url.includes("/oauth2/v2.0/token")) {
        return new Response(
          JSON.stringify({
            access_token: "ms-access-token",
            refresh_token: "ms-refresh-token",
            expires_in: 3600,
            scope: "offline_access User.Read Mail.Read Mail.ReadWrite Mail.Send",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("graph.microsoft.com/v1.0/me/mailFolders/inbox")) {
        return new Response(JSON.stringify({ id: "inbox-id", displayName: "Inbox" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("graph.microsoft.com/v1.0/me")) {
        return new Response(
          JSON.stringify({
            id: "ms-user-1",
            mail: "user@outlook.com",
            displayName: "Outlook Test User",
            userPrincipalName: "user@outlook.com",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("{}", { status: 404 });
    }) as any;

    const state = jwt.sign(
      {
        kind: "mail_oauth",
        provider: "microsoft",
        userId: "user-1",
        tenantId: "tenant-1",
        returnOrigin: "http://localhost:3000",
        returnPath: "/email",
        oauthFlow: "tab",
        redirectUri: "http://localhost:3000/api/oauth/mail/microsoft/callback",
      },
      getJwtSecret(),
      { expiresIn: "10m" }
    );

    const redirectUrl = await MailOAuthService.handleOAuthCallback("microsoft", {
      code: "auth-code-123",
      state,
    });

    expect(redirectUrl).toContain("mailConnected=microsoft");
    expect(redirectUrl).toContain("email=user%40outlook.com");
    expect(redirectUrl).toContain("mailOAuthFlow=tab");
    expect(redirectUrl).not.toContain("mailOAuthError");
    expect(mockSharedClient.userEmailAccount.create).toHaveBeenCalledTimes(1);
  });
});

describe("PaydeskPayrollService AppRole Query Guard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("queries userRole.findMany using only valid AppRole enum values", async () => {
    vi.spyOn(rawPrisma.payrollRun, "findFirst").mockResolvedValue({
      id: "run-1",
      tenantId: "tenant-1",
      totalNet: 500000,
      runType: "regular",
      approvalStatus: "UNDER_REVIEW",
      varianceSummary: {},
    } as any);
    vi.spyOn(PaydeskPayrollService, "getGuardrails").mockResolvedValue({
      requireTwoApproversAbove: 1000000,
      offCycleRequiresOutsideFinance: false,
    } as any);
    const findRolesSpy = vi.spyOn(rawPrisma.userRole, "findMany").mockResolvedValue([] as any);
    vi.spyOn(rawPrisma.approvalRequest, "findMany").mockResolvedValue([] as any);

    const chain = await PaydeskPayrollService.getRunApprovalChain("tenant-1", "run-1");

    expect(chain.runId).toBe("run-1");
    expect(findRolesSpy).toHaveBeenCalledTimes(1);
    const roleFilter = (findRolesSpy.mock.calls[0]?.[0] as any)?.where?.role?.in as string[];
    expect(roleFilter).toEqual(["hr_admin", "super_admin"]);
    for (const r of roleFilter) {
      expect(Object.values(AppRole)).toContain(r);
    }
  });
});
