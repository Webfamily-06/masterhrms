"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.paymentsRouter = void 0;
exports.razorpayWebhookHandler = razorpayWebhookHandler;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const db = prisma_1.rawPrisma || prisma_1.prisma;
const auth_1 = require("../middleware/auth");
const ledger_posting_service_1 = require("../services/ledger-posting.service");
const socket_1 = require("../socket");
const entitlements_1 = require("../middleware/entitlements");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const settings_service_1 = require("../services/settings/settings.service");
const branding_resolver_service_1 = require("../services/branding/branding-resolver.service");
const payment_orchestrator_service_1 = require("../services/payment-orchestrator.service");
const super_audit_1 = require("../lib/super-audit");
const domain_rbac_middleware_1 = require("../middleware/domain-rbac.middleware");
const invoice_payment_binding_1 = require("../lib/invoice-payment-binding");
const domain_rbac_middleware_2 = require("../middleware/domain-rbac.middleware");
const credential_vault_service_1 = require("../services/security/credential-vault.service");
exports.paymentsRouter = (0, express_1.Router)();
/**
 * GET /api/payments
 * Tenant-scoped sales payment ledger (Finance/Payroll/Admin RBAC)
 */
exports.paymentsRouter.get("/", auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowedPermissions: ["finance.payments.view", "finance.invoices.view"],
    deniedMessage: "Forbidden: Finance or Administrator privileges are required to view payment records.",
}), async (req, res) => {
    try {
        const tenantId = req.tenantId || req.user?.tenantId;
        if (!tenantId) {
            return res.status(400).json({ error: "Tenant context is required." });
        }
        const method = typeof req.query.method === "string" && req.query.method !== "all"
            ? req.query.method.trim()
            : undefined;
        const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
        const payments = await db.salePayment.findMany({
            where: {
                sale: { tenantId },
                ...(method ? { method: { contains: method, mode: "insensitive" } } : {}),
            },
            include: {
                sale: {
                    select: {
                        id: true,
                        invoiceNo: true,
                        customerName: true,
                        total: true,
                        paymentStatus: true,
                        date: true,
                    },
                },
            },
            orderBy: { paidAt: "desc" },
            take: limit,
        });
        return res.json({
            success: true,
            count: payments.length,
            data: payments,
            payments,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load payments." });
    }
});
// Helper: Resolve workspace currency & Razorpay credentials from authoritative SettingsService
async function resolveTenantGatewayDefaults(tenantId) {
    const [branding, paymentsGroup] = await Promise.all([
        (0, branding_resolver_service_1.resolveBranding)({ scope: "TENANT", tenantId }).catch(() => null),
        settings_service_1.SettingsService.getGroup("TENANT", tenantId, "payments", { decryptSecrets: true }).catch(() => null),
    ]);
    const pv = paymentsGroup?.values || {};
    const ps = paymentsGroup?.sources || {};
    const workspaceCurrency = branding?.locale?.defaultCurrency || "INR";
    const resolvedCurrency = ps["payments.currency"] === "TENANT" && pv["payments.currency"]
        ? String(pv["payments.currency"]).toUpperCase()
        : workspaceCurrency.toUpperCase();
    const currencySymbol = branding?.locale?.currencySymbol || (resolvedCurrency === "USD" ? "$" : resolvedCurrency === "EUR" ? "€" : "₹");
    const settingsKeyId = pv["payments.razorpay_key_id"] || "";
    const rawSecret = pv["payments.razorpay_key_secret"] || "";
    const settingsKeySecret = typeof rawSecret === "string" && !rawSecret.includes("••••") ? rawSecret : "";
    const settingsWebhookSecret = typeof pv["payments.razorpay_webhook_secret"] === "string" && !pv["payments.razorpay_webhook_secret"].includes("••••")
        ? pv["payments.razorpay_webhook_secret"]
        : "";
    return {
        currency: resolvedCurrency,
        currencySymbol,
        settingsKeyId,
        settingsKeySecret,
        settingsWebhookSecret,
        hasTenantCurrencyOverride: Boolean(ps["payments.currency"] === "TENANT" || branding?.locale?.defaultCurrency),
    };
}
function requirePaymentOrchestratorAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ success: false, error: "Unauthorized" });
    }
    if ((0, super_audit_1.isSuperAdminUser)(req) || (0, super_audit_1.isWorkspaceAdminUser)(req) || (0, super_audit_1.isTenantAdminRole)(req.user.roles)) {
        return next();
    }
    return res.status(403).json({
        success: false,
        error: "Forbidden: Workspace administrator permissions are required to manage payment gateways.",
        code: "PAYMENT_ADMIN_REQUIRED",
    });
}
function handleOrchestratorError(res, err, fallbackMessage) {
    if (err instanceof payment_orchestrator_service_1.SsrfGuardError) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
            code: err.code,
        });
    }
    if (err instanceof payment_orchestrator_service_1.PaymentOrchestratorError) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
            code: err.code,
            ...(err.details ? { details: err.details } : {}),
        });
    }
    const anyErr = err;
    const status = typeof anyErr?.statusCode === "number"
        ? anyErr.statusCode
        : typeof anyErr?.status === "number"
            ? anyErr.status
            : 500;
    return res.status(status).json({
        success: false,
        error: anyErr?.message || fallbackMessage,
        code: anyErr?.code || "PAYMENT_ORCHESTRATOR_ERROR",
    });
}
function extractHeaderString(req, headerName) {
    const raw = req.headers[headerName.toLowerCase()];
    if (Array.isArray(raw))
        return String(raw[0] || "").trim();
    return typeof raw === "string" ? raw.trim() : "";
}
function extractWebhookSignature(req, gatewayId) {
    const gateway = (0, payment_orchestrator_service_1.getGatewayDefinition)(gatewayId);
    const candidateHeaders = [
        ...(gateway ? [gateway.webhookSignatureHeader] : []),
        "x-webhook-signature",
        "x-signature",
        "x-hmac-signature",
        "x-razorpay-signature",
        "x-paystack-signature",
        "x-adyen-hmac-signature",
        "btcpay-sig",
        "cko-signature",
        "monnify-signature",
        "hmac",
        "signature",
        "verif-hash",
        "hashstring",
        "x-token",
        "x-verify",
        "webhook-signature",
    ];
    for (const name of candidateHeaders) {
        const val = extractHeaderString(req, name);
        if (val)
            return val;
    }
    return "";
}
// -------------------------------------------------------------
// ORCHESTRATOR INBOUND WEBHOOK (HMAC-verified, unauthenticated ingress)
// Mounted before JWT auth middleware so external payment providers can
// deliver cryptographically signed webhooks directly.
// -------------------------------------------------------------
exports.paymentsRouter.post("/orchestrator/webhook/:gatewayId", async (req, res) => {
    try {
        const gatewayId = String(req.params.gatewayId || "").trim().toLowerCase();
        const rawScope = String(req.query.scope || extractHeaderString(req, "x-payment-scope") || "TENANT")
            .trim()
            .toUpperCase();
        const scope = rawScope === "PLATFORM" ? "PLATFORM" : "TENANT";
        const parsedBody = req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)
            ? req.body
            : undefined;
        const rawBody = Buffer.isBuffer(req.rawBody)
            ? req.rawBody
            : Buffer.isBuffer(req.body)
                ? req.body
                : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {}), "utf8");
        const tenantIdCandidate = scope === "PLATFORM"
            ? "platform"
            : String(req.query.tenantId ||
                extractHeaderString(req, "x-tenant-id") ||
                parsedBody?.tenantId ||
                parsedBody?.metadata?.tenantId ||
                parsedBody?.data?.metadata?.tenantId ||
                parsedBody?.payload?.payment?.entity?.notes?.tenantId ||
                parsedBody?.payload?.order?.entity?.notes?.tenantId ||
                "").trim();
        if (!tenantIdCandidate) {
            return res.status(400).json({
                success: false,
                error: "Webhook request is missing tenantId routing context.",
                code: "MISSING_TENANT_ROUTING",
            });
        }
        const signature = extractWebhookSignature(req, gatewayId);
        const idempotencyKey = extractHeaderString(req, "x-idempotency-key") ||
            extractHeaderString(req, "idempotency-key") ||
            extractHeaderString(req, "x-webhook-id") ||
            extractHeaderString(req, "x-delivery-id") ||
            undefined;
        const rawMode = String(req.query.mode || extractHeaderString(req, "x-payment-mode") || "")
            .trim()
            .toLowerCase();
        const mode = rawMode === "sandbox" || rawMode === "live" ? rawMode : undefined;
        const result = await payment_orchestrator_service_1.PaymentOrchestratorService.processInboundWebhook({
            tenantId: tenantIdCandidate,
            scope,
            gatewayId,
            rawBody,
            signature,
            parsedPayload: parsedBody,
            idempotencyKey,
            mode,
        });
        return res.status(200).json({
            success: true,
            ...result,
            data: result,
        });
    }
    catch (err) {
        return handleOrchestratorError(res, err, "Failed to process payment gateway webhook");
    }
});
// Enforce authentication, tenant context, and Razorpay Gateway entitlement
exports.paymentsRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireEntitlement)("razorpay-gateway"));
// -------------------------------------------------------------
// 1. GET /api/payments/razorpay/config - Get Razorpay settings (Admin-only, secrets masked)
// -------------------------------------------------------------
exports.paymentsRouter.get("/razorpay/config", auth_1.requireAuth, requirePaymentOrchestratorAdmin, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const slug = `system-razorpay-gateway-${tenantId}`;
        const [page, gatewayDefaults] = await Promise.all([
            prisma_1.prisma.cmsPage.findUnique({ where: { slug } }),
            resolveTenantGatewayDefaults(tenantId),
        ]);
        let content = { transactions: [], config: {} };
        if (page?.content) {
            try {
                content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            }
            catch {
                content = { transactions: [], config: {} };
            }
        }
        const cfg = content.config || {};
        const effectiveKeyId = gatewayDefaults.settingsKeyId || cfg.keyId || "";
        const hasSecret = Boolean(gatewayDefaults.settingsKeySecret || cfg.keySecret || cfg.hasKeySecret);
        const rawWebhookSecret = gatewayDefaults.settingsWebhookSecret || cfg.webhookSecret || "";
        const hasWebhookSecret = Boolean(rawWebhookSecret || cfg.hasWebhookSecret);
        // Workspace currency from Tenant Admin Settings takes authority unless gateway config explicitly set a non-INR currency
        const effectiveCurrency = gatewayDefaults.currency !== "INR"
            ? gatewayDefaults.currency
            : cfg.currency || gatewayDefaults.currency || "INR";
        return res.json({
            config: {
                keyId: effectiveKeyId,
                keySecretMasked: hasSecret ? "••••••••••••••••" : "",
                hasKeySecret: hasSecret,
                webhookSecretMasked: hasWebhookSecret
                    ? rawWebhookSecret
                        ? credential_vault_service_1.CredentialVaultService.maskSecret(String(rawWebhookSecret))
                        : "••••••••••••••••"
                    : "",
                hasWebhookSecret,
                currency: effectiveCurrency,
                currencySymbol: gatewayDefaults.currencySymbol,
                environment: cfg.environment || "sandbox",
            },
            transactionsCount: (content.transactions || []).length,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch Razorpay config" });
    }
});
// -------------------------------------------------------------
// 2. POST /api/payments/razorpay/config - Save Razorpay settings (Admin-only, encrypted via SettingsService)
// -------------------------------------------------------------
exports.paymentsRouter.post("/razorpay/config", auth_1.requireAuth, requirePaymentOrchestratorAdmin, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const slug = `system-razorpay-gateway-${tenantId}`;
        const { keyId, keySecret, webhookSecret, currency, environment } = req.body;
        const [page, gatewayDefaults] = await Promise.all([
            prisma_1.prisma.cmsPage.findUnique({ where: { slug } }),
            resolveTenantGatewayDefaults(tenantId),
        ]);
        let existingContent = { transactions: [], config: {} };
        if (page?.content) {
            try {
                existingContent = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            }
            catch {
                existingContent = { transactions: [], config: {} };
            }
        }
        const previousSecret = gatewayDefaults.settingsKeySecret || existingContent.config?.keySecret || "";
        const previousWebhookSecret = gatewayDefaults.settingsWebhookSecret || existingContent.config?.webhookSecret || "";
        const hasNewKeySecret = typeof keySecret === "string" && keySecret.trim().length > 0 && !keySecret.includes("••••");
        const hasNewWebhookSecret = typeof webhookSecret === "string" && webhookSecret.trim().length > 0 && !webhookSecret.includes("••••");
        const effectiveSecret = hasNewKeySecret ? keySecret.trim() : previousSecret;
        const effectiveWebhookSecret = hasNewWebhookSecret ? webhookSecret.trim() : previousWebhookSecret;
        const resolvedEnvironment = environment || existingContent.config?.environment || "sandbox";
        const resolvedKeyId = keyId !== undefined ? String(keyId).trim() : existingContent.config?.keyId || "";
        const resolvedCurrency = currency || existingContent.config?.currency || gatewayDefaults.currency || "INR";
        const hasLiveKey = (resolvedKeyId && resolvedKeyId.startsWith("rzp_live_")) ||
            (effectiveSecret && effectiveSecret.startsWith("rzp_live_"));
        if (process.env.NODE_ENV !== "production" && hasLiveKey) {
            return res.status(400).json({
                error: "Live Razorpay credentials (rzp_live_*) are strictly prohibited in non-production environments.",
                code: "LIVE_KEYS_PROHIBITED_IN_NON_PRODUCTION",
            });
        }
        if (resolvedEnvironment === "sandbox" && hasLiveKey) {
            return res.status(400).json({
                error: "Live Razorpay credentials (rzp_live_*) are strictly prohibited in sandbox mode.",
                code: "LIVE_KEYS_PROHIBITED_IN_SANDBOX",
            });
        }
        // Store confidential secrets exclusively encrypted in SettingsService (never plaintext in CmsPage)
        const paymentUpdates = {
            "payments.currency": resolvedCurrency,
            "payments.razorpay_enabled": Boolean(resolvedKeyId),
            "payments.razorpay_mode": resolvedEnvironment === "sandbox" ? "sandbox" : "live",
            "payments.razorpay_key_id": resolvedKeyId,
        };
        if (hasNewKeySecret) {
            paymentUpdates["payments.razorpay_key_secret"] = keySecret.trim();
        }
        else if (!gatewayDefaults.settingsKeySecret && previousSecret) {
            paymentUpdates["payments.razorpay_key_secret"] = previousSecret;
        }
        if (hasNewWebhookSecret) {
            paymentUpdates["payments.razorpay_webhook_secret"] = webhookSecret.trim();
        }
        else if (!gatewayDefaults.settingsWebhookSecret && previousWebhookSecret) {
            paymentUpdates["payments.razorpay_webhook_secret"] = previousWebhookSecret;
        }
        await settings_service_1.SettingsService.setGroup("TENANT", tenantId, "payments", paymentUpdates, {
            userId: req.user?.userId,
        });
        // Store only non-secret public metadata in CmsPage (purge any legacy plaintext secrets)
        const publicConfig = {
            keyId: resolvedKeyId,
            hasKeySecret: Boolean(effectiveSecret),
            hasWebhookSecret: Boolean(effectiveWebhookSecret),
            currency: resolvedCurrency,
            environment: resolvedEnvironment,
            updatedAt: new Date().toISOString(),
        };
        const newContent = {
            transactions: existingContent.transactions || [],
            config: publicConfig,
        };
        await prisma_1.prisma.cmsPage.upsert({
            where: { slug },
            update: {
                title: "Razorpay Gateway Config",
                content: newContent,
                published: true,
            },
            create: {
                slug,
                title: "Razorpay Gateway Config",
                content: newContent,
                published: true,
            },
        });
        return res.json({
            message: "Razorpay API credentials and configuration saved securely!",
            config: {
                keyId: publicConfig.keyId,
                keySecretMasked: publicConfig.hasKeySecret ? "••••••••••••••••" : "",
                hasKeySecret: publicConfig.hasKeySecret,
                webhookSecretMasked: publicConfig.hasWebhookSecret ? "••••••••••••••••" : "",
                hasWebhookSecret: publicConfig.hasWebhookSecret,
                currency: publicConfig.currency,
                environment: publicConfig.environment,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save Razorpay config" });
    }
});
// -------------------------------------------------------------
// 3. POST /api/payments/razorpay/create-order - Create Razorpay Order
// -------------------------------------------------------------
exports.paymentsRouter.post("/razorpay/create-order", auth_1.requireAuth, (0, domain_rbac_middleware_2.requireFinanceOrOpsGuard)({
    allowedPermissions: ["finance.payments.create", "finance.invoices.manage", "pos.checkout"],
    deniedMessage: "Forbidden: Finance, Operations, POS, or Administrator privileges are required to initiate payment orders.",
}), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const slug = `system-razorpay-gateway-${tenantId}`;
        const { amount, currency: requestedCurrency, receipt, notes = {}, saleId: bodySaleId, invoiceId: bodyInvoiceId, } = req.body;
        const targetSaleIdentifier = String(bodySaleId || bodyInvoiceId || notes?.saleId || notes?.invoiceId || "").trim();
        let boundSale = null;
        if (targetSaleIdentifier) {
            boundSale = await prisma_1.prisma.sale.findFirst({
                where: {
                    tenantId,
                    OR: [{ id: targetSaleIdentifier }, { invoiceNo: targetSaleIdentifier }],
                },
                select: { id: true, invoiceNo: true, total: true, paidAmount: true, paymentStatus: true },
            });
            if (!boundSale) {
                return res.status(404).json({ error: "Target invoice not found for this workspace." });
            }
            if (String(boundSale.paymentStatus || "").toLowerCase() === "paid") {
                return res.status(409).json({ error: "Invoice is already marked as paid.", code: "ALREADY_PAID" });
            }
        }
        let parsedAmount = parseFloat(amount);
        if (boundSale) {
            const { remainingAmount, remainingPaise } = (0, invoice_payment_binding_1.computeRemainingDuePaise)(boundSale);
            if (remainingPaise <= 0) {
                return res.status(409).json({ error: "Invoice has no remaining balance due.", code: "ALREADY_PAID" });
            }
            if (Number.isFinite(parsedAmount) && Math.round(parsedAmount * 100) !== remainingPaise) {
                return res.status(400).json({
                    error: "Order amount must match the invoice remaining payable balance.",
                    code: "ORDER_AMOUNT_MISMATCH",
                });
            }
            parsedAmount = remainingAmount;
        }
        if (!parsedAmount || parsedAmount <= 0) {
            return res.status(400).json({ error: "Valid payment amount is required" });
        }
        // Retrieve credentials & authoritative workspace currency
        const [page, gatewayDefaults] = await Promise.all([
            prisma_1.prisma.cmsPage.findUnique({ where: { slug } }),
            resolveTenantGatewayDefaults(tenantId),
        ]);
        let config = {};
        if (page?.content) {
            try {
                const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
                config = c.config || {};
            }
            catch {
                config = {};
            }
        }
        const currency = (requestedCurrency ||
            gatewayDefaults.currency ||
            config.currency ||
            "INR").toUpperCase();
        const keyId = gatewayDefaults.settingsKeyId || config.keyId || process.env.RAZORPAY_KEY_ID;
        const keySecret = gatewayDefaults.settingsKeySecret || config.keySecret || process.env.RAZORPAY_KEY_SECRET;
        if (!keyId || !keySecret) {
            return res.status(503).json({ error: "Razorpay is not configured for this workspace." });
        }
        if ((config.environment === "sandbox" || (!config.environment && process.env.NODE_ENV !== "production")) &&
            ((keyId && keyId.startsWith("rzp_live_")) || (keySecret && keySecret.startsWith("rzp_live_")))) {
            return res.status(400).json({
                error: "Live Razorpay credentials (rzp_live_*) are strictly prohibited in sandbox mode.",
                code: "LIVE_KEYS_PROHIBITED_IN_SANDBOX",
            });
        }
        const amountPaise = Math.round(parsedAmount * 100);
        const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
        const rzpResponse = await fetch("https://api.razorpay.com/v1/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Basic ${basicAuth}` },
            body: JSON.stringify({
                amount: amountPaise,
                currency,
                receipt: receipt || (boundSale ? String(boundSale.invoiceNo).slice(0, 40) : `rec_${Date.now()}`),
                notes: {
                    ...notes,
                    tenantId,
                    ...(boundSale ? { saleId: boundSale.id, invoiceNo: boundSale.invoiceNo } : {}),
                },
            }),
        });
        if (!rzpResponse.ok) {
            return res.status(502).json({ error: "Razorpay could not create a payment order. No payment was recorded." });
        }
        const rzpOrder = await rzpResponse.json();
        // Persist PaymentGatewayTransaction binding for downstream verification
        if (rzpOrder?.id && db.paymentGatewayTransaction?.upsert) {
            await db.paymentGatewayTransaction
                .upsert({
                where: {
                    tenantId_provider_providerOrderId: {
                        tenantId,
                        provider: "razorpay",
                        providerOrderId: rzpOrder.id,
                    },
                },
                create: {
                    tenantId,
                    saleId: boundSale?.id || null,
                    provider: "razorpay",
                    providerOrderId: rzpOrder.id,
                    amount: parsedAmount,
                    currency,
                    status: "created",
                    payload: rzpOrder,
                },
                update: {
                    saleId: boundSale?.id || undefined,
                    amount: parsedAmount,
                    currency,
                    payload: rzpOrder,
                },
            })
                .catch(() => { });
        }
        const orderBindingToken = boundSale && rzpOrder?.id
            ? (0, invoice_payment_binding_1.signInvoiceOrderBinding)({
                tenantId,
                saleId: boundSale.id,
                orderId: rzpOrder.id,
                amountPaise,
                currency,
            })
            : undefined;
        return res.json({
            success: true,
            orderId: rzpOrder.id,
            amount: parsedAmount,
            currency,
            keyId,
            ...(boundSale ? { saleId: boundSale.id, invoiceNo: boundSale.invoiceNo, orderBindingToken } : {}),
            raw: rzpOrder,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create payment order" });
    }
});
// -------------------------------------------------------------
// 4. POST /api/payments/razorpay/verify - Verify Signature & Record Payment
// -------------------------------------------------------------
exports.paymentsRouter.post("/razorpay/verify", auth_1.requireAuth, (0, domain_rbac_middleware_2.requireFinanceOrOpsGuard)({
    allowedPermissions: ["finance.payments.create", "finance.invoices.manage", "pos.checkout"],
    deniedMessage: "Forbidden: Finance, Operations, POS, or Administrator privileges are required to verify payments.",
}), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const slug = `system-razorpay-gateway-${tenantId}`;
        const { orderId, paymentId, signature, invoiceId, amount, customerName, method = "UPI", orderBindingToken, } = req.body;
        if (!orderId || !paymentId) {
            return res.status(400).json({ error: "orderId and paymentId are required" });
        }
        const page = await prisma_1.prisma.cmsPage.findUnique({ where: { slug } });
        let existingContent = { transactions: [], config: {} };
        if (page?.content) {
            try {
                existingContent = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            }
            catch {
                existingContent = { transactions: [], config: {} };
            }
        }
        const gatewayDefaults = await resolveTenantGatewayDefaults(tenantId);
        const keyId = gatewayDefaults.settingsKeyId || existingContent.config?.keyId || process.env.RAZORPAY_KEY_ID || "";
        const keySecret = gatewayDefaults.settingsKeySecret || existingContent.config?.keySecret || process.env.RAZORPAY_KEY_SECRET;
        if (!keySecret || !signature) {
            return res.status(503).json({ error: "Razorpay signature verification is unavailable for this workspace." });
        }
        const generated = crypto_1.default.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
        const isVerified = generated.length === signature.length && crypto_1.default.timingSafeEqual(Buffer.from(generated), Buffer.from(signature));
        if (!isVerified) {
            return res.status(400).json({ error: "Invalid payment cryptographic signature" });
        }
        const duplicatePayment = await db.salePayment.findFirst({
            where: { referenceNo: paymentId },
            select: { id: true },
        });
        if (duplicatePayment) {
            return res.status(409).json({ error: "This payment reference has already been processed.", code: "DUPLICATE_PAYMENT_REFERENCE" });
        }
        let authoritativeAmount = 0;
        const invoiceNo = `INV-RZP-${Date.now().toString().slice(-6)}`;
        let sale;
        if (invoiceId) {
            sale = await prisma_1.prisma.sale.findFirst({
                where: { id: invoiceId, tenantId },
            });
            if (!sale) {
                return res.status(404).json({ error: "Target invoice not found for this workspace." });
            }
            const { remainingAmount, remainingPaise } = (0, invoice_payment_binding_1.computeRemainingDuePaise)(sale);
            if (String(sale.paymentStatus || "").toLowerCase() === "paid" || remainingPaise <= 0) {
                return res.status(409).json({ error: "Invoice is already marked as paid.", code: "ALREADY_PAID" });
            }
            const storedOrderTx = db.paymentGatewayTransaction?.findFirst
                ? await db.paymentGatewayTransaction
                    .findFirst({ where: { provider: "razorpay", providerOrderId: orderId } })
                    .catch(() => null)
                : null;
            let verifiedBinding = false;
            if (storedOrderTx) {
                if (storedOrderTx.tenantId !== tenantId || (storedOrderTx.saleId && storedOrderTx.saleId !== sale.id)) {
                    return res.status(403).json({
                        error: "Payment order does not belong to this invoice.",
                        code: "ORDER_INVOICE_MISMATCH",
                    });
                }
                if (Math.round(Number(storedOrderTx.amount || 0) * 100) !== remainingPaise) {
                    return res.status(403).json({
                        error: "Payment order amount does not match the invoice remaining balance due.",
                        code: "ORDER_AMOUNT_MISMATCH",
                    });
                }
                if (storedOrderTx.saleId === sale.id) {
                    verifiedBinding = true;
                }
            }
            if (orderBindingToken) {
                const check = (0, invoice_payment_binding_1.verifyInvoiceOrderBinding)({
                    token: String(orderBindingToken),
                    tenantId,
                    saleId: sale.id,
                    orderId,
                    expectedAmountPaise: remainingPaise,
                });
                if (!check.valid && "error" in check) {
                    return res.status(403).json({ error: check.error, code: check.code });
                }
                verifiedBinding = true;
            }
            if (!verifiedBinding) {
                return res.status(403).json({
                    error: "Payment order is not bound to this invoice and payable amount.",
                    code: "ORDER_BINDING_REQUIRED",
                });
            }
            authoritativeAmount = remainingAmount;
            sale = await prisma_1.prisma.sale.update({
                where: { id: sale.id },
                data: {
                    paymentStatus: "paid",
                    paidAmount: sale.total,
                    payments: {
                        create: {
                            amount: remainingAmount,
                            method: `Razorpay (${method})`,
                            referenceNo: paymentId,
                        },
                    },
                },
            });
        }
        else {
            const storedOrderTx = db.paymentGatewayTransaction?.findFirst
                ? await db.paymentGatewayTransaction
                    .findFirst({ where: { tenantId, provider: "razorpay", providerOrderId: orderId } })
                    .catch(() => null)
                : null;
            if (!storedOrderTx) {
                return res.status(403).json({
                    error: "Payment order must be initiated via server checkout before verification.",
                    code: "ORDER_BINDING_REQUIRED",
                });
            }
            if (storedOrderTx.providerPaymentId && storedOrderTx.providerPaymentId !== paymentId) {
                return res.status(409).json({
                    error: "Order is already associated with a different payment reference.",
                    code: "ORDER_ALREADY_SETTLED",
                });
            }
            authoritativeAmount = Number(storedOrderTx.amount || 0);
            if (keyId) {
                const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
                const payResp = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
                    method: "GET",
                    headers: { Authorization: `Basic ${basicAuth}` },
                }).catch(() => null);
                if (!payResp || !payResp.ok) {
                    return res.status(502).json({ error: "Unable to verify captured payment status with Razorpay API." });
                }
                const payData = await payResp.json();
                const gwStatus = String(payData.status || "").toLowerCase();
                if (gwStatus !== "captured" && gwStatus !== "authorized") {
                    return res.status(400).json({ error: `Payment is not captured on Razorpay (status: ${gwStatus}).` });
                }
                if (payData.order_id && payData.order_id !== orderId) {
                    return res.status(403).json({ error: "Payment does not match the specified Razorpay order ID." });
                }
                authoritativeAmount = Number(payData.amount || 0) / 100;
            }
            if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
                return res.status(400).json({ error: "Verified payment amount must be greater than zero." });
            }
            if (amount !== undefined && Math.abs(Number(amount) - authoritativeAmount) > 0.01) {
                return res.status(400).json({
                    error: "Submitted amount does not match server-verified payment amount.",
                    code: "ORDER_AMOUNT_MISMATCH",
                });
            }
            sale = await prisma_1.prisma.sale.create({
                data: {
                    tenantId,
                    invoiceNo,
                    type: "gateway_payment",
                    customerName: customerName || "Online Customer",
                    subtotal: authoritativeAmount,
                    total: authoritativeAmount,
                    paidAmount: authoritativeAmount,
                    paymentStatus: "paid",
                    paymentMethod: `Razorpay (${method})`,
                    notes: `Payment captured via Razorpay. Order ID: ${orderId}, Payment ID: ${paymentId}`,
                    payments: {
                        create: {
                            amount: authoritativeAmount,
                            method: `Razorpay (${method})`,
                            referenceNo: paymentId,
                        },
                    },
                },
            });
        }
        // Auto-post to Double-Entry General Ledger
        await (0, ledger_posting_service_1.autoPostSaleToLedger)({
            tenantId,
            saleId: sale.id,
            invoiceNo: sale.invoiceNo,
            total: Number(sale.total),
            subtotal: Number(sale.subtotal),
            totalTax: Number(sale.totalTax || 0),
            paymentMode: `Razorpay (${method})`,
            isPaid: true,
        }).catch((e) => console.error("Auto post gateway payment to ledger error:", e));
        const txnRecord = {
            id: `txn-${Date.now()}`,
            paymentId,
            orderId,
            customer: customerName || sale.customerName || "Online Customer",
            amount: authoritativeAmount || Number(sale.total),
            currency: gatewayDefaults.currency,
            status: "captured",
            method,
            timestamp: new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }),
            invoiceRef: sale.invoiceNo,
        };
        const updatedTxns = [txnRecord, ...(existingContent.transactions || [])];
        await prisma_1.prisma.cmsPage.upsert({
            where: { slug },
            update: {
                content: {
                    ...existingContent,
                    config: {
                        keyId: existingContent.config?.keyId || "",
                        hasKeySecret: Boolean(gatewayDefaults.settingsKeySecret || existingContent.config?.hasKeySecret),
                        hasWebhookSecret: Boolean(gatewayDefaults.settingsWebhookSecret || existingContent.config?.hasWebhookSecret),
                        currency: existingContent.config?.currency || gatewayDefaults.currency || "INR",
                        environment: existingContent.config?.environment || "sandbox",
                    },
                    transactions: updatedTxns,
                },
            },
            create: {
                slug,
                title: "Razorpay Gateway Config",
                content: { transactions: updatedTxns, config: {} },
                published: true,
            },
        });
        (0, socket_1.broadcastToTenant)(tenantId, "payment:captured", txnRecord);
        return res.json({
            success: true,
            message: "Payment successfully verified and auto-posted to General Ledger!",
            transaction: txnRecord,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to verify payment" });
    }
});
// -------------------------------------------------------------
// 5. POST /api/payments/razorpay/test-payment - Sandbox Test Payment Runner (Non-Prod / Sandbox Only, No Live GL Mutation)
// -------------------------------------------------------------
exports.paymentsRouter.post("/razorpay/test-payment", auth_1.requireAuth, requirePaymentOrchestratorAdmin, async (req, res) => {
    try {
        if (process.env.NODE_ENV === "production") {
            return res.status(403).json({
                error: "Forbidden: Test payment simulation endpoint is disabled in production.",
                code: "SANDBOX_ONLY_ENDPOINT",
            });
        }
        const tenantId = req.user.tenantId;
        const slug = `system-razorpay-gateway-${tenantId}`;
        const { amount, description = "Test Payment", method = "UPI", customerName = "Sandbox Customer" } = req.body;
        const parsedAmount = parseFloat(amount);
        if (!parsedAmount || parsedAmount <= 0) {
            return res.status(400).json({ error: "Please enter a valid payment amount greater than 0" });
        }
        const page = await prisma_1.prisma.cmsPage.findUnique({ where: { slug } });
        let existingContent = { transactions: [], config: {} };
        if (page?.content) {
            try {
                existingContent = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            }
            catch {
                existingContent = { transactions: [], config: {} };
            }
        }
        const gatewayDefaults = await resolveTenantGatewayDefaults(tenantId);
        const activeEnv = existingContent.config?.environment || "sandbox";
        const keyId = gatewayDefaults.settingsKeyId || existingContent.config?.keyId || "";
        if (activeEnv === "live" || keyId.startsWith("rzp_live_")) {
            return res.status(403).json({
                error: "Test payment simulation cannot run when gateway is configured in live mode.",
                code: "LIVE_MODE_PROHIBITED",
            });
        }
        const payId = `pay_sim_${Date.now().toString(36).toUpperCase()}${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`;
        const ordId = `order_sim_${Date.now().toString(36).toUpperCase()}${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`;
        const invoiceNo = `SIM-RZP-${Date.now().toString().slice(-6)}`;
        const newTxn = {
            id: `txn-${Date.now()}`,
            paymentId: payId,
            orderId: ordId,
            customer: customerName,
            description,
            amount: parsedAmount,
            currency: gatewayDefaults.currency,
            status: "captured",
            simulated: true,
            method: `${method} (Sandbox)`,
            timestamp: new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }),
            invoiceRef: invoiceNo,
        };
        const updatedTransactions = [newTxn, ...(existingContent.transactions || [])];
        await prisma_1.prisma.cmsPage.upsert({
            where: { slug },
            update: {
                content: {
                    ...existingContent,
                    transactions: updatedTransactions,
                },
            },
            create: {
                slug,
                title: "Razorpay Gateway Config",
                content: {
                    transactions: updatedTransactions,
                    config: existingContent.config || {},
                },
                published: true,
            },
        });
        (0, socket_1.broadcastToTenant)(tenantId, "payment:captured", newTxn);
        return res.status(201).json({
            success: true,
            simulated: true,
            message: `Sandbox test payment of ${gatewayDefaults.currencySymbol}${parsedAmount} (${gatewayDefaults.currency}) recorded (General Ledger untouched).`,
            transaction: newTxn,
            invoiceNo,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to execute sandbox test payment" });
    }
});
// -------------------------------------------------------------
// 6. GET /api/payments/razorpay/transactions - List transactions & metrics
// -------------------------------------------------------------
exports.paymentsRouter.get("/razorpay/transactions", auth_1.requireAuth, (0, domain_rbac_middleware_1.requirePayrollFinanceGuard)({
    allowedPermissions: ["finance.payments.view", "finance.invoices.view"],
    deniedMessage: "Forbidden: Finance or Administrator privileges are required to view Razorpay transactions.",
}), async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const slug = `system-razorpay-gateway-${tenantId}`;
        const relationalTransactions = await prisma_1.prisma.paymentGatewayTransaction.findMany({
            where: { tenantId, provider: "razorpay" },
            include: { sale: { select: { invoiceNo: true, customerName: true } } },
            orderBy: { createdAt: "desc" },
            take: 100,
        });
        if (relationalTransactions.length) {
            const transactions = relationalTransactions.map((transaction) => ({
                id: transaction.id,
                paymentId: transaction.providerPaymentId || "",
                orderId: transaction.providerOrderId,
                customer: transaction.sale?.customerName || "Customer",
                amount: Number(transaction.amount),
                currency: transaction.currency,
                status: transaction.status,
                method: transaction.method || "Razorpay",
                timestamp: transaction.verifiedAt?.toISOString() || transaction.createdAt.toISOString(),
                invoiceRef: transaction.sale?.invoiceNo || "",
            }));
            return res.json({
                transactions,
                metrics: {
                    total: transactions.reduce((sum, transaction) => sum + (transaction.status === "captured" ? transaction.amount : 0), 0),
                    count: transactions.filter((transaction) => transaction.status === "captured").length,
                    failed: transactions.filter((transaction) => transaction.status === "failed").length,
                },
            });
        }
        const page = await prisma_1.prisma.cmsPage.findUnique({ where: { slug } });
        let content = { transactions: [], config: {} };
        if (page?.content) {
            try {
                content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            }
            catch {
                content = { transactions: [], config: {} };
            }
        }
        const txns = content.transactions || [];
        // Also query recent real Sale payments for this tenant with Razorpay method
        const dbPayments = await prisma_1.prisma.salePayment.findMany({
            where: {
                sale: { tenantId },
                method: { contains: "Razorpay" },
            },
            include: {
                sale: true,
            },
            orderBy: { paidAt: "desc" },
            take: 20,
        });
        // Combine any payments from database not already in transactions array
        const existingPaymentIds = new Set(txns.map((t) => t.paymentId));
        for (const dp of dbPayments) {
            if (dp.referenceNo && !existingPaymentIds.has(dp.referenceNo)) {
                txns.push({
                    id: dp.id,
                    paymentId: dp.referenceNo,
                    orderId: `order_${dp.sale?.invoiceNo || dp.id}`,
                    customer: dp.sale?.customerName || "Customer",
                    amount: Number(dp.amount),
                    currency: "INR",
                    status: "captured",
                    method: dp.method,
                    timestamp: dp.paidAt ? new Date(dp.paidAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "",
                    invoiceRef: dp.sale?.invoiceNo || "",
                });
            }
        }
        const metrics = {
            total: txns.reduce((s, t) => s + (t.status === "captured" ? Number(t.amount || 0) : 0), 0),
            count: txns.filter((t) => t.status === "captured").length,
            failed: txns.filter((t) => t.status === "failed").length,
        };
        return res.json({
            transactions: txns,
            metrics,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch transactions" });
    }
});
// =============================================================
// UNIFIED 60-GATEWAY PAYMENT & DISBURSEMENT ORCHESTRATOR ROUTES
// =============================================================
// -------------------------------------------------------------
// 7. GET /api/payments/orchestrator/gateways
// Lists all 60 regional gateways merged with masked config status.
// -------------------------------------------------------------
exports.paymentsRouter.get("/orchestrator/gateways", auth_1.requireAuth, async (req, res) => {
    try {
        const rawScope = String(req.query.scope || "TENANT").trim().toUpperCase();
        const scope = rawScope === "PLATFORM" ? "PLATFORM" : "TENANT";
        if (scope === "PLATFORM" && !(0, super_audit_1.isSuperAdminUser)(req)) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Super Admin permissions required to view platform payment gateway configs.",
                code: "SUPER_ADMIN_REQUIRED",
            });
        }
        const tenantId = scope === "PLATFORM" ? null : req.user.tenantId;
        const gateways = await payment_orchestrator_service_1.PaymentOrchestratorService.listGatewaysForScope({
            scope,
            tenantId,
            region: typeof req.query.region === "string" ? req.query.region : undefined,
            currency: typeof req.query.currency === "string" ? req.query.currency : undefined,
            flow: typeof req.query.flow === "string" ? req.query.flow : undefined,
            search: typeof req.query.search === "string" ? req.query.search : undefined,
        });
        const regions = payment_orchestrator_service_1.PaymentOrchestratorService.getRegionSummary();
        return res.json({
            success: true,
            scope,
            total: gateways.length,
            catalogTotal: payment_orchestrator_service_1.PAYMENT_GATEWAY_CATALOG.length,
            regions,
            gateways,
            data: {
                scope,
                total: gateways.length,
                catalogTotal: payment_orchestrator_service_1.PAYMENT_GATEWAY_CATALOG.length,
                regions,
                gateways,
            },
        });
    }
    catch (err) {
        return handleOrchestratorError(res, err, "Failed to list payment gateways");
    }
});
// -------------------------------------------------------------
// 8. GET /api/payments/orchestrator/config/:gatewayId
// Returns masked configuration for a single gateway.
// -------------------------------------------------------------
exports.paymentsRouter.get("/orchestrator/config/:gatewayId", auth_1.requireAuth, async (req, res) => {
    try {
        const rawScope = String(req.query.scope || "TENANT").trim().toUpperCase();
        const scope = rawScope === "PLATFORM" ? "PLATFORM" : "TENANT";
        if (scope === "PLATFORM" && !(0, super_audit_1.isSuperAdminUser)(req)) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Super Admin permissions required to view platform gateway configuration.",
                code: "SUPER_ADMIN_REQUIRED",
            });
        }
        const tenantId = scope === "PLATFORM" ? null : req.user.tenantId;
        const config = await payment_orchestrator_service_1.PaymentOrchestratorService.getGatewayConfig({
            scope,
            tenantId,
            gatewayId: req.params.gatewayId,
        });
        return res.json({
            success: true,
            config,
            data: config,
        });
    }
    catch (err) {
        return handleOrchestratorError(res, err, "Failed to load payment gateway configuration");
    }
});
// -------------------------------------------------------------
// 9. PUT /api/payments/orchestrator/config/:gatewayId
// Admin-gated: validates SSRF custom URLs & encrypts secrets via Vault.
// -------------------------------------------------------------
exports.paymentsRouter.put("/orchestrator/config/:gatewayId", auth_1.requireAuth, requirePaymentOrchestratorAdmin, async (req, res) => {
    try {
        const body = req.body || {};
        const rawScope = String(body.scope || req.query.scope || "TENANT")
            .trim()
            .toUpperCase();
        const scope = rawScope === "PLATFORM" ? "PLATFORM" : "TENANT";
        if (scope === "PLATFORM" && !(0, super_audit_1.isSuperAdminUser)(req)) {
            return res.status(403).json({
                success: false,
                error: "Forbidden: Super Admin permissions required to configure platform payment gateways.",
                code: "SUPER_ADMIN_REQUIRED",
            });
        }
        const tenantId = scope === "PLATFORM" ? null : req.user.tenantId;
        const credentials = body.credentials && typeof body.credentials === "object"
            ? body.credentials
            : body.config && typeof body.config === "object"
                ? body.config
                : {};
        const config = await payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
            scope,
            tenantId,
            gatewayId: req.params.gatewayId,
            mode: body.mode,
            enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
            defaultCurrency: body.defaultCurrency,
            credentials,
            clearSecrets: body.clearSecrets === true,
            updatedBy: req.user?.userId,
        });
        return res.json({
            success: true,
            message: "Payment gateway configuration saved securely with AES-256-GCM vault encryption.",
            config,
            data: config,
        });
    }
    catch (err) {
        return handleOrchestratorError(res, err, "Failed to save payment gateway configuration");
    }
});
// -------------------------------------------------------------
// 10. POST /api/payments/orchestrator/checkout
// Creates an idempotent checkout intent with ISO-4217 Decimal.js precision.
// -------------------------------------------------------------
exports.paymentsRouter.post("/orchestrator/checkout", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const body = req.body || {};
        const headerIdempotencyKey = extractHeaderString(req, "idempotency-key") ||
            extractHeaderString(req, "x-idempotency-key") ||
            undefined;
        const intent = await payment_orchestrator_service_1.PaymentOrchestratorService.createCheckoutIntent({
            tenantId,
            scope: body.scope === "PLATFORM" && (0, super_audit_1.isSuperAdminUser)(req) ? "PLATFORM" : "TENANT",
            gatewayId: body.gatewayId,
            amount: body.amount,
            currency: body.currency,
            flow: body.flow,
            referenceId: body.referenceId,
            idempotencyKey: body.idempotencyKey || headerIdempotencyKey,
            customerEmail: body.customerEmail,
            customerName: body.customerName,
            description: body.description,
            returnUrl: body.returnUrl,
            cancelUrl: body.cancelUrl,
            callbackUrl: body.callbackUrl,
            simulate: body.simulate === true,
            roundCinetPayXof: body.roundCinetPayXof === true,
            metadata: body.metadata && typeof body.metadata === "object" ? body.metadata : undefined,
        });
        return res.status(intent.idempotentReplay ? 200 : 201).json({
            success: true,
            intent,
            data: intent,
        });
    }
    catch (err) {
        return handleOrchestratorError(res, err, "Failed to create checkout intent");
    }
});
// -------------------------------------------------------------
// 11. POST /api/payments/orchestrator/refunds
// Admin-gated idempotent full/partial refund execution.
// -------------------------------------------------------------
exports.paymentsRouter.post("/orchestrator/refunds", auth_1.requireAuth, requirePaymentOrchestratorAdmin, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const body = req.body || {};
        const headerIdempotencyKey = extractHeaderString(req, "idempotency-key") ||
            extractHeaderString(req, "x-idempotency-key") ||
            undefined;
        const result = await payment_orchestrator_service_1.PaymentOrchestratorService.createRefund({
            tenantId,
            transactionId: body.transactionId,
            amount: body.amount,
            reason: body.reason,
            idempotencyKey: body.idempotencyKey || headerIdempotencyKey,
            requestedBy: req.user?.userId,
        });
        return res.status(result.duplicate ? 200 : 201).json({
            success: true,
            ...result,
            data: result,
        });
    }
    catch (err) {
        return handleOrchestratorError(res, err, "Failed to process payment refund");
    }
});
// -------------------------------------------------------------
// 12. GET /api/payments/orchestrator/transactions
// Lists orchestrated transactions with per-currency Decimal.js totals.
// -------------------------------------------------------------
exports.paymentsRouter.get("/orchestrator/transactions", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const result = await payment_orchestrator_service_1.PaymentOrchestratorService.listTransactions(tenantId, {
            gatewayId: typeof req.query.gatewayId === "string" ? req.query.gatewayId : undefined,
            region: typeof req.query.region === "string" ? req.query.region : undefined,
            status: typeof req.query.status === "string" ? req.query.status : undefined,
            flow: typeof req.query.flow === "string" ? req.query.flow : undefined,
            currency: typeof req.query.currency === "string" ? req.query.currency : undefined,
            mode: typeof req.query.mode === "string" ? req.query.mode : undefined,
            limit: req.query.limit ? Number(req.query.limit) : undefined,
        });
        return res.json({
            success: true,
            ...result,
            data: result,
        });
    }
    catch (err) {
        return handleOrchestratorError(res, err, "Failed to list payment orchestrator transactions");
    }
});
// Mounted before the JSON parser in index.ts, preserving the signed bytes.
async function razorpayWebhookHandler(req, res) {
    try {
        const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
        if (!raw.length)
            return res.status(400).json({ error: "A raw webhook body is required." });
        const body = JSON.parse(raw.toString("utf8"));
        const payment = body?.payload?.payment?.entity;
        const order = body?.payload?.order?.entity;
        const tenantId = payment?.notes?.tenantId || order?.notes?.tenantId;
        const signature = req.headers["x-razorpay-signature"];
        if (typeof tenantId !== "string" || !tenantId || typeof signature !== "string") {
            return res.status(400).json({ error: "Webhook is missing workspace routing or signature data." });
        }
        const [page, paymentsGroup] = await Promise.all([
            db.cmsPage.findUnique({ where: { slug: `system-razorpay-gateway-${tenantId}` } }),
            settings_service_1.SettingsService.getGroup("TENANT", tenantId, "payments", { decryptSecrets: true }).catch(() => null),
        ]);
        let pageContent = {};
        if (page?.content) {
            try {
                pageContent = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            }
            catch {
                pageContent = {};
            }
        }
        const config = pageContent?.config || {};
        const vaultedWebhookSecret = paymentsGroup?.values?.["payments.razorpay_webhook_secret"];
        const secret = (typeof vaultedWebhookSecret === "string" && vaultedWebhookSecret) ||
            config.webhookSecret ||
            process.env.RAZORPAY_WEBHOOK_SECRET;
        if (!secret)
            return res.status(503).json({ error: "Webhook signing is not configured for this workspace." });
        const expected = crypto_1.default.createHmac("sha256", secret).update(raw).digest("hex");
        const signatureOk = expected.length === signature.length && crypto_1.default.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
        if (!signatureOk)
            return res.status(400).json({ error: "Invalid webhook signature." });
        const deliveryKey = crypto_1.default.createHash("sha256").update(raw).digest("hex");
        const existing = await db.paymentWebhookEvent.findUnique({ where: { deliveryKey } });
        if (existing)
            return res.json({ status: "duplicate" });
        await db.$transaction(async (tx) => {
            await tx.paymentWebhookEvent.create({ data: { tenantId, provider: "razorpay", deliveryKey, eventType: body.event || "unknown", signatureOk: true, payload: body } });
            if (payment?.order_id) {
                const captured = body.event === "payment.captured";
                await tx.paymentGatewayTransaction.upsert({
                    where: { tenantId_provider_providerOrderId: { tenantId, provider: "razorpay", providerOrderId: payment.order_id } },
                    create: { tenantId, provider: "razorpay", providerOrderId: payment.order_id, providerPaymentId: payment.id || null, amount: Number(payment.amount || 0) / 100, currency: payment.currency || "INR", status: captured ? "captured" : body.event || "received", method: payment.method || null, verifiedAt: captured ? new Date() : null, payload: payment },
                    update: { providerPaymentId: payment.id || undefined, status: captured ? "captured" : body.event || "received", method: payment.method || null, verifiedAt: captured ? new Date() : undefined, payload: payment },
                });
            }
        });
        return res.json({ status: "processed" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Webhook processing error" });
    }
}
