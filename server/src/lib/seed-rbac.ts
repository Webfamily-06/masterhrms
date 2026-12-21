import { rawPrisma as prisma } from "../prisma";
import { getAllPermissionDefinitions, ERP_MODULES } from "./erp-modules";

export async function seedRbac() {
  console.log("==> Starting RBAC Seeding...");

  // 1. Seed Permissions Catalog
  const permissionDefs = getAllPermissionDefinitions();
  console.log("==> Seeding " + permissionDefs.length + " permissions...");
  for (const def of permissionDefs) {
    await prisma.permission.upsert({
      where: { code: def.code },
      update: {
        name: def.name,
        module: def.module,
        resource: def.resource,
        action: def.action,
        description: def.description,
      },
      create: {
        code: def.code,
        name: def.name,
        module: def.module,
        resource: def.resource,
        action: def.action,
        description: def.description,
      },
    });
  }

interface DbPermission {
  id: string;
  code: string;
  module: string;
}

  // 2. Fetch all DB permissions
  const allDbPerms: DbPermission[] = await prisma.permission.findMany();
  const permMap = new Map<string, string>();
  for (const p of allDbPerms) {
    permMap.set(p.code, p.id);
  }

  // 3. Find Tenants
  const tenants = await prisma.tenant.findMany();
  if (tenants.length === 0) {
    console.log("No tenants found in DB.");
    return;
  }

  for (const tenant of tenants) {
    console.log("==> Configuring Tenant: " + tenant.name + " (" + tenant.id + ")");

    // 3a. Enable all 9 modules
    for (const mod of ERP_MODULES) {
      await prisma.tenantModule.upsert({
        where: {
          tenantId_moduleKey: {
            tenantId: tenant.id,
            moduleKey: mod.key,
          },
        },
        update: { isEnabled: true },
        create: {
          tenantId: tenant.id,
          moduleKey: mod.key,
          isEnabled: true,
        },
      });
    }

    async function setupRole(name: string, description: string, permCodes: string[], isSystem = false) {
      const role = await prisma.workspaceRole.upsert({
        where: {
          tenantId_name: {
            tenantId: tenant.id,
            name,
          },
        },
        update: {
          description,
          isActive: true,
        },
        create: {
          tenantId: tenant.id,
          name,
          description,
          isActive: true,
          isSystem,
        },
      });

      await prisma.rolePermission.deleteMany({
        where: { roleId: role.id },
      });

      const validPermIds: string[] = [];
      for (const code of permCodes) {
        const id = permMap.get(code);
        if (id) validPermIds.push(id);
      }

      if (validPermIds.length > 0) {
        await prisma.rolePermission.createMany({
          data: validPermIds.map((pId) => ({
            roleId: role.id,
            permissionId: pId,
          })),
        });
      }

      return role;
    }

    // 1. Workspace Admin -> All permissions
    const adminRole = await setupRole(
      "Workspace Admin",
      "Full administrative access to all workspace ERP modules, settings, users, and roles",
      allDbPerms.map((p: DbPermission) => p.code),
      true
    );

    // 2. HR Manager
    const hrProjectPerms = [
      "project.dashboard.view",
      "project.projects.view",
      "project.projects.create",
      "project.projects.edit",
      "project.tasks.view",
      "project.tasks.create",
      "project.tasks.edit",
      "project.discussions.view",
      "project.discussions.create",
      "project.members.view",
      "project.members.manage",
      "project.files.view",
      "project.files.create",
      "project.notifications.view",
      "project.notifications.manage",
    ];
    const hrPerms = Array.from(
      new Set([
        ...allDbPerms.filter((p: DbPermission) => p.module === "hrm").map((p: DbPermission) => p.code),
        "analytics.dashboard.view",
        "analytics.reports.view",
        ...hrProjectPerms,
      ])
    );
    const hrRole = await setupRole(
      "HR Manager",
      "Full access to Human Resources, Employees, Attendance, Leaves, Payroll and Project Oversight",
      hrPerms
    );

    // 3. Sales Manager (Section 24 specification)
    const salesPerms = [
      "inventory.dashboard.view",
      "crm.dashboard.view",
      "project.dashboard.view",
      "support.dashboard.view",
      "analytics.dashboard.view",
      "crm.leads.view",
      "crm.leads.create",
      "crm.leads.edit",
      "crm.leads.export",
      "crm.customers.view",
      "crm.customers.create",
      "crm.customers.edit",
      "crm.quotations.view",
      "crm.quotations.create",
      "crm.quotations.edit",
      "crm.quotations.approve",
      "crm.quotations.export",
      "crm.deals.view",
      "crm.deals.create",
      "crm.deals.edit",
      "inventory.products.view",
      "inventory.stock.view",
      "project.projects.view",
      "project.tasks.view",
      "project.tasks.create",
      "project.tasks.edit",
      "support.tickets.view",
      "support.tickets.create",
      "support.tickets.edit",
      "analytics.reports.view",
      "analytics.metrics.view",
    ];
    await setupRole(
      "Sales Manager",
      "Access to Sales CRM, Deals, Proposals, Inventory, Projects and Customer Support",
      salesPerms
    );

    // 4. Finance Manager
    const financePerms = allDbPerms.filter((p: DbPermission) => p.module === "finance").map((p: DbPermission) => p.code);
    financePerms.push("crm.quotations.approve", "analytics.dashboard.view", "procurement.purchase_orders.view");
    await setupRole(
      "Finance Manager",
      "Access to Invoicing, Expenses, Accounts, ledgers and payment approvals",
      financePerms
    );

    // 5. Inventory Manager
    const invPerms = allDbPerms.filter((p: DbPermission) => p.module === "inventory").map((p: DbPermission) => p.code);
    invPerms.push("pos.terminal.view", "procurement.purchase_orders.view", "analytics.dashboard.view");
    await setupRole(
      "Inventory Manager",
      "Access to Catalog, Warehouses, Stock Adjustments and Purchase tracking",
      invPerms
    );

    // 5b. Store Manager (DreamsPOS Retail Standard: Full store ops CRUD, read-only HRM, no finance delete / CoA create, no User/Settings admin)
    const storeManagerPerms = Array.from(
      new Set([
        ...allDbPerms.filter((p: DbPermission) => p.module === "pos").map((p: DbPermission) => p.code),
        ...allDbPerms
          .filter((p: DbPermission) => p.module === "inventory" && p.code !== "inventory.warehouses.manage")
          .map((p: DbPermission) => p.code),
        ...allDbPerms.filter((p: DbPermission) => p.module === "promotions").map((p: DbPermission) => p.code),
        ...allDbPerms.filter((p: DbPermission) => p.module === "procurement").map((p: DbPermission) => p.code),
        ...allDbPerms.filter((p: DbPermission) => p.module === "crm").map((p: DbPermission) => p.code),
        ...allDbPerms.filter((p: DbPermission) => p.module === "analytics").map((p: DbPermission) => p.code),
        // Finance: view/create/edit/export/approve — NO delete, NO finance.accounts.create/manage
        ...allDbPerms
          .filter(
            (p: DbPermission) =>
              p.module === "finance" &&
              !p.code.endsWith(".delete") &&
              p.code !== "finance.accounts.create" &&
              p.code !== "finance.accounts.manage"
          )
          .map((p: DbPermission) => p.code),
        // HRM: strictly read-only visibility across store staff, attendance, leave, shifts, payroll
        ...allDbPerms
          .filter((p: DbPermission) => p.module === "hrm" && p.code.endsWith(".view"))
          .map((p: DbPermission) => p.code),
        "hr:employees:read",
      ])
    );
    await setupRole(
      "Store Manager",
      "Store-scoped operational commander: full Inventory, POS, Sales, Promotions, Purchases & Reports CRUD; Finance without delete; Read-only HRM; no User/Settings admin",
      storeManagerPerms
    );

    // 5c. Cashier (DreamsPOS Front-Counter Till Standard: POS & Sales create/edit without delete/cancel, Promotions create/edit without Gift Card create/reveal, Read-only Inventory without costs, Read-only People)
    const cashierPerms = [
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
      // Sales docs & customer lookups (no delete)
      "crm.customers.view",
      "crm.quotations.view",
      "crm.quotations.create",
      "crm.quotations.edit",
      "finance.invoices.view",
      // Promotions (create/edit only, no delete, no gift_cards.create or reveal_code)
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
      // Inventory strictly read-only (NO inventory.costs.view!)
      "inventory.dashboard.view",
      "inventory.products.view",
      "inventory.stock.view",
      "inventory.batches.view",
      "inventory.stock_takes.view",
      "inventory.categories.view",
      "inventory.warehouses.view",
      // Supplier directory lookup only (no purchases CRUD)
      "procurement.vendors.view",
    ];
    await setupRole(
      "Cashier",
      "Single-store front-counter POS Cashier: till checkout, shifts, returns, quotations & customer payments (no delete/cancel); read-only inventory without cost visibility",
      cashierPerms
    );

    // 6. Employee
    const empPerms = [
      "hrm.dashboard.view",
      "hrm.attendance.view",
      "hrm.attendance.create",
      "hrm.leave.view",
      "hrm.leave.create",
      "project.dashboard.view",
      "project.projects.view",
      "project.tasks.view",
      "project.tasks.create",
      "project.tasks.edit",
      "project.discussions.view",
      "project.discussions.create",
      "project.members.view",
      "project.files.view",
      "project.files.create",
      "project.notifications.view",
      "project.notifications.manage",
      "support.tickets.view",
      "support.tickets.create",
    ];
    const employeeRole = await setupRole(
      "Employee",
      "Standard workspace employee with self-service attendance, leave submission, and assigned tasks",
      empPerms
    );

    // 3c. Assign roles to users
    const profiles = await prisma.profile.findMany({
      where: { tenantId: tenant.id },
      include: {
        user: {
          include: { roles: true },
        },
      },
    });

    for (const prof of profiles) {
      const isUserAdmin =
        prof.user.roles.some((r) =>
          (r.role as string) === "admin" ||
          (r.role as string) === "workspace_admin" ||
          (r.role as string) === "tenant_admin" ||
          (r.role as string) === "super_admin"
        ) ||
        Boolean(prof.fullName?.toLowerCase().includes("tenant administrator")) ||
        Boolean(prof.fullName?.toLowerCase().includes("tenant admin"));
      const isHrUser =
        !isUserAdmin &&
        prof.user.roles.some((r) => (r.role as string) === "hr_admin");

      const targetRoleId = isUserAdmin
        ? adminRole.id
        : isHrUser
        ? (hrRole ? hrRole.id : employeeRole.id)
        : employeeRole.id;

      const existingAssign = await prisma.userRoleAssignment.findUnique({
        where: {
          userId_tenantId: {
            userId: prof.userId,
            tenantId: tenant.id,
          },
        },
      });

      if (!existingAssign) {
        await prisma.userRoleAssignment.create({
          data: {
            userId: prof.userId,
            tenantId: tenant.id,
            roleId: targetRoleId,
          },
        });
        console.log("   Assigned role " + (isUserAdmin ? "Workspace Admin" : isHrUser ? "HR Manager" : "Employee") + " to user " + (prof.email || prof.userId));
      } else if (isUserAdmin && existingAssign.roleId !== adminRole.id) {
        await prisma.userRoleAssignment.update({
          where: { id: existingAssign.id },
          data: { roleId: adminRole.id },
        });
        console.log("   Updated role to Workspace Admin for user " + (prof.email || prof.userId));
      }
    }
  }

  console.log("==> RBAC Seeding Completed Successfully!");
}

if (require.main === module) {
  seedRbac()
    .catch((err) => {
      console.error("RBAC Seeding Failed:", err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
