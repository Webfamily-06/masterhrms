#!/usr/bin/env node
/**
 * MasterHRMS — Phase 18.3 Isolated QA Fixture Cleanup Script
 *
 * Safely removes ONLY QA-created Phase 14/15 tenants (`qa-org-a`, `qa-org-b`),
 * QA users (`qa-*@qaorga.local`, `qa-*@qaorgb.local`, `qa-superadmin@masterhrms.local`),
 * and their scoped roles, role assignments, permission overrides, add-on records,
 * and device sessions without touching any real customer or platform records.
 *
 * Usage:
 *   node scripts/cleanup_qa_fixtures.cjs             # Dry-run preview (default, read-only)
 *   node scripts/cleanup_qa_fixtures.cjs --confirm   # Executes scoped deletion inside a transaction
 */

const path = require("path");
const { PrismaClient } = require(path.resolve(__dirname, "../node_modules/@prisma/client"));
const dotenv = require(path.resolve(__dirname, "../server/node_modules/dotenv"));

dotenv.config({ path: path.resolve(__dirname, "../server/.env") });

const QA_TENANT_SLUGS = ["qa-org-a", "qa-org-b"];
const QA_EXACT_EMAILS = [
  "qa-superadmin@masterhrms.local",
  "qa-owner@qaorga.local",
  "qa-wsadmin@qaorga.local",
  "qa-hradmin@qaorga.local",
  "qa-hrmanager@qaorga.local",
  "qa-deptmgr@qaorga.local",
  "qa-employee@qaorga.local",
  "qa-customer@qaorga.local",
  "qa-vendor@qaorga.local",
  "qa-orgb-owner@qaorgb.local",
];

async function main() {
  const isExecute = process.argv.includes("--confirm");
  const prisma = new PrismaClient();

  try {
    const qaTenants = await prisma.tenant.findMany({
      where: { slug: { in: QA_TENANT_SLUGS } },
      select: { id: true, slug: true, name: true },
    });
    const qaTenantIds = qaTenants.map((t) => t.id);

    const qaUsers = await prisma.user.findMany({
      where: {
        OR: [
          { email: { in: QA_EXACT_EMAILS } },
          {
            AND: [
              { email: { startsWith: "qa-" } },
              {
                OR: [
                  { email: { endsWith: "@qaorga.local" } },
                  { email: { endsWith: "@qaorgb.local" } },
                ],
              },
            ],
          },
        ],
      },
      select: { id: true, email: true },
    });
    const qaUserIds = qaUsers.map((u) => u.id);

    const [roles, assignments, overrides, sessions, addons, employees, customers, suppliers] =
      await Promise.all([
        prisma.workspaceRole.count({ where: { tenantId: { in: qaTenantIds } } }),
        prisma.userRoleAssignment.count({
          where: { OR: [{ tenantId: { in: qaTenantIds } }, { userId: { in: qaUserIds } }] },
        }),
        prisma.userPermissionOverride.count({
          where: { OR: [{ tenantId: { in: qaTenantIds } }, { userId: { in: qaUserIds } }] },
        }),
        prisma.deviceSession.count({
          where: { OR: [{ tenantId: { in: qaTenantIds } }, { userId: { in: qaUserIds } }] },
        }),
        prisma.tenantAddon.count({ where: { tenantId: { in: qaTenantIds } } }),
        prisma.employee.count({ where: { tenantId: { in: qaTenantIds } } }),
        prisma.customer.count({ where: { tenantId: { in: qaTenantIds } } }),
        prisma.supplier.count({ where: { tenantId: { in: qaTenantIds } } }),
      ]);

    const summary = {
      mode: isExecute ? "EXECUTE" : "DRY_RUN",
      targetTenants: qaTenants,
      targetUsers: qaUsers,
      counts: { roles, assignments, overrides, sessions, addons, employees, customers, suppliers },
    };

    if (!isExecute) {
      console.log(JSON.stringify(summary, null, 2));
      console.log("Dry-run complete. Re-run with --confirm to remove ONLY these QA records.");
      return;
    }

    await prisma.$transaction(async (tx) => {
      if (qaTenantIds.length > 0 || qaUserIds.length > 0) {
        await tx.userPermissionOverride.deleteMany({
          where: { OR: [{ tenantId: { in: qaTenantIds } }, { userId: { in: qaUserIds } }] },
        });
        await tx.userRoleAssignment.deleteMany({
          where: { OR: [{ tenantId: { in: qaTenantIds } }, { userId: { in: qaUserIds } }] },
        });
        await tx.deviceSession.deleteMany({
          where: { OR: [{ tenantId: { in: qaTenantIds } }, { userId: { in: qaUserIds } }] },
        });
      }
      if (qaUserIds.length > 0) {
        await tx.userRole.deleteMany({ where: { userId: { in: qaUserIds } } });
        await tx.profile.deleteMany({ where: { userId: { in: qaUserIds } } });
      }
      if (qaTenantIds.length > 0) {
        await tx.customer.deleteMany({ where: { tenantId: { in: qaTenantIds } } });
        await tx.supplier.deleteMany({ where: { tenantId: { in: qaTenantIds } } });
        await tx.employee.deleteMany({ where: { tenantId: { in: qaTenantIds } } });
        await tx.tenantAddon.deleteMany({ where: { tenantId: { in: qaTenantIds } } });
        await tx.tenantModule.deleteMany({ where: { tenantId: { in: qaTenantIds } } });
        await tx.workspaceRole.deleteMany({ where: { tenantId: { in: qaTenantIds } } });
        await tx.tenantSubscription.deleteMany({ where: { tenantId: { in: qaTenantIds } } });
        await tx.tenant.deleteMany({ where: { id: { in: qaTenantIds } } });
      }
      if (qaUserIds.length > 0) {
        await tx.user.deleteMany({ where: { id: { in: qaUserIds } } });
      }
    });

    console.log(JSON.stringify({ ...summary, status: "CLEANED" }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("[QA Cleanup Error]:", err);
  process.exit(1);
});
