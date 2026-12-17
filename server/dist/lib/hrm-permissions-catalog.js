"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HR_DEFAULT_PERMISSION_CODES = exports.HRM_PERMISSION_SEEDS = exports.TENANT_ONLY_SKIPPED_RESOURCES = exports.TENANT_GENERAL_PERMISSION_SEEDS = void 0;
exports.ensureHrmPermissionsSeeded = ensureHrmPermissionsSeeded;
exports.syncHrRoleDefaultPermissions = syncHrRoleDefaultPermissions;
const prisma_1 = require("../prisma");
const erp_modules_1 = require("./erp-modules");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
/**
 * Authoritative HRM Permission Catalog matching the Tenant Manage Roles Matrix.
 * Note: `working-days` and `ip-restricts` are Tenant-Admin-only and intentionally
 * excluded from the HR Role default permission set (`TENANT ROLE SKIP`).
 */
const HRM_RESOURCE_ACTIONS = [
    {
        resource: "dashboard",
        actions: [{ action: "manage", name: "Manage HRM Dashboard" }],
    },
    {
        resource: "hrm",
        actions: [{ action: "manage", name: "Manage Hrm" }],
    },
    {
        resource: "branches",
        actions: [
            { action: "manage", name: "Manage Branches" },
            { action: "manage_all", name: "Manage All Branches" },
            { action: "manage_own", name: "Manage Own Branches" },
            { action: "create", name: "Create Branches" },
            { action: "edit", name: "Edit Branches" },
            { action: "delete", name: "Delete Branches" },
        ],
    },
    {
        resource: "departments",
        actions: [
            { action: "manage", name: "Manage Departments" },
            { action: "manage_all", name: "Manage All Departments" },
            { action: "manage_own", name: "Manage Own Departments" },
            { action: "create", name: "Create Departments" },
            { action: "edit", name: "Edit Departments" },
            { action: "delete", name: "Delete Departments" },
        ],
    },
    {
        resource: "designations",
        actions: [
            { action: "manage", name: "Manage Designations" },
            { action: "manage_all", name: "Manage All Designations" },
            { action: "manage_own", name: "Manage Own Designations" },
            { action: "create", name: "Create Designations" },
            { action: "edit", name: "Edit Designations" },
            { action: "delete", name: "Delete Designations" },
        ],
    },
    {
        resource: "employee-document-types",
        actions: [
            { action: "manage", name: "Manage Document Types" },
            { action: "manage_all", name: "Manage All Document Types" },
            { action: "manage_own", name: "Manage Own Document Types" },
            { action: "create", name: "Create Document Types" },
            { action: "edit", name: "Edit Document Types" },
            { action: "delete", name: "Delete Document Types" },
        ],
    },
    {
        resource: "employees",
        actions: [
            { action: "manage", name: "Manage Employees" },
            { action: "manage_all", name: "Manage All Employees" },
            { action: "manage_own", name: "Manage Own Employees" },
            { action: "view", name: "View Employees" },
            { action: "create", name: "Create Employees" },
            { action: "edit", name: "Edit Employees" },
            { action: "delete", name: "Delete Employees" },
        ],
    },
    {
        resource: "award-types",
        actions: [
            { action: "manage", name: "Manage Award Types" },
            { action: "manage_all", name: "Manage All Award Types" },
            { action: "manage_own", name: "Manage Own Award Types" },
            { action: "create", name: "Create Award Types" },
            { action: "edit", name: "Edit Award Types" },
            { action: "delete", name: "Delete Award Types" },
        ],
    },
    {
        resource: "awards",
        actions: [
            { action: "manage", name: "Manage Awards" },
            { action: "manage_all", name: "Manage All Awards" },
            { action: "manage_own", name: "Manage Own Awards" },
            { action: "create", name: "Create Awards" },
            { action: "view", name: "View Awards" },
            { action: "edit", name: "Edit Awards" },
            { action: "delete", name: "Delete Awards" },
        ],
    },
    {
        resource: "promotions",
        actions: [
            { action: "manage", name: "Manage Promotions" },
            { action: "manage_all", name: "Manage All Promotions" },
            { action: "manage_own", name: "Manage Own Promotions" },
            { action: "manage_status", name: "Manage Promotions Status" },
            { action: "view", name: "View Promotions" },
            { action: "create", name: "Create Promotions" },
            { action: "edit", name: "Edit Promotions" },
            { action: "delete", name: "Delete Promotions" },
        ],
    },
    {
        resource: "resignations",
        actions: [
            { action: "manage", name: "Manage Resignations" },
            { action: "manage_all", name: "Manage All Resignations" },
            { action: "manage_own", name: "Manage Own Resignations" },
            { action: "manage_status", name: "Manage Resignation Status" },
            { action: "view", name: "View Resignations" },
            { action: "create", name: "Create Resignations" },
            { action: "edit", name: "Edit Resignations" },
            { action: "delete", name: "Delete Resignations" },
        ],
    },
    {
        resource: "termination-types",
        actions: [
            { action: "manage", name: "Manage Termination Types" },
            { action: "manage_all", name: "Manage All Termination Types" },
            { action: "manage_own", name: "Manage Own Termination Types" },
            { action: "create", name: "Create Termination Types" },
            { action: "edit", name: "Edit Termination Types" },
            { action: "delete", name: "Delete Termination Types" },
        ],
    },
    {
        resource: "terminations",
        actions: [
            { action: "manage", name: "Manage Terminations" },
            { action: "manage_all", name: "Manage All Terminations" },
            { action: "manage_own", name: "Manage Own Terminations" },
            { action: "manage_status", name: "Manage Termination Status" },
            { action: "view", name: "View Terminations" },
            { action: "create", name: "Create Terminations" },
            { action: "edit", name: "Edit Terminations" },
            { action: "delete", name: "Delete Terminations" },
        ],
    },
    {
        resource: "warning-types",
        actions: [
            { action: "manage", name: "Manage Warning Types" },
            { action: "manage_all", name: "Manage All Warning Types" },
            { action: "manage_own", name: "Manage Own Warning Types" },
            { action: "create", name: "Create Warning Types" },
            { action: "edit", name: "Edit Warning Types" },
            { action: "delete", name: "Delete Warning Types" },
        ],
    },
    {
        resource: "warnings",
        actions: [
            { action: "manage", name: "Manage Warnings" },
            { action: "manage_all", name: "Manage All Warnings" },
            { action: "manage_own", name: "Manage Own Warnings" },
            { action: "manage_response", name: "Manage Warning Response" },
            { action: "view", name: "View Warnings" },
            { action: "create", name: "Create Warnings" },
            { action: "edit", name: "Edit Warnings" },
            { action: "delete", name: "Delete Warnings" },
        ],
    },
    {
        resource: "complaint-types",
        actions: [
            { action: "manage", name: "Manage Complaint Types" },
            { action: "manage_all", name: "Manage All Complaint Types" },
            { action: "manage_own", name: "Manage Own Complaint Types" },
            { action: "create", name: "Create Complaint Types" },
            { action: "edit", name: "Edit Complaint Types" },
            { action: "delete", name: "Delete Complaint Types" },
        ],
    },
    {
        resource: "complaints",
        actions: [
            { action: "manage", name: "Manage Complaints" },
            { action: "manage_all", name: "Manage All Complaints" },
            { action: "manage_own", name: "Manage Own Complaints" },
            { action: "manage_status", name: "Manage Complaint Status" },
            { action: "view", name: "View Complaints" },
            { action: "create", name: "Create Complaints" },
            { action: "edit", name: "Edit Complaints" },
            { action: "delete", name: "Delete Complaints" },
        ],
    },
    {
        resource: "employee-transfers",
        actions: [
            { action: "manage", name: "Manage Employee Transfers" },
            { action: "manage_all", name: "Manage All Employee Transfers" },
            { action: "manage_own", name: "Manage Own Employee Transfers" },
            { action: "manage_status", name: "Manage Employee Transfers Status" },
            { action: "view", name: "View Employee Transfers" },
            { action: "create", name: "Create Employee Transfers" },
            { action: "edit", name: "Edit Employee Transfers" },
            { action: "delete", name: "Delete Employee Transfers" },
        ],
    },
    {
        resource: "holiday-types",
        actions: [
            { action: "manage", name: "Manage Holiday Types" },
            { action: "manage_all", name: "Manage All Holiday Types" },
            { action: "manage_own", name: "Manage Own Holiday Types" },
            { action: "create", name: "Create Holiday Types" },
            { action: "edit", name: "Edit Holiday Types" },
            { action: "delete", name: "Delete Holiday Types" },
        ],
    },
    {
        resource: "holidays",
        actions: [
            { action: "manage", name: "Manage Holidays" },
            { action: "manage_all", name: "Manage All Holidays" },
            { action: "manage_own", name: "Manage Own Holidays" },
            { action: "view", name: "View Holidays" },
            { action: "create", name: "Create Holidays" },
            { action: "edit", name: "Edit Holidays" },
            { action: "delete", name: "Delete Holidays" },
        ],
    },
    {
        resource: "document-categories",
        actions: [
            { action: "manage", name: "Manage Document Categories" },
            { action: "manage_all", name: "Manage All Document Categories" },
            { action: "manage_own", name: "Manage Own Document Categories" },
            { action: "create", name: "Create Document Categories" },
            { action: "edit", name: "Edit Document Categories" },
            { action: "delete", name: "Delete Document Categories" },
        ],
    },
    {
        resource: "hrm-documents",
        actions: [
            { action: "manage", name: "Manage Documents" },
            { action: "manage_all", name: "Manage All Documents" },
            { action: "manage_own", name: "Manage Own Documents" },
            { action: "manage_status", name: "Manage Documents Status" },
            { action: "view", name: "View Documents" },
            { action: "download", name: "Download Documents" },
            { action: "create", name: "Create Documents" },
            { action: "edit", name: "Edit Documents" },
            { action: "delete", name: "Delete Documents" },
        ],
    },
    {
        resource: "acknowledgments",
        actions: [
            { action: "manage", name: "Manage Acknowledgments" },
            { action: "manage_all", name: "Manage All Acknowledgments" },
            { action: "manage_own", name: "Manage Own Acknowledgments" },
            { action: "manage_status", name: "Manage Acknowledgment Status" },
            { action: "download", name: "Download Acknowledgment" },
            { action: "view", name: "View Acknowledgments" },
            { action: "create", name: "Create Acknowledgments" },
            { action: "edit", name: "Edit Acknowledgments" },
            { action: "delete", name: "Delete Acknowledgments" },
        ],
    },
    {
        resource: "announcement-categories",
        actions: [
            { action: "manage", name: "Manage Announcement Categories" },
            { action: "manage_all", name: "Manage All Announcement Categories" },
            { action: "manage_own", name: "Manage Own Announcement Categories" },
            { action: "create", name: "Create Announcement Categories" },
            { action: "edit", name: "Edit Announcement Categories" },
            { action: "delete", name: "Delete Announcement Categories" },
        ],
    },
    {
        resource: "announcements",
        actions: [
            { action: "manage", name: "Manage Announcements" },
            { action: "manage_all", name: "Manage All Announcements" },
            { action: "manage_own", name: "Manage Own Announcements" },
            { action: "manage_status", name: "Manage Announcement Status" },
            { action: "view", name: "View Announcements" },
            { action: "create", name: "Create Announcements" },
            { action: "edit", name: "Edit Announcements" },
            { action: "delete", name: "Delete Announcements" },
        ],
    },
    {
        resource: "event-types",
        actions: [
            { action: "manage", name: "Manage Event Types" },
            { action: "manage_all", name: "Manage All Event Types" },
            { action: "manage_own", name: "Manage Own Event Types" },
            { action: "create", name: "Create Event Types" },
            { action: "edit", name: "Edit Event Types" },
            { action: "delete", name: "Delete Event Types" },
        ],
    },
    {
        resource: "events",
        actions: [
            { action: "manage", name: "Manage Events" },
            { action: "manage_all", name: "Manage All Events" },
            { action: "manage_own", name: "Manage Own Events" },
            { action: "manage_status", name: "Manage Event Status" },
            { action: "view_calendar", name: "View Event Calendar" },
            { action: "view", name: "View Events" },
            { action: "create", name: "Create Events" },
            { action: "edit", name: "Edit Events" },
            { action: "delete", name: "Delete Events" },
        ],
    },
    {
        resource: "leave-types",
        actions: [
            { action: "manage", name: "Manage Leave Types" },
            { action: "manage_all", name: "Manage All Leave Types" },
            { action: "manage_own", name: "Manage Own Leave Types" },
            { action: "view", name: "View Leave Types" },
            { action: "create", name: "Create Leave Types" },
            { action: "edit", name: "Edit Leave Types" },
            { action: "delete", name: "Delete Leave Types" },
        ],
    },
    {
        resource: "leave-applications",
        actions: [
            { action: "manage", name: "Manage Leave Applications" },
            { action: "manage_all", name: "Manage All Leave Applications" },
            { action: "manage_own", name: "Manage Own Leave Applications" },
            { action: "manage_status", name: "Manage Leave Status" },
            { action: "view", name: "View Leave Applications" },
            { action: "create", name: "Create Leave Applications" },
            { action: "edit", name: "Edit Leave Applications" },
            { action: "delete", name: "Delete Leave Applications" },
        ],
    },
    {
        resource: "leave-balance",
        actions: [
            { action: "view", name: "View Leave Balance" },
            { action: "manage_all", name: "Manage All Leave Balance" },
            { action: "manage_own", name: "Manage Own Leave Balance" },
        ],
    },
    {
        resource: "shifts",
        actions: [
            { action: "manage", name: "Manage Shifts" },
            { action: "manage_all", name: "Manage All Shifts" },
            { action: "manage_own", name: "Manage Own Shifts" },
            { action: "view", name: "View Shifts" },
            { action: "create", name: "Create Shifts" },
            { action: "edit", name: "Edit Shifts" },
            { action: "delete", name: "Delete Shifts" },
        ],
    },
    {
        resource: "attendances",
        actions: [
            { action: "manage", name: "Manage Attendances" },
            { action: "manage_all", name: "Manage All Attendances" },
            { action: "manage_own", name: "Manage Own Attendances" },
            { action: "view", name: "View Attendances" },
            { action: "create", name: "Create Attendances" },
            { action: "edit", name: "Edit Attendances" },
            { action: "delete", name: "Delete Attendances" },
            { action: "clock_in", name: "Clock In" },
            { action: "clock_out", name: "Clock Out" },
        ],
    },
    {
        resource: "payslip",
        actions: [
            { action: "manage", name: "Manage Payslip" },
            { action: "manage_all", name: "Manage All Payslip" },
            { action: "manage_own", name: "Manage Own Payslip" },
            { action: "pay", name: "Pay Payslip" },
            { action: "download", name: "Download Payslip" },
            { action: "view", name: "View Payslip" },
            { action: "delete", name: "Delete Payslip" },
        ],
    },
    {
        resource: "set-salary",
        actions: [
            { action: "manage", name: "Manage Set Salary" },
            { action: "manage_all", name: "Manage All Set Salary" },
            { action: "manage_own", name: "Manage Own Set Salary" },
            { action: "view", name: "View Set Salary" },
            { action: "create", name: "Create Set Salary" },
            { action: "edit", name: "Edit Set Salary" },
            { action: "delete", name: "Delete Set Salary" },
        ],
    },
    {
        resource: "allowance-types",
        actions: [
            { action: "manage", name: "Manage Allowance Types" },
            { action: "manage_all", name: "Manage All Allowance Types" },
            { action: "manage_own", name: "Manage Own Allowance Types" },
            { action: "create", name: "Create Allowance Types" },
            { action: "edit", name: "Edit Allowance Types" },
            { action: "delete", name: "Delete Allowance Types" },
        ],
    },
    {
        resource: "deduction-types",
        actions: [
            { action: "manage", name: "Manage Deduction Types" },
            { action: "manage_all", name: "Manage All Deduction Types" },
            { action: "manage_own", name: "Manage Own Deduction Types" },
            { action: "create", name: "Create Deduction Types" },
            { action: "edit", name: "Edit Deduction Types" },
            { action: "delete", name: "Delete Deduction Types" },
        ],
    },
    {
        resource: "loan-types",
        actions: [
            { action: "manage", name: "Manage Loan Types" },
            { action: "manage_all", name: "Manage All Loan Types" },
            { action: "manage_own", name: "Manage Own Loan Types" },
            { action: "create", name: "Create Loan Types" },
            { action: "edit", name: "Edit Loan Types" },
            { action: "delete", name: "Delete Loan Types" },
        ],
    },
    {
        resource: "allowances",
        actions: [
            { action: "manage", name: "Manage Allowances" },
            { action: "manage_all", name: "Manage All Allowances" },
            { action: "manage_own", name: "Manage Own Allowances" },
            { action: "create", name: "Create Allowances" },
            { action: "edit", name: "Edit Allowances" },
            { action: "delete", name: "Delete Allowances" },
        ],
    },
    {
        resource: "deductions",
        actions: [
            { action: "manage", name: "Manage Deductions" },
            { action: "manage_all", name: "Manage All Deductions" },
            { action: "manage_own", name: "Manage Own Deductions" },
            { action: "create", name: "Create Deductions" },
            { action: "edit", name: "Edit Deductions" },
            { action: "delete", name: "Delete Deductions" },
        ],
    },
    {
        resource: "loans",
        actions: [
            { action: "manage", name: "Manage Loans" },
            { action: "manage_all", name: "Manage All Loans" },
            { action: "manage_own", name: "Manage Own Loans" },
            { action: "view", name: "View Loans" },
            { action: "create", name: "Create Loans" },
            { action: "edit", name: "Edit Loans" },
            { action: "delete", name: "Delete Loans" },
        ],
    },
    {
        resource: "overtimes",
        actions: [
            { action: "manage", name: "Manage Overtimes" },
            { action: "manage_all", name: "Manage All Overtimes" },
            { action: "manage_own", name: "Manage Own Overtimes" },
            { action: "view", name: "View Overtimes" },
            { action: "create", name: "Create Overtimes" },
            { action: "edit", name: "Edit Overtimes" },
            { action: "delete", name: "Delete Overtimes" },
        ],
    },
    {
        resource: "payrolls",
        actions: [
            { action: "manage", name: "Manage Payrolls" },
            { action: "manage_all", name: "Manage All Payrolls" },
            { action: "manage_own", name: "Manage Own Payrolls" },
            { action: "view", name: "View Payrolls" },
            { action: "view_all", name: "View All Payrolls" },
            { action: "view_own", name: "View Own Payrolls" },
            { action: "run", name: "Run Payrolls" },
            { action: "create", name: "Create Payrolls" },
            { action: "edit", name: "Edit Payrolls" },
            { action: "delete", name: "Delete Payrolls" },
        ],
    },
    {
        resource: "company-policies",
        actions: [
            { action: "manage", name: "Manage Company Policies" },
            { action: "manage_all", name: "Manage All Company Policies" },
            { action: "manage_own", name: "Manage Own Company Policies" },
            { action: "view", name: "View Company Policies" },
            { action: "create", name: "Create Company Policies" },
            { action: "edit", name: "Edit Company Policies" },
            { action: "delete", name: "Delete Company Policies" },
        ],
    },
    // ─── Extended Ordered HRM Function Modules ───────────────────────────────
    {
        resource: "approvals",
        actions: [
            { action: "manage", name: "Manage Approvals Center" },
            { action: "view", name: "View Approvals Center" },
            { action: "approve", name: "Approve Workflow Requests" },
        ],
    },
    {
        resource: "suggestions",
        actions: [
            { action: "manage", name: "Manage Employee Suggestions" },
            { action: "view", name: "View Employee Suggestions" },
            { action: "create", name: "Submit Suggestions" },
            { action: "edit", name: "Respond / Update Suggestions" },
        ],
    },
    {
        resource: "timesheets",
        actions: [
            { action: "manage", name: "Manage Timesheets" },
            { action: "view", name: "View Timesheets" },
            { action: "create", name: "Log Timesheet Entries" },
            { action: "approve", name: "Approve Timesheets" },
        ],
    },
    {
        resource: "attendance-regularizations",
        actions: [
            { action: "manage", name: "Manage Regularizations" },
            { action: "view", name: "View Regularization Requests" },
            { action: "create", name: "Submit Regularization" },
            { action: "approve", name: "Approve / Reject Regularizations" },
        ],
    },
    {
        resource: "shift-swaps",
        actions: [
            { action: "manage", name: "Manage Shift Swaps" },
            { action: "view", name: "View Shift Swaps" },
            { action: "approve", name: "Approve Shift Swaps" },
        ],
    },
    {
        resource: "attendance-policies",
        actions: [
            { action: "manage", name: "Manage Attendance Policies" },
            { action: "view", name: "View Attendance Policies" },
            { action: "edit", name: "Edit Attendance Policies" },
        ],
    },
    {
        resource: "biometric",
        actions: [
            { action: "manage", name: "Manage Biometric Devices & Sync" },
            { action: "view", name: "View Biometric Logs & Devices" },
        ],
    },
    {
        resource: "leave-policies",
        actions: [
            { action: "manage", name: "Manage Leave Policies" },
            { action: "view", name: "View Leave Policies" },
            { action: "edit", name: "Edit Leave Policies" },
        ],
    },
    {
        resource: "recruitment",
        actions: [
            { action: "manage", name: "Manage Recruitment (ATS)" },
            { action: "view", name: "View Jobs, Candidates & Interviews" },
            { action: "create", name: "Create Job Postings & Candidates" },
            { action: "edit", name: "Edit Recruitment Pipeline" },
            { action: "approve", name: "Approve Job Offers" },
            { action: "delete", name: "Delete Recruitment Records" },
        ],
    },
    {
        resource: "onboarding",
        actions: [
            { action: "manage", name: "Manage Onboarding & Preboarding" },
            { action: "view", name: "View Onboarding Checklists" },
            { action: "create", name: "Create Onboarding Workflows" },
            { action: "edit", name: "Update Onboarding Verification" },
        ],
    },
    {
        resource: "trips",
        actions: [
            { action: "manage", name: "Manage Business Trips & Expenses" },
            { action: "view", name: "View Business Trips" },
            { action: "create", name: "Create Business Trips" },
            { action: "approve", name: "Approve Trip Expenses" },
        ],
    },
    {
        resource: "performance",
        actions: [
            { action: "manage", name: "Manage Performance & OKRs" },
            { action: "view", name: "View Appraisals, Goals & Reviews" },
            { action: "create", name: "Create Goals & Reviews" },
            { action: "edit", name: "Conduct Appraisals & PIPs" },
            { action: "approve", name: "Approve Final Appraisals" },
        ],
    },
    {
        resource: "training",
        actions: [
            { action: "manage", name: "Manage Training & LMS" },
            { action: "view", name: "View Programs, Sessions & Certifications" },
            { action: "create", name: "Create Training Programs & Sessions" },
            { action: "edit", name: "Edit Trainings & Enrollments" },
        ],
    },
    {
        resource: "engagement",
        actions: [
            { action: "manage", name: "Manage Engagement, eNPS & Kudos" },
            { action: "view", name: "View Engagement & Surveys" },
            { action: "create", name: "Create Surveys & Recognitions" },
        ],
    },
    {
        resource: "benefits",
        actions: [
            { action: "manage", name: "Manage Benefits, Insurance & ESOPs" },
            { action: "view", name: "View Employee Benefits" },
            { action: "create", name: "Enroll / Create Benefits" },
            { action: "edit", name: "Update Benefit Plans" },
        ],
    },
    {
        resource: "compliance",
        actions: [
            { action: "manage", name: "Manage POSH & Statutory Compliance" },
            { action: "view", name: "View Statutory Registers & CLRA" },
            { action: "edit", name: "Update Compliance Records" },
        ],
    },
    {
        resource: "plant-operations",
        actions: [
            { action: "manage", name: "Manage Plant Gate, Canteen & PPE" },
            { action: "view", name: "View Plant Operations" },
            { action: "edit", name: "Update Plant Logs" },
        ],
    },
    {
        resource: "assets",
        actions: [
            { action: "manage", name: "Manage Assets Register & Types" },
            { action: "view", name: "View Assets & Depreciation" },
            { action: "create", name: "Add / Assign Assets" },
            { action: "edit", name: "Edit Asset Lifecycle" },
            { action: "approve", name: "Approve Asset Maintenance Requests" },
            { action: "delete", name: "Retire / Delete Assets" },
        ],
    },
    {
        resource: "meetings",
        actions: [
            { action: "manage", name: "Manage Meetings, Rooms & Types" },
            { action: "manage_all", name: "Manage All Organization Meetings" },
            { action: "view", name: "View Meetings & Action Items" },
            { action: "create", name: "Schedule Meetings" },
            { action: "edit", name: "Edit Meetings" },
            { action: "reschedule", name: "Reschedule Meetings" },
            { action: "cancel", name: "Cancel Meetings" },
            { action: "delete", name: "Delete Meetings" },
            { action: "invite_external", name: "Invite External Participants" },
            { action: "manage_attendees", name: "Manage Meeting Attendees & Host" },
            { action: "manage_rooms", name: "Manage Physical Meeting Rooms" },
            { action: "manage_provider", name: "Manage Video Provider Connections" },
        ],
    },
    {
        resource: "contracts",
        actions: [
            { action: "manage", name: "Manage Contracts & Templates" },
            { action: "view", name: "View Employee Contracts" },
            { action: "create", name: "Create Contracts & Templates" },
            { action: "edit", name: "Edit Contracts" },
        ],
    },
    {
        resource: "communications",
        actions: [
            { action: "manage", name: "Manage WhatsApp Bot & Channels" },
            { action: "view", name: "View HR Communications" },
        ],
    },
    {
        resource: "reports",
        actions: [
            { action: "manage", name: "Manage HR Reports" },
            { action: "view", name: "View HR & Statutory Reports" },
            { action: "export", name: "Export HR Reports" },
        ],
    },
    {
        resource: "analytics",
        actions: [
            { action: "manage", name: "Manage People Analytics & AI Agents" },
            { action: "view", name: "View People Analytics & AI Copilot" },
        ],
    },
    {
        resource: "hr-settings",
        actions: [
            { action: "manage", name: "Manage HR Settings & Reminders" },
            { action: "view", name: "View HR Settings" },
            { action: "edit", name: "Update HR Configuration" },
        ],
    },
];
/** Tenant Administration & Workspace Governance Function Permissions */
exports.TENANT_GENERAL_PERMISSION_SEEDS = [
    {
        code: "tenant.dashboard.view",
        module: "General",
        resource: "tenant-dashboard",
        action: "view",
        name: "View Tenant Command Center",
        description: "Access tenant workspace overview dashboard & metrics",
    },
    {
        code: "tenant.users.manage",
        module: "General",
        resource: "tenant-users",
        action: "manage",
        name: "Manage Workspace Users & Invites",
        description: "Invite, edit, suspend, and assign roles to workspace users",
    },
    {
        code: "tenant.roles.manage",
        module: "General",
        resource: "tenant-roles",
        action: "manage",
        name: "Manage Roles & Permission Matrix",
        description: "Create, configure, and map function permissions across workspace roles",
    },
    {
        code: "tenant.modules.manage",
        module: "General",
        resource: "tenant-modules",
        action: "manage",
        name: "Manage Modules & Add-ons",
        description: "Enable or disable core modules and marketplace add-ons",
    },
    {
        code: "tenant.billing.manage",
        module: "General",
        resource: "tenant-billing",
        action: "manage",
        name: "Manage Subscription & Billing",
        description: "View invoices, manage seats, and upgrade subscription plans",
    },
    {
        code: "tenant.integrations.manage",
        module: "General",
        resource: "tenant-integrations",
        action: "manage",
        name: "Manage Integrations & Storage",
        description: "Configure webhooks, mail templates, storage, and third-party apps",
    },
    {
        code: "tenant.settings.manage",
        module: "General",
        resource: "tenant-settings",
        action: "manage",
        name: "Manage Workspace & HRM Setup",
        description: "Configure tenant branding, custom domain, onboarding, and letter templates",
    },
    {
        code: "tenant.audit-logs.view",
        module: "General",
        resource: "tenant-audit",
        action: "view",
        name: "View Security Audit Logs & Backups",
        description: "Inspect tenant audit trail and backup/export archives",
    },
    {
        code: "tenant.support.manage",
        module: "General",
        resource: "tenant-support",
        action: "manage",
        name: "Manage Priority Support Tickets",
        description: "Submit and track tenant support requests",
    },
    // Granular Cross-Module Video Conferencing & Meetings Permissions
    {
        code: "meetings.view",
        module: "Meetings",
        resource: "meetings",
        action: "view",
        name: "View Meetings",
        description: "View authorized internal and video conference meetings",
    },
    {
        code: "meetings.create",
        module: "Meetings",
        resource: "meetings",
        action: "create",
        name: "Create Video & Workspace Meetings",
        description: "Schedule meetings using entitled video conferencing providers across authorized modules",
    },
    {
        code: "meetings.edit",
        module: "Meetings",
        resource: "meetings",
        action: "edit",
        name: "Edit Meetings",
        description: "Update meeting agenda, participants, and details",
    },
    {
        code: "meetings.reschedule",
        module: "Meetings",
        resource: "meetings",
        action: "reschedule",
        name: "Reschedule Meetings",
        description: "Change meeting schedule and synchronize connected video providers",
    },
    {
        code: "meetings.cancel",
        module: "Meetings",
        resource: "meetings",
        action: "cancel",
        name: "Cancel Meetings",
        description: "Cancel scheduled video meetings and notify invited participants",
    },
    {
        code: "meetings.delete",
        module: "Meetings",
        resource: "meetings",
        action: "delete",
        name: "Delete Meetings",
        description: "Delete meeting records",
    },
    {
        code: "meetings.manage_all",
        module: "Meetings",
        resource: "meetings",
        action: "manage_all",
        name: "Manage All Tenant Meetings",
        description: "View, edit, reschedule, and cancel meetings across departments",
    },
    {
        code: "meetings.invite_external",
        module: "Meetings",
        resource: "meetings",
        action: "invite_external",
        name: "Invite External Guests",
        description: "Send external email and ICS meeting invitations to candidates, customers, or partners",
    },
    {
        code: "meetings.manage_attendees",
        module: "Meetings",
        resource: "meetings",
        action: "manage_attendees",
        name: "Manage Meeting Attendees",
        description: "Add, remove, or update meeting attendees and roles",
    },
    {
        code: "meetings.manage_rooms",
        module: "Meetings",
        resource: "meetings",
        action: "manage_rooms",
        name: "Manage Meeting Rooms",
        description: "Create and maintain physical conference rooms and capacity",
    },
    {
        code: "meetings.manage_provider",
        module: "Meetings",
        resource: "meetings",
        action: "manage_provider",
        name: "Manage Conferencing Providers",
        description: "Connect, reconnect, disconnect, and inspect Zoom, Google Meet, Zoho Meeting, and Teams integrations",
    },
    // Granular Hybrid Mail & Business Email Permissions
    {
        code: "email.view",
        module: "Mail",
        resource: "email",
        action: "view",
        name: "View Mailboxes & Senders",
        description: "View mailbox connections, sender identities, and personal mail preferences",
    },
    {
        code: "email.send",
        module: "Mail",
        resource: "email",
        action: "send",
        name: "Send Business Email",
        description: "Send business email via MasterHRMS Default Mail or authorized mailbox senders",
    },
    {
        code: "email.manage",
        module: "Mail",
        resource: "email",
        action: "manage",
        name: "Manage Tenant Mail Administration",
        description: "Configure tenant default sender, module mail routing, shared mailboxes, and mail policies",
    },
    {
        code: "email.logs.view",
        module: "Mail",
        resource: "email",
        action: "logs_view",
        name: "View Mail Delivery Logs",
        description: "Inspect centralized mail delivery history and retry failed deliveries",
    },
    {
        code: "mail.routing.manage",
        module: "Mail",
        resource: "mail-routing",
        action: "manage",
        name: "Configure Module Mail Routing",
        description: "Assign default sender mappings per HRMS/ERP module",
    },
];
/** Tenant-only resources explicitly skipped from HR Role defaults */
exports.TENANT_ONLY_SKIPPED_RESOURCES = new Set(["working-days", "ip-restricts"]);
exports.HRM_PERMISSION_SEEDS = HRM_RESOURCE_ACTIONS.flatMap((group) => group.actions.map((act) => ({
    code: `hrm.${group.resource}.${act.action}`,
    module: "HRM",
    resource: group.resource,
    action: act.action,
    name: act.name,
    description: `${act.name} permission for HRM`,
})));
exports.HR_DEFAULT_PERMISSION_CODES = exports.HRM_PERMISSION_SEEDS.filter((p) => !exports.TENANT_ONLY_SKIPPED_RESOURCES.has(p.resource)).map((p) => p.code);
let seededOnce = false;
/** Idempotently ensure all HRM and Tenant General permissions exist in PostgreSQL `permissions` table, and backfill newly introduced HR defaults onto existing HR roles */
async function ensureHrmPermissionsSeeded() {
    if (seededOnce)
        return;
    try {
        const existingRows = await prisma.permission.findMany({ select: { code: true } });
        const existingCodes = new Set(existingRows.map((p) => p.code));
        const newlyIntroducedHrCodes = exports.HR_DEFAULT_PERMISSION_CODES.filter((c) => !existingCodes.has(c));
        const erpPermissions = (0, erp_modules_1.getAllPermissionDefinitions)();
        await prisma.permission.createMany({
            data: [...exports.HRM_PERMISSION_SEEDS, ...exports.TENANT_GENERAL_PERMISSION_SEEDS, ...erpPermissions],
            skipDuplicates: true,
        });
        if (newlyIntroducedHrCodes.length > 0) {
            const [hrRoles, newPermRows] = await Promise.all([
                prisma.workspaceRole.findMany({
                    where: {
                        OR: [
                            { name: { equals: "HR", mode: "insensitive" } },
                            { name: { equals: "HR Admin", mode: "insensitive" } },
                            { name: { equals: "HR Manager", mode: "insensitive" } },
                        ],
                    },
                    select: { id: true },
                }),
                prisma.permission.findMany({
                    where: { code: { in: newlyIntroducedHrCodes } },
                    select: { id: true },
                }),
            ]);
            for (const role of hrRoles) {
                if (newPermRows.length > 0) {
                    await prisma.rolePermission.createMany({
                        data: newPermRows.map((p) => ({ roleId: role.id, permissionId: p.id })),
                        skipDuplicates: true,
                    });
                }
            }
        }
        seededOnce = true;
    }
    catch (err) {
        console.warn("[HRM Permissions] Seed skipped/warning:", err?.message);
    }
}
/**
 * Assign all default HRM permissions (excluding `working-days` and `ip-restricts`)
 * to the tenant's HR / HR Manager / HR Admin role(s).
 */
async function syncHrRoleDefaultPermissions(tenantId) {
    await ensureHrmPermissionsSeeded();
    const hrRoles = await prisma.workspaceRole.findMany({
        where: {
            tenantId,
            OR: [
                { name: { equals: "HR", mode: "insensitive" } },
                { name: { equals: "HR Admin", mode: "insensitive" } },
                { name: { equals: "HR Manager", mode: "insensitive" } },
            ],
        },
        select: { id: true, name: true },
    });
    const perms = await prisma.permission.findMany({
        where: { code: { in: exports.HR_DEFAULT_PERMISSION_CODES } },
        select: { id: true },
    });
    if (hrRoles.length === 0 || perms.length === 0) {
        return { updatedRoles: [], permissionsAssigned: 0 };
    }
    for (const role of hrRoles) {
        await prisma.rolePermission.createMany({
            data: perms.map((p) => ({
                roleId: role.id,
                permissionId: p.id,
            })),
            skipDuplicates: true,
        });
    }
    return {
        updatedRoles: hrRoles.map((r) => r.name),
        permissionsAssigned: perms.length,
    };
}
