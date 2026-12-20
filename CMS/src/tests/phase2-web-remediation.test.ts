import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatSystemAmount, DEFAULT_CURRENCY_SETTINGS } from "../lib/currency.ts";
import { ROUTES } from "../lib/routes.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cmsRoot = path.resolve(__dirname, "..");
const cmsBase = path.resolve(cmsRoot, "..");

test("ROUTES.public points to real existing App Router pages instead of 404 stubs", () => {
  assert.notEqual(ROUTES.public.acceptInvite, "/accept-invite");
  assert.notEqual(ROUTES.public.selectPortal, "/select-portal");
  assert.equal(ROUTES.public.acceptInvite, "/onboarding");
  assert.equal(ROUTES.public.selectPortal, "/login");
  assert.equal(fs.existsSync(path.join(cmsRoot, "app/(workspace)/onboarding")), true);
});

test("next.config.ts redirects /mail to /email", () => {
  const nextConfig = fs.readFileSync(path.join(cmsBase, "next.config.ts"), "utf8");
  assert.match(nextConfig, /source:\s*["']\/mail["'][\s\S]*?destination:\s*["']\/email["']/);
});

test("WorkspaceShell has zero dead /me/vernacular, /hr/payroll/gl-mapping, or dummy invoice search links", () => {
  const src = fs.readFileSync(path.join(cmsRoot, "components/layout/WorkspaceShell.tsx"), "utf8");
  assert.equal(src.includes("/me/vernacular"), false);
  assert.equal(src.includes("/hr/payroll/gl-mapping"), false);
  assert.equal(src.includes("/portal/invoices/INV-2026-001"), false);
  assert.equal(src.includes("/hr/payroll/accounting-sync"), true);
});

test("HR and ME widget decks guard against missing or partial widget payloads", () => {
  const hrDeck = fs.readFileSync(
    path.join(cmsRoot, "components/masterhrms-widgets/hr-widgets-deck.tsx"),
    "utf8"
  );
  const meDeck = fs.readFileSync(
    path.join(cmsRoot, "components/masterhrms-widgets/me-widgets-deck.tsx"),
    "utf8"
  );
  assert.equal(hrDeck.includes("data.whosOut.pages[0]"), false);
  assert.equal(hrDeck.includes("whosOut.pages?.[0]?.people?.length ?? 0"), true);
  assert.equal(meDeck.includes("data.myTrack.totalCount > 0"), false);
  assert.equal(meDeck.includes("(myTrack.totalCount ?? 0) > 0"), true);
});

test("P0 and P1 CMS API contracts match live backend routes", () => {
  const orgStruct = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/hr/organization/structure/page.tsx"),
    "utf8"
  );
  assert.equal(orgStruct.includes('"/hr/recruitment/jobs"'), false);
  assert.equal(orgStruct.includes("/hr/recruitment/job-postings"), true);

  const statReturns = fs.readFileSync(
    path.join(cmsRoot, "components/payroll/statutory-returns-workspace.tsx"),
    "utf8"
  );
  assert.equal(statReturns.includes("/payroll/statutory/ecr/generate"), false);
  assert.equal(statReturns.includes("/payroll/statutory/epf/generate"), true);
  assert.equal(statReturns.includes("/trrn"), false);
  assert.equal(statReturns.includes("/record-challan"), true);

  const aiModal = fs.readFileSync(
    path.join(cmsRoot, "components/ai-content-generator-modal.tsx"),
    "utf8"
  );
  assert.equal(aiModal.includes('"/ai/generate"'), false);
  assert.equal(aiModal.includes('"/ai/generate-content"'), true);

  const payslips = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/me/payroll/payslips/page.tsx"),
    "utf8"
  );
  assert.equal(payslips.includes("/api/v1/me/leave/balances"), false);
  assert.equal(payslips.includes("/api/v1/me/leave/balance"), true);

  const invCreator = fs.readFileSync(
    path.join(cmsRoot, "components/invoices/invoice-creator-view.tsx"),
    "utf8"
  );
  assert.equal(invCreator.includes('"/api/warehouses"'), false);
  assert.equal(invCreator.includes('"/products/warehouses"'), true);

  const shiftRules = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/hr/payroll/components/shift-rules/page.tsx"),
    "utf8"
  );
  assert.equal(shiftRules.includes('api.get("/departments")'), false);
  assert.equal(shiftRules.includes('"/hr/organization/departments"'), true);
});

test("ESS /me/* wrapper pages scope queries to self-scoped /me/* endpoints when under /me", () => {
  const contracts = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/hr/documents/contracts/page.tsx"),
    "utf8"
  );
  assert.equal(contracts.includes('isEmployeePortal ? "/me/documents/contracts"'), true);

  const acks = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/hr/documents/acknowledgements/page.tsx"),
    "utf8"
  );
  assert.equal(acks.includes('isEmployeePortal ? "/me/documents/acknowledgements"'), true);

  const shifts = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/hr/attendance/shifts/page.tsx"),
    "utf8"
  );
  assert.equal(shifts.includes('"/v1/me/attendance/shifts"'), true);

  const policies = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/hr/attendance/policies/page.tsx"),
    "utf8"
  );
  assert.equal(policies.includes('"/v1/me/attendance/policies"'), true);

  const programs = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/hr/training/programs/page.tsx"),
    "utf8"
  );
  assert.equal(programs.includes('isEmployeePortal ? "/me/training/programs"'), true);
});

test("DEFAULT_CURRENCY_SETTINGS and formatSystemAmount default to INR with Indian grouping", () => {
  assert.equal(DEFAULT_CURRENCY_SETTINGS.defaultCurrency, "INR");
  assert.equal(DEFAULT_CURRENCY_SETTINGS.currencySymbol, "₹");
  assert.equal(formatSystemAmount(125000, { showDecimals: false }), "₹ 1,25,000");
});

test("me/settings defaults to 12-hour AM/PM and en-IN locale without raw time inputs", () => {
  const settings = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/me/settings/page.tsx"),
    "utf8"
  );
  assert.equal(settings.includes('"user.time_format": "hh:mm A"'), true);
  assert.equal(settings.includes('"user.locale": "en-IN"'), true);
  assert.equal(settings.includes('type="time"'), false);
});
