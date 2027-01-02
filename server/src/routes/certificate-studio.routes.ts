import { Router, Response } from "express";
import multer from "multer";
import { AuthRequest, requireAuth } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { CertificateStudioService, PLACEHOLDER_REGISTRY } from "../services/certificate-studio.service";
import { CertificateFolderService } from "../services/files/certificate-folder.service";
import { resolveCertificateVerificationUrl } from "../lib/certificate-verification-resolver";
import { isHRAwardAuthorized } from "./awards.routes";
import { AuditService } from "../services/audit.service";
import { prisma } from "../prisma";

export const certificateStudioRouter = Router();

// Multer memory storage for validating magic bytes and processing buffer
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// Guard: All endpoints require authenticated user with valid tenant context
certificateStudioRouter.use(requireAuth);
certificateStudioRouter.use(resolveTenantContext);

/**
 * Helper to ensure user is HR authorized
 */
function assertHR(req: AuthRequest, res: Response): boolean {
  if (!isHRAwardAuthorized(req)) {
    res.status(403).json({ error: "Access denied: HR Manager or Administrator authorization required." });
    return false;
  }
  return true;
}

// ============================================================================
// 1. PLACEHOLDERS REGISTRY
// ============================================================================
certificateStudioRouter.get("/placeholders", (req: AuthRequest, res: Response) => {
  return res.json({ placeholders: PLACEHOLDER_REGISTRY });
});

// ============================================================================
// 2. BRANDING ASSETS
// ============================================================================
certificateStudioRouter.get("/branding", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const assets = await CertificateStudioService.getBrandingAssets(tenantId);
    return res.json({ assets });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch branding assets." });
  }
});

certificateStudioRouter.get("/branding/primary-logo", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const primaryLogo = await CertificateStudioService.getPrimaryLogoAsset(tenantId);
    return res.json({ primaryLogo });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch primary logo." });
  }
});

// Authoritative Real-Time Preview Context
certificateStudioRouter.get("/preview-context", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const context = await CertificateStudioService.getPreviewContext(tenantId);
    return res.json({ success: true, context });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to retrieve preview context." });
  }
});

certificateStudioRouter.post("/branding", upload.single("file"), async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    if (!req.file) {
      return res.status(400).json({ error: "No asset file provided." });
    }

    const { assetType, assetName, metadata } = req.body;
    if (!assetType || !assetName) {
      return res.status(400).json({ error: "assetType and assetName are required." });
    }

    let parsedMeta = {};
    if (metadata) {
      try { parsedMeta = typeof metadata === "string" ? JSON.parse(metadata) : metadata; } catch {}
    }

    const asset = await CertificateStudioService.saveBrandingAsset({
      tenantId,
      assetType,
      assetName,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      fileName: req.file.originalname,
      metadata: parsedMeta,
      actorUserId: req.user?.userId
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_BRANDING_UPLOADED",
      entityType: "CertificateBrandingAsset",
      entityId: asset.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.status(201).json({ asset });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to save branding asset." });
  }
});

// Preview branding asset binary with inline disposition and proper MIME type
certificateStudioRouter.get("/branding/:id/preview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    return await CertificateStudioService.streamBrandingAsset(tenantId, req.params.id, res);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to stream branding asset preview." });
  }
});

// Replace existing branding asset
certificateStudioRouter.post("/branding/replace", upload.single("file"), async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    if (!req.file) return res.status(400).json({ error: "No replacement asset file provided." });

    const { oldAssetId, assetType, assetName, metadata } = req.body;
    if (!oldAssetId || !assetType || !assetName) {
      return res.status(400).json({ error: "oldAssetId, assetType, and assetName are required." });
    }

    let parsedMeta = {};
    if (metadata) {
      try { parsedMeta = typeof metadata === "string" ? JSON.parse(metadata) : metadata; } catch {}
    }

    const newAsset = await CertificateStudioService.replaceBrandingAsset({
      tenantId,
      oldAssetId,
      assetType,
      assetName,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      fileName: req.file.originalname,
      metadata: parsedMeta,
      actorUserId: req.user?.userId
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_BRANDING_REPLACED",
      entityType: "CertificateBrandingAsset",
      entityId: newAsset.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.status(201).json({ asset: newAsset });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || "Failed to replace branding asset." });
  }
});

// Retrieve or ensure Certificates folder hierarchy
certificateStudioRouter.get("/folders", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const folders = await CertificateFolderService.ensureCertificatesFolders(tenantId, req.user?.userId);
    return res.json({ folders });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to retrieve certificates folders." });
  }
});

certificateStudioRouter.delete("/branding/:id", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    await CertificateStudioService.deleteBrandingAsset(tenantId, req.params.id, req.user?.userId);
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_BRANDING_DEACTIVATED",
      entityType: "CertificateBrandingAsset",
      entityId: req.params.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.json({ success: true, message: "Asset deactivated successfully." });
  } catch (err: any) {
    const status = err.status || (err.code === "CERTIFICATE_ASSET_IN_USE" ? 409 : 400);
    return res.status(status).json({
      error: err.message || "Failed to deactivate asset.",
      code: err.code || "DELETION_FAILED",
      references: err.references
    });
  }
});

// ============================================================================
// 3. SIGNATORIES
// ============================================================================
// Preview signatory signature binary with verified tenant isolation
certificateStudioRouter.get("/signatories/:id/signature-preview", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    return await CertificateStudioService.streamSignatorySignature(tenantId, req.params.id, res);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to stream signature preview." });
  }
});

certificateStudioRouter.get("/signatories", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const signatories = await CertificateStudioService.getSignatories(tenantId);
    return res.json({ signatories });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch signatories." });
  }
});

certificateStudioRouter.post("/signatories", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { name, designation, department, signatureAssetId, signatoryType, effectiveFrom, effectiveTo } = req.body;
    const signatory = await CertificateStudioService.createSignatory({
      tenantId,
      name,
      designation,
      department,
      signatureAssetId,
      signatoryType,
      effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : undefined,
      effectiveTo: effectiveTo ? new Date(effectiveTo) : undefined,
      actorUserId: req.user?.userId
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_SIGNATORY_CREATED",
      entityType: "CertificateSignatory",
      entityId: signatory.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.status(201).json({ signatory });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to create signatory." });
  }
});

certificateStudioRouter.put("/signatories/:id", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { name, designation, department, signatureAssetId, signatoryType, effectiveFrom, effectiveTo } = req.body || {};
    const updated = await CertificateStudioService.updateSignatory(tenantId, req.params.id, {
      ...(name !== undefined ? { name } : {}),
      ...(designation !== undefined ? { designation } : {}),
      ...(department !== undefined ? { department } : {}),
      ...(signatureAssetId !== undefined ? { signatureAssetId } : {}),
      ...(signatoryType !== undefined ? { signatoryType } : {}),
      ...(effectiveFrom !== undefined ? { effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : undefined } : {}),
      ...(effectiveTo !== undefined ? { effectiveTo: effectiveTo ? new Date(effectiveTo) : undefined } : {}),
      actorUserId: req.user?.userId
    });
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_SIGNATORY_UPDATED",
      entityType: "CertificateSignatory",
      entityId: req.params.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.json({ signatory: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to update signatory." });
  }
});

certificateStudioRouter.post("/signatories/:id/authorize", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { status } = req.body;
    if (!["AUTHORIZED", "PENDING", "REVOKED"].includes(status)) {
      return res.status(400).json({ error: "Invalid authorization status. Must be AUTHORIZED, PENDING, or REVOKED." });
    }

    const updated = await CertificateStudioService.authorizeSignatory(tenantId, req.params.id, status, req.user?.userId);
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_SIGNATORY_AUTHORIZED",
      entityType: "CertificateSignatory",
      entityId: req.params.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.json({ signatory: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to change signatory status." });
  }
});

// ============================================================================
// 4. TEMPLATE LIBRARY
// ============================================================================
certificateStudioRouter.get("/templates", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { category, search, orientation, isSystemOnly } = req.query;
    const templates = await CertificateStudioService.listTemplates(tenantId, {
      category: category as string,
      search: search as string,
      orientation: orientation as string,
      isSystemOnly: isSystemOnly === "true"
    });

    return res.json({
      templates,
      count: templates.length
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list certificate templates." });
  }
});

certificateStudioRouter.get("/templates/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const template = await CertificateStudioService.getTemplateById(tenantId, req.params.id);
    if (!template || template.status === "ARCHIVED") {
      return res.status(404).json({ error: "Template not found." });
    }
    return res.json({ template });
  } catch (err: any) {
    return res.status(404).json({ error: err.message || "Template not found." });
  }
});

certificateStudioRouter.delete("/templates/:id", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const existing = await prisma.certificateTemplate.findFirst({
      where: { id: req.params.id },
      select: { id: true, tenantId: true, name: true, isSystem: true, status: true },
    });

    if (!existing || existing.status === "ARCHIVED") {
      return res.status(404).json({ error: "Template not found." });
    }

    if (existing.isSystem) {
      return res.status(403).json({
        error: "System templates are protected and cannot be deleted.",
        code: "SYSTEM_TEMPLATE_PROTECTED",
      });
    }

    if (existing.tenantId !== tenantId) {
      return res.status(404).json({ error: "Template not found." });
    }

    const activeAssignments = await prisma.certificateTemplateAssignment.count({
      where: { tenantId, templateId: existing.id },
    });
    if (activeAssignments > 0) {
      return res.status(409).json({
        error: "Cannot delete template because it is currently assigned to an award type. Reassign the award type first.",
        code: "TEMPLATE_IN_USE",
      });
    }

    const archived = await prisma.certificateTemplate.update({
      where: { id: existing.id },
      data: {
        status: "ARCHIVED",
        updatedBy: req.user?.userId,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      action: "CERTIFICATE_TEMPLATE_DELETE",
      entityType: "CertificateTemplate",
      entityId: existing.id,
      oldState: { id: existing.id, name: existing.name, status: existing.status },
      newState: { id: archived.id, status: archived.status },
    }).catch(() => {});

    return res.json({
      success: true,
      deleted: true,
      id: existing.id,
      message: "Custom certificate template deleted.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete certificate template." });
  }
});

certificateStudioRouter.post("/templates/:id/duplicate", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { customName } = req.body;
    const duplicated = await CertificateStudioService.duplicateTemplate(tenantId, req.params.id, req.user?.userId, customName);
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_TEMPLATE_DUPLICATED",
      entityType: "CertificateTemplate",
      entityId: duplicated.id,
      newState: { sourceTemplateId: req.params.id },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.status(201).json({ template: duplicated });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to duplicate template." });
  }
});

certificateStudioRouter.post("/templates/:id/publish", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const published = await CertificateStudioService.publishTemplate(tenantId, req.params.id, req.user?.userId);
    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_TEMPLATE_PUBLISHED",
      entityType: "CertificateTemplate",
      entityId: req.params.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.json({ template: published, message: "Template published successfully." });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to publish template." });
  }
});

// ============================================================================
// 5. VISUAL DESIGNER SAVE & PREVIEW
// ============================================================================
certificateStudioRouter.post("/templates/:id/save-design", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { designJson } = req.body;
    if (!designJson) return res.status(400).json({ error: "designJson payload required." });

    const result = await CertificateStudioService.saveDesign({
      tenantId,
      templateId: req.params.id,
      designJson,
      actorUserId: req.user?.userId
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_TEMPLATE_DESIGN_SAVED",
      entityType: "CertificateTemplate",
      entityId: req.params.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to save design." });
  }
});

certificateStudioRouter.post("/templates/preview-pdf", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    const { designJson, sampleData, previewContext } = req.body;
    if (!designJson) return res.status(400).json({ error: "designJson required." });

    const tenant = tenantId ? await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } }) : null;
    const verificationCode = sampleData?.verificationCode || "VERIFY-9C81B27D8310E476A841";
    const verificationUrl = sampleData?.verificationUrl || resolveCertificateVerificationUrl(verificationCode);

    const contextMap: Record<string, string> = {
      "{{employee.name}}": sampleData?.name || "Alexander M. Vance",
      "{{employee.employeeCode}}": sampleData?.code || sampleData?.employeeCode || "EMP-2026-0891",
      "{{employee.designation}}": sampleData?.designation || "Principal Platform Architect",
      "{{employee.department}}": sampleData?.department || "Technology & Platform Operations",
      "{{award.title}}": sampleData?.awardTitle || sampleData?.title || "Governor Excellence Award 2026",
      "{{award.description}}": sampleData?.awardDescription || sampleData?.description || "For exceptional leadership, sustained engineering innovation, and organizational impact.",
      "{{award.date}}": sampleData?.date || sampleData?.awardDate || new Date().toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric" }),
      "{{award.category}}": sampleData?.category || "Employee Excellence",
      "{{organization.name}}": sampleData?.orgName || tenant?.name || "MASTERHRMS Global Technologies",
      "{{certificate.number}}": sampleData?.certificateNumber || "CERT-2026-8F29A10C",
      "{{certificate.verificationCode}}": verificationCode,
      "{{certificate.verificationUrl}}": verificationUrl,
      "{{signatures.hr}}": sampleData?.hrSignatoryName || "Head of People",
      "{{signatures.director}}": sampleData?.directorSignatoryName || "Managing Director",
      "{{signatures.ceo}}": sampleData?.ceoSignatoryName || "Chief Executive Officer"
    };

    if (sampleData?.logoUrl) contextMap["{{organization.logo}}"] = sampleData.logoUrl;
    if (sampleData?.sealUrl) contextMap["{{organization.seal}}"] = sampleData.sealUrl;
    if (sampleData?.hrSignatureUrl) contextMap["{{signatures.hr.image}}"] = sampleData.hrSignatureUrl;
    if (sampleData?.directorSignatureUrl) contextMap["{{signatures.director.image}}"] = sampleData.directorSignatureUrl;
    if (sampleData?.ceoSignatureUrl) contextMap["{{signatures.ceo.image}}"] = sampleData.ceoSignatureUrl;

    const pdfBuffer = await CertificateStudioService.renderTemplateToPdf(designJson, contextMap);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="preview-certificate.pdf"');
    res.setHeader("Content-Length", pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate preview PDF." });
  }
});

// ============================================================================
// 6. HYBRID IMPORT (HTML & BACKGROUND)
// ============================================================================
certificateStudioRouter.post("/templates/import/html", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { name, category, orientation, pageSize, htmlContent, cssContent } = req.body;
    const template = await CertificateStudioService.importHtmlCssTemplate({
      tenantId,
      name,
      category,
      orientation,
      pageSize,
      htmlContent,
      cssContent,
      actorUserId: req.user?.userId
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_TEMPLATE_IMPORTED_HTML",
      entityType: "CertificateTemplate",
      entityId: template.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.status(201).json({ template });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to import HTML template." });
  }
});

certificateStudioRouter.post("/templates/import/background", upload.single("file"), async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    if (!req.file) return res.status(400).json({ error: "Background artwork file required." });

    const { name, category, orientation, pageSize } = req.body;
    const template = await CertificateStudioService.importBackgroundTemplate({
      tenantId,
      name,
      category,
      orientation,
      pageSize,
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      fileName: req.file.originalname,
      actorUserId: req.user?.userId
    });

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_TEMPLATE_IMPORTED_BG",
      entityType: "CertificateTemplate",
      entityId: template.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.status(201).json({ template });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to import background template." });
  }
});

// ============================================================================
// 7. AWARD TYPE TEMPLATE ASSIGNMENT
// ============================================================================
certificateStudioRouter.get("/assignments/:awardTypeId", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const assignment = await CertificateStudioService.getAssignment(tenantId, req.params.awardTypeId);
    return res.json({ assignment });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to get assignment." });
  }
});

certificateStudioRouter.post("/assignments", async (req: AuthRequest, res: Response) => {
  try {
    if (!assertHR(req, res)) return;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { awardTypeId, templateId, signatoryConfiguration, isDefault } = req.body;
    if (!awardTypeId || !templateId) {
      return res.status(400).json({ error: "awardTypeId and templateId are required." });
    }

    const assignment = await CertificateStudioService.setAssignment(
      tenantId,
      awardTypeId,
      templateId,
      signatoryConfiguration,
      isDefault
    );

    AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "CERT_TEMPLATE_ASSIGNED",
      entityType: "CertificateAssignment",
      entityId: assignment.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});
    return res.json({ assignment, message: "Template successfully assigned to award type." });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to save template assignment." });
  }
});
