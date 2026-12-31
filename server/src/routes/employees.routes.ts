import { createEmployeeSchema, updateEmployeeSchema } from "../schemas/employee.schema";
import { validateBody } from "../middleware/validate.middleware";
import { lockWorkspaceCapacity } from "../services/workspace-policy.service";
import { Router, Response } from "express";
import crypto from "crypto";
import { hashPasswordQueued } from "../lib/password-worker-pool";
import { prisma } from "../prisma";
import { requireAuth, requirePermission, requireRole, AuthRequest, invalidateAuthCache } from "../middleware/auth";
import { revokeAllSessions } from "../services/device-session.service";
import { STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE } from "../lib/password-policy";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { provisionEmployeeUser } from "../lib/auth-helpers";
import { requireWithinLimit } from "../middleware/limits";
import { AuditService } from "../services/audit.service";
import { validateReportingHierarchy } from "../lib/reporting-hierarchy-validator";
import { sendSubscriptionLifecycleEmail } from "../lib/email";
import { WhatsAppTemplateService } from "../services/whatsapp-template.service";
import { getWorkspaceUrl } from "../lib/workspace-host";
import { buildEmployeePiiDualWriteData } from "../lib/pii-encryption";
import { hasAnyMappedPermission } from "../lib/permission-matcher";
import { EmployeeSystemIdService } from "../services/employee-system-id.service";
import {
  isAuthorizedToAssignElevatedRoles,
  isElevatedRoleAssignmentRequested,
} from "../services/employee.service";

function classifyEmployeeUniqueConflict(err: any): { error: string; code: string } {
  const targetStr = Array.isArray(err?.meta?.target)
    ? err.meta.target.join(",").toLowerCase()
    : `${String(err?.meta?.target || "")} ${String(err?.message || "")}`.toLowerCase();
  if (targetStr.includes("employee_code") || targetStr.includes("employeecode")) {
    return {
      error: "An employee with this employee code already exists in this workspace.",
      code: "DUPLICATE_EMPLOYEE_CODE",
    };
  }
  if (targetStr.includes("email")) {
    return {
      error: "An employee with this email address already exists in this workspace.",
      code: "DUPLICATE_EMPLOYEE_EMAIL",
    };
  }
  return {
    error: "This user account is already assigned to another employee in this workspace.",
    code: "EMPLOYEE_USER_CONFLICT",
  };
}

export const employeesRouter = Router();

// Enforce Request-Scoped Tenant Context on all employee endpoints
employeesRouter.use(requireAuth, resolveTenantContext);

const requireHrEmployeeAdmin = requireRole("admin", "super_admin", "tenant_admin", "hr_admin");

// ---------------------------------------------------------------------------
// PII MASKING — WAVE 2 SECURITY ENFORCEMENT
// Protects Aadhaar, PAN, Bank Account numbers from exposure to non-privileged
// users. Only HR admins and payroll managers may see full statutory identifiers.
// Compliant with: Aadhaar Act 2016, DPDP Act 2023, Income-tax Act Section 139A.
// ---------------------------------------------------------------------------

/**
 * Returns true if the requesting user has elevated HR/Finance privileges that
 * entitle them to view full statutory PII (Aadhaar, PAN, bank account).
 */
function callerHasStatutoryPIIAccess(req: AuthRequest): boolean {
  if (!req.user) return false;
  if (req.user.roles?.includes("super_admin")) return true;
  if (
    req.user.roles?.some((r) =>
      ["admin", "tenant_admin", "workspace_admin", "hr_admin", "hr_manager", "Workspace Admin", "HR Manager"].includes(r)
    )
  ) {
    return true;
  }
  const wsRole = String((req.user as any).workspaceRole || "").toLowerCase().trim();
  if (["workspace admin", "tenant admin", "hr manager", "hr admin", "hr administrator"].includes(wsRole)) {
    return true;
  }
  const hrPermissions = ["hrm.employees.manage", "hrm.payroll.manage", "hrm.employees.view_sensitive"];
  const userPerms: string[] = (req.user as any).permissions || [];
  return hasAnyMappedPermission(hrPermissions, userPerms);
}

/**
 * Masks a numeric-identifier string, keeping only the last `visible` characters.
 * Example: maskNumeric("123456789012", 4) => "XXXXXXXX9012"
 */
function maskNumeric(value: string | null | undefined, visible = 4): string | null {
  if (!value) return value ?? null;
  const s = String(value);
  if (s.length <= visible) return s; // too short to meaningfully mask
  return "X".repeat(s.length - visible) + s.slice(-visible);
}

/**
 * Masks an alphanumeric PAN, keeping last 4 alphanumeric characters visible.
 * Example: maskPAN("ABCDE1234F") => "XXXXXX234F"
 */
function maskPAN(value: string | null | undefined): string | null {
  if (!value) return value ?? null;
  const s = String(value);
  if (s.length <= 4) return s;
  return "X".repeat(s.length - 4) + s.slice(-4);
}

/**
 * Strict field-level security projection for non-privileged callers (DEFECT-027).
 * Standard employees viewing colleagues only receive safe public directory fields —
 * compensation, banking, statutory IDs, DOB, and phone are completely stripped.
 */
function applyPIIMask(employee: any, req: AuthRequest): any {
  if (!employee) return employee;
  if (callerHasStatutoryPIIAccess(req)) return employee;

  // Check self-access: employee can view their own profile unmasked
  const selfEmployeeId = (req.user as any)?.employeeId;
  const selfUserId = req.user?.userId || (req.user as any)?.id;
  if ((selfEmployeeId && selfEmployeeId === employee.id) || (selfUserId && employee.userId && selfUserId === employee.userId)) {
    return employee;
  }

  return {
    id: employee.id,
    tenantId: employee.tenantId,
    userId: employee.userId ?? null,
    employeeCode: employee.employeeCode,
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email,
    position: employee.position ?? null,
    employmentType: employee.employmentType,
    status: employee.status,
    joinedAt: employee.joinedAt ?? null,
    departmentId: employee.departmentId ?? null,
    department: employee.department ?? null,
    branchId: employee.branchId ?? null,
    branch: employee.branch ?? null,
    designationId: employee.designationId ?? null,
    designation: employee.designation ?? null,
    managerId: employee.managerId ?? null,
    manager: employee.manager ?? null,
    avatarUrl: employee.avatarUrl ?? employee.user?.profile?.avatarUrl ?? null,
  };
}

/**
 * Apply PII masking to an array of employee records.
 */
function applyPIIMaskList(employees: any[], req: AuthRequest): any[] {
  if (callerHasStatutoryPIIAccess(req)) return employees;
  return employees.map((emp) => applyPIIMask(emp, req));
}

function parseEmployeeStatus(status?: any): "active" | "on_leave" | "terminated" {
  if (!status) return "active";
  const s = String(status).toLowerCase().trim();
  if (s === "on_leave" || s === "onleave" || s === "leave") return "on_leave";
  if (s === "terminated" || s === "inactive") return "terminated";
  return "active";
}

function parseEmploymentType(type?: any): "full_time" | "part_time" | "contract" | "intern" | "fixed_term" {
  if (!type) return "full_time";
  const t = String(type).toLowerCase().trim();
  if (t === "part_time" || t === "parttime") return "part_time";
  if (t === "contract") return "contract";
  if (t === "intern" || t === "internship") return "intern";
  if (t === "fixed_term" || t === "fixedterm" || t === "fixed-term" || t === "fte") return "fixed_term";
  return "full_time";
}


/**
 * Helper to safely extract tenantId with robust fallback
 */
async function getTenantId(req: AuthRequest): Promise<string> {
  const tenantId = req.user?.tenantId;
  if (!tenantId) throw Object.assign(new Error("Workspace context required"), { status: 403 });
  return tenantId;
}


import { parsePaginationParams, formatPaginatedResponse, resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

// GET /api/employees (Stocky Rule 0: Universal Query Contract)
employeesRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = await getTenantId(req);
    const pagination = parsePaginationParams(req, "createdAt", 50);
    const { departmentId, branchId, designationId, status, employmentType } = req.query;

    const where: any = { tenantId };

    if (pagination.search) {
      where.OR = [
        { firstName: { contains: pagination.search, mode: "insensitive" } },
        { lastName: { contains: pagination.search, mode: "insensitive" } },
        { email: { contains: pagination.search, mode: "insensitive" } },
        { employeeCode: { contains: pagination.search, mode: "insensitive" } },
        { phone: { contains: pagination.search, mode: "insensitive" } },
        { position: { contains: pagination.search, mode: "insensitive" } },
      ];
    }

    if (departmentId && departmentId !== "all") {
      where.departmentId = String(departmentId);
    }
    if (branchId && branchId !== "all") {
      where.branchId = String(branchId);
    }
    if (designationId && designationId !== "all") {
      where.designationId = String(designationId);
    }
    if (status && status !== "all") {
      where.status = parseEmployeeStatus(status);
    }
    if (employmentType && employmentType !== "all") {
      where.employmentType = parseEmploymentType(employmentType);
    }

    const isPrivilegedCaller = callerHasStatutoryPIIAccess(req);
    const allowedSortFields = isPrivilegedCaller
      ? ["firstName", "lastName", "employeeCode", "createdAt", "updatedAt", "joinedAt", "salary"]
      : ["firstName", "lastName", "employeeCode", "createdAt", "updatedAt", "joinedAt"];
    const sortField = allowedSortFields.includes(pagination.sortField)
      ? pagination.sortField
      : "createdAt";

    const baseCountWhere: any = { tenantId };
    if (departmentId && departmentId !== "all") baseCountWhere.departmentId = String(departmentId);
    if (branchId && branchId !== "all") baseCountWhere.branchId = String(branchId);
    if (designationId && designationId !== "all") baseCountWhere.designationId = String(designationId);
    if (employmentType && employmentType !== "all") baseCountWhere.employmentType = parseEmploymentType(employmentType);

    const [total, employees, allCount, activeCount, inactiveCount, probationCount, terminatedCount] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({
        where,
        include: {
          department: true,
          branch: true,
          designation: true,
          manager: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          user: {
            select: {
              profile: {
                select: { avatarUrl: true },
              },
            },
          },
        },
        orderBy: { [sortField]: pagination.sortType },
        ...(pagination.isPaginated ? { skip: pagination.skip, take: pagination.limit } : { take: resolveSafeTake(req) }),
      }),
      prisma.employee.count({ where: baseCountWhere }),
      prisma.employee.count({ where: { ...baseCountWhere, status: "active" } }),
      prisma.employee.count({ where: { ...baseCountWhere, status: { not: "active" } } }),
      prisma.employee.count({ where: { ...baseCountWhere, probationRecords: { some: { status: { in: ["active", "extended", "ongoing"] } } } } }),
      prisma.employee.count({ where: { ...baseCountWhere, status: "terminated" } }),
    ]);

    // WAVE 2 — Apply PII masking based on caller privilege + flatten avatarUrl & loginStatus
    const enrichedEmployees = employees.map((emp: any) => ({
      ...emp,
      loginStatus: emp.userId ? "active" : "inactive",
      avatarUrl: emp.avatarUrl || emp.user?.profile?.avatarUrl || null,
    }));
    const maskedEmployees = applyPIIMaskList(enrichedEmployees, req);

    const statusCounts = {
      all: allCount,
      active: activeCount,
      inactive: inactiveCount,
      probation: probationCount,
      terminated: terminatedCount,
    };

    if (pagination.isPaginated) {
      return res.json({
        ...formatPaginatedResponse(maskedEmployees, total, pagination),
        statusCounts,
      });
    }

    res.setHeader("X-Total-Count", String(total));
    return res.json(maskedEmployees);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/employees (P4-HR01-004: strict schema validation, role-escalation guard, EmployeeSystemIdService)
employeesRouter.post(
  "/",
  requireAuth,
  requirePermission("hrm.employees.create"),
  requireWithinLimit("seats"),
  validateBody(createEmployeeSchema),
  async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = await getTenantId(req);

    const {
      firstName,
      lastName,
      email,
      phone,
      position,
      employeeCode,
      branchId,
      departmentId,
      designationId,
      managerId,
      employmentType,
      contractEndDate,
      appointmentLetterIssuedAt,
      appointmentLetterNumber,
      salary,
      joinedAt,
      avatarUrl,
      password,
      createLoginAccount,
      userRole,
      workspaceRole,
      roleId,
      pan,
      aadhaar,
      uan,
      esiNumber,
      bankName,
      bankAccount,
      bankIfsc,
      bankBranch,
      dateOfBirth,
      gender,
      taxRegime,
      state,
      pfEligible,
      esiEligible,
      ptEligible,
      tdsEligible,
    } = req.body;

    // P4-HR01-001 / P4-HR01-004: Block unauthorized privilege escalation via role fields
    const canAssignRoles = isAuthorizedToAssignElevatedRoles({
      roles: req.user?.roles || [],
      permissions: req.user?.permissions || [],
      workspaceRole: (req.user as any)?.workspaceRole || null,
    });
    if (isElevatedRoleAssignmentRequested({ userRole, workspaceRole, roleId }) && !canAssignRoles) {
      return res.status(403).json({
        error: "Forbidden: Only workspace administrators may assign administrative or custom roles during employee creation.",
        code: "ROLE_ESCALATION_FORBIDDEN",
      });
    }

    const shouldCreateLogin = createLoginAccount !== false;
    if (shouldCreateLogin && (!password || !STRONG_PASSWORD_REGEX.test(String(password).trim()))) {
      return res.status(400).json({
        error: STRONG_PASSWORD_MESSAGE,
        code: "WEAK_PASSWORD",
      });
    }

    if (managerId) {
      const hierarchyCheck = await validateReportingHierarchy(tenantId, null, managerId, prisma);
      if (!hierarchyCheck.valid) {
        return res.status(400).json({ error: hierarchyCheck.error });
      }
    }

    const employee = await prisma.$transaction(async (tx) => {
    await lockWorkspaceCapacity(tx, tenantId, "employees");
    const cleanEmail = email.toLowerCase().trim();
    let userId: string | undefined;

    if (shouldCreateLogin) {
      userId = await provisionEmployeeUser(tx, {
        tenantId,
        email: cleanEmail,
        firstName,
        lastName,
        phone,
        avatarUrl,
        password: String(password).trim(),
        userRole: canAssignRoles ? userRole || null : "employee",
        workspaceRole: canAssignRoles ? workspaceRole || null : null,
        roleId: canAssignRoles ? roleId || null : null,
      });
    }

    let resolvedPosition = position ? String(position).trim() : null;
    if (!resolvedPosition && designationId) {
      const desig = await tx.designation.findFirst({
        where: { id: designationId, tenantId },
        select: { name: true },
      });
      if (desig?.name) resolvedPosition = desig.name;
    }

    const resolvedEmployeeCode =
      employeeCode && String(employeeCode).trim()
        ? String(employeeCode).trim()
        : await EmployeeSystemIdService.generateSystemId(tenantId, branchId || null, tx);

    const created = await tx.employee.create({
      data: {
        tenantId,
        userId: userId || null,
        firstName,
        lastName,
        email: email.toLowerCase().trim(),
        phone,
        position: resolvedPosition,
        employeeCode: resolvedEmployeeCode,
        branchId: branchId || null,
        departmentId: departmentId || null,
        designationId: designationId || null,
        managerId: managerId || null,
        employmentType: parseEmploymentType(employmentType),
        contractEndDate: contractEndDate && !isNaN(Date.parse(contractEndDate)) ? new Date(contractEndDate) : null,
        appointmentLetterIssuedAt: appointmentLetterIssuedAt && !isNaN(Date.parse(appointmentLetterIssuedAt)) ? new Date(appointmentLetterIssuedAt) : null,
        appointmentLetterNumber: appointmentLetterNumber ? String(appointmentLetterNumber).trim() : null,
        status: parseEmployeeStatus(req.body.status),
        salary: salary ? Number(salary) : null,
        joinedAt: joinedAt ? new Date(joinedAt) : new Date(),
        pan: pan ? String(pan).toUpperCase().trim() : null,
        aadhaar: aadhaar ? String(aadhaar).trim() : null,
        uan: uan ? String(uan).trim() : null,
        esiNumber: esiNumber ? String(esiNumber).trim() : null,
        bankName: bankName ? String(bankName).trim() : null,
        bankAccount: bankAccount ? String(bankAccount).trim() : null,
        bankIfsc: bankIfsc ? String(bankIfsc).toUpperCase().trim() : null,
        bankBranch: bankBranch ? String(bankBranch).trim() : null,
        // FIX-017 Phase 4: Dual-write encrypted PII envelopes & blind indexes
        ...buildEmployeePiiDualWriteData(tenantId, {
          pan: pan ? String(pan).toUpperCase().trim() : null,
          aadhaar: aadhaar ? String(aadhaar).trim() : null,
          uan: uan ? String(uan).trim() : null,
          esiNumber: esiNumber ? String(esiNumber).trim() : null,
          bankAccount: bankAccount ? String(bankAccount).trim() : null,
          bankIfsc: bankIfsc ? String(bankIfsc).toUpperCase().trim() : null,
        }),
        dateOfBirth: dateOfBirth && !isNaN(Date.parse(dateOfBirth)) ? new Date(dateOfBirth) : null,
        gender: gender ? String(gender).trim() : null,
        taxRegime: taxRegime === "old" ? "old" : "new",
        state: state ? String(state).trim() : "MH",
        pfEligible: pfEligible !== undefined ? Boolean(pfEligible) : true,
        esiEligible: esiEligible !== undefined ? Boolean(esiEligible) : true,
        ptEligible: ptEligible !== undefined ? Boolean(ptEligible) : true,
        tdsEligible: tdsEligible !== undefined ? Boolean(tdsEligible) : true,
      },
      include: {
        department: true,
        branch: true,
        designation: true,
        user: {
          select: {
            profile: {
              select: { avatarUrl: true },
            },
          },
        },
      },
    });

    return created;
    }, { timeout: 30000, maxWait: 10000 });

    // Non-blocking New Employee Created Email + WhatsApp onboarding dispatch
    void (async () => {
      try {
        const tenantRecord = await prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { name: true, slug: true },
        });
        const companyName = tenantRecord?.name || "Organization Workspace";
        const loginUrl = `${(tenantRecord?.slug ? getWorkspaceUrl(tenantRecord.slug) : "https://www.masterhrms.com").replace(/\/+$/, "")}/login`;
        const fullNameStr = `${employee.firstName || ""} ${employee.lastName || ""}`.trim() || employee.email;
        const roleLabel = employee.designation?.name || employee.position || "Employee";
        const deptLabel = employee.department?.name || "General Operations";
        const empCode = employee.employeeCode || "Assigned";

        if (employee.email && employee.email.includes("@")) {
          await sendSubscriptionLifecycleEmail({
            toEmail: employee.email,
            templateId: "org-user-created",
            tenantId,
            scope: "TENANT",
            variables: {
              company_name: companyName,
              user_name: fullNameStr,
              user_role: roleLabel,
              department_name: deptLabel,
              employee_code: empCode,
              login_url: loginUrl,
              login_email: employee.email,
              password: "Use your workspace invite or Forgot Password to set your password",
            },
          }).catch(() => {});
        }

        const rawPhone = String(employee.phone || "").replace(/[^\d]/g, "");
        if (rawPhone.length >= 10) {
          const waPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
          await WhatsAppTemplateService.dispatchEventTemplate({
            eventKey: "org.user_created",
            toPhone: waPhone,
            variables: {
              user_name: fullNameStr,
              company_name: companyName,
              user_role: roleLabel,
              department_name: deptLabel,
              login_url: loginUrl,
              login_email: employee.email,
            },
          }).catch(() => {});
        }
      } catch {}
    })();

    return res.status(201).json(employee);
  } catch (err: any) {
    if (err.code === "P2002" || err.message?.includes("uq_employees_tenant_user_id")) {
      const conflict = classifyEmployeeUniqueConflict(err);
      return res.status(409).json(conflict);
    }
    return res.status(err.status || 500).json({
      error: err.message || "Internal server error",
      code: err.code || (err.status === 409 ? "QUOTA_EXCEEDED" : "INTERNAL_ERROR"),
    });
  }
});

// PUT /api/employees/:id
employeesRouter.put("/:id", requireAuth, requirePermission("hrm.employees.edit"), validateBody(updateEmployeeSchema), async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const {
      firstName,
      lastName,
      email,
      phone,
      position,
      employeeCode,
      branchId,
      departmentId,
      designationId,
      managerId,
      employmentType,
      contractEndDate,
      appointmentLetterIssuedAt,
      appointmentLetterNumber,
      status,
      salary,
      joinedAt,
      avatarUrl,
      pan,
      aadhaar,
      uan,
      esiNumber,
      bankName,
      bankAccount,
      bankIfsc,
      bankBranch,
      dateOfBirth,
      gender,
      taxRegime,
      state,
      pfEligible,
      esiEligible,
      ptEligible,
      tdsEligible,
    } = req.body;

    const tenantId = req.user?.tenantId;
    const isSuperAdmin = req.user?.roles?.includes("super_admin");

    const existingEmp = await prisma.employee.findUnique({
      where: { id },
      include: { user: true },
    });

    if (!existingEmp || (!isSuperAdmin && tenantId && existingEmp.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Employee not found." });
    }

    const isHrOrAdmin = callerHasStatutoryPIIAccess(req);
    const hasSensitiveWritePerm =
      isHrOrAdmin ||
      hasAnyMappedPermission(["hr:employee:sensitive:write", "hrm.sensitive.edit"], (req.user as any)?.permissions || []);

    if (salary !== undefined && !isHrOrAdmin) {
      return res.status(403).json({
        error: "FORBIDDEN: Insufficient permissions to modify employee compensation",
        code: "INSUFFICIENT_COMPENSATION_PRIVILEGE",
      });
    }
    if (status !== undefined && !isHrOrAdmin) {
      return res.status(403).json({
        error: "FORBIDDEN: Insufficient permissions to modify employee lifecycle status",
        code: "INSUFFICIENT_STATUS_PRIVILEGE",
      });
    }
    // P4-HR01-004: Enforce sensitive banking/statutory RBAC on legacy PUT /api/employees/:id
    const touchesSensitiveBankingOrStatutory =
      bankName !== undefined ||
      bankAccount !== undefined ||
      bankIfsc !== undefined ||
      bankBranch !== undefined ||
      pan !== undefined ||
      aadhaar !== undefined ||
      uan !== undefined ||
      esiNumber !== undefined;
    if (touchesSensitiveBankingOrStatutory && !hasSensitiveWritePerm) {
      return res.status(403).json({
        error: "FORBIDDEN: Insufficient permissions to modify sensitive banking or statutory identifiers.",
        code: "INSUFFICIENT_SENSITIVE_PRIVILEGE",
      });
    }

    if (managerId !== undefined && managerId !== existingEmp.managerId) {
      const hierarchyCheck = await validateReportingHierarchy(existingEmp.tenantId, id, managerId, prisma);
      if (!hierarchyCheck.valid) {
        return res.status(400).json({ error: hierarchyCheck.error });
      }
    }

    // P4-HR01-004: Pre-validate email conflict BEFORE mutating Employee so User.email never silently desyncs
    const normalizedEmail = email ? email.toLowerCase().trim() : undefined;
    const shouldSyncUserEmail = Boolean(
      existingEmp.userId &&
        normalizedEmail &&
        existingEmp.user?.email?.toLowerCase().trim() !== normalizedEmail
    );
    if (shouldSyncUserEmail && normalizedEmail) {
      const emailOwner = await prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } });
      if (emailOwner && emailOwner.id !== existingEmp.userId) {
        return res.status(409).json({
          error: `Login email '${normalizedEmail}' is already associated with another user account.`,
          code: "EMAIL_CONFLICT",
        });
      }
    }

    await AuditService.logMutation({
      tenantId: tenantId || "unknown",
      actorId: req.user?.userId || "system",
      action: "UPDATE_EMPLOYEE",
      entityType: "Employee",
      entityId: id,
      metadata: { employeeId: id, updatedFields: Object.keys(req.body) },
    });

    // Resolve the new status being applied
    const newStatus = status ? parseEmployeeStatus(status) : existingEmp.status;
    const isReactivation = existingEmp.status === "terminated" && newStatus === "active";

    // Build partial update payload safely (P4-HR01-004: NEVER wipe departmentId/managerId when omitted!)
    const employeeUpdateData: any = {
      ...(firstName !== undefined ? { firstName } : {}),
      ...(lastName !== undefined ? { lastName } : {}),
      ...(normalizedEmail ? { email: normalizedEmail } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(position !== undefined ? { position } : {}),
      ...(employeeCode !== undefined ? { employeeCode } : {}),
      ...(branchId !== undefined ? { branchId: branchId || null } : {}),
      ...(departmentId !== undefined ? { departmentId: departmentId || null } : {}),
      ...(designationId !== undefined ? { designationId: designationId || null } : {}),
      ...(managerId !== undefined ? { managerId: managerId || null } : {}),
      ...(employmentType ? { employmentType: parseEmploymentType(employmentType) } : {}),
      ...(contractEndDate !== undefined ? { contractEndDate: contractEndDate && !isNaN(Date.parse(contractEndDate)) ? new Date(contractEndDate) : null } : {}),
      ...(appointmentLetterIssuedAt !== undefined ? { appointmentLetterIssuedAt: appointmentLetterIssuedAt && !isNaN(Date.parse(appointmentLetterIssuedAt)) ? new Date(appointmentLetterIssuedAt) : null } : {}),
      ...(appointmentLetterNumber !== undefined ? { appointmentLetterNumber: appointmentLetterNumber ? String(appointmentLetterNumber).trim() : null } : {}),
      status: newStatus,
      ...(salary !== undefined && salary !== "" && !isNaN(Number(salary)) ? { salary: Number(salary) } : {}),
      ...(joinedAt && !isNaN(Date.parse(joinedAt)) ? { joinedAt: new Date(joinedAt) } : {}),
      ...(pan !== undefined ? { pan: pan ? String(pan).toUpperCase().trim() : null } : {}),
      ...(aadhaar !== undefined ? { aadhaar: aadhaar ? String(aadhaar).trim() : null } : {}),
      ...(uan !== undefined ? { uan: uan ? String(uan).trim() : null } : {}),
      ...(esiNumber !== undefined ? { esiNumber: esiNumber ? String(esiNumber).trim() : null } : {}),
      ...(bankName !== undefined ? { bankName: bankName ? String(bankName).trim() : null } : {}),
      ...(bankAccount !== undefined ? { bankAccount: bankAccount ? String(bankAccount).trim() : null } : {}),
      ...(bankIfsc !== undefined ? { bankIfsc: bankIfsc ? String(bankIfsc).toUpperCase().trim() : null } : {}),
      ...(bankBranch !== undefined ? { bankBranch: bankBranch ? String(bankBranch).trim() : null } : {}),
      ...buildEmployeePiiDualWriteData(existingEmp.tenantId, {
        ...(pan !== undefined ? { pan: pan ? String(pan).toUpperCase().trim() : null } : {}),
        ...(aadhaar !== undefined ? { aadhaar: aadhaar ? String(aadhaar).trim() : null } : {}),
        ...(uan !== undefined ? { uan: uan ? String(uan).trim() : null } : {}),
        ...(esiNumber !== undefined ? { esiNumber: esiNumber ? String(esiNumber).trim() : null } : {}),
        ...(bankAccount !== undefined ? { bankAccount: bankAccount ? String(bankAccount).trim() : null } : {}),
        ...(bankIfsc !== undefined ? { bankIfsc: bankIfsc ? String(bankIfsc).toUpperCase().trim() : null } : {}),
      }),
      ...(dateOfBirth !== undefined ? { dateOfBirth: dateOfBirth && !isNaN(Date.parse(dateOfBirth)) ? new Date(dateOfBirth) : null } : {}),
      ...(gender !== undefined ? { gender: gender ? String(gender).trim() : null } : {}),
      ...(taxRegime !== undefined ? { taxRegime: taxRegime === "old" ? "old" : "new" } : {}),
      ...(state !== undefined ? { state: state ? String(state).trim() : null } : {}),
      ...(pfEligible !== undefined ? { pfEligible: Boolean(pfEligible) } : {}),
      ...(esiEligible !== undefined ? { esiEligible: Boolean(esiEligible) } : {}),
      ...(ptEligible !== undefined ? { ptEligible: Boolean(ptEligible) } : {}),
      ...(tdsEligible !== undefined ? { tdsEligible: Boolean(tdsEligible) } : {}),
    };

    // WAVE 2 — REACTIVATION CAPACITY ENFORCEMENT + EMAIL SYNC
    if (isReactivation && tenantId) {
      const employee = await prisma.$transaction(async (tx) => {
        await lockWorkspaceCapacity(tx, tenantId, "employees", 1);

        if (shouldSyncUserEmail && existingEmp.userId && normalizedEmail) {
          const emailOwnerTx = await tx.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } });
          if (emailOwnerTx && emailOwnerTx.id !== existingEmp.userId) {
            throw Object.assign(
              new Error(`Login email '${normalizedEmail}' is already associated with another user account.`),
              { status: 409, code: "EMAIL_CONFLICT" }
            );
          }
          await tx.user.update({
            where: { id: existingEmp.userId },
            data: { email: normalizedEmail },
          });
        }

        if (existingEmp.userId && (avatarUrl || normalizedEmail || firstName || lastName)) {
          await tx.profile.upsert({
            where: { userId: existingEmp.userId },
            create: {
              userId: existingEmp.userId,
              fullName: `${firstName || existingEmp.firstName || ""} ${lastName || existingEmp.lastName || ""}`.trim() || normalizedEmail || existingEmp.email,
              email: normalizedEmail || existingEmp.email,
              avatarUrl: avatarUrl || null,
              tenantId: existingEmp.tenantId,
            },
            update: {
              ...(avatarUrl ? { avatarUrl } : {}),
              ...(normalizedEmail ? { email: normalizedEmail } : {}),
              fullName: `${firstName || existingEmp.firstName || ""} ${lastName || existingEmp.lastName || ""}`.trim() || normalizedEmail || existingEmp.email,
            },
          });
        }

        return tx.employee.update({
          where: { id },
          data: {
            ...employeeUpdateData,
            ...buildEmployeePiiDualWriteData(existingEmp.tenantId, {
              ...(pan !== undefined ? { pan: pan ? String(pan).toUpperCase().trim() : null } : {}),
              ...(aadhaar !== undefined ? { aadhaar: aadhaar ? String(aadhaar).trim() : null } : {}),
              ...(uan !== undefined ? { uan: uan ? String(uan).trim() : null } : {}),
              ...(esiNumber !== undefined ? { esiNumber: esiNumber ? String(esiNumber).trim() : null } : {}),
              ...(bankAccount !== undefined ? { bankAccount: bankAccount ? String(bankAccount).trim() : null } : {}),
              ...(bankIfsc !== undefined ? { bankIfsc: bankIfsc ? String(bankIfsc).toUpperCase().trim() : null } : {}),
            }),
          },
          include: {
            department: true,
            user: {
              select: {
                profile: {
                  select: { avatarUrl: true },
                },
              },
            },
          },
        });
      }, { timeout: 30000, maxWait: 10000 });
      if (shouldSyncUserEmail && existingEmp.userId) {
        invalidateAuthCache(existingEmp.userId, existingEmp.tenantId);
      }
      return res.json(employee);
    }

    // --- Non-reactivation update path ---
    if (shouldSyncUserEmail && existingEmp.userId && normalizedEmail) {
      await prisma.user.update({
        where: { id: existingEmp.userId },
        data: { email: normalizedEmail },
      });
      invalidateAuthCache(existingEmp.userId, existingEmp.tenantId);
    }

    if (existingEmp.userId && (avatarUrl || normalizedEmail || firstName || lastName)) {
      await prisma.profile.upsert({
        where: { userId: existingEmp.userId },
        create: {
          userId: existingEmp.userId,
          fullName: `${firstName || existingEmp.firstName || ""} ${lastName || existingEmp.lastName || ""}`.trim() || normalizedEmail || existingEmp.email,
          email: normalizedEmail || existingEmp.email,
          avatarUrl: avatarUrl || null,
          tenantId: existingEmp.tenantId,
        },
        update: {
          ...(avatarUrl ? { avatarUrl } : {}),
          ...(normalizedEmail ? { email: normalizedEmail } : {}),
          fullName: `${firstName || existingEmp.firstName || ""} ${lastName || existingEmp.lastName || ""}`.trim() || normalizedEmail || existingEmp.email,
        },
      });
    }

    const previousStatus = existingEmp.status;
    const employee = await prisma.employee.update({
      where: { id },
      data: employeeUpdateData,
      include: {
        department: true,
        user: {
          select: {
            profile: {
              select: { avatarUrl: true },
            },
          },
        },
      },
    });

    // P1-SESS-002: Revoke all active sessions & invalidate caches immediately on employee termination
    if (existingEmp.userId && newStatus === "terminated" && previousStatus !== "terminated") {
      await revokeAllSessions(existingEmp.userId).catch(() => {});
      invalidateAuthCache(existingEmp.userId, existingEmp.tenantId);
    }

    return res.json(employee);
  } catch (err: any) {
    if (err.code === "P2002" || err.message?.includes("uq_employees_tenant_user_id")) {
      const conflict = classifyEmployeeUniqueConflict(err);
      return res.status(409).json(conflict);
    }
    return res.status(err.status || 500).json({
      error: err.message || "Internal server error",
      code: err.code || (err.status === 409 ? "QUOTA_EXCEEDED" : "INTERNAL_ERROR"),
    });
  }
});

// DELETE /api/employees/:id (Secured with HR Admin RBAC guard)
employeesRouter.delete("/:id", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ error: "Employee ID is required" });

    const tenantId = req.user?.tenantId;
    const isSuperAdmin = req.user?.roles?.includes("super_admin");

    // Verify employee exists and belongs to current tenant
    const employee = await prisma.employee.findUnique({
      where: { id },
      select: { id: true, userId: true, firstName: true, lastName: true, tenantId: true },
    });
    if (!employee || (!isSuperAdmin && tenantId && employee.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Employee not found" });
    }

    await prisma.$transaction(async (tx) => {
      // 1. Release assigned company assets
      await tx.assetRequest.updateMany({
        where: { employeeId: id, status: "pending" },
        data: { status: "cancelled" },
      });
      await tx.asset.updateMany({
        where: { assignedEmployeeId: id },
        data: { assignedEmployeeId: null, status: "available" },
      });

      // 2. Unlink manager references for subordinate employees
      await tx.employee.updateMany({
        where: { managerId: id },
        data: { managerId: null },
      });

      // Cancel pending leave requests
      await tx.leaveRequest.updateMany({
        where: { employeeId: id, status: "pending" },
        data: { status: "cancelled" },
      });

      // 3. Statutory Soft Delete: Mark employee status as "terminated"
      // Preserves historical attendance, leaveRequests, payslips, employeeExit, and tax audit records
      await tx.employee.update({
        where: { id },
        data: {
          status: "terminated",
          userId: null,
        },
        select: { id: true },
      });

      // 4. Revoke user authentication, active sessions, and access roles
      if (employee.userId) {
        const otherLinked = await tx.employee.count({
          where: { userId: employee.userId, id: { not: id } },
        });
        if (otherLinked === 0) {
          await revokeAllSessions(employee.userId, undefined, { dbClient: tx });
          await tx.userRole.deleteMany({ where: { userId: employee.userId } });
          await tx.userRoleAssignment.deleteMany({ where: { userId: employee.userId } });

          invalidateAuthCache(employee.userId, employee.tenantId);
        }
      }
    });

    // 5. Emit security & compliance audit log
    try {
      await AuditService.logMutation({
        tenantId: employee.tenantId,
        actorId: req.user?.userId || (req.user as any)?.id,
        action: "EMPLOYEE_ARCHIVED",
        entityType: "Employee",
        entityId: employee.id,
        metadata: {
          details: `Employee ${employee.firstName} ${employee.lastName} was archived. Active sessions revoked and statutory records preserved.`,
        },
      });
    } catch {}

    console.log("[DELETE /employees/" + id + "] Employee " + employee.firstName + " " + employee.lastName + " successfully deleted from database.");
    return res.json({
      success: true,
      message: "Employee " + employee.firstName + " " + employee.lastName + " has been archived. Statutory attendance, payslip, and tax audit records are preserved.",
    });
  } catch (err: any) {
    console.error("Employee delete error:", err.message);
    return res.status(err.status || 500).json({ error: err.message || "Internal server error during employee deletion" });
  }
});

// GET /api/employees/departments
employeesRouter.get("/departments", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = await getTenantId(req);

    const departments = await prisma.department.findMany({
      where: { tenantId },
      include: {
        _count: {
          select: { employees: true },
        },
      },
      orderBy: { name: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(departments);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// GET /api/employees/departments/:id
employeesRouter.get("/departments/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = await getTenantId(req);

    const department = await prisma.department.findFirst({
      where: { id, tenantId },
      include: {
        _count: { select: { employees: true } },
      },
    });

    if (!department) {
      return res.status(404).json({ error: "Department not found" });
    }

    return res.json(department);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/employees/departments
employeesRouter.post("/departments", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = await getTenantId(req);

    const { name, description } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Department name is required" });
    }

    const department = await prisma.department.create({
      data: {
        tenantId,
        name: name.trim(),
        description: description?.trim() || null,
      },
    });

    return res.status(201).json(department);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// PUT /api/employees/departments/:id
employeesRouter.put("/departments/:id", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = await getTenantId(req);
    const { name, description } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Department name is required" });
    }

    // Tenant isolation: ensure department belongs to this tenant
    const existing = await prisma.department.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Department not found" });
    }

    const updated = await prisma.department.update({
      where: { id },
      data: {
        name: name.trim(),
        description: description?.trim() ?? existing.description,
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// PATCH /api/employees/departments/:id  (partial update alias)
employeesRouter.patch("/departments/:id", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = await getTenantId(req);
    const { name, description } = req.body;

    // Tenant isolation
    const existing = await prisma.department.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Department not found" });
    }

    const updated = await prisma.department.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(description !== undefined && { description: description.trim() || null }),
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// DELETE /api/employees/departments/:id
employeesRouter.delete("/departments/:id", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = await getTenantId(req);

    // Tenant isolation: ensure department belongs to this tenant
    const existing = await prisma.department.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Department not found" });
    }

    await prisma.department.delete({ where: { id } });
    return res.json({ success: true, message: "Department deleted" });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// GET /api/employees/:id (Fetch single employee record with tenant boundary)
employeesRouter.get("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    const isSuperAdmin = req.user?.roles?.includes("super_admin");

    const employee = await prisma.employee.findUnique({
      where: { id },
      include: {
        department: true,
        branch: true,
        designation: true,
        manager: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        user: {
          select: {
            profile: {
              select: { avatarUrl: true },
            },
          },
        },
      },
    });

    if (!employee || (!isSuperAdmin && tenantId && employee.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Employee not found" });
    }

    // WAVE 2 — Apply PII masking based on caller privilege
    return res.json(applyPIIMask(employee, req));
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/employees/:id/reset-2fa (Tenant Admin resets 2FA for an employee)
employeesRouter.post("/:id/reset-2fa", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    const employee = await prisma.employee.findUnique({
      where: { id },
    });

    if (!employee || (tenantId && employee.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Employee record not found in this workspace." });
    }

    // Find user record by email
    const user = await prisma.user.findUnique({
      where: { email: employee.email },
    });

    if (!user) {
      return res.status(404).json({ error: `No login account found for ${employee.email}` });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorBackupCodes: null,
        twoFactorConfirmedAt: null,
      },
    });

    return res.json({
      success: true,
      message: `Two-Factor Authentication reset for ${employee.firstName} ${employee.lastName} (${employee.email}). Account unlocked.`,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// GET /api/employees/:id/login-account (Fetch employee login account status & roles)
employeesRouter.get("/:id/login-account", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;

    const employee = await prisma.employee.findUnique({
      where: { id },
      include: { department: true },
    });

    if (!employee || (tenantId && employee.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Employee record not found." });
    }

    const user = await prisma.user.findUnique({
      where: { email: employee.email.toLowerCase().trim() },
      include: {
        roles: true,
        profile: true,
      },
    });

    return res.json({
      employeeId: employee.id,
      employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
      email: employee.email,
      hasAccount: !!user,
      userId: user?.id || null,
      twoFactorEnabled: user?.twoFactorEnabled || false,
      roles: user?.roles?.map((r) => r.role) || ["employee"],
      isLocked: false,
      createdAt: user?.createdAt || null,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/employees/:id/set-password (Admin sets / resets employee login password)
employeesRouter.post("/:id/set-password", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { newPassword, sendNotification } = req.body;
    const tenantId = req.user?.tenantId;

    if (!newPassword || typeof newPassword !== "string" || !STRONG_PASSWORD_REGEX.test(newPassword)) {
      return res.status(400).json({ error: STRONG_PASSWORD_MESSAGE });
    }

    const employee = await prisma.employee.findUnique({
      where: { id },
      select: {
        id: true,
        tenantId: true,
        userId: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
      },
    });

    if (!employee || (tenantId && employee.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Employee record not found in this workspace." });
    }

    // P1-SESS-002: Hash once before opening the transaction (eliminates double-hashing)
    const passwordHash = await hashPasswordQueued(newPassword);
    const email = employee.email.toLowerCase().trim();

    const provisionedUserId = await prisma.$transaction(async (tx) => {
      const userId = await provisionEmployeeUser(tx, {
        tenantId: employee.tenantId, email, firstName: employee.firstName,
        lastName: employee.lastName, phone: employee.phone, password: newPassword,
        preHashedPassword: passwordHash,
        employeeId: employee.id,
      });
      await tx.employee.update({
        where: { id: employee.id },
        data: { userId },
        select: { id: true, userId: true },
      });
      return userId;
    });

    // P1-SESS-002: Revoke all active sessions & invalidate auth cache on employee password reset
    const targetUserId = provisionedUserId || employee.userId;
    if (targetUserId) {
      await revokeAllSessions(targetUserId).catch(() => {});
      invalidateAuthCache(targetUserId, employee.tenantId);
    }

    // Log audit
    try {
      await AuditService.logMutation({
        tenantId: employee.tenantId,
        actorId: req.user?.userId || (req.user as any)?.id,
        action: "EMPLOYEE_PASSWORD_SET",
        entityType: "Employee",
        entityId: employee.id,
        metadata: {
          details: `Admin reset password for employee ${employee.firstName} ${employee.lastName} (${email})`,
        },
      });
    } catch {}

    return res.json({
      success: true,
      message: `Password successfully updated for ${employee.firstName} ${employee.lastName}. The employee can now login at /auth using their email and new password.`,
      email,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/employees/bulk-import
// Atomically imports multiple employees in batch with upfront capacity enforcement & auto department resolution
employeesRouter.post("/bulk-import", requireAuth, requireHrEmployeeAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = await getTenantId(req);
    const rawList = Array.isArray(req.body) ? req.body : req.body.employees || req.body.data || [];

    if (!Array.isArray(rawList) || rawList.length === 0) {
      return res.status(400).json({ error: "An array of employee records is required in 'employees'." });
    }

    const errors: Array<{ index: number; email?: string; error: string }> = [];
    let skippedCount = 0;

    // 1. Identify existing employees in this tenant to deduplicate before capacity check
    const candidateEmails = rawList
      .map((r: any) => (r.email || "").trim().toLowerCase())
      .filter(Boolean);

    // @bounded-exception: mutation-batch-or-cascade — Internal POST /bulk-import (employee) requires complete scoped set for transactional/business integrity
    const existingEmps = await prisma.employee.findMany({
      where: { tenantId, email: { in: candidateEmails } },
      select: { email: true },
    });
    const existingEmailSet = new Set(existingEmps.map((e) => e.email.toLowerCase()));

    const validNewRows: Array<{
      row: any;
      index: number;
      email: string;
      firstName: string;
      lastName: string;
    }> = [];

    const batchSeenEmails = new Set<string>();

    for (let i = 0; i < rawList.length; i++) {
      const row = rawList[i];
      const firstName = (row.firstName || row.first_name || "").trim();
      const lastName = (row.lastName || row.last_name || "").trim();
      const rawEmail = (row.email || "").trim().toLowerCase();

      if (!firstName || !rawEmail) {
        errors.push({ index: i, email: rawEmail, error: "First name and email are mandatory." });
        continue;
      }

      if (existingEmailSet.has(rawEmail) || batchSeenEmails.has(rawEmail)) {
        skippedCount++;
        continue;
      }

      batchSeenEmails.add(rawEmail);
      validNewRows.push({ row, index: i, email: rawEmail, firstName, lastName });
    }

    if (errors.length > 0) {
      return res.status(400).json({
        error: "Validation failed for one or more records. Entire import aborted.",
        code: "VALIDATION_FAILED",
        errors,
      });
    }

    if (validNewRows.length === 0) {
      return res.json({
        success: true,
        total: rawList.length,
        imported: 0,
        skipped: skippedCount,
        failed: 0,
        employees: [],
      });
    }

    // Cache departments to avoid repeated queries
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /bulk-import (department) requires complete scoped set for transactional/business integrity
    const existingDepts = await prisma.department.findMany({ where: { tenantId } });
    const deptMap = new Map<string, string>();
    for (const d of existingDepts) {
      deptMap.set(d.name.toLowerCase().trim(), d.id);
    }

    const provisioningWarnings: Array<{ index: number; email: string; reason: string }> = [];

    // 2. Execute entire batch atomically inside a transaction with pessimistic capacity lock
    const importedEmployees = await prisma.$transaction(async (tx) => {
      // Upfront capacity lock: validate active count + batch size <= plan limit
      await lockWorkspaceCapacity(tx, tenantId, "employees", validNewRows.length);

      const createdList: any[] = [];

      for (const item of validNewRows) {
        const { row, index: i, email: rawEmail, firstName, lastName } = item;

        // Resolve department
        let departmentId = row.departmentId || row.department_id || null;
        const deptName = (row.department || row.departmentName || "").trim();
        if (!departmentId && deptName) {
          const lowerDept = deptName.toLowerCase();
          if (deptMap.has(lowerDept)) {
            departmentId = deptMap.get(lowerDept);
          } else {
            const newDept = await tx.department.create({
              data: { tenantId, name: deptName },
            });
            deptMap.set(lowerDept, newDept.id);
            departmentId = newDept.id;
          }
        }

        let userId: string | undefined;
        try {
          // PARTIAL-004: Generate strong random temp password when omitted (never hardcoded weak Password@123)
          const initialPassword =
            typeof row.password === "string" && row.password.trim().length >= 8
              ? row.password.trim()
              : `${crypto.randomBytes(12).toString("base64url")}!A1`;
          userId = await provisionEmployeeUser(tx, {
            tenantId,
            email: rawEmail,
            firstName,
            lastName: lastName || "-",
            phone: row.phone || null,
            password: initialPassword,
          });
        } catch (provErr: any) {
          // PARTIAL-004: Surface partial user-account provisioning warnings instead of silently swallowing
          provisioningWarnings.push({
            index: i,
            email: rawEmail,
            reason: provErr?.message || "Employee created without login account provisioning.",
          });
        }

        const empCode = row.employeeCode || row.employee_code || `EMP-${Date.now().toString().slice(-4)}${i}`;

        const created = await tx.employee.create({
          data: {
            tenantId,
            userId: userId || null,
            firstName,
            lastName: lastName || "-",
            email: rawEmail,
            phone: row.phone || null,
            position: row.position || row.designation || "Team Member",
            employeeCode: empCode,
            departmentId,
            employmentType: parseEmploymentType(row.employmentType || row.employment_type),
            status: parseEmployeeStatus(row.status),
            salary: row.salary ? Number(row.salary) : null,
            joinedAt: row.joinedAt ? new Date(row.joinedAt) : new Date(),
            pan: row.pan ? String(row.pan).toUpperCase().trim() : null,
            aadhaar: row.aadhaar ? String(row.aadhaar).trim() : null,
            uan: row.uan ? String(row.uan).trim() : null,
            esiNumber: row.esiNumber || row.esi_number ? String(row.esiNumber || row.esi_number).trim() : null,
            bankName: row.bankName || row.bank_name || null,
            bankAccount: row.bankAccount || row.bank_account || null,
            bankIfsc: row.bankIfsc || row.bank_ifsc ? String(row.bankIfsc || row.bank_ifsc).toUpperCase().trim() : null,
            bankBranch: row.bankBranch || row.bank_branch || null,
            ...buildEmployeePiiDualWriteData(tenantId, {
              pan: row.pan ? String(row.pan).toUpperCase().trim() : null,
              aadhaar: row.aadhaar ? String(row.aadhaar).trim() : null,
              uan: row.uan ? String(row.uan).trim() : null,
              esiNumber: row.esiNumber || row.esi_number ? String(row.esiNumber || row.esi_number).trim() : null,
              bankAccount: row.bankAccount || row.bank_account || null,
              bankIfsc: row.bankIfsc || row.bank_ifsc ? String(row.bankIfsc || row.bank_ifsc).toUpperCase().trim() : null,
            }),
            taxRegime: row.taxRegime === "old" ? "old" : "new",
            state: row.state || "MH",
          },
          include: {
            department: true,
          },
        });

        createdList.push(created);
      }

      return createdList;
    }, { timeout: 60000, maxWait: 15000 });

    // Log bulk audit activity
    try {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || (req.user as any)?.id,
        action: "EMPLOYEES_BULK_IMPORTED",
        entityType: "Employee",
        entityId: tenantId,
        metadata: {
          details: `Bulk imported ${importedEmployees.length} employees (skipped: ${skippedCount}, errors: ${errors.length})`,
        },
      });
    } catch {}

    const isPartial = provisioningWarnings.length > 0;
    return res.status(isPartial ? 207 : 201).json({
      success: !isPartial,
      partial: isPartial,
      total: rawList.length,
      imported: importedEmployees.length,
      skipped: skippedCount,
      failed: errors.length,
      warningsCount: provisioningWarnings.length,
      warnings: provisioningWarnings.length > 0 ? provisioningWarnings : undefined,
      employees: importedEmployees,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({
      error: err.message || "Internal server error during bulk import",
      code: err.code || (err.status === 409 ? "QUOTA_EXCEEDED" : "INTERNAL_ERROR"),
    });
  }
});


