import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
const prisma = rawPrisma || proxiedPrisma;
import { SettingsService } from "./settings/settings.service";

export interface SystemIdConfig {
  autoGenerate: boolean;
  companyPrefix: string;
  locationPrefix: string;
  sequenceStart: number;
  sequenceDigits: number;
  separator: string;
}

export class EmployeeSystemIdService {
  /**
   * Fetch System ID configuration for a tenant with fallbacks
   */
  static async getConfig(tenantId: string): Promise<SystemIdConfig> {
    const [
      autoGenerate,
      companyPrefix,
      locationPrefix,
      sequenceStart,
      sequenceDigits,
      separator,
    ] = await Promise.all([
      SettingsService.get<boolean>("TENANT", tenantId, "hr.employee_id.auto_generate").catch(() => null),
      SettingsService.get<string>("TENANT", tenantId, "hr.employee_id.company_prefix").catch(() => null),
      SettingsService.get<string>("TENANT", tenantId, "hr.employee_id.location_prefix").catch(() => null),
      SettingsService.get<number>("TENANT", tenantId, "hr.employee_id.sequence_start").catch(() => null),
      SettingsService.get<number>("TENANT", tenantId, "hr.employee_id.sequence_digits").catch(() => null),
      SettingsService.get<string>("TENANT", tenantId, "hr.employee_id.separator").catch(() => null),
    ]);

    const normalizedLocationPrefix =
      locationPrefix && String(locationPrefix).trim().length > 0
        ? String(locationPrefix).trim().toUpperCase()
        : "NONE";

    return {
      autoGenerate: autoGenerate !== false,
      companyPrefix: companyPrefix && String(companyPrefix).trim().length > 0 ? String(companyPrefix).trim().toUpperCase() : "AUTO",
      // P4-HR09-001: Preserve "AUTO" and "NONE" verbatim so branch auto-prefixing works and GET->PUT round-trips cleanly
      locationPrefix: normalizedLocationPrefix,
      sequenceStart: Number(sequenceStart) || 1,
      sequenceDigits: Number(sequenceDigits) || 3,
      separator: separator !== null && separator !== undefined ? separator : "",
    };
  }

  /**
   * Helper to derive 3-letter uppercase prefix from a name or code
   */
  static cleanPrefix(text?: string | null, fallback = "EMP"): string {
    if (!text) return fallback;
    const clean = text.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (clean.length === 0) return fallback;
    return clean.slice(0, 3).padEnd(3, "X");
  }

  /**
   * Resolve company prefix from workspace company name settings, tenant name, or custom setting
   */
  static async resolveCompanyPrefix(tenantId: string, customConfigPrefix?: string): Promise<string> {
    if (customConfigPrefix && customConfigPrefix !== "AUTO") {
      return this.cleanPrefix(customConfigPrefix, "EMP");
    }
    const [settingNameA, settingNameB, tenant] = await Promise.all([
      SettingsService.get<string>("TENANT", tenantId, "general.company_name").catch(() => null),
      SettingsService.get<string>("TENANT", tenantId, "company_name").catch(() => null),
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { name: true, slug: true },
      }),
    ]);
    const companyName = settingNameA || settingNameB || tenant?.name || tenant?.slug;
    return this.cleanPrefix(companyName, "EMP");
  }

  /**
   * Resolve optional location prefix from custom setting or branch
   */
  static async resolveLocationPrefix(
    tenantId: string,
    branchId?: string | null,
    customLocationPrefix?: string
  ): Promise<string> {
    const normalized = String(customLocationPrefix || "").trim().toUpperCase();
    if (!normalized || normalized === "NONE") {
      return "";
    }
    if (normalized !== "AUTO") {
      return this.cleanPrefix(normalized, "BRN");
    }
    if (!branchId) return "";

    const branch = await prisma.branch.findFirst({
      where: { id: branchId, tenantId },
      select: { name: true, code: true },
    });

    if (branch?.code) {
      return this.cleanPrefix(branch.code, "BRN");
    }
    return this.cleanPrefix(branch?.name, "");
  }

  /**
   * Format Employee System ID cleanly as <Company3><001> (e.g. MAS001) or with optional separator/location.
   */
  static formatSystemId(
    compPrefix: string,
    locPrefix: string,
    seqNum: number,
    config: Pick<SystemIdConfig, "sequenceDigits" | "separator">
  ): string {
    const paddedSeq = String(seqNum).padStart(config.sequenceDigits || 3, "0");
    if (locPrefix) {
      return `${compPrefix}${config.separator}${locPrefix}${config.separator}${paddedSeq}`;
    }
    return `${compPrefix}${config.separator}${paddedSeq}`;
  }

  /**
   * Preview what the next employee System ID will look like
   */
  static async previewNextId(
    tenantId: string,
    branchId?: string | null
  ): Promise<{
    previewId: string;
    config: SystemIdConfig;
    nextSequence: number;
  }> {
    const config = await this.getConfig(tenantId);
    const compPrefix = await this.resolveCompanyPrefix(tenantId, config.companyPrefix);
    const locPrefix = await this.resolveLocationPrefix(tenantId, branchId, config.locationPrefix);

    // Get current counter and skip past any already-taken code
    let currentCounter = await this.getCurrentCounter(tenantId, config.sequenceStart);
    let previewId = this.formatSystemId(compPrefix, locPrefix, currentCounter, config);
    for (let i = 0; i < 10; i++) {
      const exists = await prisma.employee.findFirst({
        where: { tenantId, employeeCode: previewId },
        select: { id: true },
      });
      if (!exists) break;
      currentCounter++;
      previewId = this.formatSystemId(compPrefix, locPrefix, currentCounter, config);
    }

    return {
      previewId,
      config,
      nextSequence: currentCounter,
    };
  }

  /**
   * Atomic allocation of next sequence number for a tenant
   */
  static async allocateNextSequence(tenantId: string, initialStart: number, client: any = prisma): Promise<number> {
    const counterKey = "hr_employee_id_sequence";

    // P4-HR09-001: Serialize first-time counter creation per tenant with a transaction-scoped advisory lock
    try {
      if (typeof client.$executeRaw === "function") {
        await client.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}:${counterKey}`}))`;
      }
    } catch {
      // Safe no-op in non-PostgreSQL / mocked test environments
    }

    let cf = await client.customField.findFirst({
      where: { tenantId, module: "HR_SETTINGS", label: counterKey },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

    if (!cf) {
      cf = await client.customField.create({
        data: {
          tenantId,
          module: "HR_SETTINGS",
          label: counterKey,
          fieldType: "number",
          status: "active",
        },
      });
    }

    // Atomic PostgreSQL concurrency lock: ensure the row exists then update atomically with RETURNING
    try {
      await client.$executeRaw`
        INSERT INTO "custom_field_values" ("id", "tenant_id", "custom_field_id", "entity_id", "value", "created_at", "updated_at")
        VALUES (gen_random_uuid()::text, ${tenantId}, ${cf.id}, 'tenant_counter', ${String(initialStart - 1)}, NOW(), NOW())
        ON CONFLICT ("custom_field_id", "entity_id") DO NOTHING
      `;

      const updated: any = await client.$queryRaw`
        UPDATE "custom_field_values"
        SET "value" = CAST(GREATEST(COALESCE(NULLIF("value", ''), '0')::int, ${initialStart - 1}) + 1 AS TEXT),
            "updated_at" = NOW()
        WHERE "tenant_id" = ${tenantId} AND "custom_field_id" = ${cf.id} AND "entity_id" = 'tenant_counter'
        RETURNING "value"
      `;

      if (Array.isArray(updated) && updated.length > 0 && updated[0].value) {
        return parseInt(updated[0].value, 10);
      }
    } catch (sqlErr) {
      console.warn("[allocateNextSequence atomic fallback]:", sqlErr);
    }

    // Resilient fallback in non-Postgres environments
    const existingVal = await client.customFieldValue.findFirst({
      where: { tenantId, customFieldId: cf.id, entityId: "tenant_counter" },
    });

    let nextNum = initialStart;
    if (existingVal && existingVal.value) {
      const parsed = parseInt(existingVal.value, 10);
      if (!isNaN(parsed) && parsed >= initialStart) {
        nextNum = parsed + 1;
      }
    }

    await client.customFieldValue.upsert({
      where: {
        customFieldId_entityId: {
          customFieldId: cf.id,
          entityId: "tenant_counter",
        },
      },
      create: {
        tenantId,
        customFieldId: cf.id,
        entityId: "tenant_counter",
        value: String(nextNum),
      },
      update: {
        value: String(nextNum),
      },
    });

    return nextNum;
  }

  /**
   * Read current counter without incrementing
   */
  private static async getCurrentCounter(tenantId: string, initialStart: number): Promise<number> {
    try {
      const cf = await prisma.customField.findFirst({
        where: { tenantId, module: "HR_SETTINGS", label: "hr_employee_id_sequence" },
      });
      if (!cf) return initialStart;

      const val = await prisma.customFieldValue.findFirst({
        where: { tenantId, customFieldId: cf.id, entityId: "tenant_counter" },
      });
      if (val?.value) {
        const parsed = parseInt(val.value, 10);
        if (!isNaN(parsed) && parsed >= initialStart) return parsed + 1;
      }
      return initialStart;
    } catch {
      return initialStart;
    }
  }

  /**
   * Generate next immutable System ID inside employee creation transaction
   */
  static async generateSystemId(
    tenantId: string,
    branchId?: string | null,
    txClient: any = prisma
  ): Promise<string> {
    const config = await this.getConfig(tenantId);
    if (!config.autoGenerate) {
      // Fallback manual or uuid prefix
      const comp = await this.resolveCompanyPrefix(tenantId, "EMP");
      return `${comp}-${Date.now().toString().slice(-6)}`;
    }

    const compPrefix = await this.resolveCompanyPrefix(tenantId, config.companyPrefix);
    const locPrefix = await this.resolveLocationPrefix(tenantId, branchId, config.locationPrefix);

    // Concurrency collision protection with up to 10 retries
    for (let attempt = 0; attempt < 10; attempt++) {
      const seqNum = await this.allocateNextSequence(tenantId, config.sequenceStart, txClient);
      const systemId = this.formatSystemId(compPrefix, locPrefix, seqNum, config);

      // Check if collision exists
      const existingEmployee = await txClient.employee.findFirst({
        where: { tenantId, employeeCode: systemId },
      });

      const existingMeta = await txClient.customFieldValue.findFirst({
        where: {
          tenantId,
          value: systemId,
          customField: { label: "systemId" },
        },
      });

      if (!existingEmployee && !existingMeta) {
        return systemId;
      }
    }

    // P4-HR09-001: Uniqueness-verified fallback if sequential retries collide
    for (let fallbackAttempt = 0; fallbackAttempt < 20; fallbackAttempt++) {
      const randomToken = crypto.randomBytes(3).toString("hex").toUpperCase();
      const candidate = locPrefix
        ? `${compPrefix}${config.separator}${locPrefix}${config.separator}${randomToken}`
        : `${compPrefix}${config.separator}${randomToken}`;
      const existingEmployee = await txClient.employee.findFirst({
        where: { tenantId, employeeCode: candidate },
        select: { id: true },
      });
      if (!existingEmployee) {
        return candidate;
      }
    }

    const finalToken = `${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    return locPrefix
      ? `${compPrefix}${config.separator}${locPrefix}${config.separator}${finalToken}`
      : `${compPrefix}${config.separator}${finalToken}`;
  }

  /**
   * Synchronizes already-created employees in chronological creation order (createdAt ASC, id ASC)
   * to the configured System ID format (<Company3><001>, e.g., TSV001, GOK001) and updates the
   * tenant sequence counter so subsequent creations continue cleanly without gaps or duplicates.
   */
  static async backfillExistingEmployeeIds(targetTenantId?: string): Promise<
    Array<{ tenantId: string; updatedCount: number; samples: Array<{ name: string; from: string; to: string }> }>
  > {
    const tenants = await prisma.tenant.findMany({
      where: targetTenantId ? { id: targetTenantId } : undefined,
      select: { id: true, name: true },
    });

    const summary: Array<{ tenantId: string; updatedCount: number; samples: Array<{ name: string; from: string; to: string }> }> = [];

    for (const tenant of tenants) {
      const employees = await prisma.employee.findMany({
        where: { tenantId: tenant.id },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, employeeCode: true, firstName: true, lastName: true, branchId: true },
      });
      if (employees.length === 0) continue;

      const config = await this.getConfig(tenant.id);
      const compPrefix = await this.resolveCompanyPrefix(tenant.id, config.companyPrefix);
      const startSeq = Math.max(1, config.sequenceStart || 1);

      const plan = await Promise.all(
        employees.map(async (emp, index) => {
          const seq = startSeq + index;
          const locPrefix = await this.resolveLocationPrefix(tenant.id, emp.branchId, config.locationPrefix);
          const nextCode = this.formatSystemId(compPrefix, locPrefix, seq, config);
          return {
            id: emp.id,
            name: `${emp.firstName} ${emp.lastName}`.trim(),
            from: emp.employeeCode,
            to: nextCode,
            seq,
          };
        })
      );

      const finalSeq = startSeq + employees.length - 1;

      await prisma.$transaction(async (tx) => {
        // Pass 1: Move any employee whose code changes to a temporary unique marker to avoid uq_employees_tenant_employee_code collisions
        for (const item of plan) {
          if (item.from !== item.to) {
            const tempCode = `__SYSID_MIG_${item.id.slice(0, 12)}_${item.seq}`;
            await tx.employee.update({
              where: { id: item.id },
              data: { employeeCode: tempCode },
            });
          }
        }

        // Pass 2: Assign final chronological System IDs and sync denormalized code references
        for (const item of plan) {
          if (item.from !== item.to) {
            await tx.employee.update({
              where: { id: item.id },
              data: { employeeCode: item.to },
            });
            await Promise.all([
              tx.biometricPunchLog.updateMany({
                where: { tenantId: tenant.id, employeeCode: item.from },
                data: { employeeCode: item.to },
              }),
              tx.biometricOfflineBuffer.updateMany({
                where: { tenantId: tenant.id, employeeCode: item.from },
                data: { employeeCode: item.to },
              }),
              tx.exitIntelligenceRecord.updateMany({
                where: { tenantId: tenant.id, employeeCode: item.from },
                data: { employeeCode: item.to },
              }),
              tx.payrollVariableInput.updateMany({
                where: { tenantId: tenant.id, employeeCode: item.from },
                data: { employeeCode: item.to },
              }),
            ]);
          }
        }

        // Sync systemId CustomFieldValue if present
        const sysField = await tx.customField.findFirst({
          where: { tenantId: tenant.id, label: "systemId" },
        });
        if (sysField) {
          for (const item of plan) {
            await tx.customFieldValue.updateMany({
              where: { tenantId: tenant.id, customFieldId: sysField.id, entityId: item.id },
              data: { value: item.to },
            });
          }
        }

        // Sync hr_employee_id_sequence tenant counter so the next new employee gets (finalSeq + 1)
        let seqField = await tx.customField.findFirst({
          where: { tenantId: tenant.id, module: "HR_SETTINGS", label: "hr_employee_id_sequence" },
        });
        if (!seqField) {
          seqField = await tx.customField.create({
            data: {
              tenantId: tenant.id,
              module: "HR_SETTINGS",
              label: "hr_employee_id_sequence",
              fieldType: "number",
              status: "active",
            },
          });
        }
        await tx.customFieldValue.upsert({
          where: {
            customFieldId_entityId: {
              customFieldId: seqField.id,
              entityId: "tenant_counter",
            },
          },
          create: {
            tenantId: tenant.id,
            customFieldId: seqField.id,
            entityId: "tenant_counter",
            value: String(finalSeq),
          },
          update: {
            value: String(finalSeq),
          },
        });
      });

      summary.push({
        tenantId: tenant.id,
        updatedCount: plan.filter((p) => p.from !== p.to).length,
        samples: plan.map(({ name, from, to }) => ({ name, from, to })),
      });
    }

    return summary;
  }
}
