import { test, expect } from "playwright/test";
import {
  E2E_MODE,
  HR_ADMIN_FIXTURE,
  EMPLOYEE_FIXTURE,
  seedIsolatedAuthSession,
  attachIsolatedHrmsApi,
  createInitialMockState,
} from "./helpers/test-fixtures";

test.describe(`Journey 4 — Payroll Run & Fail-Closed Disbursement [${E2E_MODE}]`, () => {
  test("Payroll Admin previews run calculation, validates period inputs, approves run, and verifies direct bank payout fails closed (503)", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, HR_ADMIN_FIXTURE);
    const state = createInitialMockState();
    await attachIsolatedHrmsApi(page, HR_ADMIN_FIXTURE, state);

    const payrollRes = await page.goto("/hr/payroll", { waitUntil: "domcontentloaded" });
    expect(payrollRes?.status()).toBeLessThan(400);
    await expect(page.locator("body")).not.toContainText(/Application error|Unhandled Runtime Error/i);

    // 1. Reject missing period inputs
    const missingPeriod = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/payroll/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      return r.status;
    });
    expect(missingPeriod).toBe(400);

    // 2. Create & preview isolated test payroll cycle
    const created = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/payroll/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodMonth: 12, periodYear: 2026 }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(created.status).toBe(201);
    expect(created.body.data.totalGross).toBe(100000);
    expect(created.body.data.totalNet).toBe(85800);

    // 3. Approve isolated test run
    const approved = await page.evaluate(async (runId) => {
      const r = await fetch(`/api/v1/hr/payroll/runs/${runId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remarks: "Verified in isolated CB-5 E2E run" }),
      });
      return { status: r.status, body: await r.json() };
    }, created.body.data.id);
    expect(approved.status).toBe(200);
    expect(approved.body.data.approvalStatus).toBe("approved");

    // 4. Direct bank payout MUST fail closed (503) — NEVER initiate real bank transfer
    const bankFailClosed = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/payroll/bank-disbursement/direct-payout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "e2e-test-key-1" },
        body: JSON.stringify({ batchId: "batch-test-1" }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(bankFailClosed.status).toBe(503);
    expect(bankFailClosed.body.code).toBe("DIRECT_BANK_PAYOUT_NOT_CONFIGURED");
  });

  test("Standard Employee is blocked from accessing HR payroll runs (403)", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, EMPLOYEE_FIXTURE);
    await attachIsolatedHrmsApi(page, EMPLOYEE_FIXTURE);

    await page.goto("/me/payroll/payslips", { waitUntil: "domcontentloaded" });
    const status = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/payroll/runs");
      return r.status;
    });
    expect(status).toBe(403);
  });
});
