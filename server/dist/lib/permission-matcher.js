"use strict";
/**
 * Authoritative RBAC & Resource-Alias Permission Matcher (Backend)
 * Bridges Tenant Roles matrix codes (e.g. `hrm.attendances.manage_all`, `hrm.dashboard.manage`)
 * with route/module permission checks (e.g. `hrm.attendance.view`, `hrm.dashboard.view`).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getEquivalentResources = getEquivalentResources;
exports.matchesPermissionCode = matchesPermissionCode;
exports.hasAnyMappedPermission = hasAnyMappedPermission;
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
    ["meetings", "events", "event-types", "meeting-rooms", "action-items"],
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
function matchesPermissionCode(requiredCode, grantedCodes = []) {
    const req = String(requiredCode || "").toLowerCase().trim();
    if (!req)
        return true;
    const granted = grantedCodes.map((c) => String(c || "").toLowerCase().trim()).filter(Boolean);
    if (granted.length === 0)
        return false;
    if (granted.includes(req) || granted.includes("*") || granted.includes("admin")) {
        return true;
    }
    const [reqMod, reqRes, reqAct] = req.split(".");
    if (!reqMod)
        return false;
    if (granted.includes(`${reqMod}.*`) || granted.includes(`${reqMod}.manage`) || granted.includes(reqMod)) {
        return true;
    }
    if (!reqRes)
        return false;
    const equivalentResources = getEquivalentResources(reqRes);
    const isViewReq = reqAct === "view" || reqAct === "view_all" || reqAct === "view_own";
    const isManageReq = reqAct === "manage";
    const isApproveReq = reqAct === "approve" || reqAct === "manage_status";
    for (const g of granted) {
        const [gMod, gRes, gAct] = g.split(".");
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
    return false;
}
function hasAnyMappedPermission(requiredCodes, grantedCodes = []) {
    return requiredCodes.some((code) => matchesPermissionCode(code, grantedCodes));
}
