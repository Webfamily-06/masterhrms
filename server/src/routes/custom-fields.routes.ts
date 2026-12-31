import { Router, Response } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import {
  requireHrAdminGuard,
  isHrAdminActor,
  resolveActorEmployee,
} from "../middleware/domain-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { AuditService } from "../services/audit.service";

export const customFieldsRouter = Router();

customFieldsRouter.use(requireAuth, resolveTenantContext);

const CUSTOM_FIELD_ADMIN_PERMS = ["hrm.settings.manage", "tenant.settings.manage"];

const requireCustomFieldSchemaAdmin = requireHrAdminGuard({
  allowReads: false,
  allowedPermissions: CUSTOM_FIELD_ADMIN_PERMS,
  deniedMessage: "Forbidden: Workspace Admin or HR Admin privileges are required to modify custom field schemas.",
  code: "CUSTOM_FIELD_ADMIN_REQUIRED",
});

async function canAccessEntityCustomFields(
  req: AuthRequest,
  tenantId: string,
  entityId: string
): Promise<boolean> {
  if (isHrAdminActor(req, CUSTOM_FIELD_ADMIN_PERMS)) {
    return true;
  }
  const userId = req.user?.userId || (req.user as any)?.id;
  if (userId && entityId === userId) {
    return true;
  }
  const actorEmp = await resolveActorEmployee(tenantId, userId);
  return Boolean(actorEmp?.id && actorEmp.id === entityId);
}

// GET /api/custom-fields - List custom fields (filtered by module if provided)
customFieldsRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { module: moduleName, status } = req.query;
    const where: any = { tenantId };

    if (moduleName && moduleName !== "all") {
      where.module = String(moduleName);
    }
    if (status && status !== "all") {
      where.status = String(status);
    }

    const fields = await prisma.customField.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    res.json({
      success: true,
      data: fields,
      total: fields.length,
    });
  } catch (error: any) {
    console.error("Error fetching custom fields:", error);
    res.status(500).json({ error: error.message || "Failed to fetch custom fields" });
  }
});

// POST /api/custom-fields - Create a custom field (Workspace/HR Admin only)
customFieldsRouter.post("/", requireCustomFieldSchemaAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      module: moduleName,
      label,
      fieldType,
      defaultValue,
      options,
      isRequired,
      status,
      sortOrder,
    } = req.body;

    if (!moduleName || !label || !fieldType) {
      return res.status(400).json({
        error: "module, label, and fieldType are required fields",
      });
    }

    const newField = await prisma.customField.create({
      data: {
        tenantId,
        module: String(moduleName).trim(),
        label: String(label).trim(),
        fieldType: String(fieldType).toLowerCase().trim(),
        defaultValue: defaultValue !== undefined && defaultValue !== null ? String(defaultValue) : null,
        options: options ? (typeof options === "string" ? options : JSON.stringify(options)) : null,
        isRequired: Boolean(isRequired),
        status: status ? String(status).toLowerCase() : "active",
        sortOrder: typeof sortOrder === "number" ? sortOrder : 0,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "custom_field.created",
      entityType: "CustomField",
      entityId: newField.id,
      newState: { module: newField.module, label: newField.label, fieldType: newField.fieldType },
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: "Custom field created successfully",
      data: newField,
    });
  } catch (error: any) {
    console.error("Error creating custom field:", error);
    res.status(500).json({ error: error.message || "Failed to create custom field" });
  }
});

// PUT /api/custom-fields/:id - Update a custom field (Workspace/HR Admin only)
customFieldsRouter.put("/:id", requireCustomFieldSchemaAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { id } = req.params;
    const existing = await prisma.customField.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Custom field not found" });
    }

    const {
      module: moduleName,
      label,
      fieldType,
      defaultValue,
      options,
      isRequired,
      status,
      sortOrder,
    } = req.body;

    const updated = await prisma.customField.update({
      where: { id },
      data: {
        ...(moduleName && { module: String(moduleName).trim() }),
        ...(label && { label: String(label).trim() }),
        ...(fieldType && { fieldType: String(fieldType).toLowerCase().trim() }),
        ...(defaultValue !== undefined ? { defaultValue: defaultValue ? String(defaultValue) : null } : {}),
        ...(options !== undefined ? { options: options ? (typeof options === "string" ? options : JSON.stringify(options)) : null } : {}),
        ...(isRequired !== undefined && { isRequired: Boolean(isRequired) }),
        ...(status && { status: String(status).toLowerCase() }),
        ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "custom_field.updated",
      entityType: "CustomField",
      entityId: updated.id,
      oldState: { label: existing.label, fieldType: existing.fieldType, status: existing.status },
      newState: { label: updated.label, fieldType: updated.fieldType, status: updated.status },
    }).catch(() => {});

    res.json({
      success: true,
      message: "Custom field updated successfully",
      data: updated,
    });
  } catch (error: any) {
    console.error("Error updating custom field:", error);
    res.status(500).json({ error: error.message || "Failed to update custom field" });
  }
});

// DELETE /api/custom-fields/:id - Delete a custom field (Workspace/HR Admin only)
customFieldsRouter.delete("/:id", requireCustomFieldSchemaAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { id } = req.params;
    const existing = await prisma.customField.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Custom field not found" });
    }

    await prisma.customField.delete({
      where: { id },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "custom_field.deleted",
      entityType: "CustomField",
      entityId: id,
      oldState: { module: existing.module, label: existing.label },
    }).catch(() => {});

    res.json({
      success: true,
      message: "Custom field deleted successfully",
    });
  } catch (error: any) {
    console.error("Error deleting custom field:", error);
    res.status(500).json({ error: error.message || "Failed to delete custom field" });
  }
});

// GET /api/custom-fields/values/:entityId - Get values for an entity (owner or HR/Workspace Admin)
customFieldsRouter.get("/values/:entityId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { entityId } = req.params;
    const allowed = await canAccessEntityCustomFields(req, tenantId, entityId);
    if (!allowed) {
      return res.status(403).json({
        error: "Forbidden: You can only view custom field values for your own record unless you have Admin privileges.",
        code: "CUSTOM_FIELD_ACCESS_DENIED",
      });
    }

    const values = await prisma.customFieldValue.findMany({
      where: { tenantId, entityId },
      include: {
        customField: true,
      },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    res.json({
      success: true,
      data: values,
    });
  } catch (error: any) {
    console.error("Error fetching custom field values:", error);
    res.status(500).json({ error: error.message || "Failed to fetch custom field values" });
  }
});

// POST /api/custom-fields/values/:entityId - Upsert custom field values (owner or HR/Admin + strict tenant field ownership check)
customFieldsRouter.post("/values/:entityId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { entityId } = req.params;
    const allowed = await canAccessEntityCustomFields(req, tenantId, entityId);
    if (!allowed) {
      return res.status(403).json({
        error: "Forbidden: You can only update custom field values for your own record unless you have Admin privileges.",
        code: "CUSTOM_FIELD_ACCESS_DENIED",
      });
    }

    const { values } = req.body; // Array of { customFieldId, value }

    if (!Array.isArray(values)) {
      return res.status(400).json({ error: "values must be an array of { customFieldId, value }" });
    }

    const requestedFieldIds = Array.from(
      new Set(
        values
          .map((v: any) => (v && typeof v.customFieldId === "string" ? v.customFieldId.trim() : ""))
          .filter(Boolean)
      )
    );
    if (requestedFieldIds.length !== new Set(values.map((v: any) => v?.customFieldId)).size) {
      return res.status(400).json({
        error: "Every entry in values must specify a valid customFieldId.",
        code: "INVALID_CUSTOM_FIELD_ID",
      });
    }

    if (requestedFieldIds.length > 0) {
      const ownedFields = await prisma.customField.findMany({
        where: { tenantId, id: { in: requestedFieldIds } },
        select: { id: true },
      });
      const ownedSet = new Set(ownedFields.map((f) => f.id));
      const unauthorizedIds = requestedFieldIds.filter((fid) => !ownedSet.has(fid));
      if (unauthorizedIds.length > 0) {
        return res.status(400).json({
          error: "One or more customFieldId values do not belong to this workspace.",
          code: "INVALID_CUSTOM_FIELD_ID",
          invalidFieldIds: unauthorizedIds,
        });
      }
    }

    const savedValues = await prisma.$transaction(
      values.map((v: { customFieldId: string; value: any }) =>
        prisma.customFieldValue.upsert({
          where: {
            customFieldId_entityId: {
              customFieldId: v.customFieldId,
              entityId,
            },
          },
          create: {
            tenantId,
            customFieldId: v.customFieldId,
            entityId,
            value: v.value !== undefined && v.value !== null ? String(v.value) : null,
          },
          update: {
            value: v.value !== undefined && v.value !== null ? String(v.value) : null,
          },
        })
      )
    );

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "custom_field.values.updated",
      entityType: "CustomFieldValue",
      entityId,
      newState: { fieldCount: savedValues.length, customFieldIds: requestedFieldIds },
    }).catch(() => {});

    res.json({
      success: true,
      message: "Custom field values saved successfully",
      data: savedValues,
    });
  } catch (error: any) {
    console.error("Error saving custom field values:", error);
    res.status(500).json({ error: error.message || "Failed to save custom field values" });
  }
});
