"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.qzRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const auth_1 = require("../middleware/auth");
exports.qzRouter = (0, express_1.Router)();
function loadConfiguredPem(envKey) {
    const raw = String(process.env[envKey] || "").trim();
    if (!raw)
        return "";
    return raw.replace(/\\n/g, "\n");
}
function getQzSigningMaterial() {
    const certificate = loadConfiguredPem("QZ_TRAY_CERTIFICATE");
    const privateKey = loadConfiguredPem("QZ_TRAY_PRIVATE_KEY");
    const validCert = certificate.includes("-----BEGIN CERTIFICATE-----") &&
        certificate.includes("-----END CERTIFICATE-----") &&
        !certificate.includes("...");
    const validKey = privateKey.includes("-----BEGIN") &&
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
exports.qzRouter.get("/certificate", (_req, res) => {
    const { certificate } = getQzSigningMaterial();
    if (!certificate) {
        return res.status(503).json({
            error: "QZ-Tray signing certificate is not configured on this server.",
            code: "QZ_NOT_CONFIGURED",
        });
    }
    res.setHeader("Content-Type", "text/plain");
    return res.send(certificate);
});
/**
 * POST /api/qz/sign
 * Authenticated RSA-SHA512 QZ-Tray payload signer (fail-closed 503 if keys unconfigured)
 */
exports.qzRouter.post("/sign", auth_1.requireAuth, (req, res) => {
    try {
        const toSign = req.body?.request || req.body?.data || "";
        if (!toSign || typeof toSign !== "string") {
            return res.status(400).json({ error: "No payload provided to sign" });
        }
        const { certificate, privateKey } = getQzSigningMaterial();
        if (!privateKey || !certificate) {
            return res.status(503).json({
                error: "QZ-Tray signing certificate and private key are not configured on this server.",
                code: "QZ_NOT_CONFIGURED",
            });
        }
        const signer = crypto_1.default.createSign("SHA512");
        signer.update(toSign);
        signer.end();
        const signature = signer.sign(privateKey, "base64");
        res.setHeader("Content-Type", "text/plain");
        return res.send(signature);
    }
    catch (err) {
        console.error("QZ signing error:", err);
        return res.status(500).json({ error: "Signing failed: " + err.message });
    }
});
