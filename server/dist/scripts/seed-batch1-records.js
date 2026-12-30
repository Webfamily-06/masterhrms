"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const db_url_1 = require("../lib/db-url");
const db_safety_guard_1 = require("../lib/db-safety-guard");
(0, db_url_1.ensureLocalEnvLoaded)();
async function main() {
    const decision = (0, db_safety_guard_1.assertDatabaseOperationAllowed)({
        operation: "seed_demo_tenant",
        scriptName: "server/src/scripts/seed-batch1-records.ts",
        cliArgs: process.argv.slice(2),
    });
    (0, db_safety_guard_1.emitDatabaseSafetyAuditLog)(decision);
    const prisma = new client_1.PrismaClient();
    try {
        const emp = await prisma.employee.findFirst({
            where: { tenantId: "tenant-default-001" },
        });
        if (!emp) {
            throw new Error("No employee found in tenant-default-001");
        }
        // 1. Award (duplicate-checked)
        const existingAward = await prisma.award.findFirst({
            where: { tenantId: "tenant-default-001", certificateNo: "CERT-SPOT-2026-001" },
        });
        const award = existingAward ||
            (await prisma.award.create({
                data: {
                    tenantId: "tenant-default-001",
                    employeeId: emp.id,
                    awardDate: new Date(),
                    giftItem: "Spotlight Excellence Trophy",
                    giftAmount: 15000,
                    description: "Outstanding platform performance and security audit lead",
                    presentedBy: "Chief Technology Officer",
                    certificateNo: "CERT-SPOT-2026-001",
                    status: "awarded",
                },
            }));
        console.log("SEEDED_AWARD:", award.id, award.giftItem);
        // 2. Disciplinary Warning (duplicate-checked)
        const existingWarning = await prisma.disciplinaryWarning.findFirst({
            where: {
                tenantId: "tenant-default-001",
                employeeId: emp.id,
                subject: "Unscheduled Infrastructure Migration Attempt",
            },
        });
        const warning = existingWarning ||
            (await prisma.disciplinaryWarning.create({
                data: {
                    tenantId: "tenant-default-001",
                    employeeId: emp.id,
                    warningDate: new Date(),
                    subject: "Unscheduled Infrastructure Migration Attempt",
                    severity: "moderate",
                    description: "Attempted infrastructure reboot outside approved maintenance window.",
                    warningBy: "VP of Engineering",
                    status: "issued",
                },
            }));
        console.log("SEEDED_WARNING:", warning.id, warning.subject);
        // 3. Complaint (duplicate-checked)
        const existingComplaint = await prisma.employeeComplaint.findFirst({
            where: {
                tenantId: "tenant-default-001",
                complainantId: emp.id,
                subject: "HVAC Temperature Calibration in Engineering Bay 3",
            },
        });
        const complaint = existingComplaint ||
            (await prisma.employeeComplaint.create({
                data: {
                    tenantId: "tenant-default-001",
                    ticketCode: `GRV-${Date.now().toString(36).toUpperCase()}`,
                    complainantId: emp.id,
                    category: "workplace_environment",
                    severity: "medium",
                    subject: "HVAC Temperature Calibration in Engineering Bay 3",
                    description: "Excessive cooling in Bay 3 causing health concerns.",
                    incidentDate: new Date(),
                    status: "under_review",
                },
            }));
        console.log("SEEDED_COMPLAINT:", complaint.id, complaint.ticketCode);
    }
    finally {
        await prisma.$disconnect();
    }
}
if (require.main === module) {
    main().catch((err) => {
        console.error(err);
        process.exit(1);
    });
}
