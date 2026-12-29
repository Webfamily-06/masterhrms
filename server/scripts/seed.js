const path = require("path");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const { evaluateCliDatabaseOperation, logDecision } = require("../../scripts/db-safety-guard.cjs");

/**
 * Safe duplicate-preserving user seed helper.
 * NEVER overwrites an existing user's `passwordHash` or `twoFactorEnabled` settings.
 */
async function ensureSeedUserPreservingPassword(prismaClient, { id, email, passwordHash }) {
  const existing = await prismaClient.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`ℹ Preserving existing user account & credentials for ${email} (password NOT overwritten).`);
    return { user: existing, created: false, passwordPreserved: true };
  }
  const user = await prismaClient.user.create({
    data: {
      id,
      email,
      passwordHash,
      twoFactorEnabled: false,
    },
  });
  return { user, created: true, passwordPreserved: false };
}

async function ensureSeedProfileIfAbsent(prismaClient, { id, userId, email, fullName, avatarUrl, tenantId }) {
  const existing = await prismaClient.profile.findUnique({ where: { userId } });
  if (existing) {
    return { profile: existing, created: false };
  }
  const profile = await prismaClient.profile.create({
    data: { id, userId, email, fullName, avatarUrl, tenantId },
  });
  return { profile, created: true };
}

async function main(cliArgs = process.argv.slice(2), env = null, injectedPrisma = null) {
  const decision = evaluateCliDatabaseOperation({
    operation: "seed_default_accounts",
    scriptName: "server/scripts/seed.js",
    cliArgs,
    env,
    repoRoot: path.resolve(__dirname, "../.."),
  });

  logDecision(decision);
  if (!decision.allowed) {
    console.error(`\n[DB-SAFETY:${decision.code}] ${decision.reason}`);
    if (decision.requiredProcedure) {
      console.error(`Required procedure: ${decision.requiredProcedure}`);
    }
    process.exitCode = 1;
    return { executed: false, decision };
  }

  const prisma = injectedPrisma || new PrismaClient();
  const shouldDisconnect = !injectedPrisma;

  try {
    console.log("Seeding initial tenant and accounts (safe non-overwriting mode)...");

    let tenant = await prisma.tenant.findUnique({ where: { slug: "default" } });
    if (!tenant) {
      tenant = await prisma.tenant.create({
        data: {
          id: "tenant-default-001",
          name: "Master Enterprise ERP",
          slug: "default",
          logoUrl: "/logo.webp",
        },
      });
    } else {
      console.log(`ℹ Existing tenant 'default' preserved (${tenant.id}).`);
    }

    const initialPassword = process.env.SEED_INITIAL_PASSWORD || "admin123";
    const passwordHash = await bcrypt.hash(initialPassword, 10);

    // 1. Super Admin (with both super_admin and hr_admin access — NEVER overwrites existing password!)
    const { user: adminUser } = await ensureSeedUserPreservingPassword(prisma, {
      id: "user-admin-001",
      email: "admin@masterhrms.com",
      passwordHash,
    });

    await ensureSeedProfileIfAbsent(prisma, {
      id: "profile-admin-001",
      userId: adminUser.id,
      email: "admin@masterhrms.com",
      fullName: "Super Administrator",
      avatarUrl: "/favicon.webp",
      tenantId: tenant.id,
    });

    // Assign both super_admin and hr_admin roles if absent
    const adminRoles = ["super_admin", "hr_admin"];
    for (const role of adminRoles) {
      const existing = await prisma.userRole.findFirst({
        where: { userId: adminUser.id, role },
      });
      if (!existing) {
        await prisma.userRole.create({
          data: {
            id: `role-admin-${role}`,
            userId: adminUser.id,
            role,
            tenantId: tenant.id,
          },
        });
      }
    }

    // 2. HR Admin Account (NEVER overwrites existing password!)
    const { user: hrUser } = await ensureSeedUserPreservingPassword(prisma, {
      id: "user-hr-001",
      email: "hr@masterhrms.com",
      passwordHash,
    });

    await ensureSeedProfileIfAbsent(prisma, {
      id: "profile-hr-001",
      userId: hrUser.id,
      email: "hr@masterhrms.com",
      fullName: "Sarah Jenkins (HR Director)",
      avatarUrl: "/favicon.webp",
      tenantId: tenant.id,
    });

    const existingHrRole = await prisma.userRole.findFirst({
      where: { userId: hrUser.id, role: "hr_admin" },
    });
    if (!existingHrRole) {
      await prisma.userRole.create({
        data: {
          id: "role-hr-001",
          userId: hrUser.id,
          role: "hr_admin",
          tenantId: tenant.id,
        },
      });
    }

    // 3. Employee Account (NEVER overwrites existing password!)
    const { user: empUser } = await ensureSeedUserPreservingPassword(prisma, {
      id: "user-emp-001",
      email: "employee@masterhrms.com",
      passwordHash,
    });

    await ensureSeedProfileIfAbsent(prisma, {
      id: "profile-emp-001",
      userId: empUser.id,
      email: "employee@masterhrms.com",
      fullName: "Alex Morgan (Staff)",
      avatarUrl: "/favicon.webp",
      tenantId: tenant.id,
    });

    const existingEmpRole = await prisma.userRole.findFirst({
      where: { userId: empUser.id, role: "employee" },
    });
    if (!existingEmpRole) {
      await prisma.userRole.create({
        data: {
          id: "role-emp-001",
          userId: empUser.id,
          role: "employee",
          tenantId: tenant.id,
        },
      });
    }

    // Link employee table record safely without deleting or unlinking unrelated records
    const existingEmpRecord = await prisma.employee.findFirst({
      where: { tenantId: tenant.id, email: "employee@masterhrms.com" },
    });
    if (!existingEmpRecord) {
      await prisma.employee.create({
        data: {
          id: "emp-demo-001",
          tenantId: tenant.id,
          userId: empUser.id,
          employeeCode: "EMP-0001",
          firstName: "Alex",
          lastName: "Morgan",
          email: "employee@masterhrms.com",
          position: "Senior Full Stack Engineer",
          employmentType: "full_time",
          status: "active",
          salary: 85000,
          joinedAt: new Date("2024-01-15"),
        },
      });
    } else if (!existingEmpRecord.userId) {
      await prisma.employee.update({
        where: { id: existingEmpRecord.id },
        data: { userId: empUser.id },
      });
    }

    // M-P0-36: Keep urgent/statutory leave policy seeds consistent
    if (prisma.leavePolicy) {
      await prisma.leavePolicy.updateMany({
        where: { tenantId: tenant.id, code: { in: ["LPOL-BER-01", "LPOL-EME-01"] } },
        data: { noticeDays: 0 },
      });
      await prisma.leavePolicy.updateMany({
        where: { tenantId: tenant.id, code: "LPOL-MAT-01" },
        data: { noticeDays: 0, maxConsecutiveDays: 182 },
      });
    }

    console.log("✅ Seeding complete (existing user credentials were preserved).");
    return { executed: true, decision };
  } finally {
    if (shouldDisconnect) {
      await prisma.$disconnect();
    }
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

module.exports = {
  main,
  ensureSeedUserPreservingPassword,
  ensureSeedProfileIfAbsent,
};
