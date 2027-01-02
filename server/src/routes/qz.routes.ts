import { Router, Request, Response } from "express";
import crypto from "crypto";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { publicApiRateLimiter } from "../middleware/security-hardening.middleware";
import { sendApiError } from "../lib/api-contract";

export const qzRouter = Router();

function loadConfiguredPem(envKey: string): string {
  const raw = String(process.env[envKey] || "").trim();
  if (!raw) return "";
  return raw.replace(/\\n/g, "\n");
}

function getQzSigningMaterial(): { certificate: string; privateKey: string } {
  const certificate = loadConfiguredPem("QZ_TRAY_CERTIFICATE");
  const privateKey = loadConfiguredPem("QZ_TRAY_PRIVATE_KEY");
  const validCert =
    certificate.includes("-----BEGIN CERTIFICATE-----") &&
    certificate.includes("-----END CERTIFICATE-----") &&
    !certificate.includes("...");
  const validKey =
    privateKey.includes("-----BEGIN") &&
    privateKey.includes("PRIVATE KEY-----") &&
    !privateKey.includes("...");
  return {
    certificate: validCert ? certificate : "",
    privateKey: validKey ? privateKey : "",
  };
}

/**
 * GET /api/qz/certificate
 * Returns the configured X.509 certificate for QZ-Tray validation (503 if unconfigured)
 */
qzRouter.get("/certificate", publicApiRateLimiter, (_req: Request, res: Response) => {
  const { certificate } = getQzSigningMaterial();
  if (!certificate) {
    return sendApiError(
      res,
      503,
      "QZ-Tray signing certificate is not configured on this server.",
      "QZ_NOT_CONFIGURED"
    );
  }
  res.setHeader("Content-Type", "text/plain");
  return res.send(certificate);
});

/**
 * POST /api/qz/sign
 * Authenticated RSA-SHA512 QZ-Tray payload signer (fail-closed 503 if keys unconfigured)
 */
qzRouter.post("/sign", requireAuth, resolveTenantContext, (req: AuthRequest, res: Response) => {
  try {
    const toSign = req.body?.request || req.body?.data || "";
    if (!toSign || typeof toSign !== "string") {
      return sendApiError(res, 400, "No payload provided to sign", "QZ_PAYLOAD_REQUIRED");
    }

    const { certificate, privateKey } = getQzSigningMaterial();
    if (!privateKey || !certificate) {
      return sendApiError(
        res,
        503,
        "QZ-Tray signing certificate and private key are not configured on this server.",
        "QZ_NOT_CONFIGURED"
      );
    }

    const signer = crypto.createSign("SHA512");
    signer.update(toSign);
    signer.end();

    const signature = signer.sign(privateKey, "base64");
    res.setHeader("Content-Type", "text/plain");
    return res.send(signature);
  } catch (err: any) {
    console.error("QZ signing error:", err);
    return sendApiError(res, 500, "Failed to sign print payload.", "QZ_SIGNING_ERROR", {
      requestId: (req as any).requestId,
    });
  }
});
