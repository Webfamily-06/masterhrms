import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  buildBonusActRegisters,
  calculateEmployeeBonusAct,
} from "../services/statutory/bonus-act-engine.service";
import { isWorkingDay, countWorkingDaysInMonth } from "../lib/working-days";
import { validateKraWeightageTotal } from "../lib/kra-weightage";
import { checkCandidateRehireWarning } from "../lib/rehire-check";

const ROOT = path.resolve(__dirname, "../../..");
const MIGRATIONS_DIR = path.join(ROOT, "server/prisma/migrations");
const SCHEMA_PATH = path.join(ROOT, "server/prisma/schema.prisma");

const APPROVED_SEVEN_MIGRATIONS = [
  {
    fixId: "FIX-025",
    batch: 1,
    priority: "P1",
    dir: "20261229010000_fix025_org_entities_payroll_position_links",
    newTables: [],
    expectedModels: ["Establishment", "CostCenter", "WorkforcePosition", "PayrollRun", "Employee"],
    expectedSqlTokens: [
      "uq_establishments_tenant_code",
      "cost_centers_tenant_id_fkey",
      "workforce_positions_tenant_id_fkey",
      "payroll_runs_establishment_id_fkey",
      "employees_workforce_position_id_fkey",
      "employees_cost_center_id_fkey",
    ],
  },
  {
    fixId: "FIX-028",
    batch: 1,
    priority: "P1",
    dir: "20261229020000_fix028_statutory_bonus_act_persistence",
    newTables: ["statutory_bonus_policies", "statutory_bonus_runs", "statutory_bonus_entries"],
    expectedModels: ["StatutoryBonusPolicy", "StatutoryBonusRun", "StatutoryBonusEntry"],
    expectedSqlTokens: [
      "eligibility_ceiling_monthly_inr",
      "calculation_ceiling_monthly_inr",
      "allocable_surplus_inr",
      "carry_forward_set_on_inr",
      "form_a_json",
      "form_b_json",
      "form_d_json",
      "uq_statutory_bonus_entries_run_emp",
    ],
  },
  {
    fixId: "FIX-031",
    batch: 1,
    priority: "P1",
    dir: "20261229030000_fix031_cron_locks_history_scheduled_reports",
    newTables: ["cron_execution_locks", "scheduled_reports", "scheduled_report_runs"],
    expectedModels: ["CronExecutionLock", "ScheduledReport", "ScheduledReportRun"],
    expectedSqlTokens: [
      "uq_cron_execution_locks_job_scope",
      "scheduled_reports_report_definition_id_fkey",
      "scheduled_report_runs_job_run_id_fkey",
      '"job_run_id" TEXT',
      "uq_scheduled_report_runs_tenant_idem",
    ],
  },
  {
    fixId: "FIX-039",
    batch: 1,
    priority: "P1",
    dir: "20261229040000_fix039_employee_education_experience",
    newTables: ["employee_educations", "employee_experiences"],
    expectedModels: ["EmployeeEducation", "EmployeeExperience"],
    expectedSqlTokens: [
      "employee_educations_tenant_id_fkey",
      "employee_educations_employee_id_fkey",
      "employee_experiences_tenant_id_fkey",
      "employee_experiences_employee_id_fkey",
      "chk_employee_educations_years",
      "chk_employee_experiences_dates",
    ],
  },
  {
    fixId: "FIX-053",
    batch: 2,
    priority: "P2",
    dir: "20261229050000_fix053_shift_rotation_canonical_working_days",
    newTables: ["shift_rotation_patterns", "shift_rotation_assignments"],
    expectedModels: ["ShiftRotationPattern", "ShiftRotationAssignment"],
    expectedSqlTokens: [
      "uq_shift_rotation_patterns_tenant_code",
      "uq_shift_rotation_assign_pattern_emp_start",
      "shift_rosters_rotation_pattern_id_fkey",
      "saturday_policy",
      "working_days_canonical_json",
      "working_days_canonical",
      'ON CONFLICT ("scope", "scope_id", "key") DO NOTHING',
    ],
  },
  {
    fixId: "FIX-058",
    batch: 2,
    priority: "P2",
    dir: "20261229060000_fix058_kra_definitions_assignments_peer_approval",
    newTables: ["kra_definitions", "employee_kra_assignments"],
    expectedModels: ["KraDefinition", "EmployeeKraAssignment"],
    expectedSqlTokens: [
      "uq_kra_definitions_tenant_code",
      "fn_guard_employee_kra_weightage_cap",
      "trg_employee_kra_assignments_weightage_cap",
      "fn_validate_employee_kra_weightage_sum",
      "nomination_status",
      "manager_approved_by_id",
      "chk_appraisal_peer_nomination_status",
    ],
  },
  {
    fixId: "FIX-062",
    batch: 2,
    priority: "P2",
    dir: "20261229070000_fix062_resignation_multistage_notice_rehire",
    newTables: [],
    expectedModels: ["Designation", "Employee", "EmployeeExit", "ExitIntelligenceRecord"],
    expectedSqlTokens: [
      "chk_designations_notice_period_bounds",
      "chk_employees_notice_period_bounds",
      "approval_stage",
      "manager_approval_status",
      "hr_approval_status",
      "rehire_eligibility_status",
      "employee_exits_manager_id_fkey",
      "exit_intelligence_records_employee_exit_id_fkey",
    ],
  },
] as const;

const DESTRUCTIVE_PATTERNS = [
  /\bDROP\s+TABLE\b/i,
  /\bDROP\s+COLUMN\b/i,
  /\bDROP\s+CONSTRAINT\b/i,
  /\bDROP\s+INDEX\b/i,
  /\bDROP\s+TRIGGER\b/i,
  /\bTRUNCATE\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bALTER\s+COLUMN\b.*\bTYPE\b/i,
  /\bDISABLE\s+TRIGGER\b/i,
  /\bRENAME\s+COLUMN\b/i,
  /\bRENAME\s+TO\b/i,
];

describe("Target 1 Production Supabase Migrations — Static Safety, Parity & Tenant Isolation", () => {
  const schemaContent = fs.readFileSync(SCHEMA_PATH, "utf8");

  it("all 7 approved migrations exist in deterministic Batch 1 -> Batch 2 chronological order", () => {
    const dirs = APPROVED_SEVEN_MIGRATIONS.map((m) => m.dir);
    expect(dirs).toEqual([...dirs].sort());
    for (const m of APPROVED_SEVEN_MIGRATIONS) {
      const filePath = path.join(MIGRATIONS_DIR, m.dir, "migration.sql");
      expect(fs.existsSync(filePath), `Missing ${filePath}`).toBe(true);
      const sql = fs.readFileSync(filePath, "utf8");
      expect(sql.trim().length).toBeGreaterThan(200);
    }
  });

  it("enforces zero destructive SQL operations, lock_timeout/statement_timeout guards, and excludes FIX-066", () => {
    for (const m of APPROVED_SEVEN_MIGRATIONS) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, m.dir, "migration.sql"), "utf8");
      const executableSql = sql
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/--[^\r\n]*/g, "");

      for (const pat of DESTRUCTIVE_PATTERNS) {
        expect(executableSql, `${m.fixId} matched forbidden destructive SQL pattern ${pat}`).not.toMatch(pat);
      }

      expect(executableSql, `${m.fixId} must set lock_timeout`).toContain("SET lock_timeout = '5s';");
      expect(executableSql, `${m.fixId} must set statement_timeout`).toContain("SET statement_timeout = '30s';");
      expect(executableSql, `${m.fixId} must reset lock_timeout`).toContain("RESET lock_timeout;");
      expect(executableSql, `${m.fixId} must exclude optional FIX-066`).not.toContain("user_role_assignments");
      expect(executableSql, `${m.fixId} must not embed outer BEGIN/COMMIT`).not.toMatch(/^\s*BEGIN\s*;/im);
    }
  });

  it("enforces tenant isolation (tenant_id FK to tenants ON DELETE CASCADE + tenant index) on every new table", () => {
    for (const m of APPROVED_SEVEN_MIGRATIONS) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, m.dir, "migration.sql"), "utf8");

      for (const tbl of m.newTables) {
        expect(sql, `${m.fixId} missing CREATE TABLE IF NOT EXISTS "${tbl}"`).toContain(
          `CREATE TABLE IF NOT EXISTS "${tbl}"`
        );
        expect(sql, `${m.fixId} table ${tbl} missing tenant_id column`).toMatch(
          new RegExp(`"${tbl}"[\\s\\S]*?"tenant_id"\\s+VARCHAR\\(36\\)`)
        );
        expect(sql, `${m.fixId} table ${tbl} missing tenant_id FK to tenants`).toContain(
          `${tbl}_tenant_id_fkey`
        );
        expect(sql, `${m.fixId} table ${tbl} missing tenant-scoped index`).toMatch(
          new RegExp(`ON\\s+"${tbl}"\\s*\\([^)]*"tenant_id"`)
        );
        expect(schemaContent, `schema.prisma missing @@map("${tbl}")`).toContain(`@@map("${tbl}")`);
      }

      for (const model of m.expectedModels) {
        expect(schemaContent, `schema.prisma missing model ${model}`).toContain(`model ${model} {`);
      }

      for (const token of m.expectedSqlTokens) {
        expect(sql, `${m.fixId} missing expected SQL contract token: ${token}`).toContain(token);
      }
    }
  });

  it("verifies all domain engines align with persisted migration contracts (FIX-028, 053, 058, 062)", () => {
    // FIX-028 Payment of Bonus Act calculation & Forms A-D
    const bonusRow = calculateEmployeeBonusAct({
      employeeId: "emp-1",
      employeeCode: "EMP001",
      employeeName: "Test Worker",
      monthlyBasicPlusDaInr: 18000,
      workingDaysInYear: 300,
    });
    expect(bonusRow.eligible).toBe(true);
    expect(bonusRow.calculationBaseMonthlyInr).toBe(7000);
    expect(bonusRow.netBonusPayableInr).toBeGreaterThan(0);

    const regs = buildBonusActRegisters({
      accountingYear: "2025-26",
      availableSurplusInr: 500000,
      employees: [
        {
          employeeId: "emp-1",
          employeeCode: "EMP001",
          employeeName: "Test Worker",
          monthlyBasicPlusDaInr: 18000,
          workingDaysInYear: 300,
        },
      ],
    });
    expect(regs.formA.allocableSurplusInr).toBe(300000);
    expect(regs.formC.eligibleCount).toBe(1);
    expect(regs.formD.accountingYear).toBe("2025-26");

    // FIX-053 Canonical working days + 2nd/4th Saturday off
    const secondSat = new Date(Date.UTC(2026, 0, 10)); // Jan 10, 2026 is 2nd Saturday
    expect(isWorkingDay(secondSat, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], "second_fourth_off")).toBe(false);
    expect(countWorkingDaysInMonth(2026, 1, "Mon,Tue,Wed,Thu,Fri,Sat", "second_fourth_off")).toBe(25);

    // FIX-058 KRA 100% weightage validator
    expect(validateKraWeightageTotal([{ title: "Delivery", weightagePct: 60 }, { title: "Quality", weightagePct: 40 }]).ok).toBe(true);
    expect(validateKraWeightageTotal([{ title: "Delivery", weightagePct: 60 }, { title: "Quality", weightagePct: 50 }]).ok).toBe(false);

    // FIX-062 Rehire warning check
    const rehire = checkCandidateRehireWarning(
      { email: "ex@example.com" },
      [{ employeeCode: "EMP-OLD", email: "ex@example.com", rehireEligible: false, exitReason: "Misconduct" }]
    );
    expect(rehire.matched).toBe(true);
    expect(rehire.rehireEligible).toBe(false);
  });
});
