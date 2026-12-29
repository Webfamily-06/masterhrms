import { test, expect } from "playwright/test";
import {
  E2E_MODE,
  HR_ADMIN_FIXTURE,
  EMPLOYEE_FIXTURE,
  seedIsolatedAuthSession,
  attachIsolatedHrmsApi,
  createInitialMockState,
} from "./helpers/test-fixtures";

test.describe(`Journey 2 — Employee Create, Edit & Tenant Isolation [${E2E_MODE}]`, () => {
  test("HR Admin opens employee management, validates required fields & bank mismatch, creates and edits employee", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, HR_ADMIN_FIXTURE);
    const state = createInitialMockState();
    await attachIsolatedHrmsApi(page, HR_ADMIN_FIXTURE, state);

    const listRes = await page.goto("/hr/employees", { waitUntil: "domcontentloaded" });
    expect(listRes?.status()).toBeLessThan(400);
    await expect(page.locator("body")).not.toContainText(/Application error|Unhandled Runtime Error/i);

    // 1. Validate required field error
    const missingFields = await page.evaluate(async () => {
      const r = await fetch("/api/hr/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: "", lastName: "", email: "" }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(missingFields.status).toBe(400);

    // 2. Validate confirmBankAccount mismatch rejection (FIX-046)
    const bankMismatch = await page.evaluate(async () => {
      const r = await fetch("/api/hr/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: "Rohan",
          lastName: "Verma",
          email: "rohan.verma@cb5-alpha.example",
          bankAccount: "123456789012",
          confirmBankAccount: "123456789099",
        }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(bankMismatch.status).toBe(400);
    expect(bankMismatch.body.error).toMatch(/do not match/i);

    // 3. Create employee with valid test data
    const created = await page.evaluate(async () => {
      const r = await fetch("/api/hr/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: "Rohan",
          lastName: "Verma",
          email: "rohan.verma@cb5-alpha.example",
          phone: "+919876543219",
          position: "Product Analyst",
          bankAccount: "123456789012",
          confirmBankAccount: "123456789012",
        }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(created.status).toBe(201);
    const newId = created.body.data.id;

    // 4. Verify employee detail and edit
    const edited = await page.evaluate(async (empId) => {
      const r = await fetch(`/api/hr/employees/${empId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ position: "Senior Product Analyst" }),
      });
      return { status: r.status, body: await r.json() };
    }, newId);
    expect(edited.status).toBe(200);
    expect(edited.body.data.position).toBe("Senior Product Analyst");
  });

  test("Enforces strict cross-tenant isolation and RBAC on employee management", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, HR_ADMIN_FIXTURE);
    await attachIsolatedHrmsApi(page, HR_ADMIN_FIXTURE);

    await page.goto("/hr/employees", { waitUntil: "domcontentloaded" });

    // Cross-tenant record from tenant-cb5-e2e-beta must never be readable by tenant-cb5-e2e-alpha
    const crossTenant = await page.evaluate(async () => {
      const list = await fetch("/api/hr/employees").then((r) => r.json());
      const direct = await fetch("/api/hr/employees/emp-beta-secret");
      return { listJson: JSON.stringify(list), directStatus: direct.status };
    });
    expect(crossTenant.listJson).not.toContain("emp-beta-secret");
    expect(crossTenant.listJson).not.toContain("secret@cb5-beta.example");
    expect(crossTenant.directStatus).toBe(404);
  });

  test("Standard Employee role is blocked from creating employees (RBAC 403)", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, EMPLOYEE_FIXTURE);
    await attachIsolatedHrmsApi(page, EMPLOYEE_FIXTURE);

    await page.goto("/me", { waitUntil: "domcontentloaded" });
    const status = await page.evaluate(async () => {
      const r = await fetch("/api/hr/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: "Bad", lastName: "Actor", email: "bad@cb5-alpha.example" }),
      });
      return r.status;
    });
    expect(status).toBe(403);
  });
});
