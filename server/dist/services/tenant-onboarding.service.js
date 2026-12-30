"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.INVITATION_RESEND_COOLDOWN_MS = exports.INVITATION_TTL_HOURS = exports.INVITATION_TOKEN_GROUP = exports.ONBOARDING_STATE_KEY = exports.ONBOARDING_SETTING_GROUP = void 0;
exports.createDefaultInitTasks = createDefaultInitTasks;
exports.hashInviteToken = hashInviteToken;
exports.resolveRouteForOnboardingStatus = resolveRouteForOnboardingStatus;
exports.isStepAtLeast = isStepAtLeast;
exports.issuePasswordSetupToken = issuePasswordSetupToken;
exports.verifyPasswordSetupToken = verifyPasswordSetupToken;
exports.buildEmptyOnboardingState = buildEmptyOnboardingState;
exports.getTenantOnboardingState = getTenantOnboardingState;
exports.saveTenantOnboardingState = saveTenantOnboardingState;
exports.getInvitationTokenRecord = getInvitationTokenRecord;
exports.revokeInvitationTokenByHash = revokeInvitationTokenByHash;
exports.markInvitationTokenUsed = markInvitationTokenUsed;
exports.issueAndDispatchTenantInvitation = issueAndDispatchTenantInvitation;
exports.executeWorkspaceInitialization = executeWorkspaceInitialization;
exports.resolveOnboardingGateForUser = resolveOnboardingGateForUser;
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const prisma_1 = require("../prisma");
const crypto_config_1 = require("../lib/crypto-config");
const email_1 = require("../lib/email");
const whatsapp_template_service_1 = require("./whatsapp-template.service");
const company_profile_service_1 = require("./company-profile/company-profile.service");
const hrm_permissions_catalog_1 = require("../lib/hrm-permissions-catalog");
const retail_roles_sync_1 = require("../lib/retail-roles-sync");
const tenant_lifecycle_sync_service_1 = require("./tenant-lifecycle-sync.service");
const core_modules_service_1 = require("./core-modules.service");
const r2_tenant_storage_service_1 = require("./storage/r2-tenant-storage.service");
const auth_1 = require("../middleware/auth");
const tenant_lifecycle_sync_service_2 = require("./tenant-lifecycle-sync.service");
const workspace_host_1 = require("../lib/workspace-host");
const audit_service_1 = require("./audit.service");
const db = prisma_1.rawPrisma || prisma_1.prisma;
exports.ONBOARDING_SETTING_GROUP = "workspace_onboarding";
exports.ONBOARDING_STATE_KEY = "lifecycle_state";
exports.INVITATION_TOKEN_GROUP = "tenant_invitation_tokens";
exports.INVITATION_TTL_HOURS = 72;
exports.INVITATION_RESEND_COOLDOWN_MS = 30_000;
const STEP_ORDER = {
    INVITED: 0,
    ACTIVATED: 1,
    PASSWORD_CONFIGURED: 2,
    PERSONAL_PROFILE: 3,
    COMPANY_PROFILE: 4,
    INITIALIZED: 5,
    COMPLETED: 6,
};
function createDefaultInitTasks() {
    return [
        { id: "verify_admin", label: "Verifying administrator account", status: "pending", completedAt: null },
        { id: "validate_company", label: "Validating company information", status: "pending", completedAt: null },
        { id: "init_workspace", label: "Initializing tenant workspace", status: "pending", completedAt: null },
        { id: "configure_roles", label: "Configuring roles & security policies", status: "pending", completedAt: null },
        { id: "prepare_modules", label: "Preparing application modules & storage", status: "pending", completedAt: null },
        { id: "finalize_access", label: "Finalizing workspace access", status: "pending", completedAt: null },
    ];
}
function hashInviteToken(rawToken) {
    return crypto_1.default.createHash("sha256").update(String(rawToken || "").trim()).digest("hex");
}
function resolveRouteForOnboardingStatus(status) {
    switch (status) {
        case "INVITED":
            return "/tenant/activate";
        case "ACTIVATED":
            return "/tenant/setup-password";
        case "PASSWORD_CONFIGURED":
            return "/onboarding/personal-profile";
        case "PERSONAL_PROFILE":
            return "/onboarding/company-profile";
        case "COMPANY_PROFILE":
            return "/onboarding/initializing";
        case "INITIALIZED":
            return "/onboarding/welcome";
        case "COMPLETED":
        default:
            return "/tenant/dashboard";
    }
}
function isStepAtLeast(current, required) {
    return (STEP_ORDER[current] ?? 0) >= (STEP_ORDER[required] ?? 0);
}
/**
 * Issues a short-lived (30m) HMAC-signed token scoped strictly to setting the
 * invited administrator's initial password (NOT a general session token).
 */
function issuePasswordSetupToken(payload) {
    return jsonwebtoken_1.default.sign({
        purpose: "tenant_onboarding_setup_password",
        tenantId: payload.tenantId,
        userId: payload.userId,
        email: payload.email,
        inviteTokenHash: payload.inviteTokenHash,
    }, (0, crypto_config_1.getJwtSecret)(), { expiresIn: "30m" });
}
function verifyPasswordSetupToken(setupToken) {
    try {
        const decoded = jsonwebtoken_1.default.verify(setupToken, (0, crypto_config_1.getJwtSecret)());
        if (decoded?.purpose !== "tenant_onboarding_setup_password")
            return null;
        if (!decoded.tenantId || !decoded.userId || !decoded.inviteTokenHash)
            return null;
        return {
            tenantId: String(decoded.tenantId),
            userId: String(decoded.userId),
            email: String(decoded.email || ""),
            inviteTokenHash: String(decoded.inviteTokenHash),
        };
    }
    catch {
        return null;
    }
}
function buildEmptyOnboardingState(init) {
    const now = init?.createdAt || new Date().toISOString();
    const status = init?.status || "INVITED";
    const isCompleted = status === "COMPLETED";
    return {
        version: 2,
        status,
        steps: {
            tenantCreatedAt: now,
            invitationSentAt: null,
            invitationAcceptedAt: isCompleted ? now : null,
            emailVerifiedAt: isCompleted ? now : null,
            passwordConfiguredAt: isCompleted ? now : null,
            personalProfileCompletedAt: isCompleted ? now : null,
            companyProfileCompletedAt: isCompleted ? now : null,
            workspaceInitializedAt: isCompleted ? now : null,
            welcomeAcknowledgedAt: isCompleted ? now : null,
            onboardingCompletedAt: isCompleted ? now : null,
        },
        tour: {
            status: isCompleted ? "completed" : "not_started",
            currentStep: 0,
            completedAt: isCompleted ? now : null,
            skippedAt: null,
        },
        invitation: {
            userId: init?.userId ?? null,
            invitedEmail: init?.invitedEmail || "",
            invitedName: init?.invitedName || "",
            invitedPhone: init?.invitedPhone ?? null,
            tokenHash: null,
            expiresAt: null,
            usedAt: isCompleted ? now : null,
            sentCount: 0,
            lastSentAt: null,
            delivery: {
                email: { attempted: false, ok: false, at: null, error: null },
                whatsapp: { attempted: false, ok: false, at: null, templateName: null, error: null },
            },
        },
        personalProfile: {
            fullName: init?.invitedName || undefined,
            phone: init?.invitedPhone || undefined,
        },
        companyProfile: {
            companyName: init?.companyName || undefined,
        },
        initialization: {
            startedAt: isCompleted ? now : null,
            finishedAt: isCompleted ? now : null,
            lastError: null,
            tasks: isCompleted
                ? createDefaultInitTasks().map((t) => ({ ...t, status: "completed", completedAt: now }))
                : createDefaultInitTasks(),
        },
    };
}
async function getTenantOnboardingState(tenantId, options) {
    const row = await db.setting
        ?.findFirst?.({
        where: {
            scope: "TENANT",
            scopeId: tenantId,
            group: exports.ONBOARDING_SETTING_GROUP,
            key: exports.ONBOARDING_STATE_KEY,
        },
        select: { valueJson: true },
    })
        .catch(() => null);
    const raw = row?.valueJson;
    if (raw && typeof raw === "object" && raw.version === 2 && raw.status) {
        // Self-heal if tenant.isOnboarded was explicitly marked true externally while state lagged
        if (options?.tenantIsOnboarded === true && raw.status !== "COMPLETED" && raw.status !== "INITIALIZED") {
            return {
                ...raw,
                status: "COMPLETED",
                steps: {
                    ...raw.steps,
                    onboardingCompletedAt: raw.steps?.onboardingCompletedAt || new Date().toISOString(),
                },
            };
        }
        return raw;
    }
    // Backward compatibility for pre-existing tenants without v2 lifecycle_state
    let isOnboarded = options?.tenantIsOnboarded;
    let createdAtStr = options?.tenantCreatedAt instanceof Date
        ? options.tenantCreatedAt.toISOString()
        : options?.tenantCreatedAt || null;
    let tenantName = options?.tenantName;
    if (typeof isOnboarded !== "boolean") {
        const t = await db.tenant
            ?.findUnique?.({
            where: { id: tenantId },
            select: { isOnboarded: true, createdAt: true, name: true },
        })
            .catch(() => null);
        isOnboarded = Boolean(t?.isOnboarded);
        createdAtStr = t?.createdAt?.toISOString() || createdAtStr;
        tenantName = t?.name || tenantName;
    }
    if (isOnboarded) {
        return buildEmptyOnboardingState({
            status: "COMPLETED",
            createdAt: createdAtStr,
            companyName: tenantName,
        });
    }
    // Pre-existing un-onboarded tenant already has password configured -> resume at Personal Profile Setup
    const legacyState = buildEmptyOnboardingState({
        status: "PASSWORD_CONFIGURED",
        createdAt: createdAtStr,
        companyName: tenantName,
    });
    legacyState.steps.passwordConfiguredAt = createdAtStr || new Date().toISOString();
    legacyState.steps.emailVerifiedAt = createdAtStr || new Date().toISOString();
    legacyState.steps.invitationAcceptedAt = createdAtStr || new Date().toISOString();
    return legacyState;
}
async function saveTenantOnboardingState(tenantId, state, updatedBy) {
    await db.setting.upsert({
        where: {
            scope_scopeId_key: {
                scope: "TENANT",
                scopeId: tenantId,
                key: exports.ONBOARDING_STATE_KEY,
            },
        },
        create: {
            scope: "TENANT",
            scopeId: tenantId,
            group: exports.ONBOARDING_SETTING_GROUP,
            key: exports.ONBOARDING_STATE_KEY,
            valueJson: state,
            valueType: "JSON",
            isSecret: false,
            updatedBy: updatedBy || null,
        },
        update: {
            group: exports.ONBOARDING_SETTING_GROUP,
            valueJson: state,
            updatedBy: updatedBy || null,
        },
    });
    return state;
}
async function getInvitationTokenRecord(rawToken) {
    const tokenHash = hashInviteToken(rawToken);
    const setting = await db.setting
        ?.findFirst?.({
        where: {
            scope: "PLATFORM",
            scopeId: null,
            group: exports.INVITATION_TOKEN_GROUP,
            key: `invite:${tokenHash}`,
        },
        select: { valueJson: true },
    })
        .catch(() => null);
    if (!setting?.valueJson || typeof setting.valueJson !== "object") {
        return { tokenHash, record: null };
    }
    return { tokenHash, record: setting.valueJson };
}
async function saveInvitationTokenRecord(tokenHash, record, actorId) {
    const key = `invite:${tokenHash}`;
    const existing = await db.setting.findFirst({
        where: {
            scope: "PLATFORM",
            scopeId: null,
            key,
        },
        select: { id: true },
    });
    if (existing) {
        await db.setting.update({
            where: { id: existing.id },
            data: {
                group: exports.INVITATION_TOKEN_GROUP,
                valueJson: record,
                updatedBy: actorId || null,
            },
        });
    }
    else {
        await db.setting.create({
            data: {
                scope: "PLATFORM",
                scopeId: null,
                group: exports.INVITATION_TOKEN_GROUP,
                key,
                valueJson: record,
                valueType: "JSON",
                isSecret: false,
                updatedBy: actorId || null,
            },
        });
    }
}
async function revokeInvitationTokenByHash(tokenHash, actorId) {
    if (!tokenHash)
        return;
    const key = `invite:${tokenHash}`;
    const existing = await db.setting
        .findFirst({
        where: { scope: "PLATFORM", scopeId: null, key },
        select: { id: true, valueJson: true },
    })
        .catch(() => null);
    if (!existing || !existing.valueJson || typeof existing.valueJson !== "object")
        return;
    const rec = existing.valueJson;
    if (!rec.revokedAt && !rec.usedAt) {
        await db.setting.update({
            where: { id: existing.id },
            data: {
                valueJson: { ...rec, revokedAt: new Date().toISOString() },
                updatedBy: actorId || null,
            },
        });
    }
}
async function markInvitationTokenUsed(tokenHash, actorId) {
    const key = `invite:${tokenHash}`;
    const existing = await db.setting
        .findFirst({
        where: { scope: "PLATFORM", scopeId: null, key },
        select: { id: true, valueJson: true },
    })
        .catch(() => null);
    if (!existing || !existing.valueJson || typeof existing.valueJson !== "object")
        return;
    const rec = existing.valueJson;
    await db.setting.update({
        where: { id: existing.id },
        data: {
            valueJson: { ...rec, usedAt: new Date().toISOString() },
            updatedBy: actorId || null,
        },
    });
}
/**
 * Generates a fresh 72h activation token, revokes any previously pending invitation
 * (preventing duplicate pending invitations), dispatches Email + WhatsApp invitations,
 * and persists delivery results on the tenant's onboarding lifecycle state.
 */
async function issueAndDispatchTenantInvitation(params) {
    const persistedSetting = await db.setting
        .findUnique({
        where: {
            scope_scopeId_key: {
                scope: "TENANT",
                scopeId: params.tenantId,
                key: exports.ONBOARDING_STATE_KEY,
            },
        },
        select: { valueJson: true },
    })
        .catch(() => null);
    const hasPersistedLifecycle = Boolean(persistedSetting?.valueJson &&
        typeof persistedSetting.valueJson === "object" &&
        persistedSetting.valueJson.version === 2);
    const existingState = hasPersistedLifecycle
        ? persistedSetting.valueJson
        : buildEmptyOnboardingState({
            status: "INVITED",
            invitedEmail: params.adminEmail,
            invitedName: params.adminName,
            invitedPhone: params.adminPhone,
            userId: params.userId,
            companyName: params.tenantName,
        });
    // Revoke any previous pending token so duplicate active invitations cannot coexist
    if (existingState.invitation?.tokenHash) {
        await revokeInvitationTokenByHash(existingState.invitation.tokenHash, params.actorId);
    }
    const rawToken = crypto_1.default.randomBytes(32).toString("hex");
    const tokenHash = hashInviteToken(rawToken);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + exports.INVITATION_TTL_HOURS * 60 * 60 * 1000).toISOString();
    await saveInvitationTokenRecord(tokenHash, {
        tenantId: params.tenantId,
        userId: params.userId,
        email: params.adminEmail.toLowerCase(),
        adminName: params.adminName,
        expiresAt,
        createdAt: nowIso,
        usedAt: null,
        revokedAt: null,
    }, params.actorId);
    const workspaceUrl = (0, workspace_host_1.getWorkspaceUrl)(params.tenantSlug);
    const baseOrigin = params.requestOrigin && /^https?:\/\//i.test(params.requestOrigin)
        ? params.requestOrigin.replace(/\/+$/, "")
        : (0, workspace_host_1.getRootUrl)().replace(/\/+$/, "");
    const activationUrl = `${baseOrigin}/tenant/activate?token=${encodeURIComponent(rawToken)}`;
    const delivery = {
        email: { attempted: false, ok: false, at: null, error: null },
        whatsapp: { attempted: false, ok: false, at: null, templateName: null, error: null },
    };
    if (params.sendNotifications !== false) {
        const [emailRes, waRes] = await Promise.all([
            (0, email_1.sendTenantInvitationEmail)({
                toEmail: params.adminEmail,
                adminName: params.adminName,
                companyName: params.tenantName,
                activationUrl,
                workspaceUrl,
                planName: params.planName || "Enterprise Plan",
                expiresInHours: exports.INVITATION_TTL_HOURS,
                tenantId: params.tenantId,
                dispatchNonce: tokenHash.slice(0, 12),
                scope: "PLATFORM",
            }).catch((err) => ({ success: false, error: err?.message || "Email dispatch failed" })),
            params.adminPhone
                ? whatsapp_template_service_1.WhatsAppTemplateService.dispatchEventTemplate({
                    eventKey: "tenant.onboarding_invitation",
                    toPhone: params.adminPhone,
                    variables: {
                        admin_name: params.adminName,
                        company_name: params.tenantName,
                        plan_name: params.planName || "Enterprise Plan",
                        activation_url: activationUrl,
                        admin_email: params.adminEmail,
                        login_url: activationUrl,
                        login_email: params.adminEmail,
                        username: params.adminEmail,
                    },
                }).catch((err) => ({
                    attempted: true,
                    ok: false,
                    templateName: undefined,
                    reason: err?.message || "WhatsApp dispatch failed",
                }))
                : Promise.resolve({
                    attempted: false,
                    ok: false,
                    templateName: undefined,
                    reason: "No administrator WhatsApp number provided.",
                }),
        ]);
        delivery.email = {
            attempted: true,
            ok: Boolean(emailRes?.success),
            at: new Date().toISOString(),
            error: emailRes?.success ? null : emailRes?.error || "Failed to send email",
        };
        delivery.whatsapp = {
            attempted: Boolean(waRes?.attempted),
            ok: Boolean(waRes?.ok),
            at: waRes?.attempted ? new Date().toISOString() : null,
            templateName: waRes?.templateName || null,
            error: waRes?.ok ? null : waRes?.reason || null,
        };
    }
    const nextState = {
        ...(existingState.version === 2
            ? existingState
            : buildEmptyOnboardingState({
                status: "INVITED",
                invitedEmail: params.adminEmail,
                invitedName: params.adminName,
                invitedPhone: params.adminPhone,
                userId: params.userId,
                companyName: params.tenantName,
            })),
        status: existingState.status === "INVITED" || existingState.status === "ACTIVATED"
            ? "INVITED"
            : existingState.status,
        steps: {
            ...existingState.steps,
            tenantCreatedAt: existingState.steps?.tenantCreatedAt || nowIso,
            invitationSentAt: nowIso,
        },
        invitation: {
            userId: params.userId,
            invitedEmail: params.adminEmail.toLowerCase(),
            invitedName: params.adminName,
            invitedPhone: params.adminPhone || null,
            tokenHash,
            expiresAt,
            usedAt: null,
            sentCount: Number(existingState.invitation?.sentCount || 0) + 1,
            lastSentAt: nowIso,
            delivery,
        },
        personalProfile: {
            ...existingState.personalProfile,
            fullName: existingState.personalProfile?.fullName || params.adminName,
            phone: existingState.personalProfile?.phone || params.adminPhone || undefined,
        },
        companyProfile: {
            ...existingState.companyProfile,
            companyName: existingState.companyProfile?.companyName || params.tenantName,
        },
    };
    await saveTenantOnboardingState(params.tenantId, nextState, params.actorId);
    await audit_service_1.AuditService.logMutation({
        tenantId: params.tenantId,
        actorId: params.actorId || "SUPER_ADMIN",
        action: "tenant.onboarding_invitation_sent",
        entityType: "Tenant",
        entityId: params.tenantId,
        newState: {
            invitedEmail: params.adminEmail.toLowerCase(),
            sentCount: nextState.invitation.sentCount,
            emailOk: delivery.email.ok,
            whatsappOk: delivery.whatsapp.ok,
            expiresAt,
        },
    }).catch(() => { });
    return { rawToken, tokenHash, activationUrl, expiresAt, state: nextState, delivery };
}
/**
 * Executes the 6 REAL, idempotent backend Workspace Initialization tasks in sequence,
 * persisting live step completion state after each task so the UI reflects genuine
 * backend progress and can safely retry from any failure without duplicating resources.
 */
async function executeWorkspaceInitialization(params) {
    const { tenantId, userId, userEmail } = params;
    const state = await getTenantOnboardingState(tenantId);
    if (!isStepAtLeast(state.status, "COMPANY_PROFILE")) {
        throw Object.assign(new Error("Company Profile Setup must be completed before workspace initialization."), { status: 400, code: "COMPANY_PROFILE_REQUIRED" });
    }
    // Already initialized or completed -> return idempotently without duplicating anything
    if (state.status === "INITIALIZED" || state.status === "COMPLETED") {
        return { success: true, state };
    }
    const tasks = createDefaultInitTasks();
    state.initialization = {
        startedAt: state.initialization?.startedAt || new Date().toISOString(),
        finishedAt: null,
        lastError: null,
        tasks,
    };
    await saveTenantOnboardingState(tenantId, state, userId);
    const runTask = async (taskId, executor) => {
        const task = tasks.find((t) => t.id === taskId);
        task.status = "running";
        await saveTenantOnboardingState(tenantId, state, userId);
        try {
            const detail = await executor();
            task.status = "completed";
            task.detail = detail;
            task.completedAt = new Date().toISOString();
            await saveTenantOnboardingState(tenantId, state, userId);
        }
        catch (err) {
            task.status = "failed";
            task.detail = err?.message || "Task failed";
            state.initialization.lastError = task.detail ?? "Initialization task failed";
            await saveTenantOnboardingState(tenantId, state, userId);
            throw Object.assign(new Error(task.detail), { taskId });
        }
    };
    try {
        let verifiedTenant = null;
        let verifiedProfile = null;
        // Task 1: Verify administrator account & ensure linked Workspace Admin role + Employee link
        await runTask("verify_admin", async () => {
            const [user, profile, assignment] = await Promise.all([
                db.user.findUnique({ where: { id: userId }, select: { id: true, email: true } }),
                db.profile.findUnique({ where: { userId }, select: { id: true, fullName: true, phone: true, tenantId: true } }),
                db.userRoleAssignment.findUnique({
                    where: { userId_tenantId: { userId, tenantId } },
                    include: { role: { select: { id: true, name: true } } },
                }),
            ]);
            if (!user || !profile || profile.tenantId !== tenantId) {
                throw new Error("Administrator account is not linked to this tenant workspace.");
            }
            verifiedProfile = profile;
            if (!assignment) {
                const wsAdminRole = await db.workspaceRole.findUnique({
                    where: { tenantId_name: { tenantId, name: "Workspace Admin" } },
                    select: { id: true },
                });
                if (wsAdminRole) {
                    await db.userRoleAssignment.upsert({
                        where: { userId_tenantId: { userId, tenantId } },
                        create: { userId, tenantId, roleId: wsAdminRole.id },
                        update: { roleId: wsAdminRole.id },
                    });
                }
            }
            return `Verified administrator ${profile.fullName || user.email}`;
        });
        // Task 2: Validate company information & branding assets
        await runTask("validate_company", async () => {
            const [tenant, cp] = await Promise.all([
                db.tenant.findUnique({
                    where: { id: tenantId },
                    select: { id: true, name: true, slug: true, currency: true, timezone: true, logoUrl: true },
                }),
                db.companyProfile.findUnique({
                    where: { tenantId },
                    select: { id: true, legalName: true, registeredCountry: true, email: true },
                }),
            ]);
            if (!tenant || !tenant.name) {
                throw new Error("Tenant organization record is incomplete.");
            }
            verifiedTenant = tenant;
            if (!cp) {
                await company_profile_service_1.CompanyProfileService.upsertProfile(tenantId, {
                    legalName: tenant.name,
                    email: state.companyProfile?.email || userEmail,
                    phone: state.companyProfile?.phone || verifiedProfile?.phone || null,
                    registeredCountry: state.companyProfile?.country || "India",
                    billingCountry: state.companyProfile?.country || "India",
                    sameAsRegistered: true,
                }, { userId });
            }
            return `Validated ${tenant.name} (${tenant.currency || "INR"} / ${tenant.timezone || "Asia/Kolkata"})`;
        });
        // Task 3: Initialize tenant workspace (default headquarters warehouse/branch + default settings)
        await runTask("init_workspace", async () => {
            const existingWh = await db.warehouse.findFirst({ where: { tenantId }, select: { id: true, name: true } });
            const hqAddress = [
                state.companyProfile?.addressLine1,
                state.companyProfile?.addressLine2,
                state.companyProfile?.city,
                state.companyProfile?.state,
                state.companyProfile?.pincode,
            ]
                .filter(Boolean)
                .join(", ");
            if (existingWh) {
                await db.warehouse.update({
                    where: { id: existingWh.id },
                    data: {
                        location: hqAddress || "Headquarters",
                        phone: state.companyProfile?.phone || "",
                    },
                });
            }
            else {
                await db.warehouse.create({
                    data: {
                        tenantId,
                        name: "Headquarters",
                        location: hqAddress || "Headquarters",
                        phone: state.companyProfile?.phone || "",
                        email: state.companyProfile?.email || userEmail || "",
                        isDefault: true,
                    },
                });
            }
            // FIX-090: Also seed a default Headquarters HR Branch alongside the Warehouse
            // so HR-only tenants immediately have a valid primary branch on first login.
            if (db.branch?.findFirst && db.branch?.create) {
                const existingBranch = await db.branch
                    .findFirst({ where: { tenantId }, select: { id: true, name: true } })
                    .catch(() => null);
                if (!existingBranch) {
                    await db.branch.create({
                        data: {
                            tenantId,
                            name: "Headquarters",
                            code: "HQ",
                            address: hqAddress || "Headquarters",
                            phone: state.companyProfile?.phone || "",
                            email: state.companyProfile?.email || userEmail || "",
                            status: "active",
                        },
                    }).catch(() => { });
                }
            }
            return existingWh ? `Synced primary branch (${existingWh.name})` : "Provisioned default Headquarters branch";
        });
        // Task 4: Configure RBAC roles & security policies idempotently
        await runTask("configure_roles", async () => {
            await (0, hrm_permissions_catalog_1.ensureHrmPermissionsSeeded)();
            await (0, retail_roles_sync_1.ensureTenantRetailRoles)(tenantId).catch(() => { });
            const sub = await db.tenantSubscription
                .findFirst({ where: { tenantId }, orderBy: { createdAt: "desc" }, select: { planId: true } })
                .catch(() => null);
            await (0, tenant_lifecycle_sync_service_1.syncTenantEntitlementsAndRoles)(tenantId, {
                planId: sub?.planId ?? undefined,
                syncRoles: true,
            }).catch(() => { });
            return "Synchronized RBAC roles, permissions & entitlement policies";
        });
        // Task 5: Prepare active application modules & tenant storage
        await runTask("prepare_modules", async () => {
            const coreMods = await (0, core_modules_service_1.resolveTenantCoreModules)(tenantId);
            const enabledCount = coreMods.filter((m) => m.effectiveEnabled).length;
            await r2_tenant_storage_service_1.R2TenantStorageService.autoProvisionOnTenantCreate(tenantId, userId).catch(() => { });
            return `Activated ${enabledCount} core workspace module${enabledCount === 1 ? "" : "s"} & storage`;
        });
        // Task 6: Finalize workspace access, mark tenant onboarded & clear stale auth/tenant caches
        await runTask("finalize_access", async () => {
            const completedAt = new Date().toISOString();
            await db.tenant.update({
                where: { id: tenantId },
                data: { isOnboarded: true },
            });
            await db.setting.upsert({
                where: {
                    scope_scopeId_key: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        key: "completed_meta",
                    },
                },
                create: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: exports.ONBOARDING_SETTING_GROUP,
                    key: "completed_meta",
                    valueJson: { completedAt, completedBy: userId, completedByEmail: userEmail },
                    valueType: "JSON",
                    isSecret: false,
                    updatedBy: userId,
                },
                update: {
                    valueJson: { completedAt, completedBy: userId, completedByEmail: userEmail },
                    updatedBy: userId,
                },
            });
            state.status = "INITIALIZED";
            state.steps.workspaceInitializedAt = completedAt;
            state.initialization.finishedAt = completedAt;
            state.initialization.lastError = null;
            await saveTenantOnboardingState(tenantId, state, userId);
            (0, auth_1.invalidateAuthCache)(userId, tenantId);
            (0, tenant_lifecycle_sync_service_2.invalidateTenantCaches)(tenantId);
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId: userId,
                actorEmail: userEmail,
                action: "tenant.workspace_initialized",
                entityType: "Tenant",
                entityId: tenantId,
                newState: {
                    slug: verifiedTenant?.slug,
                    workspaceInitializedAt: completedAt,
                },
            }).catch(() => { });
            return "Workspace activated and ready for launch";
        });
        return { success: true, state };
    }
    catch (err) {
        return {
            success: false,
            state,
            failedTaskId: err?.taskId,
            error: err?.message || "Workspace initialization failed. You can safely retry.",
        };
    }
}
/**
 * Lightweight server-authoritative onboarding gate resolver used by /api/auth/me
 * and login handlers. Non-Tenant-Admin roles ALWAYS receive requiresOnboarding=false.
 */
async function resolveOnboardingGateForUser(params) {
    if (!params.tenantId || params.isSuperAdmin || params.isImpersonating || !params.isTenantAdmin) {
        // Still read tour status for Tenant Admins who already completed onboarding or impersonators
        if (params.tenantId && (params.isTenantAdmin || params.isImpersonating)) {
            const st = await getTenantOnboardingState(params.tenantId, {
                tenantIsOnboarded: params.tenantIsOnboarded,
                tenantCreatedAt: params.tenantCreatedAt,
                tenantName: params.tenantName,
            });
            return {
                requiresOnboarding: false,
                onboardingStatus: st.status,
                onboardingRoute: "/tenant/dashboard",
                tourStatus: st.tour?.status || "not_started",
                tourCurrentStep: Number(st.tour?.currentStep || 0),
            };
        }
        return {
            requiresOnboarding: false,
            onboardingStatus: "COMPLETED",
            onboardingRoute: "/tenant/dashboard",
            tourStatus: "completed",
            tourCurrentStep: 0,
        };
    }
    const state = await getTenantOnboardingState(params.tenantId, {
        tenantIsOnboarded: params.tenantIsOnboarded,
        tenantCreatedAt: params.tenantCreatedAt,
        tenantName: params.tenantName,
    });
    const requiresOnboarding = state.status !== "COMPLETED";
    return {
        requiresOnboarding,
        onboardingStatus: state.status,
        onboardingRoute: resolveRouteForOnboardingStatus(state.status),
        tourStatus: state.tour?.status || "not_started",
        tourCurrentStep: Number(state.tour?.currentStep || 0),
    };
}
