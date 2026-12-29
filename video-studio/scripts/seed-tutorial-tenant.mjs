/**
 * Seeds (or fully deletes & recreates with --recreate) the clean, 100% fictional
 * MasterHRMS tutorial workspace ("ApexNova Tech Pvt Ltd") strictly scoped to
 * Tenant Admin, HR Admin, and Employee roles.
 *
 * ZERO Super Admin accounts are created or used by tutorial recordings.
 *
 * Usage:
 *   node video-studio/scripts/seed-tutorial-tenant.mjs --recreate --reset-onboarding
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const require = createRequire(import.meta.url);

function requireWorkspacePkg(name) {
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

const dotenv = requireWorkspacePkg("dotenv");
dotenv.config({ path: path.join(repoRoot, "server", ".env") });

const { evaluateCliDatabaseOperation, logDecision } = require(path.join(
  repoRoot,
  "scripts",
  "db-safety-guard.cjs"
));
const { PrismaClient } = requireWorkspacePkg("@prisma/client");
const bcrypt = requireWorkspacePkg("bcryptjs");

const resetOnboarding = process.argv.includes("--reset-onboarding");
const recreateCompany = process.argv.includes("--recreate");
const confirmDemoDelete = process.argv.includes("--confirm-demo-delete");

// Batch S-0 safety gate: prevent accidental demo tenant creation/deletion in production
const guardDecision = evaluateCliDatabaseOperation({
  operation: "seed_demo_tenant",
  scriptName: "video-studio/scripts/seed-tutorial-tenant.mjs",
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
if (recreateCompany && !confirmDemoDelete) {
  console.error(
    "\n[DB-SAFETY:CONFIRM_DEMO_DELETE_REQUIRED] Refusing --recreate deletion of tutorial tenant without explicit --confirm-demo-delete flag."
  );
  process.exit(1);
}

const prisma = new PrismaClient();

export const TUTORIAL_TENANT = {
  id: "tenant-tutorial-apexnova",
  slug: "apexnova-demo",
  name: "ApexNova Tech Pvt Ltd",
  ownerEmail: "owner@apexnova-demo.test",
  hrEmail: "hr@apexnova-demo.test",
  employeeEmail: "arjun@apexnova-demo.test",
  demoPassword: process.env.TUTORIAL_DEMO_PASSWORD || "DemoPass#2026",
};

async function hardDeleteTutorialCompany() {
  const existingTenants = await prisma.tenant.findMany({
    where: {
      OR: [{ id: TUTORIAL_TENANT.id }, { slug: TUTORIAL_TENANT.slug }],
    },
    select: { id: true, slug: true },
  });

  const tenantIds = existingTenants.map((t) => t.id);
  if (!tenantIds.includes(TUTORIAL_TENANT.id)) {
    tenantIds.push(TUTORIAL_TENANT.id);
  }

  const demoEmails = [
    TUTORIAL_TENANT.ownerEmail,
    TUTORIAL_TENANT.hrEmail,
    TUTORIAL_TENANT.employeeEmail,
  ];
  const existingUsers = await prisma.user.findMany({
    where: { email: { in: demoEmails } },
    select: { id: true },
  });
  const userIds = existingUsers.map((u) => u.id);

  // Clean non-FK-cascaded settings, CMS pages, onboarding state & audit trails
  await prisma.setting.deleteMany({ where: { scopeId: { in: tenantIds } } }).catch(() => {});
  await prisma.cmsPage
    .deleteMany({
      where: {
        OR: [
          { slug: { startsWith: `tenant-${TUTORIAL_TENANT.id}` } },
          { slug: { in: tenantIds.map((id) => `tenant-${id}-settings`) } },
        ],
      },
    })
    .catch(() => {});

  if (prisma.companyProfile) {
    await prisma.companyProfile.deleteMany({ where: { tenantId: { in: tenantIds } } }).catch(() => {});
  }
  if (prisma.branch) {
    await prisma.branch.deleteMany({ where: { tenantId: { in: tenantIds } } }).catch(() => {});
  }
  if (prisma.employee) {
    await prisma.employee.deleteMany({ where: { tenantId: { in: tenantIds } } }).catch(() => {});
  }
  if (prisma.userRoleAssignment) {
    await prisma.userRoleAssignment
      .deleteMany({ where: { OR: [{ tenantId: { in: tenantIds } }, { userId: { in: userIds } }] } })
      .catch(() => {});
  }
  if (prisma.userRole) {
    await prisma.userRole
      .deleteMany({ where: { OR: [{ tenantId: { in: tenantIds } }, { userId: { in: userIds } }] } })
      .catch(() => {});
  }
  if (prisma.profile) {
    await prisma.profile
      .deleteMany({ where: { OR: [{ tenantId: { in: tenantIds } }, { userId: { in: userIds } }] } })
      .catch(() => {});
  }
  if (prisma.workspaceRole) {
    await prisma.workspaceRole.deleteMany({ where: { tenantId: { in: tenantIds } } }).catch(() => {});
  }

  // Delete the tenant itself (cascades remaining tenant-scoped rows)
  await prisma.tenant.deleteMany({
    where: { OR: [{ id: { in: tenantIds } }, { slug: TUTORIAL_TENANT.slug }] },
  });

  // Delete tutorial users so fresh profiles/avatars/onboarding start from scratch
  if (userIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
  }
}

async function upsertUserWithRole({ id, email, fullName, appRole, workspaceRoleId, tenantId, passwordHash }) {
  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, twoFactorEnabled: false },
    create: {
      id,
      email,
      passwordHash,
      twoFactorEnabled: false,
    },
  });

  await prisma.profile.upsert({
    where: { userId: user.id },
    update: { fullName, email, tenantId, avatarUrl: null },
    create: {
      id: `profile-${id}`,
      userId: user.id,
      email,
      fullName,
      avatarUrl: null,
      tenantId,
    },
  });

  await prisma.userRole.deleteMany({
    where: { userId: user.id, role: "super_admin" },
  });

  const existingRole = await prisma.userRole.findFirst({
    where: { userId: user.id, role: appRole, tenantId },
  });
  if (!existingRole) {
    await prisma.userRole.create({
      data: {
        id: `role-${id}-${appRole}`,
        userId: user.id,
        role: appRole,
        tenantId,
      },
    });
  }

  if (workspaceRoleId) {
    await prisma.userRoleAssignment.upsert({
      where: { userId_tenantId: { userId: user.id, tenantId } },
      update: { roleId: workspaceRoleId },
      create: {
        id: `wsassign-${id}`,
        userId: user.id,
        roleId: workspaceRoleId,
        tenantId,
      },
    });
  }

  return user;
}

async function main() {
  if (recreateCompany) {
    await hardDeleteTutorialCompany();
  }

  const passwordHash = await bcrypt.hash(TUTORIAL_TENANT.demoPassword, 10);

  const tenant = await prisma.tenant.upsert({
    where: { slug: TUTORIAL_TENANT.slug },
    update: {
      name: TUTORIAL_TENANT.name,
      isOnboarded: !resetOnboarding,
      currency: "INR",
      timezone: "Asia/Kolkata",
      industry: "information_technology_it",
      companySize: "50-200",
    },
    create: {
      id: TUTORIAL_TENANT.id,
      slug: TUTORIAL_TENANT.slug,
      name: TUTORIAL_TENANT.name,
      isOnboarded: !resetOnboarding,
      currency: "INR",
      timezone: "Asia/Kolkata",
      industry: "information_technology_it",
      companySize: "50-200",
      logoUrl: "",
    },
  });

  // Always wipe any stale v2 onboarding lifecycle state when resetting onboarding
  if (resetOnboarding) {
    await prisma.setting
      .deleteMany({
        where: { scope: "TENANT", scopeId: tenant.id, group: "workspace_onboarding" },
      })
      .catch(() => {});
  }

  // Canonical Workspace Admin role (Tenant Admin ONLY — ZERO Super Admin)
  const wsAdminRole = await prisma.workspaceRole.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "Workspace Admin" } },
    update: { isActive: true, isSystem: true },
    create: {
      id: "wsrole-tut-admin",
      tenantId: tenant.id,
      name: "Workspace Admin",
      description: "Full Tenant Workspace Administrator (No Super Admin access)",
      isSystem: true,
      isActive: true,
    },
  });

  await upsertUserWithRole({
    id: "user-tut-owner-01",
    email: TUTORIAL_TENANT.ownerEmail,
    fullName: "Vikram Menon",
    appRole: "hr_admin",
    workspaceRoleId: wsAdminRole.id,
    tenantId: tenant.id,
    passwordHash,
  });

  await upsertUserWithRole({
    id: "user-tut-hr-01",
    email: TUTORIAL_TENANT.hrEmail,
    fullName: "Priya Sharma",
    appRole: "hr_admin",
    tenantId: tenant.id,
    passwordHash,
  });

  const empUser = await upsertUserWithRole({
    id: "user-tut-emp-01",
    email: TUTORIAL_TENANT.employeeEmail,
    fullName: "Arjun Nair",
    appRole: "employee",
    tenantId: tenant.id,
    passwordHash,
  });

  const existingEmp = await prisma.employee.findFirst({
    where: { tenantId: tenant.id, email: TUTORIAL_TENANT.employeeEmail },
  });
  if (!existingEmp) {
    await prisma.employee.create({
      data: {
        id: "emp-tut-001",
        tenantId: tenant.id,
        userId: empUser.id,
        employeeCode: "ANX-1001",
        firstName: "Arjun",
        lastName: "Nair",
        email: TUTORIAL_TENANT.employeeEmail,
        position: "Senior Product Engineer",
        employmentType: "full_time",
        status: "active",
        salary: 92000,
        joinedAt: new Date("2025-02-10"),
      },
    });
  }

  console.log(
    JSON.stringify({
      ok: true,
      recreated: recreateCompany,
      tenantId: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      isOnboarded: !resetOnboarding,
      accounts: ["tenant_admin", "hr_admin", "employee"],
    })
  );
}

main()
  .catch((err) => {
    console.error("Seed error:", err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
