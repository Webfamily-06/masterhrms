/**
 * Atomic Platform Setting Store Helper (P2-SA08-008)
 *
 * PostgreSQL treats NULL != NULL inside `UNIQUE(scope, scope_id, key)`.
 * Historically, callers writing `scope: "PLATFORM", scopeId: null` via `findFirst -> create`
 * could race and insert duplicate platform Setting rows.
 *
 * This helper standardizes platform-wide Setting persistence on non-null `scopeId: "platform"`
 * using Prisma's atomic `upsert` on `scope_scopeId_key`, while transparently reading legacy
 * `scopeId: null` rows as fallback so zero existing production configuration is ever lost.
 */

import { rawPrisma } from "../prisma";

export const CANONICAL_PLATFORM_SCOPE_ID = "platform";

export async function readPlatformSettingJson<T = any>(
  key: string,
  group?: string
): Promise<{ id: string; version: number; value: T; scopeId: string | null } | null> {
  // 1. Prefer canonical atomic scopeId = "platform"
  const canonical =
    typeof rawPrisma.setting?.findUnique === "function"
      ? await rawPrisma.setting.findUnique({
          where: {
            scope_scopeId_key: {
              scope: "PLATFORM",
              scopeId: CANONICAL_PLATFORM_SCOPE_ID,
              key,
            },
          },
        })
      : null;
  if (canonical) {
    return {
      id: canonical.id,
      version: canonical.version,
      value: canonical.valueJson as T,
      scopeId: canonical.scopeId,
    };
  }

  // 2. Fallback read for legacy rows written with scopeId: null (or mock harnesses without findUnique)
  const legacy =
    typeof rawPrisma.setting?.findFirst === "function"
      ? await rawPrisma.setting.findFirst({
          where: {
            scope: "PLATFORM",
            scopeId: null,
            key,
            ...(group ? { group } : {}),
          },
          orderBy: { updatedAt: "desc" },
        })
      : null;
  if (!legacy) return null;
  return {
    id: legacy.id,
    version: legacy.version,
    value: legacy.valueJson as T,
    scopeId: legacy.scopeId,
  };
}

export async function upsertPlatformSettingJson<T = any>(params: {
  group: string;
  key: string;
  value: T;
  valueType?: string;
  isSecret?: boolean;
  updatedBy?: string | null;
}) {
  const updatedBy = params.updatedBy ? String(params.updatedBy).slice(0, 36) : null;
  if (typeof rawPrisma.setting?.upsert === "function") {
    return rawPrisma.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "PLATFORM",
          scopeId: CANONICAL_PLATFORM_SCOPE_ID,
          key: params.key,
        },
      },
      create: {
        scope: "PLATFORM",
        scopeId: CANONICAL_PLATFORM_SCOPE_ID,
        group: params.group,
        key: params.key,
        valueType: params.valueType || "json",
        isSecret: Boolean(params.isSecret),
        valueJson: params.value as any,
        updatedBy,
        version: 1,
      },
      update: {
        group: params.group,
        valueType: params.valueType || "json",
        isSecret: Boolean(params.isSecret),
        valueJson: params.value as any,
        updatedBy,
        version: { increment: 1 },
      },
    });
  }

  const existing = await rawPrisma.setting.findFirst({
    where: { scope: "PLATFORM", key: params.key },
  });
  if (existing) {
    return rawPrisma.setting.update({
      where: { id: existing.id },
      data: {
        group: params.group,
        valueType: params.valueType || "json",
        isSecret: Boolean(params.isSecret),
        valueJson: params.value as any,
        updatedBy,
        version: { increment: 1 },
      },
    });
  }
  return rawPrisma.setting.create({
    data: {
      scope: "PLATFORM",
      scopeId: CANONICAL_PLATFORM_SCOPE_ID,
      group: params.group,
      key: params.key,
      valueType: params.valueType || "json",
      isSecret: Boolean(params.isSecret),
      valueJson: params.value as any,
      updatedBy,
      version: 1,
    },
  });
}
