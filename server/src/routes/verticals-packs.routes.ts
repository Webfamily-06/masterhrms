import { Router, Request, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { CredentialVaultError } from "../services/security/credential-vault.service";
import { HtmlSanitizerError } from "../services/security/html-sanitizer.service";
import {
  VerticalPackEngineService,
  VerticalPackError,
} from "../services/verticals/vertical-pack-engine.service";

/**
 * MASTERHRMS — Phase 8 Composable Vertical Pack Engine & Public Storefront Router
 *
 * Mounted in Wave 2 at `/api/verticals/packs` and `/api/v1/verticals/packs`.
 *
 * Route Security Boundary:
 *  - Public Storefront / QR Booking routes (`/public/storefront/:tenantId/:packSlug*`)
 *    are mounted BEFORE `requireAuth` and expose ZERO internal PII, secrets, or GL codes.
 *  - ALL catalog, pack installation, custom pack authoring, record runtime, state-machine
 *    transition, and Vault sensitive-field endpoints are strictly guarded by
 *    `requireAuth` + `resolveTenantContext`.
 */
export const verticalsPacksRouter = Router();

function extractCallerContext(
  req: AuthRequest,
  res: Response
): { tenantId: string; actorId: string } | null {
  const tenantId = req.user?.tenantId || req.tenantId || null;
  if (!tenantId || tenantId === "default") {
    res.status(403).json({
      error: "Forbidden: Valid authenticated tenant context is required.",
      code: "MISSING_TENANT_CONTEXT",
    });
    return null;
  }
  const actorId = req.user?.userId || req.user?.id || "system";
  return { tenantId, actorId };
}

function handleRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof VerticalPackError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  if (err instanceof CredentialVaultError || err instanceof HtmlSanitizerError) {
    return res.status(400).json({
      error: err.message,
      code: err.code,
    });
  }
  console.error("[VerticalsPacksRoutes Error]:", err);
  return res.status(500).json({
    error: fallbackMessage,
    code: "INTERNAL_ERROR",
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. PUBLIC STOREFRONT & QR BOOKING ROUTES (UNAUTHENTICATED — BEFORE requireAuth)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/verticals/packs/public/storefront/:tenantId/:packSlug
 * Public storefront & QR booking metadata with ZERO PII, ZERO secrets, ZERO GL codes.
 */
verticalsPacksRouter.get(
  "/public/storefront/:tenantId/:packSlug",
  async (req: Request, res: Response) => {
    try {
      const storefront = await VerticalPackEngineService.getPublicStorefront(
        String(req.params.tenantId || ""),
        String(req.params.packSlug || "")
      );
      return res.status(200).json({
        success: true,
        ...storefront,
        data: storefront,
      });
    } catch (err) {
      return handleRouteError(res, err, "Failed to load public vertical storefront.");
    }
  }
);

/**
 * POST /api/verticals/packs/public/storefront/:tenantId/:packSlug/book
 * Unauthenticated public QR booking intake validated against public schema fields & XSS-stripped.
 */
verticalsPacksRouter.post(
  "/public/storefront/:tenantId/:packSlug/book",
  async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const booking = await VerticalPackEngineService.submitPublicBooking(
        String(req.params.tenantId || ""),
        String(req.params.packSlug || ""),
        body
      );
      return res.status(201).json({
        success: true,
        ...booking,
        booking,
        data: booking,
      });
    } catch (err) {
      return handleRouteError(res, err, "Failed to submit public storefront booking.");
    }
  }
);

// ═════════════════════════════════════════════════════════════════════════════
// AUTHENTICATION & TENANT ISOLATION BOUNDARY
// ═════════════════════════════════════════════════════════════════════════════

verticalsPacksRouter.use(requireAuth, resolveTenantContext);

// ═════════════════════════════════════════════════════════════════════════════
// 2. 93-VERTICAL BLUEPRINT CATALOG & PACK LIFECYCLE MANAGEMENT
// ═════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/verticals/packs/catalog
 * Filterable 93-vertical blueprint gallery (18 Tier-1 Dedicated + 75 Composable Blueprints).
 */
verticalsPacksRouter.get("/catalog", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = extractCallerContext(req, res);
    if (!ctx) return;

    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const archetype = typeof req.query.archetype === "string" ? req.query.archetype : undefined;
    const deliveryMode =
      typeof req.query.deliveryMode === "string" ? req.query.deliveryMode : undefined;

    const catalog = VerticalPackEngineService.listCatalogBlueprints({
      search,
      archetype,
      deliveryMode,
    });

    return res.status(200).json({
      success: true,
      ...catalog,
      data: catalog,
    });
  } catch (err) {
    return handleRouteError(res, err, "Failed to load 93-vertical blueprint catalog.");
  }
});

/**
 * GET /api/verticals/packs/installed
 * Lists all installed composable & custom vertical packs for the authenticated tenant.
 */
verticalsPacksRouter.get("/installed", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = extractCallerContext(req, res);
    if (!ctx) return;

    const packs = await VerticalPackEngineService.listInstalledPacks(ctx.tenantId);
    return res.status(200).json({
      success: true,
      packs,
      total: packs.length,
      data: { packs, total: packs.length },
    });
  } catch (err) {
    return handleRouteError(res, err, "Failed to list installed vertical packs.");
  }
});

/**
 * GET /api/verticals/packs/installed/:packSlug
 * Fetches a single installed vertical pack with entity record stats.
 */
verticalsPacksRouter.get("/installed/:packSlug", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = extractCallerContext(req, res);
    if (!ctx) return;

    const pack = await VerticalPackEngineService.getInstalledPack(
      ctx.tenantId,
      String(req.params.packSlug || "")
    );
    return res.status(200).json({
      success: true,
      pack,
      data: pack,
    });
  } catch (err) {
    return handleRouteError(res, err, "Failed to load installed vertical pack.");
  }
});

/**
 * POST /api/verticals/packs/install/:packSlug
 * 1-click install of any composable blueprint from the 93-vertical catalog.
 */
verticalsPacksRouter.post("/install/:packSlug", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = extractCallerContext(req, res);
    if (!ctx) return;

    const pack = await VerticalPackEngineService.installBlueprintPack(
      ctx.tenantId,
      String(req.params.packSlug || ""),
      ctx.actorId
    );
    return res.status(201).json({
      success: true,
      pack,
      data: pack,
    });
  } catch (err) {
    return handleRouteError(res, err, "Failed to install vertical blueprint pack.");
  }
});

/**
 * POST /api/verticals/packs/custom
 * Author and install a custom declarative vertical pack for the tenant.
 */
verticalsPacksRouter.post("/custom", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = extractCallerContext(req, res);
    if (!ctx) return;

    const pack = await VerticalPackEngineService.createCustomPack(
      ctx.tenantId,
      req.body && typeof req.body === "object" ? req.body : {},
      ctx.actorId
    );
    return res.status(201).json({
      success: true,
      pack,
      data: pack,
    });
  } catch (err) {
    return handleRouteError(res, err, "Failed to create custom vertical pack.");
  }
});

/**
 * DELETE /api/verticals/packs/installed/:packSlug
 * Uninstalls a vertical pack and cleans up its tenant records.
 */
verticalsPacksRouter.delete("/installed/:packSlug", async (req: AuthRequest, res: Response) => {
  try {
    const ctx = extractCallerContext(req, res);
    if (!ctx) return;

    const result = await VerticalPackEngineService.uninstallPack(
      ctx.tenantId,
      String(req.params.packSlug || ""),
      ctx.actorId
    );
    return res.status(200).json({
      success: true,
      ...result,
      data: result,
    });
  } catch (err) {
    return handleRouteError(res, err, "Failed to uninstall vertical pack.");
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. DECLARATIVE ENTITY RECORD RUNTIME, STATE MACHINE & VAULT SENSITIVE VIEW
// ═════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/verticals/packs/installed/:packSlug/entities/:entityKey/records
 * Lists safe records (sensitive fields strictly masked; encrypted envelopes stripped).
 */
verticalsPacksRouter.get(
  "/installed/:packSlug/entities/:entityKey/records",
  async (req: AuthRequest, res: Response) => {
    try {
      const ctx = extractCallerContext(req, res);
      if (!ctx) return;

      const state = typeof req.query.state === "string" ? req.query.state : undefined;
      const search = typeof req.query.search === "string" ? req.query.search : undefined;

      const records = await VerticalPackEngineService.listPackRecords(
        ctx.tenantId,
        String(req.params.packSlug || ""),
        String(req.params.entityKey || ""),
        { state, search }
      );
      return res.status(200).json({
        success: true,
        records,
        total: records.length,
        data: { records, total: records.length },
      });
    } catch (err) {
      return handleRouteError(res, err, "Failed to list vertical pack records.");
    }
  }
);

/**
 * POST /api/verticals/packs/installed/:packSlug/entities/:entityKey/records
 * Creates a schema-validated, XSS-sanitized, Vault-encrypted entity record.
 */
verticalsPacksRouter.post(
  "/installed/:packSlug/entities/:entityKey/records",
  async (req: AuthRequest, res: Response) => {
    try {
      const ctx = extractCallerContext(req, res);
      if (!ctx) return;

      const rawBody = req.body && typeof req.body === "object" ? req.body : {};
      const inputData =
        rawBody.data && typeof rawBody.data === "object" && !Array.isArray(rawBody.data)
          ? rawBody.data
          : rawBody;

      const record = await VerticalPackEngineService.createPackRecord(
        ctx.tenantId,
        String(req.params.packSlug || ""),
        String(req.params.entityKey || ""),
        inputData,
        ctx.actorId
      );
      return res.status(201).json({
        success: true,
        record,
        data: record,
      });
    } catch (err) {
      return handleRouteError(res, err, "Failed to create vertical pack record.");
    }
  }
);

/**
 * POST /api/verticals/packs/installed/:packSlug/entities/:entityKey/records/:recordId/transition
 * Enforces declarative state-machine transitions (HTTP 422 INVALID_STATE_TRANSITION on illegal jump)
 * and emits accountingPostingPreview on autoInvoiceOnStates.
 */
verticalsPacksRouter.post(
  "/installed/:packSlug/entities/:entityKey/records/:recordId/transition",
  async (req: AuthRequest, res: Response) => {
    try {
      const ctx = extractCallerContext(req, res);
      if (!ctx) return;

      const body = req.body && typeof req.body === "object" ? req.body : {};
      const result = await VerticalPackEngineService.transitionPackRecordState(
        ctx.tenantId,
        String(req.params.packSlug || ""),
        String(req.params.entityKey || ""),
        String(req.params.recordId || ""),
        {
          targetState: String(body.targetState || ""),
          note: typeof body.note === "string" ? body.note : undefined,
          actor: ctx.actorId,
        }
      );
      return res.status(200).json({
        success: true,
        ...result,
        data: result,
      });
    } catch (err) {
      return handleRouteError(res, err, "Failed to transition vertical pack record state.");
    }
  }
);

/**
 * GET /api/verticals/packs/installed/:packSlug/entities/:entityKey/records/:recordId/sensitive
 * Decrypts Vault-protected sensitive fields bound to tenant AAD for authorized tenant users.
 */
verticalsPacksRouter.get(
  "/installed/:packSlug/entities/:entityKey/records/:recordId/sensitive",
  async (req: AuthRequest, res: Response) => {
    try {
      const ctx = extractCallerContext(req, res);
      if (!ctx) return;

      const view = await VerticalPackEngineService.getPackRecordSensitiveFields(
        ctx.tenantId,
        String(req.params.packSlug || ""),
        String(req.params.entityKey || ""),
        String(req.params.recordId || ""),
        ctx.actorId
      );

      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      return res.status(200).json({
        success: true,
        ...view,
        data: view,
      });
    } catch (err) {
      return handleRouteError(res, err, "Failed to decrypt vertical pack sensitive fields.");
    }
  }
);
