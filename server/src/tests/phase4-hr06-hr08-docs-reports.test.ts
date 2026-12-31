import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { Readable } from "stream";

// =========================================================================
// Hoisted Mock State & Prisma / Service Mocks
// =========================================================================
const mockState = vi.hoisted(() => ({
  authUser: {
    userId: "u-hr-1",
    tenantId: "t-1",
    email: "hr@acme.test",
    roles: ["hr_admin"] as string[],
    permissions: [] as string[],
    deniedPermissions: [] as string[],
    workspaceRole: undefined as string | undefined,
  },
  employees: [] as any[],
  departments: [] as any[],
  companyDocuments: [] as any[],
  storedDocuments: [] as any[],
  documentTemplates: [] as any[],
  documentCategories: [] as any[],
  documentTypes: [] as any[],
  documentAcknowledgements: [] as any[],
  employeeContracts: [] as any[],
  contractTypes: [] as any[],
  generatedLetters: [] as any[],
  notifications: [] as any[],
  outboxEvents: [] as any[],
  userRoles: [] as any[],
  payslips: [] as any[],
  payrollRuns: [] as any[],
  attendance: [] as any[],
  leaveRequests: [] as any[],
  leaveTypes: [] as any[],
  reportDefinitions: [] as any[],
  queuedEmails: [] as any[],
  lastCalls: {} as Record<string, any>,
  entitlements: new Map<string, boolean>([
    ["hrms", true],
    ["smart-reports", true],
    ["commerce", false],
  ]),
}));

function buildMockDb() {
  const db: any = {
    tenant: {
      findUnique: vi.fn(async ({ where }: any) => ({
        id: where?.id || "t-1",
        name: "Acme <Corp> & Co",
        address: "100 Main St",
        phone: "+1-555-0100",
      })),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) => ({
        id: where?.id || "u-hr-1",
        email: "hr@acme.test",
        profile: { fullName: "HR Admin", avatarUrl: null },
      })),
      findFirst: vi.fn(async () => ({ id: "u-1", email: "user@acme.test" })),
    },
    userRole: {
      findMany: vi.fn(async ({ where }: any) =>
        mockState.userRoles.filter(
          (r) =>
            (!where?.tenantId || r.tenantId === where.tenantId) &&
            (!where?.role?.in || where.role.in.includes(r.role))
        )
      ),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          mockState.employees.find((e) => {
            if (where?.tenantId && e.tenantId !== where.tenantId) return false;
            if (where?.id && e.id !== where.id) return false;
            if (where?.userId && e.userId !== where.userId) return false;
            if (where?.status?.notIn && where.status.notIn.includes(e.status)) return false;
            return true;
          }) || null
        );
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        return mockState.employees.find((e) => e.id === where?.id) || null;
      }),
      findMany: vi.fn(async (args: any) => {
        mockState.lastCalls.employeeFindMany = args;
        const w = args?.where || {};
        const filtered = mockState.employees.filter((e) => {
          if (w.tenantId && e.tenantId !== w.tenantId) return false;
          if (w.managerId && e.managerId !== w.managerId) return false;
          if (w.departmentId?.in && !w.departmentId.in.includes(e.departmentId)) return false;
          if (w.id && typeof w.id === "string" && e.id !== w.id) return false;
          if (w.id?.in && !w.id.in.includes(e.id)) return false;
          if (w.status?.notIn && w.status.notIn.includes(e.status)) return false;
          return true;
        });
        return typeof args?.take === "number" ? filtered.slice(0, args.take) : filtered;
      }),
      count: vi.fn(async ({ where }: any = {}) => {
        const w = where || {};
        return mockState.employees.filter((e) => {
          if (w.tenantId && e.tenantId !== w.tenantId) return false;
          if (w.id && typeof w.id === "string" && e.id !== w.id) return false;
          if (w.id?.in && !w.id.in.includes(e.id)) return false;
          return true;
        }).length;
      }),
    },
    department: {
      findMany: vi.fn(async ({ where }: any = {}) => {
        const w = where || {};
        return mockState.departments.filter((d) => {
          if (w.tenantId && d.tenantId !== w.tenantId) return false;
          if (w.headEmployeeId && d.headEmployeeId !== w.headEmployeeId) return false;
          return true;
        });
      }),
    },
    companyDocument: {
      findUnique: vi.fn(async ({ where }: any) => {
        const doc = mockState.companyDocuments.find((d) => d.id === where?.id) || null;
        if (!doc) return null;
        const emp = doc.employeeId ? mockState.employees.find((e) => e.id === doc.employeeId) || null : null;
        return { ...doc, employee: emp };
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          mockState.companyDocuments.find((d) => {
            if (where?.id && d.id !== where.id) return false;
            if (where?.tenantId && d.tenantId !== where.tenantId) return false;
            if (where?.employeeId !== undefined && d.employeeId !== where.employeeId) return false;
            if (Array.isArray(where?.OR)) {
              const matched = where.OR.some((cond: any) => {
                if (typeof cond.fileUrl === "string") return d.fileUrl === cond.fileUrl;
                if (cond.fileUrl?.contains) return String(d.fileUrl || "").includes(cond.fileUrl.contains);
                if (cond.notes?.contains) return String(d.notes || "").includes(cond.notes.contains);
                return false;
              });
              if (!matched) return false;
            }
            return true;
          }) || null
        );
      }),
      findMany: vi.fn(async (args: any = {}) => {
        mockState.lastCalls.companyDocumentFindMany = args;
        const w = args?.where || {};
        return mockState.companyDocuments.filter((d) => {
          if (w.tenantId && d.tenantId !== w.tenantId) return false;
          if (w.employeeId?.in && !w.employeeId.in.includes(d.employeeId)) return false;
          if (typeof w.employeeId === "string" && d.employeeId !== w.employeeId) return false;
          if (w.documentTypeId?.in && !w.documentTypeId.in.includes(d.documentTypeId)) return false;
          if (w.status?.notIn && w.status.notIn.includes(d.status)) return false;
          if (typeof w.status === "string" && d.status !== w.status) return false;
          if (Array.isArray(w.AND)) {
            for (const clause of w.AND) {
              if (Array.isArray(clause.OR)) {
                const ok = clause.OR.some((sub: any) => {
                  if (sub.employeeId !== undefined && d.employeeId !== sub.employeeId) return false;
                  if (typeof sub.status === "string" && d.status !== sub.status) return false;
                  if (sub.status?.in && !sub.status.in.includes(d.status)) return false;
                  return true;
                });
                if (!ok) return false;
              }
              if (Array.isArray(clause.NOT)) {
                const forbidden = clause.NOT.some((sub: any) => {
                  if (sub.notes?.contains) {
                    return String(d.notes || "").toLowerCase().includes(sub.notes.contains.toLowerCase());
                  }
                  if (sub.title?.contains) {
                    return String(d.title || "").toLowerCase().includes(sub.title.contains.toLowerCase());
                  }
                  return false;
                });
                if (forbidden) return false;
              }
            }
          }
          return true;
        });
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `cdoc-${mockState.companyDocuments.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...data };
        mockState.companyDocuments.push(rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = mockState.companyDocuments.findIndex((d) => d.id === where.id);
        if (idx >= 0) {
          mockState.companyDocuments[idx] = { ...mockState.companyDocuments[idx], ...data };
          return mockState.companyDocuments[idx];
        }
        return { id: where.id, ...data };
      }),
      count: vi.fn(async () => mockState.companyDocuments.length),
    },
    storedDocument: {
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          mockState.storedDocuments.find(
            (s) => s.id === where?.id && (!where?.tenantId || s.tenantId === where.tenantId)
          ) || null
        );
      }),
    },
    documentCategory: {
      findMany: vi.fn(async () => mockState.documentCategories),
    },
    documentType: {
      findMany: vi.fn(async ({ where }: any = {}) =>
        mockState.documentTypes.filter(
          (t) =>
            (!where?.tenantId || t.tenantId === where.tenantId) &&
            (where?.isRequired === undefined || t.isRequired === where.isRequired) &&
            (where?.isActive === undefined || t.isActive === where.isActive)
        )
      ),
    },
    documentTemplate: {
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          mockState.documentTemplates.find(
            (t) => t.id === where?.id && (!where?.tenantId || t.tenantId === where.tenantId)
          ) || null
        );
      }),
    },
    generatedLetter: {
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `let-${mockState.generatedLetters.length + 1}`, ...data };
        mockState.generatedLetters.push(rec);
        return rec;
      }),
      findMany: vi.fn(async ({ where }: any = {}) =>
        mockState.generatedLetters.filter(
          (l) =>
            (!where?.tenantId || l.tenantId === where.tenantId) &&
            (!where?.employeeId || l.employeeId === where.employeeId)
        )
      ),
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.generatedLetters.find(
          (l) => l.id === where?.id && (!where?.tenantId || l.tenantId === where.tenantId)
        ) || null
      ),
    },
    documentAcknowledgement: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.documentAcknowledgements.find(
          (a) => a.id === where?.id && (!where?.tenantId || a.tenantId === where.tenantId)
        ) || null
      ),
      findMany: vi.fn(async ({ where }: any = {}) =>
        mockState.documentAcknowledgements
          .filter((a) => {
            if (where?.tenantId && a.tenantId !== where.tenantId) return false;
            if (where?.documentId && a.documentId !== where.documentId) return false;
            if (where?.status && a.status !== where.status) return false;
            return true;
          })
          .map((a) => ({
            ...a,
            employee: mockState.employees.find((e) => e.id === a.employeeId) || null,
          }))
      ),
      create: vi.fn(async ({ data }: any) => {
        const dup = mockState.documentAcknowledgements.find(
          (a) =>
            a.tenantId === data.tenantId &&
            a.documentId === data.documentId &&
            a.employeeId === data.employeeId
        );
        if (dup) {
          const err: any = new Error("Unique constraint failed on the fields: (`tenant_id`,`document_id`,`employee_id`)");
          err.code = "P2002";
          throw err;
        }
        const rec = { id: `ack-${mockState.documentAcknowledgements.length + 1}`, createdAt: new Date(), ...data };
        mockState.documentAcknowledgements.push(rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = mockState.documentAcknowledgements.findIndex((a) => a.id === where.id);
        if (idx >= 0) {
          mockState.documentAcknowledgements[idx] = { ...mockState.documentAcknowledgements[idx], ...data };
          return mockState.documentAcknowledgements[idx];
        }
        return { id: where.id, ...data };
      }),
    },
    contractType: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.contractTypes.find(
          (ct) => ct.id === where?.id && (!where?.tenantId || ct.tenantId === where.tenantId)
        ) || null
      ),
    },
    employeeContract: {
      count: vi.fn(async () => mockState.employeeContracts.length),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `con-${mockState.employeeContracts.length + 1}`, ...data };
        mockState.employeeContracts.push(rec);
        return rec;
      }),
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.employeeContracts.find(
          (c) => c.id === where?.id && (!where?.tenantId || c.tenantId === where.tenantId)
        ) || null
      ),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    employeeExit: {
      findUnique: vi.fn(async ({ where }: any) => {
        const emp = mockState.employees[0];
        if (!emp || where?.id !== "exit-1") return null;
        return {
          id: "exit-1",
          tenantId: emp.tenantId,
          employeeId: emp.id,
          relievingLetterCode: "REL-1001",
          lastWorkingDay: new Date("2026-06-30T00:00:00Z"),
          fnfSettledAt: new Date("2026-06-30T00:00:00Z"),
          exitType: "resignation",
          fnfSettlementAmount: 50000,
          employee: emp,
          tenant: { id: emp.tenantId, name: "Acme Corp", address: "1 Main St", phone: "123" },
        };
      }),
      update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
    },
    notification: {
      findFirst: vi.fn(async ({ where }: any) => {
        const key = where?.metadataJson?.equals;
        return (
          mockState.notifications.find(
            (n) =>
              (!where?.tenantId || n.tenantId === where.tenantId) &&
              (!key || n.metadataJson?.idempotencyKey === key)
          ) || null
        );
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `notif-${mockState.notifications.length + 1}`, createdAt: new Date(), ...data };
        mockState.notifications.push(rec);
        return rec;
      }),
    },
    outboxEvent: {
      findFirst: vi.fn(async ({ where }: any) => {
        const key = where?.payload?.equals;
        return (
          mockState.outboxEvents.find(
            (o) =>
              (!where?.tenantId || o.tenantId === where.tenantId) &&
              (!where?.entityId || o.entityId === where.entityId) &&
              (!key || o.payload?.idempotencyKey === key)
          ) || null
        );
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `out-${mockState.outboxEvents.length + 1}`, ...data };
        mockState.outboxEvents.push(rec);
        return rec;
      }),
    },
    payslip: {
      count: vi.fn(async () => mockState.payslips.length),
      aggregate: vi.fn(async () => {
        const sumGross = mockState.payslips.reduce((s, p) => s + Number(p.grossSalary || 0), 0);
        const sumDed = mockState.payslips.reduce((s, p) => s + Number(p.deductions || 0), 0);
        const sumNet = mockState.payslips.reduce((s, p) => s + Number(p.netSalary || 0), 0);
        return { _sum: { grossSalary: sumGross, deductions: sumDed, netSalary: sumNet }, _count: mockState.payslips.length };
      }),
      findMany: vi.fn(async (args: any) => {
        mockState.lastCalls.payslipFindMany = args;
        return mockState.payslips;
      }),
    },
    payrollRun: {
      findMany: vi.fn(async () => mockState.payrollRuns),
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.payrollRuns.find(
          (r) => r.id === where?.id && (!where?.tenantId || r.tenantId === where.tenantId)
        ) || null
      ),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = mockState.payrollRuns.findIndex((r) => r.id === where.id);
        if (idx >= 0) {
          mockState.payrollRuns[idx] = { ...mockState.payrollRuns[idx], ...data };
          return mockState.payrollRuns[idx];
        }
        return { id: where.id, ...data };
      }),
    },
    attendance: {
      count: vi.fn(async ({ where }: any = {}) => {
        return mockState.attendance.filter((a) => {
          if (where?.tenantId && a.tenantId !== where.tenantId) return false;
          if (where?.employeeId?.in && !where.employeeId.in.includes(a.employeeId)) return false;
          if (typeof where?.employeeId === "string" && a.employeeId !== where.employeeId) return false;
          return true;
        }).length;
      }),
      groupBy: vi.fn(async ({ where }: any = {}) => {
        const rows = mockState.attendance.filter((a) => {
          if (where?.tenantId && a.tenantId !== where.tenantId) return false;
          if (where?.employeeId?.in && !where.employeeId.in.includes(a.employeeId)) return false;
          return true;
        });
        const map = new Map<string, number>();
        for (const r of rows) map.set(r.status, (map.get(r.status) || 0) + 1);
        return Array.from(map.entries()).map(([status, _count]) => ({ status, _count }));
      }),
      aggregate: vi.fn(async ({ where }: any = {}) => {
        const rows = mockState.attendance.filter((a) => {
          if (where?.tenantId && a.tenantId !== where.tenantId) return false;
          if (where?.employeeId?.in && !where.employeeId.in.includes(a.employeeId)) return false;
          return true;
        });
        return {
          _sum: {
            hours: rows.reduce((s, r) => s + Number(r.hours || 0), 0),
            overtimeMinutes: rows.reduce((s, r) => s + Number(r.overtimeMinutes || 0), 0),
          },
        };
      }),
      findMany: vi.fn(async (args: any = {}) => {
        mockState.lastCalls.attendanceFindMany = args;
        const w = args?.where || {};
        const rows = mockState.attendance.filter((a) => {
          if (w.tenantId && a.tenantId !== w.tenantId) return false;
          if (w.employeeId?.in && !w.employeeId.in.includes(a.employeeId)) return false;
          if (typeof w.employeeId === "string" && a.employeeId !== w.employeeId) return false;
          return true;
        });
        return typeof args?.take === "number" ? rows.slice(0, args.take) : rows;
      }),
    },
    leaveRequest: {
      count: vi.fn(async ({ where }: any = {}) => {
        const w = where || {};
        return mockState.leaveRequests.filter((l) => {
          if (w.tenantId && l.tenantId !== w.tenantId) return false;
          if (w.status && l.status !== w.status) return false;
          if (w.employeeId?.in && !w.employeeId.in.includes(l.employeeId)) return false;
          return true;
        }).length;
      }),
      groupBy: vi.fn(async ({ by, where }: any = {}) => {
        const w = where || {};
        const rows = mockState.leaveRequests.filter((l) => {
          if (w.tenantId && l.tenantId !== w.tenantId) return false;
          if (w.employeeId?.in && !w.employeeId.in.includes(l.employeeId)) return false;
          return true;
        });
        const keyField = Array.isArray(by) ? by[0] : "status";
        const map = new Map<string, number>();
        for (const r of rows) {
          const k = String(r[keyField] ?? "unknown");
          map.set(k, (map.get(k) || 0) + 1);
        }
        return Array.from(map.entries()).map(([val, _count]) => ({ [keyField]: val, _count }));
      }),
      aggregate: vi.fn(async ({ where }: any = {}) => {
        const w = where || {};
        const rows = mockState.leaveRequests.filter((l) => {
          if (w.tenantId && l.tenantId !== w.tenantId) return false;
          if (w.status && l.status !== w.status) return false;
          if (w.employeeId?.in && !w.employeeId.in.includes(l.employeeId)) return false;
          return true;
        });
        return {
          _count: rows.length,
          _sum: { days: rows.reduce((s, r) => s + Number(r.days || 0), 0) },
        };
      }),
      findMany: vi.fn(async (args: any = {}) => {
        mockState.lastCalls.leaveRequestFindMany = args;
        const w = args?.where || {};
        const rows = mockState.leaveRequests.filter((l) => {
          if (w.tenantId && l.tenantId !== w.tenantId) return false;
          if (w.status && l.status !== w.status) return false;
          if (w.employeeId?.in && !w.employeeId.in.includes(l.employeeId)) return false;
          return true;
        });
        return typeof args?.take === "number" ? rows.slice(0, args.take) : rows;
      }),
    },
    leaveType: {
      findMany: vi.fn(async () => mockState.leaveTypes),
    },
    jobPosting: { findMany: vi.fn(async () => []) },
    trainingCourse: { findMany: vi.fn(async () => []) },
    holiday: { findMany: vi.fn(async () => []) },
    meeting: { findMany: vi.fn(async () => []) },
    reportDefinition: {
      findFirst: vi.fn(async ({ where }: any) =>
        mockState.reportDefinitions.find(
          (r) => r.id === where?.id && (!where?.tenantId || r.tenantId === where.tenantId)
        ) || null
      ),
      findMany: vi.fn(async ({ where }: any = {}) => {
        mockState.lastCalls.reportDefinitionFindMany = where;
        return mockState.reportDefinitions.filter((r) => {
          if (where?.tenantId && r.tenantId !== where.tenantId) return false;
          if (where?.id && r.id !== where.id) return false;
          if (where?.isActive !== undefined && r.isActive !== where.isActive) return false;
          if (where?.scheduleCron?.not === null && !r.scheduleCron) return false;
          return true;
        });
      }),
    },
    $transaction: vi.fn(async (ops: any) => {
      if (Array.isArray(ops)) return Promise.all(ops);
      return ops(db);
    }),
  };
  return db;
}

const mockDb = vi.hoisted(() => ({ current: null as any }));
const prismaProxy = vi.hoisted(
  () =>
    new Proxy(
      {},
      {
        get(_target, prop) {
          const active = mockDb.current;
          if (!active) return undefined;
          const val = (active as any)[prop];
          return typeof val === "function" ? val.bind(active) : val;
        },
      }
    )
);

vi.mock("../prisma", () => ({
  prisma: prismaProxy,
  rawPrisma: prismaProxy,
}));
vi.mock("../prisma.js", () => ({
  prisma: prismaProxy,
  rawPrisma: prismaProxy,
}));

vi.mock("../context/tenant-context", () => ({
  getTenantDb: () => prismaProxy,
  getTenantContext: () => ({ tenantId: mockState.authUser.tenantId, db: prismaProxy }),
}));
vi.mock("../context/tenant-context.js", () => ({
  getTenantDb: () => prismaProxy,
  getTenantContext: () => ({ tenantId: mockState.authUser.tenantId, db: prismaProxy }),
}));

vi.mock("../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { ...mockState.authUser };
    next();
  },
  requireRole: () => (_req: any, _res: any, next: any) => next(),
}));
vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.user = { ...mockState.authUser };
    next();
  },
  requireRole: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    req.tenantContext = { tenantId: req.tenantId };
    next();
  },
  resolveTenantContextOrPlatformSuper: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    req.tenantContext = { tenantId: req.tenantId };
    next();
  },
}));
vi.mock("../middleware/tenant-context.middleware.js", () => ({
  resolveTenantContext: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    req.tenantContext = { tenantId: req.tenantId };
    next();
  },
  resolveTenantContextOrPlatformSuper: (req: any, _res: any, next: any) => {
    req.tenantId = req.user?.tenantId || "t-1";
    req.tenantContext = { tenantId: req.tenantId };
    next();
  },
}));

vi.mock("../middleware/store-scope.middleware", () => ({
  resolveStoreScope: (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../middleware/entitlements", () => ({
  checkTenantEntitlement: vi.fn(async (_t: string, slug: string) => ({
    entitled: mockState.entitlements.get(slug) ?? true,
  })),
  requireCoreModule: () => (_req: any, _res: any, next: any) => next(),
  requireEntitlement: (slug: string) => (_req: any, res: any, next: any) => {
    if (mockState.entitlements.get(slug) === false) {
      return res.status(403).json({ error: `Entitlement '${slug}' required` });
    }
    next();
  },
}));

vi.mock("../services/factories/storage.factory", () => ({
  StorageFactory: {
    getDriver: vi.fn(async () => ({
      getStream: vi.fn(async (_t: string, id: string) => {
        const buf = Buffer.from(`%PDF-1.4 mock-${id}`);
        return {
          stream: Readable.from([buf]),
          metadata: {
            mimeType: "application/pdf",
            sizeBytes: buf.length,
            originalName: `doc-${id}.pdf`,
            sha256Hash: "abc123",
          },
        };
      }),
    })),
  },
}));

vi.mock("../services/storage/local-encrypted-storage.service", () => ({
  storageService: {
    save: vi.fn(async (_tenantId: string, file: any, entityType: string, entityId: string, uploadedById?: string) => {
      mockState.lastCalls.storageSave = { file, entityType, entityId, uploadedById };
      return {
        id: "sdoc-rel-1",
        sha256Hash: "sha256-rel-hash",
        uploadedById: uploadedById ?? null,
      };
    }),
  },
}));

vi.mock("../services/notification.service", () => ({
  NotificationService: {
    createNotification: vi.fn(async (params: any) => {
      const rec = {
        id: `notif-${mockState.notifications.length + 1}`,
        tenantId: params.tenantId,
        userId: params.userId,
        title: params.title,
        body: params.message,
        metadataJson: params.metadata || {},
      };
      mockState.notifications.push(rec);
      return rec;
    }),
  },
}));
vi.mock("../services/notification.service.js", () => ({
  NotificationService: {
    createNotification: vi.fn(async (params: any) => {
      const rec = {
        id: `notif-${mockState.notifications.length + 1}`,
        tenantId: params.tenantId,
        userId: params.userId,
        title: params.title,
        body: params.message,
        metadataJson: params.metadata || {},
      };
      mockState.notifications.push(rec);
      return rec;
    }),
  },
}));

vi.mock("../services/outbox.service", () => ({
  OutboxService: {
    createOutboxEvent: vi.fn(async (params: any) => {
      const rec = {
        id: `out-${mockState.outboxEvents.length + 1}`,
        tenantId: params.tenantId,
        entityType: params.entityType,
        entityId: params.entityId,
        eventType: params.eventType,
        payload: { ...(params.payload || {}), _metadata: params.metadata },
      };
      mockState.outboxEvents.push(rec);
      return rec;
    }),
  },
}));
vi.mock("../services/outbox.service.js", () => ({
  OutboxService: {
    createOutboxEvent: vi.fn(async (params: any) => {
      const rec = {
        id: `out-${mockState.outboxEvents.length + 1}`,
        tenantId: params.tenantId,
        entityType: params.entityType,
        entityId: params.entityId,
        eventType: params.eventType,
        payload: { ...(params.payload || {}), _metadata: params.metadata },
      };
      mockState.outboxEvents.push(rec);
      return rec;
    }),
  },
}));

vi.mock("../services/audit.service", () => ({
  AuditService: { logMutation: vi.fn(async () => ({})) },
}));
vi.mock("../services/audit.service.js", () => ({
  AuditService: { logMutation: vi.fn(async () => ({})) },
}));

vi.mock("../services/email-outbox.service", () => ({
  EmailOutboxService: {
    queueEmail: vi.fn(async (payload: any) => {
      mockState.queuedEmails.push(payload);
      return { id: `mail-${mockState.queuedEmails.length}` };
    }),
  },
}));

vi.mock("../socket", () => ({ broadcastToTenant: vi.fn() }));
vi.mock("../socket.js", () => ({ broadcastToTenant: vi.fn() }));

// Import SUTs after mocks
import { documentsRouter } from "../routes/documents.routes";
import { hrDocumentsRouter, normalizeHrDocStatus } from "../routes/hr-documents.routes";
import { meDocumentsRouter } from "../routes/me-documents.routes";
import { documentService } from "../services/document.service";
import { RelievingLetterService } from "../services/relieving-letter.service";
import { DocumentExpiryService } from "../services/document-expiry.service";
import { DocumentComplianceService } from "../services/document-compliance.service";
import { SmartReportsService } from "../services/smart-reports.service";
import { smartReportsRouter } from "../routes/smart-reports.routes";
import { hrDashboardRouter } from "../routes/hr-dashboard.routes";
import { payrollRouter } from "../routes/payroll.routes";
import { wave4ApprovedRouter } from "../routes/wave4-approved-apis.routes";

function makeApp(mountPath: string, router: any) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  return app;
}

describe("Phase 4 — Cluster D (HR-06 Documents & Policies + HR-08 HR Reports & Analytics)", () => {
  beforeEach(() => {
    mockDb.current = buildMockDb();
    mockState.authUser = {
      userId: "u-hr-1",
      tenantId: "t-1",
      email: "hr@acme.test",
      roles: ["hr_admin"],
      permissions: [],
      deniedPermissions: [],
      workspaceRole: undefined,
    };
    mockState.employees = [
      {
        id: "emp-1",
        tenantId: "t-1",
        userId: "u-emp-1",
        firstName: "Alice",
        lastName: "Verma",
        employeeCode: "EMP-001",
        email: "alice@acme.test",
        status: "active",
        position: "Senior Engineer",
        departmentId: "dept-1",
        department: { id: "dept-1", name: "Engineering" },
        designation: { id: "des-1", name: "Senior Engineer" },
        joinedAt: new Date("2024-01-15T00:00:00Z"),
        managerId: "emp-mgr",
      },
      {
        id: "emp-2",
        tenantId: "t-1",
        userId: "u-emp-2",
        firstName: "Bob",
        lastName: "Shah",
        employeeCode: "EMP-002",
        email: "bob@acme.test",
        status: "active",
        position: "Analyst",
        departmentId: "dept-2",
        department: { id: "dept-2", name: "Finance" },
        designation: { id: "des-2", name: "Financial Analyst" },
        joinedAt: new Date("2024-05-01T00:00:00Z"),
        managerId: "emp-other-mgr",
      },
      {
        id: "emp-exited",
        tenantId: "t-1",
        userId: "u-exited",
        firstName: "Priya",
        lastName: "Nair",
        employeeCode: "EMP-009",
        email: "priya@acme.test",
        status: "terminated",
        position: "Product Manager",
        departmentId: "dept-1",
        department: { id: "dept-1", name: "Engineering" },
      },
      {
        id: "emp-mgr",
        tenantId: "t-1",
        userId: "u-mgr-1",
        firstName: "Vikram",
        lastName: "Rao",
        employeeCode: "EMP-010",
        email: "vikram@acme.test",
        status: "active",
        position: "Engineering Manager",
        departmentId: "dept-1",
        department: { id: "dept-1", name: "Engineering" },
      },
    ];
    mockState.departments = [
      { id: "dept-1", tenantId: "t-1", name: "Engineering", headEmployeeId: "emp-mgr" },
      { id: "dept-2", tenantId: "t-1", name: "Finance", headEmployeeId: "emp-other-mgr" },
    ];
    mockState.companyDocuments = [];
    mockState.storedDocuments = [];
    mockState.documentTemplates = [];
    mockState.documentCategories = [];
    mockState.documentTypes = [];
    mockState.documentAcknowledgements = [];
    mockState.employeeContracts = [];
    mockState.contractTypes = [];
    mockState.generatedLetters = [];
    mockState.notifications = [];
    mockState.outboxEvents = [];
    mockState.userRoles = [{ tenantId: "t-1", userId: "u-hr-1", role: "hr_admin" }];
    mockState.payslips = [];
    mockState.payrollRuns = [];
    mockState.attendance = [];
    mockState.leaveRequests = [];
    mockState.leaveTypes = [];
    mockState.reportDefinitions = [];
    mockState.queuedEmails = [];
    mockState.lastCalls = {};
  });

  // =========================================================================
  // P4-HR06-001 (P0): Relieving Letter Stream + Terminated Read-Only + Vault Renewed Docs
  // =========================================================================
  describe("P4-HR06-001: StoredDocument stream ownership via CompanyDocument, RelievingLetterService & /me/documents", () => {
    it("allows owning employee to stream HR-uploaded / null-uploadedById Relieving Letter while blocking peers & unlinked blobs", async () => {
      const app = makeApp("/api/documents", documentsRouter);
      mockState.storedDocuments = [
        { id: "sdoc-rel-1", tenantId: "t-1", uploadedById: "u-hr-1" },
        { id: "sdoc-rel-null", tenantId: "t-1", uploadedById: null },
        { id: "sdoc-unlinked", tenantId: "t-1", uploadedById: null },
      ];
      mockState.companyDocuments = [
        {
          id: "cdoc-rel-1",
          tenantId: "t-1",
          employeeId: "emp-exited",
          fileUrl: "/api/documents/sdoc-rel-1/stream",
          status: "verified",
          notes: "Relieving letter. Storage ID: sdoc-rel-1",
        },
        {
          id: "cdoc-rel-null",
          tenantId: "t-1",
          employeeId: "emp-exited",
          fileUrl: "/api/documents/sdoc-rel-null/stream",
          status: "verified",
          notes: "Relieving letter. Storage ID: sdoc-rel-null",
        },
      ];

      // Terminated owner CAN stream both HR-uploaded and null-uploadedById relieving letters
      mockState.authUser = { ...mockState.authUser, userId: "u-exited", roles: ["employee"] };
      expect((await request(app).get("/api/documents/sdoc-rel-1/stream")).status).toBe(200);
      expect((await request(app).get("/api/documents/sdoc-rel-null/stream")).status).toBe(200);

      // Unlinked StoredDocument with null uploadedById still fails closed (403)
      expect((await request(app).get("/api/documents/sdoc-unlinked/stream")).status).toBe(403);

      // Peer employee CANNOT stream exited employee's relieving letter (403)
      mockState.authUser = { ...mockState.authUser, userId: "u-emp-2", roles: ["employee"] };
      expect((await request(app).get("/api/documents/sdoc-rel-1/stream")).status).toBe(403);
    });

    it("RelievingLetterService defensively resolves uploadedById object/string and links CompanyDocument cleanly", async () => {
      const res = await RelievingLetterService.generateAndStoreRelievingLetter(
        "t-1",
        "exit-1",
        { userId: "u-hr-99" }
      );
      expect(res.success).toBe(true);
      expect(res.downloadUrl).toBe("/api/documents/sdoc-rel-1/stream");
      expect(mockState.lastCalls.storageSave.uploadedById).toBe("u-hr-99");
      expect(mockState.companyDocuments[0]?.fileUrl).toBe("/api/documents/sdoc-rel-1/stream");
    });

    it("allows terminated employees read-only GET on /me/documents & /letters, exposes pending_verification renewals, and blocks POST mutations", async () => {
      const app = makeApp("/api/v1/me/documents", meDocumentsRouter);
      mockState.companyDocuments = [
        { id: "d-rel", tenantId: "t-1", employeeId: "emp-exited", title: "Relieving Letter", status: "verified", notes: "" },
        { id: "d-rnw", tenantId: "t-1", employeeId: "emp-1", title: "Renewed Passport", status: "pending_verification", notes: "" },
        { id: "d-pol", tenantId: "t-1", employeeId: null, title: "Code of Conduct", status: "published", notes: "" },
        { id: "d-pol-draft", tenantId: "t-1", employeeId: null, title: "Draft Policy", status: "draft", notes: "" },
      ];
      mockState.generatedLetters = [
        { id: "let-1", tenantId: "t-1", employeeId: "emp-exited", title: "Experience Letter", letterType: "Experience" },
      ];

      // Terminated employee gets read-only access to historical docs & letters
      mockState.authUser = { ...mockState.authUser, userId: "u-exited", roles: ["employee"] };
      const docsRes = await request(app).get("/api/v1/me/documents");
      expect(docsRes.status).toBe(200);
      expect(docsRes.body.map((d: any) => d.id)).toContain("d-rel");
      expect(docsRes.body.map((d: any) => d.id)).toContain("d-pol");
      expect(docsRes.body.map((d: any) => d.id)).not.toContain("d-pol-draft");

      const lettersRes = await request(app).get("/api/v1/me/documents/letters");
      expect(lettersRes.status).toBe(200);
      expect(lettersRes.body).toHaveLength(1);

      // Terminated employee is BLOCKED on POST mutations (403)
      const reqPost = await request(app)
        .post("/api/v1/me/documents/requests")
        .send({ letterType: "Bonafide", purpose: "Bank" });
      expect(reqPost.status).toBe(403);

      const renewPost = await request(app)
        .post("/api/v1/me/documents/d-rel/renew")
        .send({ fileUrl: "https://cdn.acme.test/new.pdf", fileName: "new.pdf" });
      expect(renewPost.status).toBe(403);

      // Active employee sees newly renewed pending_verification document in Vault
      mockState.authUser = { ...mockState.authUser, userId: "u-emp-1", roles: ["employee"] };
      const activeDocs = await request(app).get("/api/v1/me/documents");
      expect(activeDocs.status).toBe(200);
      expect(activeDocs.body.map((d: any) => d.id)).toContain("d-rnw");
    });
  });

  // =========================================================================
  // P4-HR06-002 (P1): Employee Self-Verification & Shared Policy E-Sign Vandalism
  // =========================================================================
  describe("P4-HR06-002: Block employee self-verification, shared policy e-sign, and re-signing", () => {
    it("defaults non-HR uploads to pending_verification (never verified) and blocks signing public policies or already-signed docs", async () => {
      const app = makeApp("/api/documents", documentsRouter);

      // Regular employee upload with requiresSignature: false -> pending_verification
      mockState.authUser = { ...mockState.authUser, userId: "u-emp-1", roles: ["employee"] };
      const empUpload = await request(app).post("/api/documents").send({
        title: "PAN Card Copy",
        category: "KYC",
        fileName: "pan.pdf",
        fileType: "application/pdf",
        fileUrl: "https://cdn.acme.test/pan.pdf",
        requiresSignature: false,
      });
      expect(empUpload.status).toBe(201);
      expect(empUpload.body.status).toBe("pending_verification");

      // Block signing shared company-wide policy (employeeId: null)
      mockState.companyDocuments.push({
        id: "doc-public-policy",
        tenantId: "t-1",
        employeeId: null,
        title: "Company Code of Conduct",
        category: "Company Policy",
        status: "published",
        notes: "",
      });
      const signPublic = await request(app)
        .post("/api/documents/doc-public-policy/sign")
        .send({ signatureDataUrl: "data:image/png;base64,AA", signerName: "Alice" });
      expect(signPublic.status).toBe(400);
      expect(signPublic.body.code).toBe("POLICY_REQUIRES_ACKNOWLEDGEMENT");

      // Block re-signing already-signed employee document (409 ALREADY_SIGNED)
      mockState.companyDocuments.push({
        id: "doc-already-signed",
        tenantId: "t-1",
        employeeId: "emp-1",
        title: "Signed Offer Letter",
        category: "Employment Contract",
        status: "signed",
        signedAt: new Date("2026-01-01T00:00:00Z"),
        notes: "",
      });
      const resign = await request(app)
        .post("/api/documents/doc-already-signed/sign")
        .send({ signatureDataUrl: "data:image/png;base64,BB", signerName: "Alice" });
      expect(resign.status).toBe(409);
      expect(resign.body.code).toBe("ALREADY_SIGNED");
    });
  });

  // =========================================================================
  // P4-HR06-003 (P1): Letter HTML/XSS Escaping, Authoritative Field Protection & Inactive Template Guard
  // =========================================================================
  describe("P4-HR06-003: DocumentService.generateLetter XSS escaping, anti-spoofing, ReDoS safety & inactive template block", () => {
    it("HTML-escapes tokens, prevents spoofing authoritative fields, handles regex/$& safely, and blocks inactive templates", async () => {
      mockState.documentTemplates = [
        {
          id: "tpl-active",
          tenantId: "t-1",
          isActive: true,
          content: "<p>{{companyName}} | {{employeeName}} ({{employeeCode}}) | Note: {{customNote}} | Dollar: {{salaryNote}}</p>",
        },
        {
          id: "tpl-inactive",
          tenantId: "t-1",
          isActive: false,
          content: "<p>Archived</p>",
        },
      ];

      const generated = await documentService.generateLetter("t-1", {
        employeeId: "emp-1",
        templateId: "tpl-active",
        letterType: "Bonafide",
        title: "Letter <b>Title</b>",
        customData: {
          employeeName: "SPOOFED CEO",
          employeeCode: "SPOOF-999",
          companyName: "EVIL CORP",
          customNote: '<script>alert("xss")</script>',
          salaryNote: "$100 $$ $&",
          "(a+)+$": "redos-key",
          "[unclosed": "bad-regex-key",
        },
      });

      expect(generated.contentHtml).not.toContain("<script>");
      expect(generated.contentHtml).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
      expect(generated.contentHtml).toContain("Alice Verma");
      expect(generated.contentHtml).toContain("EMP-001");
      expect(generated.contentHtml).toContain("Acme &lt;Corp&gt; &amp; Co");
      expect(generated.contentHtml).not.toContain("SPOOFED CEO");
      expect(generated.contentHtml).toContain("$100 $$ $&amp;");

      // Inactive template MUST be blocked
      await expect(
        documentService.generateLetter("t-1", {
          employeeId: "emp-1",
          templateId: "tpl-inactive",
          letterType: "Bonafide",
          title: "Should Fail",
        })
      ).rejects.toMatchObject({ status: 409, code: "TEMPLATE_INACTIVE" });
    });
  });

  // =========================================================================
  // P4-HR06-004 (P1): Document Rejection Preserves Access Tags & Notifies Employee
  // =========================================================================
  describe("P4-HR06-004: POST /api/documents/:id/reject preserves security tags and notifies employee", () => {
    it("retains [Private]/[Owner:...]/[SharedWith:...] tags and emits NotificationService alert", async () => {
      const app = makeApp("/api/documents", documentsRouter);
      mockState.companyDocuments = [
        {
          id: "doc-priv-1",
          tenantId: "t-1",
          employeeId: "emp-1",
          documentCode: "DOC-4040",
          title: "Salary Revision",
          category: "Compensation",
          status: "pending_verification",
          notes: "Initial upload [Owner:u-emp-1] [Private] [SharedWith:u-mgr-1]",
        },
      ];

      const res = await request(app)
        .post("/api/documents/doc-priv-1/reject")
        .send({ reason: "Scan is blurry" });

      expect(res.status).toBe(200);
      expect(res.body.document.status).toBe("rejected");
      expect(res.body.document.notes).toContain("[Owner:u-emp-1]");
      expect(res.body.document.notes).toContain("[Private]");
      expect(res.body.document.notes).toContain("[SharedWith:u-mgr-1]");
      expect(res.body.document.notes).toContain("Rejected: Scan is blurry");

      expect(mockState.notifications).toHaveLength(1);
      expect(mockState.notifications[0].userId).toBe("u-emp-1");
      expect(mockState.notifications[0].title).toContain("Document Rejected");
    });
  });

  // =========================================================================
  // P4-HR06-005 (P1): Vault Status Preservation & Strict fileUrl Validation
  // =========================================================================
  describe("P4-HR06-005: Preserve vault statuses & block javascript:/data:text/html fileUrl schemes", () => {
    it("normalizeHrDocStatus preserves pending_verification, rejected, superseded, verified, signed", () => {
      expect(normalizeHrDocStatus("pending_verification")).toBe("pending_verification");
      expect(normalizeHrDocStatus("rejected")).toBe("rejected");
      expect(normalizeHrDocStatus("superseded")).toBe("superseded");
      expect(normalizeHrDocStatus("verified")).toBe("verified");
      expect(normalizeHrDocStatus("signed")).toBe("signed");
    });

    it("rejects javascript: and data:text/html fileUrl across hr-documents, documents, and me-documents renew", async () => {
      const hrApp = makeApp("/api/hr/documents", hrDocumentsRouter);
      const docApp = makeApp("/api/documents", documentsRouter);
      const meApp = makeApp("/api/v1/me/documents", meDocumentsRouter);

      const jsHr = await request(hrApp).post("/api/hr/documents").send({
        title: "XSS Doc",
        fileName: "policy.pdf",
        fileType: "application/pdf",
        fileUrl: "javascript:alert(1)",
      });
      expect(jsHr.status).toBe(400);
      expect(jsHr.body.code).toBe("UNSAFE_DOCUMENT_URL");

      const dataHtmlHr = await request(hrApp).post("/api/hr/documents").send({
        title: "Data HTML Doc",
        fileName: "policy.pdf",
        fileType: "application/pdf",
        fileUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      });
      expect(dataHtmlHr.status).toBe(400);

      // Renew endpoints also reject javascript: URLs
      mockState.companyDocuments = [
        {
          id: "doc-old-1",
          tenantId: "t-1",
          employeeId: "emp-1",
          documentCode: "DOC-100",
          title: "Passport",
          category: "KYC",
          status: "verified",
        },
      ];
      const jsDocRenew = await request(docApp).post("/api/documents/doc-old-1/renew").send({
        fileName: "passport.pdf",
        fileType: "application/pdf",
        fileUrl: "javascript:alert(document.cookie)",
      });
      expect(jsDocRenew.status).toBe(400);
      expect(jsDocRenew.body.code).toBe("UNSAFE_DOCUMENT_URL");

      mockState.authUser = { ...mockState.authUser, userId: "u-emp-1", roles: ["employee"] };
      const jsMeRenew = await request(meApp).post("/api/v1/me/documents/doc-old-1/renew").send({
        fileName: "passport.pdf",
        fileType: "application/pdf",
        fileUrl: "javascript:alert(1)",
      });
      expect(jsMeRenew.status).toBe(400);
      expect(jsMeRenew.body.code).toBe("UNSAFE_DOCUMENT_URL");
    });
  });

  // =========================================================================
  // P4-HR06-006 (P1): Acknowledgement Tenant Validation, P2002->409, Immutability & Version Re-Ack
  // =========================================================================
  describe("P4-HR06-006: Acknowledgement & contract tenant FK checks, P2002 409, immutable ack & version re-ack", () => {
    it("validates cross-tenant FKs, maps duplicate ack to 409, blocks timestamp overwrite & resets acks on file version bump", async () => {
      const app = makeApp("/api/hr/documents", hrDocumentsRouter);
      mockState.companyDocuments = [
        {
          id: "pol-1",
          tenantId: "t-1",
          employeeId: null,
          documentCode: "POL-1",
          title: "Security Policy",
          category: "Company Policy",
          fileUrl: "https://cdn.acme.test/sec-v1.pdf",
          version: "1.0",
          status: "published",
        },
      ];

      // Cross-tenant / missing documentId -> 404
      const badDoc = await request(app)
        .post("/api/hr/documents/acknowledgements")
        .send({ documentId: "foreign-doc", employeeId: "emp-1" });
      expect(badDoc.status).toBe(404);

      // Cross-tenant / missing employeeId on contracts -> 404
      const badContract = await request(app)
        .post("/api/hr/documents/contracts")
        .send({ employeeId: "foreign-emp", startDate: "2026-01-01" });
      expect(badContract.status).toBe(404);

      // Valid acknowledgement assignment -> 201; duplicate -> 409
      const okAck = await request(app)
        .post("/api/hr/documents/acknowledgements")
        .send({ documentId: "pol-1", employeeId: "emp-1" });
      expect(okAck.status).toBe(201);
      const ackId = okAck.body.id;

      const dupAck = await request(app)
        .post("/api/hr/documents/acknowledgements")
        .send({ documentId: "pol-1", employeeId: "emp-1" });
      expect(dupAck.status).toBe(409);
      expect(dupAck.body.code).toBe("ACKNOWLEDGEMENT_ALREADY_EXISTS");

      // Acknowledge once -> 200; acknowledge again -> 409 ALREADY_ACKNOWLEDGED
      const firstAck = await request(app)
        .patch(`/api/hr/documents/acknowledgements/${ackId}/acknowledge`)
        .send({ note: "Read and understood" });
      expect(firstAck.status).toBe(200);

      const secondAck = await request(app)
        .patch(`/api/hr/documents/acknowledgements/${ackId}/acknowledge`)
        .send({ note: "Tamper attempt" });
      expect(secondAck.status).toBe(409);
      expect(secondAck.body.code).toBe("ALREADY_ACKNOWLEDGED");

      // Updating policy fileUrl bumps version 1.0 -> 1.1 and resets prior acknowledged record to pending
      const versionBump = await request(app)
        .put("/api/hr/documents/pol-1")
        .send({
          fileUrl: "https://cdn.acme.test/sec-v1.1.pdf",
          fileName: "sec-v1.1.pdf",
          fileType: "application/pdf",
        });
      expect(versionBump.status).toBe(200);
      expect(versionBump.body.version).toBe("1.1");
      expect(versionBump.body.reacknowledgementsTriggered).toBe(1);
      expect(mockState.documentAcknowledgements[0].status).toBe("pending");
      expect(mockState.documentAcknowledgements[0].acknowledgedAt).toBeNull();
      expect(mockState.documentAcknowledgements[0].comments).toContain("Re-ack required for v1.1");
    });
  });

  // =========================================================================
  // P4-HR06-007 (P1): Expiry Cron UTC + Idempotency & Compliance False-Positive Fix
  // =========================================================================
  describe("P4-HR06-007: DocumentExpiryService UTC & idempotency + DocumentComplianceService status accuracy", () => {
    it("prevents infinite duplicate expiry alerts on company-wide docs (employeeId: null) and computes UTC day deltas", async () => {
      const cls = DocumentExpiryService.classifyDocument(
        { status: "verified", expiryDate: "2026-06-15T23:30:00Z" },
        new Date("2026-06-10T01:00:00Z")
      );
      expect(cls.daysRemaining).toBe(5);
      expect(cls.stage).toBe("7_days");

      const companyPolicyDoc = {
        id: "doc-co-exp",
        tenantId: "t-1",
        employeeId: null,
        documentCode: "POL-EXP",
        title: "ISO-27001 Certificate",
        expiryDate: new Date("2026-06-15T00:00:00Z"),
      };

      const run1 = await DocumentExpiryService.dispatchExpiryNotification({
        tenantId: "t-1",
        document: companyPolicyDoc,
        stage: "7_days",
        daysRemaining: 5,
        dbOverride: mockDb.current,
      });
      expect(run1).toEqual({ dispatched: true, alreadyProcessed: false });
      const notifCountAfterRun1 = mockState.notifications.length;
      const outboxCountAfterRun1 = mockState.outboxEvents.length;

      const run2 = await DocumentExpiryService.dispatchExpiryNotification({
        tenantId: "t-1",
        document: companyPolicyDoc,
        stage: "7_days",
        daysRemaining: 5,
        dbOverride: mockDb.current,
      });
      expect(run2).toEqual({ dispatched: false, alreadyProcessed: true });
      expect(mockState.notifications.length).toBe(notifCountAfterRun1);
      expect(mockState.outboxEvents.length).toBe(outboxCountAfterRun1);
    });

    it("never marks draft or pending_signature mandatory documents as COMPLIANT", async () => {
      mockState.documentTypes = [
        { id: "dt-1", tenantId: "t-1", name: "NDA", code: "NDA", isRequired: true, isActive: true },
        { id: "dt-2", tenantId: "t-1", name: "PAN Card", code: "PAN", isRequired: true, isActive: true },
      ];
      mockState.companyDocuments = [
        { id: "d1", tenantId: "t-1", employeeId: "emp-1", documentTypeId: "dt-1", status: "pending_signature", title: "NDA", documentCode: "D1" },
        { id: "d2", tenantId: "t-1", employeeId: "emp-1", documentTypeId: "dt-2", status: "draft", title: "PAN Draft", documentCode: "D2" },
      ];

      const empComp = await DocumentComplianceService.getEmployeeDocumentCompliance("t-1", "emp-1", mockDb.current);
      expect(empComp.compliantCount).toBe(0);
      expect(empComp.complianceRate).toBe(0);
      expect(empComp.checklist.find((c) => c.documentTypeId === "dt-1")?.fulfillmentStatus).toBe("PENDING");
      expect(empComp.checklist.find((c) => c.documentTypeId === "dt-2")?.fulfillmentStatus).toBe("NON_COMPLIANT");

      const tenantSummary = await DocumentComplianceService.getTenantComplianceSummary("t-1", {}, mockDb.current);
      expect(tenantSummary.compliantObligations).toBe(0);
    });
  });

  // =========================================================================
  // P4-HR08-001 (P0): Single-Report Dispatch Scoping
  // =========================================================================
  describe("P4-HR08-001: POST /report-definitions/:id/dispatch dispatches ONLY requested :id", () => {
    it("filters dispatch strictly to req.params.id within tenantId and skips sibling scheduled reports", async () => {
      const app = makeApp("/api/hr/wave4", wave4ApprovedRouter);
      mockState.reportDefinitions = [
        {
          id: "rep-target",
          tenantId: "t-1",
          name: "Target Report",
          entitySource: "employees",
          selectedFieldsJson: ["employeeCode", "email"],
          filtersJson: {},
          scheduleCron: "0 8 * * 1",
          recipientsJson: ["target@acme.test"],
          isActive: true,
        },
        {
          id: "rep-sibling",
          tenantId: "t-1",
          name: "Sibling Report",
          entitySource: "employees",
          selectedFieldsJson: ["employeeCode"],
          filtersJson: {},
          scheduleCron: "0 8 * * 1",
          recipientsJson: ["sibling@acme.test"],
          isActive: true,
        },
      ];

      const res = await request(app).post("/api/hr/wave4/report-definitions/rep-target/dispatch").send({});
      expect(res.status).toBe(200);
      expect(res.body.scheduledCount).toBe(1);
      expect(res.body.dispatched).toBe(1);
      expect(mockState.queuedEmails).toHaveLength(1);
      expect(mockState.queuedEmails[0].to).toBe("target@acme.test");
    });
  });

  // =========================================================================
  // P4-HR08-004 (P1): Mask Statutory & Bank PII on GET /api/payroll/payslips
  // =========================================================================
  describe("P4-HR08-004: GET /api/payroll/payslips masks aadhaar, pan, uan, bankAccount, bankIfsc", () => {
    it("returns masked last-4 identifiers instead of raw PII on payslip list", async () => {
      const app = makeApp("/api/payroll", payrollRouter);
      mockState.payslips = [
        {
          id: "slip-1",
          tenantId: "t-1",
          employeeId: "emp-1",
          periodMonth: 5,
          periodYear: 2026,
          grossSalary: 100000,
          deductions: 15000,
          netSalary: 85000,
          employee: {
            id: "emp-1",
            firstName: "Alice",
            lastName: "Verma",
            pan: "ABCDE1234F",
            aadhaar: "123456789012",
            uan: "100900800700",
            bankAccount: "98765432109876",
            bankIfsc: "HDFC0001234",
          },
        },
      ];

      const res = await request(app).get("/api/payroll/payslips");
      expect(res.status).toBe(200);
      const emp = res.body[0].employee;
      expect(emp.pan).toMatch(/^•+234F$/);
      expect(emp.aadhaar).toMatch(/^•+9012$/);
      expect(emp.uan).toMatch(/^•+0700$/);
      expect(emp.bankAccount).toMatch(/^•+9876$/);
      expect(emp.bankIfsc).toMatch(/^•+1234$/);
      expect(JSON.stringify(res.body)).not.toContain("ABCDE1234F");
      expect(JSON.stringify(res.body)).not.toContain("123456789012");
    });
  });

  // =========================================================================
  // P4-HR08-005 (P1): SmartReportsService Data Integrity & Manager Scope
  // =========================================================================
  describe("P4-HR08-005: SmartReports basicSalary, designation string, UTC keys, DB aggregates & manager scoping", () => {
    it("reads real basicSalary from breakdown JSON and serializes designation.name (never [object Object])", async () => {
      mockState.payslips = [
        {
          id: "slip-1",
          tenantId: "t-1",
          grossSalary: 120000,
          deductions: 20000,
          netSalary: 100000,
          periodMonth: 5,
          periodYear: 2026,
          status: "paid",
          breakdown: { earnings: { basic: 60000, hra: 30000 } },
          employee: {
            id: "emp-1",
            firstName: "Alice",
            lastName: "Verma",
            employeeCode: "EMP-001",
            position: "Senior Engineer",
            designation: { id: "des-1", name: "Principal Architect" },
            department: { name: "Engineering" },
          },
        },
      ];

      const sheet = await SmartReportsService.getPayrollSheet("t-1");
      expect(sheet.records[0].basicSalary).toBe(60000);
      expect(sheet.records[0].designation).toBe("Principal Architect");
      const csv = SmartReportsService.generateCsv("payroll-sheet", sheet);
      expect(csv).not.toContain("[object Object]");
      expect(csv).toContain("Principal Architect");
    });

    it("uses UTC YYYY-MM-DD calendar keys, real totalEmployees count, and DB-aggregated approvedDays", async () => {
      mockState.attendance = [
        {
          id: "att-1",
          tenantId: "t-1",
          employeeId: "emp-1",
          date: new Date("2026-05-01T00:00:00Z"),
          status: "present",
          hours: 8.5,
          overtimeMinutes: 30,
          employee: mockState.employees[0],
        },
        {
          id: "att-2",
          tenantId: "t-1",
          employeeId: "emp-1",
          date: new Date("2026-06-01T00:00:00Z"),
          status: "absent",
          hours: 0,
          overtimeMinutes: 0,
          employee: mockState.employees[0],
        },
      ];

      const att = await SmartReportsService.getAttendanceSummary("t-1", { employeeLimit: 1 });
      expect(att.metrics.totalEmployees).toBe(mockState.employees.length);
      expect(att.calendarRows[0].days["2026-05-01"]?.status).toBe("present");
      expect(att.calendarRows[0].days["2026-06-01"]?.status).toBe("absent");

      // 250 approved leave requests -> approvedDays must reflect DB aggregate (250 * 2 = 500), not 200-row slice (400)
      mockState.leaveRequests = Array.from({ length: 250 }, (_, i) => ({
        id: `lr-${i}`,
        tenantId: "t-1",
        employeeId: "emp-1",
        status: "approved",
        days: 2,
        startDate: new Date("2026-05-01T00:00:00Z"),
        endDate: new Date("2026-05-02T00:00:00Z"),
        employee: mockState.employees[0],
        leaveType: { name: "Annual Leave" },
      }));

      const leaveRep = await SmartReportsService.getLeaveReport("t-1");
      expect(leaveRep.records).toHaveLength(200);
      expect(leaveRep.metrics.approvedDays).toBe(500);
    });

    it("scopes manager / store_manager strictly to direct reports & headed departments on attendance & leave reports", async () => {
      const app = makeApp("/api/smart-reports", smartReportsRouter);
      mockState.attendance = [
        { id: "att-1", tenantId: "t-1", employeeId: "emp-1", date: new Date("2026-05-10T00:00:00Z"), status: "present", hours: 8, employee: mockState.employees[0] },
        { id: "att-2", tenantId: "t-1", employeeId: "emp-2", date: new Date("2026-05-10T00:00:00Z"), status: "present", hours: 8, employee: mockState.employees[1] },
      ];

      mockState.authUser = { ...mockState.authUser, userId: "u-mgr-1", roles: ["manager"] };
      const scopedRes = await request(app).get("/api/smart-reports/attendance-summary");
      expect(scopedRes.status).toBe(200);
      const returnedEmpNames = scopedRes.body.data.records.map((r: any) => r.employeeName);
      expect(returnedEmpNames).toContain("Alice Verma");
      expect(returnedEmpNames).not.toContain("Bob Shah");

      // Requesting out-of-scope employee explicitly -> 403
      const forbiddenRes = await request(app).get("/api/smart-reports/leave-report?employeeId=emp-2");
      expect(forbiddenRes.status).toBe(403);
    });
  });

  // =========================================================================
  // P4-HR08-006 (P1): HR Dashboard PayrollRun periodMonth/Year, Leave Aggregates & Published Reopen Block
  // =========================================================================
  describe("P4-HR08-006: hr-dashboard periodMonth/periodYear, un-truncated leave aggregates & immutable published payroll", () => {
    it("reads periodMonth/periodYear (not createdAt), computes full leave aggregates, and blocks reopening published/closed runs", async () => {
      const app = makeApp("/api/hr/dashboard", hrDashboardRouter);
      mockState.authUser = {
        ...mockState.authUser,
        roles: ["company_admin"],
        permissions: ["hrm.payroll.view", "hrm.payroll.approve"],
      };
      mockState.payrollRuns = [
        {
          id: "run-jan",
          tenantId: "t-1",
          periodMonth: 1,
          periodYear: 2026,
          totalNet: 500000,
          totalDeductions: 50000,
          status: "draft",
          approvalStatus: "OUTPUTS_GENERATED",
          isPublished: true,
          createdAt: new Date("2026-02-05T00:00:00Z"), // Finalized in Feb -> must still label "Jan 2026"
        },
      ];
      mockState.leaveRequests = Array.from({ length: 120 }, (_, i) => ({
        id: `lr-${i}`,
        tenantId: "t-1",
        employeeId: "emp-1",
        leaveTypeId: "lt-1",
        status: "pending",
        days: 1,
        startDate: new Date("2026-05-01T00:00:00Z"),
        endDate: new Date("2026-05-01T00:00:00Z"),
        employee: mockState.employees[0],
        leaveType: { id: "lt-1", name: "Annual Leave" },
      }));
      mockState.leaveTypes = [{ id: "lt-1", name: "Annual Leave" }];

      const dashRes = await request(app).get("/api/hr/dashboard?from=2026-05-01&to=2026-05-31");
      expect(dashRes.status).toBe(200);
      expect(dashRes.body.data.payroll.history[0].label).toBe("Jan 2026");
      expect(dashRes.body.data.leaveSummary.pendingCount).toBe(120);
      expect(dashRes.body.data.leaveSummary.totalRequests).toBe(120);
      expect(dashRes.body.data.pendingApprovals).toHaveLength(6);

      // Reopening published / OUTPUTS_GENERATED payroll run MUST return 409 PAYROLL_RUN_IMMUTABLE
      const reopenRes = await request(app)
        .post("/api/hr/dashboard/masterhrms-widgets/payroll/run-jan/approve")
        .send({ reopen: true });
      expect(reopenRes.status).toBe(409);
      expect(reopenRes.body.code).toBe("PAYROLL_RUN_IMMUTABLE");
    });
  });
});
