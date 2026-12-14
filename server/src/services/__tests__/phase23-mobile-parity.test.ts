import fs from "fs";
import path from "path";
import vm from "vm";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(__dirname, "../../../..");
const MOBILE_ROOT = path.join(REPO_ROOT, "mobile-app");

function loadMobileModule(relPath: string, mocks: Record<string, any> = {}) {
  const absPath = path.join(MOBILE_ROOT, relPath);
  const code = fs.readFileSync(absPath, "utf8");
  const transpiled = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod: { exports: any } = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    require: (id: string) => {
      if (mocks[id]) return mocks[id];
      return {};
    },
    console,
  };
  vm.runInNewContext(transpiled, sandbox, { filename: relPath });
  return mod.exports;
}

describe("Phase 23 Mobile RBAC, Add-On Entitlement & Navigation Parity", () => {
  const rolesMod = loadMobileModule("utils/roles.ts");
  const permsMod = loadMobileModule("utils/permissions.ts", {
    "@/utils/roles": rolesMod,
  });
  const navMod = loadMobileModule("utils/navigation-registry.ts", {
    "@/utils/roles": rolesMod,
    "@/utils/permissions": permsMod,
  });

  const baseTenant = "tenant_qa_01";

  it("blocks Super Admin across roles, permissions, Common Apps, and route guards", () => {
    const superUser = {
      id: "sa-1",
      email: "super@masterhrms.com",
      fullName: "Super Admin",
      employeeCode: "",
      designation: "Super Admin",
      department: "",
      managerName: "",
      phone: "",
      tenantId: null,
      roles: ["super_admin"],
      permissions: ["*"],
      activeAddons: ["smart-attendance", "engagement-suite"],
      authContextHydrated: true,
    };

    expect(rolesMod.isSuperAdminUser(superUser)).toBe(true);
    expect(rolesMod.isHrUser(superUser)).toBe(false);
    expect(rolesMod.isManagerUser(superUser)).toBe(false);
    expect(permsMod.canAccessHrModule(superUser, "employees")).toBe(false);
    expect(permsMod.canAccessEssModule(superUser, "leave")).toBe(false);
    expect(navMod.resolveMobileCommonApps(superUser, "hr")).toEqual([]);
    expect(navMod.evaluateMobileRouteAccess("/hr/employees", superUser).allowed).toBe(false);
    expect(navMod.evaluateMobileRouteAccess("/ess/leave", superUser).allowed).toBe(false);
  });

  it("enforces strict Employee isolation while permitting Manager Self-Service only for managers", () => {
    const employeeUser = {
      id: "emp-1",
      email: "emp@acme.com",
      fullName: "Employee One",
      employeeCode: "E001",
      designation: "Associate",
      department: "Engineering",
      managerName: "Mgr",
      phone: "",
      tenantId: baseTenant,
      roles: ["employee"],
      workspaceRole: { name: "Employee", isActive: true },
      permissions: ["hrm.leave.create", "hrm.attendance.view"],
      activeAddons: [],
      coreModules: [{ key: "hrms", effectiveEnabled: true }],
      authContextHydrated: true,
    };

    expect(rolesMod.isHrUser(employeeUser)).toBe(false);
    expect(rolesMod.isManagerUser(employeeUser)).toBe(false);
    expect(navMod.evaluateMobileRouteAccess("/hr/employees", employeeUser).allowed).toBe(false);
    expect(navMod.evaluateMobileRouteAccess("/ess/manager-hub", employeeUser).allowed).toBe(false);
    expect(navMod.evaluateMobileRouteAccess("/ess/engagement", employeeUser).allowed).toBe(false);
    expect(navMod.evaluateMobileRouteAccess("/ess/career-skills", employeeUser).allowed).toBe(true);
    expect(navMod.evaluateMobileRouteAccess("/ess/permissions", employeeUser).allowed).toBe(true);

    const commonApps = navMod.resolveMobileCommonApps(employeeUser, "me");
    expect(commonApps.map((a: any) => a.id)).toContain("mail");
    expect(commonApps.map((a: any) => a.id)).toContain("chat");
    expect(commonApps.map((a: any) => a.id)).toContain("calendar");

    const managerUser = {
      ...employeeUser,
      id: "mgr-1",
      roles: ["manager"],
      workspaceRole: { name: "Department Manager", isActive: true },
      permissions: ["manager.team.view", "hrm.leave.approve"],
    };
    expect(rolesMod.isManagerUser(managerUser)).toBe(true);
    expect(rolesMod.isHrUser(managerUser)).toBe(false);
    expect(navMod.evaluateMobileRouteAccess("/ess/manager-hub", managerUser).allowed).toBe(true);
    expect(navMod.evaluateMobileRouteAccess("/hr/payroll", managerUser).allowed).toBe(false);
  });

  it("enforces dynamic HR Add-on availability and explicit DENY overrides", () => {
    const hrUserWithAddon = {
      id: "hr-1",
      email: "hr@acme.com",
      fullName: "HR Admin",
      employeeCode: "HR01",
      designation: "HR Manager",
      department: "HR",
      managerName: "",
      phone: "",
      tenantId: baseTenant,
      roles: ["hr_admin"],
      workspaceRole: { name: "HR Admin", isActive: true },
      permissions: ["hrm.manage", "hrm.employees.view", "hrm.engagement", "hrm.payroll"],
      deniedPermissions: ["hrm.payroll"],
      activeAddons: ["engagement-suite", "compensation-planning", "ai-assistant"],
      authContextHydrated: true,
    };

    expect(rolesMod.isHrUser(hrUserWithAddon)).toBe(true);
    expect(permsMod.canAccessHrModule(hrUserWithAddon, "engagement")).toBe(true);
    expect(permsMod.canAccessHrModule(hrUserWithAddon, "ai-agents")).toBe(true);
    // Explicit DENY overrides grant
    expect(permsMod.canAccessHrModule(hrUserWithAddon, "payroll")).toBe(false);
    // Add-on disabled -> denied
    expect(permsMod.canAccessHrModule(hrUserWithAddon, "plant-ops")).toBe(false);
    expect(navMod.evaluateMobileRouteAccess("/hr/plant-ops", hrUserWithAddon).allowed).toBe(false);
    expect(navMod.evaluateMobileRouteAccess("/hr/engagement", hrUserWithAddon).allowed).toBe(true);
  });

  it("verifies Stage 7-9 mobile implementation files and real service methods exist", () => {
    const requiredFiles = [
      "app/apps/mail.tsx",
      "components/ess/manager-and-parity-panels.tsx",
      "components/hr/enterprise-addon-panels.tsx",
      "utils/navigation-registry.ts",
    ];
    for (const rel of requiredFiles) {
      expect(fs.existsSync(path.join(MOBILE_ROOT, rel))).toBe(true);
    }

    const hrmsApiSrc = fs.readFileSync(path.join(MOBILE_ROOT, "services/hrms-api.ts"), "utf8");
    const requiredMethods = [
      "getEmailAccounts",
      "getEmailMessages",
      "sendEmailMessage",
      "getMyTeamMembers",
      "getMyCareerSkillsProfile",
      "postMyEngagementWall",
      "getMyWhatsappChat",
      "getMySalaryRevisions",
      "getHrEngagementOverview",
      "getHrPeopleAnalyticsOverview",
      "getHrAiAgentsOverview",
      "getHrWorkforcePlanningOverview",
      "getHrSuccessionOverview",
      "getHrCompensationCycles",
      "getHrBenefitsOverview",
      "getHrExitIntelligenceOverview",
      "getHrPreboardingCases",
      "getHrFieldMonitoringLive",
      "getHrPlantOpsOverview",
      "getHrClraOverview",
      "getHrPoshCalendarOverview",
      "getHrWhatsappBotOverview",
      "getHrEnterpriseIntegrationsOverview",
      "getHrAttendanceVerification",
      "getHrDailyReports",
    ];
    for (const fn of requiredMethods) {
      expect(hrmsApiSrc).toContain(fn);
    }
  });
});
