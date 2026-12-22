"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PerformanceService = void 0;
const tenant_context_1 = require("../context/tenant-context");
const audit_service_1 = require("./audit.service");
class PerformanceService {
    /**
     * 1. REVIEW CYCLES (P6-BR-015)
     */
    static async createCycle(tenantId, actorId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const cycle = await db.okrCycle.create({
            data: {
                tenantId,
                name: params.name,
                periodType: params.periodType || "quarterly",
                startDate: new Date(params.startDate),
                endDate: new Date(params.endDate),
                status: "active",
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PERFORMANCE_CYCLE_CREATED",
            entityType: "OkrCycle",
            entityId: cycle.id,
            metadata: { name: cycle.name, periodType: cycle.periodType },
        });
        return cycle;
    }
    static async listCycles(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.okrCycle.findMany({
            where: { tenantId },
            orderBy: { startDate: "desc" },
            include: {
                _count: {
                    select: { objectives: true, reviews: true },
                },
            },
        });
    }
    static async updateCycleStatus(tenantId, actorId, cycleId, status) {
        const db = (0, tenant_context_1.getTenantDb)();
        const cycle = await db.okrCycle.update({
            where: { id: cycleId },
            data: { status },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PERFORMANCE_CYCLE_STATUS_UPDATED",
            entityType: "OkrCycle",
            entityId: cycle.id,
            metadata: { status },
        });
        return cycle;
    }
    /**
     * 2. GOALS & OBJECTIVES (P6-BR-016)
     */
    static async createObjective(tenantId, actorId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        const objective = await db.okrObjective.create({
            data: {
                tenantId,
                cycleId: params.cycleId,
                ownerId: params.ownerId,
                title: params.title,
                description: params.description || null,
                category: params.category || "Strategy",
                alignmentType: params.alignmentType || "individual",
                parentId: params.parentId || null,
                departmentId: params.departmentId || null,
                progress: 0,
                status: "not_started",
                keyResults: params.keyResults && params.keyResults.length > 0 ? {
                    create: params.keyResults.map((kr) => ({
                        title: kr.title,
                        measurementType: kr.measurementType || "percentage",
                        startValue: kr.startValue || 0,
                        targetValue: kr.targetValue || 100,
                        currentValue: kr.startValue || 0,
                        weight: kr.weight || 1.0,
                        status: "in_progress",
                    })),
                } : undefined,
            },
            include: {
                keyResults: true,
            },
        });
        return objective;
    }
    static async checkinKeyResult(tenantId, employeeId, params) {
        const keyResultId = typeof params?.keyResultId === "string" ? params.keyResultId.trim() : "";
        const progressValue = Number(params?.progressValue);
        if (!keyResultId) {
            const err = new Error("keyResultId is required.");
            err.statusCode = 400;
            err.code = "VALIDATION_ERROR";
            throw err;
        }
        if (params?.progressValue === undefined || params?.progressValue === null || !Number.isFinite(progressValue)) {
            const err = new Error("A numeric progressValue is required.");
            err.statusCode = 400;
            err.code = "VALIDATION_ERROR";
            throw err;
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const kr = await db.okrKeyResult.findUnique({
            where: { id: keyResultId },
            include: { objective: true },
        });
        if (!kr || kr.objective.tenantId !== tenantId) {
            const err = new Error("Key result not found.");
            err.statusCode = 404;
            err.code = "NOT_FOUND";
            throw err;
        }
        // 1. Record check-in
        const checkin = await db.okrCheckin.create({
            data: {
                keyResultId: kr.id,
                employeeId,
                progressValue,
                confidenceScore: params.confidenceScore || 8,
                notes: params.notes || null,
                blockers: params.blockers || null,
            },
        });
        // 2. Update Key Result current value
        const updatedKr = await db.okrKeyResult.update({
            where: { id: kr.id },
            data: {
                currentValue: progressValue,
                status: progressValue >= Number(kr.targetValue) ? "achieved" : "in_progress",
            },
        });
        // 3. Roll up objective progress
        const allKrs = await db.okrKeyResult.findMany({
            where: { objectiveId: kr.objectiveId },
        });
        let totalWeight = 0;
        let weightedProgress = 0;
        for (const item of allKrs) {
            const weight = Number(item.weight) || 1;
            const target = Number(item.targetValue) || 100;
            const current = Number(item.currentValue) || 0;
            const start = Number(item.startValue) || 0;
            const pct = target > start ? Math.min(100, Math.max(0, ((current - start) / (target - start)) * 100)) : 0;
            weightedProgress += pct * weight;
            totalWeight += weight;
        }
        const avgProgress = totalWeight > 0 ? Math.round(weightedProgress / totalWeight) : 0;
        await db.okrObjective.update({
            where: { id: kr.objectiveId },
            data: {
                progress: avgProgress,
                status: avgProgress >= 100 ? "achieved" : avgProgress > 0 ? "in_progress" : "not_started",
            },
        });
        return { checkin, updatedKr, objectiveProgress: avgProgress };
    }
    /**
     * 3. INDICATORS & COMPETENCIES (P6-BR-017)
     */
    static async createIndicator(tenantId, params) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.performanceIndicator.create({
            data: {
                tenantId,
                categoryId: params.categoryId,
                name: params.name,
                code: params.code.toUpperCase(),
                description: params.description || null,
                weight: params.weight || 20.0,
                level1Desc: params.level1Desc || null,
                level2Desc: params.level2Desc || null,
                level3Desc: params.level3Desc || null,
                level4Desc: params.level4Desc || null,
                level5Desc: params.level5Desc || null,
                applicableDepartmentId: params.applicableDepartmentId || null,
                applicableDesignationId: params.applicableDesignationId || null,
            },
        });
    }
    static async listIndicators(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.performanceIndicator.findMany({
            where: { tenantId, isActive: true },
            include: { category: true },
            orderBy: { name: "asc" },
        });
    }
    /**
     * 4. APPRAISAL REVIEWS & RATING ENGINE (P6-BR-017)
     */
    static async submitReview(tenantId, actorId, params) {
        const cycleId = typeof params?.cycleId === "string" ? params.cycleId.trim() : "";
        const employeeId = typeof params?.employeeId === "string" ? params.employeeId.trim() : "";
        const reviewerId = typeof params?.reviewerId === "string" ? params.reviewerId.trim() : "";
        if (!cycleId || !employeeId || !reviewerId) {
            const err = new Error("cycleId, employeeId, and reviewerId are required.");
            err.statusCode = 400;
            err.code = "VALIDATION_ERROR";
            throw err;
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const cycle = await db.okrCycle.findFirst({ where: { id: cycleId, tenantId }, select: { id: true } });
        if (!cycle) {
            const err = new Error("Review cycle not found.");
            err.statusCode = 404;
            err.code = "NOT_FOUND";
            throw err;
        }
        // Calculate rating score if indicator ratings provided
        let finalScore = params.ratingScore;
        if (params.indicatorRatings && params.indicatorRatings.length > 0) {
            const sum = params.indicatorRatings.reduce((acc, r) => acc + Number(r.rating || 0), 0);
            finalScore = Number((sum / params.indicatorRatings.length).toFixed(1));
        }
        // Upsert review record
        let review = await db.okrReview.findFirst({
            where: {
                cycleId,
                employeeId,
                reviewerId,
                reviewType: params.reviewType,
            },
        });
        if (review) {
            review = await db.okrReview.update({
                where: { id: review.id },
                data: {
                    ratingScore: finalScore !== undefined ? finalScore : review.ratingScore,
                    feedbackText: params.feedbackText || review.feedbackText,
                    status: "submitted",
                },
            });
        }
        else {
            review = await db.okrReview.create({
                data: {
                    cycleId: params.cycleId,
                    employeeId: params.employeeId,
                    reviewerId: params.reviewerId,
                    reviewType: params.reviewType,
                    ratingScore: finalScore || 3.0,
                    feedbackText: params.feedbackText || null,
                    status: "submitted",
                },
            });
        }
        // Save indicator breakdown if supplied
        if (params.indicatorRatings && params.indicatorRatings.length > 0) {
            for (const item of params.indicatorRatings) {
                const existingRating = await db.reviewIndicatorRating.findFirst({
                    where: { tenantId, reviewId: review.id, indicatorId: item.indicatorId },
                });
                if (existingRating) {
                    await db.reviewIndicatorRating.update({
                        where: { id: existingRating.id },
                        data: params.reviewType === "self" ? {
                            selfRating: item.rating,
                            selfComments: item.comments || null,
                        } : {
                            managerRating: item.rating,
                            managerComments: item.comments || null,
                        },
                    });
                }
                else {
                    await db.reviewIndicatorRating.create({
                        data: {
                            tenantId,
                            reviewId: review.id,
                            indicatorId: item.indicatorId,
                            selfRating: params.reviewType === "self" ? item.rating : null,
                            selfComments: params.reviewType === "self" ? (item.comments || null) : null,
                            managerRating: params.reviewType === "manager" ? item.rating : null,
                            managerComments: params.reviewType === "manager" ? (item.comments || null) : null,
                        },
                    });
                }
            }
        }
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PERFORMANCE_REVIEW_SUBMITTED",
            entityType: "OkrReview",
            entityId: review.id,
            metadata: { reviewType: params.reviewType, ratingScore: finalScore },
        });
        return review;
    }
    static async releaseReviews(tenantId, actorId, cycleId) {
        const db = (0, tenant_context_1.getTenantDb)();
        // Mark submitted reviews in cycle as approved/released
        const result = await db.okrReview.updateMany({
            where: {
                cycleId,
                cycle: { tenantId },
                status: "submitted",
            },
            data: {
                status: "approved",
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PERFORMANCE_REVIEWS_RELEASED",
            entityType: "OkrCycle",
            entityId: cycleId,
            metadata: { releasedCount: result.count },
        });
        return result;
    }
    /**
     * 5. PERFORMANCE IMPROVEMENT PLANS (PIP) (P6-BR-018)
     */
    static async createPIP(tenantId, actorId, params) {
        const employeeId = typeof params?.employeeId === "string" ? params.employeeId.trim() : "";
        const supervisorId = typeof params?.supervisorId === "string" ? params.supervisorId.trim() : "";
        const reason = typeof params?.reason === "string" ? params.reason.trim() : "";
        const expectedOutcomes = typeof params?.expectedOutcomes === "string" ? params.expectedOutcomes.trim() : "";
        const startDate = params?.startDate ? new Date(params.startDate) : null;
        const endDate = params?.endDate ? new Date(params.endDate) : null;
        if (!employeeId || !supervisorId || !reason || !expectedOutcomes || !startDate || !endDate) {
            const err = new Error("employeeId, supervisorId, reason, startDate, endDate, and expectedOutcomes are required.");
            err.statusCode = 400;
            err.code = "VALIDATION_ERROR";
            throw err;
        }
        if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
            const err = new Error("Invalid startDate or endDate.");
            err.statusCode = 400;
            err.code = "VALIDATION_ERROR";
            throw err;
        }
        const db = (0, tenant_context_1.getTenantDb)();
        const pip = await db.performanceImprovementPlan.create({
            data: {
                tenantId,
                employeeId,
                supervisorId,
                reason,
                startDate,
                endDate,
                expectedOutcomes,
                checkpoints: params.checkpoints || undefined,
                status: "active",
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PIP_INITIATED",
            entityType: "PerformanceImprovementPlan",
            entityId: pip.id,
            metadata: { employeeId: params.employeeId },
        });
        return pip;
    }
    static async concludePIP(tenantId, actorId, pipId, status, finalRemarks) {
        const db = (0, tenant_context_1.getTenantDb)();
        const pip = await db.performanceImprovementPlan.update({
            where: { id: pipId },
            data: {
                status,
                finalRemarks,
                concludedAt: new Date(),
            },
        });
        await audit_service_1.AuditService.log({
            tenantId,
            actorId,
            action: "PIP_CONCLUDED",
            entityType: "PerformanceImprovementPlan",
            entityId: pip.id,
            metadata: { status, finalRemarks },
        });
        return pip;
    }
    /**
     * 6. PERFORMANCE OVERVIEW METRICS
     */
    static async getOverviewMetrics(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const [activeCycles, totalObjectives, achievedObjectives, reviews, activePips,] = await Promise.all([
            db.okrCycle.count({ where: { tenantId, status: "active" } }),
            db.okrObjective.count({ where: { tenantId } }),
            db.okrObjective.count({ where: { tenantId, status: "achieved" } }),
            db.okrReview.findMany({
                where: { cycle: { tenantId }, status: { in: ["submitted", "approved"] } },
                select: { ratingScore: true },
            }),
            db.performanceImprovementPlan.count({ where: { tenantId, status: "active" } }),
        ]);
        const avgScore = reviews.length > 0
            ? (reviews.reduce((sum, r) => sum + Number(r.ratingScore || 0), 0) / reviews.length).toFixed(1)
            : "0.0";
        const goalCompletionPct = totalObjectives > 0 ? Math.round((achievedObjectives / totalObjectives) * 100) : 0;
        return {
            activeCycles,
            totalObjectives,
            goalCompletionPct,
            averageReviewScore: avgScore,
            totalReviewsSubmitted: reviews.length,
            activePips,
        };
    }
}
exports.PerformanceService = PerformanceService;
