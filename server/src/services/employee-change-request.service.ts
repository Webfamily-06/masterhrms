import { PrismaClient } from "@prisma/client";
import { prisma as sharedPrisma, rawPrisma } from "../prisma";
import { getTenantDb } from "../context/tenant-context";
import { WorkflowService } from "./workflow.service";
import { NotificationService } from "./notification.service";
import { OutboxService } from "./outbox.service";
import { AuditService } from "./audit.service";
import { maskBankAccount, maskPan, maskAadhaar } from "../lib/field-security";
import { buildEmployeePiiDualWriteData } from "../lib/pii-encryption";
import { normalizePhoneE164 } from "../schemas/employee.schema";

export type ChangeRequestCategory =
  | "personal"
  | "address"
  | "emergency_contact"
  | "banking"
  | "tax_identity";

export type ChangeRequestStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "PENDING"
  | "CORRECTION_REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export const ALLOWED_FIELDS_BY_CATEGORY: Record<ChangeRequestCategory, string[]> = {
  personal: [
    "firstName",
    "lastName",
    "dateOfBirth",
    "gender",
    "phone",
    "maritalStatus",
    "bloodGroup",
    "fatherOrSpouseName",
  ],
  address: [
    "presentAddress",
    "permanentAddress",
    "addressLine1",
    "addressLine2",
    "city",
    "district",
    "state",
    "postalCode",
  ],
  emergency_contact: [
    "emergencyContactName",
    "emergencyContactRelationship",
    "emergencyContactPhone",
  ],
  banking: [
    "bankName",
    "bankAccount",
    "bankIfsc",
    "bankBranch",
  ],
  tax_identity: [
    "pan",
    "aadhaar",
    "uan",
    "esiNumber",
    "pfNumber",
  ],
};

// Protected administrative and system fields that employees can never submit for change
export const PROTECTED_SYSTEM_FIELDS = new Set([
  "id",
  "employeeCode",
  "tenantId",
  "userId",
  "status",
  "departmentId",
  "designationId",
  "branchId",
  "clientId",
  "establishmentId",
  "managerId",
  "salary",
  "employmentType",
  "joinedAt",
  "createdAt",
  "updatedAt",
  "role",
  "permissions",
]);

export interface SubmitChangeRequestInput {
  tenantId: string;
  employeeId: string;
  userId: string;
  fieldCategory: string;
  fieldKey?: string;
  changes?: Record<string, any>;
  newValue?: any; // Backward compatibility with single-value submissions
  proofMediaId?: string | null;
  reason?: string;
  isDraft?: boolean;
}

export interface UpdateChangeRequestInput {
  tenantId: string;
  employeeId: string;
  userId: string;
  requestId: string;
  changes?: Record<string, any>;
  newValue?: any;
  proofMediaId?: string | null;
  reason?: string;
  submitNow?: boolean;
}

export interface ReviewChangeRequestInput {
  tenantId: string;
  reviewerUserId: string;
  reviewerEmployeeId?: string | null;
  isHrAdmin: boolean;
  requestId: string;
  action: "approve" | "reject" | "request_correction";
  reviewComments?: string;
  canViewSensitive?: boolean;
  tx?: any;
  suppressNotifications?: boolean;
}

export class EmployeeChangeRequestService {
  /**
   * Normalizes category strings from input (e.g. "PERSONAL", "bank", "statutory")
   */
  public static normalizeCategory(rawCategory: string): ChangeRequestCategory {
    const lower = (rawCategory || "").toLowerCase().trim();
    if (lower === "bank" || lower === "banking") return "banking";
    if (lower === "personal") return "personal";
    if (lower === "address") return "address";
    if (lower === "emergency" || lower === "emergency_contact") return "emergency_contact";
    if (lower === "statutory" || lower === "tax_identity" || lower === "tax") return "tax_identity";
    throw new Error(`Invalid category: '${rawCategory}'. Allowed categories are personal, address, emergency_contact, banking, tax_identity.`);
  }

  /**
   * Validates requested changes against the category allowlist and formatting rules.
   */
  public static validateChanges(category: ChangeRequestCategory, changes: Record<string, any>): void {
    if (!changes || typeof changes !== "object" || Object.keys(changes).length === 0) {
      throw new Error("Changes payload cannot be empty.");
    }

    const allowed = new Set(ALLOWED_FIELDS_BY_CATEGORY[category]);

    for (const [key, value] of Object.entries(changes)) {
      if (PROTECTED_SYSTEM_FIELDS.has(key)) {
        throw new Error(`Modification of protected administrative field '${key}' is strictly forbidden.`);
      }

      if (!allowed.has(key)) {
        throw new Error(`Field '${key}' is not allowed for category '${category}'. Allowed fields: ${Array.from(allowed).join(", ")}`);
      }

      // Value formatting validations
      if (key === "dateOfBirth" && value) {
        const dob = new Date(value);
        if (isNaN(dob.getTime())) {
          throw new Error("Invalid dateOfBirth format. Must be a valid date.");
        }
        const ageInMs = Date.now() - dob.getTime();
        const ageYears = ageInMs / (1000 * 60 * 60 * 24 * 365.25);
        if (ageYears < 16) {
          throw new Error("Employee dateOfBirth must represent an age of at least 16 years.");
        }
      }

      if (key === "gender" && value) {
        const allowedGenders = ["male", "female", "other", "prefer_not_to_say"];
        if (!allowedGenders.includes(String(value).toLowerCase())) {
          throw new Error(`Invalid gender. Allowed: ${allowedGenders.join(", ")}`);
        }
      }

      if (key === "pan" && value) {
        const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
        if (!panRegex.test(String(value).toUpperCase().trim())) {
          throw new Error("Invalid PAN format. Must be 10 characters (e.g., ABCDE1234F).");
        }
      }

      if (key === "bankIfsc" && value) {
        const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
        if (!ifscRegex.test(String(value).toUpperCase().trim())) {
          throw new Error("Invalid IFSC format. Must match standard 11-character format (e.g., HDFC0001234).");
        }
      }

      if (key === "bankAccount" && value) {
        const cleanAcc = String(value).trim();
        if (cleanAcc.length < 6 || cleanAcc.length > 35) {
          throw new Error("Bank account number must be between 6 and 35 characters.");
        }
      }

      if (key === "phone" && value) {
        const phoneRegex = /^\+?[0-9\s\-()]{7,20}$/;
        if (!phoneRegex.test(String(value).trim())) {
          throw new Error("Invalid phone number format.");
        }
      }

      if (key === "emergencyContactPhone" && value) {
        const phoneRegex = /^\+?[0-9\s\-()]{7,20}$/;
        if (!phoneRegex.test(String(value).trim())) {
          throw new Error("Invalid emergency contact phone format.");
        }
      }
    }
  }

  /**
   * Creates a snapshot of current employee values for the target fields.
   */
  public static snapshotOldValues(employee: any, fields: string[]): Record<string, any> {
    const snapshot: Record<string, any> = {};
    for (const field of fields) {
      snapshot[field] = employee[field] !== undefined ? employee[field] : null;
    }
    return snapshot;
  }

  /**
   * Masks sensitive fields in a changes or snapshot object for unauthorized viewers.
   */
  public static maskSensitiveObject(obj: Record<string, any> | null, canViewSensitive = false): Record<string, any> | null {
    if (!obj || canViewSensitive) return obj;
    const masked: Record<string, any> = { ...obj };

    if (masked.bankAccount) masked.bankAccount = maskBankAccount(masked.bankAccount);
    if (masked.pan) masked.pan = maskPan(masked.pan);
    if (masked.aadhaar) masked.aadhaar = maskAadhaar(masked.aadhaar);
    if (masked.uan && String(masked.uan).length > 4) {
      masked.uan = "••••••••" + String(masked.uan).slice(-4);
    }
    return masked;
  }

  /**
   * Create a new Change Request (Draft or Submitted/Pending)
   */
  public static async createRequest(input: SubmitChangeRequestInput): Promise<any> {
    const db: any = rawPrisma || sharedPrisma || getTenantDb();
    const category = this.normalizeCategory(input.fieldCategory);

    // Build changes dictionary from either compound payload or legacy single key/value
    let changes: Record<string, any> = {};
    if (input.changes && typeof input.changes === "object" && Object.keys(input.changes).length > 0) {
      changes = input.changes;
    } else if (input.fieldKey && input.newValue !== undefined) {
      changes = { [input.fieldKey]: input.newValue };
    } else {
      throw new Error("Must provide either a changes object or fieldKey and newValue.");
    }

    // Server-side field-level validation against allowlists
    this.validateChanges(category, changes);

    // P4-HR07-004: Mandate supporting documentary proof for banking and statutory/tax identity submissions
    if ((category === "banking" || category === "tax_identity") && !input.isDraft) {
      const proofId = typeof input.proofMediaId === "string" ? input.proofMediaId.trim() : "";
      if (!proofId) {
        const err: any = new Error(
          `Supporting documentary proof (proofMediaId) is required when submitting ${category.replace("_", " ")} change requests.`
        );
        err.statusCode = 400;
        err.code = "PROOF_DOCUMENT_REQUIRED";
        throw err;
      }
      if (typeof db.mediaFile?.findFirst === "function") {
        const proofRecord = await db.mediaFile.findFirst({
          where: { id: proofId, tenantId: input.tenantId },
          select: { id: true },
        });
        if (!proofRecord) {
          const err: any = new Error("Attached documentary proof was not found in this workspace.");
          err.statusCode = 400;
          err.code = "PROOF_DOCUMENT_NOT_FOUND";
          throw err;
        }
      }
    }

    // Load authoritative employee record to snapshot old values
    const employee = await db.employee.findFirst({
      where: {
        id: input.employeeId,
        tenantId: input.tenantId,
      },
      include: {
        manager: {
          select: { id: true, userId: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    if (!employee) {
      throw new Error("Employee record not found for tenant context.");
    }

    // Snapshot existing values for the affected fields
    const affectedFields = Object.keys(changes);
    const oldValues = this.snapshotOldValues(employee, affectedFields);

    const initialStatus: ChangeRequestStatus = input.isDraft ? "DRAFT" : "PENDING";
    const primaryFieldKey = affectedFields.length === 1 ? affectedFields[0] : `compound_${category}`;

    const newValuePayload = {
      category,
      changes,
      reason: input.reason || null,
      submittedAt: new Date().toISOString(),
    };

    // Create EmployeeChangeRequest record
    const changeRequest = await db.employeeChangeRequest.create({
      data: {
        tenantId: input.tenantId,
        employeeId: input.employeeId,
        fieldCategory: category,
        fieldKey: primaryFieldKey,
        oldValueJson: JSON.stringify(oldValues),
        newValueJson: JSON.stringify(newValuePayload),
        proofMediaId: input.proofMediaId || null,
        status: initialStatus,
      },
    });

    // If not draft, submit to WorkflowService and dispatch notifications
    if (initialStatus === "PENDING") {
      try {
        await WorkflowService.submit({
          tenantId: input.tenantId,
          module: "EMPLOYEE_SELF_SERVICE",
          entityType: "EmployeeChangeRequest",
          entityId: changeRequest.id,
          requesterId: input.userId,
          payloadSnapshot: {
            category,
            changes: this.maskSensitiveObject(changes, false),
            reason: input.reason || null,
          },
        });
      } catch (wfErr) {
        console.warn("[EmployeeChangeRequestService] Workflow submit notice:", wfErr);
      }

      // Notify reporting manager
      if (employee.manager?.userId) {
        await NotificationService.createNotification({
          tenantId: input.tenantId,
          userId: employee.manager.userId,
          title: "New Profile Change Request Submitted",
          message: `${employee.firstName} ${employee.lastName} submitted a change request for ${category.replace("_", " ")}.`,
          type: "PROFILE_CHANGE_REQUEST",
          actionUrl: `/me/team/approvals`,
          metadata: {
            changeRequestId: changeRequest.id,
            employeeId: employee.id,
            category,
          },
        });
      }

      // Queue Outbox Event and Audit Log (never log plaintext bank details)
      await OutboxService.createOutboxEvent({
        tenantId: input.tenantId,
        eventType: "profile.change_requested",
        entityType: "EmployeeChangeRequest",
        entityId: changeRequest.id,
        actorId: input.userId,
        payload: {
          employeeId: input.employeeId,
          category,
          fields: affectedFields,
          status: "PENDING",
        },
      });

      await AuditService.logMutation({
        tenantId: input.tenantId,
        actorId: input.userId,
        action: "PROFILE_CHANGE_REQUEST_SUBMIT",
        entityType: "EmployeeChangeRequest",
        entityId: changeRequest.id,
        newState: {
          category,
          fields: affectedFields,
          status: "PENDING",
        },
      });
    } else {
      // Log Draft creation
      await AuditService.logMutation({
        tenantId: input.tenantId,
        actorId: input.userId,
        action: "PROFILE_CHANGE_REQUEST_DRAFT",
        entityType: "EmployeeChangeRequest",
        entityId: changeRequest.id,
        newState: { category, status: "DRAFT" },
      });
    }

    return this.formatRequestRecord(changeRequest, true);
  }

  /**
   * Update a Draft or respond to a Correction Requested change request.
   */
  public static async updateDraftOrCorrection(input: UpdateChangeRequestInput): Promise<any> {
    const db: any = rawPrisma || sharedPrisma || getTenantDb();

    const existing = await db.employeeChangeRequest.findFirst({
      where: {
        id: input.requestId,
        tenantId: input.tenantId,
        employeeId: input.employeeId,
      },
    });

    if (!existing) {
      throw new Error("Change request not found or does not belong to you.");
    }

    if (existing.status !== "DRAFT" && existing.status !== "CORRECTION_REQUESTED") {
      throw new Error(`Cannot modify request with status '${existing.status}'. Only DRAFT or CORRECTION_REQUESTED requests can be updated.`);
    }

    const category = existing.fieldCategory as ChangeRequestCategory;
    let changes: Record<string, any> = {};

    if (input.changes && typeof input.changes === "object" && Object.keys(input.changes).length > 0) {
      changes = input.changes;
    } else if (input.newValue !== undefined) {
      changes = { [existing.fieldKey]: input.newValue };
    } else {
      // Keep existing changes if not provided
      try {
        const parsed = JSON.parse(existing.newValueJson);
        changes = parsed.changes || parsed;
      } catch {
        changes = {};
      }
    }

    this.validateChanges(category, changes);

    const effectiveProofId =
      input.proofMediaId !== undefined ? input.proofMediaId : existing.proofMediaId;
    if ((category === "banking" || category === "tax_identity") && input.submitNow) {
      const proofId = typeof effectiveProofId === "string" ? effectiveProofId.trim() : "";
      if (!proofId) {
        const err: any = new Error(
          `Supporting documentary proof (proofMediaId) is required when submitting ${category.replace("_", " ")} change requests.`
        );
        err.statusCode = 400;
        err.code = "PROOF_DOCUMENT_REQUIRED";
        throw err;
      }
      if (typeof db.mediaFile?.findFirst === "function") {
        const proofRecord = await db.mediaFile.findFirst({
          where: { id: proofId, tenantId: input.tenantId },
          select: { id: true },
        });
        if (!proofRecord) {
          const err: any = new Error("Attached documentary proof was not found in this workspace.");
          err.statusCode = 400;
          err.code = "PROOF_DOCUMENT_NOT_FOUND";
          throw err;
        }
      }
    }

    const affectedFields = Object.keys(changes);
    const nextStatus: ChangeRequestStatus = input.submitNow ? "PENDING" : existing.status as ChangeRequestStatus;

    const newValuePayload = {
      category,
      changes,
      reason: input.reason || null,
      updatedAt: new Date().toISOString(),
    };

    const updated = await db.employeeChangeRequest.update({
      where: { id: existing.id },
      data: {
        newValueJson: JSON.stringify(newValuePayload),
        proofMediaId: input.proofMediaId !== undefined ? input.proofMediaId : existing.proofMediaId,
        status: nextStatus,
      },
    });

    if (input.submitNow && existing.status === "CORRECTION_REQUESTED") {
      // Re-trigger/advance workflow and notifications
      const employee = await db.employee.findUnique({
        where: { id: input.employeeId },
        select: { firstName: true, lastName: true, manager: { select: { userId: true } } },
      });

      if (employee?.manager?.userId) {
        await NotificationService.createNotification({
          tenantId: input.tenantId,
          userId: employee.manager.userId,
          title: "Profile Change Request Resubmitted",
          message: `${employee.firstName} ${employee.lastName} resubmitted a corrected profile change request for ${category}.`,
          type: "PROFILE_CHANGE_REQUEST",
          actionUrl: `/me/team/approvals`,
        });
      }

      await AuditService.logMutation({
        tenantId: input.tenantId,
        actorId: input.userId,
        action: "PROFILE_CHANGE_REQUEST_RESUBMIT",
        entityType: "EmployeeChangeRequest",
        entityId: updated.id,
        newState: { status: "PENDING", category },
      });
    }

    return this.formatRequestRecord(updated, true);
  }

  /**
   * Cancel an eligible Change Request (DRAFT, PENDING, or CORRECTION_REQUESTED)
   */
  public static async cancelRequest(tenantId: string, employeeId: string, userId: string, requestId: string, reason?: string): Promise<any> {
    const db: any = rawPrisma || sharedPrisma || getTenantDb();

    const existing = await db.employeeChangeRequest.findFirst({
      where: {
        id: requestId,
        tenantId,
        employeeId,
      },
    });

    if (!existing) {
      throw new Error("Change request not found or not authorized to cancel.");
    }

    const cancelableStatuses = ["DRAFT", "PENDING", "CORRECTION_REQUESTED"];
    if (!cancelableStatuses.includes(existing.status)) {
      throw new Error(`Cannot cancel a request that is already ${existing.status}.`);
    }

    const updated = await db.employeeChangeRequest.update({
      where: { id: requestId },
      data: {
        status: "CANCELLED",
        reviewComments: reason ? `Cancelled by employee: ${reason}` : "Cancelled by employee",
      },
    });

    // Withdraw from workflow engine if linked
    try {
      const approvalReq = await db.approvalRequest.findFirst({
        where: {
          tenantId,
          entityType: "EmployeeChangeRequest",
          entityId: requestId,
          status: "PENDING",
        },
      });
      if (approvalReq) {
        await WorkflowService.withdrawRequest({
          tenantId,
          requestId: approvalReq.id,
          actorId: userId,
          comment: reason || "Cancelled by employee",
        });
      }
    } catch (wfErr) {
      console.warn("[EmployeeChangeRequestService] Workflow cancel notice:", wfErr);
    }

    await AuditService.logMutation({
      tenantId,
      actorId: userId,
      action: "PROFILE_CHANGE_REQUEST_CANCEL",
      entityType: "EmployeeChangeRequest",
      entityId: requestId,
      newState: { status: "CANCELLED" },
    });

    return this.formatRequestRecord(updated, true);
  }

  /**
   * List requests submitted by an employee with status/category filters.
   */
  public static async listEmployeeRequests(
    tenantId: string,
    employeeId: string,
    options: {
      status?: string;
      category?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{ items: any[]; total: number; page: number; pageSize: number }> {
    const db: any = rawPrisma || sharedPrisma || getTenantDb();
    const page = Math.max(1, options.page || 1);
    const pageSize = Math.min(100, Math.max(1, options.limit || 20));
    const skip = (page - 1) * pageSize;

    const where: any = {
      tenantId,
      employeeId,
    };

    if (options.status && options.status !== "ALL") {
      where.status = options.status.toUpperCase();
    }
    if (options.category && options.category !== "ALL") {
      where.fieldCategory = options.category.toLowerCase();
    }

    const [total, list] = await Promise.all([
      db.employeeChangeRequest.count({ where }),
      db.employeeChangeRequest.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
    ]);

    // Format and return records with sensitive data masking
    const formatted = list.map((item: any) => this.formatRequestRecord(item, false));
    return { items: formatted, total, page, pageSize };
  }

  /**
   * Fetch single request details including diff and proof media metadata.
   */
  public static async getRequestDetails(
    tenantId: string,
    requestId: string,
    requesterContext: { employeeId?: string; isHrAdmin?: boolean; canViewSensitive?: boolean }
  ): Promise<any> {
    const db: any = rawPrisma || sharedPrisma || getTenantDb();

    const request = await db.employeeChangeRequest.findFirst({
      where: { id: requestId, tenantId },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
            manager: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
    });

    if (!request) {
      throw new Error("Change request not found.");
    }

    // Access control: must be owner, reporting manager, or HR
    const isOwner = Boolean(requesterContext.employeeId && requesterContext.employeeId === request.employeeId);
    if (!isOwner && !requesterContext.isHrAdmin) {
      // Check if caller is reporting manager
      const isManager = Boolean(requesterContext.employeeId && request.employee?.manager?.id === requesterContext.employeeId);
      if (!isManager) {
        throw new Error("You are not authorized to view this request.");
      }
    }

    // Resolve proof media file if present
    let proofMedia: any = null;
    if (request.proofMediaId) {
      proofMedia = await db.mediaFile.findUnique({
        where: { id: request.proofMediaId },
        select: {
          id: true,
          fileName: true,
          fileSize: true,
          mimeType: true,
          url: true,
        },
      });
    }

    // Resolve approval actions timeline
    const approvalRequest = await db.approvalRequest.findFirst({
      where: {
        tenantId,
        entityType: "EmployeeChangeRequest",
        entityId: request.id,
      },
      include: {
        actions: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    const formatted = this.formatRequestRecord(request, Boolean(requesterContext.canViewSensitive));
    return {
      ...formatted,
      employee: request.employee,
      proofMedia,
      approvalTimeline: approvalRequest?.actions || [],
      currentStep: approvalRequest?.currentStep || 1,
    };
  }

  /**
   * Central HR Review Queue: list tenant-wide requests with filters.
   */
  public static async listHrRequests(
    tenantId: string,
    options: {
      status?: string;
      category?: string;
      departmentId?: string;
      search?: string;
      page?: number;
      limit?: number;
      canViewSensitive?: boolean;
    } = {}
  ): Promise<{ items: any[]; total: number; page: number; pageSize: number }> {
    const db: any = rawPrisma || sharedPrisma || getTenantDb();
    const page = Math.max(1, options.page || 1);
    const pageSize = Math.min(100, Math.max(1, options.limit || 20));
    const skip = (page - 1) * pageSize;

    const where: any = { tenantId };

    if (options.status && options.status !== "ALL") {
      where.status = options.status.toUpperCase();
    }
    if (options.category && options.category !== "ALL") {
      where.fieldCategory = options.category.toLowerCase();
    }
    if (options.departmentId && options.departmentId !== "ALL") {
      where.employee = { ...where.employee, departmentId: options.departmentId };
    }
    if (options.search) {
      const q = options.search.trim();
      where.employee = {
        ...where.employee,
        OR: [
          { firstName: { contains: q, mode: "insensitive" } },
          { lastName: { contains: q, mode: "insensitive" } },
          { employeeCode: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      };
    }

    const [total, list] = await Promise.all([
      db.employeeChangeRequest.count({ where }),
      db.employeeChangeRequest.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              email: true,
              department: { select: { id: true, name: true } },
              designation: { select: { id: true, name: true } },
              branch: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
    ]);

    const formatted = list.map((item: any) => ({
      ...this.formatRequestRecord(item, options.canViewSensitive),
      employee: item.employee,
    }));

    return { items: formatted, total, page, pageSize };
  }

  /**
   * HR Summary Metrics for Profile Change Requests.
   */
  public static async getHrSummary(tenantId: string): Promise<any> {
    const db: any = rawPrisma || sharedPrisma || getTenantDb();

    const counts = await db.employeeChangeRequest.groupBy({
      by: ["status"],
      where: { tenantId },
      _count: { id: true },
    });

    const summary: Record<string, number> = {
      total: 0,
      pending: 0,
      correctionRequested: 0,
      approved: 0,
      rejected: 0,
      draft: 0,
      cancelled: 0,
    };

    for (const c of counts) {
      summary.total += c._count.id;
      const st = c.status.toUpperCase();
      if (st === "PENDING" || st === "SUBMITTED") summary.pending += c._count.id;
      else if (st === "CORRECTION_REQUESTED") summary.correctionRequested += c._count.id;
      else if (st === "APPROVED") summary.approved += c._count.id;
      else if (st === "REJECTED") summary.rejected += c._count.id;
      else if (st === "DRAFT") summary.draft += c._count.id;
      else if (st === "CANCELLED") summary.cancelled += c._count.id;
    }

    return summary;
  }

  /**
   * Review Action: Approve, Reject, or Request Correction.
   * Handles Segregation of Duties, Concurrency Conflict Detection,
   * Atomic Prisma Transaction, and Authoritative Employee Record Update.
   */
  public static async processReviewDecision(input: ReviewChangeRequestInput): Promise<any> {
    const db: any = input.tx || rawPrisma || sharedPrisma || getTenantDb();

    // 1. Fetch request with relations
    const changeReq = await db.employeeChangeRequest.findUnique({
      where: { id: input.requestId },
      include: {
        employee: {
          select: {
            id: true,
            tenantId: true,
            userId: true,
            firstName: true,
            lastName: true,
            email: true,
            managerId: true,
          },
        },
      },
    });

    if (!changeReq || changeReq.tenantId !== input.tenantId) {
      const err: any = new Error("Change request not found.");
      err.statusCode = 404;
      throw err;
    }

    // 2. Segregation of Duties: Approver cannot approve their own change request
    if (
      (input.reviewerEmployeeId && input.reviewerEmployeeId === changeReq.employeeId) ||
      (changeReq.employee?.userId && input.reviewerUserId === changeReq.employee.userId)
    ) {
      const err: any = new Error("Segregation of duties violation: You cannot approve or review your own change request.");
      err.statusCode = 403;
      err.code = "SELF_APPROVAL_FORBIDDEN";
      throw err;
    }

    // 3. Authorization: Must be reporting manager or HR Admin
    const isReportingManager = Boolean(
      input.reviewerEmployeeId && changeReq.employee?.managerId === input.reviewerEmployeeId
    );

    if (!isReportingManager && !input.isHrAdmin) {
      const err: any = new Error("You are not authorized to review this change request.");
      err.statusCode = 403;
      err.code = "REVIEW_FORBIDDEN";
      throw err;
    }

    // 4. Early Status Check (re-enforced atomically inside transaction via updateMany)
    if (changeReq.status !== "PENDING" && changeReq.status !== "SUBMITTED") {
      const err: any = new Error(`Cannot review request in '${changeReq.status}' status. Only PENDING requests can be reviewed.`);
      err.statusCode = 409;
      err.code = "ALREADY_PROCESSED";
      throw err;
    }

    const { action, reviewComments } = input;
    const allowSensitiveView = Boolean(input.canViewSensitive);

    // Validate mandatory comments on Rejection or Correction Request
    if ((action === "reject" || action === "request_correction") && !reviewComments?.trim()) {
      const err: any = new Error(`A clear reason or comment is required when ${action === "reject" ? "rejecting" : "requesting correction on"} a change request.`);
      err.statusCode = 400;
      throw err;
    }

    // ─── ACTION A: REQUEST CORRECTION ───────────────────────────────────────
    if (action === "request_correction") {
      const runCorrectionTx = async (tx: any) => {
        const claimed = await tx.employeeChangeRequest.updateMany({
          where: {
            id: changeReq.id,
            tenantId: input.tenantId,
            status: { in: ["PENDING", "SUBMITTED"] },
          },
          data: {
            status: "CORRECTION_REQUESTED",
            reviewedBy: input.reviewerEmployeeId || input.reviewerUserId,
            reviewedAt: new Date(),
            reviewComments: reviewComments?.trim(),
          },
        });
        if (!claimed || Number(claimed.count || 0) === 0) {
          const err: any = new Error("Change request was already reviewed by another approver.");
          err.statusCode = 409;
          err.code = "ALREADY_PROCESSED";
          throw err;
        }
        const updated =
          (typeof tx.employeeChangeRequest.findUnique === "function"
            ? await tx.employeeChangeRequest.findUnique({ where: { id: changeReq.id } })
            : null) || {
            ...changeReq,
            status: "CORRECTION_REQUESTED",
            reviewedBy: input.reviewerEmployeeId || input.reviewerUserId,
            reviewedAt: new Date(),
            reviewComments: reviewComments?.trim(),
          };

        await AuditService.logMutation(
          {
            tenantId: input.tenantId,
            actorId: input.reviewerUserId,
            action: "PROFILE_CHANGE_REQUEST_CORRECTION_REQUESTED",
            entityType: "EmployeeChangeRequest",
            entityId: changeReq.id,
            newState: { status: "CORRECTION_REQUESTED", comments: reviewComments },
          },
          tx
        );

        return updated;
      };

      const updated = input.tx ? await runCorrectionTx(input.tx) : await db.$transaction(runCorrectionTx);

      // Notify employee
      if (!input.suppressNotifications && changeReq.employee?.userId) {
        await NotificationService.createNotification({
          tenantId: input.tenantId,
          userId: changeReq.employee.userId,
          title: "Profile Change Request — Correction Required",
          message: `Your change request for ${changeReq.fieldCategory} was sent back for correction: "${reviewComments?.trim()}"`,
          type: "PROFILE_CHANGE_REQUEST",
          actionUrl: `/me/profile/change-requests`,
          metadata: {
            changeRequestId: changeReq.id,
            category: changeReq.fieldCategory,
            action: "CORRECTION_REQUESTED",
          },
        });
      }

      return {
        success: true,
        message: "Change request returned to employee for correction.",
        data: this.formatRequestRecord(updated, allowSensitiveView),
      };
    }

    // ─── ACTION B: REJECT ───────────────────────────────────────────────────
    if (action === "reject") {
      const runRejectTx = async (tx: any) => {
        const claimed = await tx.employeeChangeRequest.updateMany({
          where: {
            id: changeReq.id,
            tenantId: input.tenantId,
            status: { in: ["PENDING", "SUBMITTED"] },
          },
          data: {
            status: "REJECTED",
            reviewedBy: input.reviewerEmployeeId || input.reviewerUserId,
            reviewedAt: new Date(),
            reviewComments: reviewComments?.trim(),
          },
        });
        if (!claimed || Number(claimed.count || 0) === 0) {
          const err: any = new Error("Change request was already reviewed by another approver.");
          err.statusCode = 409;
          err.code = "ALREADY_PROCESSED";
          throw err;
        }
        const updated =
          (typeof tx.employeeChangeRequest.findUnique === "function"
            ? await tx.employeeChangeRequest.findUnique({ where: { id: changeReq.id } })
            : null) || {
            ...changeReq,
            status: "REJECTED",
            reviewedBy: input.reviewerEmployeeId || input.reviewerUserId,
            reviewedAt: new Date(),
            reviewComments: reviewComments?.trim(),
          };

        await AuditService.logMutation(
          {
            tenantId: input.tenantId,
            actorId: input.reviewerUserId,
            action: "PROFILE_CHANGE_REQUEST_REJECTED",
            entityType: "EmployeeChangeRequest",
            entityId: changeReq.id,
            newState: { status: "REJECTED", comments: reviewComments },
          },
          tx
        );

        return updated;
      };

      const updated = input.tx ? await runRejectTx(input.tx) : await db.$transaction(runRejectTx);

      // Advance/reject linked workflow outside inner tx
      try {
        const approvalReq = await db.approvalRequest?.findFirst?.({
          where: {
            tenantId: input.tenantId,
            entityType: "EmployeeChangeRequest",
            entityId: changeReq.id,
            status: "PENDING",
          },
        });
        if (approvalReq) {
          await WorkflowService.rejectStep({
            tenantId: input.tenantId,
            requestId: approvalReq.id,
            actorId: input.reviewerUserId,
            actorRoles: input.isHrAdmin ? ["hr_admin"] : undefined,
            comment: reviewComments || "Rejected",
          });
        }
      } catch (wfErr) {
        console.warn("[EmployeeChangeRequestService] Workflow reject notice:", wfErr);
      }

      // Notify employee
      if (!input.suppressNotifications && changeReq.employee?.userId) {
        await NotificationService.createNotification({
          tenantId: input.tenantId,
          userId: changeReq.employee.userId,
          title: "Profile Change Request Rejected",
          message: `Your change request for ${changeReq.fieldCategory} was rejected: "${reviewComments?.trim()}"`,
          type: "PROFILE_CHANGE_REQUEST",
          actionUrl: `/me/profile/change-requests`,
          metadata: {
            changeRequestId: changeReq.id,
            category: changeReq.fieldCategory,
            action: "REJECTED",
          },
        });
      }

      return {
        success: true,
        message: "Change request rejected.",
        data: this.formatRequestRecord(updated, allowSensitiveView),
      };
    }

    // ─── ACTION C: APPROVE (MULTI-STEP WORKFLOW CHECK + ATOMIC PROFILE UPDATE) ───
    if (action === "approve") {
      // Parse changes from newValueJson
      let proposedChanges: Record<string, any> = {};
      try {
        const parsed = JSON.parse(changeReq.newValueJson);
        proposedChanges = parsed.changes || parsed;
      } catch {
        proposedChanges = { [changeReq.fieldKey]: changeReq.newValueJson };
      }

      // Filter proposed changes against strict category allowlists & align casing/normalization
      const category = this.normalizeCategory(changeReq.fieldCategory);
      const allowedKeys = new Set(ALLOWED_FIELDS_BY_CATEGORY[category]);
      const safeUpdateData: Record<string, any> = {};

      for (const [key, val] of Object.entries(proposedChanges)) {
        if (allowedKeys.has(key) && !PROTECTED_SYSTEM_FIELDS.has(key)) {
          if (key === "dateOfBirth" && val) {
            safeUpdateData[key] = new Date(val);
          } else if (key === "pan" || key === "bankIfsc") {
            // P4-HR07-004: Align uppercase PAN/IFSC across plaintext and encrypted/blind-index columns
            safeUpdateData[key] = val ? String(val).toUpperCase().trim() : null;
          } else if (key === "phone" || key === "emergencyContactPhone") {
            safeUpdateData[key] = normalizePhoneE164(val) || (val ? String(val).trim() : null);
          } else {
            safeUpdateData[key] = val;
          }
        }
      }

      if (Object.keys(safeUpdateData).length === 0) {
        const err: any = new Error("No allowed profile fields detected in change request to apply.");
        err.statusCode = 400;
        throw err;
      }

      // P4-HR07-004: Check linked ApprovalRequest BEFORE mutating Employee so multi-step workflows
      // advance cleanly without prematurely overwriting Employee or marking EmployeeChangeRequest APPROVED!
      let linkedApprovalReq: any = null;
      try {
        linkedApprovalReq = await db.approvalRequest?.findFirst?.({
          where: {
            tenantId: input.tenantId,
            entityType: "EmployeeChangeRequest",
            entityId: changeReq.id,
            status: "PENDING",
          },
          include: { workflow: { include: { steps: { orderBy: { stepOrder: "asc" } } } } },
        });
      } catch {
        linkedApprovalReq = null;
      }

      if (linkedApprovalReq) {
        const totalSteps = Array.isArray(linkedApprovalReq.workflow?.steps)
          ? linkedApprovalReq.workflow.steps.length
          : 1;
        const isMultiStepIntermediate = totalSteps > 1 && Number(linkedApprovalReq.currentStep || 1) < totalSteps;

        const wfResult = await WorkflowService.approveStep({
          tenantId: input.tenantId,
          requestId: linkedApprovalReq.id,
          actorId: input.reviewerUserId,
          actorRoles: input.isHrAdmin ? ["hr_admin"] : undefined,
          comment: reviewComments || "Approved",
        });

        // If workflow is still PENDING (advanced to next step), do NOT prematurely mark APPROVED or mutate Employee!
        if (isMultiStepIntermediate || String(wfResult?.status || "").toUpperCase() === "PENDING") {
          const stepUpdated = await db.employeeChangeRequest.update({
            where: { id: changeReq.id },
            data: {
              reviewComments: reviewComments || `Step ${linkedApprovalReq.currentStep} approved; awaiting next approver.`,
            },
          });

          return {
            success: true,
            pendingNextStep: true,
            currentStep: wfResult?.currentStep ?? (Number(linkedApprovalReq.currentStep || 1) + 1),
            message: "Approval step recorded. Change request remains pending for the next workflow approver.",
            data: this.formatRequestRecord(stepUpdated, allowSensitiveView),
          };
        }
      }

      // Execute atomic transaction:
      // 1. Atomically claim PENDING/SUBMITTED -> APPROVED (blocks concurrent double-approval race)
      // 2. Apply updates to authoritative Employee record (uppercase PAN/IFSC + E.164 phone + PII dual-write)
      // 3. Synchronize Profile (fullName / phone)
      // 4. Record Audit Log and Outbox Event
      const runTransactionLogic = async (tx: any) => {
        const claimed = await tx.employeeChangeRequest.updateMany({
          where: {
            id: changeReq.id,
            tenantId: input.tenantId,
            status: { in: ["PENDING", "SUBMITTED"] },
          },
          data: {
            status: "APPROVED",
            reviewedBy: input.reviewerEmployeeId || input.reviewerUserId,
            reviewedAt: new Date(),
            reviewComments: reviewComments || "Approved by HR/Manager",
          },
        });

        if (!claimed || Number(claimed.count || 0) === 0) {
          const err: any = new Error("Change request was already reviewed by another approver.");
          err.statusCode = 409;
          err.code = "ALREADY_PROCESSED";
          throw err;
        }

        const currentEmp = await tx.employee.findUnique({
          where: { id: changeReq.employeeId },
        });

        if (!currentEmp) {
          const err: any = new Error("Target employee record no longer exists.");
          err.statusCode = 404;
          throw err;
        }

        let oldSnapshot: Record<string, any> = {};
        try {
          if (changeReq.oldValueJson) {
            oldSnapshot = JSON.parse(changeReq.oldValueJson);
          }
        } catch {}

        // Apply authoritative update to Employee table (including FIX-017 PII dual-write)
        const updatedEmployee = await tx.employee.update({
          where: { id: changeReq.employeeId },
          data: {
            ...safeUpdateData,
            ...buildEmployeePiiDualWriteData(input.tenantId, safeUpdateData),
          },
        });

        // P4-HR07-004: Sync User Profile when firstName, lastName, or phone changes
        if (
          currentEmp.userId &&
          (safeUpdateData.firstName !== undefined ||
            safeUpdateData.lastName !== undefined ||
            safeUpdateData.phone !== undefined) &&
          typeof tx.profile?.upsert === "function"
        ) {
          const nextFirst = safeUpdateData.firstName ?? currentEmp.firstName ?? "";
          const nextLast = safeUpdateData.lastName ?? currentEmp.lastName ?? "";
          const profileUpdate: Record<string, any> = {};
          if (safeUpdateData.firstName !== undefined || safeUpdateData.lastName !== undefined) {
            profileUpdate.fullName = `${nextFirst} ${nextLast}`.trim();
          }
          if (safeUpdateData.phone !== undefined) {
            profileUpdate.phone = safeUpdateData.phone;
          }
          if (Object.keys(profileUpdate).length > 0) {
            await tx.profile
              .upsert({
                where: { userId: currentEmp.userId },
                create: {
                  userId: currentEmp.userId,
                  tenantId: input.tenantId,
                  email: currentEmp.email,
                  fullName: `${nextFirst} ${nextLast}`.trim(),
                  ...profileUpdate,
                },
                update: profileUpdate,
              })
              .catch(() => {});
          }
        }

        const approvedReq =
          (typeof tx.employeeChangeRequest.findUnique === "function"
            ? await tx.employeeChangeRequest.findUnique({ where: { id: changeReq.id } })
            : null) || {
            ...changeReq,
            status: "APPROVED",
            reviewedBy: input.reviewerEmployeeId || input.reviewerUserId,
            reviewedAt: new Date(),
            reviewComments: reviewComments || "Approved by HR/Manager",
          };

        // Record Audit Mutation
        await AuditService.logMutation(
          {
            tenantId: input.tenantId,
            actorId: input.reviewerUserId,
            action: "PROFILE_CHANGE_REQUEST_APPROVED",
            entityType: "EmployeeChangeRequest",
            entityId: changeReq.id,
            oldState: this.maskSensitiveObject(oldSnapshot, false),
            newState: {
              status: "APPROVED",
              updatedFields: Object.keys(safeUpdateData),
            },
          },
          tx
        );

        // Queue Outbox Event
        await OutboxService.createOutboxEvent(
          {
            tenantId: input.tenantId,
            eventType: "profile.change_approved",
            entityType: "EmployeeChangeRequest",
            entityId: changeReq.id,
            actorId: input.reviewerUserId,
            payload: {
              employeeId: changeReq.employeeId,
              category: changeReq.fieldCategory,
              updatedFields: Object.keys(safeUpdateData),
              status: "APPROVED",
            },
          },
          tx
        );

        return { approvedReq, updatedEmployee };
      };

      const result = input.tx
        ? await runTransactionLogic(input.tx)
        : await db.$transaction(runTransactionLogic);

      // Dispatch confirmation notification to employee
      if (!input.suppressNotifications && changeReq.employee?.userId) {
        await NotificationService.createNotification({
          tenantId: input.tenantId,
          userId: changeReq.employee.userId,
          title: "Profile Change Request Approved",
          message: `Your profile change request for ${changeReq.fieldCategory.replace("_", " ")} has been approved and your profile has been updated.`,
          type: "PROFILE_CHANGE_REQUEST",
          actionUrl: `/me/profile`,
          metadata: {
            changeRequestId: changeReq.id,
            category: changeReq.fieldCategory,
            action: "APPROVED",
          },
        });
      }

      return {
        success: true,
        message: "Change request approved and official profile record updated successfully.",
        data: this.formatRequestRecord(result.approvedReq, allowSensitiveView),
      };
    }

    const err: any = new Error(`Invalid action: '${action}'. Allowed: approve, reject, request_correction.`);
    err.statusCode = 400;
    throw err;
  }

  /**
   * Helper to format a database record into clean client response with parsed diffs and masked values.
   */
  private static formatRequestRecord(record: any, canViewSensitive = false): any {
    let oldValues: Record<string, any> = {};
    let newValues: Record<string, any> = {};
    let reason: string | null = null;

    try {
      if (record.oldValueJson) {
        const parsed = JSON.parse(record.oldValueJson);
        oldValues = typeof parsed === "object" ? parsed : { [record.fieldKey]: parsed };
      }
    } catch {}

    try {
      if (record.newValueJson) {
        const parsed = JSON.parse(record.newValueJson);
        if (parsed.changes) {
          newValues = parsed.changes;
          reason = parsed.reason || null;
        } else {
          newValues = typeof parsed === "object" ? parsed : { [record.fieldKey]: parsed };
        }
      }
    } catch {
      newValues = { [record.fieldKey]: record.newValueJson };
    }

    return {
      id: record.id,
      tenantId: record.tenantId,
      employeeId: record.employeeId,
      fieldCategory: record.fieldCategory,
      fieldKey: record.fieldKey,
      status: record.status,
      reason,
      oldValues: this.maskSensitiveObject(oldValues, canViewSensitive),
      newValues: this.maskSensitiveObject(newValues, canViewSensitive),
      proofMediaId: record.proofMediaId,
      reviewedBy: record.reviewedBy,
      reviewedAt: record.reviewedAt,
      reviewComments: record.reviewComments,
      createdAt: record.createdAt,
    };
  }
}
