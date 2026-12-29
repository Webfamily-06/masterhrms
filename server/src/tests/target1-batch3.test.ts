import { describe, it, expect, vi } from "vitest";
import {
  extractAndStoreScormPackage,
  parseAndValidateScormZip,
  ScormSecurityError,
} from "../services/lms/scorm-package.service";
import { AssetService } from "../services/asset.service";
import { runHelpdeskSlaEscalationCron } from "../cron/wave2-core-automations.cron";
import {
  runCustomReportQuery,
  renderCustomReportCsv,
  renderCustomReportPdf,
  dispatchScheduledCustomReports,
  validateReportSpec,
} from "../services/reports/custom-report-builder.service";
import { computeAndPersistRevisionArrears } from "../services/payroll/revision-arrears-integration.service";

/** Minimal stored-mode (method 0) ZIP builder for deterministic SCORM tests */
function buildTestZip(entries: Array<{ name: string; content: string | Buffer }>): Buffer {
  const localChunks: Buffer[] = [];
  const cdChunks: Buffer[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, "utf8");
    const dataBuf = Buffer.isBuffer(e.content) ? e.content : Buffer.from(e.content, "utf8");

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // store
    localHeader.writeUInt32LE(0, 14); // crc (ignored by test parser)
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localChunks.push(localHeader, nameBuf, dataBuf);

    const cdHeader = Buffer.alloc(46);
    cdHeader.writeUInt32LE(0x02014b50, 0);
    cdHeader.writeUInt16LE(20, 4);
    cdHeader.writeUInt16LE(20, 6);
    cdHeader.writeUInt16LE(0, 10); // store
    cdHeader.writeUInt32LE(dataBuf.length, 20);
    cdHeader.writeUInt32LE(dataBuf.length, 24);
    cdHeader.writeUInt16LE(nameBuf.length, 28);
    cdHeader.writeUInt32LE(offset, 42);
    cdChunks.push(cdHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const cdBuf = Buffer.concat(cdChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localChunks, cdBuf, eocd]);
}

describe("Target 1 — Batch 3 (FIX-059, FIX-060, FIX-061, FIX-063, FIX-064)", () => {
  it("FIX-059: validates SCORM ZIP, isolates files inside tenant R2 prefix, and rejects Zip-Slip traversal", async () => {
    const manifestXml = `<?xml version="1.0"?><manifest><metadata><schemaversion>1.2</schemaversion></metadata><organizations><organization><title>POSH Compliance 2026</title></organization></organizations><resources><resource href="content/index.html"/></resources></manifest>`;
    const validZip = buildTestZip([
      { name: "imsmanifest.xml", content: manifestXml },
      { name: "content/index.html", content: "<html><body>SCORM</body></html>" },
    ]);

    const uploadedKeys: string[] = [];
    const mockProvider: any = {
      providerName: "r2",
      uploadBuffer: vi.fn(async (key: string) => {
        uploadedKeys.push(key);
        return true;
      }),
    };

    const meta = await extractAndStoreScormPackage({
      tenantId: "tenant-alpha",
      zipBuffer: validZip,
      packageId: "pkg-01",
      storageProvider: mockProvider,
    });

    expect(meta.scormVersion).toBe("1.2");
    expect(meta.title).toBe("POSH Compliance 2026");
    expect(meta.storagePrefix).toBe("tenants/tenant-alpha/lms/scorm/pkg-01/");
    expect(meta.launchStorageKey).toBe("tenants/tenant-alpha/lms/scorm/pkg-01/content/index.html");
    expect(uploadedKeys.every((k) => k.startsWith("tenants/tenant-alpha/lms/scorm/pkg-01/"))).toBe(true);

    // Zip-Slip path traversal must be rejected
    const evilZip = buildTestZip([
      { name: "imsmanifest.xml", content: manifestXml },
      { name: "../../etc/passwd", content: "root:x:0:0" },
    ]);
    expect(() => parseAndValidateScormZip(evilZip)).toThrow(ScormSecurityError);
  });

  it("FIX-060: transfers asset custody, computes WDV depreciation, and prevents duplicate F&F recovery deductions", async () => {
    // 1. WDV depreciation calculation
    const wdv = AssetService.computeDepreciationValues(
      {
        purchasePrice: 100000,
        salvageValue: 10000,
        usefulLifeMonths: 36,
        purchaseDate: new Date("2025-01-01"),
        depreciationMethod: "wdv",
      },
      new Date("2026-01-01")
    );
    expect(wdv.method).toBe("wdv");
    expect(wdv.currentBookValue).toBeLessThan(100000);
    expect(wdv.currentBookValue).toBeGreaterThan(10000);

    // 2. Asset custody transfer
    const mockTx: any = {
      assetAssignment: {
        findFirst: vi.fn().mockResolvedValue({ id: "asgn-1", status: "active", notes: null }),
        update: vi.fn().mockResolvedValue({ id: "asgn-1", status: "transferred" }),
        create: vi.fn().mockResolvedValue({ id: "asgn-2", status: "active", employeeId: "emp-2" }),
      },
      asset: {
        update: vi.fn().mockResolvedValue({ id: "ast-1", assignedEmployeeId: "emp-2", status: "assigned" }),
      },
      assetActivityLog: { create: vi.fn().mockResolvedValue({ id: "log-1" }) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: "aud-1" }) },
    };
    const mockDb: any = {
      asset: {
        findFirst: vi.fn().mockResolvedValue({
          id: "ast-1",
          tenantId: "t1",
          assetTag: "LAP-01",
          status: "assigned",
          assignedEmployeeId: "emp-1",
          condition: "good",
          purchasePrice: 80000,
          salvageValue: 5000,
          usefulLifeMonths: 36,
          purchaseDate: new Date("2025-06-01"),
          depreciationMethod: "wdv",
        }),
      },
      employee: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({ id: "emp-1", tenantId: "t1", firstName: "Asha", lastName: "Rao" })
          .mockResolvedValueOnce({ id: "emp-2", tenantId: "t1", firstName: "Karthik", lastName: "M", departmentId: "d1" }),
      },
      $transaction: vi.fn(async (cb: any) => cb(mockTx)),
    };

    const transferRes = await AssetService.transferAsset("t1", "admin-1", "ast-1", "emp-2", "good", "Role handoff", mockDb);
    expect(transferRes.fromEmployeeId).toBe("emp-1");
    expect(transferRes.toEmployeeId).toBe("emp-2");
    expect(mockTx.assetActivityLog.create).toHaveBeenCalledTimes(1);

    // 3. F&F asset recovery deduction + duplicate rejection
    const fnfTx: any = {
      employeeExit: { update: vi.fn().mockResolvedValue({ id: "exit-1", fnfSettlementAmount: 35000 }) },
      setting: { create: vi.fn().mockResolvedValue({ id: "led-1" }) },
      assetActivityLog: { create: vi.fn().mockResolvedValue({ id: "log-2" }) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: "aud-2" }) },
    };
    const fnfDb: any = {
      employeeExit: {
        findFirst: vi.fn().mockResolvedValue({
          id: "exit-1",
          tenantId: "t1",
          employeeId: "emp-1",
          fnfSettlementAmount: 50000,
          financeNotes: null,
        }),
      },
      asset: {
        findFirst: vi.fn().mockResolvedValue({
          id: "ast-1",
          tenantId: "t1",
          assetTag: "LAP-01",
          assignedEmployeeId: "emp-1",
          purchasePrice: 80000,
          salvageValue: 5000,
          usefulLifeMonths: 36,
          depreciationMethod: "wdv",
        }),
      },
      setting: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: "led-1" }), // 2nd call sees duplicate
      },
      $transaction: vi.fn(async (cb: any) => cb(fnfTx)),
    };

    const rec = await AssetService.applyFnfAssetRecovery(
      "t1",
      "admin-1",
      { exitId: "exit-1", assetId: "ast-1", recoveryAmount: 15000, reason: "Cracked screen" },
      fnfDb
    );
    expect(rec.updatedFnfAmount).toBe(35000);

    await expect(
      AssetService.applyFnfAssetRecovery(
        "t1",
        "admin-1",
        { exitId: "exit-1", assetId: "ast-1", recoveryAmount: 15000, reason: "Duplicate attempt" },
        fnfDb
      )
    ).rejects.toMatchObject({ code: "DUPLICATE_ASSET_RECOVERY" });
  });

  it("FIX-061: executes helpdesk_escalation_rules idempotently in SLA cron without duplicate escalation", async () => {
    const oldCreated = new Date(Date.now() - 10 * 3_600_000); // 10h ago
    const mockDb: any = {
      helpdeskTicket: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "tk-1",
            tenantId: "t1",
            ticketCode: "HD-1001",
            subject: "Payroll discrepancy",
            category: "Payroll & Salary",
            priority: "urgent",
            slaHours: 12,
            escalatedAt: null,
            createdAt: oldCreated,
            employee: { userId: "u-emp" },
          },
          {
            id: "tk-2",
            tenantId: "t1",
            ticketCode: "HD-1002",
            subject: "Already escalated",
            category: "Payroll & Salary",
            priority: "urgent",
            slaHours: 4,
            escalatedAt: new Date(), // already escalated -> must skip
            createdAt: oldCreated,
            employee: { userId: "u-emp" },
          },
        ]),
        update: vi.fn().mockResolvedValue({}),
      },
      helpdeskEscalationRule: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "rule-1",
            tenantId: "t1",
            name: "Urgent Payroll 4h",
            category: "Payroll & Salary",
            priority: "urgent",
            escalateAfterHours: 4,
            escalateToRole: "payroll_admin",
            isActive: true,
          },
        ]),
      },
      user: {
        findMany: vi.fn().mockResolvedValue([
          { id: "u-payroll", role: "payroll_admin", roles: [] },
        ]),
      },
      notification: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "n-1" }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: "a-1" }) },
    };

    const res = await runHelpdeskSlaEscalationCron({ tenantId: "t1", db: mockDb });
    expect(res.breached).toBe(2);
    expect(res.rulesTriggered).toBe(1); // tk-2 skipped because escalatedAt is set
    expect(mockDb.helpdeskTicket.update).toHaveBeenCalledTimes(1);
    expect(mockDb.notification.create).toHaveBeenCalledTimes(2); // owner + payroll_admin
    expect(res.errors).toBe(0);
  });

  it("FIX-063: validates authorized report columns, exports CSV/PDF safely, and dispatches scheduled emails", async () => {
    // Reject unauthorized sensitive fields
    expect(() =>
      validateReportSpec({ entitySource: "employees", selectedFields: ["passwordHash"] })
    ).toThrow(/Unauthorized/i);

    const mockDb: any = {
      employee: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([
          {
            employeeCode: "EMP-01",
            firstName: "=HYPERLINK(\"bad\")",
            lastName: "Tester",
            email: "tester@corp.in",
            position: "Engineer",
            employmentType: "full_time",
            status: "active",
            hireDate: new Date("2025-04-01"),
            department: { name: "Engineering" },
          },
        ]),
      },
      reportDefinition: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "rep-1",
            tenantId: "t1",
            name: "Weekly Headcount",
            entitySource: "employees",
            selectedFieldsJson: ["employeeCode", "fullName", "email"],
            filtersJson: {},
            scheduleCron: "0 8 * * 1",
            recipientsJson: ["hr@corp.in"],
            isActive: true,
          },
        ]),
      },
    };

    const result = await runCustomReportQuery(
      "t1",
      { entitySource: "employees", selectedFields: ["employeeCode", "fullName", "email"], page: 1, pageSize: 10 },
      mockDb
    );
    expect(result.rows).toHaveLength(1);

    const csv = renderCustomReportCsv(result);
    expect(csv).toContain("'=HYPERLINK"); // CSV formula injection neutralized

    const pdf = await renderCustomReportPdf(result, "Weekly Headcount");
    expect(pdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");

    const queued: any[] = [];
    const dispatchRes = await dispatchScheduledCustomReports({
      db: mockDb,
      tenantId: "t1",
      queueEmailFn: (async (opts: any) => {
        queued.push(opts);
        return { queued: true, eventId: "evt-1" };
      }) as any,
    });
    expect(dispatchRes.dispatched).toBe(1);
    expect(queued[0].to).toBe("hr@corp.in");
  });

  it("FIX-064: calculates statutory EPF/ESI retroactive arrears for locked payroll periods and prevents duplicates", async () => {
    const createdEntries: any[] = [];
    const mockDb: any = {
      payrollArrearEntry: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: "arr-1", monthsCount: 2, totalArrearAmount: 19280 }),
        create: vi.fn(async ({ data }: any) => {
          const entry = { id: "arr-1", ...data };
          createdEntries.push(entry);
          return entry;
        }),
      },
      payrollRun: {
        findMany: vi.fn().mockResolvedValue([
          { id: "run-1", year: 2026, month: 1, status: "paid" },
          { id: "run-2", year: 2026, month: 2, status: "locked" },
          { id: "run-3", year: 2026, month: 3, status: "draft" }, // open period -> excluded
        ]),
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: "aud-1" }) },
    };

    const first = await computeAndPersistRevisionArrears(mockDb, {
      tenantId: "t1",
      actorId: "hr-1",
      employeeId: "emp-1",
      compProposalId: "prop-1",
      cycleCode: "FY26-MERIT",
      proposedHikePct: 20,
      oldMonthlyCtc: 20000,
      newMonthlyCtc: 30000,
      oldBasicMonthly: 10000,
      newBasicMonthly: 15000,
      epfApplicable: true,
      esiApplicable: false,
      effectiveDate: new Date("2026-01-01"),
      appliedDate: new Date("2026-04-05"),
    });

    expect(first.hasArrears).toBe(true);
    expect(first.duplicateSkipped).toBe(false);
    expect(first.monthsCount).toBe(2); // Jan & Feb locked; Mar draft excluded
    expect(first.totalGrossArrear).toBe(20000);
    expect(first.totalEmployeeEpfDelta).toBe(1200); // (15000-10000)*12% = 600/mo * 2
    expect(first.totalNetPayableArrear).toBe(18800);
    expect(createdEntries).toHaveLength(1);

    // Second invocation for same proposal must skip duplicate generation
    const second = await computeAndPersistRevisionArrears(mockDb, {
      tenantId: "t1",
      actorId: "hr-1",
      employeeId: "emp-1",
      compProposalId: "prop-1",
      cycleCode: "FY26-MERIT",
      proposedHikePct: 20,
      oldMonthlyCtc: 20000,
      newMonthlyCtc: 30000,
      effectiveDate: new Date("2026-01-01"),
      appliedDate: new Date("2026-04-05"),
    });
    expect(second.duplicateSkipped).toBe(true);
    expect(createdEntries).toHaveLength(1);
  });
});
