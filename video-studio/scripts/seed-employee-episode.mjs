/**
 * Prepares the clean, onboarded demo workspace ("ApexNova Tech Pvt Ltd") for
 * Episode 02: Branch, Department & Complete Employee Lifecycle (05_EMPLOYEE_MANAGEMENT).
 *
 * Ensures:
 *  - Tenant is onboarded (`isOnboarded: true`) with baseline `Bengaluru HQ` branch,
 *    `Product Engineering` department, and baseline employee `Arjun Nair` (`ANX-1001`).
 *  - Cleans up all Episode 02 demo records from prior runs so every take is 100% deterministic:
 *      - Employee & User: `karthik.s@apexnova-demo.test` (`APEX-204`, `Karthik Subramanian`)
 *      - Department: `Cloud Engineering`
 *      - Branch: `Chennai Tech Campus` (`MAA-02`)
 *  - ZERO Super Admin accounts or permissions.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const require = createRequire(import.meta.url);

function requirePkg(name) {
  for (const base of [
    path.join(repoRoot, "node_modules", name),
    path.join(repoRoot, "server", "node_modules", name),
  ]) {
    try {
      return require(base);
    } catch {}
  }
  return require(name);
}

const dotenv = requirePkg("dotenv");
dotenv.config({ path: path.join(repoRoot, "server", ".env") });
const { evaluateCliDatabaseOperation, logDecision } = require(path.join(
  repoRoot,
  "scripts",
  "db-safety-guard.cjs"
));
const { PrismaClient } = requirePkg("@prisma/client");
const bcrypt = requirePkg("bcryptjs");

// Batch S-0 safety gate: prevent accidental demo tenant seeding/deletion in production
const guardDecision = evaluateCliDatabaseOperation({
  operation: "seed_demo_tenant",
  scriptName: "video-studio/scripts/seed-employee-episode.mjs",
  cliArgs: process.argv.slice(2),
  repoRoot,
});
logDecision(guardDecision);
if (!guardDecision.allowed) {
  console.error(`\n[DB-SAFETY:${guardDecision.code}] ${guardDecision.reason}`);
  if (guardDecision.requiredProcedure) {
    console.error(`Required procedure: ${guardDecision.requiredProcedure}`);
  }
  process.exit(1);
}

const prisma = new PrismaClient();
const TENANT_ID = "tenant-tutorial-apexnova";
const TENANT_SLUG = "apexnova-demo";
const DEMO_PASS = process.env.TUTORIAL_DEMO_PASSWORD || "DemoPass#2026";

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASS, 10);

  const tenant = await prisma.tenant.upsert({
    where: { slug: TENANT_SLUG },
    update: {
      name: "ApexNova Tech Pvt Ltd",
      isOnboarded: true,
      currency: "INR",
      timezone: "Asia/Kolkata",
      industry: "information_technology_it",
      companySize: "50-200",
    },
    create: {
      id: TENANT_ID,
      slug: TENANT_SLUG,
      name: "ApexNova Tech Pvt Ltd",
      isOnboarded: true,
      currency: "INR",
      timezone: "Asia/Kolkata",
      industry: "information_technology_it",
      companySize: "50-200",
      logoUrl: "",
    },
  });

  await prisma.setting
    .upsert({
      where: {
        scope_scopeId_group_key: {
          scope: "TENANT",
          scopeId: tenant.id,
          group: "workspace_onboarding",
          key: "state",
        },
      },
      update: {
        value: JSON.stringify({
          completed: true,
          stage: "completed",
          personalCompleted: true,
          companyCompleted: true,
          initialized: true,
        }),
      },
      create: {
        scope: "TENANT",
        scopeId: tenant.id,
        group: "workspace_onboarding",
        key: "state",
        value: JSON.stringify({
          completed: true,
          stage: "completed",
          personalCompleted: true,
          companyCompleted: true,
          initialized: true,
        }),
      },
    })
    .catch(() => {});

  // 1. Clean up prior Episode 02 Employee + User (Karthik Subramanian / Meera Krishnan)
  for (const demoEmail of ["karthik.s@apexnova-demo.test", "meera.krishnan@apexnova-demo.test"]) {
    const emps = await prisma.employee.findMany({ where: { tenantId: tenant.id, email: demoEmail }, select: { id: true } });
    if (emps.length > 0 && prisma.employeeDocument) {
      await prisma.employeeDocument.deleteMany({ where: { employeeId: { in: emps.map((e) => e.id) } } }).catch(() => {});
    }
    await prisma.employee.deleteMany({ where: { tenantId: tenant.id, email: demoEmail } }).catch(() => {});
    const users = await prisma.user.findMany({ where: { email: demoEmail }, select: { id: true } });
    if (users.length > 0) {
      const uids = users.map((u) => u.id);
      await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: uids } } }).catch(() => {});
      await prisma.userRole.deleteMany({ where: { userId: { in: uids } } }).catch(() => {});
      await prisma.profile.deleteMany({ where: { userId: { in: uids } } }).catch(() => {});
      await prisma.user.deleteMany({ where: { id: { in: uids } } }).catch(() => {});
    }
  }
  await prisma.employee.deleteMany({ where: { tenantId: tenant.id, employeeCode: "APEX-204" } }).catch(() => {});

  // 2. Clean up prior Episode 02 Department (`Cloud Engineering` / `People & Culture`) & Branch (`Chennai Tech Campus`)
  if (prisma.department) {
    await prisma.department
      .deleteMany({ where: { tenantId: tenant.id, name: { in: ["Cloud Engineering", "People & Culture"] } } })
      .catch(() => {});
  }
  if (prisma.branch) {
    await prisma.branch
      .deleteMany({ where: { tenantId: tenant.id, OR: [{ name: "Chennai Tech Campus" }, { code: "MAA-02" }] } })
      .catch(() => {});
  }

  // 3. Ensure baseline Bengaluru HQ branch + Product Engineering department + Arjun Nair exist
  let hqBranch = await prisma.branch.findFirst({ where: { tenantId: tenant.id, code: "BLR-HQ" } }).catch(() => null);
  if (!hqBranch) {
    hqBranch = await prisma.branch.findFirst({ where: { tenantId: tenant.id } }).catch(() => null);
  }
  if (!hqBranch && prisma.branch) {
    hqBranch = await prisma.branch
      .create({
        data: {
          tenantId: tenant.id,
          name: "Bengaluru HQ",
          code: "BLR-HQ",
          email: "blr@apexnova-demo.test",
          phone: "+91 80 4123 9000",
          address: "Bellandur Tech Park, Outer Ring Road, Bengaluru",
          status: "active",
        },
      })
      .catch(() => null);
  }

  let engDept = prisma.department
    ? await prisma.department.findFirst({ where: { tenantId: tenant.id, name: "Product Engineering" } }).catch(() => null)
    : null;
  if (!engDept && prisma.department) {
    engDept = await prisma.department
      .create({
        data: {
          tenantId: tenant.id,
          name: "Product Engineering",
          description: "Core platform architecture and product engineering",
          branchId: hqBranch?.id || null,
          status: "active",
        },
      })
      .catch(() => null);
  }

  // Ensure Workspace Admin system role + Owner account
  const wsAdminRole = await prisma.workspaceRole.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "Workspace Admin" } },
    update: { isActive: true, isSystem: true },
    create: {
      id: "wsrole-tut-admin",
      tenantId: tenant.id,
      name: "Workspace Admin",
      description: "Full Tenant Workspace Administrator",
      isSystem: true,
      isActive: true,
    },
  });

  const ownerUser = await prisma.user.upsert({
    where: { email: "owner@apexnova-demo.test" },
    update: { passwordHash, twoFactorEnabled: false },
    create: { id: "user-tut-owner-01", email: "owner@apexnova-demo.test", passwordHash, twoFactorEnabled: false },
  });
  await prisma.profile.upsert({
    where: { userId: ownerUser.id },
    update: { fullName: "Vikram Menon", email: ownerUser.email, tenantId: tenant.id },
    create: { id: "profile-user-tut-owner-01", userId: ownerUser.id, fullName: "Vikram Menon", email: ownerUser.email, tenantId: tenant.id },
  });
  await prisma.userRole.deleteMany({ where: { userId: ownerUser.id, role: "super_admin" } });
  const ownerRole = await prisma.userRole.findFirst({ where: { userId: ownerUser.id, tenantId: tenant.id } });
  if (!ownerRole) {
    await prisma.userRole.create({
      data: { id: "role-owner-hradmin", userId: ownerUser.id, role: "hr_admin", tenantId: tenant.id },
    });
  }
  await prisma.userRoleAssignment.upsert({
    where: { userId_tenantId: { userId: ownerUser.id, tenantId: tenant.id } },
    update: { roleId: wsAdminRole.id },
    create: { id: "wsassign-owner", userId: ownerUser.id, roleId: wsAdminRole.id, tenantId: tenant.id },
  });

  // Baseline employee Arjun Nair
  const empUser = await prisma.user.upsert({
    where: { email: "arjun@apexnova-demo.test" },
    update: { passwordHash, twoFactorEnabled: false },
    create: { id: "user-tut-emp-01", email: "arjun@apexnova-demo.test", passwordHash, twoFactorEnabled: false },
  });
  await prisma.employee.upsert({
    where: { id: "emp-tut-001" },
    update: {
      tenantId: tenant.id,
      userId: empUser.id,
      departmentId: engDept?.id || undefined,
      branchId: hqBranch?.id || undefined,
      status: "active",
    },
    create: {
      id: "emp-tut-001",
      tenantId: tenant.id,
      userId: empUser.id,
      employeeCode: "ANX-1001",
      firstName: "Arjun",
      lastName: "Nair",
      email: "arjun@apexnova-demo.test",
      position: "Senior Product Engineer",
      departmentId: engDept?.id || undefined,
      branchId: hqBranch?.id || undefined,
      employmentType: "full_time",
      status: "active",
      salary: 1104000,
      joinedAt: new Date("2025-02-10"),
    },
  });

  console.log(
    JSON.stringify({
      ok: true,
      episode: "05_EMPLOYEE_MANAGEMENT_FULL_CRUD",
      tenant: tenant.slug,
      baselineBranch: hqBranch?.name || "Bengaluru HQ",
      baselineDept: engDept?.name || "Product Engineering",
    })
  );
}

main()
  .catch((e) => {
    console.error("Seed employee episode error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
