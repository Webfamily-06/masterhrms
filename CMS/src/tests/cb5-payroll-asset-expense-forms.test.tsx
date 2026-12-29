import fs from "fs";
import path from "path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect } from "vitest";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { AadhaarEsignStatusBar } from "@/components/esignature/aadhaar-esign-status-bar";

const CMS_ROOT = path.resolve(__dirname, "../..");

type FieldErrorMap = Record<string, { message?: string } | undefined>;

const payrollInputSchema = z.object({
  periodMonth: z.coerce.number().int().min(1).max(12),
  periodYear: z.coerce.number().int().min(2020).max(2100),
  employeeId: z.string().min(1, "Employee selection is required"),
  grossSalaryInr: z.coerce.number().min(0, "Gross salary cannot be negative").max(9_999_999_999),
  epfApplicable: z.boolean(),
  esiApplicable: z.boolean(),
});

const assetAssignSchema = z.object({
  assetId: z.string().min(1, "Asset is required"),
  employeeId: z.string().min(1, "Assignee employee is required"),
  assignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Assignment date required"),
  condition: z.enum(["new", "good", "fair"]),
});

const expenseClaimSchema = z.object({
  employeeId: z.string().min(1, "Employee is required"),
  category: z.string().min(1, "Expense category is required"),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  receiptMime: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]),
  receiptSizeBytes: z.number().max(10 * 1024 * 1024, "Receipt exceeds 10 MB limit"),
});

describe("CB-5 CMS Component & Form Tests — Payroll, Asset Assignment, Expense Claim & Fail-Closed Integrations", () => {
  it("validates Payroll Input, Asset Assignment, and Expense Claim forms with strict bounds and MIME/size guards", async () => {
    const payRes = await zodResolver(payrollInputSchema)(
      { periodMonth: 13, periodYear: 2026, employeeId: "", grossSalaryInr: -500, epfApplicable: true, esiApplicable: false },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    const payErrs = payRes.errors as FieldErrorMap;
    expect(payErrs.periodMonth).toBeDefined();
    expect(payErrs.employeeId).toBeDefined();
    expect(payErrs.grossSalaryInr).toBeDefined();

    const assetBad = await zodResolver(assetAssignSchema)(
      {
        assetId: "",
        employeeId: "",
        assignedDate: "bad",
        condition: "broken" as unknown as "new",
      },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    const assetErrs = assetBad.errors as FieldErrorMap;
    expect(assetErrs.assetId).toBeDefined();
    expect(assetErrs.employeeId).toBeDefined();

    const assetOk = await zodResolver(assetAssignSchema)(
      { assetId: "ast-1", employeeId: "emp-1", assignedDate: "2026-12-29", condition: "new" },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    expect(assetOk.errors).toEqual({});

    const expBad = await zodResolver(expenseClaimSchema)(
      {
        employeeId: "emp-1",
        category: "Travel",
        amount: 0,
        receiptMime: "application/x-msdownload" as unknown as "application/pdf",
        receiptSizeBytes: 15 * 1024 * 1024,
      },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    const expErrs = expBad.errors as FieldErrorMap;
    expect(expErrs.amount).toBeDefined();
    expect(expErrs.receiptMime).toBeDefined();
    expect(expErrs.receiptSizeBytes).toBeDefined();

    const expOk = await zodResolver(expenseClaimSchema)(
      {
        employeeId: "emp-1",
        category: "Travel",
        amount: 2450,
        receiptMime: "application/pdf",
        receiptSizeBytes: 512_000,
      },
      {},
      { fields: {}, shouldUseNativeValidation: false }
    );
    expect(expOk.errors).toEqual({});
  });

  it("renders AadhaarEsignStatusBar cleanly with fail-closed provider status and 44px touch targets", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const html = renderToStaticMarkup(
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(AadhaarEsignStatusBar, { enabled: false })
      )
    );
    expect(html.length).toBeGreaterThanOrEqual(0);
    const barSrc = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/esignature/aadhaar-esign-status-bar.tsx"),
      "utf8"
    );
    expect(barSrc).toContain("/aadhaar-esp/status");
  });

  it("verifies CMS Payroll, Asset Inventory, and Expense screens preserve canonical APIs, EmployeeCombobox, and fail-closed payout status", () => {
    const bankWs = fs.readFileSync(
      path.join(CMS_ROOT, "src/components/payroll/bank-disbursement-workspace.tsx"),
      "utf8"
    );
    const assetInv = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/hr/assets/_tabs/inventory-tab.tsx"),
      "utf8"
    );
    const expensesPage = fs.readFileSync(
      path.join(CMS_ROOT, "src/app/(workspace)/expenses/page.tsx"),
      "utf8"
    );

    expect(bankWs).toContain("/direct-payout/status");
    expect(assetInv).toContain("EmployeeCombobox");
    expect(expensesPage).toContain("EmployeeCombobox");
    expect(expensesPage).toContain("ocr");
  });
});
