"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.billingRouter = void 0;
exports.isBillingAdminUser = isBillingAdminUser;
exports.resolveAndValidateChangePlanDuration = resolveAndValidateChangePlanDuration;
exports.handleRazorpayWebhook = handleRazorpayWebhook;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const pagination_1 = require("../lib/pagination");
const socket_1 = require("../socket");
const billing_duration_service_1 = require("../services/billing-duration.service");
const coupon_service_1 = require("../services/coupon.service");
const workspace_host_1 = require("../lib/workspace-host");
const invoice_engine_service_1 = require("../services/invoice-engine.service");
const invoice_pdf_service_1 = require("../services/invoice-pdf.service");
const email_1 = require("../lib/email");
const whatsapp_template_service_1 = require("../services/whatsapp-template.service");
const gateway_verification_service_1 = require("../services/gateway-verification.service");
const branding_resolver_service_1 = require("../services/branding/branding-resolver.service");
const settings_service_1 = require("../services/settings/settings.service");
const tenant_lifecycle_sync_service_1 = require("../services/tenant-lifecycle-sync.service");
const audit_service_1 = require("../services/audit.service");
const tenant_sequence_service_1 = require("../services/tenant-sequence.service");
const subscription_1 = require("../middleware/subscription");
exports.billingRouter = (0, express_1.Router)();
// M-P1-05: SaaS billing & plan changes strictly restricted to Workspace/Tenant/Super Admins
// (explicitly excluding hr_admin / hr_manager).
const BILLING_ADMIN_ROLES = new Set([
    "super_admin",
    "tenant_admin",
    "workspace_admin",
    "organization_admin",
    "company_admin",
    "admin",
    "owner",
]);
const BILLING_ADMIN_WS_NAMES = new Set([
    "workspace admin",
    "tenant admin",
    "organization admin",
    "company admin",
    "administrator",
    "super admin",
    "owner",
    "admin",
]);
function isBillingAdminUser(req) {
    const user = req.user;
    if (!user)
        return false;
    const roles = (user.roles || []).map((r) => String(r).toLowerCase().trim());
    const singleRole = String(user.role || "").toLowerCase().trim();
    if (singleRole)
        roles.push(singleRole);
    if (roles.some((r) => BILLING_ADMIN_ROLES.has(r)))
        return true;
    const wsRole = String(user.workspaceRole || "").toLowerCase().trim();
    if (wsRole && BILLING_ADMIN_WS_NAMES.has(wsRole))
        return true;
    const perms = (user.permissions || []).map((p) => String(p).toLowerCase().trim());
    if (perms.includes("*") || perms.includes("billing.manage") || perms.includes("tenant.billing.manage")) {
        return true;
    }
    return false;
}
function requireBillingAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    if (!isBillingAdminUser(req)) {
        return res.status(403).json({
            error: "Forbidden: Only tenant or workspace administrators can access billing and subscriptions.",
            code: "BILLING_ADMIN_REQUIRED",
        });
    }
    return next();
}
const ALLOWED_BILLING_DURATION_INPUTS = new Set(["1_month", "1_year", "monthly", "annual", "yearly"]);
/**
 * M-P0-18: Resolves & validates billing duration from BOTH `duration` ("1_month" | "1_year")
 * and `billingCycle` ("monthly" | "annual"), rejecting invalid or conflicting values explicitly.
 */
function resolveAndValidateChangePlanDuration(body) {
    const hasDuration = body?.duration !== undefined && body?.duration !== null && String(body.duration).trim() !== "";
    const hasBillingCycle = body?.billingCycle !== undefined && body?.billingCycle !== null && String(body.billingCycle).trim() !== "";
    if (!hasDuration && !hasBillingCycle) {
        return { ok: true, durationKey: "1_month" };
    }
    let normalizedDuration = null;
    if (hasDuration) {
        const raw = String(body.duration).toLowerCase().trim().replace(/-/g, "_").replace(/\s+/g, "_");
        if (!ALLOWED_BILLING_DURATION_INPUTS.has(raw)) {
            return {
                ok: false,
                error: "Invalid billing duration. Allowed values: '1_month', '1_year' (or billingCycle: 'monthly', 'annual').",
                code: "INVALID_BILLING_DURATION",
            };
        }
        normalizedDuration = (0, billing_duration_service_1.normalizeBillingDuration)(raw);
    }
    let normalizedCycle = null;
    if (hasBillingCycle) {
        const raw = String(body.billingCycle).toLowerCase().trim().replace(/-/g, "_").replace(/\s+/g, "_");
        if (!ALLOWED_BILLING_DURATION_INPUTS.has(raw)) {
            return {
                ok: false,
                error: "Invalid billingCycle. Allowed values: 'monthly', 'annual' (or duration: '1_month', '1_year').",
                code: "INVALID_BILLING_CYCLE",
            };
        }
        normalizedCycle = (0, billing_duration_service_1.normalizeBillingDuration)(raw);
    }
    if (normalizedDuration && normalizedCycle && normalizedDuration !== normalizedCycle) {
        return {
            ok: false,
            error: "Conflicting duration and billingCycle parameters provided.",
            code: "CONFLICTING_BILLING_CYCLE",
        };
    }
    return { ok: true, durationKey: (normalizedDuration || normalizedCycle || "1_month") };
}
async function resolveWorkspaceBillingContext(tenantId) {
    const scope = tenantId ? "TENANT" : "PLATFORM";
    const [branding, paymentsGroup] = await Promise.all([
        (0, branding_resolver_service_1.resolveBranding)({ scope, tenantId: tenantId || null }).catch(() => null),
        settings_service_1.SettingsService.getGroup(scope, tenantId || null, "payments").catch(() => null),
    ]);
    const pv = paymentsGroup?.values || {};
    const ps = paymentsGroup?.sources || {};
    const workspaceCurrency = branding?.locale?.defaultCurrency || "INR";
    const currency = (ps["payments.currency"] === "TENANT" || ps["payments.currency"] === "PLATFORM") && pv["payments.currency"]
        ? String(pv["payments.currency"]).toUpperCase()
        : workspaceCurrency.toUpperCase();
    const currencySymbol = branding?.locale?.currencySymbol || (currency === "USD" ? "$" : currency === "EUR" ? "€" : "₹");
    const rawKeyId = pv["payments.razorpay_key_id"] ||
        process.env.RAZORPAY_KEY_ID ||
        "rzp_test_MasterHRMSKey";
    const isNonProd = process.env.NODE_ENV !== "production";
    const keyId = isNonProd && String(rawKeyId).startsWith("rzp_live_") ? "rzp_test_MasterHRMSKey" : rawKeyId;
    const appName = branding?.appName || "Master HRMS & ERP";
    return { currency, currencySymbol, keyId, appName };
}
// ---------------------------------------------------------------------------
// 0.0 GET /api/billing/durations - Authoritative billing durations source of truth
// ---------------------------------------------------------------------------
exports.billingRouter.get("/durations", (_req, res) => {
    return res.json({
        activeDurations: billing_duration_service_1.ACTIVE_BILLING_DURATIONS,
        historicalDurations: billing_duration_service_1.HISTORICAL_BILLING_DURATIONS,
        defaultDuration: "1_month",
    });
});
// ---------------------------------------------------------------------------
// 0. GET /api/billing/public-plans - Public dynamic plans for /pricing CMS
// ---------------------------------------------------------------------------
exports.billingRouter.get("/public-plans", async (_req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const [settingsPage, platformBilling] = await Promise.all([
            db.cmsPage.findUnique({ where: { slug: "system-platform-settings" } }),
            resolveWorkspaceBillingContext(null),
        ]);
        const settingsContent = settingsPage?.content || {};
        const companyDetails = {
            companyName: platformBilling.appName || settingsContent.platformName || settingsContent.companyName || "Master ERP & HRMS",
            supportEmail: settingsContent.supportEmail || settingsContent.contactEmail || `support@${(0, workspace_host_1.getBaseDomain)()}`,
            contactNumber: settingsContent.contactNumber || settingsContent.contactPhone || "+91 98765 43210",
            companyAddress: settingsContent.companyAddress || settingsContent.address || "DLF Cyber City, Gurugram, India",
            taxGstNumber: settingsContent.taxGstNumber || settingsContent.gstNumber || null,
            currency: platformBilling.currency || settingsContent.defaultCurrency || "INR",
            currencySymbol: platformBilling.currencySymbol || settingsContent.currencySymbol || "₹",
        };
        // @bounded-exception: internal-get-helper — Helper-scoped subscriptionPlan query in GET /public-plans without direct request pagination scope
        const plans = await db.subscriptionPlan.findMany({
            where: {
                status: "active",
                isPublic: true,
            },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        });
        const formatted = plans.map((p) => {
            const p1m = (0, billing_duration_service_1.calculatePlanPricing)(p, "1_month", p.billableUsers || 1);
            const p1y = (0, billing_duration_service_1.calculatePlanPricing)(p, "1_year", p.billableUsers || 1);
            const combinedLimit = p.maxUsers ?? p.maxEmployees ?? null;
            return {
                id: p.id,
                name: p.name,
                description: p.description,
                planType: p.planType || "standard",
                pricingModel: p.pricingModel || "fixed",
                pricePerUser: p.pricePerUser ? Number(p.pricePerUser) : null,
                pricePerUserOriginal: p.pricePerUserOriginal ? Number(p.pricePerUserOriginal) : null,
                billableUsers: p.billableUsers || 1,
                minUsers: 1,
                maxUsers: 99999,
                isPopular: p.isPopular,
                isTrial: p.isTrial,
                trialDays: p.isTrial ? 3 : (p.trialDays || 3),
                combinedUserLimit: combinedLimit,
                features: p.features || [],
                pricing: {
                    "1_month": {
                        price: p1m.sellingPrice,
                        originalPrice: p1m.originalPrice,
                        discountAmount: p1m.discountAmount,
                        discountPercent: p1m.discountPercentage,
                        hasDiscount: p1m.hasDiscount,
                        monthlyEquivalent: p1m.sellingPrice,
                    },
                    "1_year": {
                        price: p1y.sellingPrice,
                        originalPrice: p1y.originalPrice,
                        discountAmount: p1y.discountAmount,
                        discountPercent: p1y.discountPercentage,
                        hasDiscount: p1y.hasDiscount,
                        monthlyEquivalent: Math.round((p1y.sellingPrice / 12) * 100) / 100,
                    },
                },
            };
        });
        return res.json({
            currency: companyDetails.currency,
            currencySymbol: companyDetails.currencySymbol,
            companyDetails,
            plans: formatted,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch public plans" });
    }
});
// ---------------------------------------------------------------------------
// 0.05 POST /api/billing/calculate - Dynamic pricing calculation
// ---------------------------------------------------------------------------
exports.billingRouter.post("/calculate", async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const { planId, duration = "1_month", userCount, couponCode, tenantId } = req.body;
        if (!planId)
            return res.status(400).json({ error: "planId is required." });
        const plan = await db.subscriptionPlan.findUnique({ where: { id: planId } });
        if (!plan)
            return res.status(404).json({ error: "Subscription plan not found." });
        const pricing = (0, billing_duration_service_1.calculatePlanPricing)(plan, duration, userCount);
        let discountAmount = 0;
        let finalAmount = pricing.sellingPrice;
        let couponResult = null;
        if (couponCode && typeof couponCode === "string" && couponCode.trim()) {
            couponResult = await (0, coupon_service_1.validateCoupon)({
                code: couponCode.trim(),
                tenantId: tenantId || req.user?.tenantId,
                planId: plan.id,
                duration: pricing.durationKey,
                purchaseAmount: pricing.sellingPrice,
            });
            if (couponResult.valid) {
                discountAmount = couponResult.discountAmount;
                finalAmount = couponResult.finalAmount;
            }
        }
        return res.json({
            ...pricing,
            couponDiscount: discountAmount,
            finalAmount,
            finalAmountInPaise: Math.round(finalAmount * 100),
            coupon: couponResult,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Pricing calculation failed" });
    }
});
// ---------------------------------------------------------------------------
// 0.1 POST /api/billing/validate-coupon - Validate promo coupon
// ---------------------------------------------------------------------------
exports.billingRouter.post("/validate-coupon", async (req, res) => {
    try {
        const { code, planId, duration, amount, tenantId } = req.body;
        const result = await (0, coupon_service_1.validateCoupon)({
            code,
            tenantId: tenantId || req.user?.tenantId,
            planId,
            duration,
            purchaseAmount: Number(amount) || 0,
        });
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Coupon validation failed" });
    }
});
// ---------------------------------------------------------------------------
// 1. GET /api/billing/plans - List subscription plans with current tenant status
// ---------------------------------------------------------------------------
exports.billingRouter.get("/plans", auth_1.requireAuth, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const [plans, subscription] = await Promise.all([
            db.subscriptionPlan.findMany({
                where: { status: "active" },
                orderBy: [{ sortOrder: "asc" }, { priceMonthly: "asc" }],
                take: (0, pagination_1.resolveSafeTake)(req),
                skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
            }),
            tenantId
                ? db.tenantSubscription.findFirst({
                    where: { tenantId },
                    include: { plan: true },
                })
                : null,
        ]);
        let trialDaysRemaining = null;
        if (subscription?.trialEndsAt) {
            trialDaysRemaining = (0, billing_duration_service_1.calculateRemainingDays)(subscription.trialEndsAt);
        }
        const plansWithDurations = plans.map((p) => {
            const p1m = (0, billing_duration_service_1.resolvePlanPriceForDuration)(p, "1_month");
            const p3m = (0, billing_duration_service_1.resolvePlanPriceForDuration)(p, "3_months");
            const p6m = (0, billing_duration_service_1.resolvePlanPriceForDuration)(p, "6_months");
            const p1y = (0, billing_duration_service_1.resolvePlanPriceForDuration)(p, "1_year");
            return {
                ...p,
                pricing: {
                    "1_month": p1m,
                    "3_months": p3m,
                    "6_months": p6m,
                    "1_year": p1y,
                },
            };
        });
        return res.json({
            plans: plansWithDurations,
            subscription: subscription
                ? {
                    id: subscription.id,
                    planId: subscription.planId,
                    planName: subscription.plan?.name || "Trial / Custom",
                    priceMonthly: Number(subscription.plan?.priceMonthly || 0),
                    priceAnnual: Number(subscription.plan?.priceAnnual || 0),
                    status: subscription.status,
                    billingCycle: subscription.billingCycle,
                    billingInterval: subscription.billingInterval,
                    billingIntervalCount: subscription.billingIntervalCount,
                    billingStartedAt: subscription.billingStartedAt,
                    currentPeriodStart: subscription.currentPeriodStart,
                    currentPeriodEnd: subscription.currentPeriodEnd,
                    scheduledPlanId: subscription.scheduledPlanId || null,
                    scheduledAt: subscription.scheduledAt || null,
                    scheduledEffectiveDate: subscription.scheduledEffectiveDate || null,
                    cancelledAt: subscription.cancelledAt || null,
                    maxEmployees: subscription.maxEmployees ?? subscription.plan?.maxEmployees,
                    maxUsers: subscription.maxUsers ?? subscription.plan?.maxUsers,
                    trialStartedAt: subscription.trialStartedAt,
                    trialEndsAt: subscription.trialEndsAt,
                    trialDaysRemaining,
                    expiresAt: subscription.expiresAt,
                    remainingDays: (0, billing_duration_service_1.calculateRemainingDays)(subscription.expiresAt),
                }
                : null,
        });
    }
    catch (err) {
        console.error("[GET /api/billing/plans] error:", err);
        return res.status(500).json({ error: err.message || "Failed to load billing plans." });
    }
});
// ---------------------------------------------------------------------------
// 2. GET /api/billing/preview - Preview for plan change / checkout
// ---------------------------------------------------------------------------
exports.billingRouter.get("/preview", auth_1.requireAuth, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const planId = String(req.query.planId || "");
        const duration = (0, billing_duration_service_1.normalizeBillingDuration)(String(req.query.duration || req.query.billingCycle || "1_month"));
        const couponCode = req.query.couponCode ? String(req.query.couponCode).trim() : null;
        if (!planId) {
            return res.status(400).json({ error: "planId query parameter is required." });
        }
        const [targetPlan, currentSub] = await Promise.all([
            db.subscriptionPlan.findUnique({ where: { id: planId } }),
            db.tenantSubscription.findFirst({
                where: { tenantId },
                include: { plan: true },
            }),
        ]);
        if (!targetPlan) {
            return res.status(404).json({ error: "Selected plan does not exist." });
        }
        const priceResolution = (0, billing_duration_service_1.resolvePlanPriceForDuration)(targetPlan, duration);
        const subtotal = priceResolution.price;
        let discountAmount = 0;
        let finalAmount = subtotal;
        let couponInfo = null;
        if (couponCode) {
            const cRes = await (0, coupon_service_1.validateCoupon)({
                code: couponCode,
                tenantId,
                planId,
                duration,
                purchaseAmount: subtotal,
            });
            if (cRes.valid) {
                discountAmount = cRes.discountAmount;
                finalAmount = cRes.finalAmount;
                couponInfo = {
                    code: cRes.coupon.code,
                    discountType: cRes.coupon.discountType,
                    discountValue: Number(cRes.coupon.discountValue),
                };
            }
        }
        const now = new Date();
        const period = (0, billing_duration_service_1.calculateSubscriptionPeriod)(now, duration, currentSub?.expiresAt);
        return res.json({
            currentPlan: currentSub?.plan
                ? {
                    id: currentSub.plan.id,
                    name: currentSub.plan.name,
                    expiresAt: currentSub.expiresAt,
                }
                : null,
            targetPlan: {
                id: targetPlan.id,
                name: targetPlan.name,
                duration,
                durationLabel: priceResolution.durationKey,
                price: subtotal,
                monthlyEquivalent: priceResolution.monthlyEquivalent,
            },
            periodStart: period.periodStart.toISOString(),
            periodEnd: period.periodEnd.toISOString(),
            subtotal,
            discountAmount,
            amountDueToday: finalAmount,
            coupon: couponInfo,
            currency: (await resolveWorkspaceBillingContext(tenantId)).currency,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to calculate plan preview." });
    }
});
// ---------------------------------------------------------------------------
// 3. POST /api/billing/change-plan - Create BillingInvoice & Prepare Checkout
// ---------------------------------------------------------------------------
exports.billingRouter.post("/change-plan", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const userRoles = req.user?.roles || [];
        if (req.body.tenantId && req.body.tenantId !== tenantId && !userRoles.includes("super_admin")) {
            return res.status(403).json({ error: "Unauthorized: Cannot purchase or modify subscriptions for another tenant." });
        }
        const { planId, duration, billingCycle, couponCode, paymentMethod = "razorpay", userCount } = req.body || {};
        if (!planId)
            return res.status(400).json({ error: "planId is required." });
        const durationResolution = resolveAndValidateChangePlanDuration({ duration, billingCycle });
        if (!durationResolution.ok || !durationResolution.durationKey) {
            return res.status(400).json({ error: durationResolution.error, code: durationResolution.code });
        }
        const [plan, sub] = await Promise.all([
            db.subscriptionPlan.findUnique({ where: { id: planId } }),
            db.tenantSubscription.findFirst({ where: { tenantId } }),
        ]);
        if (!plan)
            return res.status(404).json({ error: "Plan not found." });
        const durationKey = durationResolution.durationKey;
        const pricing = (0, billing_duration_service_1.calculatePlanPricing)(plan, durationKey, userCount);
        const subtotal = pricing.sellingPrice;
        let discountAmount = 0;
        let finalAmount = subtotal;
        let validatedCouponId = null;
        if (couponCode && typeof couponCode === "string" && couponCode.trim()) {
            const cRes = await (0, coupon_service_1.validateCoupon)({
                code: couponCode.trim(),
                tenantId,
                planId: plan.id,
                duration: durationKey,
                purchaseAmount: subtotal,
            });
            if (!cRes.valid) {
                return res.status(400).json({ error: cRes.error || "Invalid coupon code." });
            }
            discountAmount = cRes.discountAmount;
            finalAmount = cRes.finalAmount;
            validatedCouponId = cRes.coupon.id;
        }
        const now = new Date();
        const period = (0, billing_duration_service_1.calculateSubscriptionPeriod)(now, durationKey, sub?.expiresAt);
        // Ensure subscription row exists
        let subscriptionId = sub?.id;
        if (!subscriptionId) {
            const newSub = await db.tenantSubscription.create({
                data: {
                    tenantId,
                    planId: plan.id,
                    status: "trialing",
                    billingCycle: durationKey === "1_year" ? "annual" : "monthly",
                    billingInterval: durationKey,
                    billingIntervalCount: durationKey === "1_year" ? 12 : durationKey === "6_months" ? 6 : durationKey === "3_months" ? 3 : 1,
                },
            });
            subscriptionId = newSub.id;
        }
        // CHK-06.07: Atomic PostgreSQL sequence eliminates duplicate SUB-INV numbers under concurrency
        const invoiceNo = await tenant_sequence_service_1.TenantSequenceService.nextFormattedCode(tenantId, "SUB-INV", 4);
        (0, subscription_1.invalidateSubscriptionCache)(tenantId);
        const billingCtx = await resolveWorkspaceBillingContext(tenantId);
        const invoice = await db.billingInvoice.create({
            data: {
                tenantId,
                subscriptionId,
                invoiceNo,
                amount: finalAmount,
                currency: billingCtx.currency,
                status: finalAmount === 0 ? "paid" : "open",
                pricingModel: plan.pricingModel || "fixed",
                pricePerUser: plan.pricePerUser ? Number(plan.pricePerUser) : null,
                billableUsers: pricing.userCount || null,
                planId: plan.id,
                billingCycle: durationKey === "1_year" ? "annual" : "monthly",
                paymentMethod,
                couponCode: couponCode ? String(couponCode).trim().toUpperCase() : null,
                discountAmount,
                subtotalAmount: subtotal,
                periodStart: period.periodStart,
                periodEnd: period.periodEnd,
                paidAt: finalAmount === 0 ? now : null,
            },
        });
        if (finalAmount === 0) {
            // 100% discount or free plan: Activate immediately
            await db.tenantSubscription.update({
                where: { id: subscriptionId },
                data: {
                    planId: plan.id,
                    status: "active",
                    planType: plan.planType || "standard",
                    pricingModel: plan.pricingModel || "fixed",
                    pricePerUser: plan.pricePerUser ? Number(plan.pricePerUser) : null,
                    billableUsers: pricing.userCount || null,
                    calculatedTotal: finalAmount,
                    billingCycle: durationKey === "1_year" ? "annual" : "monthly",
                    billingInterval: durationKey,
                    billingStartedAt: sub?.billingStartedAt || period.periodStart,
                    currentPeriodStart: period.periodStart,
                    currentPeriodEnd: period.periodEnd,
                    expiresAt: period.periodEnd,
                    renewedAt: now,
                    maxEmployees: plan.maxEmployees,
                    maxUsers: pricing.userCount || plan.maxUsers,
                    storageLimitGb: plan.storageLimitGb,
                },
            });
            if (validatedCouponId) {
                await (0, coupon_service_1.recordCouponRedemption)({
                    couponId: validatedCouponId,
                    tenantId,
                    invoiceId: invoice.id,
                    discountApplied: discountAmount,
                });
            }
            await (0, tenant_lifecycle_sync_service_1.syncTenantEntitlementsAndRoles)(tenantId, {
                planId: plan.id,
                syncRoles: true,
                replacePlanModuleStates: true,
            });
            await (0, tenant_lifecycle_sync_service_1.invalidateTenantCaches)(tenantId);
            (0, socket_1.broadcastToTenant)(tenantId, "subscription:activated", {
                invoiceId: invoice.id,
                planId: plan.id,
                status: "active",
            });
        }
        return res.status(201).json({
            invoice,
            requiresPayment: finalAmount > 0,
            amount: finalAmount,
            subtotal,
            discountAmount,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to initiate plan change." });
    }
});
// ---------------------------------------------------------------------------
// 3.1 POST /api/billing/trial-activate - Activate trial plan for tenant
// ---------------------------------------------------------------------------
exports.billingRouter.post("/trial-activate", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const userRoles = req.user?.roles || [];
        if (req.body.tenantId && req.body.tenantId !== tenantId && !userRoles.includes("super_admin")) {
            return res.status(403).json({ error: "Unauthorized: Cannot activate trials for another tenant." });
        }
        const { planId } = req.body;
        const targetPlan = await db.subscriptionPlan.findFirst({
            where: planId ? { id: planId } : { isTrial: true, status: "active" },
        });
        if (!targetPlan) {
            return res.status(404).json({ error: "Trial plan not found or not currently configured." });
        }
        const currentSub = await db.tenantSubscription.findUnique({
            where: { tenantId },
        });
        // Guard: Has tenant already consumed trial?
        if (currentSub?.trialStartedAt) {
            return res.status(400).json({
                error: "Your workspace has already utilized a trial subscription and is not eligible for another trial.",
            });
        }
        const now = new Date();
        const trialDays = targetPlan.trialDays || 3;
        const trialEndsAt = (0, billing_duration_service_1.calculateTrialEndDate)(now, trialDays);
        const updated = await db.tenantSubscription.upsert({
            where: { tenantId },
            create: {
                tenantId,
                planId: targetPlan.id,
                status: "trialing",
                billingCycle: "monthly",
                billingStartedAt: now,
                currentPeriodStart: now,
                currentPeriodEnd: trialEndsAt,
                trialStartedAt: now,
                trialEndsAt,
                expiresAt: trialEndsAt,
                maxEmployees: targetPlan.maxEmployees,
                maxUsers: targetPlan.maxUsers,
                storageLimitGb: targetPlan.storageLimitGb,
            },
            update: {
                planId: targetPlan.id,
                status: "trialing",
                billingStartedAt: now,
                currentPeriodStart: now,
                currentPeriodEnd: trialEndsAt,
                trialStartedAt: now,
                trialEndsAt,
                expiresAt: trialEndsAt,
                maxEmployees: targetPlan.maxEmployees,
                maxUsers: targetPlan.maxUsers,
                storageLimitGb: targetPlan.storageLimitGb,
            },
        });
        (0, socket_1.broadcastToTenant)(tenantId, "subscription:activated", {
            status: "trialing",
            planId: targetPlan.id,
            trialEndsAt: trialEndsAt.toISOString(),
        });
        return res.json({
            success: true,
            message: `Activated ${targetPlan.name} ${trialDays}-day trial successfully.`,
            subscription: updated,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to activate trial." });
    }
});
// ---------------------------------------------------------------------------
// 3.2 POST /api/billing/downgrade - Self-serve scheduled plan downgrade (M-P1-23)
// ---------------------------------------------------------------------------
exports.billingRouter.post("/downgrade", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const { planId, planSlug } = req.body || {};
        const targetLookup = String(planId || planSlug || "").trim();
        if (!targetLookup) {
            return res.status(400).json({ error: "Target planId or planSlug is required to schedule a downgrade." });
        }
        const [currentSub, targetPlan] = await Promise.all([
            db.tenantSubscription.findFirst({ where: { tenantId } }),
            db.subscriptionPlan.findFirst({
                where: {
                    OR: [{ id: targetLookup }, { name: { equals: targetLookup, mode: "insensitive" } }],
                },
                select: { id: true, name: true, status: true },
            }),
        ]);
        if (!currentSub) {
            return res.status(404).json({ error: "No active subscription found for this workspace." });
        }
        if (!targetPlan) {
            return res.status(404).json({ error: "Target subscription plan not found." });
        }
        if (currentSub.planId && currentSub.planId === targetPlan.id) {
            return res.status(400).json({ error: "Workspace is already subscribed to this plan." });
        }
        const effectiveDate = currentSub.currentPeriodEnd || currentSub.expiresAt || new Date();
        const updated = await db.tenantSubscription.update({
            where: { id: currentSub.id },
            data: {
                scheduledPlanId: targetPlan.id,
                scheduledAt: new Date(),
                scheduledEffectiveDate: effectiveDate,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId,
            actorEmail: req.user?.email,
            action: "SUBSCRIPTION_DOWNGRADE_SCHEDULED",
            entityType: "TenantSubscription",
            entityId: updated.id,
            oldState: { planId: currentSub.planId, scheduledPlanId: currentSub.scheduledPlanId },
            newState: { scheduledPlanId: targetPlan.id, scheduledEffectiveDate: effectiveDate },
        }).catch(() => { });
        (0, tenant_lifecycle_sync_service_1.invalidateTenantCaches)(tenantId);
        (0, socket_1.broadcastToTenant)(tenantId, "subscription:downgrade_scheduled", {
            subscriptionId: updated.id,
            scheduledPlanId: targetPlan.id,
            scheduledPlanName: targetPlan.name,
            scheduledEffectiveDate: effectiveDate,
        });
        return res.json({
            success: true,
            message: `Downgrade to ${targetPlan.name} scheduled for end of current billing cycle.`,
            scheduledPlanId: targetPlan.id,
            scheduledPlanName: targetPlan.name,
            scheduledEffectiveDate: effectiveDate,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to schedule plan downgrade." });
    }
});
// ---------------------------------------------------------------------------
// 3.3 POST /api/billing/cancel - Self-serve end-of-cycle subscription cancellation (M-P1-23)
// ---------------------------------------------------------------------------
exports.billingRouter.post("/cancel", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const { reason, feedback } = req.body || {};
        const currentSub = await db.tenantSubscription.findFirst({ where: { tenantId } });
        if (!currentSub) {
            return res.status(404).json({ error: "No active subscription found for this workspace." });
        }
        const cancelledAt = new Date();
        const updated = await db.tenantSubscription.update({
            where: { id: currentSub.id },
            data: {
                cancelledAt,
            },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId,
            actorEmail: req.user?.email,
            action: "SUBSCRIPTION_CANCELLATION_RECORDED",
            entityType: "TenantSubscription",
            entityId: updated.id,
            oldState: { status: currentSub.status, cancelledAt: currentSub.cancelledAt },
            newState: { cancelledAt, reason: reason || null, feedback: feedback || null },
        }).catch(() => { });
        (0, tenant_lifecycle_sync_service_1.invalidateTenantCaches)(tenantId);
        (0, socket_1.broadcastToTenant)(tenantId, "subscription:cancelled", {
            subscriptionId: updated.id,
            cancelledAt: cancelledAt.toISOString(),
            expiresAt: updated.currentPeriodEnd || updated.expiresAt || null,
        });
        return res.json({
            success: true,
            message: "Your subscription cancellation has been scheduled. Access remains active until the end of your current billing period.",
            cancelledAt,
            expiresAt: updated.currentPeriodEnd || updated.expiresAt || null,
            reason: reason || null,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to cancel subscription." });
    }
});
// ---------------------------------------------------------------------------
// 4. POST /api/billing/checkout - Create gateway order (Razorpay INR)
// ---------------------------------------------------------------------------
exports.billingRouter.post("/checkout", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const { invoiceId } = req.body;
        if (!invoiceId)
            return res.status(400).json({ error: "invoiceId is required." });
        const invoice = await db.billingInvoice.findFirst({
            where: { id: invoiceId, tenantId },
        });
        if (!invoice)
            return res.status(404).json({ error: "Billing invoice not found." });
        if (invoice.status === "paid") {
            return res.status(400).json({ error: "This invoice is already paid." });
        }
        const billingCtx = await resolveWorkspaceBillingContext(tenantId);
        const checkoutCurrency = (invoice.currency && invoice.currency !== "INR")
            ? invoice.currency
            : billingCtx.currency || invoice.currency || "INR";
        const orderId = `order_${crypto_1.default.randomBytes(8).toString("hex")}`;
        const amountInPaise = Math.round(Number(invoice.amount) * 100);
        await db.billingInvoice.update({
            where: { id: invoice.id },
            data: {
                gatewayOrderId: orderId,
                currency: checkoutCurrency,
                status: "open",
            },
        });
        return res.json({
            invoiceId: invoice.id,
            orderId,
            amount: Number(invoice.amount),
            amountInPaise,
            currency: checkoutCurrency,
            keyId: billingCtx.keyId,
            name: billingCtx.appName,
            description: `Subscription: ${invoice.invoiceNo}`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create checkout order." });
    }
});
// ---------------------------------------------------------------------------
// 4.1 POST /api/billing/verify - Verify payment gateway signature/capture & activate
// ---------------------------------------------------------------------------
exports.billingRouter.post("/verify", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const { razorpay_order_id = req.body.razorpayOrderId, razorpay_payment_id = req.body.razorpayPaymentId, razorpay_signature = req.body.razorpaySignature, paypal_order_id = req.body.paypalOrderId || req.body.orderId, paypal_capture_id = req.body.paypalCaptureId || req.body.captureId, payment_intent_id = req.body.paymentIntentId, provider = req.body.gateway, invoiceId = req.body.invoice_id, } = req.body;
        if (!invoiceId) {
            return res.status(400).json({ error: "Invoice ID is required for verification." });
        }
        const invoice = await db.billingInvoice.findFirst({
            where: { id: invoiceId, tenantId },
        });
        if (!invoice)
            return res.status(404).json({ error: "Billing invoice not found." });
        const providerKey = (provider || (paypal_order_id ? "paypal" : payment_intent_id ? "stripe" : "razorpay")).toLowerCase();
        let orderId = razorpay_order_id;
        let paymentId = razorpay_payment_id;
        if (providerKey === "paypal" || paypal_order_id) {
            const pOrderId = String(paypal_order_id || "");
            const result = await (0, gateway_verification_service_1.captureAndVerifyPayPalOrder)({
                orderId: pOrderId,
                expectedAmount: Number(invoice.amount),
                expectedCurrency: invoice.currency || "USD",
            });
            if (!result.verified) {
                const statusCode = result.code === "PAYMENT_VERIFICATION_UNAVAILABLE" ? 503
                    : result.code === "VERIFICATION_MISMATCH" ? 422
                        : 400;
                return res.status(statusCode).json({
                    error: result.error || "PayPal server-side verification failed.",
                    code: result.code || "PAYMENT_VERIFICATION_FAILED",
                    provider: "paypal",
                });
            }
            orderId = result.orderId || pOrderId;
            paymentId = result.paymentId || paypal_capture_id || orderId;
        }
        else if (providerKey === "stripe" || payment_intent_id) {
            const result = await (0, gateway_verification_service_1.verifyStripePayment)({
                paymentIntentId: payment_intent_id,
                sessionId: req.body.sessionId,
                expectedAmount: Number(invoice.amount),
                expectedCurrency: invoice.currency || "USD",
            });
            if (!result.verified) {
                const statusCode = result.code === "PAYMENT_VERIFICATION_UNAVAILABLE" ? 503
                    : result.code === "VERIFICATION_MISMATCH" ? 422
                        : 400;
                return res.status(statusCode).json({
                    error: result.error || "Stripe server-side verification failed.",
                    code: result.code || "PAYMENT_VERIFICATION_FAILED",
                    provider: "stripe",
                });
            }
            orderId = result.orderId || payment_intent_id;
            paymentId = result.paymentId || payment_intent_id;
        }
        else {
            // Default: Razorpay
            if (!razorpay_order_id || !razorpay_payment_id) {
                return res.status(400).json({ error: "Order ID and Payment ID are required." });
            }
            const result = await (0, gateway_verification_service_1.verifyRazorpayPayment)({
                orderId: razorpay_order_id,
                paymentId: razorpay_payment_id,
                signature: razorpay_signature,
                expectedAmountPaise: Math.round(Number(invoice.amount) * 100),
                expectedCurrency: invoice.currency || "INR",
            });
            if (!result.verified) {
                const statusCode = result.code === "PAYMENT_VERIFICATION_UNAVAILABLE" ? 503
                    : result.code === "VERIFICATION_MISMATCH" ? 422
                        : 400;
                return res.status(statusCode).json({
                    error: result.error || "Razorpay server-side verification failed.",
                    code: result.code || "PAYMENT_VERIFICATION_FAILED",
                    provider: "razorpay",
                });
            }
            // Check order ID matches invoice if invoice has gatewayOrderId
            if (invoice.gatewayOrderId && invoice.gatewayOrderId !== razorpay_order_id) {
                return res.status(422).json({
                    error: "Order ID mismatch: submitted order ID does not match invoice gateway order ID.",
                    code: "VERIFICATION_MISMATCH",
                });
            }
        }
        const now = new Date();
        // Mark invoice paid
        await db.billingInvoice.update({
            where: { id: invoice.id },
            data: {
                status: "paid",
                paidAt: now,
                paymentMethod: providerKey,
                gatewayOrderId: orderId,
                gatewayPaymentId: paymentId,
            },
        });
        // Authoritative gateway transaction persistence for cross-verification
        try {
            await db.paymentGatewayTransaction.upsert({
                where: {
                    tenantId_provider_providerOrderId: {
                        tenantId,
                        provider: providerKey,
                        providerOrderId: orderId,
                    },
                },
                create: {
                    tenantId,
                    provider: providerKey,
                    providerOrderId: orderId,
                    providerPaymentId: paymentId,
                    amount: invoice.amount,
                    currency: invoice.currency || (providerKey === "paypal" ? "USD" : "INR"),
                    status: "captured",
                    method: providerKey === "paypal" ? "PayPal" : providerKey === "stripe" ? "Stripe" : "Razorpay",
                    verifiedAt: now,
                    payload: { orderId, paymentId, invoiceId: invoice.id, verifiedBy: req.user?.email },
                },
                update: {
                    providerPaymentId: paymentId,
                    status: "captured",
                    verifiedAt: now,
                    payload: { orderId, paymentId, invoiceId: invoice.id, verifiedBy: req.user?.email },
                },
            });
        }
        catch (gwErr) {
            console.warn("Could not upsert paymentGatewayTransaction on /verify:", gwErr);
        }
        // Record coupon redemption if applicable
        if (invoice.couponCode) {
            const coupon = await db.coupon.findUnique({
                where: { code: invoice.couponCode },
            });
            if (coupon) {
                await (0, coupon_service_1.recordCouponRedemption)({
                    couponId: coupon.id,
                    tenantId,
                    orderId,
                    invoiceId: invoice.id,
                    discountApplied: Number(invoice.discountAmount || 0),
                });
            }
        }
        // Activate/Renew tenant subscription with authoritative dates
        const plan = invoice.planId
            ? await db.subscriptionPlan.findUnique({ where: { id: invoice.planId } })
            : null;
        const currentSub = await db.tenantSubscription.findUnique({
            where: { id: invoice.subscriptionId },
        });
        await db.tenantSubscription.update({
            where: { id: invoice.subscriptionId },
            data: {
                status: "active",
                planId: invoice.planId,
                planType: plan?.planType || "standard",
                pricingModel: invoice.pricingModel || plan?.pricingModel || "fixed",
                pricePerUser: invoice.pricePerUser,
                billableUsers: invoice.billableUsers,
                calculatedTotal: invoice.amount,
                billingCycle: invoice.billingCycle,
                billingStartedAt: currentSub?.billingStartedAt || invoice.periodStart,
                currentPeriodStart: invoice.periodStart,
                currentPeriodEnd: invoice.periodEnd,
                expiresAt: invoice.periodEnd,
                renewedAt: now,
                maxEmployees: plan?.maxEmployees ?? undefined,
                maxUsers: invoice.billableUsers || plan?.maxUsers || undefined,
                storageLimitGb: plan?.storageLimitGb ?? undefined,
            },
        });
        await (0, tenant_lifecycle_sync_service_1.syncTenantEntitlementsAndRoles)(tenantId, {
            planId: invoice.planId,
            syncRoles: true,
            replacePlanModuleStates: true,
        });
        await (0, tenant_lifecycle_sync_service_1.invalidateTenantCaches)(tenantId);
        (0, socket_1.broadcastToTenant)(tenantId, "subscription:activated", {
            invoiceId: invoice.id,
            planId: invoice.planId,
            status: "active",
            expiresAt: invoice.periodEnd.toISOString(),
        });
        // Authoritative email dispatch with generated invoice PDF
        let mailSuccess = false;
        let mailError = null;
        try {
            const canonical = await (0, invoice_engine_service_1.getAuthoritativeCanonicalInvoice)(invoice.id);
            if (canonical) {
                const pdfBuffer = await (0, invoice_pdf_service_1.generateInvoicePdf)(canonical);
                const recipientEmail = req.user?.email || canonical.customer.email;
                if (recipientEmail) {
                    const mailRes = await (0, email_1.sendPaymentConfirmationEmail)({
                        toEmail: recipientEmail,
                        customerName: canonical.customer.name,
                        tenantSlug: canonical.customer.slug || undefined,
                        tenantId: invoice.tenantId,
                        planName: plan?.name || canonical.items[0]?.description || "Subscription Plan",
                        amount: Number(invoice.amount),
                        currency: invoice.currency || "INR",
                        paymentMethod: providerKey === "paypal" ? "PayPal" : providerKey === "stripe" ? "Stripe" : "Razorpay",
                        transactionRef: paymentId,
                        invoiceNo: invoice.invoiceNo || invoice.id,
                        paidAt: now,
                        pdfBuffer,
                    });
                    mailSuccess = !!mailRes?.success;
                    mailError = mailRes?.error || null;
                }
                // Dispatch WhatsApp Subscription Renewed & Tax Invoice PDF receipt (non-blocking)
                const waPhone = await whatsapp_template_service_1.WhatsAppTemplateService.resolveTenantWhatsAppPhone(invoice.tenantId);
                if (waPhone) {
                    const invNo = invoice.invoiceNo || invoice.id;
                    await whatsapp_template_service_1.WhatsAppTemplateService.dispatchEventTemplate({
                        eventKey: "subscription.renewed",
                        toPhone: waPhone,
                        variables: {
                            company_name: canonical.customer.name || "Company Workspace",
                            plan_name: plan?.name || canonical.items[0]?.description || "Subscription Plan",
                            expiry_date: invoice.periodEnd ? new Date(invoice.periodEnd).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "Active",
                            invoice_number: invNo,
                            total_amount: `${invoice.currency || "INR"} ${Number(invoice.amount).toLocaleString("en-IN")}`,
                        },
                        documentBuffer: pdfBuffer,
                        documentFilename: `Invoice-${invNo}.pdf`,
                    }).catch(() => { });
                }
            }
        }
        catch (mailErr) {
            mailSuccess = false;
            mailError = mailErr?.message || "Email delivery failed";
            console.warn("Could not dispatch confirmation email on /verify:", mailErr?.message);
        }
        return res.json({
            success: true,
            message: mailSuccess
                ? "Payment verified, subscription activated, and invoice emailed successfully."
                : "Payment verified and subscription activated. Invoice email delivery pending/failed.",
            emailDelivery: mailSuccess ? "sent" : "failed",
            emailError: mailSuccess ? undefined : mailError,
            invoiceNo: invoice.invoiceNo,
            expiresAt: invoice.periodEnd,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Payment verification failed." });
    }
});
// ---------------------------------------------------------------------------
// 4.2 POST /api/billing/submit-offline-payment - Submit Offline / Bank Transfer proof
// ---------------------------------------------------------------------------
exports.billingRouter.post("/submit-offline-payment", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const { invoiceId, planId, itemName, itemType = "plan", amount, referenceNo, receiptUrl, paymentMethod = "bank_transfer", notes, } = req.body;
        if (!referenceNo || !String(referenceNo).trim()) {
            return res.status(400).json({ error: "Bank Transaction / UTR / Reference Number is required." });
        }
        // Receipt validation (C5b & C5c): Must be non-empty, non-placeholder, valid format
        if (!receiptUrl || typeof receiptUrl !== "string" || !receiptUrl.trim()) {
            return res.status(400).json({ error: "Payment proof receipt is required.", code: "RECEIPT_REQUIRED" });
        }
        const lowerReceipt = receiptUrl.toLowerCase();
        if (lowerReceipt.includes("unsplash.com") ||
            lowerReceipt.includes("placeholder") ||
            lowerReceipt.includes("dummy") ||
            lowerReceipt.includes("example.com")) {
            return res.status(400).json({
                error: "Invalid payment proof. Placeholder images are not accepted as payment evidence.",
                code: "PLACEHOLDER_RECEIPT_REJECTED",
            });
        }
        const isDataUrl = receiptUrl.startsWith("data:");
        const isHttpUrl = receiptUrl.startsWith("http://") || receiptUrl.startsWith("https://");
        if (!isDataUrl && !isHttpUrl) {
            return res.status(400).json({ error: "Invalid payment receipt URL or format.", code: "INVALID_RECEIPT_FORMAT" });
        }
        if (isDataUrl) {
            const allowedMimes = ["data:image/jpeg", "data:image/jpg", "data:image/png", "data:image/webp", "data:application/pdf"];
            const matchesMime = allowedMimes.some((mime) => receiptUrl.startsWith(mime));
            if (!matchesMime) {
                return res.status(400).json({
                    error: "Invalid receipt format. Allowed formats: PNG, JPG, WEBP, PDF.",
                    code: "INVALID_RECEIPT_FORMAT",
                });
            }
            if (receiptUrl.length > 14 * 1024 * 1024) {
                return res.status(400).json({
                    error: "Payment proof file exceeds maximum limit of 10MB.",
                    code: "RECEIPT_TOO_LARGE",
                });
            }
        }
        const trimmedRef = String(referenceNo).trim();
        const cleanMethod = paymentMethod === "net_banking" ? "net_banking" : "bank_transfer";
        let invoice = null;
        if (invoiceId) {
            invoice = await db.billingInvoice.findFirst({
                where: { id: invoiceId, tenantId },
            });
            if (!invoice) {
                return res.status(404).json({
                    error: "Invoice not found or does not belong to this tenant.",
                    code: "INVOICE_NOT_FOUND",
                });
            }
        }
        const now = new Date();
        if (invoice) {
            // Validate client amount matches existing invoice amount
            if (amount !== undefined && amount !== null) {
                const clientAmount = Number(amount);
                const invoiceAmount = Number(invoice.amount);
                if (Math.abs(clientAmount - invoiceAmount) > 0.01) {
                    return res.status(400).json({
                        error: `Payment amount mismatch. Expected ${invoice.currency} ${invoiceAmount.toFixed(2)}, received ${invoice.currency} ${clientAmount.toFixed(2)}.`,
                        code: "PAYMENT_AMOUNT_MISMATCH",
                        expectedAmount: invoiceAmount,
                        expectedCurrency: invoice.currency,
                    });
                }
            }
            // Update existing invoice with offline payment reference
            invoice = await db.billingInvoice.update({
                where: { id: invoice.id },
                data: {
                    paymentMethod: cleanMethod,
                    bankTransferRef: trimmedRef,
                    status: "open", // Keeps invoice in pending review state, NEVER automatically paid
                },
            });
        }
        else {
            // Find or create subscription for tenant
            let sub = await db.tenantSubscription.findFirst({ where: { tenantId } });
            if (!sub) {
                sub = await db.tenantSubscription.create({
                    data: {
                        tenantId,
                        planId: planId || null,
                        status: "trialing",
                        billingCycle: "monthly",
                        billingInterval: "1_month",
                        billingIntervalCount: 1,
                    },
                });
            }
            // C5: Authoritative amount derivation from plan
            let resolvedPlan = null;
            if (planId) {
                resolvedPlan = await db.subscriptionPlan.findUnique({ where: { id: planId } });
            }
            if (!resolvedPlan && sub.planId) {
                resolvedPlan = await db.subscriptionPlan.findUnique({ where: { id: sub.planId } });
            }
            const billingCtx = await resolveWorkspaceBillingContext(tenantId);
            let authoritativeAmount = 0;
            let authoritativeCurrency = billingCtx.currency || "INR";
            if (resolvedPlan) {
                authoritativeAmount = Number(resolvedPlan.priceMonthly) || Number(resolvedPlan.priceAnnual) || 0;
                authoritativeCurrency =
                    billingCtx.currency !== "INR"
                        ? billingCtx.currency
                        : resolvedPlan.currency || billingCtx.currency || "INR";
            }
            if (authoritativeAmount > 0) {
                if (amount !== undefined && amount !== null) {
                    const clientAmount = Number(amount);
                    if (Math.abs(clientAmount - authoritativeAmount) > 0.01) {
                        return res.status(400).json({
                            error: `Payment amount mismatch. Expected ${authoritativeCurrency} ${authoritativeAmount.toFixed(2)}, received ${authoritativeCurrency} ${clientAmount.toFixed(2)}.`,
                            code: "PAYMENT_AMOUNT_MISMATCH",
                            expectedAmount: authoritativeAmount,
                            expectedCurrency: authoritativeCurrency,
                        });
                    }
                }
            }
            else {
                authoritativeAmount = Number(amount);
                if (!authoritativeAmount || authoritativeAmount <= 0) {
                    return res.status(400).json({ error: "Valid payment amount is required." });
                }
            }
            const count = await db.billingInvoice.count({ where: { tenantId } });
            const invoiceNo = `SUB-INV-${now.getFullYear()}-${String(count + 1).padStart(4, "0")}`;
            const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
            invoice = await db.billingInvoice.create({
                data: {
                    tenantId,
                    subscriptionId: sub.id,
                    invoiceNo,
                    amount: authoritativeAmount,
                    currency: authoritativeCurrency,
                    status: "open", // PENDING REVIEW
                    planId: planId || sub.planId,
                    billingCycle: "monthly",
                    paymentMethod: cleanMethod,
                    bankTransferRef: trimmedRef,
                    periodStart: now,
                    periodEnd,
                },
            });
        }
        // Persist to system-monetization-plans bank transfers list (accessible by Super Admin)
        try {
            const page = await db.cmsPage.findUnique({ where: { slug: "system-monetization-plans" } });
            let content = {};
            if (page?.content) {
                content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
            }
            const existingTransfers = Array.isArray(content.bankTransfers) ? content.bankTransfers : [];
            const newTransfer = {
                id: `bt-${Date.now()}`,
                tenant_id: tenantId,
                tenant_name: req.user?.name || req.user?.email || "Workspace Tenant",
                amount: Number(invoice.amount),
                currency: invoice.currency || "INR",
                reference_no: trimmedRef,
                receipt_url: receiptUrl || null,
                status: "pending",
                date: now.toISOString().slice(0, 10),
                item_type: itemType,
                item_id: planId || invoice.planId || "plan",
                item_name: itemName || "Subscription Plan",
                invoice_id: invoice.id,
                invoice_no: invoice.invoiceNo,
                notes: notes || null,
            };
            await db.cmsPage.upsert({
                where: { slug: "system-monetization-plans" },
                update: {
                    content: { ...content, bankTransfers: [newTransfer, ...existingTransfers] },
                },
                create: {
                    slug: "system-monetization-plans",
                    title: "Monetization Plans & Bank Transfers",
                    content: { ...content, bankTransfers: [newTransfer, ...existingTransfers] },
                    published: true,
                },
            });
        }
        catch (cmsErr) {
            console.warn("Could not record bankTransfer in CMS page:", cmsErr);
        }
        (0, socket_1.broadcastToTenant)(tenantId, "payment:submitted", {
            invoiceId: invoice.id,
            invoiceNo: invoice.invoiceNo,
            status: "pending_review",
            referenceNo: trimmedRef,
        });
        return res.status(201).json({
            success: true,
            message: `Bank transfer payment request submitted with Reference ${trimmedRef}. Super Admin will review payment evidence and approve.`,
            invoice,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to submit offline payment proof." });
    }
});
// ---------------------------------------------------------------------------
// 5. POST /api/billing/retry/:invoiceId - Retry failed payment
// ---------------------------------------------------------------------------
exports.billingRouter.post("/retry/:invoiceId", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const { invoiceId } = req.params;
        const invoice = await db.billingInvoice.findFirst({
            where: { id: invoiceId, tenantId },
        });
        if (!invoice)
            return res.status(404).json({ error: "Invoice not found." });
        if (invoice.status === "paid")
            return res.status(400).json({ error: "Invoice is already paid." });
        const billingCtx = await resolveWorkspaceBillingContext(tenantId);
        const retryCurrency = invoice.currency && invoice.currency !== "INR"
            ? invoice.currency
            : billingCtx.currency || invoice.currency || "INR";
        const orderId = `order_retry_${crypto_1.default.randomBytes(8).toString("hex")}`;
        const updated = await db.billingInvoice.update({
            where: { id: invoice.id },
            data: { gatewayOrderId: orderId, currency: retryCurrency, status: "open" },
        });
        return res.json({
            invoice: updated,
            orderId,
            amount: Number(updated.amount),
            currency: retryCurrency,
            keyId: billingCtx.keyId,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to retry invoice payment." });
    }
});
// ---------------------------------------------------------------------------
// 6. GET /api/billing/invoices - Tenant billing history
// ---------------------------------------------------------------------------
exports.billingRouter.get("/invoices", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const p = (0, pagination_1.parsePagination)(req.query, ["createdAt", "amount", "status", "periodStart"], "createdAt");
        const result = await (0, pagination_1.paginate)(db.billingInvoice, {
            where: { tenantId },
        }, p);
        const planIds = Array.from(new Set((result.items || []).map((inv) => inv.planId).filter(Boolean)));
        const planNameMap = new Map();
        if (planIds.length > 0 && db.subscriptionPlan?.findMany) {
            // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for subscriptionPlan in GET /invoices is bounded by parent ID set
            const plans = await db.subscriptionPlan
                .findMany({
                where: { id: { in: planIds } },
                select: { id: true, name: true },
            })
                .catch(() => []);
            for (const pl of plans) {
                planNameMap.set(pl.id, pl.name);
            }
        }
        return res.json({
            ...result,
            items: (result.items || []).map((inv) => ({
                ...inv,
                planName: (inv.planId && planNameMap.get(inv.planId)) || null,
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch billing invoices." });
    }
});
// ---------------------------------------------------------------------------
// 6.1 GET /api/billing/invoices/:id/download - Tenant invoice PDF download
// ---------------------------------------------------------------------------
exports.billingRouter.get("/invoices/:id/download", auth_1.requireAuth, requireBillingAdmin, async (req, res) => {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenantId = req.user?.tenantId;
        const { id } = req.params;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context required." });
        const invoice = await db.billingInvoice.findFirst({
            where: {
                OR: [{ id }, { invoiceNo: id }],
                ...(req.user?.roles?.includes("super_admin") ? {} : { tenantId }),
            },
        });
        if (!invoice) {
            return res.status(404).json({ error: "Billing invoice not found." });
        }
        const canonical = await (0, invoice_engine_service_1.getAuthoritativeCanonicalInvoice)(invoice.id);
        if (!canonical) {
            return res.status(404).json({ error: "Canonical invoice could not be resolved." });
        }
        const pdfBuffer = await (0, invoice_pdf_service_1.generateInvoicePdf)(canonical);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="Invoice-${canonical.invoiceNo}.pdf"`);
        res.setHeader("Content-Length", pdfBuffer.length);
        res.setHeader("Cache-Control", "no-cache");
        return res.send(pdfBuffer);
    }
    catch (err) {
        console.error("[billing/invoices/download] error:", err);
        return res.status(500).json({ error: err.message || "Failed to download invoice PDF." });
    }
});
// ---------------------------------------------------------------------------
// 7. POST /api/billing/webhook (Shared Webhook Handler)
// ---------------------------------------------------------------------------
async function handleRazorpayWebhook(req, res) {
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const signature = req.headers["x-razorpay-signature"];
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
        // C4: Fail closed — Webhook secret must be configured
        if (!webhookSecret) {
            return res.status(503).json({
                error: "Webhook signing is not configured on this server.",
                code: "WEBHOOK_VERIFICATION_UNAVAILABLE",
            });
        }
        // C4: Fail closed — Signature header must be present
        if (!signature) {
            return res.status(400).json({
                error: "Missing Razorpay webhook signature header.",
                code: "SIGNATURE_REQUIRED",
            });
        }
        let rawBody = "";
        if (Buffer.isBuffer(req.rawBody)) {
            rawBody = req.rawBody.toString("utf8");
        }
        else if (typeof req.rawBody === "string" && req.rawBody.length > 0) {
            rawBody = req.rawBody;
        }
        else if (Buffer.isBuffer(req.body)) {
            rawBody = req.body.toString("utf8");
        }
        else if (typeof req.body === "string") {
            rawBody = req.body;
        }
        else {
            rawBody = JSON.stringify(req.body);
        }
        const expectedSignature = crypto_1.default
            .createHmac("sha256", webhookSecret)
            .update(rawBody)
            .digest("hex");
        const sigBuf = Buffer.from(signature);
        const expBuf = Buffer.from(expectedSignature);
        const isSigValid = sigBuf.length === expBuf.length &&
            crypto_1.default.timingSafeEqual(sigBuf, expBuf);
        if (!isSigValid) {
            return res.status(400).json({ error: "Invalid webhook cryptographic signature.", code: "INVALID_SIGNATURE" });
        }
        const payload = typeof req.body === "object" && !Buffer.isBuffer(req.body)
            ? req.body
            : JSON.parse(rawBody || "{}");
        const eventId = payload.id || `evt_${Date.now()}`;
        const eventType = payload.event;
        // Idempotency: Check if this event was already processed
        const alreadyProcessed = await db.billingInvoice.findFirst({
            where: { gatewayEventId: eventId },
        });
        if (alreadyProcessed) {
            return res.json({ status: "already_processed", eventId });
        }
        if (eventType === "payment.captured" || eventType === "order.paid") {
            const payment = payload.payload?.payment?.entity || {};
            const orderId = payment.order_id || payload.payload?.order?.entity?.id;
            const paymentId = payment.id || `pay_${Date.now()}`;
            if (orderId) {
                const invoice = await db.billingInvoice.findFirst({
                    where: { gatewayOrderId: orderId },
                });
                if (invoice) {
                    // C4b: Cross-verify amount and currency against internal invoice record
                    const gatewayAmountInPaise = Number(payment.amount);
                    const gatewayCurrency = String(payment.currency || "INR").toUpperCase();
                    const invoiceAmountInPaise = Math.round(Number(invoice.amount) * 100);
                    const invoiceCurrency = String(invoice.currency || "INR").toUpperCase();
                    if (gatewayAmountInPaise !== invoiceAmountInPaise) {
                        console.warn(`[Webhook Mismatch] Amount discrepancy: invoice expected ${invoiceAmountInPaise} paise, gateway received ${gatewayAmountInPaise} paise.`);
                        return res.status(422).json({
                            error: `Payment verification mismatch: expected ${invoiceAmountInPaise} paise, received ${gatewayAmountInPaise} paise.`,
                            code: "VERIFICATION_MISMATCH",
                        });
                    }
                    if (gatewayCurrency !== invoiceCurrency) {
                        console.warn(`[Webhook Mismatch] Currency discrepancy: invoice expected ${invoiceCurrency}, gateway received ${gatewayCurrency}.`);
                        return res.status(422).json({
                            error: `Payment verification mismatch: expected currency ${invoiceCurrency}, received ${gatewayCurrency}.`,
                            code: "VERIFICATION_MISMATCH",
                        });
                    }
                    const now = new Date();
                    await db.billingInvoice.update({
                        where: { id: invoice.id },
                        data: {
                            status: "paid",
                            paidAt: now,
                            gatewayPaymentId: paymentId,
                            gatewayEventId: eventId,
                        },
                    });
                    // Authoritative gateway transaction persistence for cross-verification
                    try {
                        await db.paymentGatewayTransaction.upsert({
                            where: {
                                tenantId_provider_providerOrderId: {
                                    tenantId: invoice.tenantId,
                                    provider: "razorpay",
                                    providerOrderId: orderId,
                                },
                            },
                            create: {
                                tenantId: invoice.tenantId,
                                provider: "razorpay",
                                providerOrderId: orderId,
                                providerPaymentId: paymentId,
                                amount: invoice.amount,
                                currency: invoice.currency || "INR",
                                status: "captured",
                                method: payment.method || "Razorpay",
                                verifiedAt: now,
                                payload: payment,
                            },
                            update: {
                                providerPaymentId: paymentId,
                                status: "captured",
                                verifiedAt: now,
                                payload: payment,
                            },
                        });
                    }
                    catch (e) {
                        console.warn("Could not upsert paymentGatewayTransaction in webhook:", e);
                    }
                    // Record coupon redemption if coupon was applied
                    if (invoice.couponCode) {
                        const coupon = await db.coupon.findUnique({
                            where: { code: invoice.couponCode },
                        });
                        if (coupon) {
                            await (0, coupon_service_1.recordCouponRedemption)({
                                couponId: coupon.id,
                                tenantId: invoice.tenantId,
                                orderId,
                                invoiceId: invoice.id,
                                discountApplied: Number(invoice.discountAmount || 0),
                            });
                        }
                    }
                    const plan = invoice.planId
                        ? await db.subscriptionPlan.findUnique({ where: { id: invoice.planId } })
                        : null;
                    const currentSub = await db.tenantSubscription.findUnique({
                        where: { id: invoice.subscriptionId },
                    });
                    await db.tenantSubscription.update({
                        where: { id: invoice.subscriptionId },
                        data: {
                            status: "active",
                            planId: invoice.planId,
                            billingCycle: invoice.billingCycle,
                            billingStartedAt: currentSub?.billingStartedAt || invoice.periodStart,
                            currentPeriodStart: invoice.periodStart,
                            currentPeriodEnd: invoice.periodEnd,
                            expiresAt: invoice.periodEnd,
                            renewedAt: now,
                            maxEmployees: plan?.maxEmployees ?? undefined,
                            maxUsers: plan?.maxUsers ?? undefined,
                            storageLimitGb: plan?.storageLimitGb ?? undefined,
                        },
                    });
                    await (0, tenant_lifecycle_sync_service_1.syncTenantEntitlementsAndRoles)(invoice.tenantId, {
                        planId: invoice.planId,
                        syncRoles: true,
                        replacePlanModuleStates: true,
                    });
                    await (0, tenant_lifecycle_sync_service_1.invalidateTenantCaches)(invoice.tenantId);
                    (0, socket_1.broadcastToTenant)(invoice.tenantId, "subscription:activated", {
                        invoiceId: invoice.id,
                        planId: invoice.planId,
                        status: "active",
                    });
                    // Authoritative email dispatch with generated invoice PDF
                    try {
                        const canonical = await (0, invoice_engine_service_1.getAuthoritativeCanonicalInvoice)(invoice.id);
                        if (canonical && canonical.customer?.email) {
                            const pdfBuffer = await (0, invoice_pdf_service_1.generateInvoicePdf)(canonical);
                            await (0, email_1.sendPaymentConfirmationEmail)({
                                toEmail: canonical.customer.email,
                                customerName: canonical.customer.name,
                                tenantSlug: canonical.customer.slug || undefined,
                                tenantId: invoice.tenantId,
                                planName: plan?.name || canonical.items[0]?.description || "Subscription Plan",
                                amount: Number(invoice.amount),
                                currency: invoice.currency || "INR",
                                paymentMethod: payment.method || "Razorpay",
                                transactionRef: paymentId,
                                invoiceNo: invoice.invoiceNo || invoice.id,
                                paidAt: now,
                                pdfBuffer,
                            });
                            const waPhone = await whatsapp_template_service_1.WhatsAppTemplateService.resolveTenantWhatsAppPhone(invoice.tenantId);
                            if (waPhone) {
                                const invNo = invoice.invoiceNo || invoice.id;
                                await whatsapp_template_service_1.WhatsAppTemplateService.dispatchEventTemplate({
                                    eventKey: "subscription.renewed",
                                    toPhone: waPhone,
                                    variables: {
                                        company_name: canonical.customer.name || "Company Workspace",
                                        plan_name: plan?.name || canonical.items[0]?.description || "Subscription Plan",
                                        expiry_date: invoice.periodEnd ? new Date(invoice.periodEnd).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "Active",
                                        invoice_number: invNo,
                                        total_amount: `${invoice.currency || "INR"} ${Number(invoice.amount).toLocaleString("en-IN")}`,
                                    },
                                    documentBuffer: pdfBuffer,
                                    documentFilename: `Invoice-${invNo}.pdf`,
                                }).catch(() => { });
                            }
                        }
                    }
                    catch (mailErr) {
                        console.warn("Could not dispatch confirmation email on webhook:", mailErr?.message);
                    }
                }
            }
        }
        else if (eventType === "payment.failed") {
            const payment = payload.payload?.payment?.entity || {};
            const orderId = payment.order_id || payload.payload?.order?.entity?.id;
            const paymentId = payment.id;
            if (orderId) {
                const invoice = await db.billingInvoice.findFirst({
                    where: { gatewayOrderId: orderId },
                });
                if (invoice && invoice.status !== "paid") {
                    await db.billingInvoice.update({
                        where: { id: invoice.id },
                        data: {
                            status: "failed",
                            gatewayPaymentId: paymentId || invoice.gatewayPaymentId,
                            gatewayEventId: eventId,
                        },
                    });
                    try {
                        await db.paymentGatewayTransaction.upsert({
                            where: {
                                tenantId_provider_providerOrderId: {
                                    tenantId: invoice.tenantId,
                                    provider: "razorpay",
                                    providerOrderId: orderId,
                                },
                            },
                            create: {
                                tenantId: invoice.tenantId,
                                provider: "razorpay",
                                providerOrderId: orderId,
                                providerPaymentId: paymentId || null,
                                amount: invoice.amount,
                                currency: invoice.currency || "INR",
                                status: "failed",
                                method: payment.method || "Razorpay",
                                payload: payment,
                            },
                            update: {
                                status: "failed",
                                providerPaymentId: paymentId || undefined,
                                payload: payment,
                            },
                        });
                    }
                    catch (e) { }
                }
            }
        }
        return res.json({ received: true, event: eventType, eventId });
    }
    catch (err) {
        console.error("[handleRazorpayWebhook] error:", err);
        return res.status(500).json({ error: err.message || "Webhook processing failed." });
    }
}
exports.billingRouter.post("/webhook", handleRazorpayWebhook);
