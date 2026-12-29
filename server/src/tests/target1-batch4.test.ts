import { describe, it, expect, vi } from "vitest";
import {
  CANONICAL_ROLE_TEMPLATES,
  seedCanonicalRoleTemplates,
  assignMultiRolesToUser,
  resolveAggregatedMultiRoleAssignment,
  revokeRoleFromUser,
} from "../services/rbac/role-templates.service";
import {
  buildEmployeePrivacyExport,
  createEmployeeErasureRequest,
} from "../services/privacy/employee-dsar.service";
import {
  LIFECYCLE_NOTIFICATION_EVENTS,
  dispatchLifecycleNotification,
} from "../services/recruitment-lifecycle-notifications.service";

describe("Target 1 — Batch 4 (FIX-065, FIX-066, FIX-067, FIX-075, FIX-076)", () => {
  it("FIX-065: seeds 8 canonical RoleTemplates including Payroll Admin, Recruiter, and Department Head without overwriting existing ones", async () => {
    const store = new Map<string, any>();
    const mockDb: any = {
      roleTemplate: {
        findUnique: vi.fn(async ({ where }: any) => store.get(where.code) || null),
        create: vi.fn(async ({ data }: any) => {
          store.set(data.code, data);
          return data;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const updated = { ...store.get(where.code), ...data };
          store.set(where.code, updated);
          return updated;
        }),
      },
    };

    const first = await seedCanonicalRoleTemplates(mockDb);
    expect(first.created).toBe(8);
    expect(store.has("payroll_admin")).toBe(true);
    expect(store.has("recruiter")).toBe(true);
    expect(store.has("department_head")).toBe(true);
    expect(CANONICAL_ROLE_TEMPLATES.every((t) => t.permissions.every((p) => !p.includes(":")))).toBe(true);

    // Idempotent second run should not overwrite
    const second = await seedCanonicalRoleTemplates(mockDb);
    expect(second.created).toBe(0);
    expect(second.updated).toBe(0);
  });

  it("FIX-066: supports multi-role assignment with aggregated permissions, revocation, and blocks privilege escalation", async () => {
    const roleCatalog: Record<string, any> = {
      "r-payroll": {
        id: "r-payroll",
        tenantId: "t1",
        name: "Payroll Admin",
        templateKey: "payroll_admin",
        isActive: true,
        permissionScopes: { "hrm.payroll.view": "BRANCH" },
        permissions: [{ permission: { code: "hrm.payroll.view" } }, { permission: { code: "hrm.payroll.run" } }],
      },
      "r-recruiter": {
        id: "r-recruiter",
        tenantId: "t1",
        name: "Recruiter",
        templateKey: "recruiter",
        isActive: true,
        permissionScopes: { "hrm.recruitment.manage": "DEPARTMENT" },
        permissions: [{ permission: { code: "hrm.recruitment.manage" } }],
      },
      "r-super": {
        id: "r-super",
        tenantId: "t1",
        name: "Super Admin",
        templateKey: "super_admin",
        isActive: true,
        permissions: [{ permission: { code: "platform.tenants.manage" } }],
      },
    };

    let primaryAssignment: any = null;
    let multiSetting: any = null;

    const mockTx: any = {
      userRoleAssignment: {
        upsert: vi.fn(async ({ create, update }: any) => {
          primaryAssignment = {
            userId: create.userId,
            tenantId: create.tenantId,
            roleId: update.roleId || create.roleId,
            role: roleCatalog[update.roleId || create.roleId],
          };
          return primaryAssignment;
        }),
        deleteMany: vi.fn(async () => {
          primaryAssignment = null;
        }),
      },
      setting: {
        findFirst: vi.fn(async () => multiSetting),
        create: vi.fn(async ({ data }: any) => {
          multiSetting = { id: "set-1", ...data };
          return multiSetting;
        }),
        update: vi.fn(async ({ data }: any) => {
          multiSetting = { ...multiSetting, ...data };
          return multiSetting;
        }),
        deleteMany: vi.fn(async () => {
          multiSetting = null;
        }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: "aud-1" }) },
    };

    const mockDb: any = {
      workspaceRole: {
        findMany: vi.fn(async ({ where }: any) =>
          (where.id.in as string[]).map((id) => roleCatalog[id]).filter(Boolean)
        ),
      },
      userRoleAssignment: {
        findUnique: vi.fn(async () => primaryAssignment),
      },
      setting: {
        findFirst: vi.fn(async () => multiSetting),
      },
      $transaction: vi.fn(async (cb: any) => cb(mockTx)),
    };

    // 1. Privilege escalation attempt by non-super-admin must be blocked
    await expect(
      assignMultiRolesToUser(mockDb, {
        tenantId: "t1",
        actorId: "hr-1",
        actorRoles: ["hr_admin"],
        actorPermissions: ["hrm.employees.view"],
        targetUserId: "u-target",
        roleIds: ["r-super"],
      })
    ).rejects.toMatchObject({ code: "PRIVILEGE_ESCALATION_BLOCKED" });

    // 2. Authorized admin assigns both Payroll Admin + Recruiter
    const assigned = await assignMultiRolesToUser(mockDb, {
      tenantId: "t1",
      actorId: "admin-1",
      actorRoles: ["tenant_admin"],
      actorPermissions: [],
      targetUserId: "u-target",
      roleIds: ["r-payroll", "r-recruiter"],
    });

    expect(assigned.roles).toHaveLength(2);
    expect(assigned.permissionCodes).toContain("hrm.payroll.run");
    expect(assigned.permissionCodes).toContain("hrm.recruitment.manage");
    expect(assigned.permissionScopes["hrm.payroll.view"]).toBe("BRANCH");

    // 3. Revoke Payroll Admin -> Recruiter remains primary
    const revoked = await revokeRoleFromUser(mockDb, {
      tenantId: "t1",
      actorId: "admin-1",
      targetUserId: "u-target",
      roleIdToRevoke: "r-payroll",
    });
    expect(revoked.remainingRoleIds).toEqual(["r-recruiter"]);

    const after = await resolveAggregatedMultiRoleAssignment(mockDb, "t1", "u-target");
    expect(after.roles.map((r) => r.id)).toEqual(["r-recruiter"]);
  });

  it("FIX-067: builds self-only DSAR privacy export, blocks cross-user export, and honors statutory legal hold on erasure requests", async () => {
    const auditLogs: any[] = [];
    const mockDb: any = {
      employee: {
        findFirst: vi.fn(async ({ where }: any) => {
          if (where.id === "emp-1" && where.tenantId === "t1") {
            return {
              id: "emp-1",
              tenantId: "t1",
              userId: "user-1",
              employeeCode: "EMP-101",
              firstName: "Priya",
              lastName: "Sharma",
              email: "priya@corp.in",
              status: "active",
              pan: "ABCDE1234F",
              aadhaar: "123456789012",
              bankAccount: "998877665544",
              department: { name: "Finance" },
              branch: { name: "Chennai HQ", code: "CHN" },
              designation: { name: "Analyst" },
            };
          }
          return null;
        }),
      },
      attendance: { count: vi.fn().mockResolvedValue(42) },
      leaveRequest: { findMany: vi.fn().mockResolvedValue([]) },
      payslip: { findMany: vi.fn().mockResolvedValue([]) },
      companyDocument: { findMany: vi.fn().mockResolvedValue([]) },
      helpdeskTicket: { findMany: vi.fn().mockResolvedValue([]) },
      courseEnrollment: { findMany: vi.fn().mockResolvedValue([]) },
      setting: { create: vi.fn().mockResolvedValue({ id: "er-1" }) },
      auditLog: {
        create: vi.fn(async ({ data }: any) => {
          auditLogs.push(data);
          return { id: "aud-dsar" };
        }),
      },
    };

    // Cross-user access must fail closed
    await expect(
      buildEmployeePrivacyExport(mockDb, {
        tenantId: "t1",
        userId: "user-attacker",
        employeeId: "emp-1",
      })
    ).rejects.toMatchObject({ code: "DSAR_IDENTITY_MISMATCH" });

    // Self-only export succeeds with masked statutory identifiers and zero PII in audit log
    const exported = await buildEmployeePrivacyExport(mockDb, {
      tenantId: "t1",
      userId: "user-1",
      employeeId: "emp-1",
    });
    expect(exported.records.profile.statutoryMasked.pan).toBe("******234F");
    expect(exported.records.profile.statutoryMasked.aadhaar).toBe("********9012");
    expect(exported.records.attendanceSummary.totalRecordsHeld).toBe(42);
    expect(JSON.stringify(auditLogs[0])).not.toContain("ABCDE1234F");

    // Erasure request enforces legal hold for statutory payroll records and deletes 0 records automatically
    const erasure = await createEmployeeErasureRequest(mockDb, {
      tenantId: "t1",
      userId: "user-1",
      employeeId: "emp-1",
      reason: "Requesting personal contact removal under DPDP Act.",
      requestedCategories: ["personal_profile_and_contact", "statutory_payroll_and_tax"],
    });
    expect(erasure.status).toBe("pending_dpo_review");
    expect(erasure.legalHoldApplied).toBe(true);
    expect(erasure.autoDeletedRecords).toBe(0);
  });

  it("FIX-076: covers all 19 Candidate-to-Employee lifecycle notification events with deterministic idempotency", async () => {
    expect(LIFECYCLE_NOTIFICATION_EVENTS).toHaveLength(19);
    const seenKeys = new Set<string>();
    const queueEmail = vi.fn(async (opts: any) => {
      const isDuplicate = seenKeys.has(opts.idempotencyKey);
      seenKeys.add(opts.idempotencyKey);
      return { queued: true, eventId: `evt-${seenKeys.size}`, isDuplicate };
    });

    for (const ev of LIFECYCLE_NOTIFICATION_EVENTS) {
      const res = await dispatchLifecycleNotification(
        {
          tenantId: "t1",
          event: ev,
          entityId: "ent-1",
          recipientEmail: "candidate@example.com",
          context: {
            candidateName: "Arun Kumar",
            jobTitle: "Senior Backend Engineer",
            employeeCode: "EMP-900",
          },
        },
        { queueEmail: queueEmail as any }
      );
      expect(res.emailQueued).toBe(true);
      expect(res.isDuplicateEmail).toBe(false);
    }

    expect(queueEmail).toHaveBeenCalledTimes(19);

    // Re-triggering the same event/entity/recipient deduplicates via idempotencyKey
    const dup = await dispatchLifecycleNotification(
      {
        tenantId: "t1",
        event: "offer.released",
        entityId: "ent-1",
        recipientEmail: "candidate@example.com",
        context: { candidateName: "Arun Kumar", jobTitle: "Senior Backend Engineer" },
      },
      { queueEmail: queueEmail as any }
    );
    expect(dup.isDuplicateEmail).toBe(true);
  });
});
