import crypto from "crypto";
import jwt from "jsonwebtoken";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { getJwtSecret } from "../lib/crypto-config";
import { sendTenantInvitationEmail } from "../lib/email";
import { WhatsAppTemplateService } from "./whatsapp-template.service";
import { CompanyProfileService } from "./company-profile/company-profile.service";
import { ensureHrmPermissionsSeeded } from "../lib/hrm-permissions-catalog";
import { ensureTenantRetailRoles } from "../lib/retail-roles-sync";
import { syncTenantEntitlementsAndRoles } from "./tenant-lifecycle-sync.service";
import { resolveTenantCoreModules } from "./core-modules.service";
import { R2TenantStorageService } from "./storage/r2-tenant-storage.service";
import { invalidateAuthCache } from "../middleware/auth";
import { invalidateTenantCaches } from "./tenant-lifecycle-sync.service";
import { getRootUrl, getWorkspaceUrl } from "../lib/workspace-host";
import { AuditService } from "./audit.service";

const db = rawPrisma || proxiedPrisma;

export const ONBOARDING_SETTING_GROUP = "workspace_onboarding";
export const ONBOARDING_STATE_KEY = "lifecycle_state";
export const INVITATION_TOKEN_GROUP = "tenant_invitation_tokens";
export const INVITATION_TTL_HOURS = 72;
export const INVITATION_RESEND_COOLDOWN_MS = 30_000;

export type OnboardingStepStatus =
  | "INVITED"
  | "ACTIVATED"
  | "PASSWORD_CONFIGURED"
  | "PERSONAL_PROFILE"
  | "COMPANY_PROFILE"
  | "INITIALIZED"
  | "COMPLETED";

export type TourStatus = "not_started" | "in_progress" | "completed" | "skipped";

export interface InitializationTaskState {
  id: string;
  label: string;
  status: "pending" | "running" | "completed" | "failed";
  detail?: string;
  completedAt?: string | null;
}

export interface TenantOnboardingLifecycleState {
  version: 2;
  status: OnboardingStepStatus;
  steps: {
    tenantCreatedAt: string | null;
    invitationSentAt: string | null;
    invitationAcceptedAt: string | null;
    emailVerifiedAt: string | null;
    passwordConfiguredAt: string | null;
    personalProfileCompletedAt: string | null;
    companyProfileCompletedAt: string | null;
    workspaceInitializedAt: string | null;
    welcomeAcknowledgedAt: string | null;
    onboardingCompletedAt: string | null;
  };
  tour: {
    status: TourStatus;
    currentStep: number;
    completedAt: string | null;
    skippedAt: string | null;
  };
  invitation: {
    userId: string | null;
    invitedEmail: string;
    invitedName: string;
    invitedPhone: string | null;
    tokenHash: string | null;
    expiresAt: string | null;
    usedAt: string | null;
    sentCount: number;
    lastSentAt: string | null;
    delivery: {
      email: { attempted: boolean; ok: boolean; at: string | null; error?: string | null };
      whatsapp: {
        attempted: boolean;
        ok: boolean;
        at: string | null;
        templateName?: string | null;
        error?: string | null;
      };
    };
  };
  personalProfile: {
    fullName?: string;
    designation?: string;
    phone?: string;
    personalEmail?: string;
    avatarUrl?: string;
  };
  companyProfile: {
    companyName?: string;
    legalName?: string;
    logoUrl?: string;
    logoLight?: string;
    logoDark?: string;
    logoHorizontalLight?: string;
    logoHorizontalDark?: string;
    logoVerticalLight?: string;
    logoVerticalDark?: string;
    favicon?: string;
    website?: string;
    industry?: string;
    companyType?: string;
    companySize?: string;
    phone?: string;
    alternatePhone?: string;
    email?: string;
    emailFromName?: string;
    titleText?: string;
    footerText?: string;
    addressLine1?: string;
    addressLine2?: string;
    country?: string;
    state?: string;
    city?: string;
    pincode?: string;
    gstin?: string;
    cin?: string;
    pan?: string;
    incorporationDate?: string;
    financialYearStartMonth?: number;
    currency?: string;
    currencySymbol?: string;
    currencyName?: string;
    symbolPosition?: "prefix" | "suffix";
    timezone?: string;
    dateFormat?: string;
    timeFormat?: "12h" | "24h";
    defaultLanguage?: string;
    workingDays?: Record<string, boolean>;
  };
  initialization: {
    startedAt: string | null;
    finishedAt: string | null;
    lastError: string | null;
    tasks: InitializationTaskState[];
  };
}

export interface InvitationTokenRecord {
  tenantId: string;
  userId: string;
  email: string;
  adminName: string;
  expiresAt: string;
  createdAt: string;
  usedAt: string | null;
  revokedAt: string | null;
}

const STEP_ORDER: Record<OnboardingStepStatus, number> = {
  INVITED: 0,
  ACTIVATED: 1,
  PASSWORD_CONFIGURED: 2,
  PERSONAL_PROFILE: 3,
  COMPANY_PROFILE: 4,
  INITIALIZED: 5,
  COMPLETED: 6,
};

export function createDefaultInitTasks(): InitializationTaskState[] {
  return [
    { id: "verify_admin", label: "Verifying administrator account", status: "pending", completedAt: null },
    { id: "validate_company", label: "Validating company information", status: "pending", completedAt: null },
    { id: "init_workspace", label: "Initializing tenant workspace", status: "pending", completedAt: null },
    { id: "configure_roles", label: "Configuring roles & security policies", status: "pending", completedAt: null },
    { id: "prepare_modules", label: "Preparing application modules & storage", status: "pending", completedAt: null },
    { id: "finalize_access", label: "Finalizing workspace access", status: "pending", completedAt: null },
  ];
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(String(rawToken || "").trim()).digest("hex");
}

export function resolveRouteForOnboardingStatus(status: OnboardingStepStatus): string {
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

export function isStepAtLeast(current: OnboardingStepStatus, required: OnboardingStepStatus): boolean {
  return (STEP_ORDER[current] ?? 0) >= (STEP_ORDER[required] ?? 0);
}

/**
 * Issues a short-lived (30m) HMAC-signed token scoped strictly to setting the
 * invited administrator's initial password (NOT a general session token).
 */
export function issuePasswordSetupToken(payload: {
  tenantId: string;
  userId: string;
  email: string;
  inviteTokenHash: string;
}): string {
  return jwt.sign(
    {
      purpose: "tenant_onboarding_setup_password",
      tenantId: payload.tenantId,
      userId: payload.userId,
      email: payload.email,
      inviteTokenHash: payload.inviteTokenHash,
    },
    getJwtSecret(),
    { expiresIn: "30m" }
  );
}

export function verifyPasswordSetupToken(setupToken: string): {
  tenantId: string;
  userId: string;
  email: string;
  inviteTokenHash: string;
} | null {
  try {
    const decoded = jwt.verify(setupToken, getJwtSecret()) as any;
    if (decoded?.purpose !== "tenant_onboarding_setup_password") return null;
    if (!decoded.tenantId || !decoded.userId || !decoded.inviteTokenHash) return null;
    return {
      tenantId: String(decoded.tenantId),
      userId: String(decoded.userId),
      email: String(decoded.email || ""),
      inviteTokenHash: String(decoded.inviteTokenHash),
    };
  } catch {
    return null;
  }
}

export function buildEmptyOnboardingState(init?: {
  status?: OnboardingStepStatus;
  createdAt?: string | null;
  invitedEmail?: string;
  invitedName?: string;
  invitedPhone?: string | null;
  userId?: string | null;
  companyName?: string;
}): TenantOnboardingLifecycleState {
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

export async function getTenantOnboardingState(
  tenantId: string,
  options?: { tenantIsOnboarded?: boolean; tenantCreatedAt?: Date | string | null; tenantName?: string }
): Promise<TenantOnboardingLifecycleState> {
  const row = await db.setting
    ?.findFirst?.({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: ONBOARDING_SETTING_GROUP,
        key: ONBOARDING_STATE_KEY,
      },
      select: { valueJson: true },
    })
    .catch(() => null);

  const raw = row?.valueJson as any;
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
    return raw as TenantOnboardingLifecycleState;
  }

  // Backward compatibility for pre-existing tenants without v2 lifecycle_state
  let isOnboarded = options?.tenantIsOnboarded;
  let createdAtStr =
    options?.tenantCreatedAt instanceof Date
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

export async function saveTenantOnboardingState(
  tenantId: string,
  state: TenantOnboardingLifecycleState,
  updatedBy?: string | null
): Promise<TenantOnboardingLifecycleState> {
  await db.setting.upsert({
    where: {
      scope_scopeId_key: {
        scope: "TENANT",
        scopeId: tenantId,
        key: ONBOARDING_STATE_KEY,
      },
    },
    create: {
      scope: "TENANT",
      scopeId: tenantId,
      group: ONBOARDING_SETTING_GROUP,
      key: ONBOARDING_STATE_KEY,
      valueJson: state as any,
      valueType: "JSON",
      isSecret: false,
      updatedBy: updatedBy || null,
    },
    update: {
      group: ONBOARDING_SETTING_GROUP,
      valueJson: state as any,
      updatedBy: updatedBy || null,
    },
  });
  return state;
}

export async function getInvitationTokenRecord(rawToken: string): Promise<{
  tokenHash: string;
  record: InvitationTokenRecord | null;
}> {
  const tokenHash = hashInviteToken(rawToken);
  const setting = await db.setting
    ?.findFirst?.({
      where: {
        scope: "PLATFORM",
        scopeId: null,
        group: INVITATION_TOKEN_GROUP,
        key: `invite:${tokenHash}`,
      },
      select: { valueJson: true },
    })
    .catch(() => null);

  if (!setting?.valueJson || typeof setting.valueJson !== "object") {
    return { tokenHash, record: null };
  }
  return { tokenHash, record: setting.valueJson as unknown as InvitationTokenRecord };
}

async function saveInvitationTokenRecord(
  tokenHash: string,
  record: InvitationTokenRecord,
  actorId?: string | null
): Promise<void> {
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
        group: INVITATION_TOKEN_GROUP,
        valueJson: record as any,
        updatedBy: actorId || null,
      },
    });
  } else {
    await db.setting.create({
      data: {
        scope: "PLATFORM",
        scopeId: null,
        group: INVITATION_TOKEN_GROUP,
        key,
        valueJson: record as any,
        valueType: "JSON",
        isSecret: false,
        updatedBy: actorId || null,
      },
    });
  }
}

export async function revokeInvitationTokenByHash(
  tokenHash: string | null | undefined,
  actorId?: string | null
): Promise<void> {
  if (!tokenHash) return;
  const key = `invite:${tokenHash}`;
  const existing = await db.setting
    .findFirst({
      where: { scope: "PLATFORM", scopeId: null, key },
      select: { id: true, valueJson: true },
    })
    .catch(() => null);

  if (!existing || !existing.valueJson || typeof existing.valueJson !== "object") return;
  const rec = existing.valueJson as unknown as InvitationTokenRecord;
  if (!rec.revokedAt && !rec.usedAt) {
    await db.setting.update({
      where: { id: existing.id },
      data: {
        valueJson: { ...rec, revokedAt: new Date().toISOString() } as any,
        updatedBy: actorId || null,
      },
    });
  }
}

export async function markInvitationTokenUsed(
  tokenHash: string,
  actorId?: string | null
): Promise<void> {
  const key = `invite:${tokenHash}`;
  const existing = await db.setting
    .findFirst({
      where: { scope: "PLATFORM", scopeId: null, key },
      select: { id: true, valueJson: true },
    })
    .catch(() => null);
  if (!existing || !existing.valueJson || typeof existing.valueJson !== "object") return;
  const rec = existing.valueJson as unknown as InvitationTokenRecord;
  await db.setting.update({
    where: { id: existing.id },
    data: {
      valueJson: { ...rec, usedAt: new Date().toISOString() } as any,
      updatedBy: actorId || null,
    },
  });
}

/**
 * Generates a fresh 72h activation token, revokes any previously pending invitation
 * (preventing duplicate pending invitations), dispatches Email + WhatsApp invitations,
 * and persists delivery results on the tenant's onboarding lifecycle state.
 */
export async function issueAndDispatchTenantInvitation(params: {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  userId: string;
  adminEmail: string;
  adminName: string;
  adminPhone?: string | null;
  planName?: string;
  sendNotifications?: boolean;
  actorId?: string | null;
  requestOrigin?: string | null;
}): Promise<{
  rawToken: string;
  tokenHash: string;
  activationUrl: string;
  expiresAt: string;
  state: TenantOnboardingLifecycleState;
  delivery: TenantOnboardingLifecycleState["invitation"]["delivery"];
}> {
  const persistedSetting = await db.setting
    .findUnique({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: params.tenantId,
          key: ONBOARDING_STATE_KEY,
        },
      },
      select: { valueJson: true },
    })
    .catch(() => null);

  const hasPersistedLifecycle = Boolean(
    persistedSetting?.valueJson &&
      typeof persistedSetting.valueJson === "object" &&
      (persistedSetting.valueJson as any).version === 2
  );

  const existingState: TenantOnboardingLifecycleState = hasPersistedLifecycle
    ? (persistedSetting!.valueJson as unknown as TenantOnboardingLifecycleState)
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

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashInviteToken(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + INVITATION_TTL_HOURS * 60 * 60 * 1000).toISOString();

  await saveInvitationTokenRecord(
    tokenHash,
    {
      tenantId: params.tenantId,
      userId: params.userId,
      email: params.adminEmail.toLowerCase(),
      adminName: params.adminName,
      expiresAt,
      createdAt: nowIso,
      usedAt: null,
      revokedAt: null,
    },
    params.actorId
  );

  const workspaceUrl = getWorkspaceUrl(params.tenantSlug);
  const baseOrigin =
    params.requestOrigin && /^https?:\/\//i.test(params.requestOrigin)
      ? params.requestOrigin.replace(/\/+$/, "")
      : getRootUrl().replace(/\/+$/, "");
  const activationUrl = `${baseOrigin}/tenant/activate?token=${encodeURIComponent(rawToken)}`;

  const delivery: TenantOnboardingLifecycleState["invitation"]["delivery"] = {
    email: { attempted: false, ok: false, at: null, error: null },
    whatsapp: { attempted: false, ok: false, at: null, templateName: null, error: null },
  };

  if (params.sendNotifications !== false) {
    const [emailRes, waRes] = await Promise.all([
      sendTenantInvitationEmail({
        toEmail: params.adminEmail,
        adminName: params.adminName,
        companyName: params.tenantName,
        activationUrl,
        workspaceUrl,
        planName: params.planName || "Enterprise Plan",
        expiresInHours: INVITATION_TTL_HOURS,
        tenantId: params.tenantId,
        dispatchNonce: tokenHash.slice(0, 12),
        scope: "PLATFORM",
      }).catch((err: any) => ({ success: false, error: err?.message || "Email dispatch failed" })),
      params.adminPhone
        ? WhatsAppTemplateService.dispatchEventTemplate({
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
          }).catch((err: any) => ({
            attempted: true,
            ok: false,
            templateName: undefined as string | undefined,
            reason: err?.message || "WhatsApp dispatch failed",
          }))
        : Promise.resolve({
            attempted: false,
            ok: false,
            templateName: undefined as string | undefined,
            reason: "No administrator WhatsApp number provided.",
          }),
    ]);

    delivery.email = {
      attempted: true,
      ok: Boolean((emailRes as any)?.success),
      at: new Date().toISOString(),
      error: (emailRes as any)?.success ? null : (emailRes as any)?.error || "Failed to send email",
    };

    delivery.whatsapp = {
      attempted: Boolean((waRes as any)?.attempted),
      ok: Boolean((waRes as any)?.ok),
      at: (waRes as any)?.attempted ? new Date().toISOString() : null,
      templateName: (waRes as any)?.templateName || null,
      error: (waRes as any)?.ok ? null : (waRes as any)?.reason || null,
    };
  }

  const nextState: TenantOnboardingLifecycleState = {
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
    status:
      existingState.status === "INVITED" || existingState.status === "ACTIVATED"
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

  await AuditService.logMutation({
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
  }).catch(() => {});

  return { rawToken, tokenHash, activationUrl, expiresAt, state: nextState, delivery };
}

/**
 * Executes the 6 REAL, idempotent backend Workspace Initialization tasks in sequence,
 * persisting live step completion state after each task so the UI reflects genuine
 * backend progress and can safely retry from any failure without duplicating resources.
 */
export async function executeWorkspaceInitialization(params: {
  tenantId: string;
  userId: string;
  userEmail: string;
}): Promise<{
  success: boolean;
  state: TenantOnboardingLifecycleState;
  failedTaskId?: string;
  error?: string;
}> {
  const { tenantId, userId, userEmail } = params;
  const state = await getTenantOnboardingState(tenantId);

  if (!isStepAtLeast(state.status, "COMPANY_PROFILE")) {
    throw Object.assign(
      new Error("Company Profile Setup must be completed before workspace initialization."),
      { status: 400, code: "COMPANY_PROFILE_REQUIRED" }
    );
  }

  // Already initialized or completed -> return idempotently without duplicating anything
  if (state.status === "INITIALIZED" || state.status === "COMPLETED") {
    return { success: true, state };
  }

  const tasks: InitializationTaskState[] = createDefaultInitTasks();
  state.initialization = {
    startedAt: state.initialization?.startedAt || new Date().toISOString(),
    finishedAt: null,
    lastError: null,
    tasks,
  };
  await saveTenantOnboardingState(tenantId, state, userId);

  const runTask = async (
    taskId: string,
    executor: () => Promise<string>
  ): Promise<void> => {
    const task = tasks.find((t) => t.id === taskId)!;
    task.status = "running";
    await saveTenantOnboardingState(tenantId, state, userId);

    try {
      const detail = await executor();
      task.status = "completed";
      task.detail = detail;
      task.completedAt = new Date().toISOString();
      await saveTenantOnboardingState(tenantId, state, userId);
    } catch (err: any) {
      task.status = "failed";
      task.detail = err?.message || "Task failed";
      state.initialization.lastError = task.detail ?? "Initialization task failed";
      await saveTenantOnboardingState(tenantId, state, userId);
      throw Object.assign(new Error(task.detail), { taskId });
    }
  };

  try {
    let verifiedTenant: any = null;
    let verifiedProfile: any = null;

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
        await CompanyProfileService.upsertProfile(
          tenantId,
          {
            legalName: tenant.name,
            email: state.companyProfile?.email || userEmail,
            phone: state.companyProfile?.phone || verifiedProfile?.phone || null,
            registeredCountry: state.companyProfile?.country || "India",
            billingCountry: state.companyProfile?.country || "India",
            sameAsRegistered: true,
          },
          { userId }
        );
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
      } else {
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
          }).catch(() => {});
        }
      }

      return existingWh ? `Synced primary branch (${existingWh.name})` : "Provisioned default Headquarters branch";
    });

    // Task 4: Configure RBAC roles & security policies idempotently
    await runTask("configure_roles", async () => {
      await ensureHrmPermissionsSeeded();
      await ensureTenantRetailRoles(tenantId).catch(() => {});
      const sub = await db.tenantSubscription
        .findFirst({ where: { tenantId }, orderBy: { createdAt: "desc" }, select: { planId: true } })
        .catch(() => null);
      await syncTenantEntitlementsAndRoles(tenantId, {
        planId: sub?.planId ?? undefined,
        syncRoles: true,
      }).catch(() => {});
      return "Synchronized RBAC roles, permissions & entitlement policies";
    });

    // Task 5: Prepare active application modules & tenant storage
    await runTask("prepare_modules", async () => {
      const coreMods = await resolveTenantCoreModules(tenantId);
      const enabledCount = coreMods.filter((m) => m.effectiveEnabled).length;
      await R2TenantStorageService.autoProvisionOnTenantCreate(tenantId, userId).catch(() => {});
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
          group: ONBOARDING_SETTING_GROUP,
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

      invalidateAuthCache(userId, tenantId);
      invalidateTenantCaches(tenantId);

      await AuditService.logMutation({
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
      }).catch(() => {});

      return "Workspace activated and ready for launch";
    });

    return { success: true, state };
  } catch (err: any) {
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
export async function resolveOnboardingGateForUser(params: {
  tenantId: string | null;
  isSuperAdmin: boolean;
  isImpersonating: boolean;
  isTenantAdmin: boolean;
  tenantIsOnboarded?: boolean;
  tenantCreatedAt?: Date | string | null;
  tenantName?: string;
}): Promise<{
  requiresOnboarding: boolean;
  onboardingStatus: OnboardingStepStatus;
  onboardingRoute: string;
  tourStatus: TourStatus;
  tourCurrentStep: number;
}> {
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
