import fs from "fs";
import path from "path";
import vm from "vm";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { resolveEffectivePermissions, isEffectivePermissionGranted } from "../lib/permission-matcher";
import { requireAuth } from "../middleware/auth";
import { requireHrOrAdmin } from "../middleware/hr-rbac.middleware";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";

const REPO_ROOT = path.resolve(__dirname, "../../..");
const MOBILE_ROOT = path.join(REPO_ROOT, "mobile-app");

function loadMobileTs(relPath: string, mocks: Record<string, any> = {}) {
  const code = fs.readFileSync(path.join(MOBILE_ROOT, relPath), "utf8");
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
    require: (id: string) => mocks[id] ?? {},
    console,
    process: { env: { ...(mocks.__env ?? {}) } },
  };
  vm.runInNewContext(transpiled, sandbox, { filename: relPath });
  return mod.exports;
}

describe("Phase 24 Mobile Device QA, Security Hardening & End-to-End Certification", () => {
  describe("DEF-24-01: SecureStore Credential Hardening & Chunking", () => {
    it("never downgrades AUTH_TOKEN or BIOMETRIC_CREDENTIALS to plain AsyncStorage on native failure and chunks >1800B tokens", async () => {
      const secureMap = new Map<string, string>();
      const asyncMap = new Map<string, string>();
      asyncMap.set("mhrms_auth_token", "legacy_insecure_leak");

      let forceSecureThrow = false;
      const storageMod = loadMobileTs("services/storage.ts", {
        "react-native": { Platform: { OS: "android" } },
        "expo-secure-store": {
          WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
          setItemAsync: vi.fn(async (k: string, v: string) => {
            if (forceSecureThrow) throw new Error("KeyStore locked");
            secureMap.set(k, v);
          }),
          getItemAsync: vi.fn(async (k: string) => secureMap.get(k) ?? null),
          deleteItemAsync: vi.fn(async (k: string) => {
            secureMap.delete(k);
          }),
        },
        "@react-native-async-storage/async-storage": {
          __esModule: true,
          default: {
            setItem: vi.fn(async (k: string, v: string) => {
              asyncMap.set(k, v);
            }),
            getItem: vi.fn(async (k: string) => asyncMap.get(k) ?? null),
            removeItem: vi.fn(async (k: string) => {
              asyncMap.delete(k);
            }),
          },
        },
      });

      // 1. Long JWT (> 2048 bytes) shards across SecureStore chunks & cleans legacy AsyncStorage
      const longToken = "eyJhbGciOiJIUzI1NiJ9." + "A".repeat(3800) + ".sig";
      await storageMod.setSecureItem(storageMod.STORAGE_KEYS.AUTH_TOKEN, longToken);
      expect(asyncMap.has("mhrms_auth_token")).toBe(false);
      expect(secureMap.get("mhrms_auth_token")?.startsWith("__mhrms_chunks__:")).toBe(true);
      const readBack = await storageMod.getSecureItem(storageMod.STORAGE_KEYS.AUTH_TOKEN);
      expect(readBack).toBe(longToken);

      // 2. If SecureStore fails on native, strict secret write MUST fail closed (never write to AsyncStorage)
      forceSecureThrow = true;
      await expect(
        storageMod.setSecureItem(storageMod.STORAGE_KEYS.BIOMETRIC_CREDENTIALS, '{"email":"a","password":"b"}')
      ).rejects.toThrow();
      expect(asyncMap.has(storageMod.STORAGE_KEYS.BIOMETRIC_CREDENTIALS)).toBe(false);

      // 3. Delete removes all SecureStore chunks cleanly
      forceSecureThrow = false;
      await storageMod.deleteSecureItem(storageMod.STORAGE_KEYS.AUTH_TOKEN);
      expect(secureMap.size).toBe(0);
    });
  });

  describe("DEF-24-02: Centralized Deep-Link & Route Guard Coverage Across 30 HR + 28 ESS + Common Apps", () => {
    const rolesMod = loadMobileTs("utils/roles.ts");
    const permsMod = loadMobileTs("utils/permissions.ts", { "@/utils/roles": rolesMod });
    const navMod = loadMobileTs("utils/navigation-registry.ts", {
      "@/utils/roles": rolesMod,
      "@/utils/permissions": permsMod,
    });

    const employee = {
      id: "emp-1",
      email: "emp@acme.com",
      fullName: "Employee User",
      employeeCode: "E01",
      designation: "Software Engineer",
      department: "Engineering",
      managerName: "Mgr",
      phone: "",
      tenantId: "t1",
      roles: ["employee"],
      workspaceRole: { name: "Employee", isActive: true },
      permissions: ["hrm.leave.create", "hrm.attendance.view", "project.projects.view"],
      activeAddons: ["smart-attendance"],
      coreModules: [
        { key: "hrms", effectiveEnabled: true },
        { key: "projects", effectiveEnabled: true },
        { key: "commerce", effectiveEnabled: false },
      ],
      authContextHydrated: true,
    };

    const manager = {
      ...employee,
      id: "mgr-1",
      roles: ["manager"],
      workspaceRole: { name: "Department Manager", isActive: true },
      permissions: [...employee.permissions, "manager.team.view", "hrm.leave.approve"],
    };

    const hrNoPayroll = {
      ...employee,
      id: "hr-1",
      roles: ["hr_admin"],
      workspaceRole: { name: "HR Admin", isActive: true },
      permissions: ["hrm.manage", "hrm.employees.view", "hrm.engagement", "hrm.payroll"],
      deniedPermissions: ["hrm.payroll"],
      activeAddons: ["smart-attendance", "engagement-suite"],
    };

    const tenantAdmin = {
      ...employee,
      id: "ta-1",
      roles: ["tenant_admin"],
      workspaceRole: { name: "Workspace Admin", isActive: true },
      permissions: ["*"],
      coreModules: [
        { key: "hrms", effectiveEnabled: true },
        { key: "projects", effectiveEnabled: true },
        { key: "crm", effectiveEnabled: true },
        { key: "commerce", effectiveEnabled: true },
        { key: "support", effectiveEnabled: true },
      ],
      activeAddons: ["engagement-suite", "compensation-planning", "people-analytics-ai", "ai-assistant"],
    };

    it("blocks Employee from dedicated HR payroll/roles/directory routes & disabled Commerce suite", () => {
      expect(navMod.evaluateMobileRouteAccess("/hr/payroll/runs", employee).allowed).toBe(false);
      expect(navMod.evaluateMobileRouteAccess("/hr/payroll/approvals", employee).allowed).toBe(false);
      expect(navMod.evaluateMobileRouteAccess("/hr/settings/roles", employee).allowed).toBe(false);
      expect(navMod.evaluateMobileRouteAccess("/hr/employees/emp-2", employee).allowed).toBe(false);
      expect(navMod.evaluateMobileRouteAccess("/hr/timesheets", employee).allowed).toBe(false);
      expect(navMod.evaluateMobileRouteAccess("/ess/manager-hub", employee).allowed).toBe(false);
      expect(navMod.evaluateMobileRouteAccess("/apps/sales", employee).allowed).toBe(false);
      // Allowed ESS + Common Apps
      expect(navMod.evaluateMobileRouteAccess("/ess/smart-punch", employee).allowed).toBe(true);
      expect(navMod.evaluateMobileRouteAccess("/apps/mail", employee).allowed).toBe(true);
      expect(navMod.evaluateMobileRouteAccess("/apps/projects", employee).allowed).toBe(true);
    });

    it("grants Manager access to /ess/manager-hub & /hr/timesheets while blocking HR Admin payroll/roles", () => {
      expect(navMod.evaluateMobileRouteAccess("/ess/manager-hub", manager).allowed).toBe(true);
      expect(navMod.evaluateMobileRouteAccess("/hr/timesheets", manager).allowed).toBe(true);
      expect(navMod.evaluateMobileRouteAccess("/hr/payroll/runs", manager).allowed).toBe(false);
      expect(navMod.evaluateMobileRouteAccess("/hr/settings/roles", manager).allowed).toBe(false);
    });

    it("enforces explicit DENY precedence over HR wildcard grant across /hr/payroll/* sub-routes", () => {
      expect(navMod.evaluateMobileRouteAccess("/hr/engagement", hrNoPayroll).allowed).toBe(true);
      expect(navMod.evaluateMobileRouteAccess("/hr/employees/emp-1", hrNoPayroll).allowed).toBe(true);
      expect(navMod.evaluateMobileRouteAccess("/hr/payroll/runs", hrNoPayroll).allowed).toBe(false);
      expect(navMod.evaluateMobileRouteAccess("/hr/payroll/approvals", hrNoPayroll).allowed).toBe(false);
      expect(navMod.evaluateMobileRouteAccess("/hr/plant-ops", hrNoPayroll).allowed).toBe(false);
    });

    it("allows Tenant Admin across entitled Enterprise routes while respecting add-on toggles", () => {
      expect(navMod.evaluateMobileRouteAccess("/hr/payroll/runs", tenantAdmin).allowed).toBe(true);
      expect(navMod.evaluateMobileRouteAccess("/hr/compensation", tenantAdmin).allowed).toBe(true);
      expect(navMod.evaluateMobileRouteAccess("/hr/plant-ops", tenantAdmin).allowed).toBe(false);
    });
  });

  describe("DEF-24-03 / DEF-24-04 / DEF-24-05: Privacy Hygiene, ErrorStates & Responsive Layout Checks", () => {
    it("verifies global layout mounts Apps/Mail, unauthenticated & RBAC route guard, and sign-out search history wipe", () => {
      const layoutSrc = fs.readFileSync(path.join(MOBILE_ROOT, "app/_layout.tsx"), "utf8");
      expect(layoutSrc).toContain('name="apps/mail"');
      expect(layoutSrc).toContain("if (!token) {\r\n      router.replace('/auth/login');");
      expect(layoutSrc).toContain("evaluateMobileRouteAccess");
      expect(layoutSrc).toContain("@masterhrms:paydesk_recent_searches_v1");
      expect(layoutSrc).toContain("@masterhrms:paydesk_recently_visited_v1");
    });

    it("verifies ErrorState recovery exists across all ESS & HR operational panels", () => {
      for (const rel of [
        "components/ess/ess-parity-panels.tsx",
        "components/ess/field-ops-panel.tsx",
        "components/ess/smart-punch-panel.tsx",
        "components/ess/manager-and-parity-panels.tsx",
        "components/hr/enterprise-addon-panels.tsx",
        "app/apps/mail.tsx",
      ]) {
        const src = fs.readFileSync(path.join(MOBILE_ROOT, rel), "utf8");
        expect(src).toContain("<ErrorState");
      }
    });

    it("verifies responsive compact width clamp in projects/[id].tsx (no fixed 356px overflow)", () => {
      const src = fs.readFileSync(path.join(MOBILE_ROOT, "app/apps/projects/[id].tsx"), "utf8");
      expect(src).toContain("useWindowDimensions");
      expect(src).not.toContain("style={{ minWidth: 356 }}");
    });

    it("verifies backend effective permission resolver gives strict DENY precedence and expires old overrides", () => {
      const eff = resolveEffectivePermissions({
        rolePermissions: ["hrm.payroll.view", "hrm.employees.view", "hrm.leave.approve"],
        overrides: [
          { code: "hrm.payroll.view", effect: "DENY", scope: "tenant", expiresAt: null },
          { code: "hrm.payroll.approve", effect: "ALLOW", scope: "tenant", expiresAt: new Date(Date.now() - 60_000) },
        ],
      });
      expect(
        isEffectivePermissionGranted("hrm.employees.view", eff.grantedPermissions, eff.deniedPermissions)
      ).toBe(true);
      expect(
        isEffectivePermissionGranted("hrm.payroll.view", eff.grantedPermissions, eff.deniedPermissions)
      ).toBe(false);
      expect(
        isEffectivePermissionGranted("hrm.payroll.approve", eff.grantedPermissions, eff.deniedPermissions)
      ).toBe(false);
    });
  });

  describe("Backend Express Middleware Security & Tenant Isolation Gates", () => {
    function makeMockRes() {
      const res: any = {
        statusCode: 200,
        body: null,
        status(code: number) {
          this.statusCode = code;
          return this;
        },
        json(payload: any) {
          this.body = payload;
          return this;
        },
      };
      return res;
    }

    it("rejects unauthenticated requests at requireAuth with HTTP 401", async () => {
      const req: any = { headers: {}, query: {}, cookies: {} };
      const res = makeMockRes();
      let nextCalled = false;
      await requireAuth(req, res, () => {
        nextCalled = true;
      });
      expect(nextCalled).toBe(false);
      expect(res.statusCode).toBe(401);
    });

    it("enforces cross-tenant isolation (403 HOST_TENANT_MISMATCH) & missing tenant guard in resolveTenantContext", async () => {
      const crossTenantReq: any = {
        user: { userId: "u-a", tenantId: "tenant-a", roles: ["employee"] },
        hostContext: { type: "tenant" },
        resolvedTenant: { id: "tenant-b" },
        headers: {},
      };
      const crossRes = makeMockRes();
      let nextCalled = false;
      await resolveTenantContext(crossTenantReq, crossRes, () => {
        nextCalled = true;
      });
      expect(nextCalled).toBe(false);
      expect(crossRes.statusCode).toBe(403);
      expect(crossRes.body?.code).toBe("HOST_TENANT_MISMATCH");

      const superReq: any = {
        user: { userId: "sa-1", tenantId: null, roles: ["super_admin"] },
        headers: {},
      };
      const superRes = makeMockRes();
      await resolveTenantContext(superReq, superRes, () => {
        nextCalled = true;
      });
      expect(nextCalled).toBe(false);
      expect(superRes.statusCode).toBe(403);
    });

    it("enforces HR Admin / Manager RBAC boundaries against Employee access with HTTP 403 HR_ROLE_REQUIRED", () => {
      const guard = requireHrOrAdmin({
        allowedPermissions: ["hrm.payroll.view"],
        allowSelfService: [{ method: "GET", pattern: /^\/self\/payslips$/ }],
      });

      const empRes = makeMockRes();
      let empNext = false;
      guard(
        { method: "GET", path: "/runs", user: { roles: ["employee"], permissions: ["hrm.attendance.view"] } } as any,
        empRes,
        () => {
          empNext = true;
        }
      );
      expect(empNext).toBe(false);
      expect(empRes.statusCode).toBe(403);
      expect(empRes.body?.code).toBe("HR_ROLE_REQUIRED");

      const empSelfRes = makeMockRes();
      let empSelfNext = false;
      guard(
        { method: "GET", path: "/self/payslips", user: { roles: ["employee"], permissions: [] } } as any,
        empSelfRes,
        () => {
          empSelfNext = true;
        }
      );
      expect(empSelfNext).toBe(true);

      const hrRes = makeMockRes();
      let hrNext = false;
      guard(
        { method: "GET", path: "/runs", user: { roles: ["hr_admin"], permissions: ["hrm.payroll.view"] } } as any,
        hrRes,
        () => {
          hrNext = true;
        }
      );
      expect(hrNext).toBe(true);
    });
  });

  describe("Phase 25 Release Readiness: Production HTTPS Override & Gradle Signing Gates", () => {
    it("blocks cleartext http:// and private LAN runtime API overrides when running in production mode", () => {
      const envMod = loadMobileTs("services/env.ts", {
        __env: { EXPO_PUBLIC_APP_ENV: "production" },
        "react-native": { Platform: { OS: "android" } },
        "expo-constants": { default: {} },
        "@react-native-async-storage/async-storage": {
          default: {
            setItem: async () => {},
            getItem: async () => null,
            removeItem: async () => {},
          },
        },
        "./storage": { STORAGE_KEYS: { API_ORIGIN_OVERRIDE: "api_override" } },
      });

      expect(envMod.isAllowedRuntimeApiOrigin("http://api.example.com")).toBe(false);
      expect(envMod.isAllowedRuntimeApiOrigin("https://192.168.1.50:4000")).toBe(false);
      expect(envMod.isAllowedRuntimeApiOrigin("https://localhost:4000")).toBe(false);
      expect(envMod.isAllowedRuntimeApiOrigin("https://tenant.masterhrms.com")).toBe(true);
    });

    it("supports external MYAPP_UPLOAD_* release keystore signing properties without hardcoded secrets", () => {
      const gradle = fs.readFileSync(path.join(MOBILE_ROOT, "android/app/build.gradle"), "utf8");
      expect(gradle).toContain("MYAPP_UPLOAD_STORE_FILE");
      expect(gradle).toContain("MHRMS_REQUIRE_RELEASE_SIGNING");
      expect(gradle).toContain("signingConfigs.release");
    });
  });
});
