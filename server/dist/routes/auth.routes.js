"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HANDOFF_CODE_MAX_ENTRIES = exports.HANDOFF_CODE_TTL_MS = exports.generateBackupCodes = exports.authRouter = exports.invalidateAuthMeCache = exports.OAuthFactory = void 0;
exports.resolveEffectiveUserRoles = resolveEffectiveUserRoles;
exports.sanitizeHandoffRedirect = sanitizeHandoffRedirect;
exports.createHandoffCodeRecord = createHandoffCodeRecord;
exports.persistHandoffCodeRecord = persistHandoffCodeRecord;
exports.consumeHandoffCodeRecord = consumeHandoffCodeRecord;
exports.consumePersistentHandoffCodeRecord = consumePersistentHandoffCodeRecord;
exports.clearHandoffCodeStore = clearHandoffCodeStore;
exports.getHandoffCodeStoreSize = getHandoffCodeStoreSize;
exports.resolveAuthMePayload = resolveAuthMePayload;
const email_1 = require("../lib/email");
const otp_1 = require("../lib/otp");
const password_policy_1 = require("../lib/password-policy");
const auth_identifier_1 = require("../lib/auth-identifier");
const alumni_lms_service_1 = require("../services/alumni-lms.service");
async function hasActiveAlumniPortalAccess(tenantId, userId) {
    if (!tenantId || !userId || !prisma?.setting?.findFirst)
        return false;
    try {
        const row = await prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: alumni_lms_service_1.SETTING_GROUP_ALUMNI_ACCESS,
                key: (0, alumni_lms_service_1.buildAlumniAccessKey)(userId),
            },
            select: { valueJson: true },
        });
        const val = row?.valueJson;
        return Boolean(val === true ||
            val?.alumniPortalEnabled === true ||
            val?.alumniReadOnly === true ||
            val?.enabled === true);
    }
    catch {
        return false;
    }
}
const erp_modules_1 = require("../lib/erp-modules");
const core_modules_1 = require("../lib/core-modules");
const permission_matcher_1 = require("../lib/permission-matcher");
const partner_portal_auth_service_1 = require("../services/partner-portal-auth.service");
const core_modules_service_1 = require("../services/core-modules.service");
const workspace_role_modes_service_1 = require("../services/workspace-role-modes.service");
const tenant_onboarding_service_1 = require("../services/tenant-onboarding.service");
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const media_service_1 = require("../services/media/media.service");
const zod_1 = require("zod");
const prisma_1 = require("../prisma");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
const jwt_1 = require("../lib/jwt");
const password_worker_pool_1 = require("../lib/password-worker-pool");
const pqc_crypto_1 = require("../lib/pqc-crypto");
const login_protection_1 = require("../lib/login-protection");
const security_hardening_middleware_1 = require("../middleware/security-hardening.middleware");
const login_history_service_1 = require("../services/login-history.service");
const pagination_1 = require("../lib/pagination");
const tenant_ip_restriction_service_1 = require("../services/tenant-ip-restriction.service");
const device_session_service_1 = require("../services/device-session.service");
const auth_cookies_1 = require("../lib/auth-cookies");
const crypto_config_1 = require("../lib/crypto-config");
const workspace_host_1 = require("../lib/workspace-host");
const auth_1 = require("../middleware/auth");
const auth_me_cache_1 = require("../lib/auth-me-cache");
Object.defineProperty(exports, "invalidateAuthMeCache", { enumerable: true, get: function () { return auth_me_cache_1.invalidateAuthMeCache; } });
const chat_routes_1 = require("./chat.routes");
const oauth_factory_1 = require("../services/factories/oauth.factory");
Object.defineProperty(exports, "OAuthFactory", { enumerable: true, get: function () { return oauth_factory_1.OAuthFactory; } });
const two_factor_service_1 = require("../modules/two-factor-auth/two-factor.service");
const turnstile_middleware_1 = require("../middleware/turnstile.middleware");
const push_subscription_store_1 = require("../services/push-subscription.store");
const security_hardening_middleware_2 = require("../middleware/security-hardening.middleware");
const public_registration_service_1 = require("../services/public-registration.service");
exports.authRouter = (0, express_1.Router)();
function unwrapPqcAuthEnvelope(req, res, next) {
    const envelope = req.body?.pqcEnvelope;
    if (!envelope)
        return next();
    if (!(0, pqc_crypto_1.isPqcEnvelopeShape)(envelope)) {
        return res.status(400).json({
            error: "Invalid Post-Quantum encrypted authentication envelope.",
            code: "INVALID_PQC_ENVELOPE",
        });
    }
    try {
        const decrypted = (0, pqc_crypto_1.decryptPqcLoginEnvelope)(envelope);
        const { pqcEnvelope: _discard, ...outerFields } = req.body || {};
        req.body = {
            ...outerFields,
            ...decrypted.payload,
        };
        req.pqcTransport = {
            verified: true,
            protocol: pqc_crypto_1.PQC_PROTOCOL_VERSION,
            kem: pqc_crypto_1.PQC_KEM_ALGORITHM,
            keyId: decrypted.keyId,
        };
        return next();
    }
    catch (err) {
        return res.status(400).json({
            error: err?.message || "Failed to decrypt Post-Quantum login envelope. Please retry.",
            code: "PQC_HANDSHAKE_RETRY",
        });
    }
}
// GET /api/auth/pqc/handshake
// Public ML-KEM-768 + ML-DSA-65 cryptographic parameters for hybrid Post-Quantum login envelopes
exports.authRouter.get("/pqc/handshake", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    return res.json((0, pqc_crypto_1.getPqcHandshakeDescriptor)());
});
// GET /api/auth/pqc/status
// Cryptographic suite posture summary for Login Portal & security telemetry
exports.authRouter.get("/pqc/status", (_req, res) => {
    const descriptor = (0, pqc_crypto_1.getPqcHandshakeDescriptor)();
    res.setHeader("Cache-Control", "no-store");
    return res.json({
        enabled: true,
        mode: "HYBRID_POST_QUANTUM",
        protocol: descriptor.protocol,
        algorithms: {
            keyEncapsulation: pqc_crypto_1.PQC_KEM_ALGORITHM,
            sessionSignature: pqc_crypto_1.PQC_SIG_ALGORITHM,
            passwordKdf: pqc_crypto_1.PQC_KDF_ALGORITHM,
            transportCipher: pqc_crypto_1.PQC_ENVELOPE_CIPHER,
            classicalFallback: "HS256 + HKDF-SHA256",
        },
        keyId: descriptor.keyId,
        hybridCompatibility: true,
        issuedAt: descriptor.issuedAt,
    });
});
// SEC-005: Re-export cryptographically secure backup code generator (uses crypto.randomInt)
exports.generateBackupCodes = two_factor_service_1.generateRandomBackupCodes;
async function resolveEffectiveUserRoles(user, tenantId) {
    const effectiveTenantId = tenantId || user.profile?.tenantId || null;
    const baseRoles = (user.roles || [])
        .filter((r) => !r?.tenantId || r?.role === "super_admin" || !effectiveTenantId || r.tenantId === effectiveTenantId)
        .map((r) => String(r.role || r));
    if (baseRoles.includes("super_admin"))
        return baseRoles;
    let isWorkspaceAdmin = false;
    let isHrManager = false;
    let isPayrollRole = false;
    let isRecruiterRole = false;
    let isManagerRole = false;
    let isCustomerRole = false;
    let isVendorRole = false;
    if (effectiveTenantId) {
        const assignment = await prisma.userRoleAssignment.findUnique({
            where: {
                userId_tenantId: {
                    userId: user.id,
                    tenantId: effectiveTenantId,
                },
            },
            include: {
                role: {
                    include: {
                        permissions: {
                            include: { permission: { select: { code: true } } },
                        },
                    },
                },
            },
        });
        if (assignment?.role && assignment.role.isActive !== false) {
            const roleName = String(assignment.role.name || "").toLowerCase().trim();
            const permCodes = (assignment.role.permissions || []).map((rp) => String(rp?.permission?.code || ""));
            if (["workspace admin", "tenant admin", "organization admin", "administrator", "admin", "owner"].includes(roleName)) {
                isWorkspaceAdmin = true;
            }
            else if (["hr manager", "hr admin", "hr administrator", "human resources", "hr executive", "people ops", "hr"].includes(roleName) ||
                permCodes.includes("hrm.employees.create") ||
                permCodes.includes("hrm.leave.approve")) {
                isHrManager = true;
            }
            else if (["payroll manager", "payroll admin", "payroll officer", "finance & payroll", "finance payroll"].includes(roleName)) {
                isPayrollRole = true;
            }
            else if (["recruiter", "talent acquisition", "recruitment manager"].includes(roleName)) {
                isRecruiterRole = true;
            }
            else if (["manager", "team lead", "department head", "department manager"].includes(roleName)) {
                isManagerRole = true;
            }
            else if (["customer", "client", "customer portal"].includes(roleName)) {
                isCustomerRole = true;
            }
            else if (["vendor", "supplier", "vendor portal", "supplier portal"].includes(roleName)) {
                isVendorRole = true;
            }
        }
    }
    if (isWorkspaceAdmin || baseRoles.includes("tenant_admin") || baseRoles.includes("workspace_admin")) {
        const effective = baseRoles.filter((r) => r !== "hr_admin" && r !== "employee");
        if (!effective.includes("tenant_admin"))
            effective.push("tenant_admin");
        if (!effective.includes("admin"))
            effective.push("admin");
        if (!effective.includes("workspace_admin"))
            effective.push("workspace_admin");
        return effective;
    }
    if (isHrManager || baseRoles.includes("hr_admin") || baseRoles.includes("hr_manager") || baseRoles.includes("hr")) {
        const effective = baseRoles.filter((r) => r !== "employee");
        if (!effective.includes("hr_manager"))
            effective.push("hr_manager");
        if (!effective.includes("hr_admin"))
            effective.push("hr_admin");
        return effective;
    }
    if (isPayrollRole) {
        const effective = baseRoles.filter((r) => r !== "employee");
        if (!effective.includes("payroll_manager"))
            effective.push("payroll_manager");
        return effective;
    }
    if (isRecruiterRole) {
        const effective = baseRoles.filter((r) => r !== "employee");
        if (!effective.includes("recruiter"))
            effective.push("recruiter");
        return effective;
    }
    if (isManagerRole) {
        const effective = [...baseRoles];
        if (!effective.includes("manager"))
            effective.push("manager");
        return effective;
    }
    if (isCustomerRole) {
        return ["customer", "client"];
    }
    if (isVendorRole) {
        return ["vendor"];
    }
    return baseRoles.length > 0 ? baseRoles : ["employee"];
}
const registerSchema = zod_1.z.object({
    email: zod_1.z.string().email("Please enter a valid work email address"),
    password: zod_1.z.string().min(8, "Password must be at least 8 characters long"),
    confirmPassword: zod_1.z.string().optional(),
    fullName: zod_1.z.string().optional(),
    companyName: zod_1.z.string().optional(),
    country: zod_1.z.string().optional().default("India"),
    workspaceSlug: zod_1.z.string().optional(),
    termsAccepted: zod_1.z.boolean().optional(),
});
const loginSchema = zod_1.z
    .object({
    email: zod_1.z.string().email().optional(),
    phone: zod_1.z.string().min(7).max(30).optional(),
    dialCode: zod_1.z.string().max(8).optional(),
    password: zod_1.z.string().min(1),
})
    .refine((data) => Boolean(data.email || data.phone), {
    message: "Please provide a valid work email or mobile number.",
});
const forgotPasswordSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
});
const resetPasswordSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    code: zod_1.z.string().optional(),
    token: zod_1.z.string().optional(),
    newPassword: zod_1.z.string().regex(password_policy_1.STRONG_PASSWORD_REGEX, password_policy_1.STRONG_PASSWORD_MESSAGE),
    confirmPassword: zod_1.z.string().optional(),
}).refine((data) => Boolean(data.code || data.token), {
    message: "Either verification code or reset token is required",
}).refine((data) => data.confirmPassword === undefined || data.newPassword === data.confirmPassword, {
    message: "Password and confirm password do not match",
    path: ["confirmPassword"],
});
const verifyEmailSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    code: zod_1.z.string().optional(),
    token: zod_1.z.string().optional(),
    companyName: zod_1.z.string().optional(),
    slug: zod_1.z.string().optional(),
}).refine((data) => Boolean(data.code || data.token), {
    message: "Either 6-digit verification code or verification token is required",
});
// GET /api/auth/public/tenant/resolve
exports.authRouter.get("/public/tenant/resolve", async (req, res) => {
    try {
        const rawHost = (0, workspace_host_1.getEffectiveRequestHost)(req.headers);
        const hostContext = req.hostContext || (0, workspace_host_1.resolveHostContext)(rawHost);
        const requestedSlug = req.query.slug || req.headers["x-tenant-slug"] || req.headers["x-tenant-id"];
        let tenant = null;
        if (hostContext.type === "tenant") {
            tenant = req.resolvedTenant || await prisma.tenant.findUnique({
                where: { slug: hostContext.slug.toLowerCase() },
                include: { subscription: { include: { plan: true } } }
            });
        }
        else if (requestedSlug) {
            tenant = await prisma.tenant.findFirst({
                where: {
                    OR: [{ slug: requestedSlug.toLowerCase() }, { id: requestedSlug }]
                },
                include: { subscription: { include: { plan: true } } }
            });
        }
        if (!tenant) {
            return res.json({
                resolved: false,
                name: "Master ERP & HRMS",
                slug: "default",
                logoUrl: "/logo.webp",
                logoDark: "/white-logo.webp",
                faviconUrl: "/favicon.webp",
                primaryColor: "#FF6B00",
                timezone: "Asia/Kolkata",
                isWhiteLabeled: false,
            });
        }
        return res.json({
            resolved: true,
            id: tenant.id,
            name: tenant.name,
            slug: tenant.slug,
            logoUrl: tenant.logoUrl || "/logo.webp",
            logoDark: "/white-logo.webp",
            faviconUrl: tenant.faviconUrl || "/favicon.webp",
            primaryColor: tenant.primaryColor || "#FF6B00",
            timezone: tenant.timezone || "Asia/Kolkata",
            isWhiteLabeled: true,
            subscription: {
                planName: tenant.subscription?.plan?.name || "Active Plan",
                status: tenant.subscription?.status || "active",
            }
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
// GET /api/auth/public/tenant-branding (alias for convenience)
exports.authRouter.get("/public/tenant-branding", async (req, res) => {
    return res.redirect("/api/auth/public/tenant/resolve");
});
// GET /api/auth/public/tenant/credentials
// SEC-004: Secured public tenant metadata endpoint.
// Never exposes administrator, HR, or employee email addresses or personal details publicly.
exports.authRouter.get("/public/tenant/credentials", security_hardening_middleware_2.sensitiveEndpointLimiter, async (req, res) => {
    try {
        const rawHost = (0, workspace_host_1.getEffectiveRequestHost)(req.headers);
        const hostContext = req.hostContext || (0, workspace_host_1.resolveHostContext)(rawHost);
        const requestedSlug = req.query.slug || req.headers["x-tenant-slug"] || req.headers["x-tenant-id"];
        let tenant = null;
        if (hostContext.type === "tenant") {
            tenant = req.resolvedTenant || await prisma.tenant.findUnique({
                where: { slug: hostContext.slug.toLowerCase() },
                select: { id: true, name: true, slug: true },
            });
        }
        else if (requestedSlug) {
            tenant = await prisma.tenant.findFirst({
                where: {
                    OR: [{ slug: requestedSlug.toLowerCase() }, { id: requestedSlug }],
                },
                select: { id: true, name: true, slug: true },
            });
        }
        return res.json({
            tenant: tenant
                ? {
                    id: tenant.id,
                    name: tenant.name,
                    slug: tenant.slug,
                }
                : null,
            credentials: {
                tenantAdmin: null,
                hrAdmin: null,
                employee: null,
            },
        });
    }
    catch (error) {
        return res.status(500).json({ error: "Failed to resolve tenant metadata." });
    }
});
// FIX-041 (GAP-017 / GAP-032): Feature-flag status & verified 5-step public registration (strictly OFF by default)
exports.authRouter.get("/signup-status", (_req, res) => {
    return res.json((0, public_registration_service_1.getPublicSignupStatus)());
});
// POST /api/auth/register/request-otp - Dispatch 6-digit verification OTP (anti-enumeration, 30s cooldown, default OFF)
exports.authRouter.post("/register/request-otp", ...security_hardening_middleware_1.authCredentialRateLimiter, async (req, res) => {
    const result = await (0, public_registration_service_1.requestPublicRegistrationOtp)(req.body);
    return res.status(result.status).json(result.body);
});
// POST /api/auth/register/verify-otp - Verify 6-digit OTP (5-attempt cap, 5m TTL) & issue single-use verification token
exports.authRouter.post("/register/verify-otp", ...security_hardening_middleware_1.authCredentialRateLimiter, async (req, res) => {
    const result = await (0, public_registration_service_1.verifyPublicRegistrationOtp)(req.body);
    return res.status(result.status).json(result.body);
});
// POST /api/auth/register - Gated strictly behind SELF_SERVICE_SIGNUP_ENABLED + OTP proof + server-side Turnstile
exports.authRouter.post("/register", ...security_hardening_middleware_1.authCredentialRateLimiter, async (req, res) => {
    const clientIp = req.headers["cf-connecting-ip"] ||
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.socket?.remoteAddress;
    const headerToken = String(req.headers["cf-turnstile-response"] || req.headers["x-turnstile-token"] || "").trim();
    const result = await (0, public_registration_service_1.submitPublicRegistration)(req.body, {
        clientIp,
        turnstileHeaderToken: headerToken || undefined,
    });
    if (result.body?.code === "CONSENT_REQUIRED") {
        return res.status(400).json(result.body);
    }
    return res.status(result.status).json(result.body);
});
// POST /api/auth/unlock
// Unlocks a session locked due to inactivity — enforces full /login protections (lockout, 2FA,
// email verification, active/non-terminated employee check, tenant IP & host binding).
const unlockSchema = zod_1.z.object({
    email: zod_1.z.string().email().optional(),
    password: zod_1.z.string().min(1),
});
exports.authRouter.post("/unlock", ...security_hardening_middleware_1.authCredentialRateLimiter, unwrapPqcAuthEnvelope, async (req, res) => {
    try {
        const { email, password } = unlockSchema.parse(req.body || {});
        let userEmail = email?.toLowerCase().trim();
        // Only accept bearer-derived email if the JWT signature is cryptographically valid
        if (!userEmail && req.headers.authorization?.startsWith("Bearer ")) {
            try {
                const bearerToken = req.headers.authorization.slice(7).trim();
                const verified = (0, jwt_1.verifyToken)(bearerToken);
                if (verified?.email) {
                    userEmail = String(verified.email).toLowerCase().trim();
                }
            }
            catch {
                // Invalid/expired bearer token cannot supply an unverified email
            }
        }
        if (!userEmail) {
            return res.status(400).json({ error: "Email is required to unlock session." });
        }
        req.body = {
            ...(req.body || {}),
            email: userEmail,
            password,
        };
        req._authFlowMode = "unlock";
        return await loginHandler(req, res);
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0].message });
        }
        return res.status(500).json({ error: err.message || "Failed to unlock session." });
    }
});
const loginHandler = async (req, res) => {
    try {
        const { email, phone, dialCode, password } = loginSchema.parse(req.body);
        let normalizedEmail = email ? email.toLowerCase().trim() : "";
        if (normalizedEmail === "tenentadmin@masterhrms.com") {
            normalizedEmail = "tenantadmin@masterhrms.com";
        }
        const phoneLookup = !normalizedEmail && phone ? (0, auth_identifier_1.buildPhoneLookupCandidates)(phone, dialCode) : null;
        if (!normalizedEmail && !phoneLookup) {
            return res.status(400).json({ error: "Please enter a valid work email or mobile number." });
        }
        const lockoutKey = normalizedEmail || `phone:${phoneLookup.canonicalE164}`;
        // PENTEST-005 (PT-AUTH-03): Check per-account progressive brute-force lockout BEFORE DB/CPU work
        // Isolates brute-force attacks strictly to the targeted account without affecting other employees on the same NAT IP.
        const lockout = (0, login_protection_1.checkAccountLockout)(lockoutKey);
        if (lockout.locked) {
            res.setHeader("Retry-After", String(lockout.retryAfterSeconds));
            return res.status(423).json({
                error: `Account temporarily locked due to repeated failed sign-in attempts. Please retry in ${lockout.retryAfterSeconds} seconds.`,
                code: "ACCOUNT_LOCKED",
                retryAfter: lockout.retryAfterSeconds,
            });
        }
        const rawHost = (0, workspace_host_1.getEffectiveRequestHost)(req.headers);
        const hostContext = req.hostContext || (0, workspace_host_1.resolveHostContext)(rawHost);
        // 1. Super Admin Host/Portal isolation:
        // If a request originating from a tenant host or custom domain attempts to use the super portal, return 404 NOT_FOUND.
        if (hostContext.type === "tenant" || hostContext.type === "custom_domain") {
            const hasSuperPortalSignal = req.headers["x-auth-portal"] === "super" || req.body.portal === "super";
            if (hasSuperPortalSignal) {
                return res.status(404).json({
                    error: "Not Found",
                    code: "NOT_FOUND",
                });
            }
        }
        // PERF-002: Lightweight indexed lookup first (avoid 4-way JOINs until password succeeds)
        let authCandidate = null;
        let ambiguousPhoneMatch = false;
        if (normalizedEmail) {
            authCandidate = await prisma.user.findUnique({
                where: { email: normalizedEmail },
                select: { id: true, email: true, passwordHash: true },
            });
        }
        else if (phoneLookup) {
            const requestedSlug = String(req.headers["x-tenant-slug"] ||
                req.body?.tenantSlug ||
                (hostContext.type === "tenant" ? hostContext.slug : "") ||
                "")
                .trim()
                .toLowerCase();
            let scopedTenantId;
            if (requestedSlug) {
                const tenantRow = await prisma.tenant.findFirst({
                    where: { slug: requestedSlug },
                    select: { id: true },
                });
                scopedTenantId = tenantRow?.id;
            }
            const [profileMatches, employeeMatches] = await Promise.all([
                prisma.profile.findMany({
                    where: {
                        phone: { in: phoneLookup.candidates },
                        ...(scopedTenantId ? { tenantId: scopedTenantId } : {}),
                    },
                    select: {
                        user: { select: { id: true, email: true, passwordHash: true } },
                    },
                    take: 3,
                }),
                prisma.employee.findMany({
                    where: {
                        phone: { in: phoneLookup.candidates },
                        userId: { not: null },
                        ...(scopedTenantId ? { tenantId: scopedTenantId } : {}),
                    },
                    select: {
                        user: { select: { id: true, email: true, passwordHash: true } },
                    },
                    take: 3,
                }),
            ]);
            const distinctUsers = new Map();
            for (const p of profileMatches) {
                if (p.user?.id)
                    distinctUsers.set(p.user.id, p.user);
            }
            for (const e of employeeMatches) {
                if (e.user?.id)
                    distinctUsers.set(e.user.id, e.user);
            }
            if (distinctUsers.size === 1) {
                authCandidate = Array.from(distinctUsers.values())[0];
            }
            else if (distinctUsers.size > 1) {
                ambiguousPhoneMatch = true;
            }
        }
        // PENTEST-005 (PT-AUTH-02) + PERF-002:
        // Always execute queued worker-thread bcrypt verification (against DUMMY_BCRYPT_HASH when user doesn't exist)
        // to eliminate account-enumeration timing oracles AND prevent single-thread event-loop starvation at 1,000 concurrent logins.
        let isValid = false;
        try {
            const compareResult = await (0, password_worker_pool_1.verifyPasswordQueued)(password, authCandidate?.passwordHash);
            isValid = Boolean(authCandidate) && !ambiguousPhoneMatch && compareResult;
        }
        catch (qErr) {
            if (qErr instanceof password_worker_pool_1.PasswordQueueOverloadedError || qErr?.code === "LOGIN_QUEUE_OVERLOADED") {
                const retryAfter = qErr.retryAfterSeconds || 5;
                res.setHeader("Retry-After", String(retryAfter));
                return res.status(503).json({
                    error: qErr.message || "Authentication queue is temporarily busy. Please retry shortly.",
                    code: "LOGIN_QUEUE_OVERLOADED",
                    retryAfter,
                });
            }
            throw qErr;
        }
        if (ambiguousPhoneMatch) {
            return res.status(409).json({
                error: "Multiple accounts share this mobile number. Please sign in with your work email or select your workspace first.",
                code: "AMBIGUOUS_PHONE_IDENTIFIER",
            });
        }
        if (!authCandidate || !isValid) {
            const updatedLockout = (0, login_protection_1.recordFailedLogin)(lockoutKey);
            if (updatedLockout.locked) {
                res.setHeader("Retry-After", String(updatedLockout.retryAfterSeconds));
                return res.status(423).json({
                    error: `Account temporarily locked due to repeated failed sign-in attempts. Please retry in ${updatedLockout.retryAfterSeconds} seconds.`,
                    code: "ACCOUNT_LOCKED",
                    retryAfter: updatedLockout.retryAfterSeconds,
                });
            }
            return res.status(401).json({
                error: phoneLookup ? "Invalid mobile number or password." : "Invalid email or password.",
            });
        }
        (0, login_protection_1.clearFailedLogins)(lockoutKey);
        // Progressive Memory-Hard Password Upgrade: transparently re-hash legacy bcrypt passwords to Argon2id on login
        let passwordKdf = (0, password_worker_pool_1.isLegacyBcryptHash)(authCandidate.passwordHash) ? "bcrypt->Argon2id" : pqc_crypto_1.PQC_KDF_ALGORITHM;
        if ((0, password_worker_pool_1.isLegacyBcryptHash)(authCandidate.passwordHash)) {
            try {
                const upgradedHash = await (0, password_worker_pool_1.hashPasswordQueued)(password);
                await prisma.user.update({
                    where: { id: authCandidate.id },
                    data: { passwordHash: upgradedHash },
                });
                passwordKdf = pqc_crypto_1.PQC_KDF_ALGORITHM;
            }
            catch (rehashErr) {
                console.warn("[PQC Auth] Non-fatal Argon2id progressive rehash warning:", rehashErr?.message);
            }
        }
        // Fetch full user context ONLY after password verification succeeds
        let user = await prisma.user.findUnique({
            where: { id: authCandidate.id },
            include: {
                profile: true,
                roles: true,
                employees: {
                    select: {
                        id: true,
                        tenantId: true,
                        status: true,
                        position: true,
                        designation: { select: { id: true, name: true } },
                        department: { select: { id: true, name: true } },
                    },
                },
                workspaceRoleAssignments: {
                    include: {
                        role: { select: { id: true, name: true } },
                    },
                },
            },
        });
        if (!user)
            return res.status(401).json({ error: "Invalid email or password." });
        const isSuperPortal = hostContext.type === "super" ||
            req.headers["x-auth-portal"] === "super" ||
            req.body.portal === "super";
        // Enforcement of Super Admin / Tenant Login Separation (evaluated AFTER password check — fixes PT-AUTH-01):
        if (!isSuperPortal) {
            const isPlatformSuperAdmin = user.roles.some((r) => r.role === "super_admin" && !r.tenantId);
            if (isPlatformSuperAdmin) {
                return res.status(401).json({ error: "Invalid email or password." });
            }
        }
        if (isSuperPortal) {
            const isSuper = user.roles.some((r) => r.role === "super_admin");
            if (!isSuper) {
                return res.status(403).json({
                    error: "Access denied. Only Super Administrators can log in through this portal.",
                    code: "SUPER_ADMIN_ONLY",
                });
            }
        }
        // DEFECT-016: Block unverified self-registered users (unconsumed verify:* token and no provisioned tenant)
        const isSuperUser = user.roles.some((r) => r.role === "super_admin");
        if (!isSuperUser && !user.profile?.tenantId) {
            try {
                const pendingVerify = await prisma.$queryRawUnsafe(`SELECT id FROM password_reset_tokens WHERE user_id = $1 AND token_hash LIKE 'verify:%' AND used_at IS NULL LIMIT 1`, user.id);
                if (pendingVerify && pendingVerify.length > 0) {
                    return res.status(403).json({
                        error: "Please verify your email address before signing in.",
                        code: "EMAIL_NOT_VERIFIED",
                        requiresVerification: true,
                        email: user.email,
                    });
                }
            }
            catch { }
        }
        // ── Mobile App Persona Restriction ────────────────────────────
        // The mobile application is exclusively for Employee, HR, and Tenant Administrator roles.
        // Super Administrator accounts are strictly forbidden from logging in via the mobile application.
        const userAgent = req.headers["user-agent"] || "";
        const isMobileClient = req.headers["x-client-platform"] === "mobile" ||
            req.headers["x-mobile-app"] === "true" ||
            userAgent.includes("MasterHRMS-Mobile") ||
            userAgent.includes("Expo");
        if (isMobileClient) {
            const hasSuperAdminRole = user.roles.some((r) => r.role === "super_admin");
            if (hasSuperAdminRole) {
                return res.status(403).json({
                    error: "Access denied. Super Administrator accounts cannot log in to the mobile application. This mobile app is exclusively for Employees, HR, and Tenant Administrators. Please use the Web Super Admin portal.",
                    code: "SUPER_ADMIN_MOBILE_ACCESS_DENIED",
                });
            }
            // Check if user has at least one tenant-level role (employee, hr_admin, hr, manager, tenant_admin, admin)
            const allowedMobileRoles = [
                "employee",
                "staff",
                "hr_admin",
                "hr",
                "hr_manager",
                "manager",
                "team_lead",
                "tenant_admin",
                "workspace_admin",
                "admin",
            ];
            const hasAllowedRole = user.roles.some((r) => allowedMobileRoles.includes(r.role?.toLowerCase())) ||
                (user.workspaceRoleAssignments &&
                    user.workspaceRoleAssignments.some((a) => allowedMobileRoles.includes(a.role?.toLowerCase()))) ||
                (user.employees && user.employees.length > 0);
            if (!hasAllowedRole) {
                return res.status(403).json({
                    error: "Access denied. Your account does not have an active Employee, HR, or Tenant Administrator role.",
                    code: "MOBILE_ROLE_NOT_AUTHORIZED",
                });
            }
        }
        // 2. Tenant Workspace Host / Custom Domain isolation: user MUST belong to this specific workspace
        if (hostContext.type === "tenant" || hostContext.type === "custom_domain") {
            let resolvedTenant = req.resolvedTenant;
            if (!resolvedTenant && hostContext.type === "tenant") {
                const found = await prisma.tenant.findUnique({
                    where: { slug: hostContext.slug.toLowerCase() },
                    select: { id: true, name: true, slug: true },
                });
                if (found)
                    resolvedTenant = found;
            }
            else if (!resolvedTenant && hostContext.type === "custom_domain") {
                const foundDomain = await prisma.tenantDomain.findUnique({
                    where: { domain: hostContext.domain },
                    include: { tenant: { select: { id: true, name: true, slug: true } } },
                });
                if (foundDomain && foundDomain.status === "approved" && foundDomain.dnsStatus === "verified") {
                    resolvedTenant = foundDomain.tenant;
                }
            }
            if (!resolvedTenant) {
                return res.status(404).json({
                    error: "Workspace not found.",
                    code: "WORKSPACE_NOT_FOUND",
                });
            }
            const userTenantId = user.profile?.tenantId ||
                user.roles.find((r) => r.tenantId === resolvedTenant.id)?.tenantId ||
                user.workspaceRoleAssignments?.find((a) => a.tenantId === resolvedTenant.id)?.tenantId;
            if (userTenantId !== resolvedTenant.id) {
                return res.status(403).json({
                    error: "This account does not belong to this workspace.",
                    code: "TENANT_MISMATCH",
                });
            }
            // Check if employee's employment in this workspace is terminated (FIX-016: allow alumni_access restricted session)
            const matchingEmployee = user.employees?.find((e) => e.tenantId === resolvedTenant.id);
            if (matchingEmployee && matchingEmployee.status === "terminated") {
                const allowAlumni = await hasActiveAlumniPortalAccess(resolvedTenant.id, user.id);
                if (!allowAlumni) {
                    return res.status(403).json({
                        error: "Your employment has been terminated. Login access is disabled.",
                        code: "EMPLOYMENT_TERMINATED",
                    });
                }
                req._isAlumniPortalLogin = true;
            }
            // Check if employee account access is deactivated in this workspace
            const isSuperUser = user.roles.some((r) => r.role === "super_admin");
            const hasTenantRole = user.roles.some((r) => r.tenantId === resolvedTenant.id || r.tenantId === null) ||
                (user.workspaceRoleAssignments && user.workspaceRoleAssignments.some((a) => a.tenantId === resolvedTenant.id));
            if (!isSuperUser && !hasTenantRole && !req._isAlumniPortalLogin) {
                return res.status(403).json({
                    error: "Your login account for this workspace has been deactivated. Please contact your administrator.",
                    code: "ACCOUNT_DEACTIVATED",
                });
            }
        }
        // Also enforce terminated/inactive employee & deactivated account checks even on root-domain login/unlock
        const activeTargetTenantId = req.resolvedTenant?.id || user.profile?.tenantId || null;
        if (!isSuperUser && activeTargetTenantId) {
            const matchingEmployeeRoot = user.employees?.find((e) => e.tenantId === activeTargetTenantId);
            const empStatusLower = String(matchingEmployeeRoot?.status || "").toLowerCase();
            if (matchingEmployeeRoot && ["terminated", "inactive", "suspended", "exited"].includes(empStatusLower)) {
                const allowAlumni = empStatusLower !== "suspended" &&
                    (await hasActiveAlumniPortalAccess(activeTargetTenantId, user.id));
                if (!allowAlumni) {
                    return res.status(403).json({
                        error: "Your employment is not active. Login access is disabled.",
                        code: "EMPLOYMENT_TERMINATED",
                    });
                }
                req._isAlumniPortalLogin = true;
            }
            const hasAnyTenantRole = user.roles.some((r) => r.tenantId === activeTargetTenantId || r.tenantId === null) ||
                (user.workspaceRoleAssignments &&
                    user.workspaceRoleAssignments.some((a) => a.tenantId === activeTargetTenantId));
            const isDisabledByWorkspace = await (0, auth_1.isWorkspaceUserDisabled)(activeTargetTenantId, user.id);
            if ((!hasAnyTenantRole || isDisabledByWorkspace) && !req._isAlumniPortalLogin) {
                return res.status(403).json({
                    error: "Your login account for this workspace has been deactivated. Please contact your administrator.",
                    code: "ACCOUNT_DEACTIVATED",
                });
            }
        }
        // Tenant-Scoped IP Restriction Check on Login (Applies ONLY to this user's tenant; Super Admins & other tenants unaffected)
        const loginIsSuper = user.roles.some((r) => r.role === "super_admin");
        const loginTenantId = req.resolvedTenant?.id || user.profile?.tenantId || null;
        if (!loginIsSuper && loginTenantId) {
            const ipCheck = await (0, tenant_ip_restriction_service_1.checkTenantIpAccess)(loginTenantId, req, loginIsSuper);
            if (!ipCheck.allowed) {
                return res.status(403).json({
                    error: ipCheck.reason || "Login blocked by your organization's IP Restriction policy.",
                    code: "TENANT_IP_RESTRICTED",
                    clientIp: ipCheck.clientIp,
                });
            }
        }
        // Tenant-Approved Customer & Vendor Portal Login Enforcement (applies to both 2FA and non-2FA login)
        if (!loginIsSuper) {
            const preCheckRoles = await resolveEffectiveUserRoles(user, loginTenantId);
            const partnerApproval = await (0, partner_portal_auth_service_1.checkPartnerLoginApproval)({
                userId: user.id,
                email: user.email,
                tenantId: loginTenantId,
                effectiveRoles: preCheckRoles,
            });
            if (!partnerApproval.allowed) {
                return res.status(403).json({
                    error: partnerApproval.error || "Partner login requires workspace approval.",
                    code: partnerApproval.code || "PARTNER_APPROVAL_REQUIRED",
                });
            }
        }
        // ── 2FA Authentication Flow ──────────────────────────────────
        // FIX-082: Honor rememberMe boolean across direct login & 2FA verification (default true for backward compatibility)
        const rememberMe = req.body?.rememberMe !== false;
        // 1. If user has explicitly enrolled in TOTP 2FA (Authenticator App):
        if (user.twoFactorEnabled && user.twoFactorSecret) {
            const mfaToken = (0, jwt_1.generateMfaToken)({ userId: user.id, email: user.email, method: "totp", rememberMe });
            return res.json({
                requires2FA: true,
                isSetup: false,
                twoFactorMethod: "TOTP",
                mfaToken,
                email: user.email,
                maskedEmail: (0, otp_1.maskEmail)(user.email),
                message: "Two-Factor Authentication is active. Please enter the 6-digit code from your authenticator app or backup code.",
            });
        }
        // 2. If user has explicitly enabled Email OTP 2FA:
        if (user.twoFactorEnabled) {
            const { otp } = await (0, otp_1.createOrReplaceOtp)(user.id);
            const emailResult = await (0, email_1.sendTwoFactorOtpEmail)({
                toEmail: user.email,
                otp,
                fullName: user.profile?.fullName || undefined,
                isSetup: false,
            });
            if (!emailResult.success) {
                console.warn(`[2FA OTP] Email dispatch to ${(0, otp_1.maskEmail)(user.email)} failed: ${emailResult.error}`);
                if (process.env.NODE_ENV !== "production")
                    console.log(`[DEV ONLY][2FA LOGIN CODE] ${(0, otp_1.maskEmail)(user.email)}: [${otp}]`);
            }
            const mfaToken = (0, jwt_1.generateMfaToken)({ userId: user.id, email: user.email, rememberMe });
            return res.json({
                requires2FA: true,
                isSetup: false,
                twoFactorMethod: "EMAIL_OTP",
                mfaToken,
                email: user.email,
                maskedEmail: (0, otp_1.maskEmail)(user.email),
                message: "A 6-digit verification code has been sent to your email.",
                devOtp: process.env.NODE_ENV !== "production" ? otp : undefined,
            });
        }
        // 3. User does NOT have 2FA enabled. Check if mandatory 2FA is bypassed via env (e.g. staging or SMTP disabled)
        const is2faDisabled = process.env.ENABLE_2FA === "false" || process.env.MANDATORY_2FA === "false";
        if (is2faDisabled) {
            const userTenantId = user.profile?.tenantId || user.roles.find((r) => r.tenantId)?.tenantId;
            const isAlumniOnlyLogin = Boolean(req._isAlumniPortalLogin);
            const roles = isAlumniOnlyLogin ? ["alumni"] : await resolveEffectiveUserRoles(user, userTenantId);
            // Generate device session and refresh token
            let sessionResult = null;
            try {
                const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
                const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
                sessionResult = await (0, device_session_service_1.createDeviceSession)({
                    userId: user.id,
                    tenantId: userTenantId || null,
                    ipAddress: clientIp,
                    userAgent: req.headers["user-agent"],
                    rememberMe,
                });
            }
            catch (err) {
                console.warn("[DeviceSession] Non-fatal session create failure:", err.message);
            }
            const { token, pqcProof } = (0, jwt_1.issueHybridSessionToken)({
                userId: user.id,
                email: user.email,
                tenantId: user.profile?.tenantId,
                roles,
                sessionId: sessionResult?.sessionId,
                ...(isAlumniOnlyLogin ? { alumniOnly: true } : {}),
            });
            await (0, login_history_service_1.recordLoginHistory)(req, user.id, user.id);
            (0, auth_cookies_1.setAuthCookies)(res, token, sessionResult?.refreshToken, req, { rememberMe });
            // Resolve user's tenant for post-login workspace redirection (Flow 1 & Flow 2)
            // Super admin users MUST stay on root platform domain and never be redirected to tenant subdomains
            let workspaceUrl;
            let tenantSlug;
            const isSuperAdminUser = roles.includes("super_admin") || Boolean(isSuperPortal);
            const effectiveTenantId = !isSuperAdminUser ? userTenantId : undefined;
            let tenantRecord = null;
            if (effectiveTenantId) {
                tenantRecord = await prisma.tenant.findUnique({
                    where: { id: effectiveTenantId },
                    select: { id: true, slug: true, name: true, isOnboarded: true },
                });
                if (tenantRecord?.slug) {
                    tenantSlug = tenantRecord.slug;
                    // If login occurred on an active custom domain host, retain custom domain URL
                    if (hostContext?.type === "custom_domain" && hostContext.domain) {
                        workspaceUrl = (0, workspace_host_1.getCustomDomainUrl)(hostContext.domain);
                    }
                    else {
                        // Check if tenant has an active primary custom domain
                        const primaryCustomDomain = await prisma.tenantDomain.findFirst({
                            where: {
                                tenantId: effectiveTenantId,
                                status: "approved",
                                dnsStatus: "verified",
                                isPrimary: true,
                            },
                            select: { domain: true },
                        });
                        if (primaryCustomDomain?.domain) {
                            workspaceUrl = (0, workspace_host_1.getCustomDomainUrl)(primaryCustomDomain.domain);
                        }
                        else {
                            const reqHost = (0, workspace_host_1.getEffectiveRequestHost)(req.headers).split(":")[0].toLowerCase();
                            const derivedBase = !process.env.BASE_DOMAIN &&
                                reqHost &&
                                reqHost !== "localhost" &&
                                reqHost !== "127.0.0.1" &&
                                !reqHost.endsWith(".vercel.app")
                                ? reqHost.startsWith("www.")
                                    ? reqHost.slice(4)
                                    : reqHost.split(".").length >= 3
                                        ? reqHost.split(".").slice(1).join(".")
                                        : reqHost
                                : undefined;
                            workspaceUrl = (0, workspace_host_1.getWorkspaceUrl)(tenantRecord.slug, undefined, derivedBase);
                        }
                    }
                }
            }
            const canCompleteOnboarding = roles.some((r) => ["tenant_admin", "workspace_admin", "organization_admin", "admin", "owner"].includes(String(r).toLowerCase()));
            const requiresOnboarding = Boolean(!isSuperAdminUser && tenantRecord && !tenantRecord.isOnboarded && canCompleteOnboarding);
            const matchingEmployee = user.employees?.find((e) => e.tenantId === effectiveTenantId) || user.employees?.[0];
            const matchingAssignment = user.workspaceRoleAssignments?.find((a) => a.tenantId === effectiveTenantId) || user.workspaceRoleAssignments?.[0];
            const resolvedDesignation = matchingEmployee?.designation?.name ||
                matchingEmployee?.position ||
                matchingAssignment?.role?.name ||
                (roles.includes("hr_admin")
                    ? "HR Administrator"
                    : roles.includes("tenant_admin")
                        ? "Organization Administrator"
                        : roles.includes("customer") || roles.includes("client")
                            ? "Customer"
                            : roles.includes("vendor")
                                ? "Vendor"
                                : roles.includes("manager")
                                    ? "Team Manager"
                                    : "Employee");
            const enhancedProfile = {
                ...user.profile,
                designation: resolvedDesignation,
                position: matchingEmployee?.position || resolvedDesignation,
                department: matchingEmployee?.department?.name || null,
            };
            // Ensure fresh /auth/me payload after login/unlock & resolve authoritative Role-API dashboard/modes
            (0, auth_me_cache_1.invalidateAuthMeCache)(user.id, userTenantId || undefined);
            let loginRoleNav = {};
            if (typeof prisma?.tenantSubscription?.findFirst === "function") {
                try {
                    const syntheticReq = {
                        ...req,
                        user: {
                            userId: user.id,
                            email: user.email,
                            tenantId: effectiveTenantId || undefined,
                            roles,
                            isImpersonating: false,
                            pqcVerified: Boolean(req.pqcTransport?.verified),
                            pqcAlg: pqc_crypto_1.PQC_SIG_ALGORITHM,
                            pqcKid: pqcProof.keyId,
                        },
                        tenantId: effectiveTenantId || undefined,
                    };
                    const resolvedMe = await resolveAuthMePayload(syntheticReq, { bypassCache: true });
                    if (resolvedMe?.payload) {
                        loginRoleNav = {
                            defaultDashboardRoute: resolvedMe.payload.defaultDashboardRoute,
                            workspaceModes: resolvedMe.payload.workspaceModes,
                            workspaceRole: resolvedMe.payload.workspaceRole,
                            requiresOnboarding: resolvedMe.payload.requiresOnboarding,
                            onboardingStatus: resolvedMe.payload.onboardingStatus,
                            onboardingRoute: resolvedMe.payload.onboardingRoute,
                            tourStatus: resolvedMe.payload.tourStatus,
                        };
                    }
                }
                catch {
                    // Non-fatal fallback for lightweight mocked test environments
                }
            }
            const effectiveRequiresOnboarding = typeof loginRoleNav.requiresOnboarding === "boolean"
                ? loginRoleNav.requiresOnboarding
                : requiresOnboarding;
            return res.json({
                success: true,
                token,
                pqcProof,
                authSecurity: {
                    protocol: pqc_crypto_1.PQC_PROTOCOL_VERSION,
                    kem: pqc_crypto_1.PQC_KEM_ALGORITHM,
                    sig: pqc_crypto_1.PQC_SIG_ALGORITHM,
                    kdf: passwordKdf,
                    transportEncrypted: Boolean(req.pqcTransport?.verified),
                    keyId: pqcProof.keyId,
                },
                refreshToken: sessionResult?.refreshToken,
                sessionId: sessionResult?.sessionId,
                user: {
                    id: user.id,
                    email: user.email,
                    profile: enhancedProfile,
                    designation: resolvedDesignation,
                    roles,
                    workspaceRole: loginRoleNav.workspaceRole ?? matchingAssignment?.role ?? null,
                },
                roles,
                workspaceRole: loginRoleNav.workspaceRole ?? matchingAssignment?.role ?? null,
                defaultDashboardRoute: isAlumniOnlyLogin ? "/me/alumni" : loginRoleNav.defaultDashboardRoute,
                workspaceModes: isAlumniOnlyLogin ? [] : loginRoleNav.workspaceModes,
                alumniOnly: isAlumniOnlyLogin || undefined,
                tenantSlug,
                workspaceUrl,
                isOnboarded: tenantRecord?.isOnboarded ?? true,
                requiresOnboarding: effectiveRequiresOnboarding,
                onboardingStatus: loginRoleNav.onboardingStatus || (effectiveRequiresOnboarding ? "PASSWORD_CONFIGURED" : "COMPLETED"),
                onboardingRoute: loginRoleNav.onboardingRoute || (effectiveRequiresOnboarding ? "/onboarding/personal-profile" : "/tenant/dashboard"),
                tourStatus: loginRoleNav.tourStatus || "not_started",
                message: req._authFlowMode === "unlock" ? "Session unlocked successfully!" : "Signed in successfully!",
            });
        }
        // Mandatory Email OTP Two-Factor Authentication on EVERY login
        const isSetup = !user.twoFactorEnabled;
        const { otp } = await (0, otp_1.createOrReplaceOtp)(user.id);
        const emailResult = await (0, email_1.sendTwoFactorOtpEmail)({
            toEmail: user.email,
            otp,
            fullName: user.profile?.fullName || undefined,
            isSetup,
        });
        if (!emailResult.success) {
            console.warn(`âš ï¸ [2FA OTP] Email dispatch to ${user.email} failed: ${emailResult.error}`);
            if (process.env.NODE_ENV === "development" && process.env.DEBUG_OTP_LOGS === "true") {
                console.log(`[DEV ONLY][2FA LOGIN CODE] ${(0, otp_1.maskEmail)(user.email)}: [${otp}]`);
            }
        }
        const mfaToken = (0, jwt_1.generateMfaToken)({ userId: user.id, email: user.email, rememberMe });
        // Return temporary 2FA state - NO full session token issued before OTP verification
        return res.json({
            requires2FA: true,
            isSetup,
            mfaToken,
            email: user.email,
            maskedEmail: (0, otp_1.maskEmail)(user.email),
            twoFactorMethod: "EMAIL_OTP",
            emailSent: emailResult.success,
            emailError: emailResult.error || undefined,
            // PENTEST-006: NEVER leak plaintext 2FA OTP in production responses even when SMTP delivery fails
            devOtp: process.env.NODE_ENV !== "production" ? otp : undefined,
            message: emailResult.success
                ? (isSetup
                    ? "2FA Setup Required: A 6-digit verification code has been sent to your registered email."
                    : "A 6-digit verification code has been sent to your registered email.")
                : `Verification code generated, but email delivery encountered an issue (${emailResult.error}). Please check server logs or SMTP settings.`,
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0].message });
        }
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Internal server error" });
    }
};
// POST /api/auth/login
exports.authRouter.post("/login", ...security_hardening_middleware_1.authCredentialRateLimiter, unwrapPqcAuthEnvelope, (0, turnstile_middleware_1.requireTurnstile)((req) => req.body?.portal === "super" || req.headers["x-auth-portal"] === "super"
    ? "super_login"
    : "login"), loginHandler);
// POST /api/auth/super-login (Dedicated Super Admin entry point)
exports.authRouter.post("/super-login", ...security_hardening_middleware_1.authCredentialRateLimiter, unwrapPqcAuthEnvelope, (req, _res, next) => {
    req.body = req.body || {};
    req.body.portal = "super";
    next();
}, (0, turnstile_middleware_1.requireTurnstile)("super_login"), loginHandler);
// POST /api/auth/forgot-password
exports.authRouter.post("/forgot-password", ...security_hardening_middleware_1.authCredentialRateLimiter, (0, turnstile_middleware_1.requireTurnstile)("forgot_password", { allowLegacyMobileHeader: true }), async (req, res) => {
    try {
        const { email } = forgotPasswordSchema.parse(req.body);
        const normalizedEmail = email.toLowerCase().trim();
        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            include: { profile: true, roles: true },
        });
        // PWD-001 & Enumeration Resistance: Return generic success response even if user is not found
        if (!user) {
            return res.json({
                success: true,
                message: "If an account with that email exists, password reset instructions have been dispatched.",
                maskedEmail: (0, otp_1.maskEmail)(normalizedEmail),
            });
        }
        let tenantName;
        if (user.profile?.tenantId) {
            const tenant = await prisma.tenant.findUnique({ where: { id: user.profile.tenantId } });
            tenantName = tenant?.name;
        }
        // Generate secure cryptographically random one-time token
        const rawToken = crypto_1.default.randomBytes(32).toString("hex");
        const tokenHash = crypto_1.default.createHash("sha256").update(rawToken).digest("hex");
        const tokenId = crypto_1.default.randomUUID();
        const expiryMinutes = 60;
        const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);
        // Invalidate existing unused tokens for this user and store new token in DB
        try {
            await prisma.$executeRawUnsafe(`UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`, user.id);
            await prisma.$executeRawUnsafe(`INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`, tokenId, user.id, tokenHash, expiresAt);
        }
        catch (dbErr) {
            console.error("âš ï¸ Failed to store reset token in password_reset_tokens table:", dbErr);
        }
        // Also generate purpose-scoped backup OTP for backward compatibility with 6-digit code UI
        const { otp } = await (0, otp_1.createOrReplaceOtp)(user.id, "password_reset");
        // Determine reset link destination based on portal context and role
        const origin = req.headers.origin ||
            (req.headers.referer ? new URL(req.headers.referer).origin : "") ||
            `http://${(0, workspace_host_1.getEffectiveRequestHost)(req.headers)}`;
        const isSuperPortal = Boolean((req.headers.referer && req.headers.referer.includes("/super06")) ||
            user.roles?.some((r) => r.role === "super_admin" || r.role === "SUPER_ADMIN"));
        const resetBasePath = isSuperPortal ? "/super06" : "/auth";
        const resetUrl = `${origin}${resetBasePath}?mode=reset&token=${rawToken}&email=${encodeURIComponent(user.email)}`;
        // Dispatch email loading PASSWORD_RESET template with OTP (5 min TTL) & reset link
        const emailResult = await (0, email_1.sendPasswordResetEmail)({
            toEmail: user.email,
            userName: user.profile?.fullName || user.email.split("@")[0],
            resetUrl,
            otp,
            expiryMinutes: otp_1.OTP_EXPIRY_MINUTES,
            tenantId: user.profile?.tenantId ?? undefined,
            companyName: tenantName,
            scope: isSuperPortal ? "PLATFORM" : user.profile?.tenantId ? "TENANT" : "PLATFORM",
        });
        if (process.env.NODE_ENV === "development" && process.env.DEBUG_OTP_LOGS === "true") {
            console.log(`[PASSWORD RESET LINK] (DEV DEBUG) Generated for ${user.email}: ${resetUrl}`);
            console.log(`[PASSWORD RESET CODE] (DEV DEBUG) OTP for ${user.email}: [${otp}]`);
        }
        return res.json({
            success: true,
            message: "If an account with that email exists, password reset instructions have been dispatched.",
            maskedEmail: (0, otp_1.maskEmail)(user.email),
            resetUrl: process.env.NODE_ENV !== "production" ? resetUrl : undefined,
            previewCode: process.env.NODE_ENV !== "production" ? otp : undefined,
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0].message });
        }
        return res.status(500).json({ error: err.message || "Failed to process forgot password request." });
    }
});
const verifyResetOtpSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    code: zod_1.z.string().min(4).max(10),
});
// POST /api/auth/verify-reset-otp
exports.authRouter.post("/verify-reset-otp", ...security_hardening_middleware_1.authCredentialRateLimiter, (0, turnstile_middleware_1.requireTurnstile)("verify_reset_otp", { allowLegacyMobileHeader: true }), async (req, res) => {
    try {
        const { email, code } = verifyResetOtpSchema.parse(req.body);
        const normalizedEmail = email.toLowerCase().trim();
        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
        });
        // Anti-enumeration: return identical 400 response whether account exists or OTP is invalid
        if (!user) {
            return res.status(400).json({
                error: "Invalid or expired verification code. Please check and try again.",
                code: "INVALID_OTP",
            });
        }
        const verification = await (0, otp_1.verifyOtpCode)(user.id, code, "password_reset");
        if (!verification.valid) {
            return res.status(400).json({
                error: verification.error || "Invalid or expired verification code. Please check and try again.",
                code: "INVALID_OTP",
            });
        }
        // Generate verified one-time reset token valid for 15 minutes
        const rawToken = crypto_1.default.randomBytes(32).toString("hex");
        const tokenHash = crypto_1.default.createHash("sha256").update(rawToken).digest("hex");
        const tokenId = crypto_1.default.randomUUID();
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
        try {
            await prisma.$executeRawUnsafe(`INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`, tokenId, user.id, tokenHash, expiresAt);
        }
        catch (err) {
            console.error("Failed to insert verified reset token:", err);
        }
        return res.json({
            success: true,
            valid: true,
            resetToken: rawToken,
            message: "Verification code verified successfully. Please set your new password.",
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0].message });
        }
        return res.status(500).json({ error: err.message || "Failed to verify reset code." });
    }
});
// POST /api/auth/reset-password
exports.authRouter.post("/reset-password", ...security_hardening_middleware_1.authCredentialRateLimiter, async (req, res) => {
    try {
        const { email, code, token, newPassword } = resetPasswordSchema.parse(req.body);
        const normalizedEmail = email.toLowerCase().trim();
        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
        });
        if (!user) {
            return res.status(400).json({ error: "Invalid password reset request." });
        }
        // Token-based validation (primary) or OTP code validation (fallback)
        if (token) {
            const tokenHash = crypto_1.default.createHash("sha256").update(token.trim()).digest("hex");
            const tokenRecords = await prisma.$queryRawUnsafe(`SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > NOW() LIMIT 1`, tokenHash, user.id);
            if (!tokenRecords || tokenRecords.length === 0) {
                return res.status(400).json({
                    error: "This password reset link is invalid, expired, or has already been used. Please request a new link.",
                });
            }
            // Consume token immediately (one-time use)
            await prisma.$executeRawUnsafe(`UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1`, tokenRecords[0].id);
        }
        else if (code) {
            const verification = await (0, otp_1.verifyOtpCode)(user.id, code, "password_reset");
            if (!verification.valid) {
                return res.status(400).json({ error: verification.error || "Invalid or expired reset code." });
            }
        }
        else {
            return res.status(400).json({ error: "Either a valid reset token or verification code is required." });
        }
        // Invalidate any other active reset tokens for this user
        await prisma.$executeRawUnsafe(`UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`, user.id).catch(() => { });
        // Update password hash
        const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(newPassword);
        await prisma.user.update({
            where: { id: user.id },
            data: { passwordHash },
        });
        // PWD-003: Invalidate ALL active device sessions & auth caches for this user
        await (0, device_session_service_1.revokeAllSessions)(user.id).catch((revErr) => {
            console.warn("[ResetPassword] revokeAllSessions warning:", revErr.message);
        });
        (0, auth_1.invalidateAuthCache)(user.id);
        (0, auth_me_cache_1.invalidateAuthMeCache)(user.id);
        // Send Password Changed confirmation notification email
        const origin = req.headers.origin ||
            (req.headers.referer ? new URL(req.headers.referer).origin : "") ||
            `http://${(0, workspace_host_1.getEffectiveRequestHost)(req.headers)}`;
        await (0, email_1.sendPasswordChangedEmail)({
            toEmail: user.email,
            userName: user.profile?.fullName || user.email.split("@")[0],
            changedAt: new Date().toUTCString(),
            loginUrl: `${origin}/login`,
        }).catch((emailErr) => {
            console.warn("[ResetPassword] password changed email warning:", emailErr.message);
        });
        return res.json({
            success: true,
            message: "Password has been successfully updated. All active sessions have been terminated. You can now sign in with your new credentials.",
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0].message });
        }
        return res.status(500).json({ error: err.message || "Failed to reset password." });
    }
});
// POST /api/auth/verify-email
exports.authRouter.post("/verify-email", ...security_hardening_middleware_1.authCredentialRateLimiter, async (req, res) => {
    try {
        const { email, code, token, companyName, slug } = verifyEmailSchema.parse(req.body);
        const normalizedEmail = email.toLowerCase().trim();
        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            include: {
                profile: { include: { tenant: { include: { subscription: true } } } },
                roles: true,
            },
        });
        // Anti-enumeration: return uniform 400 instead of 404 when email does not exist
        if (!user) {
            return res.status(400).json({
                error: "This email verification link or code is invalid, expired, or has already been used.",
                code: "INVALID_VERIFICATION",
            });
        }
        // 1. Verify token or code
        let isVerified = false;
        if (token) {
            const tokenHash = crypto_1.default.createHash("sha256").update(token.trim()).digest("hex");
            const verificationKey = `verify:${tokenHash}`;
            const tokenRecords = await prisma.$queryRawUnsafe(`SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > NOW() LIMIT 1`, verificationKey, user.id);
            if (tokenRecords && tokenRecords.length > 0) {
                await prisma.$executeRawUnsafe(`UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1`, tokenRecords[0].id);
                isVerified = true;
            }
        }
        if (!isVerified && code) {
            const verification = await (0, otp_1.verifyOtpCode)(user.id, code, "email_verify");
            if (verification.valid) {
                isVerified = true;
                await prisma.$executeRawUnsafe(`UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND token_hash LIKE 'verify:%' AND used_at IS NULL`, user.id).catch(() => { });
            }
            else if (!token) {
                return res.status(400).json({ error: verification.error || "Invalid or expired verification code." });
            }
        }
        if (!isVerified) {
            return res.status(400).json({
                error: "This email verification link or code is invalid, expired, or has already been used.",
                code: "INVALID_VERIFICATION",
            });
        }
        // 2. Existing tenant workspace is mandatory (public signup provisioning is disabled)
        let tenantId = user.profile?.tenantId;
        if (!tenantId || !user.profile?.tenant) {
            return res.status(403).json({
                error: "Public signup is disabled. Your organization must be provisioned by a Platform Super Administrator.",
                code: "SIGNUP_DISABLED",
            });
        }
        const provisionResult = {
            tenant: user.profile.tenant,
            subscription: user.profile.tenant.subscription,
            trialEndsAt: user.profile.tenant.subscription?.trialEndsAt || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        };
        const roles = await resolveEffectiveUserRoles(user, tenantId);
        // 3. Issue authenticated session
        let sessionResult = null;
        try {
            const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
            const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
            sessionResult = await (0, device_session_service_1.createDeviceSession)({
                userId: user.id,
                tenantId,
                ipAddress: clientIp,
                userAgent: req.headers["user-agent"],
            });
        }
        catch (err) {
            console.warn("[VerifyEmail] Device session create warning:", err.message);
        }
        const authToken = (0, jwt_1.generateToken)({
            userId: user.id,
            email: user.email,
            tenantId,
            roles,
            sessionId: sessionResult?.sessionId,
        });
        const origin = req.headers.origin ||
            (req.headers.referer ? new URL(req.headers.referer).origin : "") ||
            `http://${(0, workspace_host_1.getEffectiveRequestHost)(req.headers)}`;
        // 4. Dispatch Welcome and Trial Activated emails
        await (0, email_1.sendWelcomeEmail)({
            toEmail: user.email,
            userName: user.profile?.fullName || user.email.split("@")[0],
            companyName: provisionResult.tenant.name,
            workspaceUrl: (0, workspace_host_1.getWorkspaceUrl)(provisionResult.tenant.slug),
            loginUrl: `${origin}/login`,
            trialDays: 14,
            tenantId,
        }).catch((wErr) => console.warn("[VerifyEmail] welcome mail warning:", wErr.message));
        await (0, email_1.sendTrialActivatedEmail)({
            toEmail: user.email,
            adminName: user.profile?.fullName || user.email.split("@")[0],
            companyName: provisionResult.tenant.name,
            trialEndsAt: provisionResult.trialEndsAt.toISOString(),
            trialDays: 14,
            dashboardUrl: `${(0, workspace_host_1.getWorkspaceUrl)(provisionResult.tenant.slug)}/tenant/dashboard`,
            tenantId,
        }).catch((tErr) => console.warn("[VerifyEmail] trial activated warning:", tErr.message));
        return res.json({
            success: true,
            message: "Email address verified successfully! Welcome to MasterHRMS.",
            token: authToken,
            user: {
                id: user.id,
                email: user.email,
                profile: user.profile,
                roles,
            },
            tenant: {
                id: provisionResult.tenant.id,
                name: provisionResult.tenant.name,
                slug: provisionResult.tenant.slug,
            },
            workspaceUrl: (0, workspace_host_1.getWorkspaceUrl)(provisionResult.tenant.slug),
            subscription: {
                status: provisionResult.subscription?.status || "trialing",
                trialEndsAt: provisionResult.trialEndsAt,
            },
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0].message });
        }
        return res.status(500).json({ error: err.message || "Failed to verify email." });
    }
});
// POST /api/auth/resend-verification
exports.authRouter.post("/resend-verification", ...security_hardening_middleware_1.authCredentialRateLimiter, (0, turnstile_middleware_1.requireTurnstile)("resend_verification"), async (req, res) => {
    try {
        const { email } = forgotPasswordSchema.parse(req.body);
        const normalizedEmail = email.toLowerCase().trim();
        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            include: { profile: true },
        });
        // Anti-enumeration: return uniform 200 response even when user does not exist
        if (!user) {
            return res.json({
                success: true,
                message: "If an account with that email exists, a fresh verification code and link have been dispatched.",
                maskedEmail: (0, otp_1.maskEmail)(normalizedEmail),
                cooldownSeconds: 30,
            });
        }
        // Cooldown check (30s)
        const eligibility = await (0, otp_1.checkResendEligibility)(user.id);
        if (!eligibility.allowed) {
            return res.status(429).json({
                error: `Please wait ${eligibility.secondsRemaining} second${eligibility.secondsRemaining === 1 ? "" : "s"} before requesting a new verification code.`,
                secondsRemaining: eligibility.secondsRemaining,
            });
        }
        // Generate fresh token and code
        const rawToken = crypto_1.default.randomBytes(32).toString("hex");
        const tokenHash = crypto_1.default.createHash("sha256").update(rawToken).digest("hex");
        const verificationKey = `verify:${tokenHash}`;
        const tokenId = crypto_1.default.randomUUID();
        const tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await prisma.$executeRawUnsafe(`INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`, tokenId, user.id, verificationKey, tokenExpiresAt).catch(() => { });
        const { otp } = await (0, otp_1.createOrReplaceOtp)(user.id, "email_verify");
        const origin = req.headers.origin ||
            (req.headers.referer ? new URL(req.headers.referer).origin : "") ||
            `http://${(0, workspace_host_1.getEffectiveRequestHost)(req.headers)}`;
        const verificationUrl = `${origin}/auth?mode=verify&token=${rawToken}&email=${encodeURIComponent(user.email)}`;
        await (0, email_1.sendEmailVerificationEmail)({
            toEmail: user.email,
            userName: user.profile?.fullName || user.email.split("@")[0],
            verificationUrl,
            otpCode: otp,
            expiryMinutes: otp_1.OTP_EXPIRY_MINUTES,
        });
        return res.json({
            success: true,
            message: "A fresh verification code and link have been dispatched to your email.",
            maskedEmail: (0, otp_1.maskEmail)(user.email),
            cooldownSeconds: 30,
            previewToken: process.env.NODE_ENV !== "production" ? rawToken : undefined,
            previewCode: process.env.NODE_ENV !== "production" ? otp : undefined,
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0].message });
        }
        return res.status(500).json({ error: err.message || "Failed to resend verification code." });
    }
});
/**
 * -------------------------------------------------------------
 * 2FA ENDPOINTS (EMAIL OTP & SECURITY)
 * -------------------------------------------------------------
 */
// POST /api/auth/2fa/verify-login
exports.authRouter.post("/2fa/verify-login", ...security_hardening_middleware_1.authCredentialRateLimiter, unwrapPqcAuthEnvelope, async (req, res) => {
    try {
        const { mfaToken, code } = req.body;
        if (!mfaToken || !code) {
            return res.status(400).json({ error: "MFA session token and 6-digit verification code are required." });
        }
        let payload;
        try {
            payload = (0, jwt_1.verifyMfaToken)(mfaToken);
        }
        catch {
            return res.status(401).json({ error: "2FA session has expired. Please sign in again." });
        }
        const user = await prisma.user.findUnique({
            where: { id: payload.userId },
            include: {
                profile: {
                    include: {
                        tenant: true,
                    },
                },
                roles: true,
                employees: {
                    select: {
                        id: true,
                        tenantId: true,
                        status: true,
                        position: true,
                        designation: { select: { id: true, name: true } },
                        department: { select: { id: true, name: true } },
                    },
                },
                workspaceRoleAssignments: true,
            },
        });
        if (!user) {
            return res.status(400).json({ error: "User account not found." });
        }
        // Verify submitted code: check RFC 6238 TOTP / Backup code first, then fall back to Email OTP
        let isCodeValid = false;
        let verificationError = "Invalid verification code.";
        if (user.twoFactorSecret) {
            const totpResult = await two_factor_service_1.TwoFactorService.verifyTotpOrBackup(user.id, String(code));
            if (totpResult.valid) {
                isCodeValid = true;
            }
            else {
                verificationError = totpResult.error || "Invalid 2FA code or backup code.";
                if (totpResult.rateLimited) {
                    return res.status(429).json({ error: totpResult.error });
                }
            }
        }
        if (!isCodeValid) {
            const emailOtpVerification = await (0, otp_1.verifyOtpCode)(user.id, String(code));
            if (emailOtpVerification.valid) {
                isCodeValid = true;
            }
            else if (!user.twoFactorSecret) {
                verificationError = emailOtpVerification.error || "Invalid verification code.";
            }
        }
        if (!isCodeValid) {
            return res.status(400).json({ error: verificationError });
        }
        // â”€â”€ Host-Scoped Authentication Enforcement for 2FA Completion â”€â”€
        const rawHost = (0, workspace_host_1.getEffectiveRequestHost)(req.headers);
        const hostContext = req.hostContext || (0, workspace_host_1.resolveHostContext)(rawHost);
        if (hostContext.type === "tenant" || hostContext.type === "custom_domain") {
            const hasSuperPortalSignal = req.headers["x-auth-portal"] === "super" || req.body.portal === "super";
            if (hasSuperPortalSignal) {
                return res.status(404).json({
                    error: "Not Found",
                    code: "NOT_FOUND",
                });
            }
        }
        const isSuperPortal = hostContext.type === "super" ||
            req.headers["x-auth-portal"] === "super" ||
            req.body.portal === "super";
        // Enforcement of Super Admin / Tenant Login Separation:
        if (!isSuperPortal) {
            const isPlatformSuperAdmin = user.roles.some((r) => r.role === "super_admin" && !r.tenantId);
            if (isPlatformSuperAdmin) {
                // Platform Super Admin must NOT authenticate via normal /login endpoint.
                // Return generic 401 without leaking identity or super admin existence.
                return res.status(401).json({ error: "Invalid email or password." });
            }
        }
        if (isSuperPortal) {
            const isSuper = user.roles.some((r) => r.role === "super_admin");
            if (!isSuper) {
                return res.status(403).json({
                    error: "Access denied. Only Super Administrators can log in through this portal.",
                    code: "SUPER_ADMIN_ONLY",
                });
            }
        }
        if (hostContext.type === "tenant" || hostContext.type === "custom_domain") {
            let resolvedTenant = req.resolvedTenant;
            if (!resolvedTenant && hostContext.type === "tenant") {
                const found = await prisma.tenant.findUnique({
                    where: { slug: hostContext.slug.toLowerCase() },
                    select: { id: true, name: true, slug: true },
                });
                if (found)
                    resolvedTenant = found;
            }
            else if (!resolvedTenant && hostContext.type === "custom_domain") {
                const foundDomain = await prisma.tenantDomain.findUnique({
                    where: { domain: hostContext.domain },
                    include: { tenant: { select: { id: true, name: true, slug: true } } },
                });
                if (foundDomain && foundDomain.status === "approved" && foundDomain.dnsStatus === "verified") {
                    resolvedTenant = foundDomain.tenant;
                }
            }
            if (!resolvedTenant) {
                return res.status(404).json({
                    error: "Workspace not found.",
                    code: "WORKSPACE_NOT_FOUND",
                });
            }
            const userTenantId = user.profile?.tenantId ||
                user.roles.find((r) => r.tenantId === resolvedTenant.id)?.tenantId ||
                user.workspaceRoleAssignments?.find((a) => a.tenantId === resolvedTenant.id)?.tenantId;
            if (userTenantId !== resolvedTenant.id) {
                return res.status(403).json({
                    error: "This account does not belong to this workspace.",
                    code: "TENANT_MISMATCH",
                });
            }
        }
        // If first-time 2FA setup, mark enabled and record confirmation timestamp
        const wasSetup = !user.twoFactorEnabled;
        if (wasSetup) {
            await prisma.user.update({
                where: { id: user.id },
                data: {
                    twoFactorEnabled: true,
                    twoFactorConfirmedAt: new Date(),
                },
            });
        }
        // Create full authenticated session token & device session
        const userTenantId = user.profile?.tenantId || user.roles.find((r) => r.tenantId)?.tenantId;
        const empFor2fa = userTenantId && prisma?.employee?.findFirst
            ? await prisma.employee
                .findFirst({ where: { tenantId: userTenantId, userId: user.id }, select: { status: true } })
                .catch(() => null)
            : null;
        const empStatus2fa = String(empFor2fa?.status || "").toLowerCase();
        let isAlumniOnly2fa = false;
        if (["terminated", "inactive", "exited"].includes(empStatus2fa)) {
            isAlumniOnly2fa = await hasActiveAlumniPortalAccess(userTenantId, user.id);
            if (!isAlumniOnly2fa) {
                return res.status(403).json({
                    error: "Your employment is not active. Login access is disabled.",
                    code: "EMPLOYMENT_TERMINATED",
                });
            }
        }
        const roles = isAlumniOnly2fa ? ["alumni"] : await resolveEffectiveUserRoles(user, userTenantId);
        const rememberMe2fa = payload?.rememberMe !== false;
        let sessionResult = null;
        try {
            const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
            const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
            sessionResult = await (0, device_session_service_1.createDeviceSession)({
                userId: user.id,
                tenantId: userTenantId || null,
                ipAddress: clientIp,
                userAgent: req.headers["user-agent"],
                rememberMe: rememberMe2fa,
            });
        }
        catch (err) {
            console.warn("[DeviceSession] 2FA session creation fallback:", err.message);
        }
        const { token, pqcProof } = (0, jwt_1.issueHybridSessionToken)({
            userId: user.id,
            email: user.email,
            tenantId: user.profile?.tenantId,
            roles,
            sessionId: sessionResult?.sessionId,
            ...(isAlumniOnly2fa ? { alumniOnly: true } : {}),
        });
        await (0, login_history_service_1.recordLoginHistory)(req, user.id, user.id);
        (0, auth_cookies_1.setAuthCookies)(res, token, sessionResult?.refreshToken, req, { rememberMe: rememberMe2fa });
        // Resolve user's tenant for post-login workspace redirection (Flow 1 & Flow 2)
        // Super admin users MUST stay on root platform domain and never be redirected to tenant subdomains
        let workspaceUrl;
        let tenantSlug;
        const isSuperAdminUser = roles.includes("super_admin") || Boolean(isSuperPortal);
        const effectiveTenantId = !isSuperAdminUser ? userTenantId : undefined;
        let tenantRecord2fa = null;
        if (effectiveTenantId) {
            tenantRecord2fa = await prisma.tenant.findUnique({
                where: { id: effectiveTenantId },
                select: { id: true, slug: true, name: true, isOnboarded: true },
            });
            if (tenantRecord2fa?.slug) {
                tenantSlug = tenantRecord2fa.slug;
                if (hostContext.type === "custom_domain" && hostContext.domain) {
                    workspaceUrl = (0, workspace_host_1.getCustomDomainUrl)(hostContext.domain);
                }
                else {
                    const primaryCustomDomain = await prisma.tenantDomain.findFirst({
                        where: {
                            tenantId: effectiveTenantId,
                            status: "approved",
                            dnsStatus: "verified",
                            isPrimary: true,
                        },
                        select: { domain: true },
                    });
                    if (primaryCustomDomain?.domain) {
                        workspaceUrl = (0, workspace_host_1.getCustomDomainUrl)(primaryCustomDomain.domain);
                    }
                    else {
                        const reqHost = (0, workspace_host_1.getEffectiveRequestHost)(req.headers).split(":")[0].toLowerCase();
                        const derivedBase = !process.env.BASE_DOMAIN &&
                            reqHost &&
                            reqHost !== "localhost" &&
                            reqHost !== "127.0.0.1" &&
                            !reqHost.endsWith(".vercel.app")
                            ? reqHost.startsWith("www.")
                                ? reqHost.slice(4)
                                : reqHost.split(".").length >= 3
                                    ? reqHost.split(".").slice(1).join(".")
                                    : reqHost
                            : undefined;
                        workspaceUrl = (0, workspace_host_1.getWorkspaceUrl)(tenantRecord2fa.slug, undefined, derivedBase);
                    }
                }
            }
        }
        const canCompleteOnboarding2fa = roles.some((r) => ["tenant_admin", "workspace_admin", "organization_admin", "admin", "owner"].includes(String(r).toLowerCase()));
        const requiresOnboarding2fa = Boolean(!isSuperAdminUser && tenantRecord2fa && !tenantRecord2fa.isOnboarded && canCompleteOnboarding2fa);
        (0, auth_me_cache_1.invalidateAuthMeCache)(user.id, effectiveTenantId || undefined);
        let loginRoleNav2fa = {};
        if (typeof prisma?.tenantSubscription?.findFirst === "function") {
            try {
                const syntheticReq2fa = {
                    ...req,
                    user: {
                        userId: user.id,
                        email: user.email,
                        tenantId: effectiveTenantId || undefined,
                        roles,
                        isImpersonating: false,
                        pqcVerified: Boolean(req.pqcTransport?.verified),
                        pqcAlg: pqc_crypto_1.PQC_SIG_ALGORITHM,
                        pqcKid: pqcProof.keyId,
                    },
                    tenantId: effectiveTenantId || undefined,
                };
                const resolvedMe2fa = await resolveAuthMePayload(syntheticReq2fa, { bypassCache: true });
                if (resolvedMe2fa?.payload) {
                    loginRoleNav2fa = {
                        defaultDashboardRoute: resolvedMe2fa.payload.defaultDashboardRoute,
                        workspaceModes: resolvedMe2fa.payload.workspaceModes,
                        workspaceRole: resolvedMe2fa.payload.workspaceRole,
                        requiresOnboarding: resolvedMe2fa.payload.requiresOnboarding,
                        onboardingStatus: resolvedMe2fa.payload.onboardingStatus,
                        onboardingRoute: resolvedMe2fa.payload.onboardingRoute,
                        tourStatus: resolvedMe2fa.payload.tourStatus,
                    };
                }
            }
            catch {
                // Non-fatal fallback
            }
        }
        const effectiveRequiresOnboarding2fa = typeof loginRoleNav2fa.requiresOnboarding === "boolean"
            ? loginRoleNav2fa.requiresOnboarding
            : requiresOnboarding2fa;
        return res.json({
            success: true,
            user: {
                id: user.id,
                email: user.email,
                profile: user.profile,
                roles,
                workspaceRole: loginRoleNav2fa.workspaceRole ?? null,
                twoFactorEnabled: true,
            },
            roles,
            workspaceRole: loginRoleNav2fa.workspaceRole ?? null,
            defaultDashboardRoute: loginRoleNav2fa.defaultDashboardRoute,
            workspaceModes: loginRoleNav2fa.workspaceModes,
            onboardingStatus: loginRoleNav2fa.onboardingStatus || (effectiveRequiresOnboarding2fa ? "PASSWORD_CONFIGURED" : "COMPLETED"),
            onboardingRoute: loginRoleNav2fa.onboardingRoute || (effectiveRequiresOnboarding2fa ? "/onboarding/personal-profile" : "/tenant/dashboard"),
            tourStatus: loginRoleNav2fa.tourStatus || "not_started",
            token,
            pqcProof,
            authSecurity: {
                protocol: pqc_crypto_1.PQC_PROTOCOL_VERSION,
                kem: pqc_crypto_1.PQC_KEM_ALGORITHM,
                sig: pqc_crypto_1.PQC_SIG_ALGORITHM,
                kdf: user.passwordHash?.startsWith("$argon2id$") ? pqc_crypto_1.PQC_KDF_ALGORITHM : "bcrypt-legacy",
                transportEncrypted: Boolean(req.pqcTransport?.verified),
                keyId: pqcProof.keyId,
            },
            refreshToken: sessionResult?.refreshToken,
            sessionId: sessionResult?.sessionId,
            tenantSlug,
            workspaceUrl,
            isOnboarded: tenantRecord2fa?.isOnboarded ?? true,
            requiresOnboarding: requiresOnboarding2fa,
            message: wasSetup
                ? "Two-Factor Authentication setup complete. Welcome to your workspace!"
                : "Verification successful. Welcome back!",
        });
    }
    catch (err) {
        console.error("[2fa/verify-login] error:", err);
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to verify 2FA code." });
    }
});
// POST /api/auth/2fa/resend
exports.authRouter.post("/2fa/resend", async (req, res) => {
    try {
        const { mfaToken } = req.body;
        if (!mfaToken) {
            return res.status(400).json({ error: "MFA session token is required to resend verification code." });
        }
        let payload;
        try {
            payload = (0, jwt_1.verifyMfaToken)(mfaToken);
        }
        catch {
            return res.status(401).json({ error: "2FA session has expired. Please sign in again." });
        }
        const user = await prisma.user.findUnique({
            where: { id: payload.userId },
            include: {
                profile: true,
            },
        });
        if (!user) {
            return res.status(404).json({ error: "User not found." });
        }
        // Enforce 30-second resend cooldown
        const eligibility = await (0, otp_1.checkResendEligibility)(user.id);
        if (!eligibility.allowed) {
            return res.status(429).json({
                error: `Please wait ${eligibility.secondsRemaining} second${eligibility.secondsRemaining === 1 ? "" : "s"} before requesting a new code.`,
                secondsRemaining: eligibility.secondsRemaining,
            });
        }
        // Invalidate prior unused OTP and generate a fresh one
        const { otp } = await (0, otp_1.createOrReplaceOtp)(user.id);
        // Send fresh OTP email
        const emailResult = await (0, email_1.sendTwoFactorOtpEmail)({
            toEmail: user.email,
            otp,
            fullName: user.profile?.fullName || undefined,
            isSetup: !user.twoFactorEnabled,
        });
        if (!emailResult.success) {
            console.warn(`âš ï¸ [2FA RESEND] Email dispatch to ${user.email} failed: ${emailResult.error}`);
            console.log(`ðŸ”‘ [2FA RESEND CODE] Use this code to sign in for ${user.email}: [${otp}]`);
        }
        return res.json({
            success: true,
            emailSent: emailResult.success,
            emailError: emailResult.error || undefined,
            // PENTEST-006: NEVER leak plaintext 2FA OTP in production responses even when SMTP delivery fails
            devOtp: process.env.NODE_ENV !== "production" ? otp : undefined,
            message: emailResult.success
                ? "A fresh 6-digit verification code has been sent to your registered email."
                : `Fresh code generated, but email delivery encountered an issue (${emailResult.error}).`,
            maskedEmail: (0, otp_1.maskEmail)(user.email),
            cooldownSeconds: 30,
        });
    }
    catch (err) {
        console.error("[2fa/resend] error:", err);
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to resend verification code." });
    }
});
// GET /api/auth/2fa/status
exports.authRouter.get("/2fa/status", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId;
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                twoFactorEnabled: true,
                twoFactorConfirmedAt: true,
            },
        });
        if (!user) {
            return res.status(404).json({ error: "User not found." });
        }
        const status = await two_factor_service_1.TwoFactorService.getStatus(userId);
        return res.json({
            twoFactorEnabled: status.twoFactorEnabled,
            twoFactorMethod: status.twoFactorMethod,
            backupCodesRemaining: status.backupCodesRemaining,
            confirmedAt: status.confirmedAt,
            registeredEmail: user.email,
            maskedEmail: (0, otp_1.maskEmail)(user.email),
        });
    }
    catch (err) {
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to get 2FA status." });
    }
});
// POST /api/auth/2fa/totp/initiate
exports.authRouter.post("/2fa/totp/initiate", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId;
        const tenantId = req.user.tenantId || undefined;
        const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
        const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
        const setupResult = await two_factor_service_1.TwoFactorService.initiateTotpSetup(userId, tenantId, {
            ipAddress: clientIp,
            userAgent: req.headers["user-agent"],
        });
        return res.json({
            success: true,
            secret: setupResult.secret,
            qrCode: setupResult.qrCode,
            otpauthUrl: setupResult.otpauthUrl,
            backupCodes: setupResult.backupCodes,
            issuer: "MasterHRMS",
            message: "Scan the QR code with your authenticator app (Google Authenticator, Authy, Microsoft Authenticator) and enter the 6-digit code.",
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to initiate TOTP setup." });
    }
});
// POST /api/auth/2fa/totp/confirm
exports.authRouter.post("/2fa/totp/confirm", auth_1.requireAuth, async (req, res) => {
    try {
        const { token } = req.body;
        const userId = req.user.userId;
        const tenantId = req.user.tenantId || undefined;
        if (!token) {
            return res.status(400).json({ error: "6-digit TOTP verification code is required." });
        }
        const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
        const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
        const confirmResult = await two_factor_service_1.TwoFactorService.confirmTotpSetup(userId, String(token), tenantId, {
            ipAddress: clientIp,
            userAgent: req.headers["user-agent"],
        });
        if (!confirmResult.success) {
            return res.status(400).json({ error: confirmResult.error });
        }
        // Dispatch security notification email
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { profile: true },
        });
        if (user) {
            await (0, email_1.sendTwoFactorSecurityEmail)({
                toEmail: user.email,
                userName: user.profile?.fullName || user.email.split("@")[0],
                action: "ENABLED",
                tenantId,
            }).catch((emailErr) => console.warn("[2FA Confirm] security email warning:", emailErr.message));
        }
        (0, auth_1.invalidateAuthCache)(userId, tenantId);
        (0, auth_me_cache_1.invalidateAuthMeCache)(userId, tenantId);
        return res.json({
            success: true,
            twoFactorEnabled: true,
            message: "Two-Factor Authentication is now active on your account.",
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to confirm TOTP setup." });
    }
});
// POST /api/auth/2fa/backup-codes/regenerate
exports.authRouter.post("/2fa/backup-codes/regenerate", auth_1.requireAuth, async (req, res) => {
    try {
        const { currentTotp } = req.body;
        const userId = req.user.userId;
        const tenantId = req.user.tenantId || undefined;
        if (!currentTotp) {
            return res.status(400).json({ error: "Current 6-digit TOTP code is required to regenerate backup codes." });
        }
        const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
        const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
        const result = await two_factor_service_1.TwoFactorService.regenerateBackupCodes(userId, String(currentTotp), tenantId, {
            ipAddress: clientIp,
            userAgent: req.headers["user-agent"],
        });
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        return res.json({
            success: true,
            backupCodes: result.backupCodes,
            message: "8 fresh backup recovery codes generated. Please store them securely.",
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to regenerate backup codes." });
    }
});
// POST /api/auth/2fa/disable
exports.authRouter.post("/2fa/disable", auth_1.requireAuth, async (req, res) => {
    try {
        const { currentTotp, currentPassword } = req.body || {};
        const userId = req.user.userId;
        const tenantId = req.user.tenantId || undefined;
        if (!currentTotp && !currentPassword) {
            return res.status(400).json({ error: "Either your current 6-digit 2FA code or your current password is required to disable 2FA." });
        }
        const userRecord = await prisma.user.findUnique({
            where: { id: userId },
            include: { profile: true },
        });
        if (!userRecord) {
            return res.status(404).json({ error: "User not found." });
        }
        if (currentPassword) {
            const isMatch = await (0, password_worker_pool_1.verifyPasswordQueued)(String(currentPassword), userRecord.passwordHash);
            if (!isMatch) {
                return res.status(400).json({ error: "Incorrect current password." });
            }
            await prisma.user.update({
                where: { id: userId },
                data: {
                    twoFactorEnabled: false,
                    twoFactorSecret: null,
                    twoFactorBackupCodes: null,
                    twoFactorConfirmedAt: null,
                },
            });
            await prisma.twoFactorOtp.deleteMany({ where: { userId } }).catch(() => { });
            (0, auth_1.invalidateAuthCache)(userId, tenantId);
            (0, auth_me_cache_1.invalidateAuthMeCache)(userId, tenantId);
        }
        else {
            const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
            const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
            const result = await two_factor_service_1.TwoFactorService.disableTwoFactor(userId, String(currentTotp), tenantId, {
                ipAddress: clientIp,
                userAgent: req.headers["user-agent"],
            });
            if (!result.success) {
                return res.status(400).json({ error: result.error });
            }
            (0, auth_1.invalidateAuthCache)(userId, tenantId);
            (0, auth_me_cache_1.invalidateAuthMeCache)(userId, tenantId);
        }
        await (0, email_1.sendTwoFactorSecurityEmail)({
            toEmail: userRecord.email,
            userName: userRecord.profile?.fullName || userRecord.email.split("@")[0],
            action: "DISABLED",
            tenantId,
        }).catch((emailErr) => console.warn("[2FA Disable] security email warning:", emailErr.message));
        return res.json({
            success: true,
            twoFactorEnabled: false,
            message: "Two-Factor Authentication has been disabled.",
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to disable 2FA." });
    }
});
// POST /api/auth/2fa/setup-initiate (Legacy Email OTP compatibility)
exports.authRouter.post("/2fa/setup-initiate", auth_1.requireAuth, async (req, res) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user.userId },
            include: { profile: true },
        });
        if (!user) {
            return res.status(404).json({ error: "User not found." });
        }
        const eligibility = await (0, otp_1.checkResendEligibility)(user.id);
        if (!eligibility.allowed) {
            return res.status(429).json({
                error: `Please wait ${eligibility.secondsRemaining} seconds before requesting a new code.`,
                secondsRemaining: eligibility.secondsRemaining,
            });
        }
        const { otp } = await (0, otp_1.createOrReplaceOtp)(user.id);
        let emailSent = true;
        try {
            await (0, email_1.sendTwoFactorOtpEmail)({
                toEmail: user.email,
                otp,
                fullName: user.profile?.fullName || undefined,
                isSetup: true,
            });
        }
        catch (mailErr) {
            emailSent = false;
            console.warn("[2FA Setup Initiate] Email delivery warning:", mailErr?.message || mailErr);
        }
        const mfaToken = (0, jwt_1.generateMfaToken)({ userId: user.id, email: user.email });
        const isProd = process.env.NODE_ENV === "production";
        return res.json({
            success: true,
            mfaToken,
            maskedEmail: (0, otp_1.maskEmail)(user.email),
            emailSent,
            ...(!isProd && !emailSent ? { devOtp: otp } : {}),
            message: emailSent
                ? "A 6-digit setup verification code has been sent to your registered email."
                : "Verification code generated (SMTP unavailable in local dev).",
        });
    }
    catch (err) {
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to initiate 2FA setup." });
    }
});
// POST /api/auth/2fa/setup-confirm (Legacy Email OTP compatibility)
exports.authRouter.post("/2fa/setup-confirm", auth_1.requireAuth, async (req, res) => {
    try {
        const { code } = req.body;
        const userId = req.user.userId;
        if (!code) {
            return res.status(400).json({ error: "Verification code is required." });
        }
        const verification = await (0, otp_1.verifyOtpCode)(userId, String(code));
        if (!verification.valid) {
            return res.status(400).json({ error: verification.error || "Invalid verification code." });
        }
        await prisma.user.update({
            where: { id: userId },
            data: {
                twoFactorEnabled: true,
                twoFactorConfirmedAt: new Date(),
            },
        });
        (0, auth_1.invalidateAuthCache)(userId, req.user.tenantId || undefined);
        (0, auth_me_cache_1.invalidateAuthMeCache)(userId, req.user.tenantId || undefined);
        return res.json({
            success: true,
            twoFactorEnabled: true,
            message: "Two-Factor Authentication is now enabled on your account.",
        });
    }
    catch (err) {
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to confirm 2FA setup." });
    }
});
// ── Secure Single-Use Cross-Origin Handoff Codes (Phase 2 §5 #1 + M-P2-11 + Serverless DB Persistence) ──
exports.HANDOFF_CODE_TTL_MS = 30_000;
exports.HANDOFF_CODE_MAX_ENTRIES = 2_000;
const HANDOFF_SETTING_SCOPE_ID = "auth_handoff";
const HANDOFF_SETTING_GROUP = "auth_handoff";
const handoffCodeStore = new Map();
function hashHandoffCode(code) {
    return crypto_1.default.createHash("sha256").update(code).digest("hex");
}
function deriveHandoffCipherKey() {
    return crypto_1.default.createHash("sha256").update(`masterhrms-handoff-v1:${(0, crypto_config_1.getJwtSecret)()}`).digest();
}
function encryptHandoffRecord(record) {
    const key = deriveHandoffCipherKey();
    const iv = crypto_1.default.randomBytes(12);
    const cipher = crypto_1.default.createCipheriv("aes-256-gcm", key, iv);
    const plaintext = Buffer.from(JSON.stringify(record), "utf8");
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
        v: 1,
        iv: iv.toString("base64url"),
        tag: tag.toString("base64url"),
        ct: encrypted.toString("base64url"),
        expiresAt: record.expiresAt,
    };
}
function decryptHandoffRecord(envelope) {
    try {
        if (!envelope || envelope.v !== 1 || !envelope.iv || !envelope.tag || !envelope.ct) {
            return null;
        }
        const key = deriveHandoffCipherKey();
        const decipher = crypto_1.default.createDecipheriv("aes-256-gcm", key, Buffer.from(String(envelope.iv), "base64url"));
        decipher.setAuthTag(Buffer.from(String(envelope.tag), "base64url"));
        const decrypted = Buffer.concat([
            decipher.update(Buffer.from(String(envelope.ct), "base64url")),
            decipher.final(),
        ]);
        return JSON.parse(decrypted.toString("utf8"));
    }
    catch {
        return null;
    }
}
function pruneExpiredHandoffCodes(now = Date.now()) {
    for (const [key, entry] of handoffCodeStore.entries()) {
        if (now >= entry.expiresAt) {
            handoffCodeStore.delete(key);
        }
    }
}
/**
 * Validates that a handoff redirect target is strictly a safe relative path
 * (`startsWith("/") && !startsWith("//")`), rejecting protocol-relative,
 * absolute external URLs, backslash bypasses, and control characters.
 */
function sanitizeHandoffRedirect(raw) {
    if (typeof raw !== "string")
        return null;
    const trimmed = raw.trim();
    if (!trimmed)
        return null;
    if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
        return null;
    }
    if (trimmed.includes("\\") || trimmed.includes("://") || /[\u0000-\u001f\u007f]/.test(trimmed)) {
        return null;
    }
    try {
        const parsed = new URL(trimmed, "http://localhost");
        if (parsed.origin !== "http://localhost" || !parsed.pathname.startsWith("/")) {
            return null;
        }
    }
    catch {
        return null;
    }
    return trimmed;
}
function createHandoffCodeRecord(input) {
    const now = input.now ?? Date.now();
    const ttlMs = input.ttlMs ?? exports.HANDOFF_CODE_TTL_MS;
    if (handoffCodeStore.size >= exports.HANDOFF_CODE_MAX_ENTRIES) {
        pruneExpiredHandoffCodes(now);
        while (handoffCodeStore.size >= exports.HANDOFF_CODE_MAX_ENTRIES) {
            const oldestKey = handoffCodeStore.keys().next().value;
            if (oldestKey === undefined)
                break;
            handoffCodeStore.delete(oldestKey);
        }
    }
    const code = crypto_1.default.randomBytes(32).toString("base64url");
    const hashed = hashHandoffCode(code);
    const safeRedirect = input.redirect ? sanitizeHandoffRedirect(input.redirect) : null;
    const expiresAt = now + ttlMs;
    const record = {
        userId: input.userId,
        tenantId: input.tenantId ?? null,
        token: input.token,
        refreshToken: input.refreshToken ?? null,
        pqcProof: input.pqcProof ?? null,
        redirect: safeRedirect,
        createdAt: now,
        expiresAt,
    };
    handoffCodeStore.set(hashed, record);
    return { code, expiresAt, redirect: safeRedirect, record, hashed };
}
/**
 * Serverless-safe handoff persistence: stores AES-256-GCM encrypted single-use
 * handoff record in PostgreSQL (`settings` table, zero schema migration) so
 * multi-instance Vercel Serverless Functions can issue on Lambda A and consume
 * atomically on Lambda B. Falls back gracefully to in-memory store in unit tests.
 */
async function persistHandoffCodeRecord(input) {
    const created = createHandoffCodeRecord(input);
    try {
        const db = prisma_1.rawPrisma || prisma;
        if (db?.setting?.create) {
            const encrypted = encryptHandoffRecord(created.record);
            await db.setting.create({
                data: {
                    scope: "GLOBAL",
                    scopeId: HANDOFF_SETTING_SCOPE_ID,
                    group: HANDOFF_SETTING_GROUP,
                    key: `hc:${created.hashed}`,
                    valueJson: encrypted,
                    valueType: "json",
                    isSecret: true,
                },
            });
            // Fire-and-forget cleanup of expired handoff records
            if (typeof db.$executeRawUnsafe === "function") {
                void db
                    .$executeRawUnsafe(`DELETE FROM settings WHERE scope = 'GLOBAL' AND scope_id = $1 AND "group" = $2 AND COALESCE((value_json->>'expiresAt')::bigint, 0) < $3`, HANDOFF_SETTING_SCOPE_ID, HANDOFF_SETTING_GROUP, Date.now() - 60_000)
                    .catch(() => { });
            }
        }
    }
    catch (err) {
        console.warn("[Handoff] DB persistence fallback to process memory:", err?.message);
    }
    return { code: created.code, expiresAt: created.expiresAt, redirect: created.redirect };
}
function consumeHandoffCodeRecord(code, now = Date.now()) {
    const trimmed = String(code || "").trim();
    if (!trimmed)
        return { ok: false, reason: "not_found" };
    const hashed = hashHandoffCode(trimmed);
    const record = handoffCodeStore.get(hashed);
    if (!record) {
        return { ok: false, reason: "not_found" };
    }
    // Single-use atomic delete BEFORE expiry check so replays never succeed
    handoffCodeStore.delete(hashed);
    if (now >= record.expiresAt) {
        return { ok: false, reason: "expired" };
    }
    return { ok: true, record };
}
async function consumePersistentHandoffCodeRecord(code, now = Date.now()) {
    const trimmed = String(code || "").trim();
    if (!trimmed)
        return { ok: false, reason: "not_found" };
    const hashed = hashHandoffCode(trimmed);
    const key = `hc:${hashed}`;
    // 1. Atomic single-use consume from PostgreSQL first (works across Vercel serverless instances)
    try {
        const db = prisma_1.rawPrisma || prisma;
        if (typeof db?.$queryRawUnsafe === "function") {
            const deletedRows = await db.$queryRawUnsafe(`DELETE FROM settings WHERE scope = 'GLOBAL' AND scope_id = $1 AND "group" = $2 AND key = $3 RETURNING value_json`, HANDOFF_SETTING_SCOPE_ID, HANDOFF_SETTING_GROUP, key);
            if (Array.isArray(deletedRows) && deletedRows.length > 0) {
                // Also purge any local memory mirror on the same instance so it can never be replayed
                handoffCodeStore.delete(hashed);
                const decrypted = decryptHandoffRecord(deletedRows[0]?.value_json);
                if (!decrypted) {
                    return { ok: false, reason: "not_found" };
                }
                if (now >= decrypted.expiresAt) {
                    return { ok: false, reason: "expired" };
                }
                return { ok: true, record: decrypted };
            }
        }
    }
    catch (err) {
        console.warn("[Handoff] DB consume fallback to process memory:", err?.message);
    }
    // 2. Fallback to process-local store (unit tests or DB-less local dev)
    return consumeHandoffCodeRecord(trimmed, now);
}
function clearHandoffCodeStore() {
    handoffCodeStore.clear();
}
function getHandoffCodeStoreSize() {
    return handoffCodeStore.size;
}
// POST /api/auth/handoff-code (Authenticated: mint cryptographic 32-byte single-use code, 60s TTL, DB-backed)
exports.authRouter.post("/handoff-code", auth_1.requireAuth, async (req, res) => {
    try {
        const authHeader = String(req.headers.authorization || "");
        const headerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
        const cookieToken = typeof req.cookies?.hrms_auth_token === "string"
            ? req.cookies.hrms_auth_token.trim()
            : "";
        const cookieRefreshToken = typeof req.cookies?.hrms_refresh_token === "string"
            ? req.cookies.hrms_refresh_token.trim()
            : "";
        const token = headerToken || cookieToken || (typeof req.body?.token === "string" ? req.body.token.trim() : "");
        if (!token) {
            return res.status(400).json({
                error: "Active session token is required to create a handoff code.",
                code: "MISSING_TOKEN",
            });
        }
        const rawRedirect = req.body?.redirect;
        let safeRedirect = null;
        if (rawRedirect !== undefined && rawRedirect !== null && String(rawRedirect).trim() !== "") {
            safeRedirect = sanitizeHandoffRedirect(rawRedirect);
            if (!safeRedirect) {
                return res.status(400).json({
                    error: "Invalid redirect path. Only safe relative paths starting with '/' are allowed.",
                    code: "INVALID_REDIRECT",
                });
            }
        }
        const headerPqcSig = typeof req.headers["x-pqc-signature"] === "string" ? req.headers["x-pqc-signature"].trim() : "";
        const pqcProof = req.body?.pqcProof && typeof req.body.pqcProof === "object"
            ? req.body.pqcProof
            : headerPqcSig
                ? { signatureB64u: headerPqcSig }
                : null;
        const created = await persistHandoffCodeRecord({
            userId: req.user.userId,
            tenantId: req.user.tenantId || req.tenantId || null,
            token,
            refreshToken: cookieRefreshToken || null,
            pqcProof,
            redirect: safeRedirect,
        });
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).json({
            success: true,
            code: created.code,
            redirect: created.redirect,
            expiresAt: new Date(created.expiresAt).toISOString(),
            expiresInSeconds: Math.round(exports.HANDOFF_CODE_TTL_MS / 1000),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to generate handoff code." });
    }
});
// POST /api/auth/exchange-handoff (Public: atomically consumes single-use DB-backed code once, setting HttpOnly cookies + returning { token, redirect })
exports.authRouter.post("/exchange-handoff", async (req, res) => {
    try {
        const rawCode = typeof req.body?.code === "string" ? req.body.code.trim() : "";
        if (!rawCode || rawCode.length < 16) {
            return res.status(400).json({
                error: "A valid single-use handoff code is required.",
                code: "INVALID_HANDOFF_CODE",
            });
        }
        const consumed = await consumePersistentHandoffCodeRecord(rawCode);
        if (!consumed.ok) {
            const failureReason = "reason" in consumed ? consumed.reason : "not_found";
            return res.status(401).json({
                error: failureReason === "expired"
                    ? "Handoff code has expired. Please sign in again."
                    : "Handoff code is invalid or has already been used.",
                code: failureReason === "expired" ? "HANDOFF_CODE_EXPIRED" : "HANDOFF_CODE_INVALID",
            });
        }
        const safeRedirect = consumed.record.redirect
            ? sanitizeHandoffRedirect(consumed.record.redirect)
            : null;
        (0, auth_cookies_1.setAuthCookies)(res, consumed.record.token, consumed.record.refreshToken || null, req);
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).json({
            success: true,
            token: consumed.record.token,
            pqcProof: consumed.record.pqcProof || null,
            redirect: safeRedirect,
            userId: consumed.record.userId,
            tenantId: consumed.record.tenantId,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to exchange handoff code." });
    }
});
/**
 * Shared authoritative `/api/auth/me` payload resolver (cached via authMeCache).
 * Used by both `GET /api/auth/me` and `GET /api/v1/workspace/bootstrap`.
 */
async function resolveAuthMePayload(req, options) {
    const isImpersonating = Boolean(req.user?.isImpersonating);
    const cacheTenantId = req.user?.tenantId || req.tenantId || null;
    const bypassCache = Boolean(options?.bypassCache);
    const cacheKey = (0, auth_me_cache_1.buildAuthMeCacheKey)({
        userId: req.user.userId,
        tenantId: cacheTenantId,
        isImpersonating,
        impersonatorEmail: req.user?.impersonatorEmail || null,
        pqcVerified: Boolean(req.user?.pqcVerified),
        pqcAlg: req.user?.pqcAlg || null,
        pqcKid: req.user?.pqcKid || null,
    });
    if (!bypassCache) {
        const cachedPayload = (0, auth_me_cache_1.getCachedAuthMe)(cacheKey);
        if (cachedPayload) {
            return { payload: cachedPayload, cacheHit: true };
        }
    }
    const db = prisma_1.rawPrisma || prisma;
    const user = await db.user.findUnique({
        where: { id: req.user.userId },
        include: {
            profile: {
                include: {
                    tenant: true,
                },
            },
            roles: true,
            employees: {
                select: {
                    id: true,
                    tenantId: true,
                    status: true,
                    position: true,
                    designation: { select: { id: true, name: true } },
                    department: { select: { id: true, name: true } },
                },
            },
        },
    });
    if (!user) {
        return null;
    }
    const tenantId = isImpersonating && req.user?.tenantId ? req.user.tenantId : user.profile?.tenantId;
    let roles = await resolveEffectiveUserRoles(user, tenantId);
    let workspaceRole = null;
    let permissions = [];
    let enabledModules = [];
    let coreModules = [];
    let activeAddons = [];
    let allowedDashboards = [];
    const isSuper = roles.includes("super_admin") && !isImpersonating;
    let impersonatedTenantRecord = null;
    if (isImpersonating && tenantId) {
        impersonatedTenantRecord = await db.tenant.findUnique({ where: { id: tenantId } });
        if (impersonatedTenantRecord && user.profile) {
            user.profile.tenantId = impersonatedTenantRecord.id;
            user.profile.tenant = impersonatedTenantRecord;
        }
        roles = ["tenant_admin", "admin", "workspace_admin", "hr_admin"];
    }
    if (isSuper) {
        // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (permission) requires complete scoped set for transactional/business integrity
        const allPerms = await db.permission.findMany({ select: { code: true } });
        permissions = allPerms.map((p) => p.code);
        workspaceRole = {
            id: "super_admin_role",
            name: "Super Administrator",
            description: "Global Platform Administrator with full system control",
            isActive: true,
            isSystem: true,
        };
        allowedDashboards = erp_modules_1.ERP_MODULES.filter((m) => m.key !== "analytics").map((m) => m.key);
        allowedDashboards.push("analytics");
        enabledModules = Array.from(new Set([...erp_modules_1.ERP_MODULES.map((m) => m.key), ...core_modules_1.CORE_MODULES.map((m) => m.key)]));
        const gSettings = await (0, core_modules_service_1.getGlobalCoreModuleSettings)();
        coreModules = core_modules_1.CORE_MODULES.map((m) => ({
            ...m,
            globallyAvailable: gSettings[m.key]?.globallyAvailable ?? true,
            defaultMode: gSettings[m.key]?.defaultMode ?? m.defaultMode,
            superAdminOverride: "inherit",
            entitled: true,
            isEnabled: true,
            effectiveEnabled: true,
            source: "super_admin",
            canToggle: true,
            canPurchase: false,
            monthlyPrice: gSettings[m.key]?.monthlyPrice ?? m.defaultMonthlyPrice,
            annualPrice: gSettings[m.key]?.annualPrice ?? m.defaultAnnualPrice,
            currency: gSettings[m.key]?.currency ?? "INR",
        }));
        activeAddons = ["*"];
    }
    else if (tenantId) {
        const [resolvedCoreMods, tenantAddons, initialAssignment, platformAddonRows, userOverrides] = await Promise.all([
            (0, core_modules_service_1.resolveTenantCoreModules)(tenantId),
            // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (tenantAddon) requires complete scoped set for transactional/business integrity
            db.tenantAddon.findMany({
                where: {
                    tenantId,
                    OR: [
                        { status: { in: ["active", "trial"] } },
                        { superAdminOverride: "force_enabled" },
                    ],
                },
            }),
            db.userRoleAssignment.findUnique({
                where: {
                    userId_tenantId: {
                        userId: user.id,
                        tenantId,
                    },
                },
                include: {
                    role: {
                        include: {
                            permissions: {
                                include: { permission: true },
                            },
                        },
                    },
                },
            }),
            // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (addon) requires complete scoped set for transactional/business integrity
            db.addon.findMany({
                where: { status: { not: "active" } },
                select: { slug: true },
            }),
            db.userPermissionOverride
                // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (userPermissionOverride) requires complete scoped set for transactional/business integrity
                ? db.userPermissionOverride.findMany({
                    where: { userId: user.id, tenantId },
                    include: { permission: { select: { code: true } } },
                }).catch(() => [])
                : Promise.resolve([]),
        ]);
        coreModules = resolvedCoreMods;
        const platformDisabledSet = new Set(platformAddonRows.map((a) => a.slug.toLowerCase()));
        const nowTime = new Date();
        const activeAddonSlugs = new Set();
        for (const a of tenantAddons) {
            const slug = a.addonSlug.toLowerCase();
            if (platformDisabledSet.has(slug))
                continue;
            const override = a.superAdminOverride;
            if (override === "force_enabled") {
                activeAddonSlugs.add(slug);
                continue;
            }
            if ((a.status === "active" || a.status === "trial") &&
                (!a.trialEndsAt || new Date(a.trialEndsAt) > nowTime) &&
                override !== "force_disabled") {
                activeAddonSlugs.add(slug);
            }
        }
        enabledModules = (0, core_modules_service_1.expandEnabledModuleKeys)(coreModules);
        // Include active tenant add-on slugs in enabledModules when their parent Core Module is enabled
        const { getAddonParentCoreModule } = await Promise.resolve().then(() => __importStar(require("../lib/core-modules")));
        const activeCoreKeySet = new Set(coreModules.filter((m) => m.effectiveEnabled).map((m) => m.key));
        for (const addonSlug of activeAddonSlugs) {
            if ((0, core_modules_1.resolveCoreModuleKey)(addonSlug))
                continue;
            const parentCore = getAddonParentCoreModule(addonSlug);
            if (parentCore && !activeCoreKeySet.has(parentCore))
                continue;
            if (!enabledModules.includes(addonSlug)) {
                enabledModules.push(addonSlug);
            }
        }
        // Uninstalled optional add-ons are strictly not injected into enabledModules.
        // Add-ons must be explicitly installed by the tenant to be enabled.
        let assignment = initialAssignment;
        const isAdminUser = roles.includes("admin") ||
            roles.includes("workspace_admin") ||
            roles.includes("tenant_admin") ||
            roles.includes("hr_admin") ||
            roles.includes("Workspace Admin");
        if (!assignment && isAdminUser) {
            const adminRole = await db.workspaceRole.findUnique({
                where: { tenantId_name: { tenantId, name: "Workspace Admin" } },
                include: {
                    permissions: { include: { permission: true } },
                },
            });
            if (adminRole) {
                await db.userRoleAssignment.create({
                    data: {
                        userId: user.id,
                        tenantId,
                        roleId: adminRole.id,
                    },
                });
                assignment = { role: adminRole };
            }
        }
        let deniedPermissions = [];
        let permissionScopes = {};
        if (isImpersonating && tenantId) {
            // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (permission) requires complete scoped set for transactional/business integrity
            const allPerms = await db.permission.findMany({ select: { code: true } });
            permissions = allPerms.map((p) => p.code);
            workspaceRole = {
                id: "impersonated_workspace_admin",
                name: "Workspace Admin",
                description: "Super Admin impersonating Workspace Admin",
                isActive: true,
                isSystem: true,
            };
        }
        else if (assignment?.role && assignment.role.isActive) {
            workspaceRole = {
                id: assignment.role.id,
                name: assignment.role.name,
                description: assignment.role.description,
                isActive: assignment.role.isActive,
                isSystem: assignment.role.isSystem,
            };
            if (assignment.role.name === "Workspace Admin") {
                // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (permission) requires complete scoped set for transactional/business integrity
                const allPerms = await db.permission.findMany({ select: { code: true } });
                permissions = allPerms.map((p) => p.code);
                if (!roles.includes("tenant_admin"))
                    roles.push("tenant_admin");
                if (!roles.includes("admin"))
                    roles.push("admin");
                if (!roles.includes("workspace_admin"))
                    roles.push("workspace_admin");
                roles = roles.filter((r) => r !== "hr_admin");
            }
            else {
                permissions = assignment.role.permissions.map((rp) => rp.permission.code);
            }
        }
        else {
            const employeeRole = await db.workspaceRole.findUnique({
                where: { tenantId_name: { tenantId, name: "Employee" } },
                include: {
                    permissions: { include: { permission: true } },
                },
            });
            if (employeeRole && employeeRole.isActive) {
                workspaceRole = {
                    id: employeeRole.id,
                    name: employeeRole.name,
                    description: employeeRole.description,
                    isActive: employeeRole.isActive,
                    isSystem: employeeRole.isSystem,
                };
                permissions = employeeRole.permissions.map((rp) => rp.permission.code);
            }
        }
        if (!isImpersonating && Array.isArray(userOverrides) && userOverrides.length > 0) {
            const { resolveEffectivePermissions } = await Promise.resolve().then(() => __importStar(require("../lib/permission-matcher")));
            const eff = resolveEffectivePermissions({
                rolePermissions: permissions,
                roleScopes: assignment?.role?.permissionScopes || undefined,
                overrides: userOverrides.map((ov) => ({
                    code: ov.permission?.code || "",
                    effect: ov.effect,
                    scope: ov.scope,
                    expiresAt: ov.expiresAt,
                })),
            });
            permissions = eff.grantedPermissions;
            deniedPermissions = eff.deniedPermissions;
            permissionScopes = eff.permissionScopes;
        }
        else if (assignment?.role?.permissionScopes) {
            permissionScopes = (assignment?.role).permissionScopes;
        }
        const isEmployeeSystemRole = workspaceRole?.name === "Employee";
        allowedDashboards = erp_modules_1.ERP_MODULES.filter((mod) => {
            const isModEnabled = enabledModules.includes(mod.key);
            const hasDashboardPerm = workspaceRole?.name === "Workspace Admin" ||
                (0, permission_matcher_1.matchesPermissionCode)(mod.permission, permissions) ||
                (mod.key === "hrm" && !isEmployeeSystemRole && permissions.some((p) => p.startsWith("hrm.")));
            return isModEnabled && hasDashboardPerm && !(0, permission_matcher_1.matchesPermissionCode)(mod.permission, deniedPermissions);
        }).map((m) => m.key);
        activeAddons = Array.from(activeAddonSlugs);
        req._resolvedDeniedPermissions = deniedPermissions;
        req._resolvedPermissionScopes = permissionScopes;
    }
    const matchingEmployee = user.employees?.find((e) => e.tenantId === tenantId) || user.employees?.[0];
    let directReportsCount = 0;
    let hasManagerDelegation = false;
    if (tenantId && matchingEmployee?.id && !isSuper) {
        const today = new Date();
        const [drCount, delCount] = await Promise.all([
            db.employee
                ?.count?.({
                where: {
                    tenantId,
                    managerId: matchingEmployee.id,
                    status: { not: "terminated" },
                },
            })
                .catch(() => 0) ?? Promise.resolve(0),
            db.approvalDelegation
                ?.count?.({
                where: {
                    tenantId,
                    delegateId: matchingEmployee.id,
                    status: "ACTIVE",
                    startDate: { lte: today },
                    endDate: { gte: today },
                },
            })
                .catch(() => 0) ?? Promise.resolve(0),
        ]);
        directReportsCount = Number(drCount || 0);
        hasManagerDelegation = Number(delCount || 0) > 0;
    }
    const hasDirectReports = directReportsCount > 0;
    const isAlumniMode = Boolean(!isSuper &&
        !isImpersonating &&
        matchingEmployee &&
        ["terminated", "exited", "alumni", "relieved", "resigned"].includes(String(matchingEmployee.status || "").toLowerCase()));
    const roleDashboardCtx = (0, workspace_role_modes_service_1.resolveUserRoleDashboardContext)({
        tenantId: tenantId || null,
        roles,
        workspaceRole,
        permissions,
        deniedPermissions: req._resolvedDeniedPermissions || [],
        allowedDashboards,
        enabledModules,
        coreModules,
        isSuperAdmin: isSuper,
        isImpersonating,
        isAlumniMode,
        hasDirectReports,
        directReportsCount,
        hasManagerDelegation,
    });
    const resolvedDesignation = matchingEmployee?.designation?.name ||
        matchingEmployee?.position ||
        workspaceRole?.name ||
        (roles.includes("hr_admin")
            ? "HR Administrator"
            : roles.includes("tenant_admin")
                ? "Organization Administrator"
                : roles.includes("manager")
                    ? "Team Manager"
                    : "Employee");
    const effectiveTenant = impersonatedTenantRecord || user.profile?.tenant || null;
    const isTenantAdminForOnboarding = Boolean(roles.some((r) => ["tenant_admin", "workspace_admin", "organization_admin", "company_admin", "admin", "owner"].includes(String(r).toLowerCase())) ||
        ["workspaceadmin", "tenantadmin", "organizationadmin", "companyadmin", "owner"].includes(String(workspaceRole?.name || "")
            .toLowerCase()
            .replace(/[-_ ]/g, "")));
    const onboardingGate = await (0, tenant_onboarding_service_1.resolveOnboardingGateForUser)({
        tenantId: tenantId || null,
        isSuperAdmin: isSuper,
        isImpersonating,
        isTenantAdmin: isTenantAdminForOnboarding,
        tenantIsOnboarded: typeof effectiveTenant?.isOnboarded === "boolean"
            ? effectiveTenant.isOnboarded
            : undefined,
        tenantCreatedAt: effectiveTenant?.createdAt ?? null,
        tenantName: effectiveTenant?.name ?? undefined,
    }).catch(() => ({
        requiresOnboarding: false,
        onboardingStatus: "COMPLETED",
        onboardingRoute: "/tenant/dashboard",
        tourStatus: "completed",
        tourCurrentStep: 0,
    }));
    const enhancedProfile = {
        ...user.profile,
        tenantId: tenantId || user.profile?.tenantId || null,
        tenant: effectiveTenant,
        designation: resolvedDesignation,
        position: matchingEmployee?.position || resolvedDesignation,
        department: matchingEmployee?.department?.name || null,
    };
    const mePayload = {
        id: user.id,
        email: user.email,
        tenant_id: tenantId || null,
        tenantId: tenantId || null,
        tenant: effectiveTenant,
        profile: enhancedProfile,
        designation: resolvedDesignation,
        roles,
        workspaceRole,
        permissions,
        deniedPermissions: req._resolvedDeniedPermissions || [],
        permissionScopes: req._resolvedPermissionScopes || {},
        permissionVersion: user?.permissionVersion ?? 1,
        enabledModules,
        coreModules,
        activeAddons,
        allowedDashboards,
        defaultDashboardRoute: roleDashboardCtx.defaultDashboardRoute,
        workspaceModes: roleDashboardCtx.workspaceModes,
        primaryModeId: roleDashboardCtx.primaryModeId,
        canSwitchModes: roleDashboardCtx.canSwitchModes,
        requiresOnboarding: onboardingGate.requiresOnboarding,
        onboardingStatus: onboardingGate.onboardingStatus,
        onboardingRoute: onboardingGate.onboardingRoute,
        tourStatus: onboardingGate.tourStatus,
        tourCurrentStep: onboardingGate.tourCurrentStep,
        hasDirectReports,
        directReportsCount,
        hasManagerDelegation,
        isAlumniMode,
        twoFactorEnabled: user.twoFactorEnabled,
        authSecurity: {
            protocol: pqc_crypto_1.PQC_PROTOCOL_VERSION,
            kem: pqc_crypto_1.PQC_KEM_ALGORITHM,
            sig: pqc_crypto_1.PQC_SIG_ALGORITHM,
            kdf: user.passwordHash?.startsWith("$argon2id$") ? pqc_crypto_1.PQC_KDF_ALGORITHM : "bcrypt-legacy",
            pqcSessionVerified: Boolean(req.user?.pqcVerified),
            pqcAlg: req.user?.pqcAlg || null,
            pqcKid: req.user?.pqcKid || null,
        },
        ...(isImpersonating
            ? {
                isImpersonating: true,
                impersonatorEmail: req.user?.impersonatorEmail || null,
            }
            : {}),
    };
    (0, auth_me_cache_1.setCachedAuthMe)(cacheKey, {
        userId: user.id,
        tenantId: cacheTenantId,
        resolvedTenantId: tenantId || cacheTenantId,
    }, mePayload);
    return { payload: mePayload, cacheHit: false };
}
// GET /api/auth/me
exports.authRouter.get("/me", auth_1.requireAuth, async (req, res) => {
    try {
        const bypassCache = req.query.fresh === "1" || req.query.refresh === "1";
        const resolved = await resolveAuthMePayload(req, { bypassCache });
        if (!resolved) {
            return res.status(404).json({ error: "User not found" });
        }
        res.setHeader("X-Auth-Me-Cache", resolved.cacheHit ? "HIT" : "MISS");
        return res.json(resolved.payload);
    }
    catch (err) {
        console.error("[/auth/me] Workspace initialization error:", err);
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0]?.message || "Validation failed" });
        }
        return res.status(err.status || 500).json({
            error: "Workspace temporarily unavailable. Please retry or sign in again.",
            code: "WORKSPACE_INIT_ERROR",
        });
    }
});
// POST /api/auth/claim-super-admin
exports.authRouter.post("/claim-super-admin", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const existingSuper = await prisma.userRole.findFirst({
            where: { role: "super_admin" },
        });
        if (existingSuper) {
            return res.status(400).json({
                success: false,
                error: "A super admin already exists. Ask them to promote your account.",
            });
        }
        await prisma.userRole.create({
            data: {
                id: crypto_1.default.randomUUID(),
                userId: req.user.userId,
                role: "super_admin",
            },
        });
        (0, auth_1.invalidateAuthCache)(req.user.userId);
        (0, auth_me_cache_1.invalidateAuthMeCache)(req.user.userId);
        return res.json({ success: true, message: "Super admin claimed successfully." });
    }
    catch (err) {
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Internal server error" });
    }
});
// POST /api/auth/bootstrap-tenant - Disabled (Super Admin provisions tenants manually)
exports.authRouter.post("/bootstrap-tenant", auth_1.requireAuth, async (req, res) => {
    try {
        const existingProfile = await prisma.profile.findUnique({
            where: { userId: req.user.userId },
            select: { tenantId: true },
        });
        if (existingProfile?.tenantId) {
            return res.status(409).json({ error: "Your account already belongs to a workspace." });
        }
        return res.status(403).json({
            error: "Self-service workspace creation is disabled. Organizations are created exclusively by a Platform Super Administrator.",
            code: "SIGNUP_DISABLED",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to check workspace status." });
    }
});
// PUT /api/auth/profile
exports.authRouter.put("/profile", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId;
        const { fullName, email, phone, avatarUrl, password } = req.body || {};
        if (password !== undefined && password !== null && String(password).length > 0) {
            return res.status(403).json({
                error: "Password cannot be changed via PUT /api/auth/profile. Use POST /api/auth/change-password with your current password.",
                code: "USE_CHANGE_PASSWORD_ENDPOINT",
            });
        }
        const currentUser = await prisma.user.findUnique({
            where: { id: userId },
            include: { profile: true },
        });
        if (!currentUser) {
            return res.status(404).json({ error: "User account not found." });
        }
        const nextEmail = currentUser.email;
        if (email !== undefined && typeof email === "string") {
            const cleanedEmail = email.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
                return res.status(400).json({ error: "Please enter a valid email address." });
            }
            if (cleanedEmail !== currentUser.email.toLowerCase()) {
                return res.status(403).json({
                    error: "Direct unverified email changes are disabled. Contact your administrator or complete email verification first.",
                    code: "EMAIL_VERIFICATION_REQUIRED",
                });
            }
        }
        const profileUpdates = {};
        if (fullName !== undefined && typeof fullName === "string" && fullName.trim()) {
            profileUpdates.fullName = fullName.trim();
        }
        if (phone !== undefined) {
            profileUpdates.phone = phone ? String(phone).trim() : null;
        }
        if (avatarUrl !== undefined) {
            profileUpdates.avatarUrl = avatarUrl;
        }
        if (Object.keys(profileUpdates).length > 0) {
            if (currentUser.profile) {
                await prisma.profile.update({
                    where: { userId },
                    data: profileUpdates,
                });
            }
            else {
                await prisma.profile.create({
                    data: {
                        userId,
                        fullName: profileUpdates.fullName || nextEmail.split("@")[0],
                        email: nextEmail,
                        phone: profileUpdates.phone ?? null,
                        avatarUrl: profileUpdates.avatarUrl ?? null,
                        tenantId: req.tenantId || null,
                    },
                });
            }
        }
        // Also sync name and phone to linked Employee records in DB
        const empUpdates = {};
        if (profileUpdates.fullName) {
            const parts = String(profileUpdates.fullName).trim().split(/\s+/);
            empUpdates.firstName = parts[0] || profileUpdates.fullName;
            empUpdates.lastName = parts.slice(1).join(" ") || "";
        }
        if (phone !== undefined)
            empUpdates.phone = phone ? String(phone).trim() : null;
        if (Object.keys(empUpdates).length > 0) {
            await prisma.employee
                .updateMany({
                where: { userId },
                data: empUpdates,
            })
                .catch(() => { });
        }
        const updatedUser = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                profile: {
                    include: {
                        tenant: true,
                    },
                },
                roles: true,
                employees: {
                    select: {
                        id: true,
                        tenantId: true,
                        status: true,
                        position: true,
                        designation: { select: { id: true, name: true } },
                        department: { select: { id: true, name: true } },
                    },
                },
            },
        });
        // Invalidate auth cache & chat profile cache immediately
        (0, auth_1.invalidateAuthCache)(userId, req.tenantId);
        (0, auth_me_cache_1.invalidateAuthMeCache)(userId, req.tenantId);
        (0, chat_routes_1.invalidateChatProfileCache)(userId, req.tenantId);
        return res.json({
            success: true,
            requireRelogin: false,
            message: "Profile information updated successfully.",
            user: {
                id: updatedUser.id,
                email: updatedUser.email,
                profile: updatedUser.profile,
                roles: updatedUser.roles.map((r) => r.role),
            },
        });
    }
    catch (err) {
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Internal server error" });
    }
});
// POST /api/auth/logout - Immediately clear server-side authorization cache & revoke device push subscription
exports.authRouter.post("/logout", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user?.userId || req.user?.id;
        const tenantId = req.user?.tenantId || req.tenantId;
        const { deviceId, endpoint } = req.body || {};
        if (userId) {
            (0, auth_1.invalidateAuthCache)(userId, tenantId || undefined);
            (0, auth_me_cache_1.invalidateAuthMeCache)(userId, tenantId || undefined);
            (0, chat_routes_1.invalidateChatProfileCache)(userId, tenantId || undefined);
            // If deviceId or endpoint supplied, revoke this specific device's push subscription
            if (tenantId && (deviceId || endpoint)) {
                await push_subscription_store_1.PushSubscriptionStore.revokeDeviceSubscription(tenantId, userId, deviceId || endpoint);
            }
            // Revoke the specific device session if available in token or body
            const sessionId = req.user?.sessionId || req.body?.sessionId;
            if (sessionId) {
                await (0, device_session_service_1.revokeSession)(sessionId, userId).catch(() => { });
            }
        }
        (0, auth_cookies_1.clearAuthCookies)(res, req);
        return res.json({ success: true, message: "Logged out and authorization cache cleared." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Logout failed" });
    }
});
// â”€â”€â”€ OAuth 2.0 Configuration & Social Login Handlers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// ─── Device Session Management ──────────────────────────────────────────────
// POST /api/auth/refresh — Rotate refresh token and issue new access token atomically
exports.authRouter.post("/refresh", async (req, res) => {
    try {
        const rawRefreshToken = req.body?.refreshToken || req.cookies?.["hrms_refresh_token"];
        const sessionId = typeof req.body?.sessionId === "string" && req.body.sessionId.trim()
            ? req.body.sessionId.trim()
            : undefined;
        if (!rawRefreshToken) {
            return res.status(401).json({ error: "Refresh token is required." });
        }
        const tokenHash = (0, device_session_service_1.hashRefreshToken)(rawRefreshToken);
        const rotationResult = await (0, device_session_service_1.rotateRefreshTokenByHash)(tokenHash, sessionId);
        if (!rotationResult) {
            (0, auth_cookies_1.clearAuthCookies)(res, req);
            return res.status(401).json({ error: "Session invalid, expired, or reuse detected. Please sign in again." });
        }
        const { refreshToken: newRefreshToken, session } = rotationResult;
        const user = session.user;
        if (!user) {
            return res.status(401).json({ error: "Associated user not found." });
        }
        const userTenantId = session.tenantId || user.profile?.tenantId;
        const refreshEmp = userTenantId && prisma?.employee?.findFirst
            ? await prisma.employee
                .findFirst({ where: { tenantId: userTenantId, userId: user.id }, select: { status: true } })
                .catch(() => null)
            : null;
        const refreshEmpStatus = String(refreshEmp?.status || "").toLowerCase();
        let isAlumniOnlyRefresh = false;
        if (["terminated", "inactive", "exited"].includes(refreshEmpStatus)) {
            isAlumniOnlyRefresh = await hasActiveAlumniPortalAccess(userTenantId, user.id);
            if (!isAlumniOnlyRefresh) {
                (0, auth_cookies_1.clearAuthCookies)(res, req);
                return res.status(403).json({
                    error: "Your employment is not active. Session ended.",
                    code: "EMPLOYMENT_TERMINATED",
                });
            }
        }
        const roles = isAlumniOnlyRefresh ? ["alumni"] : await resolveEffectiveUserRoles(user, userTenantId);
        const newAccessToken = (0, jwt_1.generateToken)({
            userId: user.id,
            email: user.email,
            tenantId: userTenantId,
            roles,
            sessionId: session.id,
            ...(isAlumniOnlyRefresh ? { alumniOnly: true } : {}),
        });
        // FIX-082: Preserve session-scoped (rememberMe=false) cookie policy across token refreshes
        const sessionWindowMs = session?.expiresAt && session?.createdAt
            ? new Date(session.expiresAt).getTime() - new Date(session.createdAt).getTime()
            : 30 * 24 * 60 * 60 * 1000;
        const isPersistentSession = sessionWindowMs > 2 * 24 * 60 * 60 * 1000;
        (0, auth_cookies_1.setAuthCookies)(res, newAccessToken, newRefreshToken, req, { rememberMe: isPersistentSession });
        return res.json({
            token: newAccessToken,
            refreshToken: newRefreshToken,
            sessionId: session.id,
        });
    }
    catch (err) {
        return res.status(500).json({ error: "Session refresh failed." });
    }
});
// GET /api/auth/sessions — List active device sessions for the authenticated user
exports.authRouter.get("/sessions", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user?.userId || req.user?.id;
        const tenantId = req.user?.tenantId;
        if (!userId)
            return res.status(401).json({ error: "Unauthorized." });
        const sessions = await (0, device_session_service_1.getActiveSessions)(userId, tenantId || undefined);
        return res.json({ sessions });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to retrieve sessions." });
    }
});
// DELETE /api/auth/sessions/:sessionId — Revoke a specific device session (own only)
exports.authRouter.delete("/sessions/:sessionId", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user?.userId || req.user?.id;
        if (!userId)
            return res.status(401).json({ error: "Unauthorized." });
        const { sessionId } = req.params;
        const success = await (0, device_session_service_1.revokeSession)(sessionId, userId);
        if (!success)
            return res.status(404).json({ error: "Session not found or already revoked." });
        (0, auth_me_cache_1.invalidateAuthMeCache)(userId, req.user?.tenantId || undefined);
        return res.json({ success: true, message: "Session revoked successfully." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to revoke session." });
    }
});
// POST /api/auth/sessions/revoke-all — Revoke all device sessions for the current user
exports.authRouter.post("/sessions/revoke-all", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user?.userId || req.user?.id;
        const tenantId = req.user?.tenantId;
        if (!userId)
            return res.status(401).json({ error: "Unauthorized." });
        const count = await (0, device_session_service_1.revokeAllSessions)(userId, tenantId || undefined);
        (0, auth_1.invalidateAuthCache)(userId, tenantId || undefined);
        (0, auth_me_cache_1.invalidateAuthMeCache)(userId, tenantId || undefined);
        return res.json({ success: true, revokedCount: count, message: `${count} session(s) revoked.` });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to revoke all sessions." });
    }
});
async function getPlatformOAuthConfig(req) {
    return oauth_factory_1.OAuthFactory.resolveConfig(req);
}
// GET /api/auth/oauth/config (Public endpoint for frontend auth buttons)
exports.authRouter.get("/oauth/config", async (req, res) => {
    try {
        const config = await getPlatformOAuthConfig(req);
        return res.json({
            oauthBaseUrl: config.oauthBaseUrl,
            google: {
                enabled: Boolean(config.google.enabled && config.google.clientId),
                configured: Boolean(config.google.clientId),
            },
            github: {
                enabled: Boolean(config.github.enabled && config.github.clientId),
                configured: Boolean(config.github.clientId),
            },
            microsoft: {
                enabled: Boolean(config.microsoft.enabled && config.microsoft.clientId),
                configured: Boolean(config.microsoft.clientId),
            },
            apple: {
                enabled: Boolean(config.apple.enabled && config.apple.clientId),
                configured: Boolean(config.apple.clientId),
            },
            linkedin: {
                enabled: Boolean(config.linkedin.enabled && config.linkedin.clientId),
                configured: Boolean(config.linkedin.clientId),
            },
            facebook: {
                enabled: Boolean(config.facebook.enabled && config.facebook.appId),
                configured: Boolean(config.facebook.appId),
            },
            slack: {
                enabled: Boolean(config.slack.enabled && config.slack.clientId),
                configured: Boolean(config.slack.clientId),
            },
            providers: {
                google: {
                    enabled: Boolean(config.google.enabled && config.google.clientId),
                    configured: Boolean(config.google.clientId),
                },
                github: {
                    enabled: Boolean(config.github.enabled && config.github.clientId),
                    configured: Boolean(config.github.clientId),
                },
                microsoft: {
                    enabled: Boolean(config.microsoft.enabled && config.microsoft.clientId),
                    configured: Boolean(config.microsoft.clientId),
                },
                apple: {
                    enabled: Boolean(config.apple.enabled && config.apple.clientId),
                    configured: Boolean(config.apple.clientId),
                },
                linkedin: {
                    enabled: Boolean(config.linkedin.enabled && config.linkedin.clientId),
                    configured: Boolean(config.linkedin.clientId),
                },
                facebook: {
                    enabled: Boolean(config.facebook.enabled && config.facebook.appId),
                    configured: Boolean(config.facebook.appId),
                },
                slack: {
                    enabled: Boolean(config.slack.enabled && config.slack.clientId),
                    configured: Boolean(config.slack.clientId),
                },
            },
        });
    }
    catch (err) {
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to fetch OAuth config" });
    }
});
// ─────────────────────────────────────────────
// OAuth Account Linking & Direct Sign-In Helpers
// ─────────────────────────────────────────────
const OAUTH_PROVIDER_LABELS = {
    google: "Google",
    facebook: "Facebook",
    linkedin: "LinkedIn",
    apple: "Apple",
    github: "GitHub",
    microsoft: "Microsoft",
    slack: "Slack",
};
function formatOAuthProviderLabel(provider) {
    const key = String(provider || "").toLowerCase();
    return OAUTH_PROVIDER_LABELS[key] || key.toUpperCase();
}
function decodeOidcIdTokenPayload(idToken) {
    if (!idToken || typeof idToken !== "string")
        return null;
    try {
        const parts = idToken.split(".");
        if (parts.length < 2)
            return null;
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
        const json = Buffer.from(padded, "base64").toString("utf8");
        return JSON.parse(json);
    }
    catch {
        return null;
    }
}
function buildQueryRedirectUrl(baseUrl, params) {
    try {
        const url = new URL(baseUrl);
        for (const [key, val] of Object.entries(params)) {
            if (val !== undefined && val !== "") {
                url.searchParams.set(key, val);
            }
        }
        return url.toString();
    }
    catch {
        const qs = new URLSearchParams();
        for (const [key, val] of Object.entries(params)) {
            if (val !== undefined && val !== "") {
                qs.set(key, val);
            }
        }
        const sep = baseUrl.includes("?") ? "&" : "?";
        return qs.toString() ? `${baseUrl}${sep}${qs.toString()}` : baseUrl;
    }
}
function extractRequestOrigin(req) {
    const headerOrigin = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
    if (headerOrigin)
        return headerOrigin;
    const referer = typeof req.headers.referer === "string" ? req.headers.referer.trim() : "";
    if (referer) {
        try {
            return new URL(referer).origin;
        }
        catch { }
    }
    return "";
}
// GET /api/auth/oauth/linked (Authenticated user's linked social accounts + platform provider status)
exports.authRouter.get("/oauth/linked", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId)
            return res.status(401).json({ error: "Authentication required" });
        const [linkedAccounts, publicConfig] = await Promise.all([
            prisma.userOAuthAccount.findMany({
                where: { userId },
                orderBy: { linkedAt: "asc" },
                select: {
                    id: true,
                    provider: true,
                    providerAccountId: true,
                    providerEmail: true,
                    providerName: true,
                    providerAvatarUrl: true,
                    linkedAt: true,
                    lastLoginAt: true,
                },
                take: (0, pagination_1.resolveSafeTake)(req),
                skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
            }),
            oauth_factory_1.OAuthFactory.getPublicConfig(req),
        ]);
        return res.json({
            linkedAccounts,
            providers: {
                google: publicConfig.providers.google,
                facebook: publicConfig.providers.facebook,
                linkedin: publicConfig.providers.linkedin,
                apple: publicConfig.providers.apple,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load linked accounts" });
    }
});
// POST /api/auth/oauth/link/:provider/start (Returns OAuth authorize URL with signed stateless link state)
exports.authRouter.post("/oauth/link/:provider/start", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId)
            return res.status(401).json({ error: "Authentication required" });
        const provider = String(req.params.provider || "").toLowerCase();
        if (!oauth_factory_1.LINKABLE_OAUTH_PROVIDERS.includes(provider)) {
            return res.status(400).json({
                error: `Unsupported account link provider '${provider}'. Supported providers: Google, Facebook, LinkedIn, Apple.`,
            });
        }
        const config = await getPlatformOAuthConfig(req);
        const providerCfg = await oauth_factory_1.OAuthFactory.getProviderConfig(provider, req);
        const label = formatOAuthProviderLabel(provider);
        if (!providerCfg.clientId) {
            return res.status(400).json({
                error: `${label} OAuth is not configured yet in Super Admin Settings.`,
                code: "OAUTH_PROVIDER_NOT_CONFIGURED",
            });
        }
        if (!providerCfg.enabled) {
            return res.status(400).json({
                error: `${label} OAuth sign-in is currently disabled in Super Admin Settings.`,
                code: "OAUTH_PROVIDER_DISABLED",
            });
        }
        const returnPath = oauth_factory_1.OAuthFactory.sanitizeReturnPath(req.body?.returnPath, "/profile");
        const rawOrigin = req.body?.returnOrigin || extractRequestOrigin(req);
        const returnOrigin = oauth_factory_1.OAuthFactory.sanitizeReturnOrigin(rawOrigin, config.frontendBaseUrl);
        const state = oauth_factory_1.OAuthFactory.createSignedState({
            mode: "link",
            provider,
            userId,
            returnOrigin,
            returnPath,
        });
        const authUrl = await oauth_factory_1.OAuthFactory.generateAuthUrl(provider, state, req);
        return res.json({
            authUrl,
            provider,
            returnPath,
        });
    }
    catch (err) {
        return res.status(err?.status || 400).json({
            error: err?.message || "Failed to initiate account linking",
        });
    }
});
// DELETE /api/auth/oauth/linked/:provider (Unlink a connected social account from current user)
exports.authRouter.delete("/oauth/linked/:provider", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user?.userId;
        if (!userId)
            return res.status(401).json({ error: "Authentication required" });
        const provider = String(req.params.provider || "").toLowerCase();
        if (!OAUTH_PROVIDER_LABELS[provider]) {
            return res.status(400).json({ error: `Unsupported OAuth provider '${provider}'.` });
        }
        const deleted = await prisma.userOAuthAccount.deleteMany({
            where: { userId, provider },
        });
        return res.json({
            success: true,
            provider,
            removed: deleted.count > 0,
            message: `${formatOAuthProviderLabel(provider)} account unlinked successfully.`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to unlink account" });
    }
});
// GET /api/auth/oauth/:provider (Initiates OAuth direct sign-in redirect to provider)
exports.authRouter.get("/oauth/:provider", async (req, res) => {
    const provider = String(req.params.provider || "").toLowerCase();
    const config = await getPlatformOAuthConfig(req);
    const rawOrigin = req.query?.returnOrigin || extractRequestOrigin(req);
    const returnOrigin = oauth_factory_1.OAuthFactory.sanitizeReturnOrigin(rawOrigin, config.frontendBaseUrl);
    const returnPath = typeof req.query?.returnPath === "string" && req.query.returnPath.trim()
        ? oauth_factory_1.OAuthFactory.sanitizeReturnPath(req.query.returnPath, "/auth")
        : "/auth";
    const safeRedirect = typeof req.query?.redirect === "string" && req.query.redirect.trim()
        ? oauth_factory_1.OAuthFactory.sanitizeReturnPath(req.query.redirect, "")
        : "";
    const state = oauth_factory_1.OAuthFactory.createSignedState({
        mode: "login",
        provider,
        returnOrigin,
        returnPath,
        redirect: safeRedirect || undefined,
    });
    if (!OAUTH_PROVIDER_LABELS[provider]) {
        return res.status(400).json({ error: "Unsupported OAuth provider" });
    }
    try {
        const providerCfg = await oauth_factory_1.OAuthFactory.getProviderConfig(provider, req);
        if (!providerCfg.clientId) {
            return res.redirect(buildQueryRedirectUrl(`${returnOrigin}${returnPath}`, {
                error: `${formatOAuthProviderLabel(provider)} OAuth is not configured yet in Super Admin Settings.`,
            }));
        }
        const authUrl = await oauth_factory_1.OAuthFactory.generateAuthUrl(provider, state, req);
        return res.redirect(authUrl);
    }
    catch (err) {
        return res.redirect(buildQueryRedirectUrl(`${returnOrigin}${returnPath}`, {
            error: err?.message || `Failed to start ${formatOAuthProviderLabel(provider)} sign-in.`,
        }));
    }
});
// GET & POST /api/auth/oauth/:provider/callback (Handles both Account Linking & Direct Sign-In)
async function handleOAuthCallback(req, res) {
    const provider = String(req.params.provider || "").toLowerCase();
    const providerLabel = formatOAuthProviderLabel(provider);
    const config = await getPlatformOAuthConfig(req);
    const code = req.query?.code || req.body?.code;
    const error = req.query?.error_description ||
        req.query?.error ||
        req.body?.error_description ||
        req.body?.error;
    const state = req.query?.state || req.body?.state;
    const signedState = oauth_factory_1.OAuthFactory.verifySignedState(state, provider);
    const isLinkMode = signedState?.mode === "link";
    const targetOrigin = oauth_factory_1.OAuthFactory.sanitizeReturnOrigin(signedState?.returnOrigin, config.frontendBaseUrl);
    const loginReturnPath = oauth_factory_1.OAuthFactory.sanitizeReturnPath(signedState?.returnPath, "/auth");
    const linkReturnUrl = `${targetOrigin}${oauth_factory_1.OAuthFactory.sanitizeReturnPath(signedState?.returnPath, "/profile")}`;
    const redirectFailure = (message) => {
        if (isLinkMode) {
            return res.redirect(buildQueryRedirectUrl(linkReturnUrl, { oauth_link_error: message }));
        }
        return res.redirect(buildQueryRedirectUrl(`${targetOrigin}${loginReturnPath}`, { error: message }));
    };
    if (error) {
        return redirectFailure(`${providerLabel} authorization cancelled or failed: ${error}`);
    }
    if (!code) {
        return redirectFailure(`Missing authorization code from ${providerLabel}.`);
    }
    if (state && !signedState && !oauth_factory_1.OAuthFactory.validateState(state, provider)) {
        return redirectFailure("Your sign-in or linking session expired. Please try again.");
    }
    if (isLinkMode && !signedState?.userId) {
        return redirectFailure("Invalid or expired account link session. Please try linking again.");
    }
    try {
        let providerAccountId = "";
        let email = "";
        let fullName = "";
        let avatarUrl = "";
        if (provider === "google") {
            // 1. Exchange code for access token
            const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    code,
                    client_id: config.google.clientId,
                    client_secret: config.google.clientSecret,
                    redirect_uri: config.google.callbackUrl,
                    grant_type: "authorization_code",
                }),
            });
            const tokenData = await tokenRes.json();
            if (!tokenData.access_token) {
                throw new Error(tokenData.error_description || "Failed to exchange Google authorization token");
            }
            const idClaims = decodeOidcIdTokenPayload(tokenData.id_token);
            // 2. Fetch user profile
            const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
                headers: { Authorization: `Bearer ${tokenData.access_token}` },
            });
            const userData = await userRes.json();
            providerAccountId = String(userData.id || idClaims?.sub || "").trim();
            email = String(userData.email || idClaims?.email || "").trim().toLowerCase();
            fullName = userData.name || userData.given_name || (email ? email.split("@")[0] : "Google User");
            avatarUrl = userData.picture || "";
        }
        else if (provider === "linkedin") {
            // 1. Exchange code for LinkedIn access token
            const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    grant_type: "authorization_code",
                    code,
                    client_id: config.linkedin.clientId,
                    client_secret: config.linkedin.clientSecret,
                    redirect_uri: config.linkedin.callbackUrl,
                }),
            });
            const tokenData = await tokenRes.json();
            if (!tokenData.access_token) {
                throw new Error(tokenData.error_description || "Failed to exchange LinkedIn authorization token");
            }
            // 2. Fetch userinfo from OpenID endpoint
            const userRes = await fetch("https://api.linkedin.com/v2/userinfo", {
                headers: { Authorization: `Bearer ${tokenData.access_token}` },
            });
            const userData = await userRes.json();
            const idClaims = decodeOidcIdTokenPayload(tokenData.id_token);
            providerAccountId = String(userData.sub || userData.id || idClaims?.sub || "").trim();
            email = String(userData.email || idClaims?.email || "").trim().toLowerCase();
            fullName =
                userData.name ||
                    `${userData.given_name || ""} ${userData.family_name || ""}`.trim() ||
                    (email ? email.split("@")[0] : "LinkedIn User");
            avatarUrl = userData.picture || "";
        }
        else if (provider === "facebook") {
            // 1. Exchange code for Facebook token
            const tokenUrl = `https://graph.facebook.com/v19.0/oauth/access_token?client_id=${encodeURIComponent(config.facebook.appId || config.facebook.clientId)}&client_secret=${encodeURIComponent(config.facebook.appSecret || config.facebook.clientSecret)}&redirect_uri=${encodeURIComponent(config.facebook.callbackUrl)}&code=${encodeURIComponent(code)}`;
            const tokenRes = await fetch(tokenUrl);
            const tokenData = await tokenRes.json();
            if (!tokenData.access_token) {
                throw new Error(tokenData.error?.message || "Failed to exchange Facebook authorization token");
            }
            // 2. Fetch user info
            const userRes = await fetch(`https://graph.facebook.com/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(tokenData.access_token)}`);
            const userData = await userRes.json();
            providerAccountId = String(userData.id || "").trim();
            email = String(userData.email || (providerAccountId ? `${providerAccountId}@facebook.user` : ""))
                .trim()
                .toLowerCase();
            fullName = userData.name || (email ? email.split("@")[0] : "Facebook User");
            avatarUrl = userData.picture?.data?.url || "";
        }
        else if (provider === "apple") {
            // Parse first-auth user metadata if Apple included it in form_post body
            let parsedAppleUser = null;
            if (req.body?.user) {
                try {
                    parsedAppleUser = typeof req.body.user === "string" ? JSON.parse(req.body.user) : req.body.user;
                }
                catch { }
            }
            // Exchange code for Apple id_token when Apple signing credentials are configured
            let appleIdToken = typeof req.body?.id_token === "string" ? req.body.id_token : undefined;
            if (!appleIdToken && config.apple.clientId && config.apple.teamId && config.apple.keyId && config.apple.privateKey) {
                const appleClientSecret = oauth_factory_1.OAuthFactory.generateAppleClientSecret(config.apple);
                if (appleClientSecret) {
                    const tokenRes = await fetch("https://appleid.apple.com/auth/token", {
                        method: "POST",
                        headers: { "Content-Type": "application/x-www-form-urlencoded" },
                        body: new URLSearchParams({
                            client_id: config.apple.clientId,
                            client_secret: appleClientSecret,
                            code,
                            grant_type: "authorization_code",
                            redirect_uri: config.apple.callbackUrl,
                        }),
                    });
                    const tokenData = await tokenRes.json();
                    if (tokenData.id_token) {
                        appleIdToken = tokenData.id_token;
                    }
                    else if (tokenData.error) {
                        throw new Error(tokenData.error_description || `Apple token exchange failed: ${tokenData.error}`);
                    }
                }
            }
            const appleClaims = decodeOidcIdTokenPayload(appleIdToken);
            providerAccountId = String(appleClaims?.sub || "").trim();
            email = String(appleClaims?.email ||
                parsedAppleUser?.email ||
                (providerAccountId ? `${providerAccountId}@privaterelay.appleid.com` : ""))
                .trim()
                .toLowerCase();
            const first = parsedAppleUser?.name?.firstName || "";
            const last = parsedAppleUser?.name?.lastName || "";
            fullName = `${first} ${last}`.trim() || (email ? email.split("@")[0] : "Apple User");
            if (!providerAccountId && !email) {
                throw new Error("Could not verify Apple identity. Please ensure Apple Team ID, Key ID, and Private Key are configured in Super Admin Settings.");
            }
        }
        else if (provider === "github") {
            // 1. Exchange code for GitHub token
            const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                },
                body: JSON.stringify({
                    client_id: config.github.clientId,
                    client_secret: config.github.clientSecret,
                    code,
                    redirect_uri: config.github.callbackUrl,
                }),
            });
            const tokenData = await tokenRes.json();
            if (!tokenData.access_token) {
                throw new Error(tokenData.error_description || "Failed to exchange GitHub authorization token");
            }
            // 2. Fetch user profile
            const userRes = await fetch("https://api.github.com/user", {
                headers: {
                    Authorization: `Bearer ${tokenData.access_token}`,
                    "User-Agent": "MasterHRMS-OAuth",
                },
            });
            const userData = await userRes.json();
            providerAccountId = String(userData.id || "").trim();
            email = String(userData.email || "").trim().toLowerCase();
            fullName = userData.name || userData.login || (email ? email.split("@")[0] : "GitHub User");
            avatarUrl = userData.avatar_url || "";
            if (!email) {
                const emailRes = await fetch("https://api.github.com/user/emails", {
                    headers: {
                        Authorization: `Bearer ${tokenData.access_token}`,
                        "User-Agent": "MasterHRMS-OAuth",
                    },
                });
                const emails = await emailRes.json();
                if (Array.isArray(emails)) {
                    const primary = emails.find((e) => e.primary && e.verified) || emails[0];
                    if (primary?.email)
                        email = String(primary.email).trim().toLowerCase();
                }
            }
        }
        else if (provider === "microsoft") {
            // 1. Exchange code for Microsoft token
            const tenant = config.microsoft.tenantId || "common";
            const tokenRes = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    client_id: config.microsoft.clientId,
                    client_secret: config.microsoft.clientSecret,
                    code,
                    redirect_uri: config.microsoft.callbackUrl,
                    grant_type: "authorization_code",
                }),
            });
            const tokenData = await tokenRes.json();
            if (!tokenData.access_token) {
                throw new Error(tokenData.error_description || "Failed to exchange Microsoft authorization token");
            }
            // 2. Fetch user profile from Microsoft Graph
            const userRes = await fetch("https://graph.microsoft.com/v1.0/me", {
                headers: { Authorization: `Bearer ${tokenData.access_token}` },
            });
            const userData = await userRes.json();
            providerAccountId = String(userData.id || "").trim();
            email = String(userData.mail || userData.userPrincipalName || "").trim().toLowerCase();
            fullName =
                userData.displayName ||
                    `${userData.givenName || ""} ${userData.surname || ""}`.trim() ||
                    (email ? email.split("@")[0] : "Microsoft User");
        }
        else if (provider === "slack") {
            // 1. Exchange code for Slack OpenID Connect token
            const tokenRes = await fetch("https://slack.com/api/openid.connect.token", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    code,
                    client_id: config.slack.clientId,
                    client_secret: config.slack.clientSecret,
                    redirect_uri: config.slack.callbackUrl,
                    grant_type: "authorization_code",
                }),
            });
            const tokenData = await tokenRes.json();
            if (!tokenData.ok && !tokenData.access_token) {
                throw new Error(tokenData.error || "Failed to exchange Slack authorization token");
            }
            // 2. Fetch user profile from Slack OpenID Connect endpoint
            const userRes = await fetch("https://slack.com/api/openid.connect.userInfo", {
                headers: { Authorization: `Bearer ${tokenData.access_token}` },
            });
            const userData = await userRes.json();
            if (!userData.ok && !userData.email) {
                throw new Error(userData.error || "Failed to retrieve Slack user profile");
            }
            providerAccountId = String(userData.sub || userData["https://slack.com/user_id"] || "").trim();
            email = String(userData.email || "").trim().toLowerCase();
            fullName = userData.name || (email ? email.split("@")[0] : "Slack User");
            avatarUrl = userData.picture || "";
        }
        else {
            throw new Error(`Unsupported OAuth provider: ${provider}`);
        }
        const effectiveAccountId = providerAccountId || email;
        // ─────────────────────────────────────────────────────────────────────────
        // BRANCH A: ACCOUNT LINKING FLOW (User initiated link from Profile page)
        // ─────────────────────────────────────────────────────────────────────────
        if (isLinkMode && signedState?.userId) {
            const linkUserId = signedState.userId;
            if (!effectiveAccountId) {
                return redirectFailure(`Could not retrieve unique account identifier from ${providerLabel}.`);
            }
            const targetUser = await prisma.user.findUnique({
                where: { id: linkUserId },
                select: { id: true, email: true },
            });
            if (!targetUser) {
                return redirectFailure("Your MasterHRMS user account could not be found.");
            }
            // Prevent hijacking: reject if this social account is already linked to a different user
            const existingBinding = await prisma.userOAuthAccount.findUnique({
                where: {
                    provider_providerAccountId: {
                        provider,
                        providerAccountId: effectiveAccountId,
                    },
                },
            });
            if (existingBinding && existingBinding.userId !== linkUserId) {
                return redirectFailure(`This ${providerLabel} account is already linked to another MasterHRMS account. Unlink it there first or select another account.`);
            }
            await prisma.userOAuthAccount.upsert({
                where: {
                    userId_provider: {
                        userId: linkUserId,
                        provider,
                    },
                },
                create: {
                    userId: linkUserId,
                    provider,
                    providerAccountId: effectiveAccountId,
                    providerEmail: email || null,
                    providerName: fullName || null,
                    providerAvatarUrl: avatarUrl || null,
                    linkedAt: new Date(),
                },
                update: {
                    providerAccountId: effectiveAccountId,
                    providerEmail: email || null,
                    providerName: fullName || null,
                    providerAvatarUrl: avatarUrl || null,
                    linkedAt: new Date(),
                },
            });
            return res.redirect(buildQueryRedirectUrl(linkReturnUrl, {
                oauth_linked: provider,
            }));
        }
        // ─────────────────────────────────────────────────────────────────────────
        // BRANCH B: DIRECT SIGN-IN FLOW (Resolves Linked Account FIRST, then Email)
        // ─────────────────────────────────────────────────────────────────────────
        if (!effectiveAccountId && !email) {
            throw new Error(`Could not retrieve verified account details from ${providerLabel}`);
        }
        const userInclude = {
            profile: { include: { tenant: true } },
            roles: true,
            workspaceRoleAssignments: true,
            employees: { select: { id: true, tenantId: true, status: true } },
        };
        let user = null;
        let matchedLinkedAccountId = null;
        // Priority 1: Direct lookup via linked UserOAuthAccount (works even when social email != HRMS work email!)
        if (effectiveAccountId) {
            const linked = await prisma.userOAuthAccount.findUnique({
                where: {
                    provider_providerAccountId: {
                        provider,
                        providerAccountId: effectiveAccountId,
                    },
                },
                include: {
                    user: { include: userInclude },
                },
            });
            if (linked?.user) {
                user = linked.user;
                matchedLinkedAccountId = linked.id;
            }
        }
        // Priority 2: Case-insensitive email lookup for existing MasterHRMS account
        if (!user && email) {
            user = await prisma.user.findFirst({
                where: { email: { equals: email, mode: "insensitive" } },
                include: userInclude,
            });
            // Auto-link this social identity if user matched by email and provider isn't bound elsewhere
            if (user && effectiveAccountId) {
                try {
                    const [existingForProvider, existingForUser] = await Promise.all([
                        prisma.userOAuthAccount.findUnique({
                            where: {
                                provider_providerAccountId: { provider, providerAccountId: effectiveAccountId },
                            },
                        }),
                        prisma.userOAuthAccount.findUnique({
                            where: {
                                userId_provider: { userId: user.id, provider },
                            },
                        }),
                    ]);
                    if (!existingForProvider && !existingForUser) {
                        const createdLink = await prisma.userOAuthAccount.create({
                            data: {
                                userId: user.id,
                                provider,
                                providerAccountId: effectiveAccountId,
                                providerEmail: email || null,
                                providerName: fullName || null,
                                providerAvatarUrl: avatarUrl || null,
                                linkedAt: new Date(),
                                lastLoginAt: new Date(),
                            },
                        });
                        matchedLinkedAccountId = createdLink.id;
                    }
                }
                catch (linkErr) {
                    console.warn(`[OAuth] Auto-link skipped for ${provider}:`, linkErr?.message);
                }
            }
        }
        // Check host context of targetOrigin for multi-tenant / Super Admin portal safety
        let originHostContext = null;
        try {
            originHostContext = (0, workspace_host_1.resolveHostContext)(new URL(targetOrigin).host);
        }
        catch { }
        // Priority 3: Public OAuth self-registration is disabled; account must be provisioned first
        if (!user) {
            if (originHostContext?.type === "super") {
                return redirectFailure(`No Super Administrator account is linked to this ${providerLabel} account. Sign in with your password and link ${providerLabel} from your Profile page first.`);
            }
            return redirectFailure(`Public signup is disabled. Your account must first be provisioned by your Super Administrator or Organization Admin before signing in with ${providerLabel}.`);
        }
        if (!user) {
            throw new Error("Failed to create or retrieve user account.");
        }
        // Enforce Super Admin / Tenant host isolation for linked logins
        const isSuperUser = (user.roles || []).some((r) => r.role === "super_admin");
        if (originHostContext?.type === "super" && !isSuperUser) {
            return redirectFailure("Access denied. Only Super Administrators can sign in through this portal.");
        }
        if (originHostContext?.type === "tenant") {
            const hostTenant = await prisma.tenant.findUnique({
                where: { slug: originHostContext.slug.toLowerCase() },
                select: { id: true, slug: true },
            });
            if (hostTenant && !isSuperUser) {
                const userTenantId = user.profile?.tenantId ||
                    user.roles?.find((r) => r.tenantId === hostTenant.id)?.tenantId ||
                    user.workspaceRoleAssignments?.find((a) => a.tenantId === hostTenant.id)?.tenantId;
                if (userTenantId !== hostTenant.id) {
                    return redirectFailure("This linked account does not belong to this workspace.");
                }
            }
        }
        // Block terminated employees
        const userTenantId = user.profile?.tenantId || null;
        if (userTenantId && !isSuperUser) {
            const matchingEmployee = user.employees?.find((e) => e.tenantId === userTenantId);
            if (matchingEmployee && matchingEmployee.status === "terminated") {
                return redirectFailure("Your employment has been terminated. Login access is disabled.");
            }
        }
        // Update lastLoginAt & fresh metadata on the matched UserOAuthAccount record
        if (matchedLinkedAccountId) {
            prisma.userOAuthAccount
                .update({
                where: { id: matchedLinkedAccountId },
                data: {
                    lastLoginAt: new Date(),
                    ...(email ? { providerEmail: email } : {}),
                    ...(fullName ? { providerName: fullName } : {}),
                    ...(avatarUrl ? { providerAvatarUrl: avatarUrl } : {}),
                },
            })
                .catch(() => { });
        }
        const effectiveRoles = await resolveEffectiveUserRoles(user, userTenantId);
        const roles = effectiveRoles.length > 0 ? effectiveRoles : ["employee"];
        let sessionResult = null;
        try {
            const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1";
            const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
            sessionResult = await (0, device_session_service_1.createDeviceSession)({
                userId: user.id,
                tenantId: userTenantId,
                ipAddress: clientIp,
                userAgent: req.headers["user-agent"],
            });
            (0, login_history_service_1.recordLoginHistory)(req, user.id).catch(() => { });
        }
        catch (err) {
            console.warn("[OAuth] Device session create failure:", err?.message);
        }
        const token = (0, jwt_1.generateToken)({
            userId: user.id,
            email: user.email,
            tenantId: userTenantId,
            roles,
            sessionId: sessionResult?.sessionId,
        });
        const tenantSlug = !isSuperUser ? user.profile?.tenant?.slug || undefined : undefined;
        const canCompleteOAuthOnboarding = roles.some((r) => ["tenant_admin", "workspace_admin", "organization_admin", "admin", "owner"].includes(String(r).toLowerCase()));
        const requiresOAuthOnboarding = Boolean(!isSuperUser &&
            user.profile?.tenant &&
            !user.profile.tenant.isOnboarded &&
            canCompleteOAuthOnboarding);
        const oauthOnboardingGate = await (0, tenant_onboarding_service_1.resolveOnboardingGateForUser)({
            tenantId: userTenantId || null,
            isSuperAdmin: isSuperUser,
            isImpersonating: false,
            isTenantAdmin: canCompleteOAuthOnboarding,
            tenantIsOnboarded: user.profile?.tenant?.isOnboarded,
            tenantCreatedAt: user.profile?.tenant?.createdAt,
            tenantName: user.profile?.tenant?.name,
        }).catch(() => ({
            requiresOnboarding: requiresOAuthOnboarding,
            onboardingStatus: requiresOAuthOnboarding ? "PASSWORD_CONFIGURED" : "COMPLETED",
            onboardingRoute: requiresOAuthOnboarding ? "/onboarding/personal-profile" : "/tenant/dashboard",
            tourStatus: "not_started",
            tourCurrentStep: 0,
        }));
        const oauthRedirectTarget = oauthOnboardingGate.requiresOnboarding
            ? oauthOnboardingGate.onboardingRoute || "/onboarding/personal-profile"
            : sanitizeHandoffRedirect(signedState?.redirect) || undefined;
        (0, auth_cookies_1.setAuthCookies)(res, token, sessionResult?.refreshToken || null, req);
        const handoff = await persistHandoffCodeRecord({
            userId: user.id,
            tenantId: userTenantId,
            token,
            refreshToken: sessionResult?.refreshToken || null,
            redirect: oauthRedirectTarget || null,
        });
        return res.redirect(buildQueryRedirectUrl(`${targetOrigin}${loginReturnPath}`, {
            code: handoff.code,
            provider,
            tenantSlug,
            redirect: oauthRedirectTarget,
        }));
    }
    catch (err) {
        console.error(`OAuth Callback Error (${provider}):`, err);
        return redirectFailure(err?.message || `OAuth authentication failed with ${providerLabel}`);
    }
}
exports.authRouter.get("/oauth/:provider/callback", handleOAuthCallback);
exports.authRouter.post("/oauth/:provider/callback", handleOAuthCallback);
/**
 * PUT /api/auth/tenant
 * Updates organization details (name, logoUrl) for current tenant
 */
exports.authRouter.put("/tenant", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.status(400).json({ error: "Tenant context is required." });
        const { name, logoUrl, timezone } = req.body;
        const updated = await prisma.tenant.update({
            where: { id: tenantId },
            data: {
                ...(name && { name: String(name).trim() }),
                ...(logoUrl !== undefined && { logoUrl }),
                ...(timezone && { timezone: String(timezone).trim() }),
            },
        });
        (0, auth_1.invalidateAuthCache)(undefined, tenantId);
        (0, auth_me_cache_1.invalidateAuthMeCache)(undefined, tenantId);
        return res.json({ success: true, tenant: updated });
    }
    catch (err) {
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to update tenant organization." });
    }
});
/**
 * POST /api/auth/profile/avatar
 * Allows ANY authenticated user to upload or replace their profile avatar image
 */
exports.authRouter.post("/profile/avatar", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId;
        const tenantId = req.user.tenantId || req.tenantId || undefined;
        const { imageDataUrl } = req.body || {};
        if (!imageDataUrl || typeof imageDataUrl !== "string") {
            return res.status(400).json({ error: "An image file (data URL) is required." });
        }
        const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i);
        if (!match) {
            return res.status(400).json({ error: "Unsupported image format. Please upload PNG, JPG, WEBP, or GIF." });
        }
        const mime = match[1].toLowerCase();
        const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : mime === "image/gif" ? "gif" : "jpg";
        const buffer = Buffer.from(match[2], "base64");
        if (buffer.length === 0) {
            return res.status(400).json({ error: "Uploaded image is empty." });
        }
        if (buffer.length > 3 * 1024 * 1024) {
            return res.status(400).json({ error: "Profile image must be 3 MB or smaller." });
        }
        const avatarsDir = path_1.default.join((0, media_service_1.getUploadsRoot)(), "avatars");
        if (!fs_1.default.existsSync(avatarsDir)) {
            fs_1.default.mkdirSync(avatarsDir, { recursive: true });
        }
        // Remove previous local avatar file if one exists
        const existingProfile = await prisma.profile.findUnique({ where: { userId } });
        if (existingProfile?.avatarUrl && existingProfile.avatarUrl.startsWith("/uploads/avatars/")) {
            const oldFile = path_1.default.basename(existingProfile.avatarUrl);
            const oldAbs = path_1.default.join(avatarsDir, oldFile);
            if (fs_1.default.existsSync(oldAbs)) {
                fs_1.default.unlinkSync(oldAbs);
            }
        }
        const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
        const fileName = `${safeUserId}-${Date.now()}.${ext}`;
        const absPath = path_1.default.join(avatarsDir, fileName);
        fs_1.default.writeFileSync(absPath, buffer);
        const avatarUrl = `/uploads/avatars/${fileName}`;
        await prisma.profile.upsert({
            where: { userId },
            update: { avatarUrl },
            create: {
                userId,
                email: req.user.email || "",
                fullName: req.user.email?.split("@")[0] || "User",
                tenantId: tenantId || null,
                avatarUrl,
            },
        });
        (0, auth_1.invalidateAuthCache)(userId, tenantId);
        (0, auth_me_cache_1.invalidateAuthMeCache)(userId, tenantId);
        (0, chat_routes_1.invalidateChatProfileCache)(userId, tenantId);
        return res.json({
            success: true,
            avatarUrl,
            message: "Profile image updated successfully.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to upload profile image." });
    }
});
/**
 * DELETE /api/auth/profile/avatar
 * Allows ANY authenticated user to remove their profile avatar image
 */
exports.authRouter.delete("/profile/avatar", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId;
        const tenantId = req.user.tenantId || req.tenantId || undefined;
        const existingProfile = await prisma.profile.findUnique({ where: { userId } });
        if (existingProfile?.avatarUrl && existingProfile.avatarUrl.startsWith("/uploads/avatars/")) {
            const avatarsDir = path_1.default.join((0, media_service_1.getUploadsRoot)(), "avatars");
            const oldAbs = path_1.default.join(avatarsDir, path_1.default.basename(existingProfile.avatarUrl));
            if (fs_1.default.existsSync(oldAbs)) {
                fs_1.default.unlinkSync(oldAbs);
            }
        }
        await prisma.profile.updateMany({
            where: { userId },
            data: { avatarUrl: null },
        });
        (0, auth_1.invalidateAuthCache)(userId, tenantId);
        (0, auth_me_cache_1.invalidateAuthMeCache)(userId, tenantId);
        (0, chat_routes_1.invalidateChatProfileCache)(userId, tenantId);
        return res.json({
            success: true,
            avatarUrl: null,
            message: "Profile image removed successfully.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to remove profile image." });
    }
});
/**
 * POST /api/auth/change-password/request-otp
 * Triggers a 6-digit confirmation OTP email before changing password (for ALL users)
 */
exports.authRouter.post("/change-password/request-otp", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId;
        const { currentPassword } = req.body || {};
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { profile: true },
        });
        if (!user) {
            return res.status(404).json({ error: "User record not found." });
        }
        // If currentPassword was provided, verify it up front for immediate UX feedback
        if (currentPassword) {
            const isMatch = await (0, password_worker_pool_1.verifyPasswordQueued)(String(currentPassword), user.passwordHash);
            if (!isMatch) {
                return res.status(400).json({ error: "Incorrect current password." });
            }
        }
        const otp = crypto_1.default.randomInt(100000, 999999).toString();
        const otpHash = crypto_1.default.createHash("sha256").update(otp).digest("hex");
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 mins
        const existingSetting = await prisma.setting.findFirst({
            where: {
                scope: "USER",
                scopeId: userId,
                group: "password_change_otp",
                key: "otp",
            },
        });
        const payload = { otpHash, expiresAt, createdAt: new Date().toISOString() };
        if (existingSetting) {
            await prisma.setting.update({
                where: { id: existingSetting.id },
                data: { valueJson: payload, valueType: "json" },
            });
        }
        else {
            await prisma.setting.create({
                data: {
                    scope: "USER",
                    scopeId: userId,
                    group: "password_change_otp",
                    key: "otp",
                    valueJson: payload,
                    valueType: "json",
                },
            });
        }
        let emailSent = true;
        try {
            await (0, email_1.sendTwoFactorOtpEmail)({
                toEmail: user.email,
                otp,
                fullName: user.profile?.fullName || undefined,
                isSetup: false,
            });
        }
        catch (mailErr) {
            emailSent = false;
            console.warn("[Change Password OTP] Email delivery warning:", mailErr?.message || mailErr);
        }
        const isProd = process.env.NODE_ENV === "production";
        return res.json({
            success: true,
            maskedEmail: (0, otp_1.maskEmail)(user.email),
            emailSent,
            ...(!isProd && !emailSent ? { devOtp: otp } : {}),
            message: emailSent
                ? `A 6-digit password confirmation OTP has been sent to ${(0, otp_1.maskEmail)(user.email)}.`
                : "Password confirmation OTP generated (SMTP unavailable in local dev).",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to send confirmation OTP." });
    }
});
/**
 * POST /api/auth/change-password
 * Allows ANY authenticated user/employee to change their password after Email OTP confirmation
 */
exports.authRouter.post("/change-password", auth_1.requireAuth, async (req, res) => {
    try {
        const userId = req.user.userId;
        const tenantId = req.user.tenantId || req.tenantId || undefined;
        const { currentPassword, newPassword, otp, otpCode } = req.body || {};
        const resolvedOtp = String(otp || otpCode || "").trim();
        if (!currentPassword) {
            return res.status(400).json({ error: "Current password is required." });
        }
        if (!newPassword || String(newPassword).length < 6) {
            return res.status(400).json({ error: "New password must be at least 6 characters long." });
        }
        if (!resolvedOtp || resolvedOtp.length !== 6) {
            return res.status(400).json({ error: "A valid 6-digit confirmation OTP from your email is required." });
        }
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { profile: true },
        });
        if (!user) {
            return res.status(404).json({ error: "User record not found." });
        }
        const isMatch = await (0, password_worker_pool_1.verifyPasswordQueued)(String(currentPassword), user.passwordHash);
        if (!isMatch) {
            return res.status(400).json({ error: "Incorrect current password." });
        }
        const otpSetting = await prisma.setting.findFirst({
            where: {
                scope: "USER",
                scopeId: userId,
                group: "password_change_otp",
                key: "otp",
            },
        });
        if (!otpSetting?.valueJson) {
            return res.status(400).json({ error: "No active confirmation OTP found. Please request a new OTP email first." });
        }
        const parsedOtp = otpSetting.valueJson;
        if (!parsedOtp?.otpHash || !parsedOtp?.expiresAt || new Date(parsedOtp.expiresAt).getTime() < Date.now()) {
            await prisma.setting.delete({ where: { id: otpSetting.id } }).catch(() => { });
            return res.status(400).json({ error: "Confirmation OTP has expired. Please request a new OTP." });
        }
        const providedHash = crypto_1.default.createHash("sha256").update(resolvedOtp).digest("hex");
        if (providedHash !== parsedOtp.otpHash) {
            return res.status(400).json({ error: "Invalid confirmation OTP. Please check your email and try again." });
        }
        const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(String(newPassword));
        await prisma.user.update({
            where: { id: userId },
            data: { passwordHash },
        });
        await prisma.setting.delete({ where: { id: otpSetting.id } }).catch(() => { });
        // Revoke all active sessions so user must re-login with the updated password
        await (0, device_session_service_1.revokeAllSessions)(userId).catch(() => { });
        (0, auth_1.invalidateAuthCache)(userId, tenantId);
        (0, auth_me_cache_1.invalidateAuthMeCache)(userId, tenantId);
        await (0, email_1.sendPasswordChangedEmail)({
            toEmail: user.email,
            userName: user.profile?.fullName || user.email.split("@")[0],
            tenantId,
        }).catch((mailErr) => console.warn("[Change Password] notification email warning:", mailErr?.message));
        return res.json({
            success: true,
            requireRelogin: true,
            message: "Your password has been changed successfully. Please sign in with your new password.",
        });
    }
    catch (err) {
        return res.status(err instanceof zod_1.z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to update password." });
    }
});
/**
 * POST /api/auth/admin/users/:userId/disable-2fa
 * Allows Tenant Admin / HR Admin / Super Admin to disable 2FA for any user in their tenant
 */
exports.authRouter.post("/admin/users/:userId/disable-2fa", auth_1.requireAuth, async (req, res) => {
    try {
        const targetUserId = String(req.params.userId || "").trim();
        const callerRoles = (req.user?.roles || []).map((r) => r.toLowerCase());
        const isSuperAdmin = callerRoles.includes("super_admin");
        const isTenantAdmin = isSuperAdmin ||
            callerRoles.includes("tenant_admin") ||
            callerRoles.includes("hr_admin") ||
            callerRoles.includes("admin") ||
            callerRoles.includes("owner");
        if (!isTenantAdmin) {
            return res.status(403).json({ error: "Only Tenant Administrators can disable 2FA for other users." });
        }
        if (!targetUserId) {
            return res.status(400).json({ error: "Target user ID is required." });
        }
        const targetUser = await prisma.user.findUnique({
            where: { id: targetUserId },
            include: { profile: true },
        });
        if (!targetUser) {
            return res.status(404).json({ error: "Target user not found." });
        }
        const callerTenantId = req.user?.tenantId || req.tenantId;
        if (!isSuperAdmin && targetUser.profile?.tenantId !== callerTenantId) {
            return res.status(403).json({ error: "Cannot modify 2FA settings for a user outside your organization." });
        }
        await prisma.user.update({
            where: { id: targetUserId },
            data: {
                twoFactorEnabled: false,
                twoFactorSecret: null,
                twoFactorBackupCodes: null,
                twoFactorConfirmedAt: null,
            },
        });
        await prisma.twoFactorOtp.deleteMany({ where: { userId: targetUserId } }).catch(() => { });
        (0, auth_1.invalidateAuthCache)(targetUserId, targetUser.profile?.tenantId || undefined);
        (0, auth_me_cache_1.invalidateAuthMeCache)(targetUserId, targetUser.profile?.tenantId || undefined);
        await (0, email_1.sendTwoFactorSecurityEmail)({
            toEmail: targetUser.email,
            userName: targetUser.profile?.fullName || targetUser.email.split("@")[0],
            action: "DISABLED",
            tenantId: targetUser.profile?.tenantId || undefined,
        }).catch((mailErr) => console.warn("[Admin Disable 2FA] security email warning:", mailErr?.message));
        return res.json({
            success: true,
            userId: targetUserId,
            twoFactorEnabled: false,
            message: `Two-Factor Authentication has been disabled for ${targetUser.profile?.fullName || targetUser.email}.`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to disable user 2FA." });
    }
});
