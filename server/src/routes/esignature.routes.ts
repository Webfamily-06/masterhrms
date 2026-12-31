import { Router, Request, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireAddon } from "../middleware/entitlements";
import { requireHrAdminGuard, isHrAdminActor } from "../middleware/domain-rbac.middleware";
import {
  EnvelopeStatus,
  EsignatureEnvelopeError,
  EsignatureEnvelopeService,
} from "../services/esignature-envelope.service";
import {
  getAadhaarEsignEspStatus,
  HR_LETTER_WORKFLOW_TYPES,
  HrLetterWorkflowType,
  resolveConfiguredEsignAdapter,
} from "../services/esign/aadhaar-esign-adapter.service";
import { AuditService } from "../services/audit.service";

export const esignatureRouter = Router();

function extractClientIp(req: Request): string | undefined {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim().length > 0) {
    return xff.split(",")[0].trim();
  }
  if (Array.isArray(xff) && xff.length > 0) {
    return String(xff[0]).split(",")[0].trim();
  }
  return req.socket?.remoteAddress || req.ip || undefined;
}

function extractUserAgent(req: Request): string | undefined {
  const ua = req.headers["user-agent"];
  return typeof ua === "string" ? ua : undefined;
}

function handleEsignatureError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof EsignatureEnvelopeError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }
  console.error("[esignature.routes] unexpected error:", err);
  return res.status(500).json({
    error: (err as any)?.message || fallbackMessage,
    code: "ESIGNATURE_INTERNAL_ERROR",
  });
}

// =========================================================================
// 1. PUBLIC SIGNER ENDPOINTS (Unauthenticated; gated by SHA-256 hashed token)
//    MUST stay mounted BEFORE requireAuth & resolveTenantContext.
// =========================================================================

/**
 * GET /api/esignature/public/:token
 * Retrieve sanitized document preview & signer turn status for a signing link.
 */
esignatureRouter.get("/public/:token", async (req: Request, res: Response) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Cache-Control", "no-store");
  try {
    const session = await EsignatureEnvelopeService.getPublicSigningSession(req.params.token);
    return res.json(session);
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to load signing session.");
  }
});

/**
 * POST /api/esignature/public/:token/sign
 * Submit a cryptographic signature for the token-bound signer.
 * Enforces explicit consent (400) and sequential signing order (409 SIGNING_ORDER_VIOLATION).
 */
esignatureRouter.post("/public/:token/sign", async (req: Request, res: Response) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Cache-Control", "no-store");
  try {
    const { signatureData, signatureType, consentAccepted } = req.body || {};
    const result = await EsignatureEnvelopeService.signByToken(req.params.token, {
      signatureData,
      signatureType,
      consentAccepted: consentAccepted === true,
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to record signature.");
  }
});

/**
 * POST /api/esignature/public/:token/decline
 * Decline an active e-signature envelope using a signer's public token.
 */
esignatureRouter.post("/public/:token/decline", async (req: Request, res: Response) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Cache-Control", "no-store");
  try {
    const { reason } = req.body || {};
    const result = await EsignatureEnvelopeService.declineByToken(req.params.token, {
      reason,
      ipAddress: extractClientIp(req),
      userAgent: extractUserAgent(req),
    });
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to decline envelope.");
  }
});

// =========================================================================
// 2. AUTHENTICATED TENANT-SCOPED ENVELOPE MANAGEMENT ENDPOINTS
// =========================================================================
const ESIGN_ADMIN_PERMS = ["hrm.documents", "esignature.manage"];

function isEnvelopeRecipient(envelope: any, userEmail?: string | null): boolean {
  const normalizedEmail = String(userEmail || "").trim().toLowerCase();
  if (!normalizedEmail || !Array.isArray(envelope?.signers)) {
    return false;
  }
  return envelope.signers.some(
    (s: any) => String(s?.email || "").trim().toLowerCase() === normalizedEmail
  );
}

esignatureRouter.use(
  requireAuth,
  resolveTenantContext,
  requireAddon("signature"),
  requireHrAdminGuard({
    allowReads: false,
    allowSelfService: [
      { method: "GET", pattern: /^\/envelopes\/?$/ },
      { method: "GET", pattern: /^\/envelopes\/[^/]+\/?$/ },
    ],
    allowedPermissions: ESIGN_ADMIN_PERMS,
    deniedMessage: "Forbidden: HR or Workspace Administrator privileges are required to create, send, void, or inspect organization e-signature envelopes.",
  })
);

/**
 * GET /api/esignature/envelopes
 * List envelopes for the authenticated tenant (HR/Admin see all; non-admin signers see ONLY envelopes where they are a listed recipient).
 */
esignatureRouter.get("/envelopes", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const status = typeof req.query.status === "string" && req.query.status !== "all"
      ? (req.query.status as EnvelopeStatus)
      : undefined;
    const entityType =
      typeof req.query.entityType === "string" && req.query.entityType.trim()
        ? req.query.entityType.trim()
        : undefined;
    const entityId =
      typeof req.query.entityId === "string" && req.query.entityId.trim()
        ? req.query.entityId.trim()
        : undefined;

    const allEnvelopes = await EsignatureEnvelopeService.listEnvelopes(tenantId, {
      status,
      entityType,
      entityId,
    });
    const isAdmin = isHrAdminActor(req, ESIGN_ADMIN_PERMS);
    const envelopes = isAdmin
      ? allEnvelopes
      : allEnvelopes.filter((env) => isEnvelopeRecipient(env, req.user?.email));

    return res.json({ envelopes, total: envelopes.length });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to list e-signature envelopes.");
  }
});

/**
 * POST /api/esignature/envelopes
 * Create a draft cryptographic e-signature envelope with immutable SHA-256 document hash.
 */
esignatureRouter.post("/envelopes", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const {
      title,
      documentTitle,
      documentContent,
      entityType,
      entityId,
      signingOrder,
      signers,
      expiresAt,
    } = req.body || {};

    const createdBy = req.user?.userId || req.user?.email || "system";
    const envelope = await EsignatureEnvelopeService.createEnvelope({
      tenantId,
      title,
      documentTitle,
      documentContent,
      entityType,
      entityId,
      signingOrder,
      signers,
      expiresAt,
      createdBy,
    });

    return res.status(201).json({
      success: true,
      envelope,
    });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to create e-signature envelope.");
  }
});

/**
 * GET /api/esignature/envelopes/:id
 * Fetch a single tenant-scoped envelope (restricted to HR/Admin or matching signed-in recipient).
 */
esignatureRouter.get("/envelopes/:id", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const envelope = await EsignatureEnvelopeService.getEnvelope(tenantId, req.params.id);
    if (!isHrAdminActor(req, ESIGN_ADMIN_PERMS) && !isEnvelopeRecipient(envelope, req.user?.email)) {
      return res.status(403).json({
        error: "Forbidden: You are not authorized to view this e-signature envelope.",
        code: "ESIGNATURE_ENVELOPE_FORBIDDEN",
      });
    }
    return res.json({ envelope });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to fetch e-signature envelope.");
  }
});

/**
 * POST /api/esignature/envelopes/:id/send
 * Issue cryptographically random signing tokens (returned ONCE here, stored ONLY as SHA-256).
 */
esignatureRouter.post("/envelopes/:id/send", async (req: AuthRequest, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const actor = req.user?.userId || req.user?.email || "system";
    const result = await EsignatureEnvelopeService.sendEnvelope(tenantId, req.params.id, actor);
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to send e-signature envelope.");
  }
});

/**
 * POST /api/esignature/envelopes/:id/void
 * Void an active (non-completed) envelope with an audit trail reason.
 */
esignatureRouter.post("/envelopes/:id/void", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const actor = req.user?.userId || req.user?.email || "system";
    const { reason } = req.body || {};
    const envelope = await EsignatureEnvelopeService.voidEnvelope(
      tenantId,
      req.params.id,
      actor,
      reason
    );

    return res.json({
      success: true,
      envelope,
    });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to void e-signature envelope.");
  }
});

/**
 * POST /api/esignature/envelopes/:id/verify
 * Verify SHA-256 document digest and RSA-SHA256 completion seal integrity.
 */
esignatureRouter.post("/envelopes/:id/verify", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const { documentContent } = req.body || {};
    const verification = await EsignatureEnvelopeService.verifyEnvelopeIntegrity(
      tenantId,
      req.params.id,
      documentContent
    );

    return res.json({
      success: true,
      ...verification,
    });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to verify envelope integrity.");
  }
});

// =========================================================================
// 3. FIX-049 (GAP-039): FAIL-CLOSED AADHAAR eSIGN / CCA DSC ESP ROUTES
// =========================================================================

/**
 * GET /api/esignature/aadhaar-esp/status
 * Reports honest CCA Aadhaar eSign ESP configuration state (Leegality/Digio vs unconfigured).
 */
esignatureRouter.get("/aadhaar-esp/status", (_req: AuthRequest, res: Response) => {
  return res.json(getAadhaarEsignEspStatus());
});

/**
 * POST /api/esignature/envelopes/:id/initiate-aadhaar-esign
 * Initiates CCA-licensed Aadhaar eSign / DSC signing for a tenant-scoped envelope.
 * Strictly fails closed (HTTP 503 ESIGN_ESP_NOT_CONFIGURED) when no ESP credentials exist.
 */
esignatureRouter.post("/envelopes/:id/initiate-aadhaar-esign", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const envelope = await EsignatureEnvelopeService.getEnvelope(tenantId, req.params.id);
    if (["completed", "voided", "declined"].includes(envelope.status)) {
      return res.status(409).json({
        ok: false,
        code: "ENVELOPE_NOT_SIGNABLE",
        error: `Envelope in status '${envelope.status}' cannot be dispatched for Aadhaar eSign.`,
      });
    }

    const rawWorkflow = String(req.body?.workflowType || envelope.entityType || "offer_letter").trim();
    const workflowType: HrLetterWorkflowType = (HR_LETTER_WORKFLOW_TYPES as readonly string[]).includes(rawWorkflow)
      ? (rawWorkflow as HrLetterWorkflowType)
      : "offer_letter";

    const rawSignMode = String(req.body?.signMode || "aadhaar_esign").trim().toLowerCase();
    const signMode: "aadhaar_esign" | "dsc" | "virtual_sign" =
      rawSignMode === "dsc" ? "dsc" : rawSignMode === "virtual_sign" ? "virtual_sign" : "aadhaar_esign";

    const signers = (envelope.signers || []).map((s: any) => ({
      name: String(s.name || "Signer"),
      email: String(s.email || ""),
      phone: s.phone ? String(s.phone) : undefined,
      signMode,
    }));
    if (signers.length === 0) {
      return res.status(400).json({ ok: false, code: "NO_SIGNERS", error: "Envelope has no signers configured." });
    }

    const documentBase64Pdf =
      typeof req.body?.documentBase64Pdf === "string" && req.body.documentBase64Pdf.trim()
        ? req.body.documentBase64Pdf.trim()
        : Buffer.from(envelope.documentContent || envelope.documentTitle || "", "utf8").toString("base64");

    const adapter = resolveConfiguredEsignAdapter();
    const result = await adapter.initiateSigning({
      tenantId,
      workflowType,
      referenceId: envelope.id,
      documentName: envelope.documentTitle || `${envelope.title}.pdf`,
      documentBase64Pdf,
      signers,
      expiryDays: req.body?.expiryDays ? Number(req.body.expiryDays) : 10,
    });

    if (result.status === "unconfigured") {
      return res.status(503).json({
        ok: false,
        provider: result.provider,
        status: result.status,
        code: "ESIGN_ESP_NOT_CONFIGURED",
        error: result.error,
      });
    }
    if (!result.ok) {
      return res.status(502).json({
        ok: false,
        provider: result.provider,
        status: result.status,
        code: "ESIGN_ESP_PROVIDER_ERROR",
        error: result.error,
      });
    }

    await AuditService.log({
      tenantId,
      actorId: req.user?.userId || req.user?.email || "system",
      action: "AADHAAR_ESIGN_INITIATED",
      entityType: "EsignatureEnvelope",
      entityId: envelope.id,
      details: {
        provider: result.provider,
        workflowType,
        externalDocumentId: result.externalDocumentId,
      },
    }).catch(() => {});

    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to initiate Aadhaar eSign.");
  }
});

/**
 * POST /api/esignature/aadhaar-esp/initiate
 * Direct HR workflow initiation (Offer Letter, Appointment/Contract, Salary Revision, Exit Relieving Letter).
 * Strictly fails closed (HTTP 503 ESIGN_ESP_NOT_CONFIGURED) when ESP credentials are absent.
 */
esignatureRouter.post("/aadhaar-esp/initiate", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context is required." });
    }

    const { workflowType, referenceId, documentName, documentBase64Pdf, signers, expiryDays } = req.body || {};
    if (!workflowType || !(HR_LETTER_WORKFLOW_TYPES as readonly string[]).includes(String(workflowType))) {
      return res.status(400).json({
        ok: false,
        code: "INVALID_WORKFLOW_TYPE",
        error: `workflowType must be one of: ${HR_LETTER_WORKFLOW_TYPES.join(", ")}.`,
      });
    }
    if (!referenceId || !documentName || !Array.isArray(signers) || signers.length === 0) {
      return res.status(400).json({
        ok: false,
        code: "INVALID_ESIGN_PAYLOAD",
        error: "referenceId, documentName, and at least one signer are required.",
      });
    }

    const adapter = resolveConfiguredEsignAdapter();
    const result = await adapter.initiateSigning({
      tenantId,
      workflowType: workflowType as HrLetterWorkflowType,
      referenceId: String(referenceId).trim(),
      documentName: String(documentName).trim(),
      documentBase64Pdf: String(documentBase64Pdf || ""),
      signers: signers.map((s: any) => ({
        name: String(s.name || "").trim(),
        email: String(s.email || "").trim().toLowerCase(),
        phone: s.phone ? String(s.phone).trim() : undefined,
        signMode: s.signMode === "dsc" ? "dsc" : "aadhaar_esign",
      })),
      expiryDays: expiryDays ? Number(expiryDays) : 10,
    });

    if (result.status === "unconfigured") {
      return res.status(503).json({
        ok: false,
        provider: result.provider,
        status: result.status,
        code: "ESIGN_ESP_NOT_CONFIGURED",
        error: result.error,
      });
    }
    if (!result.ok) {
      return res.status(502).json({
        ok: false,
        provider: result.provider,
        status: result.status,
        code: "ESIGN_ESP_PROVIDER_ERROR",
        error: result.error,
      });
    }

    return res.json({ success: true, ...result });
  } catch (err) {
    return handleEsignatureError(res, err, "Failed to initiate Aadhaar eSign workflow.");
  }
});
