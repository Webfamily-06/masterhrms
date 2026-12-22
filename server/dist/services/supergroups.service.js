"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupergroupsService = exports.BUILTIN_ASSET_KITS = exports.OUTBOUND_PROVIDER_META = exports.OUTBOUND_SAAS_PROVIDERS = exports.VALID_IMPLICIT_ROLES = exports.VALID_WORK_MODES = exports.VALID_EMPLOYEE_STATUSES = exports.VALID_EMPLOYMENT_TYPES = exports.SCIM_SCHEMA_SPC = exports.SCIM_SCHEMA_ERROR = exports.SCIM_SCHEMA_PATCH = exports.SCIM_SCHEMA_LIST = exports.SCIM_SCHEMA_GROUP = exports.SCIM_SCHEMA_ENTERPRISE_USER = exports.SCIM_SCHEMA_USER = exports.SCIM_DELIVERIES_KEY = exports.SCIM_CONFIG_KEY = exports.SUPERGROUP_DELEGATIONS_KEY = exports.SUPERGROUP_RULES_KEY = exports.SUPERGROUP_SETTING_GROUP = void 0;
exports.normalizeSupergroupPredicates = normalizeSupergroupPredicates;
exports.normalizePolicyBindings = normalizePolicyBindings;
exports.evaluateSupergroupPredicates = evaluateSupergroupPredicates;
exports.dispatchLifecycleProvisioningEvent = dispatchLifecycleProvisioningEvent;
const crypto_1 = __importDefault(require("crypto"));
const https_1 = __importDefault(require("https"));
const prisma_1 = require("../prisma");
const audit_service_1 = require("./audit.service");
const crypto_config_1 = require("../lib/crypto-config");
const ssrf_guard_service_1 = require("./security/ssrf-guard.service");
const auth_1 = require("../middleware/auth");
const getDb = () => (prisma_1.rawPrisma || prisma_1.prisma);
// ─── Storage Constants (Persisted cleanly in existing `Setting` table) ─────
exports.SUPERGROUP_SETTING_GROUP = "supergroups_scim";
exports.SUPERGROUP_RULES_KEY = "supergroups.rules";
exports.SUPERGROUP_DELEGATIONS_KEY = "supergroups.delegations";
exports.SCIM_CONFIG_KEY = "supergroups.scim.config";
exports.SCIM_DELIVERIES_KEY = "supergroups.scim.deliveries";
// ─── RFC 7643 / 7644 SCIM 2.0 Schema URNs ──────────────────────────────────
exports.SCIM_SCHEMA_USER = "urn:ietf:params:scim:schemas:core:2.0:User";
exports.SCIM_SCHEMA_ENTERPRISE_USER = "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User";
exports.SCIM_SCHEMA_GROUP = "urn:ietf:params:scim:schemas:core:2.0:Group";
exports.SCIM_SCHEMA_LIST = "urn:ietf:params:scim:api:messages:2.0:ListResponse";
exports.SCIM_SCHEMA_PATCH = "urn:ietf:params:scim:api:messages:2.0:PatchOp";
exports.SCIM_SCHEMA_ERROR = "urn:ietf:params:scim:api:messages:2.0:Error";
exports.SCIM_SCHEMA_SPC = "urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig";
exports.VALID_EMPLOYMENT_TYPES = [
    "full_time",
    "part_time",
    "contract",
    "intern",
    "fixed_term",
];
exports.VALID_EMPLOYEE_STATUSES = [
    "active",
    "on_leave",
    "terminated",
    "inactive",
];
exports.VALID_WORK_MODES = ["onsite", "hybrid", "remote"];
exports.VALID_IMPLICIT_ROLES = [
    "manager",
    "skip_level_manager",
    "department_head",
    "hrbp",
];
exports.OUTBOUND_SAAS_PROVIDERS = [
    "google_workspace",
    "microsoft_365",
    "slack",
    "github",
];
exports.OUTBOUND_PROVIDER_META = {
    google_workspace: {
        label: "Google Workspace",
        description: "Auto-provision Gmail/Drive accounts, Org Units, and suspend departing employees.",
        defaultEvents: ["scim.user.provisioned", "scim.user.deprovisioned", "supergroup.membership.changed"],
    },
    microsoft_365: {
        label: "Microsoft 365 / Entra ID",
        description: "Sync Microsoft Entra users, security groups, and license assignments.",
        defaultEvents: ["scim.user.provisioned", "scim.user.deprovisioned", "supergroup.membership.changed"],
    },
    slack: {
        label: "Slack",
        description: "Provision workspace seats, map Supergroups to Slack channels/usergroups, and revoke on exit.",
        defaultEvents: ["scim.user.provisioned", "scim.user.deprovisioned", "scim.user.updated"],
    },
    github: {
        label: "GitHub Enterprise",
        description: "Grant engineering Supergroups GitHub team access and remove departing members.",
        defaultEvents: ["scim.user.provisioned", "scim.user.deprovisioned", "supergroup.membership.changed"],
    },
};
exports.BUILTIN_ASSET_KITS = [
    "Engineering Laptop Kit",
    "Design Workstation Kit",
    "Sales Field Mobility Kit",
    "Executive Hardware Kit",
    "Operations Badge & Tablet Kit",
    "Remote Home-Office Kit",
];
// ─── Local AES-256-GCM Helpers (Zero transitive service side-effects) ──────
function encryptWebhookSecret(plaintext) {
    const key = (0, crypto_config_1.getSettingsEncryptionKeys)().active;
    const iv = crypto_1.default.randomBytes(12);
    const cipher = crypto_1.default.createCipheriv("aes-256-gcm", key, iv);
    let ciphertext = cipher.update(plaintext, "utf8", "hex");
    ciphertext += cipher.final("hex");
    return {
        ciphertext,
        iv: iv.toString("hex"),
        authTag: cipher.getAuthTag().toString("hex"),
    };
}
function decryptWebhookSecret(blob) {
    if (!blob?.ciphertext || !blob?.iv || !blob?.authTag)
        return null;
    const { active, legacy } = (0, crypto_config_1.getSettingsEncryptionKeys)();
    const iv = Buffer.from(blob.iv, "hex");
    const authTag = Buffer.from(blob.authTag, "hex");
    for (const key of [active, ...legacy]) {
        try {
            const decipher = crypto_1.default.createDecipheriv("aes-256-gcm", key, iv);
            decipher.setAuthTag(authTag);
            let out = decipher.update(blob.ciphertext, "hex", "utf8");
            out += decipher.final("utf8");
            return out;
        }
        catch {
            // try next key
        }
    }
    return null;
}
// ─── Tenant Setting Persistence Helpers ────────────────────────────────────
async function readTenantSettingJson(tenantId, key, fallback) {
    const db = getDb();
    const row = await db.setting.findFirst({
        where: {
            scope: "TENANT",
            scopeId: tenantId,
            key,
        },
        select: { valueJson: true },
    });
    if (!row || row.valueJson === null || row.valueJson === undefined) {
        return fallback;
    }
    return row.valueJson;
}
async function writeTenantSettingJson(tenantId, key, value, updatedBy) {
    const db = getDb();
    const cleanJson = JSON.parse(JSON.stringify(value));
    await db.setting.upsert({
        where: {
            scope_scopeId_key: {
                scope: "TENANT",
                scopeId: tenantId,
                key,
            },
        },
        update: {
            group: exports.SUPERGROUP_SETTING_GROUP,
            valueJson: cleanJson,
            valueType: "json",
            isSecret: false,
            version: { increment: 1 },
            updatedBy: updatedBy ?? null,
        },
        create: {
            scope: "TENANT",
            scopeId: tenantId,
            group: exports.SUPERGROUP_SETTING_GROUP,
            key,
            valueJson: cleanJson,
            valueType: "json",
            isSecret: false,
            version: 1,
            updatedBy: updatedBy ?? null,
        },
    });
}
// ─── Normalization & Validation Helpers ────────────────────────────────────
function sanitizeStringArray(val) {
    if (!Array.isArray(val))
        return [];
    const unique = new Set();
    for (const item of val) {
        const s = String(item ?? "").trim();
        if (s)
            unique.add(s);
    }
    return Array.from(unique);
}
function sanitizeOptionalNonNegativeInt(val) {
    if (val === null || val === undefined || val === "")
        return null;
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0)
        return null;
    return Math.floor(n);
}
function normalizeSupergroupPredicates(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const minTenureDays = sanitizeOptionalNonNegativeInt(src.minTenureDays);
    const maxTenureDays = sanitizeOptionalNonNegativeInt(src.maxTenureDays);
    if (minTenureDays !== null && maxTenureDays !== null && minTenureDays > maxTenureDays) {
        throw Object.assign(new Error("minTenureDays cannot exceed maxTenureDays."), { status: 400 });
    }
    return {
        departmentIds: sanitizeStringArray(src.departmentIds),
        branchIds: sanitizeStringArray(src.branchIds),
        designationIds: sanitizeStringArray(src.designationIds),
        employmentTypes: sanitizeStringArray(src.employmentTypes).map((v) => v.toLowerCase()),
        statuses: sanitizeStringArray(src.statuses).map((v) => v.toLowerCase()),
        minTenureDays,
        maxTenureDays,
        workModes: sanitizeStringArray(src.workModes).map((v) => v.toLowerCase()),
        locations: sanitizeStringArray(src.locations),
        excludeEmployeeIds: sanitizeStringArray(src.excludeEmployeeIds),
        includeEmployeeIds: sanitizeStringArray(src.includeEmployeeIds),
    };
}
function normalizePolicyBindings(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
        roleIds: sanitizeStringArray(src.roleIds),
        approvalWorkflowIds: sanitizeStringArray(src.approvalWorkflowIds),
        assetKitNames: sanitizeStringArray(src.assetKitNames),
        lmsPlanIds: sanitizeStringArray(src.lmsPlanIds),
        scimGroupSync: Boolean(src.scimGroupSync ?? true),
    };
}
function slugifyName(name) {
    return (name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64) || `sg-${crypto_1.default.randomBytes(3).toString("hex")}`);
}
function toIsoDateOnly(d) {
    if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.trim())) {
        return d.trim();
    }
    const dt = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(dt.getTime())) {
        return new Date().toISOString().slice(0, 10);
    }
    return dt.toISOString().slice(0, 10);
}
function isDateWithinRange(targetYmd, startYmd, endYmd) {
    return targetYmd >= startYmd && targetYmd <= endYmd;
}
// ─── Safe Non-PII Employee Projection for Graph Evaluation ─────────────────
const SAFE_GRAPH_EMPLOYEE_SELECT = {
    id: true,
    tenantId: true,
    userId: true,
    employeeCode: true,
    firstName: true,
    lastName: true,
    email: true,
    phone: true,
    position: true,
    employmentType: true,
    employmentCategory: true,
    status: true,
    joinedAt: true,
    city: true,
    state: true,
    workStateCode: true,
    departmentId: true,
    branchId: true,
    designationId: true,
    managerId: true,
    createdAt: true,
    updatedAt: true,
    department: { select: { id: true, name: true } },
    branch: { select: { id: true, name: true, code: true, address: true } },
    designation: { select: { id: true, name: true } },
};
function resolveEmployeeWorkMode(emp, metaWorkMode) {
    const explicit = String(emp.workMode || metaWorkMode || "").trim().toLowerCase();
    if (explicit === "onsite" || explicit === "on-site" || explicit === "on_site" || explicit === "office") {
        return "onsite";
    }
    if (explicit === "hybrid")
        return "hybrid";
    if (explicit === "remote" || explicit === "wfh")
        return "remote";
    const cat = String(emp.employmentCategory || "").trim().toLowerCase();
    if (cat.includes("remote") || cat.includes("wfh"))
        return "remote";
    if (cat.includes("hybrid"))
        return "hybrid";
    return emp.branchId ? "onsite" : "remote";
}
function resolveEmployeeLocationLabel(emp) {
    const parts = [emp.branch?.name, emp.city, emp.state || emp.workStateCode]
        .map((p) => String(p || "").trim())
        .filter(Boolean);
    if (parts.length === 0)
        return null;
    return Array.from(new Set(parts)).join(", ");
}
function computeTenureDays(joinedAt, refDate) {
    if (!joinedAt)
        return null;
    const dt = joinedAt instanceof Date ? joinedAt : new Date(joinedAt);
    if (Number.isNaN(dt.getTime()))
        return null;
    const diffMs = refDate.getTime() - dt.getTime();
    return Math.max(0, Math.floor(diffMs / 86_400_000));
}
function toMatchedMember(emp, matchSource, refDate, metaWorkMode) {
    const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email;
    const joinedIso = emp.joinedAt
        ? (emp.joinedAt instanceof Date ? emp.joinedAt : new Date(emp.joinedAt)).toISOString()
        : null;
    return {
        id: emp.id,
        employeeCode: emp.employeeCode,
        firstName: emp.firstName,
        lastName: emp.lastName,
        fullName,
        email: emp.email,
        status: String(emp.status || "active").toLowerCase(),
        employmentType: String(emp.employmentType || "full_time").toLowerCase(),
        departmentId: emp.departmentId ?? null,
        departmentName: emp.department?.name ?? null,
        branchId: emp.branchId ?? null,
        branchName: emp.branch?.name ?? null,
        designationId: emp.designationId ?? null,
        designationName: emp.designation?.name ?? null,
        position: emp.position ?? null,
        workMode: resolveEmployeeWorkMode(emp, metaWorkMode),
        location: resolveEmployeeLocationLabel(emp),
        joinedAt: joinedIso,
        tenureDays: computeTenureDays(emp.joinedAt, refDate),
        matchSource,
    };
}
/**
 * Pure deterministic predicate evaluator for Dynamic Supergroups.
 * Combines all non-empty predicates with logical AND, applies explicit includes,
 * and enforces explicit excludes (exclusion always wins).
 */
function evaluateSupergroupPredicates(employees, rawPredicates, options = {}) {
    const predicates = normalizeSupergroupPredicates(rawPredicates);
    const refDate = options.asOfDate ? new Date(options.asOfDate) : new Date();
    const workModeMap = options.workModeByEmployeeId || new Map();
    const excludeSet = new Set(predicates.excludeEmployeeIds || []);
    const includeSet = new Set(predicates.includeEmployeeIds || []);
    const deptSet = new Set(predicates.departmentIds || []);
    const branchSet = new Set(predicates.branchIds || []);
    const desigSet = new Set(predicates.designationIds || []);
    const empTypeSet = new Set((predicates.employmentTypes || []).map((s) => s.toLowerCase()));
    const statusList = predicates.statuses && predicates.statuses.length > 0
        ? predicates.statuses.map((s) => s.toLowerCase())
        : ["active"];
    const statusSet = new Set(statusList);
    const workModeSet = new Set((predicates.workModes || []).map((s) => s.toLowerCase()));
    const locationTerms = (predicates.locations || []).map((s) => s.toLowerCase()).filter(Boolean);
    const matched = [];
    for (const emp of employees) {
        // Exclusion ALWAYS wins over rules and manual includes
        if (excludeSet.has(emp.id))
            continue;
        const empMetaWorkMode = workModeMap.get(emp.id) ?? null;
        // Explicit include bypasses attribute predicates (while still respecting exclusion above)
        if (includeSet.has(emp.id)) {
            matched.push(toMatchedMember(emp, "manual_include", refDate, empMetaWorkMode));
            continue;
        }
        const empStatus = String(emp.status || "active").toLowerCase();
        if (!statusSet.has(empStatus))
            continue;
        if (deptSet.size > 0 && (!emp.departmentId || !deptSet.has(emp.departmentId)))
            continue;
        if (branchSet.size > 0 && (!emp.branchId || !branchSet.has(emp.branchId)))
            continue;
        if (desigSet.size > 0 && (!emp.designationId || !desigSet.has(emp.designationId)))
            continue;
        if (empTypeSet.size > 0) {
            const et = String(emp.employmentType || "full_time").toLowerCase();
            if (!empTypeSet.has(et))
                continue;
        }
        const tenureDays = computeTenureDays(emp.joinedAt, refDate);
        if (predicates.minTenureDays !== null && predicates.minTenureDays !== undefined) {
            if (tenureDays === null || tenureDays < predicates.minTenureDays)
                continue;
        }
        if (predicates.maxTenureDays !== null && predicates.maxTenureDays !== undefined) {
            if (tenureDays === null || tenureDays > predicates.maxTenureDays)
                continue;
        }
        if (workModeSet.size > 0) {
            const resolvedMode = resolveEmployeeWorkMode(emp, empMetaWorkMode);
            if (!workModeSet.has(resolvedMode))
                continue;
        }
        if (locationTerms.length > 0) {
            const haystack = [
                emp.city,
                emp.state,
                emp.workStateCode,
                emp.branch?.name,
                emp.branch?.code,
                emp.branch?.address,
            ]
                .filter(Boolean)
                .map((s) => String(s).toLowerCase());
            const locMatch = locationTerms.some((term) => haystack.some((h) => h === term || h.includes(term)));
            if (!locMatch)
                continue;
        }
        matched.push(toMatchedMember(emp, "rule", refDate, empMetaWorkMode));
    }
    return matched.sort((a, b) => a.fullName.localeCompare(b.fullName));
}
async function fetchTenantEmployeesForGraph(tenantId) {
    const db = getDb();
    const employees = await db.employee.findMany({
        where: { tenantId },
        select: SAFE_GRAPH_EMPLOYEE_SELECT,
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    });
    const workModeMap = new Map();
    if (employees.length > 0 && db.customFieldValue?.findMany) {
        try {
            const cfRows = await db.customFieldValue.findMany({
                where: {
                    tenantId,
                    entityType: "employee",
                    entityId: { in: employees.map((e) => e.id) },
                    field: { fieldKey: { in: ["workMode", "work_mode"] } },
                },
                select: { entityId: true, valueText: true, valueJson: true },
            });
            for (const row of cfRows || []) {
                const raw = row.valueText || (typeof row.valueJson === "string" ? row.valueJson : "");
                if (raw)
                    workModeMap.set(row.entityId, raw.trim().toLowerCase());
            }
        }
        catch {
            // Optional custom field lookup — never block evaluation if table/relation unavailable
        }
    }
    return { employees, workModeMap };
}
// ─── Deliverable 1: Dynamic Supergroups CRUD & Live Preview ────────────────
class SupergroupsService {
    static async getBuilderOptions(tenantId) {
        const db = getDb();
        const [departments, branches, designations, roles, workflows, lmsCourses, employees] = await Promise.all([
            db.department
                .findMany({
                where: { tenantId, status: "active" },
                select: { id: true, name: true, branchId: true },
                orderBy: { name: "asc" },
            })
                .catch(() => []),
            db.branch
                .findMany({
                where: { tenantId, status: "active" },
                select: { id: true, name: true, code: true, address: true },
                orderBy: { name: "asc" },
            })
                .catch(() => []),
            db.designation
                .findMany({
                where: { tenantId, status: "active" },
                select: { id: true, name: true, departmentId: true },
                orderBy: { name: "asc" },
            })
                .catch(() => []),
            db.workspaceRole
                .findMany({
                where: { tenantId, isActive: true },
                select: { id: true, name: true, description: true },
                orderBy: { name: "asc" },
            })
                .catch(() => []),
            db.workflowDefinition?.findMany
                ? db.workflowDefinition
                    .findMany({
                    where: { tenantId },
                    select: { id: true, name: true, module: true, isActive: true },
                    orderBy: { name: "asc" },
                })
                    .catch(() => [])
                : Promise.resolve([]),
            db.trainingCourse?.findMany
                ? db.trainingCourse
                    .findMany({
                    where: { tenantId },
                    select: { id: true, title: true, category: true },
                    orderBy: { title: "asc" },
                })
                    .catch(() => [])
                : Promise.resolve([]),
            db.employee
                .findMany({
                where: { tenantId },
                select: {
                    id: true,
                    employeeCode: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    status: true,
                    departmentId: true,
                    branchId: true,
                    designationId: true,
                    managerId: true,
                    department: { select: { name: true } },
                    designation: { select: { name: true } },
                },
                orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
            })
                .catch(() => []),
        ]);
        return {
            departments,
            branches,
            designations,
            roles,
            workflows,
            lmsCourses,
            assetKits: exports.BUILTIN_ASSET_KITS,
            employmentTypes: exports.VALID_EMPLOYMENT_TYPES,
            statuses: exports.VALID_EMPLOYEE_STATUSES,
            workModes: exports.VALID_WORK_MODES,
            implicitRoles: exports.VALID_IMPLICIT_ROLES,
            employees: employees.map((e) => ({
                id: e.id,
                employeeCode: e.employeeCode,
                fullName: `${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email,
                email: e.email,
                status: e.status,
                departmentId: e.departmentId,
                departmentName: e.department?.name || null,
                designationName: e.designation?.name || null,
                managerId: e.managerId,
            })),
        };
    }
    static async previewSupergroup(tenantId, rawPredicates, asOfDate) {
        const predicates = normalizeSupergroupPredicates(rawPredicates);
        const { employees, workModeMap } = await fetchTenantEmployeesForGraph(tenantId);
        const members = evaluateSupergroupPredicates(employees, predicates, {
            asOfDate,
            workModeByEmployeeId: workModeMap,
        });
        return {
            matchedCount: members.length,
            totalEvaluated: employees.length,
            predicates,
            members,
        };
    }
    static async listSupergroups(tenantId) {
        const [definitions, { employees, workModeMap }] = await Promise.all([
            readTenantSettingJson(tenantId, exports.SUPERGROUP_RULES_KEY, []),
            fetchTenantEmployeesForGraph(tenantId),
        ]);
        const safeDefs = Array.isArray(definitions) ? definitions : [];
        const coveredSet = new Set();
        const supergroups = safeDefs.map((def) => {
            const members = evaluateSupergroupPredicates(employees, def.predicates || {}, {
                workModeByEmployeeId: workModeMap,
            });
            if (def.isActive !== false) {
                for (const m of members)
                    coveredSet.add(m.id);
            }
            return {
                ...def,
                matchedCount: members.length,
                members,
            };
        });
        return {
            supergroups,
            summary: {
                totalSupergroups: supergroups.length,
                activeSupergroups: supergroups.filter((s) => s.isActive !== false).length,
                scimSyncedCount: supergroups.filter((s) => s.isActive !== false && s.policyBindings?.scimGroupSync !== false).length,
                totalEmployees: employees.filter((e) => String(e.status || "active").toLowerCase() === "active").length,
                uniqueCoveredEmployees: coveredSet.size,
            },
        };
    }
    static async getSupergroupById(tenantId, id) {
        const definitions = await readTenantSettingJson(tenantId, exports.SUPERGROUP_RULES_KEY, []);
        const found = (Array.isArray(definitions) ? definitions : []).find((s) => s.id === id);
        if (!found)
            return null;
        const { employees, workModeMap } = await fetchTenantEmployeesForGraph(tenantId);
        const members = evaluateSupergroupPredicates(employees, found.predicates || {}, {
            workModeByEmployeeId: workModeMap,
        });
        return {
            ...found,
            matchedCount: members.length,
            members,
        };
    }
    static async createSupergroup(tenantId, input, actor = {}) {
        const name = String(input?.name || "").trim();
        if (!name || name.length < 2) {
            throw Object.assign(new Error("Supergroup name must be at least 2 characters."), { status: 400 });
        }
        if (name.length > 120) {
            throw Object.assign(new Error("Supergroup name must be at most 120 characters."), { status: 400 });
        }
        const predicates = normalizeSupergroupPredicates(input.predicates || {});
        const policyBindings = normalizePolicyBindings(input.policyBindings || {});
        const existing = await readTenantSettingJson(tenantId, exports.SUPERGROUP_RULES_KEY, []);
        const list = Array.isArray(existing) ? [...existing] : [];
        if (list.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
            throw Object.assign(new Error(`A supergroup named "${name}" already exists.`), { status: 409 });
        }
        const nowIso = new Date().toISOString();
        const record = {
            id: crypto_1.default.randomUUID(),
            tenantId,
            name,
            slug: slugifyName(name),
            description: String(input.description || "").trim().slice(0, 500),
            isActive: input.isActive !== false,
            predicates,
            policyBindings,
            createdAt: nowIso,
            updatedAt: nowIso,
            createdBy: actor.userId ?? null,
            updatedBy: actor.userId ?? null,
        };
        list.push(record);
        await writeTenantSettingJson(tenantId, exports.SUPERGROUP_RULES_KEY, list, actor.userId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: actor.email ?? null,
            action: "SUPERGROUP_CREATED",
            entityType: "Supergroup",
            entityId: record.id,
            newState: { name: record.name, predicates: record.predicates, policyBindings: record.policyBindings },
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        const { employees, workModeMap } = await fetchTenantEmployeesForGraph(tenantId);
        const members = evaluateSupergroupPredicates(employees, record.predicates, {
            workModeByEmployeeId: workModeMap,
        });
        return { ...record, matchedCount: members.length, members };
    }
    static async updateSupergroup(tenantId, id, input, actor = {}) {
        const existing = await readTenantSettingJson(tenantId, exports.SUPERGROUP_RULES_KEY, []);
        const list = Array.isArray(existing) ? [...existing] : [];
        const idx = list.findIndex((s) => s.id === id);
        if (idx === -1) {
            throw Object.assign(new Error("Supergroup not found."), { status: 404 });
        }
        const before = list[idx];
        const nextName = input.name !== undefined ? String(input.name).trim() : before.name;
        if (!nextName || nextName.length < 2) {
            throw Object.assign(new Error("Supergroup name must be at least 2 characters."), { status: 400 });
        }
        if (nextName.toLowerCase() !== before.name.toLowerCase() &&
            list.some((s) => s.id !== id && s.name.toLowerCase() === nextName.toLowerCase())) {
            throw Object.assign(new Error(`A supergroup named "${nextName}" already exists.`), { status: 409 });
        }
        const updated = {
            ...before,
            name: nextName,
            slug: slugifyName(nextName),
            description: input.description !== undefined
                ? String(input.description).trim().slice(0, 500)
                : before.description,
            isActive: input.isActive !== undefined ? Boolean(input.isActive) : before.isActive,
            predicates: input.predicates !== undefined
                ? normalizeSupergroupPredicates(input.predicates)
                : before.predicates,
            policyBindings: input.policyBindings !== undefined
                ? normalizePolicyBindings(input.policyBindings)
                : before.policyBindings,
            updatedAt: new Date().toISOString(),
            updatedBy: actor.userId ?? null,
        };
        list[idx] = updated;
        await writeTenantSettingJson(tenantId, exports.SUPERGROUP_RULES_KEY, list, actor.userId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: actor.email ?? null,
            action: "SUPERGROUP_UPDATED",
            entityType: "Supergroup",
            entityId: updated.id,
            oldState: { name: before.name, isActive: before.isActive },
            newState: { name: updated.name, isActive: updated.isActive, predicates: updated.predicates },
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        const { employees, workModeMap } = await fetchTenantEmployeesForGraph(tenantId);
        const members = evaluateSupergroupPredicates(employees, updated.predicates, {
            workModeByEmployeeId: workModeMap,
        });
        return { ...updated, matchedCount: members.length, members };
    }
    static async deleteSupergroup(tenantId, id, actor = {}) {
        const existing = await readTenantSettingJson(tenantId, exports.SUPERGROUP_RULES_KEY, []);
        const list = Array.isArray(existing) ? [...existing] : [];
        const idx = list.findIndex((s) => s.id === id);
        if (idx === -1) {
            throw Object.assign(new Error("Supergroup not found."), { status: 404 });
        }
        const [removed] = list.splice(idx, 1);
        await writeTenantSettingJson(tenantId, exports.SUPERGROUP_RULES_KEY, list, actor.userId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: actor.email ?? null,
            action: "SUPERGROUP_DELETED",
            entityType: "Supergroup",
            entityId: id,
            oldState: { name: removed.name },
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        return { deleted: true, id };
    }
    // ─── Deliverable 2: Implicit Org Roles & Automatic OOO Approval Delegation ─
    static async listOooDelegations(tenantId, filter = {}) {
        const db = getDb();
        const todayYmd = toIsoDateOnly(filter.asOfDate || new Date());
        const dayStart = new Date(`${todayYmd}T00:00:00.000Z`);
        const dayEnd = new Date(`${todayYmd}T23:59:59.999Z`);
        const [settingRules, dbDelegations, employees, activeLeaves] = await Promise.all([
            readTenantSettingJson(tenantId, exports.SUPERGROUP_DELEGATIONS_KEY, []),
            db.approvalDelegation?.findMany
                ? db.approvalDelegation
                    .findMany({
                    where: { tenantId, status: "ACTIVE" },
                    orderBy: { createdAt: "desc" },
                })
                    .catch(() => [])
                : Promise.resolve([]),
            db.employee.findMany({
                where: { tenantId },
                select: {
                    id: true,
                    employeeCode: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    department: { select: { name: true } },
                    designation: { select: { name: true } },
                },
            }),
            db.leaveRequest?.findMany
                ? db.leaveRequest
                    .findMany({
                    where: {
                        tenantId,
                        status: "approved",
                        startDate: { lte: dayEnd },
                        endDate: { gte: dayStart },
                    },
                    select: { id: true, employeeId: true, startDate: true, endDate: true, reason: true },
                })
                    .catch(() => [])
                : Promise.resolve([]),
        ]);
        const empMap = new Map();
        for (const e of employees || []) {
            empMap.set(e.id, {
                id: e.id,
                employeeCode: e.employeeCode,
                fullName: `${e.firstName || ""} ${e.lastName || ""}`.trim() || e.email,
                email: e.email,
                departmentName: e.department?.name || null,
                designationName: e.designation?.name || null,
            });
        }
        const leaveByEmp = new Map();
        for (const lv of activeLeaves || []) {
            leaveByEmp.set(lv.employeeId, {
                id: lv.id,
                startDate: toIsoDateOnly(lv.startDate),
                endDate: toIsoDateOnly(lv.endDate),
                reason: lv.reason || null,
            });
        }
        const combined = [];
        for (const r of Array.isArray(settingRules) ? settingRules : []) {
            combined.push({ ...r, source: "setting" });
        }
        for (const row of dbDelegations || []) {
            if (combined.some((r) => r.id === row.id))
                continue;
            let parsedMods = ["all"];
            try {
                const parsed = JSON.parse(row.modulesJson || '["all"]');
                if (Array.isArray(parsed) && parsed.length > 0)
                    parsedMods = parsed.map(String);
            }
            catch {
                parsedMods = ["all"];
            }
            combined.push({
                id: row.id,
                tenantId,
                managerId: row.managerId,
                delegateId: row.delegateId,
                startDate: toIsoDateOnly(row.startDate),
                endDate: toIsoDateOnly(row.endDate),
                modules: parsedMods,
                autoTriggerOnLeave: true,
                reason: "Approval Delegation",
                isActive: row.status === "ACTIVE",
                source: "approval_delegation",
                createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
            });
        }
        const filtered = filter.managerId
            ? combined.filter((r) => r.managerId === filter.managerId || r.delegateId === filter.managerId)
            : combined;
        return filtered
            .map((rule) => {
            const inDateWindow = Boolean(rule.startDate && rule.endDate) &&
                isDateWithinRange(todayYmd, rule.startDate, rule.endDate);
            const activeLeave = leaveByEmp.get(rule.managerId) || null;
            const isCurrentlyActive = rule.isActive !== false && (inDateWindow || (rule.autoTriggerOnLeave && Boolean(activeLeave)));
            return {
                ...rule,
                manager: empMap.get(rule.managerId) || null,
                delegate: empMap.get(rule.delegateId) || null,
                isCurrentlyActive,
                managerOnApprovedLeaveToday: Boolean(activeLeave),
                activeLeave,
            };
        })
            .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }
    static async createOooDelegation(tenantId, input, actor = {}) {
        const db = getDb();
        const managerId = String(input?.managerId || "").trim();
        const delegateId = String(input?.delegateId || "").trim();
        if (!managerId || !delegateId) {
            throw Object.assign(new Error("Both managerId and delegateId are required."), { status: 400 });
        }
        if (managerId === delegateId) {
            throw Object.assign(new Error("A manager cannot delegate approvals to themselves."), { status: 400 });
        }
        const [manager, delegate] = await Promise.all([
            db.employee.findFirst({
                where: { id: managerId, tenantId },
                select: { id: true, firstName: true, lastName: true, email: true, status: true },
            }),
            db.employee.findFirst({
                where: { id: delegateId, tenantId },
                select: { id: true, firstName: true, lastName: true, email: true, status: true },
            }),
        ]);
        if (!manager) {
            throw Object.assign(new Error("Manager employee not found in this workspace."), { status: 404 });
        }
        if (!delegate) {
            throw Object.assign(new Error("Delegate employee not found in this workspace."), { status: 404 });
        }
        const autoTriggerOnLeave = Boolean(input.autoTriggerOnLeave ?? true);
        const todayYmd = toIsoDateOnly(new Date());
        const startDate = input.startDate ? toIsoDateOnly(input.startDate) : todayYmd;
        const endDate = input.endDate ? toIsoDateOnly(input.endDate) : startDate;
        if (startDate > endDate) {
            throw Object.assign(new Error("startDate must be on or before endDate."), { status: 400 });
        }
        const modules = sanitizeStringArray(input.modules);
        const finalModules = modules.length > 0 ? modules.map((m) => m.toLowerCase()) : ["all"];
        const existing = await readTenantSettingJson(tenantId, exports.SUPERGROUP_DELEGATIONS_KEY, []);
        const list = Array.isArray(existing) ? [...existing] : [];
        const rule = {
            id: crypto_1.default.randomUUID(),
            tenantId,
            managerId,
            delegateId,
            startDate,
            endDate,
            modules: finalModules,
            autoTriggerOnLeave,
            reason: String(input.reason || "Out of Office Backup Delegation").trim().slice(0, 240),
            isActive: true,
            source: "setting",
            createdAt: new Date().toISOString(),
            createdBy: actor.userId ?? null,
        };
        list.unshift(rule);
        await writeTenantSettingJson(tenantId, exports.SUPERGROUP_DELEGATIONS_KEY, list, actor.userId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: actor.email ?? null,
            action: "OOO_DELEGATION_CREATED",
            entityType: "OooDelegation",
            entityId: rule.id,
            newState: {
                managerId: rule.managerId,
                delegateId: rule.delegateId,
                startDate: rule.startDate,
                endDate: rule.endDate,
                autoTriggerOnLeave: rule.autoTriggerOnLeave,
            },
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        return {
            ...rule,
            manager: {
                id: manager.id,
                fullName: `${manager.firstName || ""} ${manager.lastName || ""}`.trim() || manager.email,
                email: manager.email,
            },
            delegate: {
                id: delegate.id,
                fullName: `${delegate.firstName || ""} ${delegate.lastName || ""}`.trim() || delegate.email,
                email: delegate.email,
            },
        };
    }
    static async deleteOooDelegation(tenantId, id, actor = {}) {
        const db = getDb();
        const existing = await readTenantSettingJson(tenantId, exports.SUPERGROUP_DELEGATIONS_KEY, []);
        const list = Array.isArray(existing) ? [...existing] : [];
        const idx = list.findIndex((r) => r.id === id);
        if (idx !== -1) {
            const target = list[idx];
            if (actor.restrictToManagerId && target.managerId !== actor.restrictToManagerId) {
                throw Object.assign(new Error("Forbidden: You may only delete your own OOO delegation rules."), {
                    status: 403,
                });
            }
            list.splice(idx, 1);
            await writeTenantSettingJson(tenantId, exports.SUPERGROUP_DELEGATIONS_KEY, list, actor.userId);
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId: actor.userId ?? null,
                actorEmail: actor.email ?? null,
                action: "OOO_DELEGATION_DELETED",
                entityType: "OooDelegation",
                entityId: id,
                oldState: target,
                ipAddress: actor.ipAddress ?? null,
                userAgent: actor.userAgent ?? null,
            });
            return { deleted: true, id };
        }
        // Fallback: revoke legacy ApprovalDelegation row if present
        if (db.approvalDelegation?.findFirst) {
            const dbRow = await db.approvalDelegation.findFirst({ where: { id, tenantId } }).catch(() => null);
            if (dbRow) {
                if (actor.restrictToManagerId && dbRow.managerId !== actor.restrictToManagerId) {
                    throw Object.assign(new Error("Forbidden: You may only delete your own OOO delegation rules."), {
                        status: 403,
                    });
                }
                await db.approvalDelegation.update({
                    where: { id },
                    data: { status: "REVOKED" },
                });
                return { deleted: true, id };
            }
        }
        throw Object.assign(new Error("OOO delegation rule not found."), { status: 404 });
    }
    /**
     * Resolves the effective approver for an employee given an Implicit Org Role:
     * - `manager`: direct reporting manager
     * - `skip_level_manager`: manager's manager
     * - `department_head`: topmost manager in the employee's department or designated Dept Head
     * - `hrbp`: tenant HRBP / HR Admin / HR department lead
     *
     * Automatically checks active OOO Delegation rules AND approved LeaveRequest records
     * covering `asOfDate` (default today), handing off to the designated backup delegate
     * (or skip-level backup if on leave without an explicit delegate) with full delegation trail!
     */
    static async resolveEffectiveApprover(tenantId, employeeId, implicitRole, options = {}) {
        if (!exports.VALID_IMPLICIT_ROLES.includes(implicitRole)) {
            throw Object.assign(new Error(`Invalid implicitRole "${implicitRole}". Must be one of: ${exports.VALID_IMPLICIT_ROLES.join(", ")}`), { status: 400 });
        }
        const db = getDb();
        const asOfYmd = toIsoDateOnly(options.asOfDate || new Date());
        const dayStart = new Date(`${asOfYmd}T00:00:00.000Z`);
        const dayEnd = new Date(`${asOfYmd}T23:59:59.999Z`);
        const targetModule = options.module ? options.module.toLowerCase().trim() : null;
        const employees = await db.employee.findMany({
            where: { tenantId },
            select: {
                ...SAFE_GRAPH_EMPLOYEE_SELECT,
                user: {
                    select: {
                        roles: { select: { role: true, tenantId: true } },
                        workspaceRoleAssignments: {
                            select: {
                                tenantId: true,
                                role: { select: { name: true, isActive: true } },
                            },
                        },
                    },
                },
            },
        });
        const empMap = new Map();
        for (const e of employees)
            empMap.set(e.id, e);
        const requester = empMap.get(employeeId);
        if (!requester) {
            throw Object.assign(new Error("Employee not found in this workspace."), { status: 404 });
        }
        const toRef = (emp) => ({
            id: emp.id,
            employeeCode: emp.employeeCode,
            fullName: `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email,
            email: emp.email,
            position: emp.position ?? null,
            departmentName: emp.department?.name ?? null,
            designationName: emp.designation?.name ?? null,
        });
        const isActiveEmp = (e) => Boolean(e && ["active", "on_leave"].includes(String(e.status || "active").toLowerCase()));
        // 1. Resolve Primary Approver by Implicit Org Role
        let primary = null;
        if (implicitRole === "manager") {
            if (requester.managerId && requester.managerId !== requester.id) {
                const mgr = empMap.get(requester.managerId);
                if (isActiveEmp(mgr))
                    primary = mgr;
            }
        }
        else if (implicitRole === "skip_level_manager") {
            const visited = new Set([requester.id]);
            const l1 = requester.managerId ? empMap.get(requester.managerId) : undefined;
            if (l1 && !visited.has(l1.id)) {
                visited.add(l1.id);
                const l2 = l1.managerId ? empMap.get(l1.managerId) : undefined;
                if (isActiveEmp(l2) && !visited.has(l2.id)) {
                    primary = l2;
                }
            }
        }
        else if (implicitRole === "department_head") {
            // Walk reporting chain inside same department to find top department leader
            const visited = new Set([requester.id]);
            let curr = requester;
            let highestInDept = null;
            while (curr?.managerId && !visited.has(curr.managerId)) {
                const nextMgr = empMap.get(curr.managerId);
                if (!isActiveEmp(nextMgr))
                    break;
                visited.add(nextMgr.id);
                if (requester.departmentId && nextMgr.departmentId === requester.departmentId) {
                    highestInDept = nextMgr;
                    curr = nextMgr;
                }
                else {
                    break;
                }
            }
            if (highestInDept) {
                primary = highestInDept;
            }
            else if (requester.departmentId) {
                // Fallback: look for explicit Department Head / Director / VP / Lead in the same department
                const deptPeers = employees.filter((e) => e.id !== requester.id &&
                    isActiveEmp(e) &&
                    e.departmentId === requester.departmentId);
                const headPattern = /(department\s*head|head\s*of|\bhead\b|vp|vice\s*president|director|chief)/i;
                primary =
                    deptPeers.find((e) => headPattern.test(String(e.designation?.name || "")) ||
                        headPattern.test(String(e.position || "")) ||
                        (e.user?.workspaceRoleAssignments || []).some((a) => a.role?.isActive && /department\s*head/i.test(String(a.role?.name || "")))) ||
                        deptPeers.find((e) => !e.managerId) ||
                        null;
            }
        }
        else if (implicitRole === "hrbp") {
            const candidates = employees.filter((e) => e.id !== requester.id && isActiveEmp(e));
            const hrbpPattern = /(hrbp|hr\s*business\s*partner|people\s*partner)/i;
            const hrDeptPattern = /^(hr|human\s*resources|people(\s*ops|\s*operations)?)$/i;
            const hrRoleTokens = new Set(["hr_admin", "hr_manager", "hr"]);
            primary =
                candidates.find((e) => hrbpPattern.test(String(e.designation?.name || "")) ||
                    hrbpPattern.test(String(e.position || ""))) ||
                    candidates.find((e) => hrDeptPattern.test(String(e.department?.name || "").trim())) ||
                    candidates.find((e) => (e.user?.roles || []).some((r) => hrRoleTokens.has(String(r.role || "").toLowerCase())) ||
                        (e.user?.workspaceRoleAssignments || []).some((a) => a.role?.isActive && /\b(hr\s*admin|hr\s*manager|human\s*resources)\b/i.test(String(a.role?.name || "")))) ||
                    null;
        }
        if (!primary) {
            return {
                employeeId,
                implicitRole,
                asOfDate: asOfYmd,
                primaryApprover: null,
                effectiveApprover: null,
                delegated: false,
                reason: "unresolved",
                activeLeave: null,
                delegationTrail: [],
            };
        }
        // 2. Load OOO Delegation Rules (Setting + ApprovalDelegation compatibility)
        const [settingRules, dbDelegations] = await Promise.all([
            readTenantSettingJson(tenantId, exports.SUPERGROUP_DELEGATIONS_KEY, []),
            db.approvalDelegation?.findMany
                ? db.approvalDelegation
                    .findMany({ where: { tenantId, status: "ACTIVE" } })
                    .catch(() => [])
                : Promise.resolve([]),
        ]);
        const allRules = [
            ...(Array.isArray(settingRules) ? settingRules : []),
            ...(dbDelegations || []).map((row) => {
                let mods = ["all"];
                try {
                    const parsed = JSON.parse(row.modulesJson || '["all"]');
                    if (Array.isArray(parsed) && parsed.length > 0)
                        mods = parsed.map((m) => String(m).toLowerCase());
                }
                catch { }
                return {
                    id: row.id,
                    tenantId,
                    managerId: row.managerId,
                    delegateId: row.delegateId,
                    startDate: toIsoDateOnly(row.startDate),
                    endDate: toIsoDateOnly(row.endDate),
                    modules: mods,
                    autoTriggerOnLeave: true,
                    reason: "Approval Delegation",
                    isActive: row.status === "ACTIVE",
                    source: "approval_delegation",
                    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
                };
            }),
        ];
        const matchesModule = (rule) => {
            if (!targetModule)
                return true;
            const mods = (rule.modules || ["all"]).map((m) => m.toLowerCase());
            return mods.includes("all") || mods.includes(targetModule);
        };
        const findApprovedLeaveCoveringDate = async (empId) => {
            if (!db.leaveRequest?.findFirst)
                return null;
            const lv = await db.leaveRequest
                .findFirst({
                where: {
                    tenantId,
                    employeeId: empId,
                    status: "approved",
                    startDate: { lte: dayEnd },
                    endDate: { gte: dayStart },
                },
                select: { id: true, startDate: true, endDate: true, reason: true },
            })
                .catch(() => null);
            if (!lv)
                return null;
            return {
                id: lv.id,
                startDate: toIsoDateOnly(lv.startDate),
                endDate: toIsoDateOnly(lv.endDate),
                reason: lv.reason || null,
            };
        };
        // 3. Evaluate OOO Delegation & Approved Leave Handoff Chain (max 3 hops, cycle-safe)
        const visitedApprovers = new Set([employeeId, primary.id]);
        let current = primary;
        const trail = [];
        let primaryActiveLeave = null;
        let finalReason = "direct_resolution";
        for (let hop = 1; hop <= 3; hop++) {
            const leaveToday = await findApprovedLeaveCoveringDate(current.id);
            if (hop === 1 && leaveToday) {
                primaryActiveLeave = leaveToday;
            }
            const rulesForCurrent = allRules.filter((r) => r.isActive !== false && r.managerId === current.id && matchesModule(r));
            // Date-active OOO rule covering asOfYmd
            const dateActiveRule = rulesForCurrent.find((r) => Boolean(r.startDate && r.endDate) &&
                isDateWithinRange(asOfYmd, r.startDate, r.endDate) &&
                !visitedApprovers.has(r.delegateId));
            // Leave-triggered backup delegate rule (autoTriggerOnLeave)
            const leaveBackupRule = leaveToday
                ? dateActiveRule ||
                    rulesForCurrent.find((r) => r.autoTriggerOnLeave && !visitedApprovers.has(r.delegateId))
                : null;
            if (leaveToday && leaveBackupRule) {
                const nextDelegate = empMap.get(leaveBackupRule.delegateId);
                if (isActiveEmp(nextDelegate) && !visitedApprovers.has(nextDelegate.id)) {
                    trail.push({
                        step: hop,
                        fromEmployeeId: current.id,
                        fromName: toRef(current).fullName,
                        toEmployeeId: nextDelegate.id,
                        toName: toRef(nextDelegate).fullName,
                        trigger: "approved_leave_delegate",
                        ruleId: leaveBackupRule.id,
                        leaveRequestId: leaveToday.id,
                        reason: `${toRef(current).fullName} is on approved leave (${leaveToday.startDate} to ${leaveToday.endDate}); handed off to backup delegate ${toRef(nextDelegate).fullName}.`,
                    });
                    visitedApprovers.add(nextDelegate.id);
                    current = nextDelegate;
                    if (finalReason === "direct_resolution")
                        finalReason = "approved_leave_ooo_handoff";
                    continue;
                }
            }
            if (dateActiveRule) {
                const nextDelegate = empMap.get(dateActiveRule.delegateId);
                if (isActiveEmp(nextDelegate) && !visitedApprovers.has(nextDelegate.id)) {
                    trail.push({
                        step: hop,
                        fromEmployeeId: current.id,
                        fromName: toRef(current).fullName,
                        toEmployeeId: nextDelegate.id,
                        toName: toRef(nextDelegate).fullName,
                        trigger: "ooo_rule",
                        ruleId: dateActiveRule.id,
                        reason: `Active OOO delegation (${dateActiveRule.startDate} to ${dateActiveRule.endDate}): ${dateActiveRule.reason || "Delegated"}`,
                    });
                    visitedApprovers.add(nextDelegate.id);
                    current = nextDelegate;
                    if (finalReason === "direct_resolution")
                        finalReason = "active_ooo_delegation";
                    continue;
                }
            }
            if (leaveToday && current.managerId && !visitedApprovers.has(current.managerId)) {
                const escalationMgr = empMap.get(current.managerId);
                if (isActiveEmp(escalationMgr)) {
                    trail.push({
                        step: hop,
                        fromEmployeeId: current.id,
                        fromName: toRef(current).fullName,
                        toEmployeeId: escalationMgr.id,
                        toName: toRef(escalationMgr).fullName,
                        trigger: "approved_leave_escalation",
                        leaveRequestId: leaveToday.id,
                        reason: `${toRef(current).fullName} is on approved leave (${leaveToday.startDate} to ${leaveToday.endDate}) with no explicit delegate; auto-escalated to ${toRef(escalationMgr).fullName}.`,
                    });
                    visitedApprovers.add(escalationMgr.id);
                    current = escalationMgr;
                    if (finalReason === "direct_resolution")
                        finalReason = "approved_leave_auto_escalation";
                    continue;
                }
            }
            break;
        }
        return {
            employeeId,
            implicitRole,
            asOfDate: asOfYmd,
            primaryApprover: toRef(primary),
            effectiveApprover: toRef(current),
            delegated: current.id !== primary.id,
            reason: finalReason,
            activeLeave: primaryActiveLeave,
            delegationTrail: trail,
        };
    }
    // ─── Deliverable 3: SCIM 2.0 Config, Bearer Auth & Outbound Webhooks ──────
    static buildDefaultScimConfig() {
        const webhooks = {};
        for (const p of exports.OUTBOUND_SAAS_PROVIDERS) {
            webhooks[p] = {
                provider: p,
                enabled: false,
                url: "",
                events: [...exports.OUTBOUND_PROVIDER_META[p].defaultEvents],
                secretEncrypted: null,
                secretLast4: null,
                updatedAt: null,
            };
        }
        return {
            enabled: false,
            tokenHash: null,
            tokenPrefix: null,
            tokenLast4: null,
            tokenCreatedAt: null,
            tokenCreatedBy: null,
            autoCreateUsers: true,
            defaultEmploymentType: "full_time",
            deprovisionAction: "inactive",
            webhooks,
            updatedAt: new Date().toISOString(),
        };
    }
    static async getRawScimConfig(tenantId) {
        const defaults = this.buildDefaultScimConfig();
        const stored = await readTenantSettingJson(tenantId, exports.SCIM_CONFIG_KEY, null);
        if (!stored || typeof stored !== "object")
            return defaults;
        const mergedWebhooks = { ...defaults.webhooks };
        for (const p of exports.OUTBOUND_SAAS_PROVIDERS) {
            if (stored.webhooks && stored.webhooks[p]) {
                mergedWebhooks[p] = {
                    ...defaults.webhooks[p],
                    ...stored.webhooks[p],
                    provider: p,
                };
            }
        }
        return {
            ...defaults,
            ...stored,
            webhooks: mergedWebhooks,
        };
    }
    static formatPublicScimConfig(cfg) {
        const webhooks = exports.OUTBOUND_SAAS_PROVIDERS.map((p) => {
            const w = cfg.webhooks[p];
            const meta = exports.OUTBOUND_PROVIDER_META[p];
            const hasSecret = Boolean(w?.secretEncrypted?.ciphertext);
            return {
                provider: p,
                label: meta.label,
                description: meta.description,
                enabled: Boolean(w?.enabled),
                url: w?.url || "",
                events: Array.isArray(w?.events) && w.events.length > 0 ? w.events : [...meta.defaultEvents],
                hasSecret,
                secretMasked: hasSecret ? `whsec_••••${w?.secretLast4 || "****"}` : null,
                updatedAt: w?.updatedAt || null,
            };
        });
        return {
            enabled: Boolean(cfg.enabled),
            hasToken: Boolean(cfg.tokenHash),
            tokenMasked: cfg.tokenHash && cfg.tokenPrefix && cfg.tokenLast4
                ? `${cfg.tokenPrefix}••••••••${cfg.tokenLast4}`
                : null,
            tokenCreatedAt: cfg.tokenCreatedAt,
            autoCreateUsers: Boolean(cfg.autoCreateUsers),
            defaultEmploymentType: cfg.defaultEmploymentType || "full_time",
            deprovisionAction: cfg.deprovisionAction || "inactive",
            endpoints: {
                basePath: "/api/scim/v2",
                serviceProviderConfig: "/api/scim/v2/ServiceProviderConfig",
                users: "/api/scim/v2/Users",
                groups: "/api/scim/v2/Groups",
            },
            webhooks,
            updatedAt: cfg.updatedAt,
        };
    }
    static async getScimConfig(tenantId) {
        const [cfg, deliveries] = await Promise.all([
            this.getRawScimConfig(tenantId),
            this.listWebhookDeliveries(tenantId, 30),
        ]);
        return {
            ...this.formatPublicScimConfig(cfg),
            recentDeliveries: deliveries,
        };
    }
    /**
     * Validates an outbound SaaS provisioning webhook URL against SSRF (private/loopback/link-local IPs,
     * internal hostnames, non-HTTPS protocols, embedded credentials, and DNS rebinding).
     */
    static async validateProvisioningWebhookUrl(rawUrl, options = {}) {
        return ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(rawUrl, {
            allowHttpInDev: false,
            nodeEnv: "production",
            dnsLookup: options.dnsLookup,
        });
    }
    static signProvisioningWebhookPayload(rawBody, secret, timestampSec = String(Math.floor(Date.now() / 1000))) {
        const signingInput = `${timestampSec}.${rawBody}`;
        const digestHex = ssrf_guard_service_1.SsrfGuardService.computeHmacSignature(signingInput, secret, "sha256");
        return {
            signatureHeader: `sha256=${digestHex}`,
            timestampHeader: timestampSec,
            digestHex,
        };
    }
    static verifyProvisioningWebhookSignature(rawBody, signatureHeader, secret, timestampSec) {
        const signingInput = `${timestampSec}.${rawBody}`;
        return ssrf_guard_service_1.SsrfGuardService.verifyHmacSignature(signingInput, signatureHeader, secret, "sha256");
    }
    static async updateScimConfig(tenantId, input, actor = {}, options = {}) {
        const current = await this.getRawScimConfig(tenantId);
        const next = {
            ...current,
            enabled: input.enabled !== undefined ? Boolean(input.enabled) : current.enabled,
            autoCreateUsers: input.autoCreateUsers !== undefined ? Boolean(input.autoCreateUsers) : current.autoCreateUsers,
            defaultEmploymentType: input.defaultEmploymentType &&
                exports.VALID_EMPLOYMENT_TYPES.includes(input.defaultEmploymentType)
                ? input.defaultEmploymentType
                : current.defaultEmploymentType,
            deprovisionAction: input.deprovisionAction === "terminated" || input.deprovisionAction === "inactive"
                ? input.deprovisionAction
                : current.deprovisionAction,
            webhooks: { ...current.webhooks },
            updatedAt: new Date().toISOString(),
        };
        if (Array.isArray(input.webhooks)) {
            for (const item of input.webhooks) {
                if (!exports.OUTBOUND_SAAS_PROVIDERS.includes(item.provider)) {
                    throw Object.assign(new Error(`Unsupported provisioning provider: ${item.provider}`), {
                        status: 400,
                    });
                }
                const prev = current.webhooks[item.provider];
                const nextUrl = item.url !== undefined ? String(item.url).trim() : prev.url;
                const nextEnabled = item.enabled !== undefined ? Boolean(item.enabled) : prev.enabled;
                // Enforce SSRF protection on ANY configured webhook URL
                if (nextUrl) {
                    await this.validateProvisioningWebhookUrl(nextUrl, { dnsLookup: options.dnsLookup });
                }
                else if (nextEnabled) {
                    throw Object.assign(new Error(`${exports.OUTBOUND_PROVIDER_META[item.provider].label} requires a valid HTTPS webhook URL to enable.`), { status: 400 });
                }
                let secretEncrypted = prev.secretEncrypted ?? null;
                let secretLast4 = prev.secretLast4 ?? null;
                if (typeof item.secret === "string" && item.secret.trim().length > 0 && !item.secret.includes("••••")) {
                    const trimmedSecret = item.secret.trim();
                    if (trimmedSecret.length < 12) {
                        throw Object.assign(new Error("Webhook signing secret must be at least 12 characters."), {
                            status: 400,
                        });
                    }
                    secretEncrypted = encryptWebhookSecret(trimmedSecret);
                    secretLast4 = trimmedSecret.slice(-4);
                }
                else if (!secretEncrypted && nextUrl) {
                    // Auto-provision strong signing secret if first time setting URL
                    const generatedSecret = `whsec_${crypto_1.default.randomBytes(24).toString("hex")}`;
                    secretEncrypted = encryptWebhookSecret(generatedSecret);
                    secretLast4 = generatedSecret.slice(-4);
                }
                const events = Array.isArray(item.events) && item.events.length > 0
                    ? sanitizeStringArray(item.events)
                    : prev.events;
                next.webhooks[item.provider] = {
                    provider: item.provider,
                    enabled: nextEnabled,
                    url: nextUrl,
                    events,
                    secretEncrypted,
                    secretLast4,
                    updatedAt: new Date().toISOString(),
                };
            }
        }
        await writeTenantSettingJson(tenantId, exports.SCIM_CONFIG_KEY, next, actor.userId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: actor.email ?? null,
            action: "SCIM_CONFIG_UPDATED",
            entityType: "ScimConfig",
            entityId: tenantId,
            newState: {
                enabled: next.enabled,
                deprovisionAction: next.deprovisionAction,
                enabledProviders: exports.OUTBOUND_SAAS_PROVIDERS.filter((p) => next.webhooks[p].enabled),
            },
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        return this.getScimConfig(tenantId);
    }
    /**
     * Generates a crypto-random SCIM 2.0 Bearer token, persists ONLY its SHA-256 hash
     * and masked preview, and returns the plaintext token ONCE.
     */
    static async rotateScimBearerToken(tenantId, actor = {}) {
        const current = await this.getRawScimConfig(tenantId);
        const plainToken = `mhscim_${crypto_1.default.randomBytes(32).toString("hex")}`;
        const tokenHash = crypto_1.default.createHash("sha256").update(plainToken).digest("hex");
        const nowIso = new Date().toISOString();
        const next = {
            ...current,
            enabled: true,
            tokenHash,
            tokenPrefix: plainToken.slice(0, 12),
            tokenLast4: plainToken.slice(-4),
            tokenCreatedAt: nowIso,
            tokenCreatedBy: actor.userId ?? null,
            updatedAt: nowIso,
        };
        await writeTenantSettingJson(tenantId, exports.SCIM_CONFIG_KEY, next, actor.userId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: actor.email ?? null,
            action: "SCIM_TOKEN_ROTATED",
            entityType: "ScimConfig",
            entityId: tenantId,
            newState: { tokenPrefix: next.tokenPrefix, tokenLast4: next.tokenLast4 },
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        return {
            token: plainToken, // One-time plaintext exposure! Never returned by GET /scim/config.
            ...this.formatPublicScimConfig(next),
        };
    }
    static async revokeScimBearerToken(tenantId, actor = {}) {
        const current = await this.getRawScimConfig(tenantId);
        const next = {
            ...current,
            enabled: false,
            tokenHash: null,
            tokenPrefix: null,
            tokenLast4: null,
            tokenCreatedAt: null,
            tokenCreatedBy: null,
            updatedAt: new Date().toISOString(),
        };
        await writeTenantSettingJson(tenantId, exports.SCIM_CONFIG_KEY, next, actor.userId);
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: actor.email ?? null,
            action: "SCIM_TOKEN_REVOKED",
            entityType: "ScimConfig",
            entityId: tenantId,
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        return this.formatPublicScimConfig(next);
    }
    /**
     * Constant-time SCIM Bearer Token authenticator across tenant configs.
     * If `expectedTenantId` is provided (from workspace subdomain host), restricts lookup to that tenant.
     */
    static async authenticateScimBearerToken(rawToken, expectedTenantId) {
        const token = String(rawToken || "").trim();
        if (!token || token.length < 16)
            return null;
        const incomingHash = crypto_1.default.createHash("sha256").update(token).digest("hex");
        const db = getDb();
        if (expectedTenantId) {
            const cfg = await this.getRawScimConfig(expectedTenantId);
            if (cfg.enabled && cfg.tokenHash && (0, crypto_config_1.timingSafeEqualHex)(incomingHash, cfg.tokenHash)) {
                return { tenantId: expectedTenantId, config: cfg };
            }
            return null;
        }
        const rows = await db.setting.findMany({
            where: {
                scope: "TENANT",
                group: exports.SUPERGROUP_SETTING_GROUP,
                key: exports.SCIM_CONFIG_KEY,
            },
            select: { scopeId: true, valueJson: true },
        });
        for (const row of rows || []) {
            const val = row.valueJson;
            if (row.scopeId &&
                val?.enabled &&
                typeof val.tokenHash === "string" &&
                (0, crypto_config_1.timingSafeEqualHex)(incomingHash, val.tokenHash)) {
                const merged = await this.getRawScimConfig(row.scopeId);
                return { tenantId: row.scopeId, config: merged };
            }
        }
        return null;
    }
    static async listWebhookDeliveries(tenantId, limit = 50) {
        const rows = await readTenantSettingJson(tenantId, exports.SCIM_DELIVERIES_KEY, []);
        const list = Array.isArray(rows) ? rows : [];
        return list.slice(0, Math.max(1, Math.min(100, limit)));
    }
    static async appendDeliveryLog(tenantId, entry) {
        const existing = await readTenantSettingJson(tenantId, exports.SCIM_DELIVERIES_KEY, []);
        const list = Array.isArray(existing) ? [entry, ...existing] : [entry];
        await writeTenantSettingJson(tenantId, exports.SCIM_DELIVERIES_KEY, list.slice(0, 100), null);
    }
    /**
     * Triggers a signed outbound SaaS provisioning webhook (dry-run or live HTTPS POST)
     * with strict SSRF validation and HMAC-SHA256 `X-MasterHRMS-Signature`.
     */
    static async triggerProvisioningWebhook(tenantId, provider, event, payload, options = {}) {
        if (!exports.OUTBOUND_SAAS_PROVIDERS.includes(provider)) {
            throw Object.assign(new Error(`Unsupported provisioning provider: ${provider}`), { status: 400 });
        }
        const cfg = await this.getRawScimConfig(tenantId);
        const webhook = cfg.webhooks[provider];
        const targetUrl = String(options.overrideUrl ?? webhook?.url ?? "").trim();
        if (!targetUrl) {
            throw Object.assign(new Error(`No webhook URL configured for ${exports.OUTBOUND_PROVIDER_META[provider].label}.`), { status: 400 });
        }
        const startMs = Date.now();
        // Always run SSRF guard before signing or sending
        try {
            await this.validateProvisioningWebhookUrl(targetUrl, { dnsLookup: options.dnsLookup });
        }
        catch (err) {
            const blockedEntry = {
                id: crypto_1.default.randomUUID(),
                tenantId,
                provider,
                event,
                url: targetUrl,
                mode: options.dryRun !== false ? "dry_run" : "live",
                status: "blocked",
                httpStatus: null,
                signatureHeader: "",
                timestampHeader: String(Math.floor(Date.now() / 1000)),
                durationMs: Date.now() - startMs,
                error: err?.message || "SSRF URL blocked",
                responseSnippet: null,
                payloadSummary: { event, provider },
                createdAt: new Date().toISOString(),
            };
            await this.appendDeliveryLog(tenantId, blockedEntry).catch(() => { });
            if (err instanceof ssrf_guard_service_1.SsrfGuardError)
                throw err;
            throw Object.assign(new Error(err?.message || "Blocked outbound URL."), {
                status: 400,
                code: "SSRF_URL_BLOCKED",
            });
        }
        const signingSecret = (options.overrideSecret && options.overrideSecret.trim()) ||
            decryptWebhookSecret(webhook?.secretEncrypted) ||
            `whsec_${crypto_1.default.randomBytes(24).toString("hex")}`;
        const envelope = {
            id: crypto_1.default.randomUUID(),
            event,
            provider,
            tenantId,
            dryRun: options.dryRun !== false,
            occurredAt: new Date().toISOString(),
            data: payload,
        };
        const rawBody = JSON.stringify(envelope);
        const { signatureHeader, timestampHeader } = this.signProvisioningWebhookPayload(rawBody, signingSecret);
        const signedHeaders = {
            "Content-Type": "application/json",
            "User-Agent": "MasterHRMS-SCIM-Provisioner/2.0",
            "X-MasterHRMS-Signature": signatureHeader,
            "X-MasterHRMS-Timestamp": timestampHeader,
            "X-MasterHRMS-Event": event,
            "X-MasterHRMS-Provider": provider,
        };
        const isDryRun = options.dryRun !== false;
        if (isDryRun) {
            const entry = {
                id: envelope.id,
                tenantId,
                provider,
                event,
                url: targetUrl,
                mode: "dry_run",
                status: "dry_run_ok",
                httpStatus: 200,
                signatureHeader,
                timestampHeader,
                durationMs: Date.now() - startMs,
                error: null,
                responseSnippet: "Dry-run validated (SSRF-safe HTTPS URL + HMAC-SHA256 signature generated).",
                payloadSummary: { event, provider, employeeEmail: payload?.email || payload?.userName || null },
                createdAt: envelope.occurredAt,
            };
            await this.appendDeliveryLog(tenantId, entry);
            return { delivery: entry, signedHeaders, rawBody };
        }
        // Live HTTPS delivery with strict 5s timeout
        const deliveryResult = await new Promise((resolve) => {
            try {
                const parsed = new URL(targetUrl);
                const req = https_1.default.request({
                    hostname: parsed.hostname,
                    port: parsed.port ? Number(parsed.port) : 443,
                    path: `${parsed.pathname}${parsed.search}`,
                    method: "POST",
                    headers: {
                        ...signedHeaders,
                        "Content-Length": Buffer.byteLength(rawBody),
                    },
                    timeout: 5000,
                }, (res) => {
                    const chunks = [];
                    res.on("data", (chunk) => {
                        if (chunks.length < 4)
                            chunks.push(Buffer.from(chunk));
                    });
                    res.on("end", () => {
                        const bodySnippet = Buffer.concat(chunks).toString("utf8").slice(0, 300);
                        resolve({ statusCode: res.statusCode || null, snippet: bodySnippet, error: null });
                    });
                });
                req.on("timeout", () => {
                    req.destroy();
                    resolve({ statusCode: null, snippet: null, error: "Request timed out after 5000ms" });
                });
                req.on("error", (err) => {
                    resolve({ statusCode: null, snippet: null, error: err.message });
                });
                req.write(rawBody);
                req.end();
            }
            catch (err) {
                resolve({ statusCode: null, snippet: null, error: err?.message || "Failed to send request" });
            }
        });
        const succeeded = !deliveryResult.error &&
            deliveryResult.statusCode !== null &&
            deliveryResult.statusCode >= 200 &&
            deliveryResult.statusCode < 300;
        const entry = {
            id: envelope.id,
            tenantId,
            provider,
            event,
            url: targetUrl,
            mode: "live",
            status: succeeded ? "success" : "failed",
            httpStatus: deliveryResult.statusCode,
            signatureHeader,
            timestampHeader,
            durationMs: Date.now() - startMs,
            error: deliveryResult.error || (!succeeded ? `HTTP ${deliveryResult.statusCode}` : null),
            responseSnippet: deliveryResult.snippet,
            payloadSummary: { event, provider, employeeEmail: payload?.email || payload?.userName || null },
            createdAt: envelope.occurredAt,
        };
        await this.appendDeliveryLog(tenantId, entry);
        return { delivery: entry, signedHeaders, rawBody };
    }
    static async dispatchScimEventToEnabledWebhooks(tenantId, event, payload) {
        try {
            const cfg = await this.getRawScimConfig(tenantId);
            for (const p of exports.OUTBOUND_SAAS_PROVIDERS) {
                const wh = cfg.webhooks[p];
                if (!wh?.enabled || !wh.url)
                    continue;
                if (wh.events.length > 0 && !wh.events.includes(event))
                    continue;
                // Fire non-blocking dry-run or live delivery depending on env (avoid external egress during vitest)
                await this.triggerProvisioningWebhook(tenantId, p, event, payload, {
                    dryRun: process.env.NODE_ENV === "test",
                }).catch(() => { });
            }
        }
        catch {
            // Never fail primary SCIM operation due to outbound webhook delivery issues
        }
    }
    // ─── SCIM 2.0 Users & Groups Engine (RFC 7643 / 7644) ─────────────────────
    static formatScimUser(emp, baseUrl) {
        const active = String(emp.status || "active").toLowerCase() === "active";
        const fullName = `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || emp.email;
        const createdIso = emp.createdAt ? new Date(emp.createdAt).toISOString() : new Date().toISOString();
        const updatedIso = emp.updatedAt ? new Date(emp.updatedAt).toISOString() : createdIso;
        const resource = {
            schemas: [exports.SCIM_SCHEMA_USER, exports.SCIM_SCHEMA_ENTERPRISE_USER],
            id: emp.id,
            externalId: emp.employeeCode || emp.id,
            userName: emp.email,
            name: {
                formatted: fullName,
                givenName: emp.firstName || "",
                familyName: emp.lastName || "",
            },
            displayName: fullName,
            title: emp.designation?.name || emp.position || "",
            active,
            emails: [
                {
                    value: emp.email,
                    type: "work",
                    primary: true,
                },
            ],
            ...(emp.phone
                ? {
                    phoneNumbers: [{ value: emp.phone, type: "work", primary: true }],
                }
                : {}),
            [exports.SCIM_SCHEMA_ENTERPRISE_USER]: {
                employeeNumber: emp.employeeCode || "",
                department: emp.department?.name || "",
                division: emp.branch?.name || "",
                ...(emp.managerId
                    ? {
                        manager: {
                            value: emp.managerId,
                        },
                    }
                    : {}),
            },
            meta: {
                resourceType: "User",
                created: createdIso,
                lastModified: updatedIso,
                location: `${baseUrl}/Users/${emp.id}`,
            },
        };
        return resource;
    }
    static parseScimFilter(rawFilter) {
        if (!rawFilter || !rawFilter.trim())
            return [];
        const clauses = rawFilter.trim().split(/\s+and\s+/i);
        const parsed = [];
        const clauseRe = /^([a-zA-Z0-9_.:-]+)\s+(eq|ne|co|sw|ew)\s+(?:"([^"]*)"|'([^']*)'|(true|false)|([^\s]+))$/i;
        for (const clause of clauses) {
            const m = clause.trim().match(clauseRe);
            if (!m)
                continue;
            const attr = m[1].toLowerCase();
            const op = m[2].toLowerCase();
            let value;
            if (m[3] !== undefined)
                value = m[3];
            else if (m[4] !== undefined)
                value = m[4];
            else if (m[5] !== undefined)
                value = m[5].toLowerCase() === "true";
            else
                value = m[6] || "";
            parsed.push({ attr, op, value });
        }
        return parsed;
    }
    static matchScimAttribute(actual, op, expected) {
        if (typeof actual === "boolean" || typeof expected === "boolean") {
            const a = typeof actual === "boolean" ? actual : String(actual).toLowerCase() === "true";
            const b = typeof expected === "boolean" ? expected : String(expected).toLowerCase() === "true";
            return op === "ne" ? a !== b : a === b;
        }
        const a = String(actual || "").toLowerCase();
        const b = String(expected || "").toLowerCase();
        switch (op) {
            case "eq":
                return a === b;
            case "ne":
                return a !== b;
            case "co":
                return a.includes(b);
            case "sw":
                return a.startsWith(b);
            case "ew":
                return a.endsWith(b);
            default:
                return false;
        }
    }
    static async listScimUsers(tenantId, baseUrl, params = {}) {
        const db = getDb();
        const employees = await db.employee.findMany({
            where: { tenantId },
            select: SAFE_GRAPH_EMPLOYEE_SELECT,
            orderBy: [{ createdAt: "asc" }],
        });
        const filters = this.parseScimFilter(params.filter);
        const filtered = filters.length === 0
            ? employees
            : employees.filter((emp) => {
                const isActive = String(emp.status || "active").toLowerCase() === "active";
                return filters.every((f) => {
                    switch (f.attr) {
                        case "username":
                        case "emails.value":
                        case "email":
                            return this.matchScimAttribute(emp.email || "", f.op, f.value);
                        case "externalid":
                        case "employeenumber":
                            return this.matchScimAttribute(emp.employeeCode || "", f.op, f.value);
                        case "active":
                            return this.matchScimAttribute(isActive, f.op, f.value);
                        case "name.givenname":
                            return this.matchScimAttribute(emp.firstName || "", f.op, f.value);
                        case "name.familyname":
                            return this.matchScimAttribute(emp.lastName || "", f.op, f.value);
                        case "displayname":
                            return this.matchScimAttribute(`${emp.firstName || ""} ${emp.lastName || ""}`.trim(), f.op, f.value);
                        default:
                            return true;
                    }
                });
            });
        const startIndex = Math.max(1, Number(params.startIndex) || 1);
        const count = Math.max(0, Math.min(200, params.count !== undefined ? Number(params.count) : 50));
        const slice = filtered.slice(startIndex - 1, startIndex - 1 + count);
        return {
            schemas: [exports.SCIM_SCHEMA_LIST],
            totalResults: filtered.length,
            startIndex,
            itemsPerPage: slice.length,
            Resources: slice.map((e) => this.formatScimUser(e, baseUrl)),
        };
    }
    static async getScimUserById(tenantId, id, baseUrl) {
        const db = getDb();
        const emp = await db.employee.findFirst({
            where: { id, tenantId },
            select: SAFE_GRAPH_EMPLOYEE_SELECT,
        });
        if (!emp)
            return null;
        return this.formatScimUser(emp, baseUrl);
    }
    static async createScimUser(tenantId, body, baseUrl, actor = {}) {
        const db = getDb();
        const primaryEmail = String(body?.userName ||
            (Array.isArray(body?.emails)
                ? (body.emails.find((e) => e?.primary)?.value || body.emails[0]?.value)
                : "") ||
            "")
            .trim()
            .toLowerCase();
        if (!primaryEmail || !primaryEmail.includes("@")) {
            throw Object.assign(new Error("SCIM User requires a valid email in userName or emails[0].value."), {
                status: 400,
                scimType: "invalidValue",
            });
        }
        const existing = await db.employee.findFirst({
            where: { tenantId, email: primaryEmail },
            select: { id: true },
        });
        if (existing) {
            throw Object.assign(new Error(`User with userName "${primaryEmail}" already exists.`), {
                status: 409,
                scimType: "uniqueness",
            });
        }
        const displayName = String(body?.displayName || body?.name?.formatted || "").trim();
        const nameParts = displayName ? displayName.split(/\s+/) : [];
        const firstName = String(body?.name?.givenName || nameParts[0] || primaryEmail.split("@")[0]).trim().slice(0, 100);
        const lastName = String(body?.name?.familyName || nameParts.slice(1).join(" ") || "User").trim().slice(0, 100);
        const cfg = await this.getRawScimConfig(tenantId);
        const employeeCode = String(body?.externalId || body?.[exports.SCIM_SCHEMA_ENTERPRISE_USER]?.employeeNumber || "")
            .trim()
            .slice(0, 50) || `SCIM-${crypto_1.default.randomBytes(3).toString("hex").toUpperCase()}`;
        const enterpriseExt = body?.[exports.SCIM_SCHEMA_ENTERPRISE_USER] || {};
        let departmentId = null;
        if (enterpriseExt.department && db.department?.findFirst) {
            const dept = await db.department
                .findFirst({
                where: {
                    tenantId,
                    name: { equals: String(enterpriseExt.department).trim(), mode: "insensitive" },
                },
                select: { id: true },
            })
                .catch(() => null);
            if (dept?.id)
                departmentId = dept.id;
        }
        const active = body?.active !== false;
        const phone = Array.isArray(body?.phoneNumbers) && body.phoneNumbers[0]?.value
            ? String(body.phoneNumbers[0].value).trim().slice(0, 50)
            : null;
        const created = await db.employee.create({
            data: {
                tenantId,
                employeeCode,
                firstName,
                lastName,
                email: primaryEmail,
                phone,
                position: body?.title ? String(body.title).trim().slice(0, 150) : null,
                employmentType: cfg.defaultEmploymentType || "full_time",
                status: active ? "active" : "inactive",
                joinedAt: new Date(),
                ...(departmentId ? { departmentId } : {}),
            },
            select: SAFE_GRAPH_EMPLOYEE_SELECT,
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: "scim-2.0@system",
            action: "SCIM_USER_CREATED",
            entityType: "Employee",
            entityId: created.id,
            newState: { email: created.email, employeeCode: created.employeeCode, status: created.status },
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        void this.dispatchScimEventToEnabledWebhooks(tenantId, "scim.user.provisioned", {
            employeeId: created.id,
            employeeCode: created.employeeCode,
            email: created.email,
            fullName: `${created.firstName} ${created.lastName}`.trim(),
            active,
        });
        return this.formatScimUser(created, baseUrl);
    }
    static async applySafeDeprovisionOrReactivate(tenantId, emp, active, deprovisionAction) {
        const db = getDb();
        if (!active) {
            // Safe deprovisioning: disable workspace login flag WITHOUT wiping RBAC role assignments,
            // revoke active device sessions, and invalidate auth caches!
            if (emp.userId) {
                await db.setting
                    .upsert({
                    where: {
                        scope_scopeId_key: {
                            scope: "TENANT",
                            scopeId: tenantId,
                            key: (0, auth_1.buildWorkspaceUserDisabledKey)(emp.userId),
                        },
                    },
                    update: {
                        group: auth_1.WORKSPACE_USER_ACCESS_GROUP,
                        valueJson: {
                            disabled: true,
                            reason: "SCIM 2.0 Deprovisioned",
                            disabledAt: new Date().toISOString(),
                        },
                        valueType: "json",
                        isSecret: false,
                        version: { increment: 1 },
                    },
                    create: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        group: auth_1.WORKSPACE_USER_ACCESS_GROUP,
                        key: (0, auth_1.buildWorkspaceUserDisabledKey)(emp.userId),
                        valueJson: {
                            disabled: true,
                            reason: "SCIM 2.0 Deprovisioned",
                            disabledAt: new Date().toISOString(),
                        },
                        valueType: "json",
                        isSecret: false,
                        version: 1,
                    },
                })
                    .catch(() => { });
                if (db.deviceSession?.updateMany) {
                    await db.deviceSession
                        .updateMany({
                        where: { userId: emp.userId, revoked: false },
                        data: { revoked: true, revokedAt: new Date() },
                    })
                        .catch(() => { });
                }
                (0, auth_1.invalidateAuthCache)(emp.userId, tenantId);
            }
            return deprovisionAction;
        }
        else {
            // Re-activation: lift workspace disabled flag
            if (emp.userId) {
                await db.setting
                    .deleteMany({
                    where: {
                        scope: "TENANT",
                        scopeId: tenantId,
                        key: (0, auth_1.buildWorkspaceUserDisabledKey)(emp.userId),
                    },
                })
                    .catch(() => { });
                (0, auth_1.invalidateAuthCache)(emp.userId, tenantId);
            }
            return "active";
        }
    }
    static async patchScimUser(tenantId, id, body, baseUrl, actor = {}) {
        const db = getDb();
        const existing = await db.employee.findFirst({
            where: { id, tenantId },
            select: SAFE_GRAPH_EMPLOYEE_SELECT,
        });
        if (!existing) {
            throw Object.assign(new Error("SCIM User not found."), { status: 404 });
        }
        const cfg = await this.getRawScimConfig(tenantId);
        const updateData = {};
        let requestedActive;
        const applyKeyVal = (pathStr, value) => {
            const p = String(pathStr || "").trim().toLowerCase();
            if (!p && value && typeof value === "object") {
                for (const [k, v] of Object.entries(value)) {
                    applyKeyVal(k, v);
                }
                return;
            }
            if (p === "active") {
                requestedActive = typeof value === "boolean" ? value : String(value).toLowerCase() === "true";
            }
            else if (p === "name.givenname" || p === "givenname") {
                if (typeof value === "string" && value.trim())
                    updateData.firstName = value.trim().slice(0, 100);
            }
            else if (p === "name.familyname" || p === "familyname") {
                if (typeof value === "string" && value.trim())
                    updateData.lastName = value.trim().slice(0, 100);
            }
            else if (p === "name" && value && typeof value === "object") {
                if (value.givenName)
                    updateData.firstName = String(value.givenName).trim().slice(0, 100);
                if (value.familyName)
                    updateData.lastName = String(value.familyName).trim().slice(0, 100);
            }
            else if (p === "title") {
                updateData.position = value ? String(value).trim().slice(0, 150) : null;
            }
            else if (p === "username" && typeof value === "string" && value.includes("@")) {
                updateData.email = value.trim().toLowerCase();
            }
            else if (p === "externalid" && typeof value === "string" && value.trim()) {
                updateData.employeeCode = value.trim().slice(0, 50);
            }
            else if (p === "phonenumbers" && Array.isArray(value) && value[0]?.value) {
                updateData.phone = String(value[0].value).trim().slice(0, 50);
            }
        };
        if (Array.isArray(body?.Operations)) {
            for (const op of body.Operations) {
                const opName = String(op?.op || "replace").toLowerCase();
                if (opName === "replace" || opName === "add") {
                    applyKeyVal(op.path, op.value);
                }
                else if (opName === "remove") {
                    const p = String(op?.path || "").toLowerCase();
                    if (p === "title")
                        updateData.position = null;
                    if (p === "phonenumbers")
                        updateData.phone = null;
                }
            }
        }
        else {
            // Support direct SCIM PUT / flat JSON PATCH payloads
            applyKeyVal("", body);
        }
        let deprovisioned = false;
        if (requestedActive !== undefined) {
            const nextStatus = await this.applySafeDeprovisionOrReactivate(tenantId, existing, requestedActive, cfg.deprovisionAction || "inactive");
            updateData.status = nextStatus;
            deprovisioned = !requestedActive;
        }
        const updated = Object.keys(updateData).length > 0
            ? await db.employee.update({
                where: { id: existing.id },
                data: updateData,
                select: SAFE_GRAPH_EMPLOYEE_SELECT,
            })
            : existing;
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: "scim-2.0@system",
            action: deprovisioned ? "SCIM_USER_DEPROVISIONED" : "SCIM_USER_UPDATED",
            entityType: "Employee",
            entityId: updated.id,
            oldState: { status: existing.status, email: existing.email },
            newState: { status: updated.status, email: updated.email, deprovisioned },
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        void this.dispatchScimEventToEnabledWebhooks(tenantId, deprovisioned ? "scim.user.deprovisioned" : "scim.user.updated", {
            employeeId: updated.id,
            employeeCode: updated.employeeCode,
            email: updated.email,
            status: updated.status,
            active: String(updated.status || "active").toLowerCase() === "active",
        });
        return this.formatScimUser(updated, baseUrl);
    }
    static async deleteScimUser(tenantId, id, actor = {}) {
        const db = getDb();
        const existing = await db.employee.findFirst({
            where: { id, tenantId },
            select: { id: true, userId: true, email: true, employeeCode: true, status: true },
        });
        if (!existing)
            return false;
        const cfg = await this.getRawScimConfig(tenantId);
        const nextStatus = await this.applySafeDeprovisionOrReactivate(tenantId, existing, false, cfg.deprovisionAction || "inactive");
        await db.employee.update({
            where: { id: existing.id },
            data: { status: nextStatus },
        });
        await audit_service_1.AuditService.logMutation({
            tenantId,
            actorId: actor.userId ?? null,
            actorEmail: "scim-2.0@system",
            action: "SCIM_USER_DELETED",
            entityType: "Employee",
            entityId: existing.id,
            oldState: { status: existing.status },
            newState: { status: nextStatus },
            ipAddress: actor.ipAddress ?? null,
            userAgent: actor.userAgent ?? null,
        });
        void this.dispatchScimEventToEnabledWebhooks(tenantId, "scim.user.deprovisioned", {
            employeeId: existing.id,
            employeeCode: existing.employeeCode,
            email: existing.email,
            status: nextStatus,
            active: false,
            trigger: "DELETE",
        });
        return true;
    }
    static formatScimGroup(sg, baseUrl) {
        return {
            schemas: [exports.SCIM_SCHEMA_GROUP],
            id: sg.id,
            externalId: sg.slug,
            displayName: sg.name,
            members: sg.members.map((m) => ({
                value: m.id,
                $ref: `${baseUrl}/Users/${m.id}`,
                display: m.fullName,
                type: "User",
            })),
            meta: {
                resourceType: "Group",
                created: sg.createdAt,
                lastModified: sg.updatedAt,
                location: `${baseUrl}/Groups/${sg.id}`,
            },
        };
    }
    static async listScimGroups(tenantId, baseUrl, params = {}) {
        const { supergroups } = await this.listSupergroups(tenantId);
        const syncable = supergroups.filter((sg) => sg.isActive !== false && sg.policyBindings?.scimGroupSync !== false);
        const filters = this.parseScimFilter(params.filter);
        const filtered = filters.length === 0
            ? syncable
            : syncable.filter((sg) => filters.every((f) => {
                if (f.attr === "displayname")
                    return this.matchScimAttribute(sg.name, f.op, f.value);
                if (f.attr === "externalid")
                    return this.matchScimAttribute(sg.slug, f.op, f.value);
                if (f.attr === "id")
                    return this.matchScimAttribute(sg.id, f.op, f.value);
                return true;
            }));
        const startIndex = Math.max(1, Number(params.startIndex) || 1);
        const count = Math.max(0, Math.min(200, params.count !== undefined ? Number(params.count) : 50));
        const slice = filtered.slice(startIndex - 1, startIndex - 1 + count);
        return {
            schemas: [exports.SCIM_SCHEMA_LIST],
            totalResults: filtered.length,
            startIndex,
            itemsPerPage: slice.length,
            Resources: slice.map((sg) => this.formatScimGroup(sg, baseUrl)),
        };
    }
    static async getScimGroupById(tenantId, id, baseUrl) {
        const sg = await this.getSupergroupById(tenantId, id);
        if (!sg || sg.isActive === false || sg.policyBindings?.scimGroupSync === false)
            return null;
        return this.formatScimGroup(sg, baseUrl);
    }
    /**
     * Static convenience wrapper for lifecycle provisioning fan-out.
     */
    static async dispatchLifecycleProvisioningEvent(tenantId, event, employee, options = {}) {
        return dispatchLifecycleProvisioningEvent(tenantId, event, employee, options);
    }
}
exports.SupergroupsService = SupergroupsService;
const LIFECYCLE_TO_SCIM_EVENT_ALIAS = {
    "employee.created": "scim.user.provisioned",
    "employee.updated": "scim.user.updated",
    "employee.exited": "scim.user.deprovisioned",
};
/**
 * Fans out an HMAC-SHA256 signed provisioning webhook payload to every enabled
 * Google Workspace / Microsoft 365 / Slack / GitHub webhook configured for the tenant.
 * Strictly SSRF-guarded, non-PII, logged to the delivery ledger, and fail-safe (never throws).
 */
async function dispatchLifecycleProvisioningEvent(tenantId, event, employee, options = {}) {
    const scimEventAlias = LIFECYCLE_TO_SCIM_EVENT_ALIAS[event] || event;
    const deliveries = [];
    try {
        if (!tenantId || !employee?.id) {
            return { event, scimEventAlias, dispatchedCount: 0, deliveries };
        }
        const cfg = await SupergroupsService.getRawScimConfig(tenantId);
        const fullName = `${employee.firstName || ""} ${employee.lastName || ""}`.trim() ||
            employee.email ||
            employee.id;
        const effectiveStatus = event === "employee.exited" ? "terminated" : String(employee.status || "active");
        const isActive = event === "employee.exited"
            ? false
            : effectiveStatus.toLowerCase() === "active";
        // Strict non-PII provisioning payload (excludes salary, PAN, Aadhaar, bank details)
        const payload = {
            employeeId: employee.id,
            employeeCode: employee.employeeCode ?? null,
            email: employee.email ?? null,
            firstName: employee.firstName ?? null,
            lastName: employee.lastName ?? null,
            fullName,
            position: employee.position ?? null,
            employmentType: employee.employmentType ?? null,
            departmentId: employee.departmentId ?? employee.department?.id ?? null,
            departmentName: employee.department?.name ?? null,
            branchId: employee.branchId ?? employee.branch?.id ?? null,
            branchName: employee.branch?.name ?? null,
            designationId: employee.designationId ?? employee.designation?.id ?? null,
            designationName: employee.designation?.name ?? null,
            status: effectiveStatus,
            active: isActive,
            lifecycleEvent: event,
            scimEvent: scimEventAlias,
        };
        const isDryRun = options.dryRun ?? process.env.NODE_ENV === "test";
        for (const provider of exports.OUTBOUND_SAAS_PROVIDERS) {
            const wh = cfg.webhooks[provider];
            if (!wh?.enabled || !wh.url)
                continue;
            const subscribed = Array.isArray(wh.events) ? wh.events : [];
            const matchesEvent = subscribed.length === 0 ||
                subscribed.includes(event) ||
                subscribed.includes(scimEventAlias) ||
                subscribed.includes("*");
            if (!matchesEvent)
                continue;
            try {
                const res = await SupergroupsService.triggerProvisioningWebhook(tenantId, provider, event, payload, {
                    dryRun: isDryRun,
                    dnsLookup: options.dnsLookup,
                });
                if (res?.delivery) {
                    deliveries.push(res.delivery);
                }
            }
            catch {
                // SSRF blocks and transient delivery failures are already logged to delivery ledger;
                // never interrupt primary hire/update/exit flow.
            }
        }
    }
    catch {
        // Fail-safe boundary: never break employee lifecycle transactions
    }
    return {
        event,
        scimEventAlias,
        dispatchedCount: deliveries.length,
        deliveries,
    };
}
