"use strict";
/**
 * Authoritative RBAC & Resource-Alias Permission Matcher (Backend)
 * Bridges Tenant Roles matrix codes (e.g. `hrm.attendances.manage_all`, `hrm.dashboard.manage`)
 * with route/module permission checks (e.g. `hrm.attendance.view`, `hrm.dashboard.view`).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEPRECATED_PERMISSION_ALIASES = exports.ROLE_PERMISSION_TEMPLATES = void 0;
exports.getEquivalentResources = getEquivalentResources;
exports.matchesPermissionCode = matchesPermissionCode;
exports.hasAnyMappedPermission = hasAnyMappedPermission;
exports.normalizeScopeLevel = normalizeScopeLevel;
exports.resolveEffectivePermissions = resolveEffectivePermissions;
exports.isEffectivePermissionGranted = isEffectivePermissionGranted;
exports.normalizeCanonicalPermissionCode = normalizeCanonicalPermissionCode;
const RESOURCE_ALIAS_GROUPS = [
    ["dashboard", "hrm"],
    ["attendance", "attendances", "timesheets", "attendance-regularizations", "overtimes"],
    ["shifts", "shift-swaps", "attendance-policies"],
    ["biometric", "biometric-devices"],
    ["leave", "leave-applications", "leave-types", "leave-balance", "leave-policies", "leave-encashment"],
    ["payroll", "payrolls", "payslip", "set-salary", "allowances", "allowance-types", "deductions", "deduction-types", "loans", "loan-types"],
    ["documents", "hrm-documents", "document-categories", "contracts", "acknowledgments", "employee-document-types"],
    ["recruitment", "job-postings", "candidates", "interviews", "offers", "preboarding", "referrals"],
    ["onboarding", "candidate-onboarding"],
    ["performance", "appraisals", "goals", "reviews", "feedback", "pip", "succession-skills"],
    ["training", "training-programs", "training-sessions", "certifications"],
    ["assets", "asset-types", "asset-depreciation", "asset-requests"],
    ["meetings", "events", "event-types", "meeting-rooms", "action-items", "calendar", "calendars"],
    ["todo", "todos", "tasks", "collaboration"],
    ["settings", "hr-settings", "company-policies"],
    ["reports", "analytics"],
];
const RESOURCE_ALIAS_LOOKUP = new Map();
for (const group of RESOURCE_ALIAS_GROUPS) {
    const set = new Set(group);
    for (const item of group) {
        RESOURCE_ALIAS_LOOKUP.set(item, set);
    }
}
const VIEW_EQUIVALENT_ACTIONS = new Set([
    "view",
    "view_all",
    "view_own",
    "view_calendar",
    "manage",
    "manage_all",
    "manage_own",
    "manage_status",
    "manage_response",
    "create",
    "edit",
    "delete",
    "approve",
    "run",
    "pay",
    "download",
    "export",
    "verify",
    "clock_in",
    "clock_out",
]);
const MANAGE_EQUIVALENT_ACTIONS = new Set(["manage", "manage_all"]);
function getEquivalentResources(resource) {
    const clean = String(resource || "").toLowerCase().trim();
    return RESOURCE_ALIAS_LOOKUP.get(clean) || new Set([clean]);
}
function normalizePermissionParts(code) {
    const clean = String(code || "").toLowerCase().trim();
    if (!clean)
        return [];
    const parts = clean.split(".");
    // Support 2-part meeting permissions (`meetings.view`, `meetings.create`, ...) as equivalent to `hrm.meetings.<action>`
    if (parts.length === 2 && parts[0] === "meetings") {
        return [
            ["meetings", "meetings", parts[1]],
            ["hrm", "meetings", parts[1]],
        ];
    }
    if (parts.length === 3 && parts[0] === "hrm" && parts[1] === "meetings") {
        return [
            ["hrm", "meetings", parts[2]],
            ["meetings", "meetings", parts[2]],
        ];
    }
    return [[parts[0] || "", parts[1] || "", parts[2] || ""]];
}
function matchesPermissionCode(requiredCode, grantedCodes = []) {
    const req = normalizeCanonicalPermissionCode(requiredCode);
    if (!req)
        return true;
    const granted = Array.from(new Set(grantedCodes
        .flatMap((c) => {
        const raw = String(c || "").toLowerCase().trim();
        const norm = normalizeCanonicalPermissionCode(raw);
        return norm && norm !== raw ? [raw, norm] : raw ? [raw] : [];
    })
        .filter(Boolean)));
    if (granted.length === 0)
        return false;
    if (granted.includes(req) || granted.includes("*") || granted.includes("admin")) {
        return true;
    }
    const reqVariants = normalizePermissionParts(req);
    if (reqVariants.length === 0)
        return false;
    for (const [reqMod, reqRes, reqAct] of reqVariants) {
        if (!reqMod)
            continue;
        if (granted.includes(`${reqMod}.*`) ||
            granted.includes(`${reqMod}.manage`) ||
            granted.includes(`${reqMod}.manage_all`) ||
            granted.includes(reqMod)) {
            return true;
        }
        if (!reqRes)
            continue;
        const equivalentResources = getEquivalentResources(reqRes);
        const isViewReq = reqAct === "view" || reqAct === "view_all" || reqAct === "view_own";
        const isManageReq = reqAct === "manage" || reqAct === "manage_all";
        const isApproveReq = reqAct === "approve" || reqAct === "manage_status";
        for (const g of granted) {
            for (const [gMod, gRes, gAct] of normalizePermissionParts(g)) {
                if (gMod !== reqMod)
                    continue;
                if (!gRes || gRes === "*")
                    return true;
                const exactResMatch = gRes === reqRes;
                const aliasResMatch = equivalentResources.has(gRes);
                if (!exactResMatch && !aliasResMatch)
                    continue;
                if (!reqAct || gAct === reqAct || gAct === "*")
                    return true;
                // Dashboard view/manage interoperability
                if (reqRes === "dashboard" && gRes === "dashboard" && (gAct === "manage" || gAct === "view")) {
                    return true;
                }
                if (isViewReq && gAct && VIEW_EQUIVALENT_ACTIONS.has(gAct)) {
                    return true;
                }
                if (isManageReq && exactResMatch && gAct && MANAGE_EQUIVALENT_ACTIONS.has(gAct)) {
                    return true;
                }
                if (isApproveReq && gAct && (gAct === "approve" || gAct === "manage_status" || MANAGE_EQUIVALENT_ACTIONS.has(gAct))) {
                    return true;
                }
                if (exactResMatch && gAct && MANAGE_EQUIVALENT_ACTIONS.has(gAct)) {
                    return true;
                }
            }
        }
    }
    return false;
}
function hasAnyMappedPermission(requiredCodes, grantedCodes = []) {
    return requiredCodes.some((code) => matchesPermissionCode(code, grantedCodes));
}
const VALID_SCOPES = new Set([
    "own",
    "assigned",
    "team",
    "department",
    "branch",
    "tenant",
]);
function normalizeScopeLevel(raw) {
    const s = String(raw || "tenant").toLowerCase().trim();
    return VALID_SCOPES.has(s) ? s : "tenant";
}
/**
 * Resolves effective permissions for a user in a tenant using:
 *   effective = (rolePermissions ∪ active ALLOW overrides) \ active DENY overrides
 * Explicit DENY always takes precedence over role inheritance and explicit ALLOW.
 */
function resolveEffectivePermissions(params) {
    const now = params.now || new Date();
    const deniedSet = new Set();
    const allowSet = new Set();
    const scopes = {};
    if (params.roleScopes && typeof params.roleScopes === "object") {
        for (const [code, sc] of Object.entries(params.roleScopes)) {
            scopes[code] = normalizeScopeLevel(sc);
        }
    }
    for (const ov of params.overrides || []) {
        if (ov.expiresAt && new Date(ov.expiresAt) <= now) {
            continue;
        }
        const code = String(ov.code || "").trim();
        if (!code)
            continue;
        const effect = String(ov.effect || "").toUpperCase();
        if (effect === "DENY") {
            deniedSet.add(code.toLowerCase());
        }
        else if (effect === "ALLOW") {
            allowSet.add(code);
            if (ov.scope) {
                scopes[code] = normalizeScopeLevel(ov.scope);
            }
        }
    }
    const combined = new Set();
    for (const rp of params.rolePermissions || []) {
        const code = String(rp || "").trim();
        if (code && !deniedSet.has(code.toLowerCase())) {
            combined.add(code);
        }
    }
    for (const al of allowSet) {
        if (!deniedSet.has(al.toLowerCase())) {
            combined.add(al);
        }
    }
    return {
        grantedPermissions: Array.from(combined),
        deniedPermissions: Array.from(deniedSet),
        permissionScopes: scopes,
    };
}
/**
 * Checks whether `requiredCode` is permitted given effective grants AND explicit denies.
 */
function isEffectivePermissionGranted(requiredCode, grantedCodes = [], deniedCodes = []) {
    if (deniedCodes.length > 0 && matchesPermissionCode(requiredCode, deniedCodes)) {
        return false;
    }
    return matchesPermissionCode(requiredCode, grantedCodes);
}
exports.ROLE_PERMISSION_TEMPLATES = [
    {
        key: "project_manager",
        name: "Project Manager",
        description: "Manage workspace projects, tasks, sprints, timesheet approvals, and delivery.",
        defaultScope: "department",
        permissionPrefixes: ["project.", "projects.", "analytics.view"],
        recommendedPermissions: [
            "project.dashboard.view",
            "project.projects.manage_all",
            "project.tasks.manage_all",
            "project.timesheets.approve",
            "project.milestones.manage_all",
        ],
    },
    {
        key: "sales_manager",
        name: "Sales & CRM Manager",
        description: "Manage CRM leads, deals, proposals, pipeline stages, and sales analytics.",
        defaultScope: "team",
        permissionPrefixes: ["crm.", "sales.", "invoices."],
        recommendedPermissions: [
            "crm.dashboard.view",
            "crm.leads.manage_all",
            "crm.deals.manage_all",
            "crm.contacts.manage_all",
            "crm.proposals.manage_all",
        ],
    },
    {
        key: "hr_admin",
        name: "HR Administrator",
        description: "Full HR & People operations across directory, attendance, leave, recruitment, and payroll.",
        defaultScope: "tenant",
        permissionPrefixes: ["hrm.", "hr.", "payroll.", "recruitment."],
        recommendedPermissions: [
            "hrm.dashboard.view",
            "hrm.employees.manage_all",
            "hrm.attendances.manage_all",
            "hrm.leaves.approve",
            "hrm.payroll.manage_all",
            "hrm.recruitment.manage_all",
        ],
    },
    {
        key: "finance_manager",
        name: "Finance & Accounting Manager",
        description: "Manage ledger accounts, invoices, payments, taxes, budgets, and fiscal compliance.",
        defaultScope: "tenant",
        permissionPrefixes: ["finance.", "accounting.", "taxes.", "budgets."],
        recommendedPermissions: [
            "finance.dashboard.view",
            "finance.invoices.manage_all",
            "finance.expenses.approve",
            "finance.accounting.manage_all",
            "finance.reports.view",
        ],
    },
    {
        key: "support_manager",
        name: "Support Desk Lead",
        description: "Handle customer/internal helpdesk tickets, SLA queues, and knowledge base.",
        defaultScope: "team",
        permissionPrefixes: ["support.", "helpdesk.", "tickets."],
        recommendedPermissions: [
            "support.dashboard.view",
            "support.tickets.manage_all",
            "support.knowledge_base.manage_all",
        ],
    },
    {
        key: "store_manager",
        name: "Store Manager",
        description: "Store-scoped retail manager: full Inventory, POS, Sales, Promotions, Purchases & Reports CRUD; Finance without delete; Read-only HRM.",
        defaultScope: "branch",
        permissionPrefixes: ["pos.", "inventory.", "promotions.", "procurement.", "crm.", "analytics."],
        recommendedPermissions: [
            "pos.dashboard.view",
            "pos.terminal.view",
            "pos.terminal.create",
            "pos.sales.view",
            "pos.sales.create",
            "pos.sales.edit",
            "pos.sales.delete",
            "pos.shifts.view",
            "pos.shifts.create",
            "pos.shifts.approve",
            "inventory.products.view",
            "inventory.products.create",
            "inventory.products.edit",
            "inventory.costs.view",
            "inventory.stock.view",
            "inventory.stock.edit",
            "inventory.batches.view",
            "inventory.batches.create",
            "inventory.stock_takes.view",
            "inventory.stock_takes.create",
            "promotions.plans.view",
            "promotions.plans.create",
            "promotions.discounts.view",
            "promotions.discounts.create",
            "promotions.coupons.view",
            "promotions.coupons.create",
            "promotions.gift_cards.view",
            "promotions.gift_cards.create",
            "promotions.gift_cards.reveal_code",
            "procurement.purchase_orders.view",
            "procurement.purchase_orders.create",
            "procurement.payments.create",
            "analytics.reports.view",
        ],
    },
    {
        key: "cashier",
        name: "Cashier",
        description: "Single-store front-counter POS Cashier: till checkout, shifts, returns, quotations & customer payments (no delete/cancel); read-only inventory without cost visibility.",
        defaultScope: "branch",
        permissionPrefixes: [],
        recommendedPermissions: [
            "pos.dashboard.view",
            "pos.terminal.view",
            "pos.terminal.create",
            "pos.sales.view",
            "pos.sales.create",
            "pos.sales.edit",
            "pos.receipts.view",
            "pos.receipts.create",
            "pos.shifts.view",
            "pos.shifts.create",
            "pos.terminals.view",
            "crm.customers.view",
            "crm.quotations.view",
            "crm.quotations.create",
            "crm.quotations.edit",
            "finance.invoices.view",
            "promotions.plans.view",
            "promotions.plans.create",
            "promotions.plans.edit",
            "promotions.discounts.view",
            "promotions.discounts.create",
            "promotions.discounts.edit",
            "promotions.coupons.view",
            "promotions.coupons.create",
            "promotions.coupons.edit",
            "promotions.gift_cards.view",
            "promotions.gift_cards.edit",
            "inventory.dashboard.view",
            "inventory.products.view",
            "inventory.stock.view",
            "inventory.batches.view",
            "inventory.stock_takes.view",
            "inventory.categories.view",
            "inventory.warehouses.view",
            "procurement.vendors.view",
            "analytics.reports.view",
        ],
    },
    {
        key: "employee_standard",
        name: "Employee Self-Service",
        description: "Standard self-service portal access for attendance, leave, payslips, and personal tasks.",
        defaultScope: "own",
        permissionPrefixes: ["me."],
        recommendedPermissions: [
            "me.dashboard.view",
            "me.attendance.view_own",
            "me.leave.view_own",
            "me.payroll.view_own",
        ],
    },
];
/**
 * FIX-088 (GAP-076): Backward-compatible canonical permission normalizer.
 * Maps deprecated colon-delimited and 2-part legacy permission codes into the
 * standard `module.resource.action` grammar without breaking existing tenant
 * RolePermission rows in production.
 */
exports.DEPRECATED_PERMISSION_ALIASES = {
    "hr:employee:sensitive:read": "hrm.employees.view_sensitive",
    "hr:employee:sensitive:write": "hrm.employees.edit_sensitive",
    "hr:sensitive:write": "hrm.employees.edit_sensitive",
    "hr:employees:read": "hrm.employees.view",
    "hr:employees:write": "hrm.employees.edit",
    "hr:documents:verify": "hrm.documents.verify",
    "hr:documents:delete": "hrm.documents.delete",
    "documents:verify": "hrm.documents.verify",
    "documents:delete": "hrm.documents.delete",
    "hr:payroll:approve": "hrm.payroll.approve",
    "hr:payroll:run": "hrm.payroll.run",
    "hr:statutory:manage": "hrm.payroll.manage_statutory",
    "hrm.sensitive.view": "hrm.employees.view_sensitive",
    "hrm.sensitive.edit": "hrm.employees.edit_sensitive",
    "meetings.view": "hrm.meetings.view",
    "meetings.create": "hrm.meetings.create",
    "meetings.edit": "hrm.meetings.edit",
    "meetings.delete": "hrm.meetings.delete",
    "meetings.manage": "hrm.meetings.manage",
    "meetings.cancel": "hrm.meetings.cancel",
    "meetings.manage_rooms": "hrm.meetings.manage_rooms",
    "meetings.manage_attendees": "hrm.meetings.manage_attendees",
};
function normalizeCanonicalPermissionCode(rawCode) {
    const clean = String(rawCode || "").trim().toLowerCase();
    if (!clean)
        return "";
    if (exports.DEPRECATED_PERMISSION_ALIASES[clean]) {
        return exports.DEPRECATED_PERMISSION_ALIASES[clean];
    }
    if (clean.includes(":")) {
        const colonParts = clean.split(":").filter(Boolean);
        if (colonParts.length >= 3) {
            const modulePrefix = colonParts[0] === "hr" ? "hrm" : colonParts[0];
            return `${modulePrefix}.${colonParts[1]}.${colonParts.slice(2).join("_")}`;
        }
    }
    const dotParts = clean.split(".");
    if (dotParts.length === 2 && dotParts[0] === "meetings") {
        return `hrm.meetings.${dotParts[1]}`;
    }
    return clean;
}
