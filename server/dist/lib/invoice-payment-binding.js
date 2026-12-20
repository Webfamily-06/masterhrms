"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeRemainingDuePaise = computeRemainingDuePaise;
exports.signInvoiceOrderBinding = signInvoiceOrderBinding;
exports.verifyInvoiceOrderBinding = verifyInvoiceOrderBinding;
const crypto_1 = __importDefault(require("crypto"));
const crypto_config_1 = require("./crypto-config");
const DEFAULT_ORDER_BINDING_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
/**
 * Computes exact remaining payable balance in major currency units (rounded to 2 decimals)
 * and minor units (paise/cents integer).
 */
function computeRemainingDuePaise(sale) {
    const total = Number(sale?.total || 0);
    const paid = Number(sale?.paidAmount || 0);
    const remainingAmount = Math.round(Math.max(0, total - paid) * 100) / 100;
    const remainingPaise = Math.round(remainingAmount * 100);
    return { remainingAmount, remainingPaise };
}
function signEncodedPayload(encoded) {
    return crypto_1.default
        .createHmac("sha256", (0, crypto_config_1.getJwtSecret)())
        .update(`invoice-order-binding:v1:${encoded}`)
        .digest("hex");
}
/**
 * Creates a cryptographically signed HMAC-SHA256 binding token tying a Razorpay orderId
 * to an exact tenantId, saleId, and payable amount in minor units (paise/cents).
 */
function signInvoiceOrderBinding(params) {
    const payload = {
        v: 1,
        tenantId: String(params.tenantId).trim(),
        saleId: String(params.saleId).trim(),
        orderId: String(params.orderId).trim(),
        amountPaise: Math.round(Number(params.amountPaise)),
        currency: String(params.currency || "INR").trim().toUpperCase(),
        exp: Date.now() + (params.ttlMs ?? DEFAULT_ORDER_BINDING_TTL_MS),
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = signEncodedPayload(encoded);
    return `${encoded}.${sig}`;
}
/**
 * Verifies a signed invoice order binding token against the exact target invoice & payable amount.
 */
function verifyInvoiceOrderBinding(params) {
    const raw = String(params.token || "").trim();
    const parts = raw.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        return {
            valid: false,
            code: "INVALID_ORDER_BINDING",
            error: "Malformed invoice order binding token.",
        };
    }
    const [encoded, sig] = parts;
    const expectedSig = signEncodedPayload(encoded);
    if (!(0, crypto_config_1.timingSafeEqualHex)(sig, expectedSig)) {
        return {
            valid: false,
            code: "INVALID_ORDER_BINDING",
            error: "Invalid invoice order binding signature.",
        };
    }
    let parsed;
    try {
        parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    }
    catch {
        return {
            valid: false,
            code: "INVALID_ORDER_BINDING",
            error: "Unreadable invoice order binding payload.",
        };
    }
    if (!parsed || parsed.v !== 1 || typeof parsed.exp !== "number") {
        return {
            valid: false,
            code: "INVALID_ORDER_BINDING",
            error: "Unsupported invoice order binding version.",
        };
    }
    if (parsed.exp < Date.now()) {
        return {
            valid: false,
            code: "ORDER_BINDING_EXPIRED",
            error: "Invoice payment order binding has expired. Please initiate checkout again.",
        };
    }
    if (parsed.tenantId !== String(params.tenantId).trim() ||
        parsed.saleId !== String(params.saleId).trim() ||
        parsed.orderId !== String(params.orderId).trim()) {
        return {
            valid: false,
            code: "ORDER_INVOICE_MISMATCH",
            error: "Payment order is not bound to this invoice.",
        };
    }
    if (Math.round(Number(parsed.amountPaise)) !== Math.round(Number(params.expectedAmountPaise))) {
        return {
            valid: false,
            code: "ORDER_AMOUNT_MISMATCH",
            error: "Payment order amount does not match the invoice remaining balance due.",
        };
    }
    return { valid: true, payload: parsed };
}
