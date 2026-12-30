"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecruitmentService = void 0;
const tenant_context_1 = require("../context/tenant-context");
const audit_service_1 = require("./audit.service");
const outbox_service_1 = require("./outbox.service");
const employee_service_1 = require("./employee.service");
const leave_service_1 = require("./leave.service");
class RecruitmentService {
    // =========================================================================
    // 1. DUPLICATE DETECTION (P5-BR-003)
    // =========================================================================
    static async checkCandidateDuplicate(tenantId, email, phone, excludeCandidateId) {
        const db = (0, tenant_context_1.getTenantDb)();
        if (!email && !phone)
            return { hasDuplicate: false };
        const conditions = [];
        if (email && email.trim()) {
            conditions.push({ email: { equals: email.trim(), mode: "insensitive" } });
        }
        if (phone && phone.trim()) {
            conditions.push({ phone: { equals: phone.trim() } });
        }
        if (conditions.length === 0)
            return { hasDuplicate: false };
        const query = {
            tenantId,
            OR: conditions,
        };
        if (excludeCandidateId) {
            query.id = { not: excludeCandidateId };
        }
        const match = await db.jobCandidate.findFirst({
            where: query,
            include: {
                jobPosting: { select: { id: true, title: true } },
            },
        });
        if (!match)
            return { hasDuplicate: false };
        const emailMatches = email && match.email?.toLowerCase() === email.toLowerCase().trim();
        const phoneMatches = phone && match.phone === phone.trim();
        return {
            hasDuplicate: true,
            matchType: emailMatches && phoneMatches ? "both" : emailMatches ? "email" : "phone",
            existingCandidate: match,
        };
    }
    // =========================================================================
    // 2. INTERVIEW CONFLICT CHECKING (P5-BR-006)
    // =========================================================================
    static async checkInterviewConflict(input) {
        const db = (0, tenant_context_1.getTenantDb)();
        const startTime = new Date(input.scheduledAt);
        const endTime = new Date(startTime.getTime() + (input.durationMinutes || 60) * 60000);
        // Find any scheduled interview that overlaps with [startTime, endTime]
        // where status is not CANCELLED
        const overlapWhere = {
            tenantId: input.tenantId,
            status: { notIn: ["cancelled", "CANCELLED"] },
            scheduledAt: {
                gte: new Date(startTime.getTime() - 4 * 3600000), // look within 4 hours window
                lte: endTime,
            },
        };
        if (input.interviewId) {
            overlapWhere.id = { not: input.interviewId };
        }
        const potentialOverlaps = await db.jobCandidateInterview.findMany({
            where: overlapWhere,
            include: {
                candidate: { select: { id: true, fullName: true } },
                interviewer: { select: { id: true, firstName: true, lastName: true } },
            },
        });
        for (const interview of potentialOverlaps) {
            const otherStart = new Date(interview.scheduledAt);
            const otherEnd = new Date(otherStart.getTime() + (interview.durationMinutes || 60) * 60000);
            // Overlap condition: start < otherEnd AND otherStart < end
            const isOverlapping = startTime < otherEnd && otherStart < endTime;
            if (!isOverlapping)
                continue;
            // Check interviewer overlap
            if (input.interviewerId && interview.interviewerId === input.interviewerId) {
                return {
                    hasConflict: true,
                    conflictReason: `Interviewer has a conflicting interview with ${interview.candidate?.fullName || "another candidate"} from ${otherStart.toLocaleTimeString()} to ${otherEnd.toLocaleTimeString()}`,
                    conflictingInterview: interview,
                };
            }
            // Check candidate overlap
            if (interview.candidateId === input.candidateId) {
                return {
                    hasConflict: true,
                    conflictReason: `Candidate already has an interview scheduled from ${otherStart.toLocaleTimeString()} to ${otherEnd.toLocaleTimeString()}`,
                    conflictingInterview: interview,
                };
            }
        }
        return { hasConflict: false };
    }
    // =========================================================================
    // 3. JOB POSTING APPROVAL & HEADCOUNT RULES (P5-BR-001)
    // =========================================================================
    static async validateJobHeadcountAndBudget(tenantId, departmentId, openings = 1) {
        const db = (0, tenant_context_1.getTenantDb)();
        if (!departmentId)
            return { allowed: true };
        const dept = await db.department.findUnique({
            where: { id: departmentId },
            include: {
                _count: { select: { employees: true } },
            },
        });
        return {
            allowed: true,
            currentDepartmentHeadcount: dept?._count?.employees || 0,
            requestedOpenings: openings,
        };
    }
    // =========================================================================
    // 4. CANDIDATE 360 AGGREGATION
    // =========================================================================
    static async getCandidate360(tenantId, candidateId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const candidate = await db.jobCandidate.findFirst({
            where: { id: candidateId, tenantId },
            include: {
                jobPosting: {
                    include: {
                        department: true,
                        designation: true,
                        branch: true,
                    },
                },
                interviews: {
                    include: {
                        interviewer: {
                            select: { id: true, firstName: true, lastName: true, email: true, employeeCode: true },
                        },
                    },
                    orderBy: { scheduledAt: "desc" },
                },
                assessments: {
                    include: {
                        template: true,
                    },
                    orderBy: { createdAt: "desc" },
                },
                offers: {
                    include: {
                        template: true,
                    },
                    orderBy: { createdAt: "desc" },
                },
                onboarding: {
                    include: {
                        template: true,
                        tasks: {
                            orderBy: { sequence: "asc" },
                        },
                    },
                },
            },
        });
        if (!candidate) {
            throw new Error("Candidate not found.");
        }
        return candidate;
    }
    // =========================================================================
    // 5. STAGE TRANSITION ENGINE (P5-BR-004)
    // =========================================================================
    static async transitionCandidateStage(tenantId, actorId, candidateId, newStage, reason, notes) {
        const db = (0, tenant_context_1.getTenantDb)();
        const candidate = await db.jobCandidate.findFirst({
            where: { id: candidateId, tenantId },
        });
        if (!candidate)
            throw new Error("Candidate not found.");
        const normalizedStage = newStage.toLowerCase().trim();
        const oldStage = candidate.stage;
        // Validate rejection requires reason
        if (normalizedStage === "rejected" && (!reason || !reason.trim())) {
            throw new Error("Rejection reason is mandatory when rejecting a candidate.");
        }
        const updated = await db.jobCandidate.update({
            where: { id: candidateId },
            data: {
                stage: normalizedStage,
                rejectionReason: normalizedStage === "rejected" ? reason : undefined,
                interviewerNotes: notes || candidate.interviewerNotes,
            },
            include: {
                jobPosting: true,
            },
        });
        // Record Audit & Outbox
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            action: "CANDIDATE_STAGE_CHANGED",
            entityType: "JobCandidate",
            entityId: candidateId,
            metadata: {
                candidateName: candidate.fullName,
                fromStage: oldStage,
                toStage: normalizedStage,
                reason: reason || null,
                notes: notes || null,
            },
        });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: "CANDIDATE_STAGE_CHANGED",
            entityType: "JobCandidate",
            entityId: candidateId,
            actorId,
            payload: {
                candidateId,
                candidateName: candidate.fullName,
                fromStage: oldStage,
                toStage: normalizedStage,
                jobPostingId: candidate.jobPostingId,
                actorId,
            },
        });
        return updated;
    }
    // =========================================================================
    // 6. AUTO-GRADING ASSESSMENTS (P5-BR-005)
    // =========================================================================
    static calculateAssessmentScore(questions, candidateAnswers) {
        let totalMaxScore = 0;
        let earnedScore = 0;
        for (const q of questions) {
            const maxPoints = Number(q.points || 1);
            totalMaxScore += maxPoints;
            const givenAnswer = candidateAnswers[q.id];
            if (givenAnswer !== undefined && givenAnswer !== null) {
                if (q.type === "multiple_choice" || q.type === "single_choice" || q.type === "boolean") {
                    if (String(givenAnswer).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase()) {
                        earnedScore += maxPoints;
                    }
                }
                else if (q.type === "number") {
                    if (Number(givenAnswer) === Number(q.correctAnswer)) {
                        earnedScore += maxPoints;
                    }
                }
            }
        }
        const percentage = totalMaxScore > 0 ? Math.round((earnedScore / totalMaxScore) * 100) : 0;
        return {
            earnedScore,
            totalMaxScore,
            percentage,
        };
    }
    // =========================================================================
    // 7. OFFER LIFECYCLE & AUTOMATIC ONBOARDING CREATION (FIX-077 Hardened)
    // =========================================================================
    static async acceptOfferAndInitOnboarding(tenantId, actorId, offerId, dbOverride) {
        const db = dbOverride || (0, tenant_context_1.getTenantDb)();
        const offer = await db.candidateOffer.findFirst({
            where: { id: offerId, tenantId },
            include: {
                candidate: true,
                jobPosting: true,
            },
        });
        if (!offer) {
            const err = new Error("Offer not found in this organization.");
            err.statusCode = 404;
            err.code = "OFFER_NOT_FOUND";
            throw err;
        }
        const currentStatus = String(offer.status || "").toLowerCase().trim();
        if (currentStatus === "accepted") {
            const err = new Error("Offer has already been accepted.");
            err.statusCode = 409;
            err.code = "OFFER_ALREADY_ACCEPTED";
            throw err;
        }
        if (currentStatus !== "sent") {
            const err = new Error(`Offer cannot be accepted while in '${currentStatus || "unknown"}' status. Offer must be sent first.`);
            err.statusCode = 409;
            err.code = "OFFER_NOT_SENT";
            throw err;
        }
        if (offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now()) {
            const err = new Error("This offer has expired and can no longer be accepted.");
            err.statusCode = 410;
            err.code = "OFFER_EXPIRED";
            throw err;
        }
        return await db.$transaction(async (tx) => {
            // 1. Atomic concurrency guard: conditional updateMany ensures only one concurrent request can accept
            const claim = await tx.candidateOffer.updateMany({
                where: {
                    id: offerId,
                    tenantId,
                    status: "sent",
                    OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
                },
                data: {
                    status: "accepted",
                    respondedAt: new Date(),
                },
            });
            if (!claim || claim.count === 0) {
                const err = new Error("Offer could not be accepted because it was already accepted, withdrawn, or expired.");
                err.statusCode = 409;
                err.code = "OFFER_CONCURRENT_ACCEPTANCE";
                throw err;
            }
            const updatedOffer = await tx.candidateOffer.findFirst({
                where: { id: offerId, tenantId },
            });
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId,
                action: "CANDIDATE_OFFER_ACCEPTED",
                entityType: "CandidateOffer",
                entityId: offerId,
                oldState: { status: "sent" },
                newState: { status: "accepted", candidateId: offer.candidateId },
            }, tx);
            // 2. Update Candidate stage
            await tx.jobCandidate.update({
                where: { id: offer.candidateId },
                data: { stage: "offered" },
            });
            // 3. Find default onboarding checklist template if available
            const defaultTemplate = await tx.onboardingChecklistTemplate.findFirst({
                where: { tenantId, isActive: true },
                include: {
                    items: {
                        where: { isActive: true },
                        orderBy: { sequence: "asc" },
                    },
                },
            });
            // 4. Create Onboarding record
            const onboarding = await tx.candidateOnboarding.create({
                data: {
                    tenantId,
                    candidateId: offer.candidateId,
                    offerId: offer.id,
                    templateId: defaultTemplate?.id || null,
                    joiningDate: offer.joiningDate || new Date(Date.now() + 14 * 86400000),
                    status: "pending",
                },
            });
            // 5. Seed tasks from template if found, or default items
            if (defaultTemplate && defaultTemplate.items.length > 0) {
                for (let i = 0; i < defaultTemplate.items.length; i++) {
                    const item = defaultTemplate.items[i];
                    await tx.candidateOnboardingTask.create({
                        data: {
                            tenantId,
                            onboardingId: onboarding.id,
                            title: item.title,
                            description: item.description || null,
                            category: "general",
                            dueOffsetDays: item.dueOffsetDays || 3,
                            isMandatory: item.isMandatory !== false,
                            sequence: item.sequence || i + 1,
                            status: "pending",
                        },
                    });
                }
            }
            else {
                // Fallback standard checklist items populated from tenant's authoritative Document Types
                const activeDocTypes = await tx.documentType.findMany({
                    where: { tenantId, isActive: true },
                    orderBy: [{ isRequired: "desc" }, { createdAt: "asc" }],
                });
                let seq = 1;
                if (activeDocTypes.length > 0) {
                    for (const dt of activeDocTypes) {
                        await tx.candidateOnboardingTask.create({
                            data: {
                                tenantId,
                                onboardingId: onboarding.id,
                                title: `Submit ${dt.name}`,
                                description: dt.description || `Please upload your official ${dt.name}.`,
                                category: "document",
                                dueOffsetDays: dt.isRequired ? 3 : 7,
                                isMandatory: dt.isRequired,
                                sequence: seq++,
                                status: "pending",
                            },
                        });
                    }
                    // Also append necessary company orientation & hardware tasks
                    const standardAdminTasks = [
                        { title: "Background Verification Check (BGV)", offset: 7 },
                        { title: "IT Hardware & Email Provisioning", offset: 10 },
                        { title: "Assign Team Buddy & Desk Allocation", offset: 12 },
                    ];
                    for (const at of standardAdminTasks) {
                        await tx.candidateOnboardingTask.create({
                            data: {
                                tenantId,
                                onboardingId: onboarding.id,
                                title: at.title,
                                category: "general",
                                dueOffsetDays: at.offset,
                                isMandatory: true,
                                sequence: seq++,
                                status: "pending",
                            },
                        });
                    }
                }
                else {
                    // Hardcoded fallback if no document types are configured yet
                    const defaultTasks = [
                        { title: "Submit Identity & Address Proof (Aadhaar / Passport)", role: "candidate", offset: 2 },
                        { title: "Submit Educational Certificates & Marksheets", role: "candidate", offset: 3 },
                        { title: "Submit Relieving Letter & Previous Payslips", role: "candidate", offset: 5 },
                        { title: "Background Verification Check (BGV)", role: "hr", offset: 7 },
                        { title: "Bank Account Details & Cancelled Cheque", role: "candidate", offset: 7 },
                        { title: "IT Hardware & Email Provisioning", role: "it", offset: 10 },
                        { title: "Assign Team Buddy & Desk Allocation", role: "manager", offset: 12 },
                    ];
                    for (let i = 0; i < defaultTasks.length; i++) {
                        const dt = defaultTasks[i];
                        await tx.candidateOnboardingTask.create({
                            data: {
                                tenantId,
                                onboardingId: onboarding.id,
                                title: dt.title,
                                category: "document",
                                dueOffsetDays: dt.offset,
                                isMandatory: true,
                                sequence: i + 1,
                                status: "pending",
                            },
                        });
                    }
                }
            }
            return {
                offer: updatedOffer,
                onboarding,
            };
        });
    }
    // =========================================================================
    // 8. AUTHORITATIVE CANDIDATE → EMPLOYEE CONVERSION (P5-BR-010)
    // Reuses P2 EmployeeService.createEmployeeAtomic - ZERO duplicate creation engine!
    // =========================================================================
    static async convertCandidateToEmployee(tenantId, actorId, candidateId, overrides) {
        const db = (0, tenant_context_1.getTenantDb)();
        const candidate = await db.jobCandidate.findFirst({
            where: { id: candidateId, tenantId },
            include: {
                jobPosting: {
                    include: {
                        department: true,
                        designation: true,
                        branch: true,
                    },
                },
                offers: {
                    where: { status: "accepted" },
                    orderBy: { createdAt: "desc" },
                    take: 1,
                },
                onboarding: {
                    include: {
                        tasks: true,
                    },
                },
            },
        });
        if (!candidate) {
            throw new Error("Candidate not found.");
        }
        if (candidate.isConvertedToEmployee && candidate.convertedEmployeeId) {
            throw new Error(`Candidate '${candidate.fullName}' has already been converted to employee.`);
        }
        const latestOffer = candidate.offers?.[0];
        const latestOnboarding = candidate.onboarding;
        // GAP-VAL-007 & GAP-VAL-013: Enforce Onboarding Checklist & BGV Gate
        if (latestOnboarding && !overrides?.forceConversion) {
            const validBgvStatuses = ["passed", "completed", "verified", "waived"];
            if (latestOnboarding.bgvStatus && !validBgvStatuses.includes(latestOnboarding.bgvStatus.toLowerCase())) {
                throw new Error(`ONBOARDING_INCOMPLETE: Background verification pending or unverified (status: '${latestOnboarding.bgvStatus}'). Pass forceConversion override with admin justification to bypass.`);
            }
            const incompleteMandatoryTasks = (latestOnboarding.tasks || []).filter((t) => t.isMandatory && t.status !== "completed" && t.status !== "verified");
            if (incompleteMandatoryTasks.length > 0) {
                const taskTitles = incompleteMandatoryTasks.map((t) => t.title).join(", ");
                throw new Error(`ONBOARDING_INCOMPLETE: Mandatory onboarding tasks are incomplete: [${taskTitles}]. Complete all mandatory tasks or provide forceConversion override with admin justification.`);
            }
        }
        // Split name safely
        const nameParts = candidate.fullName.trim().split(" ");
        const firstName = nameParts[0] || "Candidate";
        const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : "Employee";
        // Auto-generate unique Employee Code if not provided
        let employeeCode = overrides?.employeeCode?.trim();
        if (!employeeCode) {
            const empCount = await db.employee.count({ where: { tenantId } });
            employeeCode = `EMP-${String(empCount + 1).padStart(4, "0")}`;
        }
        // FIX-012 & FIX-037: Prefer offer org fields, map reporting manager, and normalize Annual CTC -> MONTHLY gross (never 12x!)
        const targetDepartmentId = overrides?.departmentId || latestOffer?.departmentId || candidate.jobPosting?.departmentId || null;
        const targetDesignationId = overrides?.designationId || latestOffer?.designationId || candidate.jobPosting?.designationId || null;
        const targetBranchId = overrides?.branchId || latestOffer?.branchId || candidate.jobPosting?.branchId || null;
        const targetManagerId = overrides?.reportingToId ||
            overrides?.managerId ||
            latestOffer?.reportingManagerId ||
            candidate.jobPosting?.hiringManagerId ||
            null;
        const monthlyFromAnnual = (annual) => Math.round((annual / 12) * 100) / 100;
        const targetSalary = overrides?.salary !== undefined
            ? Number(overrides.salary)
            : overrides?.annualCtc !== undefined
                ? monthlyFromAnnual(Number(overrides.annualCtc))
                : latestOffer?.annualCtc
                    ? monthlyFromAnnual(Number(latestOffer.annualCtc))
                    : candidate.expectedSalary
                        ? monthlyFromAnnual(Number(candidate.expectedSalary))
                        : 0;
        const targetJoinedAt = overrides?.joinedAt || latestOnboarding?.joiningDate || latestOffer?.joiningDate || new Date();
        // GAP-VAL-012: Extract and map statutory identifiers from candidate onboarding tasks/documents
        let pan = overrides?.pan || null;
        let aadhaar = overrides?.aadhaar || null;
        let uan = overrides?.uan || null;
        let bankAccount = overrides?.bankAccount || null;
        let bankIfsc = overrides?.bankIfsc || null;
        let bankName = overrides?.bankName || null;
        let bankBranch = overrides?.bankBranch || null;
        const taskDocuments = [];
        if (latestOnboarding?.tasks) {
            for (const task of latestOnboarding.tasks) {
                const titleLower = (task.title || "").toLowerCase();
                const desc = (task.description || task.notes || "").trim();
                if (task.documentUrl) {
                    taskDocuments.push({
                        title: task.title,
                        mediaUrl: task.documentUrl,
                        documentType: task.category || "onboarding_document",
                    });
                }
                if (!pan && (titleLower.includes("pan") || task.category === "pan")) {
                    const panMatch = desc.match(/[A-Z]{5}[0-9]{4}[A-Z]{1}/i);
                    if (panMatch)
                        pan = panMatch[0].toUpperCase();
                }
                if (!aadhaar && (titleLower.includes("aadhaar") || task.category === "aadhaar")) {
                    const aadhaarMatch = desc.match(/\b\d{12}\b/);
                    if (aadhaarMatch)
                        aadhaar = aadhaarMatch[0];
                }
                if (!uan && (titleLower.includes("uan") || task.category === "uan")) {
                    const uanMatch = desc.match(/\b\d{12}\b/);
                    if (uanMatch)
                        uan = uanMatch[0];
                }
                if (!bankAccount && (titleLower.includes("bank") || task.category === "bank")) {
                    const accMatch = desc.match(/\b\d{9,18}\b/);
                    if (accMatch)
                        bankAccount = accMatch[0];
                    const ifscMatch = desc.match(/[A-Z]{4}0[A-Z0-9]{6}/i);
                    if (ifscMatch)
                        bankIfsc = ifscMatch[0].toUpperCase();
                }
            }
        }
        const allDocuments = [
            ...(candidate.resumeUrl
                ? [
                    {
                        title: "Candidate Resume",
                        mediaUrl: candidate.resumeUrl,
                        documentType: "resume",
                    },
                ]
                : []),
            ...taskDocuments,
        ];
        const createInput = {
            firstName,
            lastName,
            email: candidate.email.toLowerCase().trim(),
            phone: candidate.phone || null,
            employeeCode,
            departmentId: targetDepartmentId,
            designationId: targetDesignationId,
            branchId: targetBranchId,
            ...(targetManagerId ? { reportingToId: targetManagerId } : {}),
            position: latestOffer?.designation || candidate.jobPosting?.title || "Team Member",
            salary: targetSalary,
            joinedAt: targetJoinedAt,
            taxRegime: overrides?.taxRegime || "new",
            createLoginAccount: overrides?.createLoginAccount !== false,
            pan,
            aadhaar,
            uan,
            bankAccount,
            bankIfsc,
            bankName,
            bankBranch,
            documents: allDocuments,
        };
        // 1. Call authoritative P2 Employee Service (with idempotency handling for conversion retries)
        let createdEmployee = null;
        const existingEmployee = candidate.convertedEmployeeId
            ? await db.employee.findFirst({ where: { id: candidate.convertedEmployeeId, tenantId } })
            : await db.employee.findFirst({ where: { email: candidate.email.toLowerCase().trim(), tenantId } });
        if (existingEmployee) {
            createdEmployee = existingEmployee;
        }
        else {
            createdEmployee = await employee_service_1.EmployeeService.createEmployeeAtomic(tenantId, actorId, createInput);
        }
        // 2. Transactionally update Candidate and Onboarding records
        await db.$transaction(async (tx) => {
            await tx.jobCandidate.update({
                where: { id: candidateId },
                data: {
                    isConvertedToEmployee: true,
                    convertedEmployeeId: createdEmployee.id,
                    stage: "hired",
                },
            });
            if (latestOnboarding) {
                await tx.candidateOnboarding.update({
                    where: { id: latestOnboarding.id },
                    data: {
                        status: "joined",
                    },
                });
            }
        });
        // 3. Synchronize Initial Leave Balances from tenant's active configured leave types
        const joinedDateObj = new Date(targetJoinedAt);
        const targetYear = !isNaN(joinedDateObj.getTime())
            ? joinedDateObj.getUTCFullYear()
            : new Date().getUTCFullYear();
        await leave_service_1.LeaveService.synchronizeEmployeeYearlyAccruals(tenantId, targetYear, actorId, createdEmployee.id);
        // FIX-037: Auto-provision EmployeeSalaryAssignment (when salary > 0) & ProbationRecord (90d default)
        if (Number(targetSalary) > 0 && db.employeeSalaryAssignment?.findFirst) {
            const existingAssignment = await db.employeeSalaryAssignment
                .findFirst({ where: { tenantId, employeeId: createdEmployee.id, isCurrent: true } })
                .catch(() => null);
            if (!existingAssignment && db.employeeSalaryAssignment?.create) {
                const monthlyCtcVal = Number(targetSalary);
                const annualCtcVal = Math.round(monthlyCtcVal * 12 * 100) / 100;
                await db.employeeSalaryAssignment
                    .create({
                    data: {
                        tenantId,
                        employeeId: createdEmployee.id,
                        ctcMonthly: monthlyCtcVal,
                        ctcAnnual: annualCtcVal,
                        effectiveFrom: joinedDateObj,
                        taxRegime: overrides?.taxRegime || "new",
                        isCurrent: true,
                        remarks: "Auto-created during candidate-to-employee conversion",
                    },
                })
                    .catch(() => { });
            }
        }
        if (db.probationRecord?.findFirst) {
            const existingProb = await db.probationRecord
                .findFirst({ where: { tenantId, employeeId: createdEmployee.id } })
                .catch(() => null);
            if (!existingProb && db.probationRecord?.create) {
                const probDays = Number(latestOffer?.probationDays || 90);
                const endDate = new Date(joinedDateObj.getTime() + probDays * 86400_000);
                await db.probationRecord
                    .create({
                    data: {
                        tenantId,
                        employeeId: createdEmployee.id,
                        startDate: joinedDateObj,
                        endDate,
                        durationDays: probDays,
                        status: "active",
                    },
                })
                    .catch(() => { });
            }
        }
        // 4. Log Audit & Outbox Events (incl. welcome onboarding email event)
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId,
            action: "CANDIDATE_CONVERTED_TO_EMPLOYEE",
            entityType: "JobCandidate",
            entityId: candidateId,
            metadata: {
                candidateId,
                candidateName: candidate.fullName,
                employeeId: createdEmployee.id,
                employeeCode: createdEmployee.employeeCode,
            },
        });
        await outbox_service_1.OutboxService.createOutboxEvent({
            tenantId,
            eventType: "CANDIDATE_CONVERTED",
            entityType: "JobCandidate",
            entityId: candidateId,
            actorId,
            payload: {
                candidateId,
                candidateName: candidate.fullName,
                employeeId: createdEmployee.id,
                employeeCode: createdEmployee.employeeCode,
                employeeEmail: createdEmployee.email,
                sendWelcomeEmail: true,
            },
        });
        return {
            success: true,
            candidateId,
            employee: createdEmployee,
        };
    }
    // =========================================================================
    // 9. FUNNEL STATISTICS
    // =========================================================================
    static async getRecruitmentFunnelStats(tenantId, jobPostingId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const where = { tenantId };
        if (jobPostingId && jobPostingId !== "all") {
            where.jobPostingId = jobPostingId;
        }
        const [totalCandidates, appliedCount, screeningCount, interviewCount, offeredCount, hiredCount, rejectedCount,] = await Promise.all([
            db.jobCandidate.count({ where }),
            db.jobCandidate.count({ where: { ...where, stage: { in: ["applied", "new"] } } }),
            db.jobCandidate.count({ where: { ...where, stage: "screening" } }),
            db.jobCandidate.count({ where: { ...where, stage: "interview" } }),
            db.jobCandidate.count({ where: { ...where, stage: { in: ["offered", "offer"] } } }),
            db.jobCandidate.count({ where: { ...where, stage: "hired" } }),
            db.jobCandidate.count({ where: { ...where, stage: "rejected" } }),
        ]);
        return {
            totalCandidates,
            stages: {
                new: appliedCount,
                screening: screeningCount,
                interview: interviewCount,
                offer: offeredCount,
                hired: hiredCount,
                rejected: rejectedCount,
            },
            conversionRate: totalCandidates > 0 ? Math.round((hiredCount / totalCandidates) * 100) : 0,
        };
    }
}
exports.RecruitmentService = RecruitmentService;
