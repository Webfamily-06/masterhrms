import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  FinanceExtensionError,
  FinanceExtensionsService,
  InMemoryFinanceExtensionsStore,
  InMemoryLedgerDataProvider,
  computeRunningLedgerSummary,
  validateBalancedJournalLines,
} from "../finance-extensions.service";

const TENANT_A = "tenant-fin-a";
const TENANT_B = "tenant-fin-b";

describe("FinanceExtensionsService — Plan 3.2 (Double Entry, Petty Cash Imprest, Asset Borrow & Rent)", () => {
  beforeEach(() => {
    FinanceExtensionsService.setStore(new InMemoryFinanceExtensionsStore());
    FinanceExtensionsService.setLedgerProvider(new InMemoryLedgerDataProvider());
  });

  afterEach(() => {
    FinanceExtensionsService.resetStore();
    FinanceExtensionsService.resetLedgerProvider();
  });

  // =========================================================================
  // 1. Double-Entry Validator & Running-Balance Ledger Summary
  // =========================================================================

  describe("Double-Entry Journal Validator (Decimal.js)", () => {
    it("accepts balanced entries including IEEE-754 float-drift edge cases (0.1 + 0.2 === 0.3)", () => {
      const result = validateBalancedJournalLines([
        { accountId: "acc-1010", debit: 0.1, credit: 0, description: "Petty cash split 1" },
        { accountId: "acc-1020", debit: 0.2, credit: 0, description: "Bank split 2" },
        { accountId: "acc-4010", debit: 0, credit: 0.3, description: "Revenue recognition" },
      ]);

      expect(result.balanced).toBe(true);
      expect(result.lineCount).toBe(3);
      expect(result.totalDebit).toBe(0.3);
      expect(result.totalCredit).toBe(0.3);
      expect(result.difference).toBe(0);
    });

    it("rejects unbalanced journal lines with HTTP 422 and exact Decimal variance", () => {
      let caught: unknown;
      try {
        validateBalancedJournalLines([
          { accountId: "acc-1020", debit: "1500.55", credit: 0 },
          { accountId: "acc-4010", debit: 0, credit: "1500.50" },
        ]);
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(FinanceExtensionError);
      const err = caught as FinanceExtensionError;
      expect(err.statusCode).toBe(422);
      expect(err.code).toBe("UNBALANCED_JOURNAL");
      expect(err.details?.variance).toBe(0.05);
    });

    it("rejects negative amounts, dual-sided lines, zero lines, and single-line journals", () => {
      expect(() =>
        validateBalancedJournalLines([
          { accountId: "acc-1020", debit: -50, credit: 0 },
          { accountId: "acc-4010", debit: 0, credit: -50 },
        ])
      ).toThrowError(FinanceExtensionError);

      expect(() =>
        validateBalancedJournalLines([
          { accountId: "acc-1020", debit: 100, credit: 50 },
          { accountId: "acc-4010", debit: 0, credit: 50 },
        ])
      ).toThrowError(FinanceExtensionError);

      expect(() =>
        validateBalancedJournalLines([
          { accountId: "acc-1020", debit: 0, credit: 0 },
          { accountId: "acc-4010", debit: 0, credit: 0 },
        ])
      ).toThrowError(FinanceExtensionError);

      expect(() =>
        validateBalancedJournalLines([{ accountId: "acc-1020", debit: 100, credit: 0 }])
      ).toThrowError(FinanceExtensionError);
    });
  });

  describe("Running-Balance Ledger Summary (Debit-Normal vs Credit-Normal)", () => {
    it("sorts chronologically and computes exact Decimal.js running balances for debit-normal Asset/Expense accounts", () => {
      const summary = computeRunningLedgerSummary(
        [
          {
            id: "l-3",
            entryDate: "2026-04-10",
            debit: "0.20",
            credit: 0,
            description: "Deposit 2",
            referenceType: "bank_reconcile",
          },
          {
            id: "l-1",
            entryDate: "2026-04-01",
            debit: "0.10",
            credit: 0,
            description: "Deposit 1",
            status: "posted",
          },
          {
            id: "l-2",
            entryDate: "2026-04-05",
            debit: 0,
            credit: "0.05",
            description: "Bank fee",
            reconciled: true,
          },
        ],
        { accountType: "asset", openingBalance: "100.00" }
      );

      expect(summary.normalSide).toBe("debit");
      expect(summary.openingBalance).toBe(100);
      expect(summary.rows.map((r) => r.id)).toEqual(["l-1", "l-2", "l-3"]);
      expect(summary.rows.map((r) => r.runningBalance)).toEqual([100.1, 100.05, 100.25]);
      expect(summary.totalDebit).toBe(0.3);
      expect(summary.totalCredit).toBe(0.05);
      expect(summary.closingBalance).toBe(100.25);
      expect(summary.reconciledCount).toBe(2);
      expect(summary.unreconciledCount).toBe(1);

      const expenseSummary = computeRunningLedgerSummary(
        [
          { id: "e-1", entryDate: "2026-04-02", debit: 250.75, credit: 0 },
          { id: "e-2", entryDate: "2026-04-03", debit: 0, credit: 50.25 },
        ],
        { accountType: "expense", openingBalance: 0 }
      );
      expect(expenseSummary.normalSide).toBe("debit");
      expect(expenseSummary.rows.map((r) => r.runningBalance)).toEqual([250.75, 200.5]);
      expect(expenseSummary.closingBalance).toBe(200.5);
    });

    it("computes credit-normal running balances for Liability, Equity, and Revenue accounts", () => {
      const liabilitySummary = computeRunningLedgerSummary(
        [
          { id: "ap-1", entryDate: "2026-04-01", debit: 0, credit: "1200.40", description: "Vendor bill" },
          { id: "ap-2", entryDate: "2026-04-05", debit: "400.15", credit: 0, description: "Partial payment" },
          { id: "ap-3", entryDate: "2026-04-12", debit: 0, credit: "99.75", description: "Late fee invoice" },
        ],
        { accountType: "liability", openingBalance: "500.00" }
      );

      expect(liabilitySummary.normalSide).toBe("credit");
      expect(liabilitySummary.rows.map((r) => r.runningBalance)).toEqual([1700.4, 1300.25, 1400]);
      expect(liabilitySummary.closingBalance).toBe(1400);

      const revenueSummary = computeRunningLedgerSummary(
        [
          { id: "rev-1", entryDate: "2026-04-01", debit: 0, credit: "3500.00" },
          { id: "rev-2", entryDate: "2026-04-04", debit: "250.50", credit: 0, description: "Credit note" },
        ],
        { accountType: "revenue" }
      );
      expect(revenueSummary.normalSide).toBe("credit");
      expect(revenueSummary.rows.map((r) => r.runningBalance)).toEqual([3500, 3249.5]);
      expect(revenueSummary.closingBalance).toBe(3249.5);
    });

    it("carries forward opening balances across startDate and enforces strict tenant isolation in getTenantLedgerSummary", async () => {
      const provider = new InMemoryLedgerDataProvider(
        [
          {
            tenantId: TENANT_A,
            id: "coa-bank-a",
            accountCode: "1020",
            accountName: "Operating Bank",
            accountType: "asset",
            currentBalance: 1350.25,
          },
          {
            tenantId: TENANT_B,
            id: "coa-bank-b",
            accountCode: "1020",
            accountName: "Tenant B Bank",
            accountType: "asset",
            currentBalance: 9999,
          },
        ],
        [
          {
            tenantId: TENANT_A,
            id: "ji-prior",
            journalEntryId: "je-1",
            entryNumber: "JE-0001",
            entryDate: "2026-03-20",
            accountId: "coa-bank-a",
            accountCode: "1020",
            accountName: "Operating Bank",
            accountType: "asset",
            description: "Prior deposit",
            status: "posted",
            debit: "1000.00",
            credit: "0.00",
          },
          {
            tenantId: TENANT_A,
            id: "ji-apr-1",
            journalEntryId: "je-2",
            entryNumber: "JE-0002",
            entryDate: "2026-04-03",
            accountId: "coa-bank-a",
            accountCode: "1020",
            accountName: "Operating Bank",
            accountType: "asset",
            description: "Customer receipt",
            status: "reconciled",
            debit: "500.50",
            credit: "0.00",
          },
          {
            tenantId: TENANT_A,
            id: "ji-apr-2",
            journalEntryId: "je-3",
            entryNumber: "JE-0003",
            entryDate: "2026-04-15",
            accountId: "coa-bank-a",
            accountCode: "1020",
            accountName: "Operating Bank",
            accountType: "asset",
            description: "Office supplies",
            status: "posted",
            debit: "0.00",
            credit: "150.25",
          },
          {
            tenantId: TENANT_B,
            id: "ji-other-tenant",
            journalEntryId: "je-b1",
            entryNumber: "JE-B1",
            entryDate: "2026-04-04",
            accountId: "coa-bank-b",
            accountCode: "1020",
            accountName: "Tenant B Bank",
            accountType: "asset",
            description: "Tenant B secret receipt",
            status: "posted",
            debit: "9999.00",
            credit: "0.00",
          },
        ]
      );
      FinanceExtensionsService.setLedgerProvider(provider);

      const summary = await FinanceExtensionsService.getTenantLedgerSummary(TENANT_A, {
        accountId: "1020",
        startDate: "2026-04-01",
        endDate: "2026-04-30",
      });

      expect(summary.account?.id).toBe("coa-bank-a");
      expect(summary.openingBalance).toBe(1000);
      expect(summary.rows).toHaveLength(2);
      expect(summary.rows[0].runningBalance).toBe(1500.5);
      expect(summary.rows[0].reconciled).toBe(true);
      expect(summary.rows[1].runningBalance).toBe(1350.25);
      expect(summary.closingBalance).toBe(1350.25);

      await expect(
        FinanceExtensionsService.getTenantLedgerSummary(TENANT_A, { accountId: "coa-bank-b" })
      ).rejects.toMatchObject({ statusCode: 404, code: "ACCOUNT_NOT_FOUND" });
    });
  });

  // =========================================================================
  // 2. Petty Cash Imprest Fund
  // =========================================================================

  describe("Petty Cash Imprest Fund", () => {
    it("tracks float balance, blocks overdrafts with HTTP 422, flags needsReplenishment, and tops up cleanly to imprestLimit", async () => {
      const fund = await FinanceExtensionsService.createPettyCashFund(
        TENANT_A,
        {
          name: "HQ Front Desk Imprest",
          custodianEmployeeId: "emp-101",
          custodianName: "Ananya Verma",
          imprestLimit: 1000,
          replenishmentThreshold: 250,
          currency: "USD",
        },
        "user-admin"
      );

      expect(fund.currentBalance).toBe(1000);
      expect(fund.needsReplenishment).toBe(false);

      // Spend 600.10 -> remaining 399.90 (> 250 threshold)
      const v1 = await FinanceExtensionsService.recordPettyCashVoucher(
        TENANT_A,
        fund.id,
        {
          amount: "600.10",
          category: "Office Supplies",
          description: "Printer paper & toner",
          receiptRef: "RCPT-2026-001",
        },
        "user-admin"
      );
      expect(v1.remainingBalance).toBe(399.9);
      expect(v1.needsReplenishment).toBe(false);
      expect(v1.voucher.voucherNumber).toBe("PCV-0001");

      // Spend 199.90 -> remaining 200.00 (<= 250 threshold -> needsReplenishment: true)
      const v2 = await FinanceExtensionsService.recordPettyCashVoucher(
        TENANT_A,
        fund.id,
        {
          amount: "199.90",
          category: "Courier",
          description: "Express legal courier",
        },
        "user-admin"
      );
      expect(v2.remainingBalance).toBe(200);
      expect(v2.needsReplenishment).toBe(true);
      expect(v2.fund.recommendedReplenishmentAmount).toBe(800);

      // Attempt overdraft (200.01 > 200.00) -> MUST reject with HTTP 422
      let overdraftErr: unknown;
      try {
        await FinanceExtensionsService.recordPettyCashVoucher(TENANT_A, fund.id, {
          amount: "200.01",
          category: "Catering",
          description: "Team lunch",
        });
      } catch (err) {
        overdraftErr = err;
      }
      expect(overdraftErr).toBeInstanceOf(FinanceExtensionError);
      expect((overdraftErr as FinanceExtensionError).statusCode).toBe(422);
      expect((overdraftErr as FinanceExtensionError).code).toBe("PETTY_CASH_OVERDRAFT");

      // Balance must remain unchanged at 200.00 after blocked overdraft
      const fundsBeforeTopUp = await FinanceExtensionsService.listPettyCashFunds(TENANT_A);
      expect(fundsBeforeTopUp[0].currentBalance).toBe(200);

      // Reject over-replenishment exceeding imprest limit
      await expect(
        FinanceExtensionsService.replenishPettyCashFund(TENANT_A, fund.id, {
          amount: 850,
          reference: "BANK-TRF-OVER",
        })
      ).rejects.toMatchObject({ statusCode: 422, code: "EXCEEDS_IMPREST_LIMIT" });

      // Auto-replenish (omitting amount) cleanly tops up exact gap (800) back to imprestLimit (1000)
      const replenished = await FinanceExtensionsService.replenishPettyCashFund(
        TENANT_A,
        fund.id,
        {
          reference: "BANK-TRF-2026-04",
          notes: "Monthly imprest top-up",
        },
        "user-treasury"
      );
      expect(replenished.replenishedAmount).toBe(800);
      expect(replenished.newBalance).toBe(1000);
      expect(replenished.fund.needsReplenishment).toBe(false);
      expect(replenished.fund.recommendedReplenishmentAmount).toBe(0);

      // Tenant isolation: Tenant B cannot access Tenant A's fund
      expect(await FinanceExtensionsService.listPettyCashFunds(TENANT_B)).toHaveLength(0);
      await expect(
        FinanceExtensionsService.recordPettyCashVoucher(TENANT_B, fund.id, {
          amount: 10,
          category: "Misc",
          description: "Cross-tenant probe",
        })
      ).rejects.toMatchObject({ statusCode: 404, code: "PETTY_CASH_FUND_NOT_FOUND" });
    });
  });

  // =========================================================================
  // 3. Asset Borrow & Rent
  // =========================================================================

  describe("Asset Borrow & Rent", () => {
    it("prevents double-checkout of an active asset with HTTP 409 and allows re-checkout after return", async () => {
      const rental = await FinanceExtensionsService.checkoutAsset(
        TENANT_A,
        {
          assetId: "AST-CAM-001",
          assetName: "Sony FX6 Cinema Camera",
          borrowerType: "employee",
          borrowerId: "emp-201",
          borrowerName: "Rohan Mehta",
          dueDate: "2026-05-10",
          dailyRate: 45,
          depositAmount: 200,
        },
        "user-ops"
      );

      expect(rental.status).toBe("checked_out");

      // Double-booking attempt MUST fail with HTTP 409
      let conflictErr: unknown;
      try {
        await FinanceExtensionsService.checkoutAsset(TENANT_A, {
          assetId: "AST-CAM-001",
          assetName: "Sony FX6 Cinema Camera",
          borrowerType: "customer",
          borrowerId: "cust-909",
          borrowerName: "Acme Production House",
          dueDate: "2026-05-12",
          dailyRate: 60,
          depositAmount: 300,
        });
      } catch (err) {
        conflictErr = err;
      }

      expect(conflictErr).toBeInstanceOf(FinanceExtensionError);
      expect((conflictErr as FinanceExtensionError).statusCode).toBe(409);
      expect((conflictErr as FinanceExtensionError).code).toBe("ASSET_ALREADY_CHECKED_OUT");

      // Different tenant can independently check out same assetId string
      const tenantBRental = await FinanceExtensionsService.checkoutAsset(TENANT_B, {
        assetId: "AST-CAM-001",
        assetName: "Sony FX6 Cinema Camera",
        borrowerType: "employee",
        borrowerId: "emp-b1",
        borrowerName: "Tenant B Staff",
        dueDate: "2026-05-12",
      });
      expect(tenantBRental.status).toBe("checked_out");

      // Return Tenant A's asset on time in good condition
      const returned = await FinanceExtensionsService.returnAsset(TENANT_A, rental.id, {
        returnedAt: "2026-05-10",
        condition: "good",
      });
      expect(returned.status).toBe("returned");
      expect(returned.overdueDays).toBe(0);
      expect(returned.overdueFee).toBe(0);
      expect(returned.depositRefund).toBe(200);
      expect(returned.balanceDue).toBe(0);

      // Returning the same rental twice fails with HTTP 409
      await expect(
        FinanceExtensionsService.returnAsset(TENANT_A, rental.id, {
          returnedAt: "2026-05-11",
          condition: "good",
        })
      ).rejects.toMatchObject({ statusCode: 409, code: "ASSET_ALREADY_RETURNED" });

      // Now re-checkout succeeds cleanly
      const nextRental = await FinanceExtensionsService.checkoutAsset(TENANT_A, {
        assetId: "AST-CAM-001",
        assetName: "Sony FX6 Cinema Camera",
        borrowerType: "customer",
        borrowerId: "cust-909",
        borrowerName: "Acme Production House",
        dueDate: "2026-05-20",
        dailyRate: 60,
        depositAmount: 300,
      });
      expect(nextRental.status).toBe("checked_out");
      expect(nextRental.id).not.toBe(rental.id);
    });

    it("calculates exact Decimal.js overdue late fees, damage fees, net deposit refund, and balance due", async () => {
      // Case 1: Deposit covers overdue fee + damage fee with exact decimal refund
      const rental1 = await FinanceExtensionsService.checkoutAsset(TENANT_A, {
        assetId: "AST-PROJ-01",
        assetName: "4K Laser Projector",
        borrowerType: "customer",
        borrowerId: "cust-100",
        borrowerName: "Summit Events LLC",
        checkedOutAt: "2026-05-01",
        dueDate: "2026-05-05",
        dailyRate: "25.35",
        depositAmount: "150.00",
      });

      const returned1 = await FinanceExtensionsService.returnAsset(TENANT_A, rental1.id, {
        returnedAt: "2026-05-08", // 3 days overdue -> 3 * 25.35 = 76.05
        condition: "damaged",
        damageFee: "14.20", // totalCharges = 90.25 -> depositRefund = 59.75
        notes: "Scratched lens cap",
      });

      expect(returned1.overdueDays).toBe(3);
      expect(returned1.overdueFee).toBe(76.05);
      expect(returned1.lateFee).toBe(76.05);
      expect(returned1.damageFee).toBe(14.2);
      expect(returned1.totalCharges).toBe(90.25);
      expect(returned1.depositRefund).toBe(59.75);
      expect(returned1.balanceDue).toBe(0);

      // Case 2: Float-drift edge case (0.1 * 3 + 0.2 from 1.0 deposit === 0.5 exact)
      const rentalFloat = await FinanceExtensionsService.checkoutAsset(TENANT_A, {
        assetId: "AST-MIC-01",
        assetName: "Lapel Mic Kit",
        borrowerType: "employee",
        borrowerId: "emp-55",
        borrowerName: "Priya Nair",
        dueDate: "2026-06-01",
        dailyRate: 0.1,
        depositAmount: 1.0,
      });
      const returnedFloat = await FinanceExtensionsService.returnAsset(TENANT_A, rentalFloat.id, {
        returnedAt: "2026-06-04", // 3 days * 0.1 = 0.3
        condition: "damaged",
        damageFee: 0.2, // total 0.5 -> refund 0.5
      });
      expect(returnedFloat.overdueFee).toBe(0.3);
      expect(returnedFloat.totalCharges).toBe(0.5);
      expect(returnedFloat.depositRefund).toBe(0.5);
      expect(returnedFloat.balanceDue).toBe(0);

      // Case 3: Total charges exceed deposit -> depositRefund is 0 and balanceDue captures exact shortfall
      const rental2 = await FinanceExtensionsService.checkoutAsset(TENANT_A, {
        assetId: "AST-DRONE-09",
        assetName: "DJI Inspire 3",
        borrowerType: "customer",
        borrowerId: "cust-202",
        borrowerName: "Skyline Media",
        dueDate: "2026-06-10",
        dailyRate: 40,
        depositAmount: 100,
      });

      const returned2 = await FinanceExtensionsService.returnAsset(TENANT_A, rental2.id, {
        returnedAt: "2026-06-15", // 5 days * 40 = 200
        condition: "lost",
        damageFee: 50, // totalCharges = 250 -> refund = 0, balanceDue = 150
      });

      expect(returned2.overdueDays).toBe(5);
      expect(returned2.overdueFee).toBe(200);
      expect(returned2.damageFee).toBe(50);
      expect(returned2.totalCharges).toBe(250);
      expect(returned2.depositRefund).toBe(0);
      expect(returned2.balanceDue).toBe(150);
    });
  });
});
