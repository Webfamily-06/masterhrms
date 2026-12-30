"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LifecycleService = void 0;
const tenant_context_1 = require("../context/tenant-context");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const audit_service_1 = require("./audit.service");
const outbox_service_1 = require("./outbox.service");
const notification_service_1 = require("./notification.service");
const leave_service_1 = require("./leave.service");
const supergroups_service_1 = require("./supergroups.service");
const alumni_lms_service_1 = require("./alumni-lms.service");
const EMPLOYEE_CORE_SELECT = {
    id: true,
    tenantId: true,
    employeeCode: true,
    email: true,
    firstName: true,
    lastName: true,
    salary: true,
    branchId: true,
    departmentId: true,
    managerId: true,
    position: true,
    status: true,
    designationId: true,
    userId: true,
    joinedAt: true,
    department: { select: { id: true, name: true } },
    designation: { select: { id: true, name: true } },
};
class LifecycleService {
    /**
     * 1. APPEND-ONLY IMMUTABLE EVENT STORE (P6-BR-019)
     */
    static async recordEvent(payload) {
        const db = (0, tenant_context_1.getTenantDb)();
        const effectiveDate = new Date(payload.effectiveDate);
        const event = await db.employeeEvent.create({
            data: {
                tenantId: payload.tenantId,
                employeeId: payload.employeeId,
                eventType: payload.eventType,
                effectiveDate,
                previousState: payload.previousState || undefined,
                newState: payload.newState || undefined,
                changedFields: payload.changedFields || [],
                actorId: payload.actorId || null,
                source: payload.source || "system",
                reason: payload.reason || null,
                referenceId: payload.referenceId || null,
                auditMetadata: payload.auditMetadata || undefined,
            },
        });
        // Write audit log & outbox event
        await audit_service_1.AuditService.log({
            tenantId: payload.tenantId,
            actorId: payload.actorId || "system",
            action: `LIFECYCLE_${payload.eventType}`,
            entityType: "Employee",
            entityId: payload.employeeId,
            metadata: {
                eventId: event.id,
                eventType: payload.eventType,
                effectiveDate: effectiveDate.toISOString(),
                referenceId: payload.referenceId,
            },
        });
        await outbox_service_1.OutboxService.publish({
            tenantId: payload.tenantId,
            eventType: "employee.lifecycle_event",
            entityId: payload.employeeId,
            entityType: "Employee",
            actorId: payload.actorId || "system",
            payload: {
                eventId: event.id,
                employeeId: payload.employeeId,
                eventType: payload.eventType,
                effectiveDate: effectiveDate.toISOString(),
            },
        });
        return event;
    }
    /**
     * 2. EMPLOYEE TIMELINE QUERY
     */
    static async getTimeline(tenantId, employeeId, limit = 50) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.employeeEvent.findMany({
            where: { tenantId, employeeId },
            orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
            take: limit,
        });
    }
    /**
     * 3. PROBATION & CONFIRMATION (P6-BR-001, P6-BR-002, P6-BR-003)
     */
    static async extendProbation(tenantId, actorId, probationId, extensionDays, remarks) {
        const db = (0, tenant_context_1.getTenantDb)();
        if (extensionDays <= 0 || extensionDays > 90) {
            throw new Error("Probation extension must be between 1 and 90 calendar days.");
        }
        const probation = await db.probationRecord.findFirst({
            where: { id: probationId, tenantId },
            include: { employee: { select: EMPLOYEE_CORE_SELECT } },
        });
        if (!probation) {
            throw new Error("Probation record not found.");
        }
        if (probation.status === "confirmed") {
            throw new Error("Cannot extend probation for an already confirmed employee.");
        }
        const totalDays = probation.probationPeriodDays + extensionDays;
        if (totalDays > 180) {
            throw new Error(`Total cumulative probation cannot exceed 180 days (currently ${totalDays} days).`);
        }
        const newEndDate = new Date(probation.endDate);
        newEndDate.setDate(newEndDate.getDate() + extensionDays);
        const updated = await db.probationRecord.update({
            where: { id: probationId },
            data: {
                endDate: newEndDate,
                extendedUntil: newEndDate,
                probationPeriodDays: totalDays,
                status: "extended",
                remarks: remarks ? `${probation.remarks || ""}\r\n[Extended ${extensionDays}d]: ${remarks}`.trim() : probation.remarks,
            },
        });
        await this.recordEvent({
            tenantId,
            employeeId: probation.employeeId,
            eventType: "PROBATION_EXTENDED",
            effectiveDate: new Date(),
            previousState: { endDate: probation.endDate, periodDays: probation.probationPeriodDays },
            newState: { endDate: newEndDate, periodDays: totalDays },
            changedFields: ["endDate", "probationPeriodDays", "status"],
            actorId,
            source: "hr_admin",
            reason: remarks,
            referenceId: probation.id,
        });
        return updated;
    }
    static async confirmProbation(tenantId, actorId, probationId, performanceRating, remarks) {
        const db = (0, tenant_context_1.getTenantDb)();
        const probation = await db.probationRecord.findFirst({
            where: { id: probationId, tenantId },
            include: { employee: { select: EMPLOYEE_CORE_SELECT } },
        });
        if (!probation) {
            throw new Error("Probation record not found.");
        }
        if (probation.status === "confirmed") {
            throw new Error("Employee is already confirmed.");
        }
        const confirmedAt = new Date();
        const updated = await db.probationRecord.update({
            where: { id: probationId },
            data: {
                status: "confirmed",
                performanceRating: performanceRating || probation.performanceRating,
                remarks: remarks || probation.remarks,
                confirmedAt,
            },
        });
        await this.recordEvent({
            tenantId,
            employeeId: probation.employeeId,
            eventType: "CONFIRMED",
            effectiveDate: confirmedAt,
            previousState: { status: probation.status },
            newState: { status: "confirmed", confirmedAt },
            changedFields: ["status", "confirmedAt", "performanceRating"],
            actorId,
            source: "hr_admin",
            reason: remarks || "Probation successfully completed and confirmed.",
            referenceId: probation.id,
        });
        if (probation.employee.userId) {
            await notification_service_1.NotificationService.createNotification({
                tenantId,
                userId: probation.employee.userId,
                type: "EMPLOYMENT_CONFIRMED",
                title: "Employment Confirmed",
                message: `Congratulations! Your probation period has been successfully confirmed.`,
            });
        }
        return updated;
    }
    /**
     * 4. PROMOTIONS & SALARY LINKAGE (P6-BR-004, P6-BR-005)
     */
    static async executePromotion(tenantId, actorId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const effectiveDate = new Date(params.effectiveDate);
        const employee = await db.employee.findFirst({
            where: { id: params.employeeId, tenantId },
            select: EMPLOYEE_CORE_SELECT,
        });
        if (!employee) {
            throw new Error("Employee not found.");
        }
        const previousDesignation = employee.designation?.name || employee.position || "N/A";
        const previousDepartment = employee.department?.name || "N/A";
        const previousSalary = employee.salary ? Number(employee.salary) : null;
        // 1. Create Promotion Record
        const promotion = await db.promotionRecord.create({
            data: {
                tenantId,
                employeeId: employee.id,
                promotionDate: effectiveDate,
                previousDesignation,
                newDesignation: params.newDesignation,
                previousDepartment,
                newDepartment: params.newDepartment || previousDepartment,
                previousSalary,
                newSalary: params.newSalary || previousSalary,
                promotionType: params.promotionType || "promotion",
                remarks: params.remarks || null,
            },
        });
        const isEffectiveNow = effectiveDate <= new Date();
        // Versioned EmployeeSalaryAssignment (TASK-P2-02, GAP-VAL-020, GAP-DB-API-005)
        if (params.newSalary && params.newSalary > 0) {
            if (isEffectiveNow) {
                try {
                    const prior = await db.employeeSalaryAssignment.findFirst({
                        where: { tenantId, employeeId: employee.id, isCurrent: true },
                        orderBy: { effectiveFrom: "desc" },
                    });
                    if (prior) {
                        const dayBefore = new Date(effectiveDate);
                        dayBefore.setDate(dayBefore.getDate() - 1);
                        await db.employeeSalaryAssignment.update({
                            where: { id: prior.id },
                            data: { isCurrent: false, effectiveTo: dayBefore },
                        });
                    }
                }
                catch (e) {
                    console.warn("[Lifecycle] prior salary assignment non-fatal lookup:", e?.message);
                }
                try {
                    await db.employeeSalaryAssignment.create({
                        data: {
                            tenantId,
                            employeeId: employee.id,
                            ctcAnnual: params.newSalary * 12,
                            ctcMonthly: params.newSalary,
                            effectiveFrom: effectiveDate,
                            isCurrent: true,
                            remarks: `Promotion: ${params.newDesignation} (${params.remarks || ""})`,
                        },
                    });
                }
                catch (e) {
                    console.warn("[Lifecycle] salary assignment create non-fatal:", e?.message);
                }
            }
            else {
                try {
                    await db.employeeSalaryAssignment.create({
                        data: {
                            tenantId,
                            employeeId: employee.id,
                            ctcAnnual: params.newSalary * 12,
                            ctcMonthly: params.newSalary,
                            effectiveFrom: effectiveDate,
                            isCurrent: false,
                            remarks: `Scheduled Promotion: ${params.newDesignation} (${params.remarks || ""})`,
                        },
                    });
                }
                catch (e) {
                    console.warn("[Lifecycle] future salary assignment create non-fatal:", e?.message);
                }
            }
        }
        // 2. Update Employee Profile (only mutate Employee.salary if isEffectiveNow)
        const updateData = {
            position: params.newDesignation,
        };
        if (params.newDesignationId)
            updateData.designationId = params.newDesignationId;
        if (params.newDepartmentId)
            updateData.departmentId = params.newDepartmentId;
        if (isEffectiveNow && params.newSalary && params.newSalary > 0) {
            updateData.salary = params.newSalary;
        }
        await db.employee.update({
            where: { id: employee.id },
            data: updateData,
            select: { id: true },
        });
        // 3. Record Event
        await this.recordEvent({
            tenantId,
            employeeId: employee.id,
            eventType: "PROMOTED",
            effectiveDate,
            previousState: {
                designation: previousDesignation,
                department: previousDepartment,
                salary: previousSalary,
            },
            newState: {
                designation: params.newDesignation,
                department: params.newDepartment || previousDepartment,
                salary: params.newSalary || previousSalary,
            },
            changedFields: ["position", "designationId", ...(params.newDepartmentId ? ["departmentId"] : []), ...(params.newSalary ? ["salary"] : [])],
            actorId,
            source: "hr_admin",
            reason: params.remarks,
            referenceId: promotion.id,
        });
        return promotion;
    }
    /**
     * 5. TRANSFERS (P6-BR-006)
     */
    /**
     * Applies any approved future-dated salary assignments that have reached their effective date.
     */
    static async applyDueSalaryAssignments(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const now = new Date();
        try {
            const dueAssignments = await db.employeeSalaryAssignment.findMany({
                where: {
                    tenantId,
                    isCurrent: false,
                    effectiveFrom: { lte: now },
                    OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
                },
                orderBy: { effectiveFrom: "asc" },
            });
            for (const assignment of dueAssignments) {
                await db.employeeSalaryAssignment.updateMany({
                    where: {
                        tenantId,
                        employeeId: assignment.employeeId,
                        isCurrent: true,
                        id: { not: assignment.id },
                    },
                    data: { isCurrent: false },
                });
                await db.employeeSalaryAssignment.update({
                    where: { id: assignment.id },
                    data: { isCurrent: true },
                });
                await db.employee.update({
                    where: { id: assignment.employeeId },
                    data: { salary: assignment.ctcMonthly },
                    select: { id: true },
                });
            }
            return dueAssignments.length;
        }
        catch (err) {
            console.warn("[Lifecycle] applyDueSalaryAssignments fallback:", err?.message);
            return 0;
        }
    }
    /**
     * 5. TRANSFERS (TASK-P2-01, GAP-VAL-018, WF-GAP-003)
     */
    static async requestTransfer(tenantId, actorId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const effectiveDate = new Date(params.effectiveDate);
        const employee = await db.employee.findFirst({
            where: { id: params.employeeId, tenantId },
            select: EMPLOYEE_CORE_SELECT,
        });
        if (!employee)
            throw new Error("Employee not found.");
        const transfer = await db.employeeTransfer.create({
            data: {
                tenantId,
                employeeId: employee.id,
                fromBranchId: employee.branchId,
                toBranchId: params.toBranchId || null,
                fromDeptId: employee.departmentId,
                toDeptId: params.toDeptId || null,
                oldManagerId: employee.managerId,
                newManagerId: params.newManagerId || null,
                effectiveDate,
                reason: params.reason || null,
                status: "PENDING",
            },
        });
        return transfer;
    }
    static async approveTransfer(tenantId, actorId, transferId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const transfer = await db.employeeTransfer.findFirst({
            where: { id: transferId, tenantId },
            include: { employee: { select: EMPLOYEE_CORE_SELECT } },
        });
        if (!transfer)
            throw new Error("Transfer record not found.");
        if (transfer.status !== "PENDING") {
            throw new Error(`Cannot approve transfer in status ${transfer.status}`);
        }
        const now = new Date();
        const isDue = transfer.effectiveDate <= now;
        if (isDue) {
            return await this.applyTransferMutation(tenantId, actorId, transfer);
        }
        else {
            return await db.employeeTransfer.update({
                where: { id: transferId },
                data: { status: "APPROVED" },
            });
        }
    }
    static async applyDueTransfers(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const now = new Date();
        const dueTransfers = await db.employeeTransfer.findMany({
            where: {
                tenantId,
                status: "APPROVED",
                effectiveDate: { lte: now },
            },
            include: { employee: { select: EMPLOYEE_CORE_SELECT } },
        });
        const applied = [];
        for (const transfer of dueTransfers) {
            const res = await this.applyTransferMutation(tenantId, "scheduler", transfer);
            applied.push(res);
        }
        return applied;
    }
    static async applyTransferMutation(tenantId, actorId, transfer) {
        const db = (0, tenant_context_1.getTenantDb)();
        const updateData = {};
        if (transfer.toBranchId)
            updateData.branchId = transfer.toBranchId;
        if (transfer.toDeptId)
            updateData.departmentId = transfer.toDeptId;
        if (transfer.newManagerId)
            updateData.managerId = transfer.newManagerId;
        if (Object.keys(updateData).length > 0) {
            await db.employee.update({
                where: { id: transfer.employeeId },
                data: updateData,
                select: { id: true },
            });
        }
        const completed = await db.employeeTransfer.update({
            where: { id: transfer.id },
            data: { status: "COMPLETED" },
        });
        await this.recordEvent({
            tenantId,
            employeeId: transfer.employeeId,
            eventType: "TRANSFERRED",
            effectiveDate: transfer.effectiveDate,
            previousState: {
                branchId: transfer.fromBranchId,
                departmentId: transfer.fromDeptId,
                managerId: transfer.oldManagerId,
            },
            newState: {
                branchId: transfer.toBranchId || transfer.fromBranchId,
                departmentId: transfer.toDeptId || transfer.fromDeptId,
                managerId: transfer.newManagerId || transfer.oldManagerId,
            },
            changedFields: Object.keys(updateData),
            actorId,
            source: "hr_admin",
            reason: transfer.reason,
            referenceId: transfer.id,
        });
        return completed;
    }
    static async executeTransfer(tenantId, actorId, params) {
        const effectiveDate = new Date(params.effectiveDate);
        const now = new Date();
        const transfer = await this.requestTransfer(tenantId, actorId, params);
        if (effectiveDate <= now) {
            return await this.approveTransfer(tenantId, actorId, transfer.id);
        }
        else {
            return await this.approveTransfer(tenantId, actorId, transfer.id);
        }
    }
    /**
     * 6. WARNINGS & ACKNOWLEDGEMENT (P6-BR-007)
     */
    static async issueWarning(tenantId, actorId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const warningDate = new Date(params.warningDate);
        const warning = await db.disciplinaryWarning.create({
            data: {
                tenantId,
                employeeId: params.employeeId,
                warningTypeId: params.warningTypeId || null,
                subject: params.subject,
                severity: params.severity || "moderate",
                warningDate,
                description: params.description,
                warningBy: params.warningBy || null,
                letterUrl: params.letterUrl || null,
                status: "issued",
            },
        });
        await this.recordEvent({
            tenantId,
            employeeId: params.employeeId,
            eventType: "WARNING_ISSUED",
            effectiveDate: warningDate,
            newState: {
                subject: params.subject,
                severity: params.severity,
            },
            changedFields: ["disciplinary_warnings"],
            actorId,
            source: "hr_admin",
            reason: params.description,
            referenceId: warning.id,
        });
        // M-P1-18: Notify employee in-app on disciplinary warning issuance (safe try/catch)
        try {
            const emp = await db.employee.findFirst({
                where: { id: params.employeeId, tenantId },
                select: { userId: true },
            });
            if (emp?.userId) {
                await db.notification.create({
                    data: {
                        tenantId,
                        userId: emp.userId,
                        title: `Disciplinary Notice Issued: ${warning.subject}`,
                        body: `A ${warning.severity || "disciplinary"} notice ("${warning.subject}") has been issued to you. Please review and acknowledge in My Warnings.`,
                        module: "HR_LIFECYCLE",
                        channel: "IN_APP",
                        linkTo: "/me/lifecycle/warnings",
                        metadataJson: {
                            warningId: warning.id,
                            severity: warning.severity,
                            subject: warning.subject,
                        },
                    },
                });
            }
        }
        catch (notifErr) {
            console.warn("[LifecycleService.issueWarning] Notification skipped:", notifErr?.message || notifErr);
        }
        return warning;
    }
    static async acknowledgeWarning(tenantId, employeeId, warningId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const warning = await db.disciplinaryWarning.findFirst({
            where: { id: warningId, tenantId, employeeId },
        });
        if (!warning)
            throw new Error("Warning not found.");
        return await db.disciplinaryWarning.update({
            where: { id: warningId },
            data: {
                status: "acknowledged",
                acknowledgedAt: new Date(),
            },
        });
    }
    static async submitWarningResponse(tenantId, employeeId, warningId, response) {
        const db = (0, tenant_context_1.getTenantDb)();
        const warning = await db.disciplinaryWarning.findFirst({
            where: { id: warningId, tenantId, employeeId },
        });
        if (!warning)
            throw new Error("Warning not found.");
        return await db.disciplinaryWarning.update({
            where: { id: warningId },
            data: {
                employeeResponse: response,
                status: "appealed",
            },
        });
    }
    /**
     * Reviews and finalizes a disciplinary warning appeal (TASK-P2-06, GAP-VAL-022, WF-GAP-010).
     */
    static async reviewWarningAppeal(tenantId, actorId, warningId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const warning = await db.disciplinaryWarning.findFirst({
            where: { id: warningId, tenantId },
            include: { employee: { select: EMPLOYEE_CORE_SELECT } },
        });
        if (!warning)
            throw new Error("Warning record not found.");
        if (warning.status !== "appealed") {
            throw new Error(`Cannot review appeal for warning in status '${warning.status}'. Must be 'appealed'.`);
        }
        const decision = params.decision.toUpperCase();
        let newStatus = "active";
        let newSeverity = warning.severity;
        if (decision === "REVOKED") {
            newStatus = "revoked";
        }
        else if (decision === "MODIFIED") {
            newStatus = "modified";
            if (params.modifiedSeverity) {
                newSeverity = params.modifiedSeverity;
            }
        }
        else if (decision === "UPHELD") {
            newStatus = "upheld";
        }
        const updated = await db.disciplinaryWarning.update({
            where: { id: warningId },
            data: {
                status: newStatus,
                severity: newSeverity,
                resolvedAt: new Date(),
                description: params.hearingNotes
                    ? `${warning.description}\n[Appeal Decision: ${decision} by ${actorId} - ${params.hearingNotes}]`
                    : `${warning.description}\n[Appeal Decision: ${decision} by ${actorId}]`,
            },
        });
        await this.recordEvent({
            tenantId,
            employeeId: warning.employeeId,
            eventType: "WARNING_APPEAL_REVIEWED",
            effectiveDate: new Date(),
            previousState: { status: warning.status, severity: warning.severity },
            newState: { status: newStatus, severity: newSeverity, decision },
            changedFields: ["status", "severity", "resolvedAt"],
            actorId,
            source: "hr_admin",
            reason: params.hearingNotes || `Appeal ${decision}`,
            referenceId: warning.id,
        });
        return updated;
    }
    /**
     * 7. RESIGNATIONS & EXITS (P6-BR-008, P6-BR-009, P6-BR-010, P6-BR-011, P6-BR-012)
     */
    static DEFAULT_EXIT_CHECKLIST_ITEMS = [
        { department: "IT", title: "Handover laptop and peripherals" },
        { department: "IT", title: "Revoke VPN and internal email access" },
        { department: "Finance", title: "Clear outstanding travel advances & loans" },
        { department: "Finance", title: "Verify pending expense claims" },
        { department: "HR", title: "Conduct exit interview" },
        { department: "HR", title: "Generate experience & relieving letters" },
        { department: "Admin", title: "Collect physical ID card & building access badge" },
    ];
    static async seedDefaultExitChecklist(db, exitId) {
        const existingCount = await db.exitChecklistItem.count({ where: { exitId } });
        if (existingCount > 0) {
            return db.exitChecklistItem.findMany({ where: { exitId }, orderBy: { createdAt: "asc" } });
        }
        await db.exitChecklistItem.createMany({
            data: this.DEFAULT_EXIT_CHECKLIST_ITEMS.map((item) => ({
                exitId,
                department: item.department,
                title: item.title,
                isCompleted: false,
            })),
        });
        return db.exitChecklistItem.findMany({ where: { exitId }, orderBy: { createdAt: "asc" } });
    }
    static async submitResignation(tenantId, employeeId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const reason = typeof params?.reason === "string" ? params.reason.trim() : "";
        if (!reason) {
            const err = new Error("Resignation reason is required.");
            err.statusCode = 400;
            err.code = "VALIDATION_ERROR";
            throw err;
        }
        const rawResigDate = params?.resignationDate ?? new Date();
        const resignationDate = new Date(rawResigDate);
        if (Number.isNaN(resignationDate.getTime())) {
            const err = new Error("Invalid resignationDate format.");
            err.statusCode = 400;
            err.code = "VALIDATION_ERROR";
            throw err;
        }
        const noticePeriodDays = Number(params?.noticePeriodDays) > 0 ? Number(params.noticePeriodDays) : 60;
        const rawLwd = params?.requestedLastWorkingDay ?? params?.lastWorkingDay;
        const requestedLWD = rawLwd
            ? new Date(rawLwd)
            : new Date(resignationDate.getTime() + noticePeriodDays * 86400000);
        if (Number.isNaN(requestedLWD.getTime())) {
            const err = new Error("Invalid lastWorkingDay / requestedLastWorkingDay format.");
            err.statusCode = 400;
            err.code = "VALIDATION_ERROR";
            throw err;
        }
        const resigDayStart = new Date(resignationDate);
        resigDayStart.setUTCHours(0, 0, 0, 0);
        const lwdDayStart = new Date(requestedLWD);
        lwdDayStart.setUTCHours(0, 0, 0, 0);
        if (lwdDayStart < resigDayStart) {
            const err = new Error("Last working day cannot be earlier than the resignation date.");
            err.statusCode = 400;
            err.code = "VALIDATION_ERROR";
            throw err;
        }
        const exitCode = `EXIT-${Date.now().toString(36).toUpperCase()}`;
        const exit = await db.employeeExit.create({
            data: {
                tenantId,
                employeeId,
                exitCode,
                resignationDate,
                lastWorkingDay: requestedLWD,
                reason,
                description: params?.description ? String(params.description).trim() : null,
                noticePeriodLabel: params?.noticePeriodLabel ? String(params.noticePeriodLabel).trim() : `${noticePeriodDays} days`,
                documentUrl: params?.documentUrl ? String(params.documentUrl).trim() : null,
                documentName: params?.documentName ? String(params.documentName).trim() : null,
                exitType: "resignation",
                status: "serving_notice",
                noticePeriodDays,
            },
        });
        // Auto-create standard checklist items
        const checklists = await this.seedDefaultExitChecklist(db, exit.id);
        await this.recordEvent({
            tenantId,
            employeeId,
            eventType: "RESIGNED",
            effectiveDate: resignationDate,
            newState: {
                exitCode,
                lastWorkingDay: requestedLWD,
                reason,
            },
            changedFields: ["employee_exits"],
            actorId: employeeId,
            source: "self",
            reason,
            referenceId: exit.id,
        });
        return { ...exit, checklists };
    }
    static async withdrawResignation(tenantId, employeeId, exitId, reason) {
        const db = (0, tenant_context_1.getTenantDb)();
        const exit = await db.employeeExit.findFirst({
            where: { id: exitId, tenantId, employeeId },
        });
        if (!exit) {
            const err = new Error("Exit record not found.");
            err.statusCode = 404;
            throw err;
        }
        if (exit.status === "completed" || exit.status === "fnf_settled") {
            const err = new Error("Cannot withdraw a finalized exit.");
            err.statusCode = 400;
            throw err;
        }
        if (exit.status === "withdrawn") {
            return exit;
        }
        const updated = await db.employeeExit.update({
            where: { id: exit.id },
            data: { status: "withdrawn" },
        });
        await this.recordEvent({
            tenantId,
            employeeId,
            eventType: "RESIGNATION_WITHDRAWN",
            effectiveDate: new Date(),
            previousState: { status: exit.status },
            newState: { status: "withdrawn" },
            changedFields: ["status"],
            actorId: employeeId,
            source: "self",
            reason,
            referenceId: exit.id,
        });
        return updated;
    }
    /**
     * Calculates Full and Final Settlement (F&F) according to statutory and company policies (TASK-P2-03).
     * Prorated Salary + Leave Encashment + Gratuity - Notice Shortfall - Outstanding Loans.
     */
    static async calculateFnFSettlement(tenantId, employeeId, lastWorkingDay, options) {
        const db = (0, tenant_context_1.getTenantDb)();
        const lwd = new Date(lastWorkingDay);
        const employee = await db.employee.findFirst({
            where: { id: employeeId, tenantId },
            select: EMPLOYEE_CORE_SELECT,
        });
        if (!employee)
            throw new Error("Employee not found for F&F calculation.");
        const monthlySalary = Number(employee.salary || 0);
        const basicSalary = Math.round(monthlySalary * 0.5); // statutory basic pay baseline
        // 1. Prorated Monthly Salary for last working month
        const year = lwd.getFullYear();
        const month = lwd.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const daysWorkedInExitMonth = lwd.getDate();
        const proratedSalary = Math.round(((monthlySalary / daysInMonth) * daysWorkedInExitMonth) * 100) / 100;
        // 2. Leave Encashment Calculation (using authoritative LeaveType + LeaveService/LeaveLedgerEntry models)
        let earnedLeaveBalance = 0;
        try {
            const leaveTypes = await db.leaveType.findMany({
                where: { tenantId, status: "active" },
                select: { id: true, code: true, name: true, isPaid: true },
            });
            const elType = leaveTypes.find((lt) => {
                const code = String(lt.code || "").toUpperCase();
                const name = String(lt.name || "").toUpperCase();
                return (code === "EL" ||
                    code === "PL" ||
                    code.includes("EL") ||
                    name.includes("EARNED") ||
                    name.includes("PRIVILEGE"));
            }) || leaveTypes.find((lt) => Boolean(lt.isPaid));
            if (elType) {
                const computedBalance = await leave_service_1.LeaveService.getEmployeeBalance(tenantId, employeeId, elType.id, lwd.getUTCFullYear(), { tx: db });
                if (Number.isFinite(computedBalance) && computedBalance > 0) {
                    earnedLeaveBalance = computedBalance;
                }
                else {
                    const latestLedger = await db.leaveLedgerEntry.findFirst({
                        where: { tenantId, employeeId, leaveTypeId: elType.id },
                        orderBy: [{ effectiveAt: "desc" }, { createdAt: "desc" }],
                        select: { balance: true },
                    });
                    earnedLeaveBalance = Math.max(0, Number(latestLedger?.balance || 0));
                }
            }
        }
        catch (leaveErr) {
            console.warn("[LifecycleService] Leave encashment balance resolution warning:", leaveErr?.message || leaveErr);
        }
        // Statutory Encashment = EL Balance * (Basic / 30)
        const leaveEncashment = Math.round((earnedLeaveBalance * (basicSalary / 30)) * 100) / 100;
        // 3. Gratuity (Payment of Gratuity Act, 1972)
        // Formula: (15 * Last Drawn Basic * Years of Service) / 26; Eligible only if tenure >= 5 years (1825 days)
        let gratuity = 0;
        const rawJoining = employee.joinedAt || employee.joiningDate || employee.dateOfJoining;
        const joiningDate = rawJoining ? new Date(rawJoining) : lwd;
        const serviceDays = Math.max(0, (lwd.getTime() - joiningDate.getTime()) / (1000 * 60 * 60 * 24));
        const serviceYears = serviceDays / 365.25;
        if (serviceYears >= 5.0) {
            const roundedTenureYears = Math.round(serviceYears);
            const statutoryGratuity = Math.floor((15 * basicSalary * roundedTenureYears) / 26);
            gratuity = Math.min(statutoryGratuity, 2000000); // statutory ceiling ₹20,00,000
        }
        // 4. Notice Period Shortfall Recovery
        const noticeShortfallDays = options?.noticeShortfallDays || 0;
        const noticeShortfallDeduction = Math.round((noticeShortfallDays * (monthlySalary / 30)) * 100) / 100;
        // 5. Outstanding Loans / Advances Recovery
        const loanDeductions = Math.round((options?.outstandingLoans || 0) * 100) / 100;
        // Net F&F Calculation
        const grossAdditions = Math.round((proratedSalary + leaveEncashment + gratuity) * 100) / 100;
        const totalDeductions = Math.round((noticeShortfallDeduction + loanDeductions) * 100) / 100;
        const netSettlementAmount = Math.max(0, Math.round((grossAdditions - totalDeductions) * 100) / 100);
        return {
            employeeId,
            lastWorkingDay: lwd,
            serviceYears: Math.round(serviceYears * 10) / 10,
            monthlySalary,
            basicSalary,
            breakdown: {
                proratedSalary,
                daysWorkedInExitMonth,
                daysInMonth,
                leaveEncashment,
                earnedLeaveDays: earnedLeaveBalance,
                gratuity,
                isGratuityEligible: serviceYears >= 5.0,
                noticeShortfallDeduction,
                noticeShortfallDays,
                loanDeductions,
                grossAdditions,
                totalDeductions,
                netSettlementAmount,
            },
        };
    }
    static async finalizeExit(tenantId, actorId, exitId, options) {
        const db = (0, tenant_context_1.getTenantDb)();
        const exit = await db.employeeExit.findFirst({
            where: { id: exitId, tenantId },
            include: {
                employee: { select: EMPLOYEE_CORE_SELECT },
                checklists: true,
            },
        });
        if (!exit) {
            const err = new Error("Exit record not found.");
            err.statusCode = 404;
            throw err;
        }
        if (["withdrawn", "cancelled"].includes(String(exit.status || "").toLowerCase())) {
            const err = new Error("Cannot finalize a withdrawn or cancelled exit.");
            err.statusCode = 400;
            throw err;
        }
        const hasValidOverride = Boolean(options?.forceOverride && String(options?.overrideReason || "").trim().length >= 3);
        if (options?.forceOverride && !hasValidOverride) {
            const err = new Error("An overrideReason (at least 3 characters) is required when using forceOverride.");
            err.statusCode = 400;
            err.code = "OVERRIDE_REASON_REQUIRED";
            throw err;
        }
        // M-P0-29 Gate 1: Verify all exit clearance checklist items are completed
        const checklists = Array.isArray(exit.checklists) ? exit.checklists : [];
        const incompleteItems = checklists.filter((c) => !c.isCompleted);
        if ((checklists.length === 0 || incompleteItems.length > 0) && !hasValidOverride) {
            const err = new Error(checklists.length === 0
                ? "Cannot finalize exit: Exit clearance checklist has not been seeded or completed."
                : `Cannot finalize exit: ${incompleteItems.length} of ${checklists.length} exit clearance item(s) remain incomplete.`);
            err.statusCode = 409;
            err.code = "CLEARANCE_INCOMPLETE";
            throw err;
        }
        // M-P0-29 Gate 2: Verify employee has zero unreturned assigned assets (unless force-overridden with reason)
        const unreturnedAssets = await db.assetAssignment.findMany({
            where: {
                employeeId: exit.employeeId,
                returnedAt: null,
                status: { notIn: ["returned", "disposed", "cancelled"] },
            },
            select: {
                id: true,
                asset: { select: { name: true, assetTag: true } },
            },
        });
        if (unreturnedAssets.length > 0 && !hasValidOverride) {
            const assetLabels = unreturnedAssets
                .map((a) => a.asset?.assetTag || a.asset?.name || a.id)
                .slice(0, 5)
                .join(", ");
            const err = new Error(`Cannot finalize exit: ${unreturnedAssets.length} assigned asset(s) have not been returned (${assetLabels}). Return assets or provide an HR Admin forceOverride with reason.`);
            err.statusCode = 409;
            err.code = "UNRETURNED_ASSETS";
            throw err;
        }
        const now = new Date();
        const alumniPortalEnabled = options?.alumniPortalEnabled !== false;
        const isFnfActuallySettled = options?.fnfSettled === true ||
            ["settled", "completed"].includes(String(exit.fnfSettlementStatus || "").toLowerCase());
        // 1. Mark Exit Completed (do NOT falsely stamp fnfSettledAt unless F&F is actually settled)
        const updatedExit = await db.employeeExit.update({
            where: { id: exit.id },
            data: {
                status: "completed",
                ...(isFnfActuallySettled && !exit.fnfSettledAt ? { fnfSettledAt: now } : {}),
            },
        });
        // 2. Terminate Employee Status
        await db.employee.update({
            where: { id: exit.employeeId },
            data: { status: "terminated" },
            select: { id: true },
        });
        // 3. Deactivate User Access, Revoke Active Sessions/Tokens & Persist Alumni Read-Only Mode
        if (exit.employee.userId) {
            const targetUserId = exit.employee.userId;
            await db.userRole.deleteMany({
                where: { userId: targetUserId, tenantId },
            });
            await prisma_1.rawPrisma.userRoleAssignment.deleteMany({
                where: { userId: targetUserId, tenantId },
            }).catch(() => { });
            await prisma_1.rawPrisma.deviceSession.updateMany({
                where: { userId: targetUserId, revoked: false },
                data: { revoked: true, revokedAt: now },
            }).catch(() => { });
            await prisma_1.rawPrisma.user.update({
                where: { id: targetUserId },
                data: { permissionVersion: { increment: 1 } },
            }).catch(() => { });
            // Phase 3B: Persist Alumni Read-Only access flag in tenant Setting (group: "alumni_access", key: "user:<userId>")
            try {
                const settingClient = db?.setting?.upsert
                    ? db.setting
                    : prisma_1.rawPrisma?.setting;
                const alumniKey = (0, alumni_lms_service_1.buildAlumniAccessKey)(targetUserId);
                if (alumniPortalEnabled && settingClient?.upsert) {
                    const alumniPayload = {
                        enabled: true,
                        alumniPortalEnabled: true,
                        alumniReadOnly: true,
                        readOnly: true,
                        userId: targetUserId,
                        employeeId: exit.employeeId,
                        exitId: exit.id,
                        exitCode: exit.exitCode,
                        finalizedAt: now.toISOString(),
                        finalizedBy: actorId,
                        allowedRoutes: ["/me/alumni", "/api/me/lifecycle/alumni"],
                    };
                    await settingClient.upsert({
                        where: {
                            scope_scopeId_key: {
                                scope: "TENANT",
                                scopeId: tenantId,
                                key: alumniKey,
                            },
                        },
                        create: {
                            scope: "TENANT",
                            scopeId: tenantId,
                            group: alumni_lms_service_1.SETTING_GROUP_ALUMNI_ACCESS,
                            key: alumniKey,
                            valueJson: alumniPayload,
                            valueType: "json",
                            updatedBy: actorId,
                        },
                        update: {
                            group: alumni_lms_service_1.SETTING_GROUP_ALUMNI_ACCESS,
                            valueJson: alumniPayload,
                            valueType: "json",
                            updatedBy: actorId,
                            version: { increment: 1 },
                        },
                    });
                }
                else if (!alumniPortalEnabled && settingClient?.deleteMany) {
                    await settingClient
                        .deleteMany({
                        where: {
                            scope: "TENANT",
                            scopeId: tenantId,
                            group: alumni_lms_service_1.SETTING_GROUP_ALUMNI_ACCESS,
                            key: alumniKey,
                        },
                    })
                        .catch(() => { });
                }
            }
            catch (alumniErr) {
                console.warn("[LifecycleService.finalizeExit] Alumni mode persistence skipped:", alumniErr?.message || alumniErr);
            }
            (0, auth_1.invalidateAuthCache)(targetUserId);
        }
        // 4. Record Event
        await this.recordEvent({
            tenantId,
            employeeId: exit.employeeId,
            eventType: "EXITED",
            effectiveDate: now,
            previousState: { status: exit.employee.status },
            newState: {
                status: "terminated",
                exitId: exit.id,
                fnfSettled: isFnfActuallySettled,
                alumniPortalEnabled,
                forceOverride: hasValidOverride,
                overrideReason: hasValidOverride ? String(options?.overrideReason).trim() : null,
            },
            changedFields: ["status"],
            actorId,
            source: "hr_admin",
            reason: hasValidOverride
                ? `Exit finalized via ${exit.exitCode} (HR Override: ${String(options?.overrideReason).trim()})`
                : `Exit finalized via ${exit.exitCode}`,
            referenceId: exit.id,
        });
        // Phase 3B: Dispatch Outbound SCIM Deprovisioning Webhooks (fail-safe, non-blocking)
        try {
            await (0, supergroups_service_1.dispatchLifecycleProvisioningEvent)(tenantId, "employee.exited", {
                ...exit.employee,
                id: exit.employeeId,
                status: "terminated",
            });
        }
        catch {
            // Fail-safe: never block exit finalization on outbound webhook delivery
        }
        // M-P1-18: Record final exit notification safely (never breaks finalization)
        if (exit.employee.userId) {
            try {
                await db.notification.create({
                    data: {
                        tenantId,
                        userId: exit.employee.userId,
                        title: `Exit Finalized: ${exit.exitCode}`,
                        body: `Your offboarding case ${exit.exitCode} has been finalized by HR.`,
                        module: "OFFBOARDING",
                        channel: "IN_APP",
                        linkTo: alumniPortalEnabled ? "/me/alumni" : "/me/lifecycle/exit",
                        metadataJson: {
                            exitId: exit.id,
                            exitCode: exit.exitCode,
                            fnfSettled: isFnfActuallySettled,
                            alumniPortalEnabled,
                        },
                    },
                });
            }
            catch (notifErr) {
                console.warn("[LifecycleService.finalizeExit] Notification skipped:", notifErr?.message || notifErr);
            }
        }
        return { ...updatedExit, alumniPortalEnabled };
    }
    static async executeTermination(tenantId, actorId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const now = new Date();
        const exitCode = `TERM-${Date.now().toString(36).toUpperCase()}`;
        const employee = await db.employee.findFirst({
            where: { id: params.employeeId, tenantId },
        });
        if (!employee)
            throw new Error("Employee not found.");
        // Create Exit record
        const exit = await db.employeeExit.create({
            data: {
                tenantId,
                employeeId: employee.id,
                exitCode,
                resignationDate: now,
                lastWorkingDay: now,
                reason: params.reason,
                exitType: params.exitType || "termination",
                status: "completed",
                fnfSettlementAmount: params.severanceAmount || 0,
                fnfSettledAt: now,
            },
        });
        // Deactivate employee
        await db.employee.update({
            where: { id: employee.id },
            data: { status: "terminated" },
            select: { id: true },
        });
        if (employee.userId) {
            await db.userRole.deleteMany({
                where: { userId: employee.userId, tenantId },
            });
        }
        await this.recordEvent({
            tenantId,
            employeeId: employee.id,
            eventType: "TERMINATED",
            effectiveDate: now,
            previousState: { status: employee.status },
            newState: { status: "terminated", reason: params.reason },
            changedFields: ["status"],
            actorId,
            source: "hr_admin",
            reason: params.reason,
            referenceId: exit.id,
        });
        try {
            await (0, supergroups_service_1.dispatchLifecycleProvisioningEvent)(tenantId, "employee.exited", {
                ...employee,
                status: "terminated",
            });
        }
        catch {
            // Fail-safe outbound deprovisioning dispatch
        }
        return exit;
    }
    /**
     * 8. BUSINESS TRAVEL (P6-BR-013)
     */
    static async createTrip(tenantId, employeeId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const tripCode = `TRIP-${Date.now().toString(36).toUpperCase()}`;
        return await db.employeeTrip.create({
            data: {
                tenantId,
                employeeId,
                tripCode,
                purpose: params.purpose,
                destination: params.destination,
                fromDate: new Date(params.fromDate),
                toDate: new Date(params.toDate),
                travelMode: params.travelMode || "flight",
                advanceAmount: params.advanceAmount || 0,
                estimatedCost: params.estimatedCost || 0,
                itinerary: params.itinerary || undefined,
                status: "pending",
            },
        });
    }
    static async approveTrip(tenantId, actorId, tripId, remarks) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.employeeTrip.update({
            where: { id: tripId },
            data: {
                status: "approved",
                approvedBy: actorId,
                approvedAt: new Date(),
                approvalRemarks: remarks || null,
            },
        });
    }
    static async addTripExpense(tenantId, tripId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const trip = await db.employeeTrip.findFirst({
            where: { id: tripId, tenantId },
            select: { id: true, employeeId: true },
        });
        if (!trip) {
            const notFoundErr = new Error("Trip request not found.");
            notFoundErr.statusCode = 404;
            throw notFoundErr;
        }
        if (params.ownerEmployeeId && trip.employeeId !== params.ownerEmployeeId) {
            const forbiddenErr = new Error("Forbidden: Cannot attach expenses to another employee's trip.");
            forbiddenErr.statusCode = 403;
            throw forbiddenErr;
        }
        return await db.tripExpenseItem.create({
            data: {
                tenantId,
                tripId,
                category: params.category,
                amount: params.amount,
                receiptUrl: params.receiptUrl || null,
                receiptDate: params.receiptDate ? new Date(params.receiptDate) : null,
                description: params.description || null,
                isApproved: params.requireApproval ? false : true,
            },
        });
    }
    /**
     * 9. COMPLAINTS & GRIEVANCES (P6-BR-014)
     */
    static async fileComplaint(tenantId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const ticketCode = `GRV-${Date.now().toString(36).toUpperCase()}`;
        return await db.employeeComplaint.create({
            data: {
                tenantId,
                ticketCode,
                complainantId: params.isAnonymous ? null : (params.complainantId || null),
                isAnonymous: !!params.isAnonymous,
                accusedEmployeeId: params.accusedEmployeeId || null,
                category: params.category,
                severity: params.severity || "medium",
                incidentDate: params.incidentDate ? new Date(params.incidentDate) : null,
                subject: params.subject,
                description: params.description,
                evidenceUrl: params.evidenceUrl || null,
                status: "new",
            },
        });
    }
    static async resolveComplaint(tenantId, complaintId, resolutionNotes, actionTaken) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.employeeComplaint.update({
            where: { id: complaintId },
            data: {
                status: "resolved",
                resolutionNotes,
                actionTaken: actionTaken || "none",
                resolvedAt: new Date(),
            },
        });
    }
    /**
     * 10. LIFECYCLE OVERVIEW METRICS
     */
    static async getOverviewMetrics(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const [activeProbations, pendingExits, promotionsCount, warningsCount, pendingTrips, openComplaints,] = await Promise.all([
            db.probationRecord.count({ where: { tenantId, status: { in: ["active", "extended"] } } }),
            db.employeeExit.count({ where: { tenantId, status: { in: ["serving_notice", "clearance_pending"] } } }),
            db.promotionRecord.count({ where: { tenantId } }),
            db.disciplinaryWarning.count({ where: { tenantId, status: "issued" } }),
            db.employeeTrip.count({ where: { tenantId, status: "pending" } }),
            db.employeeComplaint.count({ where: { tenantId, status: { in: ["new", "under_review", "investigating"] } } }),
        ]);
        return {
            activeProbations,
            pendingExits,
            promotionsCount,
            warningsCount,
            pendingTrips,
            openComplaints,
        };
    }
}
exports.LifecycleService = LifecycleService;
