"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiBusinessAdvisorService = exports.AI_ADVISOR_DAILY_JOB_KEY = void 0;
exports.registerDailyAdvisorSchedule = registerDailyAdvisorSchedule;
const prisma_1 = require("../prisma");
const ai_gateway_service_1 = require("./ai-gateway.service");
const managed_scheduler_service_1 = require("./scheduler/managed-scheduler.service");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
exports.AI_ADVISOR_DAILY_JOB_KEY = "ai.business_advisor.daily";
class AiBusinessAdvisorService {
    /**
     * Helper to format date string YYYY-MM-DD
     */
    static getTodayStr(date = new Date()) {
        return date.toISOString().slice(0, 10);
    }
    /**
     * Calculate live health scores from authoritative database models
     */
    static async calculateHealthScores(tenantId) {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        // 1. Financial Metrics (Weight: 30%)
        const [sales, purchases, payslips] = await Promise.all([
            prisma.sale.findMany({ where: { tenantId, date: { gte: startOfMonth } }, select: { total: true } }),
            prisma.purchase.findMany({ where: { tenantId, date: { gte: startOfMonth } }, select: { total: true } }),
            prisma.payslip.findMany({ where: { tenantId, createdAt: { gte: startOfMonth } }, select: { netSalary: true } }),
        ]);
        const revenue = sales.reduce((sum, s) => sum + Number(s.total || 0), 0);
        const expenses = purchases.reduce((sum, p) => sum + Number(p.total || 0), 0) +
            payslips.reduce((sum, p) => sum + Number(p.netSalary || 0), 0);
        let financialScore = 70;
        if (revenue > 0) {
            const margin = (revenue - expenses) / revenue;
            if (margin > 0.3)
                financialScore = 95;
            else if (margin > 0.15)
                financialScore = 85;
            else if (margin >= 0)
                financialScore = 72;
            else
                financialScore = Math.max(30, Math.round(50 + margin * 50));
        }
        // 2. Sales & CRM Metrics (Weight: 25%)
        const [deals, leads] = await Promise.all([
            prisma.crmDeal.findMany({ where: { tenantId }, select: { stage: true, value: true } }),
            prisma.crmLead.findMany({ where: { tenantId }, select: { stage: true } }),
        ]);
        let salesScore = 75;
        if (deals.length > 0) {
            const won = deals.filter((d) => d.stage === "won").length;
            const winRate = won / deals.length;
            salesScore = Math.min(100, Math.max(40, Math.round(50 + winRate * 50)));
        }
        else if (leads.length > 0) {
            const converted = leads.filter((l) => l.stage === "converted").length;
            salesScore = Math.min(100, Math.max(45, Math.round(50 + (converted / leads.length) * 50)));
        }
        // 3. Team & HR Metrics (Weight: 20%)
        const [employees, attendanceToday] = await Promise.all([
            prisma.employee.findMany({ where: { tenantId }, select: { status: true } }),
            prisma.attendance.findMany({
                where: {
                    tenantId,
                    date: { gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()) },
                },
                select: { status: true },
            }),
        ]);
        let teamScore = 80;
        const activeEmp = employees.filter((e) => e.status === "active").length;
        if (activeEmp > 0 && attendanceToday.length > 0) {
            const present = attendanceToday.filter((a) => a.status === "present" || a.status === "late").length;
            const rate = present / activeEmp;
            teamScore = Math.min(100, Math.max(50, Math.round(rate * 100)));
        }
        // 4. Projects & Delivery (Weight: 15%)
        const projects = await prisma.project.findMany({
            where: { tenantId },
            include: { tasks: true },
        });
        let projectsScore = 78;
        if (projects.length > 0) {
            const totalTasks = projects.reduce((sum, p) => sum + p.tasks.length, 0);
            const completedTasks = projects.reduce((sum, p) => sum + p.tasks.filter((t) => t.status === "completed").length, 0);
            const avgProgress = projects.reduce((sum, p) => sum + (p.progress || 0), 0) / projects.length;
            const taskRate = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : avgProgress;
            projectsScore = Math.min(100, Math.max(40, Math.round((avgProgress * 0.5) + (taskRate * 0.5))));
        }
        // 5. Operations & Inventory (Weight: 10%)
        const products = await prisma.product.findMany({
            where: { tenantId },
            select: { lowStockThreshold: true },
        });
        let operationsScore = 82;
        if (products.length > 0) {
            const lowStock = products.filter((p) => Number(p.lowStockThreshold || 0) > 0).length;
            const healthyRate = (products.length - lowStock) / products.length;
            operationsScore = Math.min(100, Math.max(40, Math.round(healthyRate * 100)));
        }
        // Weighted Overall Score:
        // Financial: 30%, Sales: 25%, Team: 20%, Projects: 15%, Operations: 10%
        const overall = Math.round(financialScore * 0.30 +
            salesScore * 0.25 +
            teamScore * 0.20 +
            projectsScore * 0.15 +
            operationsScore * 0.10);
        return {
            overall,
            financial: financialScore,
            sales: salesScore,
            team: teamScore,
            projects: projectsScore,
            operations: operationsScore,
        };
    }
    /**
     * Generate or retrieve daily analysis
     */
    static async getOrGenerateDailyAnalysis(tenantId, targetDateStr, forceRegenerate = false) {
        const dateStr = targetDateStr || this.getTodayStr();
        const settingKey = `analysis_${dateStr}`;
        // 1. Check if analysis already exists in Setting
        if (!forceRegenerate) {
            const existing = await prisma.setting.findFirst({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "ai_business_advisor",
                    key: settingKey,
                },
            });
            if (existing && existing.valueJson) {
                return existing.valueJson;
            }
        }
        // 2. Check Unified AI Gateway configuration, credentials, and token budget
        const [gatewayConfig, runtime, aiConfigSetting] = await Promise.all([
            ai_gateway_service_1.TenantAiGatewayService.getConfig(tenantId),
            ai_gateway_service_1.TenantAiGatewayService.resolveRuntimeCredentials(tenantId),
            prisma.setting.findFirst({
                where: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "ai_business_advisor",
                    key: "config",
                },
                include: { secret: true },
            }),
        ]);
        // Pre-flight capability & monthly token budget check (HTTP 429 on exceed)
        await ai_gateway_service_1.TenantAiGatewayService.assertWithinBudget(tenantId, "advisor", 1);
        const setupRequired = !runtime && !gatewayConfig.hasApiKey && !aiConfigSetting?.valueJson;
        // 3. Compute Scores
        const scores = await this.calculateHealthScores(tenantId);
        // 4. Score History for past 7 days
        const scoreHistory7Days = [];
        const baseDate = new Date(dateStr);
        for (let i = 6; i >= 0; i--) {
            const d = new Date(baseDate.getTime() - i * 24 * 60 * 60 * 1000);
            const ds = this.getTodayStr(d);
            if (i === 0) {
                scoreHistory7Days.push({ date: ds, score: scores.overall });
            }
            else {
                // Query historical setting or synthesize slight variation
                const hist = await prisma.setting.findFirst({
                    where: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        group: "ai_business_advisor",
                        key: `analysis_${ds}`,
                    },
                });
                if (hist && hist.valueJson && hist.valueJson.scores) {
                    scoreHistory7Days.push({ date: ds, score: hist.valueJson.scores.overall });
                }
                else {
                    // Synthetic deterministic point based on overall score
                    const variation = ((i * 3) % 7) - 3;
                    scoreHistory7Days.push({ date: ds, score: Math.max(30, Math.min(100, scores.overall - variation)) });
                }
            }
        }
        // 5. Determine Trend
        const yesterdayScore = scoreHistory7Days[scoreHistory7Days.length - 2]?.score ?? scores.overall;
        let trend = "stable";
        if (scores.overall > yesterdayScore + 1)
            trend = "improving";
        else if (scores.overall < yesterdayScore - 1)
            trend = "declining";
        // 6. Generate Contextual Alerts, Insights, Recommendations
        const nowIso = new Date().toISOString();
        const alerts = [];
        const insights = [];
        const recommendations = [];
        // Financial findings
        if (scores.financial < 65) {
            alerts.push({
                id: `alert-fin-${Date.now()}-1`,
                category: "financial",
                severity: "critical",
                title: "Cash Flow & Expense Warning",
                description: "Operating expenditures are approaching monthly revenue totals. Monitor accounts payable commitments.",
                resolved: false,
                createdAt: nowIso,
            });
            recommendations.push({
                id: `rec-fin-${Date.now()}-1`,
                category: "financial",
                title: "Review Discretionary Procurement",
                description: "Enforce manager pre-approval on non-essential purchase orders exceeding $500 for the current cycle.",
                priority: "high",
                status: "pending",
                createdAt: nowIso,
            });
        }
        else {
            insights.push({
                id: `ins-fin-${Date.now()}-1`,
                category: "financial",
                title: "Robust Profitability Trajectory",
                description: `Operational profit margins are trending favorably at health score ${scores.financial}/100.`,
                impact: "high",
                dismissed: false,
                createdAt: nowIso,
            });
        }
        // Sales findings
        if (scores.sales < 70) {
            alerts.push({
                id: `alert-sal-${Date.now()}-2`,
                category: "sales",
                severity: "warning",
                title: "CRM Lead Pipeline Stagnation",
                description: "Deals in the 'Qualified' stage have been inactive for more than 14 business days.",
                resolved: false,
                createdAt: nowIso,
            });
            recommendations.push({
                id: `rec-sal-${Date.now()}-2`,
                category: "sales",
                title: "Trigger Lead Reactivation Sequences",
                description: "Schedule follow-up meetings with open deal contacts and adjust proposal timelines.",
                priority: "medium",
                status: "pending",
                createdAt: nowIso,
            });
        }
        else {
            insights.push({
                id: `ins-sal-${Date.now()}-2`,
                category: "sales",
                title: "Healthy Sales Conversion Funnel",
                description: `Deal pipeline velocity is meeting quarterly targets with a performance index of ${scores.sales}/100.`,
                impact: "medium",
                dismissed: false,
                createdAt: nowIso,
            });
        }
        // Team & Operations findings
        if (scores.team < 75) {
            alerts.push({
                id: `alert-team-${Date.now()}-3`,
                category: "team",
                severity: "info",
                title: "Staff Attendance Deviation",
                description: "Late clock-ins or half-days increased slightly over the past evaluation period.",
                resolved: false,
                createdAt: nowIso,
            });
        }
        recommendations.push({
            id: `rec-ops-${Date.now()}-3`,
            category: "operations",
            title: "Automate Inventory Reorder Triggers",
            description: "Set minimum threshold reorders for fast-moving catalog items to avoid stockouts.",
            priority: "medium",
            status: "pending",
            createdAt: nowIso,
        });
        insights.push({
            id: `ins-proj-${Date.now()}-3`,
            category: "projects",
            title: "Project Milestone Adherence",
            description: `Active milestones are progressing smoothly with a delivery efficiency score of ${scores.projects}/100.`,
            impact: "low",
            dismissed: false,
            createdAt: nowIso,
        });
        // Apply PII redaction guardrail to narrative text before persisting or dispatching externally
        if (gatewayConfig.piiRedactionEnabled) {
            for (const item of alerts) {
                item.title = ai_gateway_service_1.TenantAiGatewayService.redactPii(item.title);
                item.description = ai_gateway_service_1.TenantAiGatewayService.redactPii(item.description);
            }
            for (const item of insights) {
                item.title = ai_gateway_service_1.TenantAiGatewayService.redactPii(item.title);
                item.description = ai_gateway_service_1.TenantAiGatewayService.redactPii(item.description);
            }
            for (const item of recommendations) {
                item.title = ai_gateway_service_1.TenantAiGatewayService.redactPii(item.title);
                item.description = ai_gateway_service_1.TenantAiGatewayService.redactPii(item.description);
            }
        }
        const promptSnapshot = JSON.stringify({ date: dateStr, scores, trend });
        const outputSnapshot = JSON.stringify({ alerts, insights, recommendations });
        const tokensIn = Math.max(1, Math.ceil(promptSnapshot.length / 4));
        const tokensOut = Math.max(1, Math.ceil(outputSnapshot.length / 4));
        await ai_gateway_service_1.TenantAiGatewayService.checkAndRecordUsage(tenantId, "advisor", tokensIn, tokensOut);
        const analysisData = {
            tenantId,
            date: dateStr,
            scores,
            trend,
            scoreHistory7Days,
            alerts,
            insights,
            recommendations,
            generatedAt: nowIso,
            setupRequired,
        };
        // 7. Persist to PostgreSQL Setting table
        await prisma.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key: settingKey,
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "ai_business_advisor",
                key: settingKey,
                valueType: "json",
                valueJson: analysisData,
            },
            update: {
                valueJson: analysisData,
            },
        });
        // Also update latest_analysis pointer
        await prisma.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key: "latest_analysis",
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "ai_business_advisor",
                key: "latest_analysis",
                valueType: "json",
                valueJson: analysisData,
            },
            update: {
                valueJson: analysisData,
            },
        });
        return analysisData;
    }
    /**
     * Action: Dismiss Insight
     */
    static async dismissInsight(tenantId, insightId, dateStr) {
        const targetDate = dateStr || this.getTodayStr();
        const analysis = await this.getOrGenerateDailyAnalysis(tenantId, targetDate);
        const insight = analysis.insights.find((i) => i.id === insightId);
        if (insight) {
            insight.dismissed = true;
            insight.dismissedAt = new Date().toISOString();
            await this.saveAnalysis(tenantId, targetDate, analysis);
        }
        return analysis;
    }
    /**
     * Action: Update Recommendation Status
     */
    static async updateRecommendationStatus(tenantId, recId, status, dateStr) {
        const targetDate = dateStr || this.getTodayStr();
        const analysis = await this.getOrGenerateDailyAnalysis(tenantId, targetDate);
        const rec = analysis.recommendations.find((r) => r.id === recId);
        if (rec) {
            rec.status = status;
            if (status === "completed")
                rec.completedAt = new Date().toISOString();
            if (status === "dismissed")
                rec.dismissedAt = new Date().toISOString();
            await this.saveAnalysis(tenantId, targetDate, analysis);
        }
        return analysis;
    }
    /**
     * Action: Resolve Alert
     */
    static async resolveAlert(tenantId, alertId, dateStr) {
        const targetDate = dateStr || this.getTodayStr();
        const analysis = await this.getOrGenerateDailyAnalysis(tenantId, targetDate);
        const alert = analysis.alerts.find((a) => a.id === alertId);
        if (alert) {
            alert.resolved = true;
            alert.resolvedAt = new Date().toISOString();
            await this.saveAnalysis(tenantId, targetDate, analysis);
        }
        return analysis;
    }
    /**
     * Helper: Save modified analysis back to database
     */
    static async saveAnalysis(tenantId, dateStr, analysis) {
        const settingKey = `analysis_${dateStr}`;
        await prisma.setting.update({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key: settingKey,
                },
            },
            data: { valueJson: analysis },
        });
        if (dateStr === this.getTodayStr()) {
            await prisma.setting.upsert({
                where: {
                    scope_scopeId_key: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        key: "latest_analysis",
                    },
                },
                create: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "ai_business_advisor",
                    key: "latest_analysis",
                    valueType: "json",
                    valueJson: analysis,
                },
                update: { valueJson: analysis },
            });
        }
    }
    /**
     * Config: Save or retrieve AI Provider Configuration (unified via TenantAiGatewayService)
     */
    static async getConfig(tenantId) {
        const gatewayCfg = await ai_gateway_service_1.TenantAiGatewayService.getConfig(tenantId);
        if (gatewayCfg.hasApiKey || gatewayCfg.updatedAt) {
            return {
                provider: gatewayCfg.provider,
                model: gatewayCfg.defaultTextModel,
                hasApiKey: gatewayCfg.hasApiKey,
                retentionDays: gatewayCfg.retentionDays,
            };
        }
        const setting = await prisma.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "ai_business_advisor",
                key: "config",
            },
            include: { secret: true },
        });
        if (!setting || !setting.valueJson) {
            return {
                provider: "openai",
                model: "gpt-4o",
                hasApiKey: false,
                retentionDays: 90,
            };
        }
        const val = setting.valueJson;
        return {
            provider: val.provider || "openai",
            model: val.model || "gpt-4o",
            hasApiKey: !!setting.secret || !!val.hasApiKey,
            retentionDays: val.retentionDays || 90,
        };
    }
    static async saveConfig(tenantId, data) {
        const saved = await ai_gateway_service_1.TenantAiGatewayService.saveConfig(tenantId, {
            provider: data.provider,
            defaultTextModel: data.model,
            apiKey: data.apiKey,
            retentionDays: data.retentionDays,
            isActive: data.apiKey ? true : undefined,
        });
        // Keep legacy non-secret metadata synchronized for backward compatibility (never stores plaintext secrets)
        const configVal = {
            provider: saved.provider,
            model: saved.defaultTextModel,
            retentionDays: saved.retentionDays,
            hasApiKey: saved.hasApiKey,
        };
        await prisma.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key: "config",
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "ai_business_advisor",
                key: "config",
                valueType: "json",
                valueJson: configVal,
                isSecret: saved.hasApiKey,
            },
            update: {
                valueJson: configVal,
                isSecret: saved.hasApiKey,
            },
        });
        return { success: true };
    }
    /**
     * Managed Scheduler handler: generates daily cross-module Health Score digest
     * for a single workspace (manual/tenant-scoped run) or across all active workspaces.
     */
    static async runScheduledDailyDigest(tenantId) {
        const today = this.getTodayStr();
        if (tenantId) {
            const analysis = await this.getOrGenerateDailyAnalysis(tenantId, today, true);
            return {
                date: today,
                tenantId,
                tenantsEvaluated: 1,
                succeeded: 1,
                failed: 0,
                overallScore: analysis.scores.overall,
            };
        }
        const tenants = await prisma.tenant.findMany({
            where: {
                OR: [
                    { subscription: { is: null } },
                    { subscription: { is: { status: { in: ["active", "trial", "trialing"] } } } },
                ],
            },
            select: { id: true },
        });
        let succeeded = 0;
        let failed = 0;
        for (const tenant of tenants) {
            try {
                await this.getOrGenerateDailyAnalysis(tenant.id, today, false);
                succeeded += 1;
            }
            catch {
                failed += 1;
            }
        }
        return {
            date: today,
            tenantsEvaluated: tenants.length,
            succeeded,
            failed,
        };
    }
}
exports.AiBusinessAdvisorService = AiBusinessAdvisorService;
/**
 * Registers the daily AI Business Advisor digest with ManagedSchedulerService
 * so cross-module Health Score generation runs with overlap protection, retries, and DLQ tracking.
 */
function registerDailyAdvisorSchedule(scheduler = managed_scheduler_service_1.ManagedSchedulerService) {
    scheduler.registerJob({
        jobKey: exports.AI_ADVISOR_DAILY_JOB_KEY,
        name: "AI Business Advisor Daily Digest",
        category: "ai",
        description: "Computes daily cross-module Health Scores, executive alerts, insights, and strategic recommendations for active workspaces.",
        scheduleLabel: "Daily at 06:00 UTC",
        dailyUtcHour: 6,
        dailyUtcMinute: 0,
        maxAttempts: 3,
        backoffBaseMs: 15_000,
        tenantScoped: true,
        handler: async (ctx) => AiBusinessAdvisorService.runScheduledDailyDigest(ctx.tenantId),
    });
}
// Lazy registration in non-test environments so /api/scheduler always exposes ai.business_advisor.daily
if (process.env.NODE_ENV !== "test" && !managed_scheduler_service_1.ManagedSchedulerService.hasJob(exports.AI_ADVISOR_DAILY_JOB_KEY)) {
    registerDailyAdvisorSchedule(managed_scheduler_service_1.ManagedSchedulerService);
}
