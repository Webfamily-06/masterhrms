"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const credential_vault_service_1 = require("../security/credential-vault.service");
const ssrf_guard_service_1 = require("../security/ssrf-guard.service");
// Mock Prisma & Auth/Entitlement middleware for isolated Express route tests
const mockPrisma = vitest_1.vi.hoisted(() => ({
    setting: {
        findFirst: vitest_1.vi.fn(async () => null),
        findMany: vitest_1.vi.fn(async () => []),
        create: vitest_1.vi.fn(async (args) => ({ id: "set_1", ...args.data })),
        update: vitest_1.vi.fn(async (args) => ({ id: "set_1", ...args.data })),
    },
    paymentGatewayTransaction: {
        findFirst: vitest_1.vi.fn(async () => null),
        findMany: vitest_1.vi.fn(async () => []),
        upsert: vitest_1.vi.fn(async (args) => ({ id: "txn_1", ...args.create })),
    },
    paymentWebhookEvent: {
        findUnique: vitest_1.vi.fn(async () => null),
        create: vitest_1.vi.fn(async (args) => ({ id: "wh_1", ...args.data })),
    },
    cmsPage: {
        findUnique: vitest_1.vi.fn(async () => null),
        upsert: vitest_1.vi.fn(async () => ({})),
    },
    sale: {
        findFirst: vitest_1.vi.fn(async () => null),
        create: vitest_1.vi.fn(async () => ({ id: "sale_1", invoiceNo: "INV-1", total: 100 })),
        update: vitest_1.vi.fn(async () => ({ id: "sale_1", invoiceNo: "INV-1", total: 100 })),
    },
    salePayment: {
        findMany: vitest_1.vi.fn(async () => []),
    },
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../middleware/entitlements", () => ({
    requireEntitlement: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../ledger-posting.service", () => ({
    autoPostSaleToLedger: vitest_1.vi.fn(async () => ({})),
}));
vitest_1.vi.mock("../../socket", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
}));
vitest_1.vi.mock("../settings/settings.service", () => ({
    SettingsService: {
        getGroup: vitest_1.vi.fn(async () => ({ values: {}, sources: {} })),
        setGroup: vitest_1.vi.fn(async () => ({})),
    },
}));
vitest_1.vi.mock("../branding/branding-resolver.service", () => ({
    resolveBranding: vitest_1.vi.fn(async () => ({ locale: { defaultCurrency: "INR", currencySymbol: "₹" } })),
}));
const payment_orchestrator_service_1 = require("../payment-orchestrator.service");
const payments_routes_1 = require("../../routes/payments.routes");
// Authoritative 60 WorkDo Payment Gateway IDs & Names from payment-gateways-60.json
const EXPECTED_60_GATEWAYS = [
    { id: "razorpay", name: "Razorpay" },
    { id: "paystack", name: "Paystack" },
    { id: "mercado-pago", name: "Mercado Pago" },
    { id: "paytabs", name: "PayTabs" },
    { id: "flutterwave", name: "Flutterwave" },
    { id: "coingate", name: "CoinGate" },
    { id: "skrill", name: "Skrill" },
    { id: "payfast", name: "Payfast" },
    { id: "tap", name: "Tap" },
    { id: "paytm", name: "Paytm" },
    { id: "xendit", name: "Xendit" },
    { id: "toyyib-pay", name: "toyyibPay" },
    { id: "square", name: "Square" },
    { id: "mollie", name: "Mollie" },
    { id: "paytr", name: "PayTR" },
    { id: "midtrans", name: "Midtrans" },
    { id: "iyzipay", name: "iyzipay" },
    { id: "benefit", name: "Benefit" },
    { id: "myfatoorah", name: "MyFatoorah" },
    { id: "yookassa", name: "YooKassa" },
    { id: "cashfree", name: "Cashfree" },
    { id: "moyasar", name: "Moyasar" },
    { id: "phonepe", name: "PhonePe" },
    { id: "authorizenet", name: "AuthorizeNet" },
    { id: "fatora", name: "Fatora" },
    { id: "aamarpay", name: "aamarPay" },
    { id: "cinetpay", name: "CinetPay" },
    { id: "cybersource", name: "CyberSource" },
    { id: "senangpay", name: "senangPay" },
    { id: "2checkout", name: "2Checkout" },
    { id: "dpo-pay", name: "DPO Pay" },
    { id: "ozow", name: "Ozow" },
    { id: "braintree", name: "Braintree" },
    { id: "payu", name: "PayU" },
    { id: "fedapay", name: "Fedapay" },
    { id: "nmi", name: "NMI" },
    { id: "khalti", name: "Khalti" },
    { id: "payhere", name: "PayHere" },
    { id: "paiement-pro", name: "Paiement Pro" },
    { id: "powertranz", name: "PowerTranz" },
    { id: "moneris", name: "Moneris" },
    { id: "pesapal", name: "Pesapal" },
    { id: "yoco", name: "Yoco" },
    { id: "easebuzz", name: "Easebuzz" },
    { id: "esewa", name: "Esewa" },
    { id: "instamojo", name: "Instamojo" },
    { id: "payfort", name: "PayFort" },
    { id: "coinpayments", name: "CoinPayments" },
    { id: "btcpay", name: "BTCPay" },
    { id: "paynow", name: "Paynow" },
    { id: "monnify", name: "Monnify" },
    { id: "uddoktapay", name: "UddoktaPay" },
    { id: "checkout-payment", name: "Checkout Payment" },
    { id: "bluesnap", name: "BlueSnap" },
    { id: "linepay", name: "LinePay" },
    { id: "bitpay", name: "BitPay" },
    { id: "peach-payment", name: "Peach Payment" },
    { id: "adyen", name: "Adyen" },
    { id: "paypay", name: "Paypay" },
    { id: "sslcommerz", name: "SSLCommerz" },
];
const publicDnsLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const privateRebindingDnsLookup = async () => [{ address: "10.0.0.42", family: 4 }];
async function invokeApp(app, method, path, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: {
                    ...(payload !== undefined
                        ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
                        : {}),
                    ...headers,
                },
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = JSON.parse(text);
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => {
                        resolve({ status: res.statusCode || 500, json, text });
                    });
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload !== undefined)
                req.write(payload);
            req.end();
        });
    });
}
function buildTestExpressApp(user) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json({
        verify: (req, _res, buf) => {
            req.rawBody = buf;
        },
    }));
    if (user) {
        app.use((req, _res, next) => {
            req.user = user;
            next();
        });
    }
    app.use("/api/payments", payments_routes_1.paymentsRouter);
    return app;
}
(0, vitest_1.describe)("Phase 3.1 — Unified 60-Gateway Payment & Disbursement Orchestration Engine", () => {
    const originalEnv = { ...process.env };
    let store;
    (0, vitest_1.beforeEach)(() => {
        process.env = { ...originalEnv };
        process.env.NODE_ENV = "test";
        process.env.SETTINGS_ENCRYPTION_KEY =
            "unit-test-payment-orchestrator-vault-key-strong-entropy-64chars!!";
        store = new payment_orchestrator_service_1.InMemoryPaymentOrchestratorStore();
        payment_orchestrator_service_1.PaymentOrchestratorService.setStore(store);
        vitest_1.vi.clearAllMocks();
    });
    (0, vitest_1.afterEach)(() => {
        payment_orchestrator_service_1.PaymentOrchestratorService.resetStore();
        process.env = { ...originalEnv };
    });
    // ── 1. 60-Gateway Catalog Completeness & Audit Field Verification ──────────
    (0, vitest_1.describe)("60-Gateway Catalog & Audit Credential Schemas", () => {
        (0, vitest_1.it)("registers ALL 60 exact unique gateways grouped across all 7 regions", () => {
            (0, vitest_1.expect)(payment_orchestrator_service_1.PAYMENT_GATEWAY_CATALOG).toHaveLength(60);
            const catalogIds = new Set(payment_orchestrator_service_1.PAYMENT_GATEWAY_CATALOG.map((g) => g.id));
            (0, vitest_1.expect)(catalogIds.size).toBe(60);
            // Exact ID and Name parity against payment-gateways-60.json
            for (const expected of EXPECTED_60_GATEWAYS) {
                const def = (0, payment_orchestrator_service_1.getGatewayDefinition)(expected.id);
                (0, vitest_1.expect)(def, `Missing gateway '${expected.id}'`).toBeDefined();
                (0, vitest_1.expect)(def.name).toBe(expected.name);
                (0, vitest_1.expect)(def.supportedCurrencies.length).toBeGreaterThan(0);
                (0, vitest_1.expect)(def.supportedFlows.length).toBeGreaterThanOrEqual(6);
                (0, vitest_1.expect)(def.requiredFields.length).toBeGreaterThanOrEqual(2);
                // Every single gateway must include a webhook signing secret field
                (0, vitest_1.expect)(def.requiredFields.some((f) => f.isWebhookSecret === true && f.secret === true), `Gateway '${expected.id}' missing isWebhookSecret credential field`).toBe(true);
            }
            // Every one of the 7 regions must be populated and sum to 60
            const summary = payment_orchestrator_service_1.PaymentOrchestratorService.getRegionSummary();
            (0, vitest_1.expect)(summary).toHaveLength(7);
            (0, vitest_1.expect)(summary.map((s) => s.region)).toEqual([...payment_orchestrator_service_1.PAYMENT_GATEWAY_REGIONS]);
            let total = 0;
            for (const entry of summary) {
                (0, vitest_1.expect)(entry.count).toBeGreaterThan(0);
                total += entry.count;
            }
            (0, vitest_1.expect)(total).toBe(60);
        });
        (0, vitest_1.it)("closes all audit-flagged missing credential fields across critical gateways", () => {
            // Adyen: hmacKey
            const adyen = (0, payment_orchestrator_service_1.getGatewayDefinition)("adyen");
            const adyenHmac = adyen.requiredFields.find((f) => f.key === "hmacKey");
            (0, vitest_1.expect)(adyenHmac).toMatchObject({ required: true, secret: true, isWebhookSecret: true });
            // PayFast: passphrase
            const payfast = (0, payment_orchestrator_service_1.getGatewayDefinition)("payfast");
            const payfastPass = payfast.requiredFields.find((f) => f.key === "passphrase");
            (0, vitest_1.expect)(payfastPass).toMatchObject({ required: true, secret: true });
            // Monnify: contractCode
            const monnify = (0, payment_orchestrator_service_1.getGatewayDefinition)("monnify");
            const monnifyContract = monnify.requiredFields.find((f) => f.key === "contractCode");
            (0, vitest_1.expect)(monnifyContract).toMatchObject({ required: true, secret: false });
            // PayFort: accessCode + shaResponsePhrase
            const payfort = (0, payment_orchestrator_service_1.getGatewayDefinition)("payfort");
            (0, vitest_1.expect)(payfort.requiredFields.find((f) => f.key === "accessCode")).toMatchObject({
                required: true,
            });
            (0, vitest_1.expect)(payfort.requiredFields.find((f) => f.key === "shaResponsePhrase")).toMatchObject({
                required: true,
                secret: true,
                isWebhookSecret: true,
            });
            // CoinPayments: merchantId + ipnSecret
            const coinpayments = (0, payment_orchestrator_service_1.getGatewayDefinition)("coinpayments");
            (0, vitest_1.expect)(coinpayments.requiredFields.find((f) => f.key === "merchantId")).toMatchObject({
                required: true,
            });
            (0, vitest_1.expect)(coinpayments.requiredFields.find((f) => f.key === "ipnSecret")).toMatchObject({
                required: true,
                secret: true,
                isWebhookSecret: true,
            });
            (0, vitest_1.expect)(coinpayments.webhookAlgorithm).toBe("sha512");
            // PhonePe v2: clientId + clientSecret
            const phonepe = (0, payment_orchestrator_service_1.getGatewayDefinition)("phonepe");
            (0, vitest_1.expect)(phonepe.requiredFields.find((f) => f.key === "clientId")).toMatchObject({
                required: true,
            });
            (0, vitest_1.expect)(phonepe.requiredFields.find((f) => f.key === "clientSecret")).toMatchObject({
                required: true,
                secret: true,
            });
            // Custom URL gateways flagged isCustomUrl: true
            for (const gwId of ["powertranz", "btcpay", "uddoktapay"]) {
                const gw = (0, payment_orchestrator_service_1.getGatewayDefinition)(gwId);
                (0, vitest_1.expect)(gw.requiresCustomBaseUrl).toBe(true);
                const urlField = gw.requiredFields.find((f) => f.isCustomUrl === true);
                (0, vitest_1.expect)(urlField).toBeDefined();
                (0, vitest_1.expect)(urlField.key).toBe("customBaseUrl");
                (0, vitest_1.expect)(urlField.type).toBe("url");
            }
        });
    });
    // ── 2. ISO-4217 Exact Minor-Unit Precision Engine (Decimal.js) ────────────
    (0, vitest_1.describe)("ISO-4217 Exact Minor-Unit Math (Decimal.js)", () => {
        (0, vitest_1.it)("converts 3-decimal GCC currencies (KWD, BHD, OMR, JOD, TND) with zero float error", () => {
            for (const cur of ["KWD", "BHD", "OMR", "JOD", "TND"]) {
                (0, vitest_1.expect)((0, payment_orchestrator_service_1.getCurrencyDecimals)(cur)).toBe(3);
            }
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("10.125", "KWD", "myfatoorah")).toBe(10125);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.fromMinorUnits)(10125, "KWD")).toBe("10.125");
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("25.375", "BHD", "benefit")).toBe(25375);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.fromMinorUnits)(25375, "BHD")).toBe("25.375");
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("99.995", "OMR", "paytabs")).toBe(99995);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.fromMinorUnits)(99995, "OMR")).toBe("99.995");
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("14.255", "JOD", "payfort")).toBe(14255);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.fromMinorUnits)(14255, "JOD")).toBe("14.255");
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("7.505", "TND")).toBe(7505);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.fromMinorUnits)(7505, "TND")).toBe("7.505");
        });
        (0, vitest_1.it)("handles 0-decimal currencies (JPY, KRW, VND, XOF, XAF, UGX, RWF) and 2-decimal IEEE-754 edge cases", () => {
            for (const cur of ["JPY", "KRW", "VND", "XOF", "XAF", "UGX", "RWF"]) {
                (0, vitest_1.expect)((0, payment_orchestrator_service_1.getCurrencyDecimals)(cur)).toBe(0);
            }
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("1500", "JPY", "paypay")).toBe(1500);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.fromMinorUnits)(1500, "JPY")).toBe("1500");
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("50000", "KRW")).toBe(50000);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("103", "XOF", "paystack")).toBe(103);
            // Classic IEEE-754 floating-point traps: 19.99 * 100 = 1998.9999999999998; 1.005 * 100 = 100.49999999999999
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("19.99", "USD", "square")).toBe(1999);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.fromMinorUnits)(1999, "USD")).toBe("19.99");
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("1.005", "USD", "square")).toBe(101);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("499.95", "INR", "razorpay")).toBe(49995);
        });
        (0, vitest_1.it)("enforces CinetPay XOF/XAF multiple-of-5 validation and Decimal.js rounding helper", () => {
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("1000", "XOF", "cinetpay")).toBe(1000);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("105", "XAF", "cinetpay")).toBe(105);
            (0, vitest_1.expect)(() => (0, payment_orchestrator_service_1.toMinorUnits)("103", "XOF", "cinetpay")).toThrowError(payment_orchestrator_service_1.PaymentOrchestratorError);
            try {
                (0, payment_orchestrator_service_1.toMinorUnits)("103", "XOF", "cinetpay");
            }
            catch (err) {
                (0, vitest_1.expect)(err.code).toBe("CINETPAY_XOF_MULTIPLE_OF_5_REQUIRED");
                (0, vitest_1.expect)(err.statusCode).toBe(400);
            }
            // Opt-in Decimal.js ROUND_HALF_UP multiple-of-5 rounding
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("103", "XOF", "cinetpay", { roundToMultipleOf5: true })).toBe(105);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.toMinorUnits)("102", "XOF", "cinetpay", { roundToMultipleOf5: true })).toBe(100);
            (0, vitest_1.expect)((0, payment_orchestrator_service_1.roundCinetPayAmount)("107.5")).toBe(110);
        });
    });
    // ── 3. CredentialVault Encryption, Masked Reads & Sandbox/Live Isolation ──
    (0, vitest_1.describe)("CredentialVault Encryption, Masking & Sandbox/Live Isolation", () => {
        (0, vitest_1.it)("encrypts gateway secrets at rest via AES-256-GCM with tenant AAD and never leaks raw secrets on reads", async () => {
            const rawSecret = "sk_test_super_secret_paystack_99887766";
            const rawWebhookSecret = "whsec_paystack_signing_token_abcdef1234";
            const saved = await payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-alpha",
                gatewayId: "paystack",
                mode: "sandbox",
                enabled: true,
                credentials: {
                    publicKey: "pk_test_alpha_public_1234",
                    secretKey: rawSecret,
                    webhookSecret: rawWebhookSecret,
                },
                updatedBy: "admin-1",
            });
            // Masked response must NEVER contain raw secrets
            const serializedView = JSON.stringify(saved);
            (0, vitest_1.expect)(serializedView).not.toContain(rawSecret);
            (0, vitest_1.expect)(serializedView).not.toContain(rawWebhookSecret);
            (0, vitest_1.expect)(saved.configured).toBe(true);
            (0, vitest_1.expect)(saved.sandboxConfigured).toBe(true);
            (0, vitest_1.expect)(saved.liveConfigured).toBe(false);
            (0, vitest_1.expect)(saved.maskedSecrets.secretKey).toBe("sk_test_****...7766");
            (0, vitest_1.expect)(saved.maskedSecrets.webhookSecret).toBe("whsec_****...1234");
            (0, vitest_1.expect)(saved.publicConfig.publicKey).toBe("pk_test_alpha_public_1234");
            // Inspect raw stored record: secrets must be encrypted in v1 AES-256-GCM envelope, zero plaintext
            const rawStored = await store.getGatewayConfig("TENANT", "tenant-alpha", "paystack");
            (0, vitest_1.expect)(rawStored).not.toBeNull();
            const rawStoredJson = JSON.stringify(rawStored);
            (0, vitest_1.expect)(rawStoredJson).not.toContain(rawSecret);
            (0, vitest_1.expect)(rawStoredJson).not.toContain(rawWebhookSecret);
            const envelope = rawStored.environments.sandbox.secretEnvelope;
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(envelope)).toBe(true);
            // Decrypt succeeds for tenant-alpha, FAILS for tenant-beta (AAD tenant binding!)
            const decrypted = credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "payment_orchestrator", envelope);
            (0, vitest_1.expect)(decrypted.secretKey).toBe(rawSecret);
            (0, vitest_1.expect)(decrypted.webhookSecret).toBe(rawWebhookSecret);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-beta", "payment_orchestrator", envelope)).toThrow(/authentication tag or tenant AAD/i);
            // Updating public field with masked placeholder preserves previously vaulted secret
            const updated = await payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-alpha",
                gatewayId: "paystack",
                mode: "sandbox",
                enabled: true,
                credentials: {
                    publicKey: "pk_test_alpha_rotated_5678",
                    secretKey: "sk_test_****...7766",
                    webhookSecret: "whsec_****...1234",
                },
            });
            (0, vitest_1.expect)(updated.publicConfig.publicKey).toBe("pk_test_alpha_rotated_5678");
            (0, vitest_1.expect)(updated.maskedSecrets.secretKey).toBe("sk_test_****...7766");
            // List view also never leaks secrets
            const list = await payment_orchestrator_service_1.PaymentOrchestratorService.listGatewaysForScope({
                tenantId: "tenant-alpha",
                region: "africa",
            });
            (0, vitest_1.expect)(JSON.stringify(list)).not.toContain(rawSecret);
            (0, vitest_1.expect)(JSON.stringify(list)).not.toContain(rawWebhookSecret);
            (0, vitest_1.expect)(JSON.stringify(list)).not.toContain(envelope);
        });
        (0, vitest_1.it)("enforces strict Sandbox / Live credential isolation and rejects mismatched key prefixes", async () => {
            // Live key in sandbox mode -> REJECTED
            await (0, vitest_1.expect)(payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-iso",
                gatewayId: "razorpay",
                mode: "sandbox",
                enabled: true,
                credentials: {
                    keyId: "rzp_live_1234567890",
                    keySecret: "supersecret_key_1234",
                    webhookSecret: "whsec_test_12345678",
                },
            })).rejects.toMatchObject({ code: "LIVE_CREDENTIALS_IN_SANDBOX_MODE", statusCode: 400 });
            // Sandbox key in live mode -> REJECTED
            await (0, vitest_1.expect)(payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-iso",
                gatewayId: "razorpay",
                mode: "live",
                enabled: true,
                credentials: {
                    keyId: "rzp_test_1234567890",
                    keySecret: "supersecret_key_1234",
                    webhookSecret: "whsec_live_12345678",
                },
            })).rejects.toMatchObject({ code: "SANDBOX_CREDENTIALS_IN_LIVE_MODE", statusCode: 400 });
            // Configure valid sandbox credentials, then switch active mode to live without live keys
            await payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-iso",
                gatewayId: "razorpay",
                mode: "sandbox",
                enabled: true,
                credentials: {
                    keyId: "rzp_test_valid_001",
                    keySecret: "sandbox_secret_0001",
                    webhookSecret: "sandbox_whsec_0001",
                },
            });
            // Attempting to enable live mode without live credentials fails (sandbox keys are NOT reused!)
            await (0, vitest_1.expect)(payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-iso",
                gatewayId: "razorpay",
                mode: "live",
                enabled: true,
                credentials: {},
            })).rejects.toMatchObject({ code: "MISSING_REQUIRED_CREDENTIALS", statusCode: 400 });
        });
    });
    // ── 4. SSRF Rejection on Custom Gateway URLs ──────────────────────────────
    (0, vitest_1.describe)("SSRF Protection on Custom Gateway URLs (BTCPay, PowerTranz, UddoktaPay)", () => {
        const ssrfPayloads = [
            "https://127.0.0.1/api",
            "https://localhost:8443/api",
            "https://169.254.169.254/latest/meta-data/",
            "https://metadata.google.internal/computeMetadata/v1/",
            "https://10.0.0.1/internal",
            "https://192.168.1.50/admin",
            "https://[::1]/api",
            "https://[fd00:ec2::254]/latest/meta-data/",
            "http://btcpay.example.com", // insecure http: rejected
        ];
        vitest_1.it.each(["btcpay", "powertranz", "uddoktapay"])("blocks loopback, IMDS, RFC-1918, and insecure URLs on %s", async (gatewayId) => {
            for (const badUrl of ssrfPayloads) {
                await (0, vitest_1.expect)(payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                    tenantId: "tenant-ssrf",
                    gatewayId,
                    mode: "sandbox",
                    enabled: false,
                    credentials: {
                        customBaseUrl: badUrl,
                        storeId: "store_1",
                        apiKey: "secret_api_key_123456",
                        powerTranzId: "pt_1",
                        powerTranzPassword: "pt_password_123456",
                        webhookSecret: "whsec_ssrf_test_123456",
                    },
                    ssrfOptions: { dnsLookup: publicDnsLookup },
                })).rejects.toBeInstanceOf(ssrf_guard_service_1.SsrfGuardError);
            }
            // Also blocks DNS rebinding where a public-looking domain resolves to RFC-1918 private IP
            await (0, vitest_1.expect)(payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-ssrf",
                gatewayId,
                mode: "sandbox",
                enabled: false,
                credentials: {
                    customBaseUrl: "https://rebind.attacker.example.com/api",
                    webhookSecret: "whsec_ssrf_test_123456",
                },
                ssrfOptions: { dnsLookup: privateRebindingDnsLookup },
            })).rejects.toMatchObject({ code: "PRIVATE_IP_BLOCKED" });
        });
        (0, vitest_1.it)("accepts valid HTTPS public customBaseUrl for BTCPay/PowerTranz/UddoktaPay", async () => {
            const cfg = await payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-ssrf",
                gatewayId: "btcpay",
                mode: "sandbox",
                enabled: true,
                credentials: {
                    storeId: "store_abc123",
                    apiKey: "btcpay_greenfield_secret_9876",
                    customBaseUrl: "https://btcpay.merchant.example.com/",
                    webhookSecret: "btcpay_whsec_55443322",
                },
                ssrfOptions: { dnsLookup: publicDnsLookup },
            });
            (0, vitest_1.expect)(cfg.configured).toBe(true);
            (0, vitest_1.expect)(cfg.publicConfig.customBaseUrl).toBe("https://btcpay.merchant.example.com");
            (0, vitest_1.expect)(cfg.maskedSecrets.apiKey).toBe("****...9876");
        });
    });
    // ── 5. Cryptographic HMAC Webhook Verification & Idempotent Replay Dedup ──
    (0, vitest_1.describe)("HMAC Webhook Verification & Idempotent Replay Protection", () => {
        (0, vitest_1.it)("accepts valid HMAC-SHA256 & HMAC-SHA512 webhooks, rejects forged signatures (401), and deduplicates replays", async () => {
            const adyenHmacKey = "adyen_hmac_secret_key_0123456789abcdef";
            await payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-wh",
                gatewayId: "adyen",
                mode: "sandbox",
                enabled: true,
                credentials: {
                    apiKey: "AQEyhmfx_adyen_secret_1234",
                    merchantAccount: "MasterHRMS_EU",
                    clientKey: "test_client_key_001",
                    hmacKey: adyenHmacKey,
                },
            });
            const intent = await payment_orchestrator_service_1.PaymentOrchestratorService.createCheckoutIntent({
                tenantId: "tenant-wh",
                gatewayId: "adyen",
                amount: "249.50",
                currency: "EUR",
                flow: "invoice",
                referenceId: "INV-2026-0042",
                idempotencyKey: "chk-inv-0042",
            });
            (0, vitest_1.expect)(intent.amountMinor).toBe(24950);
            (0, vitest_1.expect)(intent.status).toBe("pending");
            const webhookBody = JSON.stringify({
                eventId: "evt_adyen_99001",
                event: "AUTHORISATION",
                providerOrderId: intent.providerOrderId,
                providerPaymentId: "psp_adyen_778899",
                referenceId: "INV-2026-0042",
            });
            // Forged signature MUST fail with HTTP 401
            await (0, vitest_1.expect)(payment_orchestrator_service_1.PaymentOrchestratorService.processInboundWebhook({
                tenantId: "tenant-wh",
                gatewayId: "adyen",
                rawBody: webhookBody,
                signature: "0".repeat(64),
            })).rejects.toMatchObject({ code: "INVALID_WEBHOOK_SIGNATURE", statusCode: 401 });
            // Valid HMAC-SHA256 signature succeeds and reconciles transaction to captured
            const validSig = (0, ssrf_guard_service_1.computeHmacSignature)(webhookBody, adyenHmacKey, "sha256");
            const firstResult = await payment_orchestrator_service_1.PaymentOrchestratorService.processInboundWebhook({
                tenantId: "tenant-wh",
                gatewayId: "adyen",
                rawBody: webhookBody,
                signature: validSig,
            });
            (0, vitest_1.expect)(firstResult.processed).toBe(true);
            (0, vitest_1.expect)(firstResult.duplicate).toBe(false);
            (0, vitest_1.expect)(firstResult.status).toBe("processed");
            (0, vitest_1.expect)(firstResult.transactionId).toBe(intent.transactionId);
            (0, vitest_1.expect)(firstResult.transactionStatus).toBe("captured");
            (0, vitest_1.expect)(firstResult.postingTarget).toEqual({
                flow: "invoice",
                referenceId: "INV-2026-0042",
                postedOnce: true,
            });
            // Replay of the EXACT same signed webhook returns already_processed without double-crediting
            const replayResult = await payment_orchestrator_service_1.PaymentOrchestratorService.processInboundWebhook({
                tenantId: "tenant-wh",
                gatewayId: "adyen",
                rawBody: webhookBody,
                signature: validSig,
            });
            (0, vitest_1.expect)(replayResult.processed).toBe(false);
            (0, vitest_1.expect)(replayResult.duplicate).toBe(true);
            (0, vitest_1.expect)(replayResult.status).toBe("already_processed");
            (0, vitest_1.expect)(replayResult.postingTarget?.postedOnce).toBe(false);
            // Verify HMAC-SHA512 gateway (CoinPayments using ipnSecret)
            const cpIpnSecret = "coinpayments_ipn_secret_987654321";
            await payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-wh",
                gatewayId: "coinpayments",
                mode: "sandbox",
                enabled: true,
                credentials: {
                    publicKey: "cp_pub_123",
                    privateKey: "cp_priv_secret_9999",
                    merchantId: "cp_merch_777",
                    ipnSecret: cpIpnSecret,
                },
            });
            const cpPayload = JSON.stringify({
                eventId: "cp_ipn_1001",
                event: "payment.completed",
                amount: "150.00",
                currency: "USD",
                flow: "subscription_plan",
                referenceId: "PLAN-ENT-01",
            });
            const cpSig = (0, ssrf_guard_service_1.computeHmacSignature)(cpPayload, cpIpnSecret, "sha512");
            const cpResult = await payment_orchestrator_service_1.PaymentOrchestratorService.processInboundWebhook({
                tenantId: "tenant-wh",
                gatewayId: "coinpayments",
                rawBody: cpPayload,
                signature: cpSig,
            });
            (0, vitest_1.expect)(cpResult.processed).toBe(true);
            (0, vitest_1.expect)(cpResult.transactionStatus).toBe("captured");
        });
    });
    // ── 6. Checkout Idempotency, Partial/Full Refunds & GCC 3-Decimal Math ───
    (0, vitest_1.describe)("Checkout Intents, Partial/Full Refunds & Transactions Ledger", () => {
        (0, vitest_1.it)("processes 3-decimal KWD checkout, idempotent replay, partial+full refunds, and Decimal.js rollups", async () => {
            const mfWebhookSecret = "myfatoorah_whsec_gcc_00112233";
            await payment_orchestrator_service_1.PaymentOrchestratorService.saveGatewayConfig({
                tenantId: "tenant-gcc",
                gatewayId: "myfatoorah",
                mode: "sandbox",
                enabled: true,
                defaultCurrency: "KWD",
                credentials: {
                    apiKey: "mf_sandbox_bearer_token_998877",
                    countryIso: "KWT",
                    webhookSecret: mfWebhookSecret,
                },
            });
            const intent = await payment_orchestrator_service_1.PaymentOrchestratorService.createCheckoutIntent({
                tenantId: "tenant-gcc",
                gatewayId: "myfatoorah",
                amount: "10.125",
                currency: "KWD",
                flow: "retainer",
                referenceId: "RET-KWT-100",
                idempotencyKey: "kwd-checkout-1",
            });
            (0, vitest_1.expect)(intent.amountMinor).toBe(10125);
            (0, vitest_1.expect)(intent.amountMajor).toBe("10.125");
            (0, vitest_1.expect)(intent.currencyDecimals).toBe(3);
            // Idempotent checkout replay returns identical transaction
            const replay = await payment_orchestrator_service_1.PaymentOrchestratorService.createCheckoutIntent({
                tenantId: "tenant-gcc",
                gatewayId: "myfatoorah",
                amount: "10.125",
                currency: "KWD",
                flow: "retainer",
                referenceId: "RET-KWT-100",
                idempotencyKey: "kwd-checkout-1",
            });
            (0, vitest_1.expect)(replay.idempotentReplay).toBe(true);
            (0, vitest_1.expect)(replay.transactionId).toBe(intent.transactionId);
            // Capture via signed webhook
            const body = JSON.stringify({
                eventId: "mf_evt_1",
                event: "payment.captured",
                providerOrderId: intent.providerOrderId,
                providerPaymentId: "mf_pay_1",
            });
            await payment_orchestrator_service_1.PaymentOrchestratorService.processInboundWebhook({
                tenantId: "tenant-gcc",
                gatewayId: "myfatoorah",
                rawBody: body,
                signature: (0, ssrf_guard_service_1.computeHmacSignature)(body, mfWebhookSecret, "sha256"),
            });
            // Partial refund: 3.125 KWD (3125 fils)
            const r1 = await payment_orchestrator_service_1.PaymentOrchestratorService.createRefund({
                tenantId: "tenant-gcc",
                transactionId: intent.transactionId,
                amount: "3.125",
                reason: "Partial service adjustment",
                idempotencyKey: "ref-kwd-1",
            });
            (0, vitest_1.expect)(r1.duplicate).toBe(false);
            (0, vitest_1.expect)(r1.refund.amountMinor).toBe(3125);
            (0, vitest_1.expect)(r1.refund.amountMajor).toBe("3.125");
            (0, vitest_1.expect)(r1.transaction.status).toBe("partially_refunded");
            (0, vitest_1.expect)(r1.transaction.refundedMajor).toBe("3.125");
            // Idempotent refund replay does not double-refund
            const r1Replay = await payment_orchestrator_service_1.PaymentOrchestratorService.createRefund({
                tenantId: "tenant-gcc",
                transactionId: intent.transactionId,
                amount: "3.125",
                idempotencyKey: "ref-kwd-1",
            });
            (0, vitest_1.expect)(r1Replay.duplicate).toBe(true);
            (0, vitest_1.expect)(r1Replay.transaction.refundedMinor).toBe(3125);
            // Over-refund attempt rejected (only 7.000 KWD remaining)
            await (0, vitest_1.expect)(payment_orchestrator_service_1.PaymentOrchestratorService.createRefund({
                tenantId: "tenant-gcc",
                transactionId: intent.transactionId,
                amount: "7.001",
                idempotencyKey: "ref-kwd-over",
            })).rejects.toMatchObject({ code: "REFUND_EXCEEDS_CAPTURED_AMOUNT", statusCode: 400 });
            // Remaining full refund (omitting amount refunds remaining 7.000 KWD)
            const r2 = await payment_orchestrator_service_1.PaymentOrchestratorService.createRefund({
                tenantId: "tenant-gcc",
                transactionId: intent.transactionId,
                idempotencyKey: "ref-kwd-2",
            });
            (0, vitest_1.expect)(r2.refund.amountMinor).toBe(7000);
            (0, vitest_1.expect)(r2.refund.amountMajor).toBe("7.000");
            (0, vitest_1.expect)(r2.transaction.status).toBe("refunded");
            (0, vitest_1.expect)(r2.transaction.refundedMajor).toBe("10.125");
            const listing = await payment_orchestrator_service_1.PaymentOrchestratorService.listTransactions("tenant-gcc");
            (0, vitest_1.expect)(listing.summary.totalCount).toBe(1);
            (0, vitest_1.expect)(listing.summary.refundedCount).toBe(1);
            (0, vitest_1.expect)(listing.summary.totalsByCurrency.KWD).toEqual({
                capturedMajor: "10.125",
                refundedMajor: "10.125",
                count: 1,
            });
        });
    });
    // ── 7. Express HTTP Routes & Razorpay Legacy Preservation ────────────────
    (0, vitest_1.describe)("Express /api/payments/orchestrator/* Routes & Legacy /razorpay/* Compatibility", () => {
        (0, vitest_1.it)("preserves all 6 legacy /razorpay/* routes on paymentsRouter", () => {
            const routePaths = payments_routes_1.paymentsRouter.stack
                .filter((layer) => layer.route)
                .map((layer) => {
                const methods = Object.keys(layer.route.methods).map((m) => m.toUpperCase());
                return `${methods.join(",")} ${layer.route.path}`;
            });
            (0, vitest_1.expect)(routePaths).toContain("GET /razorpay/config");
            (0, vitest_1.expect)(routePaths).toContain("POST /razorpay/config");
            (0, vitest_1.expect)(routePaths).toContain("POST /razorpay/create-order");
            (0, vitest_1.expect)(routePaths).toContain("POST /razorpay/verify");
            (0, vitest_1.expect)(routePaths).toContain("POST /razorpay/test-payment");
            (0, vitest_1.expect)(routePaths).toContain("GET /razorpay/transactions");
            (0, vitest_1.expect)(routePaths).toContain("GET /orchestrator/gateways");
            (0, vitest_1.expect)(routePaths).toContain("PUT /orchestrator/config/:gatewayId");
            (0, vitest_1.expect)(routePaths).toContain("POST /orchestrator/checkout");
            (0, vitest_1.expect)(routePaths).toContain("POST /orchestrator/webhook/:gatewayId");
            (0, vitest_1.expect)(routePaths).toContain("POST /orchestrator/refunds");
            (0, vitest_1.expect)(routePaths).toContain("GET /orchestrator/transactions");
        });
        (0, vitest_1.it)("enforces RBAC, SSRF blocking, masked GET, checkout math, HTTP 401 forged webhooks, and replay dedup over HTTP", async () => {
            // Non-admin user cannot PUT /orchestrator/config/:gatewayId
            const employeeApp = buildTestExpressApp({
                userId: "emp-1",
                tenantId: "tenant-http",
                roles: ["employee"],
            });
            const forbiddenRes = await invokeApp(employeeApp, "PUT", "/api/payments/orchestrator/config/payfast", {
                mode: "sandbox",
                enabled: true,
                credentials: {
                    merchantId: "10000100",
                    merchantKey: "46f0cd694581a",
                    passphrase: "secret_passphrase_1234",
                    webhookSecret: "whsec_payfast_12345678",
                },
            });
            (0, vitest_1.expect)(forbiddenRes.status).toBe(403);
            (0, vitest_1.expect)(forbiddenRes.json.code).toBe("PAYMENT_ADMIN_REQUIRED");
            // Admin user configures PayFort (with accessCode + shaResponsePhrase) and tests SSRF on BTCPay
            const adminApp = buildTestExpressApp({
                userId: "admin-1",
                tenantId: "tenant-http",
                roles: ["tenant_admin"],
            });
            // SSRF rejected with HTTP 400 on BTCPay IMDS URL
            const ssrfRes = await invokeApp(adminApp, "PUT", "/api/payments/orchestrator/config/btcpay", {
                mode: "sandbox",
                enabled: true,
                credentials: {
                    storeId: "st_1",
                    apiKey: "btcpay_key_12345678",
                    customBaseUrl: "https://169.254.169.254/latest/meta-data/",
                    webhookSecret: "whsec_btcpay_12345678",
                },
            });
            (0, vitest_1.expect)(ssrfRes.status).toBe(400);
            (0, vitest_1.expect)(ssrfRes.json.code).toBe("PRIVATE_IP_BLOCKED");
            // Save PayFort config securely
            const payfortShaResponse = "payfort_sha_response_secret_99001122";
            const saveRes = await invokeApp(adminApp, "PUT", "/api/payments/orchestrator/config/payfort", {
                mode: "sandbox",
                enabled: true,
                defaultCurrency: "KWD",
                credentials: {
                    merchantIdentifier: "PF_MERCH_01",
                    accessCode: "PF_ACCESS_01",
                    shaRequestPhrase: "payfort_sha_request_secret_88776655",
                    shaResponsePhrase: payfortShaResponse,
                },
            });
            (0, vitest_1.expect)(saveRes.status).toBe(200);
            (0, vitest_1.expect)(saveRes.json.config.configured).toBe(true);
            (0, vitest_1.expect)(saveRes.text).not.toContain(payfortShaResponse);
            (0, vitest_1.expect)(saveRes.text).not.toContain("payfort_sha_request_secret_88776655");
            // GET /orchestrator/gateways returns all 60, filterable by ?region= and ?currency=
            const allRes = await invokeApp(adminApp, "GET", "/api/payments/orchestrator/gateways");
            (0, vitest_1.expect)(allRes.status).toBe(200);
            (0, vitest_1.expect)(allRes.json.total).toBe(60);
            (0, vitest_1.expect)(allRes.json.catalogTotal).toBe(60);
            (0, vitest_1.expect)(allRes.text).not.toContain(payfortShaResponse);
            const gccRes = await invokeApp(adminApp, "GET", "/api/payments/orchestrator/gateways?region=mena_gcc&currency=KWD");
            (0, vitest_1.expect)(gccRes.status).toBe(200);
            (0, vitest_1.expect)(gccRes.json.gateways.some((g) => g.id === "payfort")).toBe(true);
            (0, vitest_1.expect)(gccRes.json.gateways.every((g) => g.region === "mena_gcc")).toBe(true);
            // POST /orchestrator/checkout with 3-decimal KWD
            const checkoutRes = await invokeApp(adminApp, "POST", "/api/payments/orchestrator/checkout", {
                gatewayId: "payfort",
                amount: "55.250",
                currency: "KWD",
                flow: "booking",
                referenceId: "BK-GCC-99",
                idempotencyKey: "http-chk-1",
            });
            (0, vitest_1.expect)(checkoutRes.status).toBe(201);
            (0, vitest_1.expect)(checkoutRes.json.intent.amountMinor).toBe(55250);
            (0, vitest_1.expect)(checkoutRes.json.intent.amountMajor).toBe("55.250");
            // Unauthenticated external webhook app (NO req.user!) calling POST /orchestrator/webhook/payfort
            const publicWebhookApp = buildTestExpressApp();
            const rawWebhookPayload = JSON.stringify({
                eventId: "pf_evt_http_01",
                event: "payment.captured",
                providerOrderId: checkoutRes.json.intent.providerOrderId,
                providerPaymentId: "pf_pay_01",
            });
            // Forged signature -> HTTP 401
            const forgedWhRes = await invokeApp(publicWebhookApp, "POST", "/api/payments/orchestrator/webhook/payfort?tenantId=tenant-http", rawWebhookPayload, { "x-payfort-signature": "a".repeat(64) });
            (0, vitest_1.expect)(forgedWhRes.status).toBe(401);
            (0, vitest_1.expect)(forgedWhRes.json.code).toBe("INVALID_WEBHOOK_SIGNATURE");
            // Valid HMAC signature -> HTTP 200 processed
            const validWhSig = (0, ssrf_guard_service_1.computeHmacSignature)(rawWebhookPayload, payfortShaResponse, "sha256");
            const okWhRes = await invokeApp(publicWebhookApp, "POST", "/api/payments/orchestrator/webhook/payfort?tenantId=tenant-http", rawWebhookPayload, { "x-payfort-signature": validWhSig });
            (0, vitest_1.expect)(okWhRes.status).toBe(200);
            (0, vitest_1.expect)(okWhRes.json.status).toBe("processed");
            (0, vitest_1.expect)(okWhRes.json.duplicate).toBe(false);
            (0, vitest_1.expect)(okWhRes.json.transactionStatus).toBe("captured");
            // Replay -> HTTP 200 already_processed
            const dupWhRes = await invokeApp(publicWebhookApp, "POST", "/api/payments/orchestrator/webhook/payfort?tenantId=tenant-http", rawWebhookPayload, { "x-payfort-signature": validWhSig });
            (0, vitest_1.expect)(dupWhRes.status).toBe(200);
            (0, vitest_1.expect)(dupWhRes.json.status).toBe("already_processed");
            (0, vitest_1.expect)(dupWhRes.json.duplicate).toBe(true);
            // Refund + Transactions endpoints
            const refundRes = await invokeApp(adminApp, "POST", "/api/payments/orchestrator/refunds", {
                transactionId: checkoutRes.json.intent.transactionId,
                amount: "15.250",
                reason: "Partial room credit",
                idempotencyKey: "http-ref-1",
            });
            (0, vitest_1.expect)(refundRes.status).toBe(201);
            (0, vitest_1.expect)(refundRes.json.refund.amountMinor).toBe(15250);
            (0, vitest_1.expect)(refundRes.json.transaction.status).toBe("partially_refunded");
            const txListRes = await invokeApp(adminApp, "GET", "/api/payments/orchestrator/transactions?gatewayId=payfort");
            (0, vitest_1.expect)(txListRes.status).toBe(200);
            (0, vitest_1.expect)(txListRes.json.transactions).toHaveLength(1);
            (0, vitest_1.expect)(txListRes.json.summary.totalsByCurrency.KWD.capturedMajor).toBe("55.250");
            (0, vitest_1.expect)(txListRes.json.summary.totalsByCurrency.KWD.refundedMajor).toBe("15.250");
        });
    });
});
