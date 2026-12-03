import { describe, it, expect, vi, beforeEach } from "vitest";
import type { AuthRequest } from "../middleware/auth.js";

const mockPrisma = vi.hoisted(() => ({
  tenant: { findUnique: vi.fn() },
  employee: { findFirst: vi.fn(), count: vi.fn() },
  holiday: { findMany: vi.fn() },
  attendance: { findFirst: vi.fn(), count: vi.fn() },
  payslip: { findFirst: vi.fn() },
  helpdeskTicket: { findMany: vi.fn(), count: vi.fn(), create: vi.fn() },
  helpdeskComment: { create: vi.fn() },
  leaveRequest: { count: vi.fn() },
  attendanceRegularization: { count: vi.fn() },
  payrollRun: { findFirst: vi.fn() },
}));

const mockRawPrisma = vi.hoisted(() => ({
  platformSupportTicket: {
    create: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
}));

const mockGetDetailedBalances = vi.hoisted(() => vi.fn());
const mockGetActiveProviderRuntime = vi.hoisted(() => vi.fn());

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockRawPrisma,
}));

vi.mock("../services/leave.service", () => ({
  LeaveService: {
    getEmployeeDetailedBalances: mockGetDetailedBalances,
  },
}));

vi.mock("../services/ai-assistant.service", () => ({
  AiAssistantService: {
    getActiveProviderRuntime: mockGetActiveProviderRuntime,
  },
}));

vi.mock("../services/audit.service", () => ({
  AuditService: {
    logMutation: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    createOutboxEvent: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("../lib/super-audit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/super-audit.js")>();
  return {
    ...actual,
    writeSuperAuditLog: vi.fn().mockResolvedValue(undefined),
  };
});

import {
  getQuickTemplates,
  answerSupportChatbotQuery,
  createChatbotSupportTicket,
  listRecentChatbotTickets,
} from "../services/support-chatbot.service.js";

function makeReq(overrides: Partial<AuthRequest> & { user?: any } = {}): AuthRequest {
  return {
    method: "POST",
    path: "/api/ai/ask",
    user: {
      userId: "user-emp-1",
      email: "emp@acme.com",
      tenantId: "tenant-1",
      roles: ["employee"],
      permissions: [],
    },
    ...overrides,
  } as AuthRequest;
}

describe("Support & HR Chatbot Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.tenant.findUnique.mockResolvedValue({ name: "Acme Corp" });
    mockPrisma.holiday.findMany.mockResolvedValue([
      { name: "Independence Day", date: new Date("2026-08-15T00:00:00Z"), type: "public" },
    ]);
    mockGetActiveProviderRuntime.mockResolvedValue(null);
  });

  it("returns employee self-service templates vs HR operational templates", () => {
    const empTemplates = getQuickTemplates(makeReq({ user: { userId: "u1", roles: ["employee"], permissions: [] } }));
    const hrTemplates = getQuickTemplates(makeReq({ user: { userId: "u2", roles: ["hr_manager"], permissions: [] } }));

    expect(empTemplates.some((t) => t.id === "my-leave-balance")).toBe(true);
    expect(empTemplates.some((t) => t.id === "hr-overview")).toBe(false);

    expect(hrTemplates.some((t) => t.id === "hr-overview")).toBe(true);
    expect(hrTemplates.some((t) => t.id === "hr-payroll-status")).toBe(true);
  });

  it("answers leave balance query from scoped live data without calling HR queries for plain employee", async () => {
    mockPrisma.employee.findFirst.mockResolvedValue({
      id: "emp-1",
      firstName: "Asha",
      lastName: "Rao",
      employeeCode: "EMP-101",
      department: { name: "Engineering" },
      designation: { name: "Software Engineer" },
    });
    mockGetDetailedBalances.mockResolvedValue([
      { leaveTypeName: "Casual Leave", available: 7, used: 3, pending: 1, total: 11 },
      { leaveTypeName: "Sick Leave", available: 5, used: 1, pending: 0, total: 6 },
    ]);
    mockPrisma.attendance.findFirst.mockResolvedValue(null);
    mockPrisma.attendance.count.mockResolvedValue(12);
    mockPrisma.payslip.findFirst.mockResolvedValue(null);
    mockPrisma.helpdeskTicket.findMany.mockResolvedValue([]);

    const reply = await answerSupportChatbotQuery(makeReq(), "tenant-1", {
      prompt: "What is my current leave balance?",
    });

    expect(reply.mode).toBe("live_engine");
    expect(reply.intent).toBe("leave");
    expect(reply.canEscalatePlatform).toBe(false);
    expect(reply.hasEmployeeProfile).toBe(true);
    expect(reply.response).toContain("Casual Leave");
    expect(reply.response).toContain("**7** available");
    expect(mockPrisma.employee.count).not.toHaveBeenCalled();
    expect(mockRawPrisma.platformSupportTicket.count).not.toHaveBeenCalled();
  });

  it("blocks platform ticket escalation for standard employee and HR manager with 403", async () => {
    await expect(
      createChatbotSupportTicket(makeReq(), "tenant-1", {
        scope: "platform",
        subject: "Tenant provisioning issue",
        description: "Cannot configure SSO domain",
      })
    ).rejects.toMatchObject({ status: 403 });

    const hrManagerReq = makeReq({
      user: {
        userId: "user-hr-1",
        email: "hr@acme.com",
        tenantId: "tenant-1",
        roles: ["hr_manager", "hr_admin"],
        workspaceRole: "HR Manager",
        permissions: ["hrm.support", "platform.support"],
      },
    });
    await expect(
      createChatbotSupportTicket(hrManagerReq, "tenant-1", {
        scope: "platform",
        subject: "HR attempt to escalate to Super Admin",
        description: "Should only be permitted for Workspace Admins",
      })
    ).rejects.toMatchObject({ status: 403 });

    expect(mockRawPrisma.platformSupportTicket.create).not.toHaveBeenCalled();
  });

  it("creates employee HelpdeskTicket scoped to the authenticated employee", async () => {
    mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-1" });
    mockPrisma.helpdeskTicket.create.mockResolvedValue({
      id: "hd-1",
      ticketCode: "TICK-4210",
      subject: "Laptop charger fault",
      category: "IT & Hardware",
      priority: "high",
      status: "open",
    });
    mockPrisma.helpdeskComment.create.mockResolvedValue({ id: "c-1" });

    const created = await createChatbotSupportTicket(makeReq(), "tenant-1", {
      scope: "helpdesk",
      subject: "Laptop charger fault",
      category: "IT & Hardware",
      priority: "high",
      description: "Adapter sparks when plugged in.",
    });

    expect(created.scope).toBe("helpdesk");
    expect(created.ticket.ticketCode).toBe("TICK-4210");
    expect(mockPrisma.helpdeskTicket.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: "tenant-1",
          employeeId: "emp-1",
          priority: "high",
        }),
      })
    );
  });

  it("allows tenant_admin to escalate to PlatformSupportTicket and lists scoped recent tickets", async () => {
    const adminReq = makeReq({
      user: {
        userId: "user-admin-1",
        email: "admin@acme.com",
        tenantId: "tenant-1",
        roles: ["tenant_admin"],
        permissions: [],
      },
    });
    mockRawPrisma.platformSupportTicket.create.mockResolvedValue({
      id: "pt-1",
      ticketCode: "TIC12345",
      subject: "SSO SAML setup assistance",
      priority: "urgent",
      status: "open",
      messages: [],
    });

    const created = await createChatbotSupportTicket(adminReq, "tenant-1", {
      scope: "platform",
      subject: "SSO SAML setup assistance",
      priority: "urgent",
      description: "Need metadata verification.",
    });

    expect(created.scope).toBe("platform");
    expect(created.ticket.ticketCode).toBe("TIC12345");
    expect(mockRawPrisma.platformSupportTicket.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: "tenant-1",
          messages: {
            create: expect.objectContaining({
              senderType: "tenant_admin",
              senderName: "admin@acme.com",
              message: "Need metadata verification.",
            }),
          },
        }),
      })
    );

    mockPrisma.employee.findFirst.mockResolvedValue({ id: "emp-admin" });
    mockPrisma.helpdeskTicket.findMany.mockResolvedValue([]);
    mockRawPrisma.platformSupportTicket.findMany.mockResolvedValue([created.ticket]);

    const recent = await listRecentChatbotTickets(adminReq, "tenant-1");
    expect(recent.canEscalatePlatform).toBe(true);
    expect(recent.platformTickets).toHaveLength(1);
  });
});
