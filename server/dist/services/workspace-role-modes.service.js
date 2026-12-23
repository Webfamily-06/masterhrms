"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveUserRoleDashboardContext = resolveUserRoleDashboardContext;
const erp_modules_1 = require("../lib/erp-modules");
function norm(value) {
    return String(value || "")
        .toLowerCase()
        .replace(/[-_ ]/g, "");
}
function makeShortLabel(label, maxLen = 14) {
    const clean = String(label || "").trim();
    if (!clean)
        return "Role";
    if (clean.length <= maxLen)
        return clean;
    // Prefer compact first 1-2 words if readable
    const words = clean.split(/\s+/);
    if (words.length >= 2 && `${words[0]} ${words[1]}`.length <= maxLen) {
        return `${words[0]} ${words[1]}`;
    }
    if (words[0].length <= maxLen) {
        return words[0];
    }
    return `${clean.slice(0, maxLen - 1)}…`;
}
function isCoreActive(input, coreKey, legacyAliases) {
    if (input.isSuperAdmin && !input.isImpersonating)
        return true;
    if (Array.isArray(input.coreModules) && input.coreModules.length > 0) {
        const found = input.coreModules.find((m) => m.key === coreKey);
        if (found)
            return Boolean(found.effectiveEnabled);
    }
    const enabled = input.enabledModules || [];
    if (coreKey === "hrms" && enabled.length === 0)
        return true;
    return enabled.includes(coreKey) || legacyAliases.some((a) => enabled.includes(a));
}
function hasEffectivePermission(code, granted, denied) {
    const target = code.toLowerCase();
    if (denied.has(target) || denied.has("*"))
        return false;
    if (granted.has("*") || granted.has(target))
        return true;
    const parts = target.split(".");
    if (parts.length >= 2 && granted.has(`${parts[0]}.*`) && !denied.has(`${parts[0]}.*`)) {
        return true;
    }
    return false;
}
function hasAnyEffectivePrefix(prefixes, grantedList, denied, predicate) {
    for (const raw of grantedList) {
        const code = raw.toLowerCase();
        if (denied.has(code))
            continue;
        const matched = prefixes.some((p) => code === p || code.startsWith(`${p}.`) || code.startsWith(`${p}:`));
        if (matched && (!predicate || predicate(code))) {
            return true;
        }
    }
    return false;
}
/**
 * Authoritative Server-Side Role & Dashboard Mode Resolver.
 *
 * Computes `defaultDashboardRoute` and `workspaceModes` strictly from the
 * Tenant Admin's configured `WorkspaceRole`, granted `RolePermission`s,
 * `UserPermissionOverride`s (with explicit DENY), active tenant `coreModules`,
 * and live reporting hierarchy — eliminating static frontend role guessing.
 */
function resolveUserRoleDashboardContext(input) {
    const roles = input.roles || [];
    const normalizedRoles = roles.map((r) => norm(r));
    const wsRoleName = String(input.workspaceRole?.name || "").trim();
    const wsRoleNorm = norm(wsRoleName);
    const wsRoleId = input.workspaceRole?.id || null;
    const isSuperPlatform = Boolean((input.isSuperAdmin || normalizedRoles.includes("superadmin")) && !input.isImpersonating);
    // 1. Platform Super Admin (non-impersonating)
    if (isSuperPlatform && !input.tenantId) {
        return {
            defaultDashboardRoute: "/super",
            workspaceModes: [],
            primaryModeId: null,
            canSwitchModes: false,
            resolvedBy: "role_api",
        };
    }
    if (isSuperPlatform) {
        return {
            defaultDashboardRoute: "/super",
            workspaceModes: [],
            primaryModeId: null,
            canSwitchModes: false,
            resolvedBy: "role_api",
        };
    }
    if (!input.tenantId) {
        return {
            defaultDashboardRoute: "/me/dashboard",
            workspaceModes: [],
            primaryModeId: null,
            canSwitchModes: false,
            resolvedBy: "role_api",
        };
    }
    const grantedList = (input.permissions || []).map((p) => String(p).toLowerCase());
    const grantedSet = new Set(grantedList);
    const deniedSet = new Set((input.deniedPermissions || []).map((p) => String(p).toLowerCase()));
    const allowedDashSet = new Set((input.allowedDashboards || []).map((d) => String(d).toLowerCase()));
    // 2. Alumni Read-Only Portal
    if (input.isAlumniMode) {
        return {
            defaultDashboardRoute: "/me/alumni",
            workspaceModes: [],
            primaryModeId: null,
            canSwitchModes: false,
            resolvedBy: "role_api",
        };
    }
    const isTenantAdmin = Boolean(input.isImpersonating ||
        wsRoleNorm === "workspaceadmin" ||
        wsRoleNorm === "tenantadmin" ||
        wsRoleNorm === "organizationadmin" ||
        wsRoleNorm === "companyadmin" ||
        wsRoleNorm === "owner" ||
        normalizedRoles.some((r) => ["tenantadmin", "workspaceadmin", "organizationadmin", "companyadmin", "admin", "owner"].includes(r)));
    // 3. External Customer / Vendor Portals (when not internal admin or multi-module user)
    const isCustomerPortal = !isTenantAdmin &&
        (wsRoleNorm === "customer" ||
            wsRoleNorm === "client" ||
            normalizedRoles.includes("customer") ||
            normalizedRoles.includes("client")) &&
        allowedDashSet.size === 0;
    if (isCustomerPortal) {
        return {
            defaultDashboardRoute: "/customer/dashboard",
            workspaceModes: [],
            primaryModeId: null,
            canSwitchModes: false,
            resolvedBy: "role_api",
        };
    }
    const isVendorPortal = !isTenantAdmin &&
        (wsRoleNorm === "vendor" ||
            wsRoleNorm === "supplier" ||
            normalizedRoles.includes("vendor") ||
            normalizedRoles.includes("supplier")) &&
        allowedDashSet.size === 0;
    if (isVendorPortal) {
        return {
            defaultDashboardRoute: "/vendor/dashboard",
            workspaceModes: [],
            primaryModeId: null,
            canSwitchModes: false,
            resolvedBy: "role_api",
        };
    }
    const employeeMode = {
        id: "employee",
        roleId: null,
        roleName: "Employee",
        label: "Employee Mode",
        shortLabel: "Employee",
        description: "Personal attendance, leave, payslips & self-service",
        route: "/me/dashboard",
        iconClass: "ph-user",
        sidebarProfile: "employee",
        allowedSectionKeys: ["me"],
        allowedDashboards: [],
        isPrimary: false,
        isEmployeeSelfService: true,
    };
    // 4. Tenant Admin / Workspace Admin -> Tenant Mode ⇄ Employee Mode
    if (isTenantAdmin) {
        const tenantMode = {
            id: "tenant",
            roleId: wsRoleId,
            roleName: wsRoleName || "Workspace Admin",
            label: "Tenant Mode",
            shortLabel: "Tenant",
            description: "Full organization, users, roles, billing & workspace modules",
            route: "/tenant/dashboard",
            iconClass: "ph-buildings",
            sidebarProfile: "tenant",
            allowedSectionKeys: ["*"],
            allowedDashboards: Array.from(allowedDashSet),
            isPrimary: true,
            isEmployeeSelfService: false,
        };
        return {
            defaultDashboardRoute: "/tenant/dashboard",
            workspaceModes: [tenantMode, employeeMode],
            primaryModeId: "tenant",
            canSwitchModes: true,
            resolvedBy: "role_api",
        };
    }
    // 5. All Tenant-Admin-Configured Roles (100% driven by granted permissions + active tenant modules)
    const domainModes = [];
    const addMode = (mode) => {
        if (!domainModes.some((m) => m.id === mode.id)) {
            domainModes.push(mode);
        }
    };
    const isExplicitEmployeeRole = wsRoleNorm === "employee" &&
        allowedDashSet.size === 0 &&
        !normalizedRoles.some((r) => !["employee", "staff", "user"].includes(r));
    // 5a. HRM / Payroll / Recruitment — driven strictly by HR MANAGEMENT permissions
    // (excludes employee self-service hrm.dashboard.view / hrm.attendance.create / hrm.leave.create
    //  and excludes read-only hrm.*.view visibility granted to Store Managers).
    const hrmsActive = isCoreActive(input, "hrms", ["hrm", "hrms"]);
    const hasHrmAdminPerm = hasEffectivePermission("hrm.*", grantedSet, deniedSet) ||
        [
            "hrm.employees.create",
            "hrm.employees.edit",
            "hrm.employees.delete",
            "hrm.employees.manage",
            "hrm.leave.approve",
            "hrm.leave.edit",
            "hrm.leave.delete",
            "hrm.attendance.approve",
            "hrm.attendance.edit",
            "hrm.attendance.delete",
            "hrm.documents.verify",
            "hrm.documents.manage",
            "hrm.sensitive.edit",
            "hrm.settings.manage",
            "hrm.policies.manage",
            "hrm.performance.manage",
            "hrm.training.manage",
            "hrm.assets.manage",
            "hrm.onboarding.manage",
        ].some((code) => hasEffectivePermission(code, grantedSet, deniedSet));
    const hasPayrollAdminPerm = [
        "hrm.payroll.view",
        "hrm.payroll.create",
        "hrm.payroll.edit",
        "hrm.payroll.approve",
        "hrm.payroll.manage",
        "payroll.runs.manage",
        "payroll.approve",
    ].some((code) => hasEffectivePermission(code, grantedSet, deniedSet));
    const hasPayrollWritePerm = [
        "hrm.payroll.create",
        "hrm.payroll.edit",
        "hrm.payroll.approve",
        "hrm.payroll.manage",
        "payroll.runs.manage",
        "payroll.approve",
    ].some((code) => hasEffectivePermission(code, grantedSet, deniedSet));
    const hasRecruiterAdminPerm = [
        "hrm.recruitment.create",
        "hrm.recruitment.edit",
        "hrm.recruitment.manage",
        "recruitment.jobs.create",
        "recruitment.candidates.manage",
    ].some((code) => hasEffectivePermission(code, grantedSet, deniedSet));
    const isLegacyHr = normalizedRoles.some((r) => ["hradmin", "hrmanager", "hr", "hradministrator"].includes(r)) ||
        wsRoleNorm === "hrmanager" ||
        wsRoleNorm === "hradmin" ||
        wsRoleNorm === "hr";
    const hasPayrollOnlyPerms = !hasHrmAdminPerm && !isLegacyHr && hasPayrollWritePerm && !hasRecruiterAdminPerm;
    const hasRecruiterOnlyPerms = !hasHrmAdminPerm && !isLegacyHr && hasRecruiterAdminPerm && !hasPayrollWritePerm;
    if (hrmsActive && !isExplicitEmployeeRole) {
        if (hasPayrollOnlyPerms) {
            addMode({
                id: "payroll",
                roleId: wsRoleId,
                roleName: wsRoleName || "Payroll",
                label: "Payroll Mode",
                shortLabel: "Payroll",
                description: "Salary runs, statutory compliance & disbursements",
                route: "/hr/payroll",
                iconClass: "ph-money",
                sidebarProfile: "hr",
                allowedSectionKeys: ["hr"],
                allowedDashboards: ["hrm"],
                isPrimary: false,
                isEmployeeSelfService: false,
            });
        }
        else if (hasRecruiterOnlyPerms) {
            addMode({
                id: "recruiter",
                roleId: wsRoleId,
                roleName: wsRoleName || "Recruiter",
                label: "Recruiter Mode",
                shortLabel: "Recruiting",
                description: "Jobs, candidates, interviews & offers",
                route: "/hr/recruitment",
                iconClass: "ph-user-plus",
                sidebarProfile: "hr",
                allowedSectionKeys: ["hr"],
                allowedDashboards: ["hrm"],
                isPrimary: false,
                isEmployeeSelfService: false,
            });
        }
        else if (hasHrmAdminPerm || isLegacyHr || (hasPayrollAdminPerm && hasRecruiterAdminPerm)) {
            addMode({
                id: "hr",
                roleId: wsRoleId,
                roleName: wsRoleName || "HR",
                label: "HR Mode",
                shortLabel: "HR",
                description: "People operations, attendance, leave & payroll administration",
                route: "/hr/dashboard",
                iconClass: "ph-identification-badge",
                sidebarProfile: "hr",
                allowedSectionKeys: ["hr"],
                allowedDashboards: ["hrm"],
                isPrimary: false,
                isEmployeeSelfService: false,
            });
        }
    }
    // 5b. POS / Retail / Inventory — driven strictly by POS & Inventory permissions + active Commerce module
    const commerceActive = isCoreActive(input, "commerce", ["pos", "product_pos", "inventory", "ecommerce", "procurement"]);
    const hasPosPerm = allowedDashSet.has("pos") ||
        hasEffectivePermission("pos.dashboard.view", grantedSet, deniedSet) ||
        hasEffectivePermission("pos.terminal.view", grantedSet, deniedSet) ||
        hasEffectivePermission("pos.sales.view", grantedSet, deniedSet);
    const hasInventoryPerm = allowedDashSet.has("inventory") ||
        hasEffectivePermission("inventory.dashboard.view", grantedSet, deniedSet);
    const hasPosManagerScope = hasEffectivePermission("pos.approvals.manage", grantedSet, deniedSet) ||
        hasEffectivePermission("pos.approvals.override", grantedSet, deniedSet) ||
        hasEffectivePermission("pos.sales.delete", grantedSet, deniedSet) ||
        hasEffectivePermission("inventory.products.create", grantedSet, deniedSet) ||
        hasEffectivePermission("inventory.stock.approve", grantedSet, deniedSet);
    if (commerceActive && (hasPosPerm || hasInventoryPerm)) {
        const isRegisterFocused = hasPosPerm && !hasPosManagerScope && !allowedDashSet.has("procurement");
        const posRoute = hasPosPerm
            ? isRegisterFocused
                ? "/sales-dashboard"
                : "/pos-dashboard"
            : "/inventory-dashboard";
        const posDashboards = [
            ...(hasPosPerm ? ["pos"] : []),
            ...(hasInventoryPerm ? ["inventory"] : []),
            ...(allowedDashSet.has("promotions") ? ["promotions"] : []),
            ...(allowedDashSet.has("procurement") ? ["procurement"] : []),
        ];
        addMode({
            id: "pos",
            roleId: wsRoleId,
            roleName: wsRoleName || (isRegisterFocused ? "POS Cashier" : "POS & Retail"),
            label: isRegisterFocused ? "POS Cashier" : hasPosPerm ? "POS & Retail" : "Inventory",
            shortLabel: hasPosPerm ? "POS" : "Inventory",
            description: isRegisterFocused
                ? "Register, sales checkout & till shifts"
                : hasPosPerm
                    ? "POS terminal, stores, sales & inventory"
                    : "Products catalog, stock levels & warehouses",
            route: posRoute,
            iconClass: hasPosPerm ? "ph-storefront" : "ph-package",
            sidebarProfile: "domain",
            allowedSectionKeys: ["dashboard", "procurement_inventory", "sales_crm", "reports_analytics"],
            allowedDashboards: posDashboards,
            isPrimary: false,
            isEmployeeSelfService: false,
        });
    }
    // 5c. Standalone Procurement (when granted without POS/Inventory)
    const hasStandaloneProcurement = commerceActive &&
        !hasPosPerm &&
        !hasInventoryPerm &&
        (allowedDashSet.has("procurement") ||
            hasEffectivePermission("procurement.dashboard.view", grantedSet, deniedSet) ||
            hasEffectivePermission("procurement.purchase_orders.create", grantedSet, deniedSet));
    if (hasStandaloneProcurement) {
        addMode({
            id: "procurement",
            roleId: wsRoleId,
            roleName: wsRoleName || "Procurement",
            label: "Procurement Mode",
            shortLabel: "Procurement",
            description: "Purchase orders, suppliers & material requests",
            route: "/procurement-dashboard",
            iconClass: "ph-truck",
            sidebarProfile: "domain",
            allowedSectionKeys: ["dashboard", "procurement_inventory", "reports_analytics"],
            allowedDashboards: ["procurement"],
            isPrimary: false,
            isEmployeeSelfService: false,
        });
    }
    // 5d. CRM / Sales — driven strictly by CRM dashboard or pipeline permissions + active CRM module
    const crmActive = isCoreActive(input, "crm", ["crm", "product_crm"]);
    const hasCrmModePerm = allowedDashSet.has("crm") ||
        hasEffectivePermission("crm.dashboard.view", grantedSet, deniedSet) ||
        hasEffectivePermission("crm.leads.view", grantedSet, deniedSet) ||
        hasEffectivePermission("crm.deals.view", grantedSet, deniedSet);
    if (crmActive && hasCrmModePerm) {
        addMode({
            id: "crm",
            roleId: wsRoleId,
            roleName: wsRoleName || "CRM",
            label: "CRM Mode",
            shortLabel: "CRM",
            description: "Leads, deals pipeline, proposals & campaigns",
            route: "/crm-dashboard",
            iconClass: "ph-handshake",
            sidebarProfile: "domain",
            allowedSectionKeys: ["dashboard", "sales_crm", "communication_collaboration", "reports_analytics"],
            allowedDashboards: ["crm"],
            isPrimary: false,
            isEmployeeSelfService: false,
        });
    }
    // 5e. Finance / Accounting — driven strictly by Finance dashboard or ledger/AP/AR management permissions
    const financeActive = isCoreActive(input, "finance", ["accounting", "finance", "product_finance"]);
    const hasFinanceModePerm = allowedDashSet.has("finance") ||
        hasEffectivePermission("finance.dashboard.view", grantedSet, deniedSet) ||
        hasEffectivePermission("finance.accounts.view", grantedSet, deniedSet) ||
        hasEffectivePermission("finance.invoices.create", grantedSet, deniedSet) ||
        hasEffectivePermission("finance.expenses.approve", grantedSet, deniedSet);
    if (financeActive && hasFinanceModePerm) {
        addMode({
            id: "finance",
            roleId: wsRoleId,
            roleName: wsRoleName || "Finance",
            label: "Finance Mode",
            shortLabel: "Finance",
            description: "Accounting, invoices, banking & budgets",
            route: "/finance-dashboard",
            iconClass: "ph-bank",
            sidebarProfile: "domain",
            allowedSectionKeys: ["dashboard", "finance_accounting", "sales_crm", "reports_analytics"],
            allowedDashboards: ["finance"],
            isPrimary: false,
            isEmployeeSelfService: false,
        });
    }
    // 5f. Projects — driven strictly by Project MANAGEMENT permissions
    // (excludes standard employee assigned-task self-service like project.dashboard.view / project.tasks.*).
    const projectsActive = isCoreActive(input, "projects", ["projects", "project", "product_projects"]);
    const hasProjectsModePerm = hasEffectivePermission("project.*", grantedSet, deniedSet) ||
        [
            "project.projects.create",
            "project.projects.edit",
            "project.projects.delete",
            "project.projects.manage",
            "project.milestones.create",
            "project.milestones.edit",
            "project.analytics.view",
            "project.integrations.manage",
        ].some((code) => hasEffectivePermission(code, grantedSet, deniedSet));
    if (projectsActive && hasProjectsModePerm && !domainModes.some((m) => m.id === "hr")) {
        addMode({
            id: "projects",
            roleId: wsRoleId,
            roleName: wsRoleName || "Projects",
            label: "Projects Mode",
            shortLabel: "Projects",
            description: "Project portfolios, milestones, workload & timesheets",
            route: "/project-dashboard",
            iconClass: "ph-kanban",
            sidebarProfile: "domain",
            allowedSectionKeys: ["dashboard", "work_management", "communication_collaboration", "reports_analytics"],
            allowedDashboards: ["project"],
            isPrimary: false,
            isEmployeeSelfService: false,
        });
    }
    // 5g. Customer Support / Helpdesk — driven strictly by Support permissions + active Support module
    const supportActive = isCoreActive(input, "support", ["support", "helpdesk"]);
    const hasSupportModePerm = allowedDashSet.has("support") ||
        hasEffectivePermission("support.dashboard.view", grantedSet, deniedSet) ||
        hasEffectivePermission("support.tickets.edit", grantedSet, deniedSet) ||
        hasEffectivePermission("support.tickets.manage", grantedSet, deniedSet);
    if (supportActive && hasSupportModePerm && !domainModes.some((m) => m.id === "hr")) {
        addMode({
            id: "support",
            roleId: wsRoleId,
            roleName: wsRoleName || "Support",
            label: "Support Mode",
            shortLabel: "Support",
            description: "Customer tickets, SLAs & knowledge base",
            route: "/support-dashboard",
            iconClass: "ph-lifebuoy",
            sidebarProfile: "domain",
            allowedSectionKeys: ["dashboard", "customer_support", "communication_collaboration"],
            allowedDashboards: ["support"],
            isPrimary: false,
            isEmployeeSelfService: false,
        });
    }
    // 5h. Standalone Analytics role (only if Analytics is granted without another operational domain)
    const hasStandaloneAnalytics = domainModes.length === 0 &&
        (allowedDashSet.has("analytics") ||
            hasEffectivePermission("analytics.dashboard.view", grantedSet, deniedSet));
    if (hasStandaloneAnalytics) {
        addMode({
            id: "analytics",
            roleId: wsRoleId,
            roleName: wsRoleName || "Analytics",
            label: "Analytics Mode",
            shortLabel: "Analytics",
            description: "Executive dashboards, KPIs & business intelligence reports",
            route: "/analytics",
            iconClass: "ph-chart-line-up",
            sidebarProfile: "domain",
            allowedSectionKeys: ["dashboard", "reports_analytics"],
            allowedDashboards: ["analytics"],
            isPrimary: false,
            isEmployeeSelfService: false,
        });
    }
    // 5i. People Manager — live from DB reporting hierarchy (direct reports / delegation) or manager permissions
    const isPeopleManager = !domainModes.some((m) => m.id === "hr") &&
        (Boolean(input.hasDirectReports) ||
            Number(input.directReportsCount || 0) > 0 ||
            Boolean(input.hasManagerDelegation) ||
            hasAnyEffectivePrefix(["manager"], grantedList, deniedSet) ||
            normalizedRoles.some((r) => ["manager", "teamlead", "departmenthead", "linemanager"].includes(r)));
    if (isPeopleManager) {
        addMode({
            id: "manager",
            roleId: wsRoleId,
            roleName: wsRoleName || "Manager",
            label: "Manager Mode",
            shortLabel: "Manager",
            description: "Team approvals, direct reports, attendance & 1:1s",
            route: "/me/team",
            iconClass: "ph-users-four",
            sidebarProfile: "manager",
            allowedSectionKeys: ["manager"],
            allowedDashboards: [],
            isPrimary: false,
            isEmployeeSelfService: false,
        });
    }
    // 5j. Custom Role created by Tenant Admin with non-standard permissions not captured above
    const isCustomRoleWithPerms = domainModes.length === 0 &&
        wsRoleName &&
        !["employee", "staff", "user", "customer", "client", "vendor", "supplier"].includes(wsRoleNorm) &&
        grantedList.some((code) => !code.startsWith("me.") && !deniedSet.has(code));
    if (isCustomRoleWithPerms) {
        const firstAllowedMod = erp_modules_1.ERP_MODULES.find((m) => allowedDashSet.has(m.key));
        const fallbackRoute = firstAllowedMod?.route || "/me/dashboard";
        addMode({
            id: "custom",
            roleId: wsRoleId,
            roleName: wsRoleName,
            label: wsRoleName,
            shortLabel: makeShortLabel(wsRoleName),
            description: input.workspaceRole?.description || `${wsRoleName} workspace modules & dashboards`,
            route: fallbackRoute,
            iconClass: "ph-briefcase",
            sidebarProfile: "domain",
            allowedSectionKeys: ["*"],
            allowedDashboards: Array.from(allowedDashSet),
            isPrimary: false,
            isEmployeeSelfService: false,
        });
    }
    // If the Tenant Admin assigned a custom-named single-domain role (e.g. "Sales Head", "Payroll Lead", "Cashier"),
    // reflect the Tenant Admin's actual WorkspaceRole name cleanly in the mode label/shortLabel!
    if (domainModes.length === 1 &&
        wsRoleName &&
        !["employee", "staff", "user"].includes(wsRoleNorm)) {
        const single = domainModes[0];
        const genericNames = new Set(["hrmanager", "hradmin", "hr", "manager"]);
        if (!genericNames.has(wsRoleNorm)) {
            single.label = wsRoleName;
            single.shortLabel = makeShortLabel(wsRoleName);
        }
    }
    // Every internal tenant member always has Employee Self-Service mode
    const allModes = [...domainModes, employeeMode];
    allModes.forEach((m, idx) => {
        m.isPrimary = idx === 0;
    });
    const primary = allModes[0] || employeeMode;
    return {
        defaultDashboardRoute: primary.route,
        workspaceModes: allModes,
        primaryModeId: primary.id,
        canSwitchModes: allModes.length > 1,
        resolvedBy: "role_api",
    };
}
