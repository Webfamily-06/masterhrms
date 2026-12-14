"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StrategyStudioService = exports.InMemoryStrategyDocumentStore = exports.PrismaStrategyDocumentStore = exports.STRATEGY_SETTING_KEY = exports.STRATEGY_SETTING_GROUP = exports.StrategyStudioError = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const audit_service_1 = require("./audit.service");
const outbox_service_1 = require("./outbox.service");
const ai_gateway_service_1 = require("./ai-gateway.service");
class StrategyStudioError extends Error {
    statusCode;
    status;
    code;
    constructor(message, statusCode = 400, code = "STRATEGY_STUDIO_ERROR") {
        super(message);
        this.name = "StrategyStudioError";
        this.statusCode = statusCode;
        this.status = statusCode;
        this.code = code;
    }
}
exports.StrategyStudioError = StrategyStudioError;
exports.STRATEGY_SETTING_GROUP = "strategy_studio";
exports.STRATEGY_SETTING_KEY = "documents";
const FRAMEWORK_CATALOG = [
    {
        matrixType: "swot",
        shortLabel: "SWOT",
        title: "SWOT Strategic Analysis",
        description: "Evaluate internal Strengths & Weaknesses alongside external Opportunities & Threats.",
        icon: "ph-squares-four",
        aliases: [],
        replacesWorkdoSkus: ["SWOT"],
        gridColumns: 2,
        categories: [
            {
                key: "strengths",
                label: "Strengths (Internal)",
                description: "Core organizational advantages, proprietary capabilities, and high-performing teams.",
                placeholder: "e.g., High engineering retention and unified HRMS+ERP operating stack...",
                accent: "success",
            },
            {
                key: "weaknesses",
                label: "Weaknesses (Internal)",
                description: "Capability gaps, operational bottlenecks, and internal resource constraints.",
                placeholder: "e.g., High payroll ratio in emerging regional offices...",
                accent: "warning",
            },
            {
                key: "opportunities",
                label: "Opportunities (External)",
                description: "Market expansion avenues, underserved segments, and strategic partnerships.",
                placeholder: "e.g., Mid-market demand for automated workforce compliance...",
                accent: "info",
            },
            {
                key: "threats",
                label: "Threats (External)",
                description: "Competitive pressures, regulatory changes, and macroeconomic headwinds.",
                placeholder: "e.g., Aggressive pricing by legacy ERP vendors...",
                accent: "danger",
            },
        ],
    },
    {
        matrixType: "pestel",
        shortLabel: "PESTEL",
        title: "PESTEL & PEST Macro Analysis",
        description: "Analyze Political, Economic, Social, Technological, Environmental, and Legal forces (consolidates PESTEL + PEST).",
        icon: "ph-globe-hemisphere-west",
        aliases: ["pest"],
        replacesWorkdoSkus: ["PESTEL", "PEST"],
        gridColumns: 3,
        categories: [
            {
                key: "political",
                label: "Political",
                description: "Government policies, fiscal incentives, trade rules, and public sector stability.",
                placeholder: "e.g., Tax policies, trade tariffs, labor policy shifts...",
                accent: "primary",
            },
            {
                key: "economic",
                label: "Economic",
                description: "Inflation, interest rates, wage dynamics, FX movements, and enterprise IT budgets.",
                placeholder: "e.g., Wage inflation trends, currency volatility, SaaS spend...",
                accent: "success",
            },
            {
                key: "social",
                label: "Social",
                description: "Demographics, hybrid work expectations, workforce mobility, and talent attitudes.",
                placeholder: "e.g., Shift toward hybrid scheduling and skills-based hiring...",
                accent: "purple",
            },
            {
                key: "technological",
                label: "Technological",
                description: "AI adoption, workflow automation, cloud infrastructure, and cybersecurity.",
                placeholder: "e.g., Generative AI copilots and biometric cloud attendance...",
                accent: "info",
            },
            {
                key: "environmental",
                label: "Environmental",
                description: "ESG mandates, carbon disclosure requirements, and sustainable operations.",
                placeholder: "e.g., Paperless payroll and ESG compliance reporting...",
                accent: "warning",
            },
            {
                key: "legal",
                label: "Legal",
                description: "Employment statutes, data residency, statutory payroll filings, and privacy laws.",
                placeholder: "e.g., Statutory labor codes, GDPR/DPDP data protection...",
                accent: "danger",
            },
        ],
    },
    {
        matrixType: "porter-five-forces",
        shortLabel: "Porter's 5 Forces",
        title: "Porter's Five Forces Analysis",
        description: "Assess industry attractiveness and structural profitability across five competitive forces.",
        icon: "ph-shield-chevron",
        aliases: ["porters-five-forces"],
        replacesWorkdoSkus: ["Porter's Five Forces"],
        gridColumns: 3,
        categories: [
            {
                key: "competitive_rivalry",
                label: "Competitive Rivalry",
                description: "Intensity of competition among existing industry incumbents and pricing pressure.",
                placeholder: "e.g., Crowded mid-market HR software landscape with low switching friction...",
                accent: "danger",
            },
            {
                key: "threat_of_new_entrants",
                label: "Threat of New Entrants",
                description: "Barriers to entry, capital requirements, compliance moats, and distribution access.",
                placeholder: "e.g., AI-native point solutions entering payroll and recruiting niches...",
                accent: "warning",
            },
            {
                key: "bargaining_power_of_suppliers",
                label: "Bargaining Power of Suppliers",
                description: "Dependency on cloud infrastructure, AI model providers, and specialized talent.",
                placeholder: "e.g., Concentration in hyperscaler cloud hosting and LLM token pricing...",
                accent: "purple",
            },
            {
                key: "bargaining_power_of_buyers",
                label: "Bargaining Power of Buyers",
                description: "Customer price sensitivity, multi-year procurement leverage, and SLA expectations.",
                placeholder: "e.g., Enterprise CFOs consolidating SaaS vendors to reduce seat spend...",
                accent: "info",
            },
            {
                key: "threat_of_substitutes",
                label: "Threat of Substitutes",
                description: "Alternative ways customers solve the underlying job-to-be-done.",
                placeholder: "e.g., Spreadsheets, BPO payroll outsourcers, or generic ERP suites...",
                accent: "slate",
            },
        ],
    },
    {
        matrixType: "mckinsey-7s",
        shortLabel: "McKinsey 7-S",
        title: "McKinsey 7-S Organizational Alignment",
        description: "Align hard structural elements (Strategy, Structure, Systems) with soft cultural elements (Shared Values, Style, Staff, Skills).",
        icon: "ph-circles-seven",
        aliases: [],
        replacesWorkdoSkus: ["McKinsey 7-S"],
        gridColumns: 3,
        categories: [
            {
                key: "strategy",
                label: "Strategy (Hard)",
                description: "Long-term plan to build and defend sustainable competitive advantage.",
                placeholder: "e.g., Consolidate point tools into a unified enterprise suite...",
                accent: "primary",
            },
            {
                key: "structure",
                label: "Structure (Hard)",
                description: "Reporting lines, departmental span of control, and cross-functional pods.",
                placeholder: "e.g., Matrixed engineering and customer delivery departments...",
                accent: "info",
            },
            {
                key: "systems",
                label: "Systems (Hard)",
                description: "Core operating procedures, OKR cadences, payroll runs, and governance controls.",
                placeholder: "e.g., Automated quarterly OKR check-ins and payroll verification...",
                accent: "slate",
            },
            {
                key: "shared_values",
                label: "Shared Values (Soft)",
                description: "Foundational mission, ethics, customer obsession, and cultural pillars.",
                placeholder: "e.g., Security-first reliability and transparent workforce accountability...",
                accent: "purple",
            },
            {
                key: "style",
                label: "Style (Soft)",
                description: "Executive leadership behaviors, decision velocity, and feedback norms.",
                placeholder: "e.g., Data-driven weekly reviews with autonomous department leads...",
                accent: "warning",
            },
            {
                key: "staff",
                label: "Staff (Soft)",
                description: "Workforce capacity, hiring velocity, role coverage, and succession bench.",
                placeholder: "e.g., Expanding solution architects and domain compliance leads...",
                accent: "success",
            },
            {
                key: "skills",
                label: "Skills (Soft)",
                description: "Distinctive institutional competencies and technical mastery.",
                placeholder: "e.g., Multi-tenant SaaS security engineering and statutory payroll logic...",
                accent: "danger",
            },
        ],
    },
    {
        matrixType: "business-model-canvas",
        shortLabel: "Business Model Canvas",
        title: "Business Model Canvas (Osterwalder)",
        description: "Map all 9 building blocks of value creation, delivery, customer economics, and revenue capture.",
        icon: "ph-grid-nine",
        aliases: ["bmc", "business-model"],
        replacesWorkdoSkus: ["Business Model"],
        gridColumns: 3,
        categories: [
            {
                key: "key_partners",
                label: "Key Partners",
                description: "Strategic alliances, payroll/bank partners, resellers, and technology suppliers.",
                placeholder: "e.g., Payment gateway networks, statutory auditors, regional VARs...",
                accent: "slate",
            },
            {
                key: "key_activities",
                label: "Key Activities",
                description: "Mission-critical execution activities required to deliver the value proposition.",
                placeholder: "e.g., Platform R&D, tenant onboarding, compliance automation...",
                accent: "primary",
            },
            {
                key: "key_resources",
                label: "Key Resources",
                description: "Human talent, intellectual property, data telemetry, and cloud infrastructure.",
                placeholder: "e.g., Unified HRMS+ERP codebase and cross-functional engineering team...",
                accent: "info",
            },
            {
                key: "value_propositions",
                label: "Value Propositions",
                description: "Differentiated customer outcomes solving high-value operational pain points.",
                placeholder: "e.g., Single-tenant-isolated workforce, payroll, and ERP operating suite...",
                accent: "purple",
            },
            {
                key: "customer_relationships",
                label: "Customer Relationships",
                description: "Self-serve onboarding, dedicated CSMs, executive QBRs, and community support.",
                placeholder: "e.g., Guided enterprise deployment with quarterly executive reviews...",
                accent: "warning",
            },
            {
                key: "channels",
                label: "Channels",
                description: "Acquisition, evaluation, purchase, and expansion distribution paths.",
                placeholder: "e.g., Direct enterprise sales, partner referrals, self-serve marketplace...",
                accent: "info",
            },
            {
                key: "customer_segments",
                label: "Customer Segments",
                description: "Target company sizes, verticals, and economic buyer personas.",
                placeholder: "e.g., Multi-branch SMEs and mid-market enterprises (100-2,000 staff)...",
                accent: "success",
            },
            {
                key: "cost_structure",
                label: "Cost Structure",
                description: "Fixed and variable cost drivers including payroll, cloud compute, and CAC.",
                placeholder: "e.g., Engineering payroll, cloud database hosting, partner commissions...",
                accent: "danger",
            },
            {
                key: "revenue_streams",
                label: "Revenue Streams",
                description: "Per-seat SaaS subscriptions, modular add-on suites, and enterprise SLAs.",
                placeholder: "e.g., Annual per-employee subscriptions plus vertical suite add-ons...",
                accent: "success",
            },
        ],
    },
    {
        matrixType: "business-plan",
        shortLabel: "Business Plan",
        title: "Executive Business Plan",
        description: "Structure company strategy, market opportunity, org & headcount plan, operations, financials, and execution milestones.",
        icon: "ph-briefcase",
        aliases: [],
        replacesWorkdoSkus: ["Business Plan"],
        gridColumns: 3,
        categories: [
            {
                key: "executive_summary",
                label: "Executive Summary",
                description: "Strategic thesis, mission statement, and top-line 12-month goals.",
                placeholder: "e.g., Capture 25% YoY ARR growth while holding healthy operating margins...",
                accent: "primary",
            },
            {
                key: "market_analysis",
                label: "Market Analysis",
                description: "TAM/SAM/SOM sizing, buyer trends, and competitive whitespace.",
                placeholder: "e.g., Consolidating fragmented HR/finance tooling in growing enterprises...",
                accent: "info",
            },
            {
                key: "org_headcount_plan",
                label: "Org & Headcount Plan",
                description: "Departmental hiring roadmap, span-of-control targets, and capability investments.",
                placeholder: "e.g., Scale product engineering and customer success pods based on revenue/head...",
                accent: "purple",
            },
            {
                key: "operations",
                label: "Operations",
                description: "Delivery workflows, SLA governance, security controls, and vendor processes.",
                placeholder: "e.g., Zero-downtime release pipelines and managed background job monitoring...",
                accent: "slate",
            },
            {
                key: "financial_projections",
                label: "Financial Projections",
                description: "Revenue forecasts, payroll ratio guardrails, gross margin, and runway targets.",
                placeholder: "e.g., Maintain payroll-to-revenue below 45% with positive monthly operating margin...",
                accent: "success",
            },
            {
                key: "milestones",
                label: "Milestones",
                description: "Time-bound executive deliverables, launch gates, and board checkpoints.",
                placeholder: "e.g., Q2 launch of unified marketplace suites; Q4 SOC2 readiness audit...",
                accent: "warning",
            },
        ],
    },
    {
        matrixType: "marketing-plan",
        shortLabel: "Marketing Plan",
        title: "Go-to-Market & Marketing Plan",
        description: "Define target buyer personas, value positioning, demand channels, campaign calendar, and marketing KPIs.",
        icon: "ph-megaphone",
        aliases: [],
        replacesWorkdoSkus: ["Marketing Plan"],
        gridColumns: 3,
        categories: [
            {
                key: "target_personas",
                label: "Target Personas",
                description: "Decision-makers, champions, pain points, and buying criteria.",
                placeholder: "e.g., VP of People Operations & CFOs at 100-1,000 employee companies...",
                accent: "purple",
            },
            {
                key: "positioning",
                label: "Positioning",
                description: "Category narrative, competitive differentiation, and proof points.",
                placeholder: "e.g., One unified platform replacing 9+ disconnected HR and planning tools...",
                accent: "primary",
            },
            {
                key: "channels",
                label: "Channels",
                description: "Organic SEO, executive webinars, partner co-marketing, and outbound ABM.",
                placeholder: "e.g., LinkedIn executive demand gen, partner webinars, interactive demos...",
                accent: "info",
            },
            {
                key: "campaign_calendar",
                label: "Campaign Calendar",
                description: "Quarterly launches, seasonal compliance pushes, and product release moments.",
                placeholder: "e.g., Q1 Statutory Payroll Readiness Campaign; Q2 Suite Consolidation Launch...",
                accent: "warning",
            },
            {
                key: "budget_kpis",
                label: "Budget & KPIs",
                description: "Pipeline targets, CAC payback ceiling, MQL-to-SQL conversion, and ROI.",
                placeholder: "e.g., Target CAC payback < 9 months and 3.5x pipeline-to-spend ratio...",
                accent: "success",
            },
        ],
    },
    {
        matrixType: "planning-roadmap",
        shortLabel: "Strategic Planning",
        title: "Strategic Planning & Charters Roadmap",
        description: "Orchestrate time-bound executive challenges, strategic initiatives, owners, target quarters, and charter status.",
        icon: "ph-compass",
        aliases: ["planning", "strategic-planning"],
        replacesWorkdoSkus: ["Planning"],
        gridColumns: 3,
        categories: [
            {
                key: "challenges",
                label: "Challenges",
                description: "Time-bound organizational problems or strategic opportunities requiring charters.",
                placeholder: "e.g., Reduce cross-branch onboarding cycle time by 40% before Q3...",
                accent: "danger",
            },
            {
                key: "strategic_initiatives",
                label: "Strategic Initiatives",
                description: "Funded multi-department charters and transformational programs.",
                placeholder: "e.g., Roll out unified Strategy Studio & OKR cascade across all departments...",
                accent: "primary",
            },
            {
                key: "owners",
                label: "Owners",
                description: "Accountable executive sponsors and department heads (role/team level).",
                placeholder: "e.g., VP Operations, Head of Engineering, People Ops Director...",
                accent: "purple",
            },
            {
                key: "target_quarters",
                label: "Target Quarters",
                description: "Delivery horizon, stage-gate reviews, and sequencing dependencies.",
                placeholder: "e.g., Q1 Discovery & Baseline · Q2 Rollout · Q3 Full Adoption Audit...",
                accent: "info",
            },
            {
                key: "status",
                label: "Status",
                description: "Portfolio execution health (Ongoing, On Hold, At Risk, Finished).",
                placeholder: "e.g., Ongoing — 65% of quarterly milestones verified on track...",
                accent: "success",
            },
        ],
    },
];
const FRAMEWORK_BY_KEY = new Map(FRAMEWORK_CATALOG.map((fw) => [fw.matrixType, fw]));
const ALIAS_TO_CANONICAL = {
    swot: "swot",
    pestel: "pestel",
    pest: "pestel",
    "porter-five-forces": "porter-five-forces",
    "porters-five-forces": "porter-five-forces",
    "porter-5-forces": "porter-five-forces",
    "five-forces": "porter-five-forces",
    "mckinsey-7s": "mckinsey-7s",
    mckinsey7s: "mckinsey-7s",
    "7s": "mckinsey-7s",
    "business-model-canvas": "business-model-canvas",
    bmc: "business-model-canvas",
    "business-model": "business-model-canvas",
    "business-plan": "business-plan",
    "marketing-plan": "marketing-plan",
    "planning-roadmap": "planning-roadmap",
    planning: "planning-roadmap",
    "strategic-planning": "planning-roadmap",
    "strategy-planning": "planning-roadmap",
};
function getDb() {
    return prisma_1.rawPrisma || prisma_1.prisma;
}
function clampImpactScore(score) {
    const num = Number(score);
    if (!Number.isFinite(num))
        return 3;
    return Math.min(5, Math.max(1, Math.round(num)));
}
function roundMoney(value) {
    return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}
function formatCompactCurrency(amount) {
    const abs = Math.abs(amount);
    const sign = amount < 0 ? "-" : "";
    if (abs >= 1_000_000)
        return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000)
        return `${sign}${(abs / 1_000).toFixed(1)}K`;
    return `${sign}${Math.round(abs)}`;
}
function normalizeStoredDocument(tenantId, raw) {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string")
        return null;
    let matrixType = "swot";
    try {
        matrixType = StrategyStudioService.normalizeMatrixType(String(raw.matrixType || "swot"));
    }
    catch {
        matrixType = "swot";
    }
    const template = StrategyStudioService.getTemplate(matrixType);
    const rawSections = raw.sections && typeof raw.sections === "object"
        ? raw.sections
        : raw.categories && typeof raw.categories === "object"
            ? raw.categories
            : {};
    const sections = {};
    for (const cat of template.categories) {
        sections[cat.key] = [];
    }
    for (const [k, v] of Object.entries(rawSections)) {
        if (!Array.isArray(v))
            continue;
        sections[k] = v
            .filter((item) => item && typeof item.text === "string" && item.text.trim().length > 0)
            .map((item) => ({
            id: typeof item.id === "string" ? item.id : `item_${crypto_1.default.randomBytes(4).toString("hex")}`,
            category: typeof item.category === "string" ? item.category : k,
            text: item.text.trim(),
            impactScore: clampImpactScore(item.impactScore),
            tags: Array.isArray(item.tags) ? item.tags.map(String) : undefined,
            source: item.source || "manual",
            createdAt: typeof item.createdAt === "string" ? item.createdAt : raw.createdAt || new Date().toISOString(),
            updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : undefined,
        }));
    }
    return {
        id: raw.id,
        tenantId: typeof raw.tenantId === "string" ? raw.tenantId : tenantId,
        matrixType,
        title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : template.title,
        description: typeof raw.description === "string" ? raw.description : undefined,
        sections,
        version: Math.max(1, Number(raw.version) || 1),
        createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
        updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    };
}
/**
 * Durable PostgreSQL persistence backed by tenant-scoped Prisma `Setting` rows
 * (scope = "TENANT", scopeId = tenantId, group = "strategy_studio", key = "documents").
 */
class PrismaStrategyDocumentStore {
    async loadDocuments(tenantId) {
        const db = getDb();
        const setting = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.STRATEGY_SETTING_GROUP,
                key: exports.STRATEGY_SETTING_KEY,
            },
        });
        const raw = setting?.valueJson;
        const rawList = Array.isArray(raw)
            ? raw
            : raw && typeof raw === "object" && Array.isArray(raw.documents)
                ? raw.documents
                : [];
        return rawList
            .map((doc) => normalizeStoredDocument(tenantId, doc))
            .filter((d) => Boolean(d));
    }
    async saveDocuments(tenantId, docs, actorId) {
        const db = getDb();
        const payload = {
            schemaVersion: 2,
            updatedAt: new Date().toISOString(),
            documents: docs,
        };
        await db.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key: exports.STRATEGY_SETTING_KEY,
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.STRATEGY_SETTING_GROUP,
                key: exports.STRATEGY_SETTING_KEY,
                valueType: "json",
                valueJson: payload,
                isSecret: false,
                updatedBy: actorId || null,
            },
            update: {
                group: exports.STRATEGY_SETTING_GROUP,
                valueJson: payload,
                updatedBy: actorId || null,
            },
        });
    }
}
exports.PrismaStrategyDocumentStore = PrismaStrategyDocumentStore;
/**
 * Injectable serialized store for deterministic unit tests and reload verification.
 */
class InMemoryStrategyDocumentStore {
    backing;
    constructor(backing) {
        this.backing = backing || new Map();
    }
    async loadDocuments(tenantId) {
        const serialized = this.backing.get(tenantId);
        if (!serialized)
            return [];
        const parsed = JSON.parse(serialized);
        const list = Array.isArray(parsed) ? parsed : [];
        return list
            .map((doc) => normalizeStoredDocument(tenantId, doc))
            .filter((d) => Boolean(d));
    }
    async saveDocuments(tenantId, docs) {
        this.backing.set(tenantId, JSON.stringify(docs));
    }
    getBackingMap() {
        return this.backing;
    }
}
exports.InMemoryStrategyDocumentStore = InMemoryStrategyDocumentStore;
async function safeAuditLog(params) {
    try {
        await audit_service_1.AuditService.log(params);
    }
    catch {
        // Non-fatal in minimal test environments
    }
}
async function safeOutboxEvent(params) {
    try {
        await outbox_service_1.OutboxService.createOutboxEvent(params);
    }
    catch {
        // Non-fatal in minimal test environments
    }
}
function buildFallbackDraftItems(template, telemetry, sanitizedContext) {
    const headcount = telemetry.workforce.activeHeadcount;
    const deptCount = telemetry.workforce.departmentCount;
    const topDept = telemetry.workforce.departments[0];
    const topDeptLabel = topDept ? `${topDept.departmentName} (${topDept.activeCount} active)` : "core departments";
    const okrActive = telemetry.okrs.activeObjectives;
    const okrAvg = telemetry.okrs.averageProgressPct;
    const revenue = telemetry.financials.monthlyRevenue;
    const payroll = telemetry.financials.monthlyPayroll;
    const marginPct = telemetry.financials.marginPct;
    const payrollRatio = telemetry.financials.payrollToRevenuePct;
    const contextSuffix = sanitizedContext ? ` Focus context: ${sanitizedContext.slice(0, 140)}.` : "";
    const perFramework = {
        swot: {
            strengths: {
                text: `Active workforce base of ${headcount} staff organized across ${deptCount} departments, anchored by ${topDeptLabel}.${contextSuffix}`,
                impactScore: 4,
            },
            weaknesses: {
                text: okrActive > 0 && okrAvg < 70
                    ? `Active OKR progress averages ${okrAvg}% across ${okrActive} objectives, signaling execution alignment friction to resolve.`
                    : `Cross-departmental execution telemetry requires tighter quarterly milestone visibility and capacity balancing across ${deptCount || 1} units.`,
                impactScore: 4,
            },
            opportunities: {
                text: revenue > 0
                    ? `Monthly revenue (${formatCompactCurrency(revenue)}) provides leverage to invest in high-ROI automation and workflow consolidation.${contextSuffix}`
                    : `Expand recurring enterprise revenue streams by packaging core operational workflows into measurable quarterly deliverables.${contextSuffix}`,
                impactScore: 5,
            },
            threats: {
                text: payrollRatio !== null && payrollRatio > 60
                    ? `Payroll represents ${payrollRatio}% of current-month revenue, compressing margin resilience if sales velocity slows.`
                    : `Rising specialized talent costs and competitive pricing pressure require proactive margin and retention guardrails.`,
                impactScore: 4,
            },
        },
        pestel: {
            political: {
                text: `Monitor regional labor, taxation, and enterprise procurement policies affecting a ${headcount}-person organization.${contextSuffix}`,
                impactScore: 3,
            },
            economic: {
                text: marginPct !== null
                    ? `Track wage inflation against current monthly margin after payroll (${marginPct}%) to protect unit economics.`
                    : `Benchmark compensation growth and operating burn against current monthly payroll commitments (${formatCompactCurrency(payroll)}).`,
                impactScore: 5,
            },
            social: {
                text: `Adapt hybrid workforce policies and career progression programs across ${deptCount} departments to strengthen retention.`,
                impactScore: 4,
            },
            technological: {
                text: `Accelerate AI-assisted workflows and self-service operational telemetry to increase output per employee.${contextSuffix}`,
                impactScore: 5,
            },
            environmental: {
                text: `Maintain paperless HR, payroll, and digital document operations to support enterprise ESG vendor requirements.`,
                impactScore: 3,
            },
            legal: {
                text: `Enforce statutory payroll compliance, data privacy redaction, and role-based audit trails across all operational units.`,
                impactScore: 5,
            },
        },
        "porter-five-forces": {
            competitive_rivalry: {
                text: `Differentiate against fragmented point-solution competitors through unified operations and faster execution cadence.${contextSuffix}`,
                impactScore: 5,
            },
            threat_of_new_entrants: {
                text: `Deepen switching moats via integrated workforce, compliance, and historical analytics data across ${deptCount} functions.`,
                impactScore: 4,
            },
            bargaining_power_of_suppliers: {
                text: `Mitigate vendor lock-in across cloud infrastructure and AI providers through multi-provider gateway routing and token budgets.`,
                impactScore: 4,
            },
            bargaining_power_of_buyers: {
                text: `Counter enterprise procurement price sensitivity by quantifying ROI per seat and eliminating redundant third-party tools.`,
                impactScore: 4,
            },
            threat_of_substitutes: {
                text: `Replace manual spreadsheets and outsourced processes with real-time dashboards tied to live OKR attainment (${okrAvg}%).`,
                impactScore: 3,
            },
        },
        "mckinsey-7s": {
            strategy: {
                text: `Align quarterly strategic bets directly to ${okrActive} active OKRs and sustainable operating margin targets.${contextSuffix}`,
                impactScore: 5,
            },
            structure: {
                text: `Review span of control across ${deptCount} departments (${headcount} active staff; largest unit: ${topDeptLabel}).`,
                impactScore: 4,
            },
            systems: {
                text: `Standardize monthly payroll, revenue tracking, and automated governance reviews inside a single source of truth.`,
                impactScore: 4,
            },
            shared_values: {
                text: `Reinforce measurable accountability, customer reliability, and security-by-default across every department.`,
                impactScore: 4,
            },
            style: {
                text: `Adopt data-backed executive reviews using live aggregate HRMS telemetry rather than ad-hoc status decks.`,
                impactScore: 3,
            },
            staff: {
                text: `Prioritize hiring and upskilling in high-leverage roles to maintain healthy revenue-per-employee scaling.`,
                impactScore: 4,
            },
            skills: {
                text: `Invest in cross-functional analytical, automation, and domain compliance capabilities across delivery teams.`,
                impactScore: 4,
            },
        },
        "business-model-canvas": {
            key_partners: {
                text: `Strengthen ecosystem partnerships with payment processors, regional compliance advisors, and channel resellers.`,
                impactScore: 4,
            },
            key_activities: {
                text: `Focus core execution on product reliability, customer onboarding velocity, and OKR delivery (${okrAvg}% avg attainment).`,
                impactScore: 5,
            },
            key_resources: {
                text: `Leverage active team capacity (${headcount} employees across ${deptCount} departments) and proprietary platform IP.`,
                impactScore: 4,
            },
            value_propositions: {
                text: `Deliver measurable cost consolidation and automated governance from a single integrated enterprise workspace.${contextSuffix}`,
                impactScore: 5,
            },
            customer_relationships: {
                text: `Combine guided enterprise onboarding with proactive quarterly health reviews to drive net revenue retention.`,
                impactScore: 4,
            },
            channels: {
                text: `Scale direct enterprise pipeline alongside self-serve add-on discovery and partner-assisted deployments.`,
                impactScore: 4,
            },
            customer_segments: {
                text: `Target multi-department growth companies seeking unified HR, payroll, finance, and strategic planning control.`,
                impactScore: 4,
            },
            cost_structure: {
                text: `Manage primary cost driver—monthly payroll (${formatCompactCurrency(payroll)})—alongside predictable cloud and AI usage ceilings.`,
                impactScore: 5,
            },
            revenue_streams: {
                text: `Grow recurring monthly revenue (${formatCompactCurrency(revenue)} current cycle) through suite expansion and annual commitments.`,
                impactScore: 5,
            },
        },
        "business-plan": {
            executive_summary: {
                text: `Execute disciplined expansion anchored by ${headcount} active staff, ${okrActive} tracked OKRs, and resilient margin governance.${contextSuffix}`,
                impactScore: 5,
            },
            market_analysis: {
                text: `Capture mid-market organizations replacing siloed point tools with unified workforce and financial operating platforms.`,
                impactScore: 4,
            },
            org_headcount_plan: {
                text: `Sequence departmental hiring across ${deptCount} units based on workload capacity and revenue-per-employee thresholds.`,
                impactScore: 4,
            },
            operations: {
                text: `Maintain auditable multi-tenant controls, encrypted credential governance, and automated recurring job observability.`,
                impactScore: 4,
            },
            financial_projections: {
                text: marginPct !== null
                    ? `Protect current monthly margin after payroll (${marginPct}%) while scaling monthly revenue beyond ${formatCompactCurrency(revenue)}.`
                    : `Establish monthly revenue targets that comfortably cover the ${formatCompactCurrency(payroll)} payroll baseline with >= 25% margin.`,
                impactScore: 5,
            },
            milestones: {
                text: `Achieve >= 80% quarterly OKR completion rate (currently ${okrAvg}% across ${okrActive} active objectives) within two quarters.`,
                impactScore: 4,
            },
        },
        "marketing-plan": {
            target_personas: {
                text: `Prioritize COOs, CFOs, and People Ops leaders managing multi-department teams (${headcount}+ headcount profile).${contextSuffix}`,
                impactScore: 5,
            },
            positioning: {
                text: `Position as the unified operating suite eliminating tool sprawl, manual spreadsheets, and disconnected reporting.`,
                impactScore: 5,
            },
            channels: {
                text: `Deploy executive thought leadership, benchmark ROI calculators, partner webinars, and targeted outbound ABM.`,
                impactScore: 4,
            },
            campaign_calendar: {
                text: `Align quarterly demand campaigns to fiscal planning windows, statutory compliance deadlines, and major suite launches.`,
                impactScore: 4,
            },
            budget_kpis: {
                text: `Track pipeline coverage (>= 3x quota), CAC payback (< 12 months), and expansion revenue efficiency.`,
                impactScore: 4,
            },
        },
        "planning-roadmap": {
            challenges: {
                text: `Close execution gaps across ${deptCount} departments while sustaining healthy revenue-to-payroll efficiency.${contextSuffix}`,
                impactScore: 5,
            },
            strategic_initiatives: {
                text: `Launch cross-functional operational excellence charter linking strategy frameworks directly to quarterly OKRs (${okrActive} active).`,
                impactScore: 5,
            },
            owners: {
                text: `Assign executive sponsors and department heads (${topDeptLabel} plus peer leads) as accountable charter owners.`,
                impactScore: 4,
            },
            target_quarters: {
                text: `Q1: Baseline & Charter Sign-off · Q2: Cross-Department Rollout · Q3: KPI Audit & Scale.`,
                impactScore: 4,
            },
            status: {
                text: `Ongoing — live telemetry active (${headcount} staff, ${okrAvg}% avg OKR attainment); ready for quarterly stage-gate review.`,
                impactScore: 3,
            },
        },
    };
    const map = perFramework[template.matrixType];
    return template.categories.map((cat) => {
        const entry = map?.[cat.key];
        return {
            category: cat.key,
            text: entry?.text || `Strategic priority for ${cat.label} aligned to workspace KPIs.${contextSuffix}`,
            impactScore: clampImpactScore(entry?.impactScore ?? 3),
        };
    });
}
function renderDocumentMarkdown(doc, template) {
    const lines = [];
    lines.push(`# ${doc.title}`);
    lines.push("");
    lines.push(`- **Framework:** ${template.title} (\`${doc.matrixType}\`)`);
    lines.push(`- **Version:** v${doc.version}`);
    lines.push(`- **Updated:** ${doc.updatedAt}`);
    if (doc.description) {
        lines.push("");
        lines.push(`> ${doc.description}`);
    }
    lines.push("");
    const labelByKey = new Map(template.categories.map((c) => [c.key, c.label]));
    const orderedKeys = [
        ...template.categories.map((c) => c.key),
        ...Object.keys(doc.sections).filter((k) => !labelByKey.has(k)),
    ];
    for (const key of orderedKeys) {
        const label = labelByKey.get(key) || key.replace(/_/g, " ");
        const items = doc.sections[key] || [];
        lines.push(`## ${label}`);
        if (items.length === 0) {
            lines.push("_No items recorded._");
        }
        else {
            for (const item of items) {
                const score = clampImpactScore(item.impactScore);
                const tagText = item.tags && item.tags.length > 0 ? ` _[${item.tags.join(", ")}]_` : "";
                lines.push(`- ${item.text} **(Impact: ${score}/5)**${tagText}`);
            }
        }
        lines.push("");
    }
    return lines.join("\n").trim() + "\n";
}
function extractJsonDraftItems(rawText, validCategoryKeys) {
    if (!rawText)
        return [];
    const trimmed = rawText.trim();
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
    let parsed = null;
    try {
        parsed = JSON.parse(candidate);
    }
    catch {
        const startBracket = candidate.indexOf("[");
        const endBracket = candidate.lastIndexOf("]");
        if (startBracket >= 0 && endBracket > startBracket) {
            try {
                parsed = JSON.parse(candidate.slice(startBracket, endBracket + 1));
            }
            catch {
                return [];
            }
        }
        else {
            return [];
        }
    }
    const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray(parsed.items)
            ? parsed.items
            : [];
    const valid = [];
    for (const entry of list) {
        if (!entry || typeof entry !== "object")
            continue;
        const category = String(entry.category || "").trim();
        const text = String(entry.text || "").trim();
        if (!validCategoryKeys.has(category) || !text)
            continue;
        valid.push({
            category,
            text: ai_gateway_service_1.TenantAiGatewayService.redactPii(text),
            impactScore: clampImpactScore(entry.impactScore),
        });
    }
    return valid;
}
class StrategyStudioService {
    static store = new PrismaStrategyDocumentStore();
    /**
     * Inject a custom StrategyDocumentStore (used by deterministic unit tests).
     */
    static setStore(customStore) {
        this.store = customStore;
    }
    /**
     * Restore default durable PostgreSQL Prisma Setting store.
     */
    static resetStore() {
        this.store = new PrismaStrategyDocumentStore();
    }
    /**
     * Resolve canonical framework identifier (supports aliases like `pest` -> `pestel`, `bmc` -> `business-model-canvas`).
     */
    static normalizeMatrixType(raw) {
        const cleaned = String(raw || "")
            .trim()
            .toLowerCase();
        const resolved = ALIAS_TO_CANONICAL[cleaned];
        if (!resolved) {
            throw new StrategyStudioError(`Unsupported strategy framework '${raw}'. Supported frameworks: ${FRAMEWORK_CATALOG.map((f) => f.matrixType).join(", ")}.`, 400, "INVALID_FRAMEWORK");
        }
        return resolved;
    }
    /**
     * Return all 8 unified executive strategy framework descriptors consolidating WorkDo's 9 Planning SKUs.
     */
    static getAllFrameworks() {
        return FRAMEWORK_CATALOG.map((fw) => ({
            ...fw,
            aliases: [...fw.aliases],
            replacesWorkdoSkus: [...fw.replacesWorkdoSkus],
            categories: fw.categories.map((c) => ({ ...c })),
        }));
    }
    /**
     * Get complete framework template schema (with clean alias resolution e.g. `pest` -> `pestel`, `bmc` -> `business-model-canvas`).
     */
    static getTemplate(matrixType) {
        const canonical = this.normalizeMatrixType(matrixType);
        const found = FRAMEWORK_BY_KEY.get(canonical);
        if (!found) {
            throw new StrategyStudioError(`Template not found for '${matrixType}'.`, 404, "TEMPLATE_NOT_FOUND");
        }
        return {
            ...found,
            aliases: [...found.aliases],
            replacesWorkdoSkus: [...found.replacesWorkdoSkus],
            categories: found.categories.map((c) => ({ ...c })),
        };
    }
    /**
     * List durable strategy documents scoped strictly to a tenant.
     */
    static async listDocuments(tenantId, matrixType) {
        if (!tenantId || !tenantId.trim()) {
            throw new StrategyStudioError("Valid tenantId is required.", 400, "TENANT_REQUIRED");
        }
        const docs = await this.store.loadDocuments(tenantId);
        const scoped = docs.filter((d) => d.tenantId === tenantId);
        if (matrixType) {
            const canonical = this.normalizeMatrixType(matrixType);
            return scoped.filter((d) => d.matrixType === canonical);
        }
        return scoped;
    }
    /**
     * Fetch a single strategy document by ID scoped strictly to a tenant.
     */
    static async getDocument(tenantId, docId) {
        const docs = await this.listDocuments(tenantId);
        return docs.find((d) => d.id === docId) || null;
    }
    /**
     * Create and durably persist a strategy matrix document from one of the 8 unified templates.
     */
    static async createDocument(tenantId, data, actorId) {
        if (!tenantId || !tenantId.trim()) {
            throw new StrategyStudioError("Valid tenantId is required.", 400, "TENANT_REQUIRED");
        }
        const title = String(data.title || "").trim();
        if (!title) {
            throw new StrategyStudioError("Document title is required.", 400, "TITLE_REQUIRED");
        }
        const template = this.getTemplate(data.matrixType);
        const nowIso = new Date().toISOString();
        const docId = `strat_${Date.now()}_${crypto_1.default.randomBytes(3).toString("hex")}`;
        const sections = {};
        for (const c of template.categories) {
            const incoming = data.initialItems?.[c.key] || [];
            sections[c.key] = incoming
                .filter((i) => i && typeof i.text === "string" && i.text.trim().length > 0)
                .map((i) => ({
                id: i.id || `item_${Date.now()}_${crypto_1.default.randomBytes(2).toString("hex")}`,
                category: c.key,
                text: i.text.trim(),
                impactScore: clampImpactScore(i.impactScore),
                tags: Array.isArray(i.tags) ? i.tags : undefined,
                source: i.source || "manual",
                createdAt: i.createdAt || nowIso,
            }));
        }
        const doc = {
            id: docId,
            tenantId,
            matrixType: template.matrixType,
            title,
            description: data.description?.trim() || undefined,
            sections,
            version: 1,
            createdAt: nowIso,
            updatedAt: nowIso,
        };
        const tenantDocs = await this.store.loadDocuments(tenantId);
        const nextDocs = [doc, ...tenantDocs];
        await this.store.saveDocuments(tenantId, nextDocs, actorId);
        await safeAuditLog({
            tenantId,
            userId: actorId || "system",
            action: "STRATEGY_DOCUMENT_CREATED",
            entityType: "StrategyDocument",
            entityId: docId,
            changes: { matrixType: template.matrixType, title: doc.title },
        });
        await safeOutboxEvent({
            tenantId,
            eventType: "STRATEGY_DOCUMENT_CREATED",
            entityType: "StrategyDocument",
            entityId: docId,
            payload: { tenantId, matrixType: template.matrixType, title: doc.title },
        });
        return doc;
    }
    /**
     * Add an item to a strategy document category and persist durably.
     */
    static async addItem(tenantId, docId, category, item, actorId) {
        const cleanCategory = String(category || "").trim();
        const cleanText = String(item?.text || "").trim();
        if (!cleanCategory || !cleanText) {
            throw new StrategyStudioError("Category and item text are required.", 400, "INVALID_ITEM");
        }
        const docs = await this.store.loadDocuments(tenantId);
        const docIndex = docs.findIndex((d) => d.id === docId && d.tenantId === tenantId);
        if (docIndex === -1) {
            throw new StrategyStudioError("Strategy document not found.", 404, "DOCUMENT_NOT_FOUND");
        }
        const doc = docs[docIndex];
        if (!doc.sections[cleanCategory]) {
            doc.sections[cleanCategory] = [];
        }
        const nowIso = new Date().toISOString();
        const newItem = {
            id: `item_${Date.now()}_${crypto_1.default.randomBytes(2).toString("hex")}`,
            category: cleanCategory,
            text: cleanText,
            impactScore: clampImpactScore(item.impactScore),
            tags: Array.isArray(item.tags) ? item.tags.map(String) : undefined,
            source: "manual",
            createdAt: nowIso,
        };
        doc.sections[cleanCategory].push(newItem);
        doc.version += 1;
        doc.updatedAt = nowIso;
        docs[docIndex] = doc;
        await this.store.saveDocuments(tenantId, docs, actorId);
        await safeAuditLog({
            tenantId,
            userId: actorId || "system",
            action: "STRATEGY_ITEM_ADDED",
            entityType: "StrategyDocument",
            entityId: docId,
            changes: { category: cleanCategory, itemId: newItem.id, impactScore: newItem.impactScore },
        });
        return doc;
    }
    /**
     * Backward-compatible alias for `addItem`.
     */
    static async updateCategoryItem(tenantId, docId, category, item, actorId) {
        return this.addItem(tenantId, docId, category, item, actorId);
    }
    /**
     * Update an existing item's text, impact score, tags, or category within a strategy document.
     */
    static async updateItem(tenantId, docId, itemId, patch, actorId) {
        const docs = await this.store.loadDocuments(tenantId);
        const docIndex = docs.findIndex((d) => d.id === docId && d.tenantId === tenantId);
        if (docIndex === -1) {
            throw new StrategyStudioError("Strategy document not found.", 404, "DOCUMENT_NOT_FOUND");
        }
        const doc = docs[docIndex];
        let sourceCategory = null;
        let itemIndex = -1;
        for (const [catKey, items] of Object.entries(doc.sections)) {
            const idx = items.findIndex((i) => i.id === itemId);
            if (idx !== -1) {
                sourceCategory = catKey;
                itemIndex = idx;
                break;
            }
        }
        if (!sourceCategory || itemIndex === -1) {
            throw new StrategyStudioError("Strategy item not found.", 404, "ITEM_NOT_FOUND");
        }
        const existing = doc.sections[sourceCategory][itemIndex];
        const nextText = patch.text !== undefined ? String(patch.text).trim() : existing.text;
        if (!nextText) {
            throw new StrategyStudioError("Item text cannot be empty.", 400, "INVALID_ITEM");
        }
        const targetCategory = patch.category?.trim() || sourceCategory;
        const nowIso = new Date().toISOString();
        const updatedItem = {
            ...existing,
            category: targetCategory,
            text: nextText,
            impactScore: patch.impactScore !== undefined ? clampImpactScore(patch.impactScore) : existing.impactScore,
            tags: patch.tags !== undefined ? patch.tags.map(String) : existing.tags,
            updatedAt: nowIso,
        };
        if (targetCategory === sourceCategory) {
            doc.sections[sourceCategory][itemIndex] = updatedItem;
        }
        else {
            doc.sections[sourceCategory].splice(itemIndex, 1);
            if (!doc.sections[targetCategory]) {
                doc.sections[targetCategory] = [];
            }
            doc.sections[targetCategory].push(updatedItem);
        }
        doc.version += 1;
        doc.updatedAt = nowIso;
        docs[docIndex] = doc;
        await this.store.saveDocuments(tenantId, docs, actorId);
        await safeAuditLog({
            tenantId,
            userId: actorId || "system",
            action: "STRATEGY_ITEM_UPDATED",
            entityType: "StrategyDocument",
            entityId: docId,
            changes: { itemId, category: targetCategory, impactScore: updatedItem.impactScore },
        });
        return doc;
    }
    /**
     * Delete an item from a strategy document and persist durably.
     */
    static async deleteItem(tenantId, docId, itemId, actorId) {
        const docs = await this.store.loadDocuments(tenantId);
        const docIndex = docs.findIndex((d) => d.id === docId && d.tenantId === tenantId);
        if (docIndex === -1) {
            throw new StrategyStudioError("Strategy document not found.", 404, "DOCUMENT_NOT_FOUND");
        }
        const doc = docs[docIndex];
        let removedFromCategory = null;
        for (const [catKey, items] of Object.entries(doc.sections)) {
            const idx = items.findIndex((i) => i.id === itemId);
            if (idx !== -1) {
                items.splice(idx, 1);
                removedFromCategory = catKey;
                break;
            }
        }
        if (!removedFromCategory) {
            throw new StrategyStudioError("Strategy item not found.", 404, "ITEM_NOT_FOUND");
        }
        doc.version += 1;
        doc.updatedAt = new Date().toISOString();
        docs[docIndex] = doc;
        await this.store.saveDocuments(tenantId, docs, actorId);
        await safeAuditLog({
            tenantId,
            userId: actorId || "system",
            action: "STRATEGY_ITEM_DELETED",
            entityType: "StrategyDocument",
            entityId: docId,
            changes: { itemId, category: removedFromCategory },
        });
        return doc;
    }
    /**
     * Permanently delete a strategy document for a tenant.
     */
    static async deleteDocument(tenantId, docId, actorId) {
        const docs = await this.store.loadDocuments(tenantId);
        const nextDocs = docs.filter((d) => !(d.id === docId && d.tenantId === tenantId));
        if (nextDocs.length === docs.length) {
            throw new StrategyStudioError("Strategy document not found.", 404, "DOCUMENT_NOT_FOUND");
        }
        await this.store.saveDocuments(tenantId, nextDocs, actorId);
        await safeAuditLog({
            tenantId,
            userId: actorId || "system",
            action: "STRATEGY_DOCUMENT_DELETED",
            entityType: "StrategyDocument",
            entityId: docId,
            changes: { deleted: true },
        });
        return { deleted: true, id: docId };
    }
    /**
     * Export a strategy document to structured JSON and rendered Markdown.
     */
    static async exportDocument(tenantId, docId, format = "json") {
        const doc = await this.getDocument(tenantId, docId);
        if (!doc) {
            throw new StrategyStudioError("Strategy document not found.", 404, "DOCUMENT_NOT_FOUND");
        }
        const template = this.getTemplate(doc.matrixType);
        let totalItems = 0;
        let totalScore = 0;
        for (const arr of Object.values(doc.sections)) {
            totalItems += arr.length;
            for (const item of arr) {
                totalScore += clampImpactScore(item.impactScore);
            }
        }
        const averageImpactScore = totalItems > 0 ? Math.round((totalScore / totalItems) * 10) / 10 : 0;
        const markdown = renderDocumentMarkdown(doc, template);
        return {
            exportFormat: format === "markdown" ? "MARKDOWN" : "JSON",
            exportedAt: new Date().toISOString(),
            document: doc,
            markdown,
            summary: {
                matrixType: doc.matrixType,
                frameworkTitle: template.title,
                totalItems,
                averageImpactScore,
                version: doc.version,
            },
        };
    }
    /**
     * Aggregate sanitized live Master HRMS workforce, department, OKR, and revenue-vs-payroll metrics
     * scoped strictly to `tenantId`. NEVER selects or returns personal employee PII (no names, emails, phones, IDs).
     */
    static async getLiveHrmsTelemetrySnapshot(tenantId) {
        if (!tenantId || !tenantId.trim()) {
            throw new StrategyStudioError("Valid tenantId is required.", 400, "TENANT_REQUIRED");
        }
        const db = getDb();
        const now = new Date();
        const currentYear = now.getUTCFullYear();
        const currentMonth = now.getUTCMonth() + 1;
        const startOfMonth = new Date(Date.UTC(currentYear, currentMonth - 1, 1, 0, 0, 0, 0));
        const periodLabel = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;
        const [employees, departments, okrObjectives, sales, payrollRuns, payslips] = await Promise.all([
            db.employee
                ?.findMany?.({
                where: { tenantId },
                select: { status: true, departmentId: true },
            })
                .catch(() => []) ?? Promise.resolve([]),
            db.department
                ?.findMany?.({
                where: { tenantId },
                select: { id: true, name: true, status: true },
            })
                .catch(() => []) ?? Promise.resolve([]),
            db.okrObjective
                ?.findMany?.({
                where: { tenantId },
                select: { status: true, progress: true },
            })
                .catch(() => []) ?? Promise.resolve([]),
            db.sale
                ?.findMany?.({
                where: { tenantId, date: { gte: startOfMonth } },
                select: { total: true },
            })
                .catch(() => []) ?? Promise.resolve([]),
            db.payrollRun
                ?.findMany?.({
                where: { tenantId, periodYear: currentYear, periodMonth: currentMonth },
                select: { totalAmount: true, totalNet: true },
            })
                .catch(() => []) ?? Promise.resolve([]),
            db.payslip
                ?.findMany?.({
                where: { tenantId, createdAt: { gte: startOfMonth } },
                select: { grossSalary: true, netSalary: true },
            })
                .catch(() => []) ?? Promise.resolve([]),
        ]);
        const empList = Array.isArray(employees) ? employees : [];
        const deptList = Array.isArray(departments) ? departments : [];
        const okrList = Array.isArray(okrObjectives) ? okrObjectives : [];
        const saleList = Array.isArray(sales) ? sales : [];
        const payrollRunList = Array.isArray(payrollRuns) ? payrollRuns : [];
        const payslipList = Array.isArray(payslips) ? payslips : [];
        const activeEmployees = empList.filter((e) => String(e.status || "active").toLowerCase() === "active");
        const activeHeadcount = activeEmployees.length;
        const totalHeadcount = empList.length;
        const deptNameById = new Map();
        for (const d of deptList) {
            if (d?.id) {
                deptNameById.set(String(d.id), String(d.name || "Department"));
            }
        }
        const deptCounts = new Map();
        for (const emp of activeEmployees) {
            const deptId = emp.departmentId ? String(emp.departmentId) : null;
            const key = deptId || "__unassigned__";
            const name = deptId ? deptNameById.get(deptId) || "Other Department" : "Unassigned";
            const current = deptCounts.get(key) || { departmentId: deptId, departmentName: name, activeCount: 0 };
            current.activeCount += 1;
            deptCounts.set(key, current);
        }
        const departmentDistribution = Array.from(deptCounts.values())
            .sort((a, b) => b.activeCount - a.activeCount)
            .slice(0, 12)
            .map((entry) => ({
            departmentId: entry.departmentId,
            departmentName: entry.departmentName,
            activeCount: entry.activeCount,
            sharePct: activeHeadcount > 0 ? Math.round((entry.activeCount / activeHeadcount) * 1000) / 10 : 0,
        }));
        const activeDeptCount = deptList.filter((d) => String(d.status || "active").toLowerCase() === "active").length ||
            departmentDistribution.filter((d) => d.departmentId !== null).length;
        // OKR aggregates
        const completedObjectives = okrList.filter((o) => {
            const st = String(o.status || "").toLowerCase();
            return st === "completed" || st === "achieved" || Number(o.progress || 0) >= 100;
        }).length;
        const activeObjectives = okrList.filter((o) => {
            const st = String(o.status || "").toLowerCase();
            return st !== "cancelled" && st !== "archived" && st !== "completed" && st !== "achieved";
        }).length;
        const avgProgressPct = okrList.length > 0
            ? Math.round((okrList.reduce((sum, o) => sum + Math.min(100, Math.max(0, Number(o.progress || 0))), 0) /
                okrList.length) *
                10) / 10
            : 0;
        // Financial aggregates (current month sales revenue vs payroll runs/payslips)
        const monthlyRevenue = roundMoney(saleList.reduce((sum, s) => sum + Math.max(0, Number(s.total || 0)), 0));
        const monthlyPayrollFromRuns = roundMoney(payrollRunList.reduce((sum, r) => sum + Math.max(0, Number(r.totalAmount ?? r.totalNet ?? 0)), 0));
        const monthlyPayrollFromPayslips = roundMoney(payslipList.reduce((sum, p) => sum + Math.max(0, Number(p.grossSalary ?? p.netSalary ?? 0)), 0));
        const monthlyPayroll = monthlyPayrollFromRuns > 0 ? monthlyPayrollFromRuns : monthlyPayrollFromPayslips;
        const netMarginAfterPayroll = roundMoney(monthlyRevenue - monthlyPayroll);
        const marginPct = monthlyRevenue > 0 ? Math.round(((monthlyRevenue - monthlyPayroll) / monthlyRevenue) * 1000) / 10 : null;
        const payrollToRevenuePct = monthlyRevenue > 0 ? Math.round((monthlyPayroll / monthlyRevenue) * 1000) / 10 : null;
        const revenuePerEmployee = activeHeadcount > 0 && monthlyRevenue > 0 ? roundMoney(monthlyRevenue / activeHeadcount) : null;
        return {
            tenantId,
            capturedAt: now.toISOString(),
            periodLabel,
            workforce: {
                activeHeadcount,
                totalHeadcount,
                departmentCount: activeDeptCount,
                departments: departmentDistribution,
            },
            okrs: {
                activeObjectives,
                completedObjectives,
                totalObjectives: okrList.length,
                averageProgressPct: avgProgressPct,
            },
            financials: {
                monthlyRevenue,
                monthlyPayroll,
                netMarginAfterPayroll,
                marginPct,
                payrollToRevenuePct,
                revenuePerEmployee,
            },
            sanitized: true,
        };
    }
    /**
     * Generate structured strategic draft items per framework category via TenantAiGatewayService
     * with mandatory PII redaction, token budget metering, and deterministic telemetry-grounded fallback.
     */
    static async generateAiDraftItems(tenantId, documentId, options = {}) {
        const docs = await this.store.loadDocuments(tenantId);
        const docIndex = docs.findIndex((d) => d.id === documentId && d.tenantId === tenantId);
        if (docIndex === -1) {
            throw new StrategyStudioError("Strategy document not found.", 404, "DOCUMENT_NOT_FOUND");
        }
        const doc = docs[docIndex];
        const template = this.getTemplate(doc.matrixType);
        const telemetry = await this.getLiveHrmsTelemetrySnapshot(tenantId);
        // Mandatory PII redaction before any prompt leaves the workspace or populates drafts
        const rawContext = String(options.promptContext || "").trim();
        const rawTitle = doc.title;
        const rawDescription = doc.description || "";
        const sanitizedContext = ai_gateway_service_1.TenantAiGatewayService.redactPii(rawContext);
        const sanitizedTitle = ai_gateway_service_1.TenantAiGatewayService.redactPii(rawTitle);
        const sanitizedDescription = ai_gateway_service_1.TenantAiGatewayService.redactPii(rawDescription);
        const piiRedacted = sanitizedContext !== rawContext ||
            sanitizedTitle !== rawTitle ||
            sanitizedDescription !== rawDescription;
        const categorySpec = template.categories.map((c) => `${c.key} (${c.label})`).join(", ");
        const systemPrompt = "You are an enterprise Chief Strategy Officer assistant. Return ONLY a valid JSON array of objects " +
            'with exact keys {"category": string, "text": string, "impactScore": 1..5}. ' +
            "Never include personal employee identifiers.";
        const userPrompt = [
            `Framework: ${template.title} (${template.matrixType})`,
            `Canvas Title: ${sanitizedTitle}`,
            sanitizedDescription ? `Canvas Description: ${sanitizedDescription}` : "",
            sanitizedContext ? `Additional Strategic Context: ${sanitizedContext}` : "",
            `Valid Category Keys: ${categorySpec}`,
            `Aggregate Organization Telemetry (Zero PII): Active Headcount=${telemetry.workforce.activeHeadcount}, ` +
                `Departments=${telemetry.workforce.departmentCount}, Active OKRs=${telemetry.okrs.activeObjectives} ` +
                `(Avg Progress=${telemetry.okrs.averageProgressPct}%), Monthly Revenue=${telemetry.financials.monthlyRevenue}, ` +
                `Monthly Payroll=${telemetry.financials.monthlyPayroll}, MarginPct=${telemetry.financials.marginPct ?? "N/A"}.`,
            "Generate 1 concise, executive-grade strategic item per category key.",
        ]
            .filter(Boolean)
            .join("\n");
        const estimatedPromptTokens = Math.max(40, Math.ceil((systemPrompt.length + userPrompt.length) / 4));
        // Pre-flight capability & monthly token budget check (fail-closed HTTP 403/429)
        await ai_gateway_service_1.TenantAiGatewayService.assertWithinBudget(tenantId, "advisor", estimatedPromptTokens);
        const runtime = options.forceFallback ? null : await ai_gateway_service_1.TenantAiGatewayService.resolveRuntimeCredentials(tenantId);
        const validCategoryKeys = new Set(template.categories.map((c) => c.key));
        let source = "template_fallback";
        let provider = null;
        let model = null;
        let fallbackReason;
        let draftEntries = [];
        let tokensIn = 0;
        let tokensOut = 0;
        if (runtime && runtime.apiKey) {
            const doFetch = options.fetchImpl || fetch;
            try {
                let rawReply = "";
                if (runtime.provider === "openai") {
                    const resp = await doFetch("https://api.openai.com/v1/chat/completions", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            Authorization: `Bearer ${runtime.apiKey}`,
                        },
                        body: JSON.stringify({
                            model: runtime.model,
                            temperature: 0.3,
                            messages: [
                                { role: "system", content: systemPrompt },
                                { role: "user", content: userPrompt },
                            ],
                        }),
                    });
                    if (!resp.ok) {
                        throw new Error(`OpenAI returned HTTP ${resp.status}`);
                    }
                    const json = await resp.json();
                    rawReply = String(json?.choices?.[0]?.message?.content || "");
                    tokensIn = Number(json?.usage?.prompt_tokens || estimatedPromptTokens);
                    tokensOut = Number(json?.usage?.completion_tokens || Math.max(50, Math.ceil(rawReply.length / 4)));
                }
                else if (runtime.provider === "anthropic") {
                    const resp = await doFetch("https://api.anthropic.com/v1/messages", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "x-api-key": runtime.apiKey,
                            "anthropic-version": "2023-06-01",
                        },
                        body: JSON.stringify({
                            model: runtime.model,
                            max_tokens: 1024,
                            system: systemPrompt,
                            messages: [{ role: "user", content: userPrompt }],
                        }),
                    });
                    if (!resp.ok) {
                        throw new Error(`Anthropic returned HTTP ${resp.status}`);
                    }
                    const json = await resp.json();
                    rawReply = String(json?.content?.[0]?.text || "");
                    tokensIn = Number(json?.usage?.input_tokens || estimatedPromptTokens);
                    tokensOut = Number(json?.usage?.output_tokens || Math.max(50, Math.ceil(rawReply.length / 4)));
                }
                else if (runtime.provider === "gemini") {
                    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(runtime.model)}:generateContent?key=${encodeURIComponent(runtime.apiKey)}`;
                    const resp = await doFetch(endpoint, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
                        }),
                    });
                    if (!resp.ok) {
                        throw new Error(`Gemini returned HTTP ${resp.status}`);
                    }
                    const json = await resp.json();
                    rawReply = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || "");
                    tokensIn = Number(json?.usageMetadata?.promptTokenCount || estimatedPromptTokens);
                    tokensOut = Number(json?.usageMetadata?.candidatesTokenCount || Math.max(50, Math.ceil(rawReply.length / 4)));
                }
                const parsedItems = extractJsonDraftItems(rawReply, validCategoryKeys);
                if (parsedItems.length > 0) {
                    draftEntries = parsedItems;
                    source = "ai_gateway";
                    provider = runtime.provider;
                    model = runtime.model;
                }
                else {
                    fallbackReason = "AI provider response did not include parseable framework items; applied structured fallback.";
                }
            }
            catch (err) {
                if (err instanceof ai_gateway_service_1.AiGatewayError) {
                    throw err;
                }
                fallbackReason = `AI provider call unavailable (${err?.message || "network error"}); applied structured fallback.`;
            }
        }
        else {
            fallbackReason = "No active tenant AI provider API key configured; generated telemetry-backed structured draft.";
        }
        if (draftEntries.length === 0) {
            draftEntries = buildFallbackDraftItems(template, telemetry, sanitizedContext).map((entry) => ({
                ...entry,
                text: ai_gateway_service_1.TenantAiGatewayService.redactPii(entry.text),
            }));
            source = "template_fallback";
            tokensIn = 0;
            tokensOut = 0;
        }
        // Record usage & enforce budget through unified TenantAiGatewayService
        await ai_gateway_service_1.TenantAiGatewayService.checkAndRecordUsage(tenantId, "advisor", tokensIn, tokensOut);
        const nowIso = new Date().toISOString();
        const generatedItems = draftEntries.map((entry, idx) => ({
            id: `item_${Date.now()}_${idx}_${crypto_1.default.randomBytes(2).toString("hex")}`,
            category: entry.category,
            text: entry.text,
            impactScore: clampImpactScore(entry.impactScore),
            tags: ["ai-draft", source === "ai_gateway" ? "ai-gateway" : "template-fallback"],
            source,
            createdAt: nowIso,
        }));
        const appendToDocument = options.appendToDocument !== false;
        if (appendToDocument) {
            for (const item of generatedItems) {
                if (!doc.sections[item.category]) {
                    doc.sections[item.category] = [];
                }
                doc.sections[item.category].push(item);
            }
            doc.version += 1;
            doc.updatedAt = nowIso;
            docs[docIndex] = doc;
            await this.store.saveDocuments(tenantId, docs, options.actorId);
            await safeAuditLog({
                tenantId,
                userId: options.actorId || "system",
                action: "STRATEGY_AI_DRAFT_GENERATED",
                entityType: "StrategyDocument",
                entityId: doc.id,
                changes: {
                    source,
                    provider,
                    model,
                    itemCount: generatedItems.length,
                    piiRedacted,
                },
            });
        }
        return {
            documentId: doc.id,
            matrixType: doc.matrixType,
            source,
            provider,
            model,
            piiRedacted,
            appended: appendToDocument,
            generatedItems,
            document: doc,
            telemetryUsed: telemetry,
            fallbackReason,
        };
    }
}
exports.StrategyStudioService = StrategyStudioService;
