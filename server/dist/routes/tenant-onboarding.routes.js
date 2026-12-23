"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tenantOnboardingRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const otp_1 = require("../lib/otp");
const email_1 = require("../lib/email");
const password_worker_pool_1 = require("../lib/password-worker-pool");
const jwt_1 = require("../lib/jwt");
const auth_cookies_1 = require("../lib/auth-cookies");
const device_session_service_1 = require("../services/device-session.service");
const company_profile_service_1 = require("../services/company-profile/company-profile.service");
const workspace_host_1 = require("../lib/workspace-host");
const tenant_lifecycle_sync_service_1 = require("../services/tenant-lifecycle-sync.service");
const tenant_onboarding_service_1 = require("../services/tenant-onboarding.service");
const db = prisma_1.rawPrisma || prisma_1.prisma;
exports.tenantOnboardingRouter = (0, express_1.Router)();
const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;
async function isAuthorizedTenantAdmin(req) {
    const userId = req.user?.userId;
    const tenantId = req.user?.tenantId;
    if (!userId || !tenantId)
        return false;
    const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase());
    if (roles.includes("super_admin") && req.user?.isImpersonating)
        return true;
    if (roles.some((r) => ["tenant_admin", "workspace_admin", "organization_admin", "company_admin", "admin", "owner"].includes(r))) {
        return true;
    }
    const assignment = await db.userRoleAssignment
        .findUnique({
        where: { userId_tenantId: { userId, tenantId } },
        include: { role: { select: { name: true, isActive: true } } },
    })
        .catch(() => null);
    const roleName = String(assignment?.role?.name || "")
        .toLowerCase()
        .replace(/[-_ ]/g, "");
    return Boolean(assignment?.role?.isActive &&
        ["workspaceadmin", "tenantadmin", "organizationadmin", "companyadmin", "owner"].includes(roleName));
}
async function requireOnboardingAdmin(req, res) {
    if (!req.user?.tenantId) {
        res.status(403).json({ error: "Tenant workspace context required.", code: "TENANT_CONTEXT_REQUIRED" });
        return false;
    }
    const ok = await isAuthorizedTenantAdmin(req);
    if (!ok) {
        res.status(403).json({
            error: "Only Tenant Administrators can perform workspace onboarding.",
            code: "TENANT_ADMIN_ONLY",
        });
        return false;
    }
    return true;
}
// ---------------------------------------------------------------------------
// 1. PUBLIC — GET /api/onboarding/invitation/:token
// Validates invitation URL and returns Tenant Name, Admin Name, Admin Email & state
// ---------------------------------------------------------------------------
exports.tenantOnboardingRouter.get("/invitation/:token", async (req, res) => {
    try {
        const rawToken = String(req.params.token || "").trim();
        if (!rawToken || rawToken.length < 16) {
            return res.status(400).json({
                valid: false,
                code: "INVITATION_INVALID",
                error: "Invalid invitation link. Please request a fresh invitation from your Platform Administrator.",
            });
        }
        const { tokenHash, record } = await (0, tenant_onboarding_service_1.getInvitationTokenRecord)(rawToken);
        if (!record) {
            return res.status(404).json({
                valid: false,
                code: "INVITATION_INVALID",
                error: "This invitation link is invalid or does not exist.",
            });
        }
        if (record.revokedAt) {
            return res.status(410).json({
                valid: false,
                code: "INVITATION_REVOKED",
                error: "A newer invitation was sent for this workspace. Please open the latest invitation link.",
            });
        }
        if (new Date(record.expiresAt).getTime() <= Date.now()) {
            return res.status(410).json({
                valid: false,
                code: "INVITATION_EXPIRED",
                error: "This invitation link has expired. Please ask your Platform Administrator to resend the invitation.",
            });
        }
        const [tenant, state] = await Promise.all([
            db.tenant.findUnique({
                where: { id: record.tenantId },
                select: { id: true, name: true, slug: true, logoUrl: true, isOnboarded: true, createdAt: true },
            }),
            (0, tenant_onboarding_service_1.getTenantOnboardingState)(record.tenantId),
        ]);
        if (!tenant) {
            return res.status(404).json({
                valid: false,
                code: "TENANT_NOT_FOUND",
                error: "Associated tenant workspace was not found.",
            });
        }
        if (record.usedAt || (0, tenant_onboarding_service_1.isStepAtLeast)(state.status, "PASSWORD_CONFIGURED")) {
            return res.status(409).json({
                valid: false,
                code: "INVITATION_ALREADY_ACTIVATED",
                error: "This administrator account has already been activated. Please sign in to continue.",
                tenantName: tenant.name,
                adminEmail: record.email,
                loginUrl: `${(0, workspace_host_1.getWorkspaceUrl)(tenant.slug)}/login`,
            });
        }
        // If email was already verified in an earlier tab/session, provide a fresh password setup token
        const emailVerified = Boolean(state.steps.emailVerifiedAt || state.status === "ACTIVATED");
        const setupToken = emailVerified
            ? (0, tenant_onboarding_service_1.issuePasswordSetupToken)({
                tenantId: tenant.id,
                userId: record.userId,
                email: record.email,
                inviteTokenHash: tokenHash,
            })
            : null;
        return res.json({
            valid: true,
            status: state.status,
            tenantId: tenant.id,
            tenantName: tenant.name,
            tenantSlug: tenant.slug,
            tenantLogoUrl: tenant.logoUrl || null,
            adminName: record.adminName,
            adminEmail: record.email,
            maskedEmail: (0, otp_1.maskEmail)(record.email),
            expiresAt: record.expiresAt,
            emailVerified,
            setupToken,
            currentRoute: (0, tenant_onboarding_service_1.resolveRouteForOnboardingStatus)(state.status),
        });
    }
    catch (err) {
        return res.status(500).json({ valid: false, error: err?.message || "Failed to verify invitation." });
    }
});
// ---------------------------------------------------------------------------
// 2. PUBLIC — POST /api/onboarding/invitation/:token/send-otp
// Sends a 6-digit email verification code via the existing secure OTP system
// ---------------------------------------------------------------------------
exports.tenantOnboardingRouter.post("/invitation/:token/send-otp", async (req, res) => {
    try {
        const rawToken = String(req.params.token || "").trim();
        const { record } = await (0, tenant_onboarding_service_1.getInvitationTokenRecord)(rawToken);
        if (!record || record.revokedAt || record.usedAt) {
            return res.status(400).json({ error: "Invitation link is invalid or no longer active.", code: "INVITATION_INVALID" });
        }
        if (new Date(record.expiresAt).getTime() <= Date.now()) {
            return res.status(410).json({ error: "Invitation link has expired.", code: "INVITATION_EXPIRED" });
        }
        const eligibility = await (0, otp_1.checkResendEligibility)(record.userId);
        if (!eligibility.allowed) {
            return res.status(429).json({
                error: `Please wait ${eligibility.secondsRemaining} seconds before requesting another verification code.`,
                waitSeconds: eligibility.secondsRemaining,
            });
        }
        const [tenant, otp] = await Promise.all([
            db.tenant.findUnique({ where: { id: record.tenantId }, select: { id: true, name: true, slug: true } }),
            (0, otp_1.createOrReplaceOtp)(record.userId),
        ]);
        const emailResult = await (0, email_1.sendEmailVerificationEmail)({
            toEmail: record.email,
            userName: record.adminName,
            otpCode: otp.otp,
            verificationUrl: `${(0, workspace_host_1.getWorkspaceUrl)(tenant?.slug || "app")}/tenant/activate?token=${encodeURIComponent(rawToken)}`,
            tenantId: record.tenantId,
            scope: "PLATFORM",
        });
        const isDevLocal = process.env.NODE_ENV !== "production" &&
            String(emailResult.messageId || "").startsWith("dev-verify-");
        return res.json({
            success: true,
            maskedEmail: (0, otp_1.maskEmail)(record.email),
            expiresAt: otp.expiresAt.toISOString(),
            message: `A 6-digit verification code has been sent to ${(0, otp_1.maskEmail)(record.email)}.`,
            ...(isDevLocal ? { devDeliveryNote: "SMTP is in local dev mode — check server console for the verification code." } : {}),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to send verification code." });
    }
});
// ---------------------------------------------------------------------------
// 3. PUBLIC — POST /api/onboarding/invitation/:token/verify-email
// Verifies the 6-digit OTP and transitions INVITED -> ACTIVATED + returns setupToken
// ---------------------------------------------------------------------------
const VerifyInviteOtpSchema = zod_1.z.object({
    code: zod_1.z.string().trim().min(4).max(10),
});
exports.tenantOnboardingRouter.post("/invitation/:token/verify-email", async (req, res) => {
    try {
        const rawToken = String(req.params.token || "").trim();
        const parsed = VerifyInviteOtpSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: "Please enter the 6-digit verification code sent to your email." });
        }
        const { tokenHash, record } = await (0, tenant_onboarding_service_1.getInvitationTokenRecord)(rawToken);
        if (!record || record.revokedAt) {
            return res.status(400).json({ error: "Invitation link is invalid or revoked.", code: "INVITATION_INVALID" });
        }
        if (record.usedAt) {
            return res.status(409).json({ error: "Account is already activated. Please sign in.", code: "INVITATION_ALREADY_ACTIVATED" });
        }
        if (new Date(record.expiresAt).getTime() <= Date.now()) {
            return res.status(410).json({ error: "Invitation link has expired.", code: "INVITATION_EXPIRED" });
        }
        const verification = await (0, otp_1.verifyOtpCode)(record.userId, parsed.data.code);
        if (!verification.valid) {
            return res.status(400).json({
                error: verification.error || "Invalid or expired verification code.",
            });
        }
        const state = await (0, tenant_onboarding_service_1.getTenantOnboardingState)(record.tenantId);
        const nowIso = new Date().toISOString();
        state.status = (0, tenant_onboarding_service_1.isStepAtLeast)(state.status, "ACTIVATED") ? state.status : "ACTIVATED";
        state.steps.invitationAcceptedAt = state.steps.invitationAcceptedAt || nowIso;
        state.steps.emailVerifiedAt = nowIso;
        await (0, tenant_onboarding_service_1.saveTenantOnboardingState)(record.tenantId, state, record.userId);
        const setupToken = (0, tenant_onboarding_service_1.issuePasswordSetupToken)({
            tenantId: record.tenantId,
            userId: record.userId,
            email: record.email,
            inviteTokenHash: tokenHash,
        });
        return res.json({
            success: true,
            verified: true,
            setupToken,
            status: state.status,
            nextRoute: `/tenant/setup-password?token=${encodeURIComponent(rawToken)}`,
            message: "Email identity verified. Continue to create your password.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Email verification failed." });
    }
});
// ---------------------------------------------------------------------------
// 4. PUBLIC (with verified setupToken) — POST /api/onboarding/setup-password
// Sets strong password, activates admin session, transitions ACTIVATED -> PASSWORD_CONFIGURED
// ---------------------------------------------------------------------------
const SetupPasswordSchema = zod_1.z.object({
    token: zod_1.z.string().trim().min(16),
    setupToken: zod_1.z.string().trim().min(20),
    password: zod_1.z.string().min(8, "Password must be at least 8 characters long.").max(128),
    confirmPassword: zod_1.z.string().min(8).max(128),
});
exports.tenantOnboardingRouter.post("/setup-password", async (req, res) => {
    try {
        const parsed = SetupPasswordSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid password setup payload." });
        }
        const { token: rawToken, setupToken, password, confirmPassword } = parsed.data;
        if (password !== confirmPassword) {
            return res.status(400).json({ error: "Passwords do not match." });
        }
        if (!STRONG_PASSWORD_REGEX.test(password)) {
            return res.status(400).json({
                error: "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.",
            });
        }
        const decodedSetup = (0, tenant_onboarding_service_1.verifyPasswordSetupToken)(setupToken);
        if (!decodedSetup) {
            return res.status(401).json({
                error: "Your verification session expired. Please verify your email code again.",
                code: "SETUP_TOKEN_EXPIRED",
            });
        }
        const { tokenHash, record } = await (0, tenant_onboarding_service_1.getInvitationTokenRecord)(rawToken);
        if (!record || tokenHash !== decodedSetup.inviteTokenHash || record.revokedAt) {
            return res.status(400).json({ error: "Invitation token does not match verification session.", code: "INVITATION_INVALID" });
        }
        if (record.usedAt) {
            return res.status(409).json({ error: "Password has already been configured. Please sign in.", code: "INVITATION_ALREADY_ACTIVATED" });
        }
        if (new Date(record.expiresAt).getTime() <= Date.now()) {
            return res.status(410).json({ error: "Invitation link has expired.", code: "INVITATION_EXPIRED" });
        }
        const state = await (0, tenant_onboarding_service_1.getTenantOnboardingState)(record.tenantId);
        if (!(0, tenant_onboarding_service_1.isStepAtLeast)(state.status, "ACTIVATED")) {
            return res.status(400).json({
                error: "Please verify your email address before setting a password.",
                code: "EMAIL_VERIFICATION_REQUIRED",
                nextRoute: `/tenant/activate?token=${encodeURIComponent(rawToken)}`,
            });
        }
        const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(password);
        await db.user.update({
            where: { id: record.userId },
            data: { passwordHash },
        });
        await (0, tenant_onboarding_service_1.markInvitationTokenUsed)(tokenHash, record.userId);
        const nowIso = new Date().toISOString();
        state.status = "PASSWORD_CONFIGURED";
        state.steps.passwordConfiguredAt = nowIso;
        state.invitation.usedAt = nowIso;
        await (0, tenant_onboarding_service_1.saveTenantOnboardingState)(record.tenantId, state, record.userId);
        // Issue authenticated session scoped to this tenant admin (onboarding guard still prevents dashboard bypass!)
        const userRoles = await db.userRole.findMany({
            where: { userId: record.userId, tenantId: record.tenantId },
            select: { role: true },
        });
        const roles = Array.from(new Set(["tenant_admin", "workspace_admin", "admin", ...userRoles.map((r) => String(r.role))]));
        const rawIp = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "127.0.0.1";
        const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
        const sessionResult = await (0, device_session_service_1.createDeviceSession)({
            userId: record.userId,
            tenantId: record.tenantId,
            ipAddress: clientIp,
            userAgent: req.headers["user-agent"] || "MasterHRMS Onboarding",
        });
        const { token, pqcProof } = (0, jwt_1.issueHybridSessionToken)({
            userId: record.userId,
            email: record.email,
            tenantId: record.tenantId,
            roles,
            sessionId: sessionResult?.sessionId,
            isImpersonating: false,
        });
        (0, auth_cookies_1.setAuthCookies)(res, token, sessionResult?.refreshToken || null, req);
        (0, auth_1.invalidateAuthCache)(record.userId, record.tenantId);
        return res.json({
            success: true,
            token,
            pqcProof,
            status: state.status,
            nextRoute: "/onboarding/personal-profile",
            message: "Password created and administrator account activated.",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to configure password." });
    }
});
// ---------------------------------------------------------------------------
// 5. AUTHENTICATED (Tenant Admin Only) — GET /api/onboarding/state
// Server-authoritative onboarding progress, prefill data & next required route
// ---------------------------------------------------------------------------
exports.tenantOnboardingRouter.get("/state", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(403).json({ error: "Workspace context required." });
        }
        const canOnboard = await isAuthorizedTenantAdmin(req);
        const [tenant, profile, companyProfile, gstReg, brandPage, state] = await Promise.all([
            db.tenant.findUnique({
                where: { id: tenantId },
                select: {
                    id: true,
                    name: true,
                    slug: true,
                    logoUrl: true,
                    phone: true,
                    address: true,
                    currency: true,
                    timezone: true,
                    industry: true,
                    companySize: true,
                    isOnboarded: true,
                    createdAt: true,
                },
            }),
            db.profile.findUnique({
                where: { userId },
                select: { fullName: true, email: true, phone: true, avatarUrl: true },
            }),
            db.companyProfile.findUnique({ where: { tenantId } }).catch(() => null),
            db.gSTRegistration
                ?.findFirst?.({ where: { tenantId, isPrimary: true }, select: { gstin: true } })
                .catch(() => null) ?? Promise.resolve(null),
            db.cmsPage.findUnique({ where: { slug: `tenant-${tenantId}-settings` }, select: { content: true } }).catch(() => null),
            (0, tenant_onboarding_service_1.getTenantOnboardingState)(tenantId),
        ]);
        if (!tenant) {
            return res.status(404).json({ error: "Tenant workspace not found." });
        }
        const brandContent = brandPage?.content && typeof brandPage.content === "object" && !Array.isArray(brandPage.content)
            ? brandPage.content
            : {};
        const requiredRoute = (0, tenant_onboarding_service_1.resolveRouteForOnboardingStatus)(state.status);
        return res.json({
            canOnboard,
            isCompleted: state.status === "COMPLETED",
            status: state.status,
            requiredRoute,
            workspaceUrl: (0, workspace_host_1.getWorkspaceUrl)(tenant.slug),
            tenant: {
                id: tenant.id,
                name: tenant.name,
                slug: tenant.slug,
                logoUrl: tenant.logoUrl || brandContent.logoLight || brandContent.logoUrl || "",
                isOnboarded: Boolean(tenant.isOnboarded),
            },
            steps: state.steps,
            tour: state.tour,
            initialization: state.initialization,
            personalProfile: {
                fullName: state.personalProfile?.fullName || profile?.fullName || "",
                designation: state.personalProfile?.designation || "Workspace Administrator",
                phone: state.personalProfile?.phone || profile?.phone || tenant.phone || "",
                personalEmail: state.personalProfile?.personalEmail || "",
                workEmail: profile?.email || req.user?.email || "",
                avatarUrl: state.personalProfile?.avatarUrl || profile?.avatarUrl || "",
            },
            companyProfile: {
                companyName: state.companyProfile?.companyName || tenant.name || "",
                legalName: state.companyProfile?.legalName || companyProfile?.legalName || tenant.name || "",
                logoUrl: state.companyProfile?.logoUrl || tenant.logoUrl || brandContent.logoLight || "",
                logoLight: state.companyProfile?.logoLight || brandContent.logoLight || tenant.logoUrl || "",
                logoDark: state.companyProfile?.logoDark || brandContent.logoDark || "",
                favicon: state.companyProfile?.favicon || brandContent.favicon || "",
                website: state.companyProfile?.website || companyProfile?.website || "",
                industry: state.companyProfile?.industry || tenant.industry || "information_technology_it",
                companyType: state.companyProfile?.companyType || companyProfile?.businessType || "pvt_ltd",
                companySize: state.companyProfile?.companySize || tenant.companySize || "10-50",
                phone: state.companyProfile?.phone || companyProfile?.phone || tenant.phone || "",
                alternatePhone: state.companyProfile?.alternatePhone || "",
                email: state.companyProfile?.email || companyProfile?.email || profile?.email || req.user?.email || "",
                addressLine1: state.companyProfile?.addressLine1 || companyProfile?.registeredAddress || tenant.address || "",
                addressLine2: state.companyProfile?.addressLine2 || "",
                country: state.companyProfile?.country || companyProfile?.registeredCountry || "India",
                state: state.companyProfile?.state || companyProfile?.registeredState || "",
                city: state.companyProfile?.city || companyProfile?.registeredCity || "",
                pincode: state.companyProfile?.pincode || companyProfile?.registeredPostalCode || "",
                gstin: state.companyProfile?.gstin || gstReg?.gstin || "",
                pan: state.companyProfile?.pan || companyProfile?.pan || "",
                cin: state.companyProfile?.cin || companyProfile?.cin || "",
                currency: state.companyProfile?.currency || tenant.currency || "INR",
                timezone: state.companyProfile?.timezone || tenant.timezone || "Asia/Kolkata",
            },
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load onboarding state." });
    }
});
// ---------------------------------------------------------------------------
// 6. AUTHENTICATED (Tenant Admin Only) — PUT /api/onboarding/personal-profile
// Validates & saves Tenant Admin personal profile -> transitions to PERSONAL_PROFILE
// ---------------------------------------------------------------------------
const PersonalProfileSchema = zod_1.z.object({
    fullName: zod_1.z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
    designation: zod_1.z.string().trim().min(2, "Designation is required.").max(100),
    phone: zod_1.z.string().trim().min(7, "Please enter a valid contact number.").max(25),
    personalEmail: zod_1.z.string().trim().email("Please enter a valid personal email address.").optional().or(zod_1.z.literal("")),
    avatarUrl: zod_1.z.string().trim().max(2048).optional().or(zod_1.z.literal("")),
});
exports.tenantOnboardingRouter.put("/personal-profile", auth_1.requireAuth, async (req, res) => {
    try {
        if (!(await requireOnboardingAdmin(req, res)))
            return;
        const tenantId = req.user.tenantId;
        const userId = req.user.userId;
        const parsed = PersonalProfileSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid personal profile data." });
        }
        const state = await (0, tenant_onboarding_service_1.getTenantOnboardingState)(tenantId);
        if (!(0, tenant_onboarding_service_1.isStepAtLeast)(state.status, "PASSWORD_CONFIGURED")) {
            return res.status(400).json({
                error: "Password setup must be completed before Personal Profile Setup.",
                requiredRoute: (0, tenant_onboarding_service_1.resolveRouteForOnboardingStatus)(state.status),
            });
        }
        const { fullName, designation, phone, personalEmail, avatarUrl } = parsed.data;
        await db.profile.upsert({
            where: { userId },
            create: {
                userId,
                email: req.user?.email || "",
                fullName,
                phone,
                avatarUrl: avatarUrl || null,
                tenantId,
            },
            update: {
                fullName,
                phone,
                ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
            },
        });
        // Keep linked Employee record in sync if one already exists
        const linkedEmp = await db.employee.findFirst({ where: { userId, tenantId }, select: { id: true } }).catch(() => null);
        if (linkedEmp) {
            const parts = fullName.split(/\s+/);
            await db.employee
                .update({
                where: { id: linkedEmp.id },
                data: {
                    firstName: parts[0] || fullName,
                    lastName: parts.slice(1).join(" ") || "",
                    position: designation,
                    phone,
                },
            })
                .catch(() => { });
        }
        const nowIso = new Date().toISOString();
        state.personalProfile = {
            fullName,
            designation,
            phone,
            personalEmail: personalEmail || undefined,
            avatarUrl: avatarUrl || undefined,
        };
        state.steps.personalProfileCompletedAt = nowIso;
        if (!(0, tenant_onboarding_service_1.isStepAtLeast)(state.status, "PERSONAL_PROFILE")) {
            state.status = "PERSONAL_PROFILE";
        }
        await (0, tenant_onboarding_service_1.saveTenantOnboardingState)(tenantId, state, userId);
        (0, auth_1.invalidateAuthCache)(userId, tenantId);
        return res.json({
            success: true,
            status: state.status,
            nextRoute: "/onboarding/company-profile",
            personalProfile: state.personalProfile,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to save personal profile." });
    }
});
// ---------------------------------------------------------------------------
// 7. AUTHENTICATED (Tenant Admin Only) — PUT /api/onboarding/company-profile
// Validates & saves Company Info, Contact, Address, Branding & Tax -> COMPANY_PROFILE
// ---------------------------------------------------------------------------
const CompanyProfileOnboardingSchema = zod_1.z.object({
    companyName: zod_1.z.string().trim().min(2, "Official company name is required.").max(160),
    legalName: zod_1.z.string().trim().max(160).optional().or(zod_1.z.literal("")),
    logoUrl: zod_1.z.string().trim().max(2048).optional().or(zod_1.z.literal("")),
    logoLight: zod_1.z.string().trim().max(2048).optional().or(zod_1.z.literal("")),
    logoDark: zod_1.z.string().trim().max(2048).optional().or(zod_1.z.literal("")),
    favicon: zod_1.z.string().trim().max(2048).optional().or(zod_1.z.literal("")),
    website: zod_1.z.string().trim().max(255).optional().or(zod_1.z.literal("")),
    industry: zod_1.z.string().trim().min(1, "Industry / business category is required.").max(100),
    companyType: zod_1.z.string().trim().max(60).optional().or(zod_1.z.literal("")),
    companySize: zod_1.z.string().trim().max(40).optional().or(zod_1.z.literal("")),
    phone: zod_1.z.string().trim().min(7, "Company phone number is required.").max(25),
    alternatePhone: zod_1.z.string().trim().max(25).optional().or(zod_1.z.literal("")),
    email: zod_1.z.string().trim().email("Official company email is required."),
    addressLine1: zod_1.z.string().trim().min(3, "Address Line 1 is required.").max(255),
    addressLine2: zod_1.z.string().trim().max(255).optional().or(zod_1.z.literal("")),
    country: zod_1.z.string().trim().min(2, "Country is required.").max(100),
    state: zod_1.z.string().trim().min(2, "State / Province is required.").max(100),
    city: zod_1.z.string().trim().min(2, "City is required.").max(100),
    pincode: zod_1.z.string().trim().min(3, "Pincode / ZIP Code is required.").max(20),
    gstin: zod_1.z.string().trim().max(20).optional().or(zod_1.z.literal("")),
    pan: zod_1.z.string().trim().max(20).optional().or(zod_1.z.literal("")),
    cin: zod_1.z.string().trim().max(30).optional().or(zod_1.z.literal("")),
    currency: zod_1.z.string().trim().min(3).max(10).optional(),
    timezone: zod_1.z.string().trim().min(2).max(80).optional(),
});
exports.tenantOnboardingRouter.put("/company-profile", auth_1.requireAuth, async (req, res) => {
    try {
        if (!(await requireOnboardingAdmin(req, res)))
            return;
        const tenantId = req.user.tenantId;
        const userId = req.user.userId;
        const parsed = CompanyProfileOnboardingSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: parsed.error.issues[0]?.message || "Please complete all required company fields." });
        }
        const state = await (0, tenant_onboarding_service_1.getTenantOnboardingState)(tenantId);
        if (!(0, tenant_onboarding_service_1.isStepAtLeast)(state.status, "PERSONAL_PROFILE")) {
            return res.status(400).json({
                error: "Personal Profile Setup must be completed before Company Profile Setup.",
                requiredRoute: (0, tenant_onboarding_service_1.resolveRouteForOnboardingStatus)(state.status),
            });
        }
        const data = parsed.data;
        const effectiveLogo = data.logoUrl || data.logoLight || data.logoDark || "";
        const combinedAddress = [data.addressLine1, data.addressLine2].filter(Boolean).join(", ");
        const fullDisplayAddress = [combinedAddress, data.city, data.state, data.pincode, data.country]
            .filter(Boolean)
            .join(", ");
        // 1. Update Tenant record (does NOT set isOnboarded=true yet — Initialization step does that!)
        await db.tenant.update({
            where: { id: tenantId },
            data: {
                name: data.companyName,
                phone: data.phone,
                address: fullDisplayAddress,
                industry: data.industry,
                ...(data.companySize ? { companySize: data.companySize } : {}),
                ...(data.currency ? { currency: data.currency } : {}),
                ...(data.timezone ? { timezone: data.timezone } : {}),
                ...(effectiveLogo !== undefined ? { logoUrl: effectiveLogo || null } : {}),
            },
        });
        // 2. Upsert authoritative CompanyProfile
        await company_profile_service_1.CompanyProfileService.upsertProfile(tenantId, {
            legalName: data.legalName || data.companyName,
            tradeName: data.companyName,
            businessType: data.companyType || "pvt_ltd",
            email: data.email,
            phone: data.phone,
            website: data.website || null,
            pan: data.pan ? data.pan.toUpperCase() : null,
            cin: data.cin ? data.cin.toUpperCase() : null,
            registeredAddress: combinedAddress,
            registeredAddressLine1: data.addressLine1,
            registeredAddressLine2: data.addressLine2 || null,
            registeredCity: data.city,
            registeredState: data.state,
            registeredPostalCode: data.pincode,
            registeredCountry: data.country,
            billingAddress: combinedAddress,
            billingCity: data.city,
            billingState: data.state,
            billingPostalCode: data.pincode,
            billingCountry: data.country,
            sameAsRegistered: true,
        }, { userId, ipAddress: req.ip, userAgent: req.get("user-agent") }).catch((err) => {
            console.warn("[TenantOnboarding] CompanyProfile upsert warning:", err?.message);
        });
        // 3. Upsert primary GSTIN if provided
        const cleanGstin = (data.gstin || "").trim().toUpperCase();
        if (cleanGstin.length >= 10) {
            const cpRow = await db.companyProfile
                .findUnique({ where: { tenantId }, select: { id: true } })
                .catch(() => null);
            const existingGst = await db.gSTRegistration
                .findFirst({ where: { tenantId, isPrimary: true }, select: { id: true } })
                .catch(() => null);
            if (existingGst) {
                await db.gSTRegistration
                    .update({
                    where: { id: existingGst.id },
                    data: {
                        gstin: cleanGstin,
                        legalName: data.legalName || data.companyName,
                        tradeName: data.companyName,
                    },
                })
                    .catch(() => { });
            }
            else if (cpRow?.id) {
                await db.gSTRegistration
                    .create({
                    data: {
                        companyProfileId: cpRow.id,
                        tenantId,
                        gstin: cleanGstin,
                        stateCode: /^\d{2}/.test(cleanGstin) ? cleanGstin.slice(0, 2) : "33",
                        legalName: data.legalName || data.companyName,
                        tradeName: data.companyName,
                        isPrimary: true,
                        status: "ACTIVE",
                    },
                })
                    .catch(() => { });
            }
        }
        // 4. Sync brand assets to CmsPage tenant settings so logo renders across dashboard/topbar immediately
        const pageSlug = `tenant-${tenantId}-settings`;
        const prevPage = await db.cmsPage.findUnique({ where: { slug: pageSlug } }).catch(() => null);
        const prevContent = prevPage?.content && typeof prevPage.content === "object" && !Array.isArray(prevPage.content)
            ? prevPage.content
            : {};
        await db.cmsPage
            .upsert({
            where: { slug: pageSlug },
            create: {
                slug: pageSlug,
                title: `${data.companyName} Settings`,
                content: {
                    ...prevContent,
                    logoUrl: effectiveLogo || "",
                    logoLight: data.logoLight || effectiveLogo || "",
                    logoDark: data.logoDark || effectiveLogo || "",
                    favicon: data.favicon || effectiveLogo || "",
                    titleText: data.companyName,
                },
            },
            update: {
                title: `${data.companyName} Settings`,
                content: {
                    ...prevContent,
                    logoUrl: effectiveLogo || "",
                    logoLight: data.logoLight || effectiveLogo || "",
                    logoDark: data.logoDark || effectiveLogo || "",
                    favicon: data.favicon || effectiveLogo || "",
                    titleText: data.companyName,
                },
            },
        })
            .catch(() => { });
        const nowIso = new Date().toISOString();
        state.companyProfile = {
            ...data,
            logoUrl: effectiveLogo,
            gstin: cleanGstin || undefined,
        };
        state.steps.companyProfileCompletedAt = nowIso;
        if (!(0, tenant_onboarding_service_1.isStepAtLeast)(state.status, "COMPANY_PROFILE")) {
            state.status = "COMPANY_PROFILE";
        }
        await (0, tenant_onboarding_service_1.saveTenantOnboardingState)(tenantId, state, userId);
        (0, tenant_lifecycle_sync_service_1.invalidateTenantCaches)(tenantId);
        return res.json({
            success: true,
            status: state.status,
            nextRoute: "/onboarding/initializing",
            companyProfile: state.companyProfile,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to save company profile." });
    }
});
// ---------------------------------------------------------------------------
// 8. AUTHENTICATED (Tenant Admin Only) — POST /api/onboarding/initialize
// Runs the 6 real idempotent backend initialization tasks & returns real state
// ---------------------------------------------------------------------------
exports.tenantOnboardingRouter.post("/initialize", auth_1.requireAuth, async (req, res) => {
    try {
        if (!(await requireOnboardingAdmin(req, res)))
            return;
        const tenantId = req.user.tenantId;
        const userId = req.user.userId;
        const userEmail = req.user.email || "";
        const result = await (0, tenant_onboarding_service_1.executeWorkspaceInitialization)({ tenantId, userId, userEmail });
        if (!result.success) {
            return res.status(500).json({
                success: false,
                retryable: true,
                failedTaskId: result.failedTaskId,
                error: result.error,
                initialization: result.state.initialization,
            });
        }
        return res.json({
            success: true,
            status: result.state.status,
            nextRoute: "/onboarding/welcome",
            initialization: result.state.initialization,
        });
    }
    catch (err) {
        return res.status(err?.status || 500).json({
            success: false,
            retryable: true,
            error: err?.message || "Workspace initialization failed.",
        });
    }
});
// ---------------------------------------------------------------------------
// 9. AUTHENTICATED (Tenant Admin Only) — GET /api/onboarding/initialize/status
// Polled by the initialization screen to display live server task states
// ---------------------------------------------------------------------------
exports.tenantOnboardingRouter.get("/initialize/status", auth_1.requireAuth, async (req, res) => {
    try {
        if (!(await requireOnboardingAdmin(req, res)))
            return;
        const state = await (0, tenant_onboarding_service_1.getTenantOnboardingState)(req.user.tenantId);
        const tasks = state.initialization?.tasks || [];
        const completedCount = tasks.filter((t) => t.status === "completed").length;
        const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;
        return res.json({
            status: state.status,
            isInitialized: (0, tenant_onboarding_service_1.isStepAtLeast)(state.status, "INITIALIZED"),
            progressPct,
            initialization: state.initialization,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to fetch initialization status." });
    }
});
// ---------------------------------------------------------------------------
// 10. AUTHENTICATED (Tenant Admin Only) — POST /api/onboarding/welcome-action
// Completes mandatory onboarding -> launches Guided Tour or skips to Dashboard
// ---------------------------------------------------------------------------
const WelcomeActionSchema = zod_1.z.object({
    action: zod_1.z.enum(["start_tour", "skip_tour"]),
});
exports.tenantOnboardingRouter.post("/welcome-action", auth_1.requireAuth, async (req, res) => {
    try {
        if (!(await requireOnboardingAdmin(req, res)))
            return;
        const tenantId = req.user.tenantId;
        const userId = req.user.userId;
        const parsed = WelcomeActionSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: "Action must be 'start_tour' or 'skip_tour'." });
        }
        const state = await (0, tenant_onboarding_service_1.getTenantOnboardingState)(tenantId);
        if (!(0, tenant_onboarding_service_1.isStepAtLeast)(state.status, "INITIALIZED")) {
            return res.status(400).json({
                error: "Workspace initialization must complete before entering the dashboard.",
                requiredRoute: (0, tenant_onboarding_service_1.resolveRouteForOnboardingStatus)(state.status),
            });
        }
        const nowIso = new Date().toISOString();
        state.status = "COMPLETED";
        state.steps.welcomeAcknowledgedAt = state.steps.welcomeAcknowledgedAt || nowIso;
        state.steps.onboardingCompletedAt = state.steps.onboardingCompletedAt || nowIso;
        if (parsed.data.action === "start_tour") {
            state.tour = {
                status: "in_progress",
                currentStep: 0,
                completedAt: null,
                skippedAt: null,
            };
        }
        else {
            state.tour = {
                status: "skipped",
                currentStep: 0,
                completedAt: null,
                skippedAt: nowIso,
            };
        }
        await (0, tenant_onboarding_service_1.saveTenantOnboardingState)(tenantId, state, userId);
        await db.tenant.update({ where: { id: tenantId }, data: { isOnboarded: true } }).catch(() => { });
        (0, auth_1.invalidateAuthCache)(userId, tenantId);
        (0, tenant_lifecycle_sync_service_1.invalidateTenantCaches)(tenantId);
        return res.json({
            success: true,
            status: state.status,
            tour: state.tour,
            nextRoute: parsed.data.action === "start_tour" ? "/tenant/dashboard?tour=1" : "/tenant/dashboard",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to finalize welcome action." });
    }
});
// ---------------------------------------------------------------------------
// 11. AUTHENTICATED — PUT /api/onboarding/tour
// Persists Guided Product Tour progress, completion, skip, or relaunch
// ---------------------------------------------------------------------------
const TourUpdateSchema = zod_1.z.object({
    status: zod_1.z.enum(["not_started", "in_progress", "completed", "skipped"]),
    currentStep: zod_1.z.number().int().min(0).max(50).optional(),
});
exports.tenantOnboardingRouter.put("/tour", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const userId = req.user?.userId;
        if (!tenantId || !userId) {
            return res.status(403).json({ error: "Workspace context required." });
        }
        const parsed = TourUpdateSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: "Invalid tour update payload." });
        }
        const state = await (0, tenant_onboarding_service_1.getTenantOnboardingState)(tenantId);
        const nowIso = new Date().toISOString();
        const nextStatus = parsed.data.status;
        state.tour = {
            status: nextStatus,
            currentStep: parsed.data.currentStep ?? state.tour?.currentStep ?? 0,
            completedAt: nextStatus === "completed" ? nowIso : state.tour?.completedAt ?? null,
            skippedAt: nextStatus === "skipped" ? nowIso : state.tour?.skippedAt ?? null,
        };
        await (0, tenant_onboarding_service_1.saveTenantOnboardingState)(tenantId, state, userId);
        (0, auth_1.invalidateAuthCache)(userId, tenantId);
        return res.json({
            success: true,
            tour: state.tour,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to update tour status." });
    }
});
