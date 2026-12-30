"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assetService = exports.AssetService = void 0;
const tenant_context_1 = require("../context/tenant-context");
const outbox_service_1 = require("./outbox.service");
const audit_service_1 = require("./audit.service");
const client_1 = require("@prisma/client");
class AssetService {
    /**
     * 1. DASHBOARD & OVERVIEW
     */
    static async getOverview(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const [totalAssets, availableAssets, assignedAssets, maintenanceAssets, requests] = await Promise.all([
            db.asset.count({ where: { tenantId } }),
            db.asset.count({ where: { tenantId, status: "available" } }),
            db.asset.count({ where: { tenantId, status: "assigned" } }),
            db.asset.count({ where: { tenantId, status: "maintenance" } }),
            db.assetRequest.count({ where: { tenantId, status: "pending" } }),
        ]);
        const assetsWithPrice = await db.asset.findMany({
            where: { tenantId, purchasePrice: { not: null } },
            select: { purchasePrice: true },
        });
        const totalAssetValue = assetsWithPrice.reduce((sum, a) => sum + Number(a.purchasePrice || 0), 0);
        return {
            totalAssets,
            availableAssets,
            assignedAssets,
            maintenanceAssets,
            pendingRequests: requests,
            totalAssetValue,
            allocationRate: totalAssets > 0 ? Math.round((assignedAssets / totalAssets) * 100) : 0,
        };
    }
    /**
     * 2. CATEGORIES
     */
    static async listCategories(tenantId) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.assetCategory.findMany({
            where: { tenantId },
            include: { _count: { select: { assets: true } } },
            orderBy: { name: "asc" },
        });
    }
    static async createCategory(tenantId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        const slug = data.slug || data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        return await db.assetCategory.create({
            data: {
                tenantId,
                name: data.name,
                slug,
                description: data.description,
                prefix: data.prefix || "AST",
                icon: data.icon || "💻",
            },
        });
    }
    /**
     * 3. ASSET INVENTORY & LIFECYCLE
     */
    static async listAssets(tenantId, filters) {
        const db = (0, tenant_context_1.getTenantDb)();
        const where = { tenantId };
        if (filters?.category && filters.category !== "all") {
            where.category = filters.category;
        }
        if (filters?.status && filters.status !== "all") {
            where.status = filters.status;
        }
        if (filters?.search) {
            where.OR = [
                { name: { contains: filters.search, mode: "insensitive" } },
                { assetTag: { contains: filters.search, mode: "insensitive" } },
                { serialNumber: { contains: filters.search, mode: "insensitive" } },
            ];
        }
        return await db.asset.findMany({
            where,
            include: {
                categoryRel: { select: { id: true, name: true, prefix: true } },
                assignedEmployee: {
                    select: { id: true, firstName: true, lastName: true, employeeCode: true, email: true },
                },
                assignments: {
                    where: { status: "active" },
                    take: 1,
                    orderBy: { assignedAt: "desc" },
                },
            },
            orderBy: { createdAt: "desc" },
        });
    }
    static async createAsset(tenantId, actorId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        const assetTag = data.assetTag || `AST-${Date.now().toString().slice(-6)}`;
        const existingTag = await db.asset.findFirst({
            where: { tenantId, assetTag },
        });
        if (existingTag) {
            throw new Error(`Asset with tag '${assetTag}' already exists in this organization.`);
        }
        if (data.categoryId) {
            const cat = await db.assetCategory.findFirst({
                where: { id: data.categoryId, tenantId },
            });
            if (!cat) {
                throw new Error("Specified asset category does not exist in this organization.");
            }
        }
        const asset = await db.asset.create({
            data: {
                tenantId,
                assetTag,
                name: data.name,
                category: data.category || "General",
                categoryId: data.categoryId || null,
                brand: data.brand || null,
                model: data.model || null,
                serialNumber: data.serialNumber || null,
                purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : new Date(),
                purchasePrice: data.purchasePrice ? new client_1.Prisma.Decimal(data.purchasePrice) : null,
                vendor: data.vendor || null,
                condition: data.condition || "good",
                status: "available",
                location: data.location || "Headquarters",
                usefulLifeMonths: data.usefulLifeMonths ?? 36,
                salvageValue: data.salvageValue ? new client_1.Prisma.Decimal(data.salvageValue) : new client_1.Prisma.Decimal(0),
                depreciationMethod: data.depreciationMethod || "straight_line",
                notes: data.notes || null,
            },
        });
        await db.assetActivityLog.create({
            data: {
                tenantId,
                assetId: asset.id,
                actionType: "create",
                performedBy: actorId,
                details: `Asset '${asset.name}' registered with tag ${asset.assetTag}`,
            },
        });
        await audit_service_1.AuditService.record({
            tenantId,
            actorId,
            action: "asset.created",
            entityType: "Asset",
            entityId: asset.id,
            newValues: { assetTag: asset.assetTag, name: asset.name },
        });
        return asset;
    }
    static async assignAsset(tenantId, actorId, assetId, employeeId, expectedReturnDate, conditionOnAssign, notes) {
        const db = (0, tenant_context_1.getTenantDb)();
        const asset = await db.asset.findUnique({ where: { id: assetId } });
        if (!asset || asset.tenantId !== tenantId) {
            throw new Error("Asset not found.");
        }
        if (asset.status !== "available") {
            throw new Error(`Asset cannot be assigned. Current status is '${asset.status}'.`);
        }
        const employee = await db.employee.findUnique({ where: { id: employeeId } });
        if (!employee || employee.tenantId !== tenantId) {
            throw new Error("Target employee not found.");
        }
        const assignment = await db.$transaction(async (tx) => {
            const newAssignment = await tx.assetAssignment.create({
                data: {
                    assetId,
                    employeeId,
                    departmentId: employee.departmentId || null,
                    targetType: "employee",
                    quantity: 1,
                    assignedAt: new Date(),
                    expectedReturnDate: expectedReturnDate ? new Date(expectedReturnDate) : null,
                    conditionOnAssign: conditionOnAssign || asset.condition || "good",
                    status: "active",
                    notes: notes || null,
                },
            });
            await tx.asset.update({
                where: { id: assetId },
                data: {
                    status: "assigned",
                    assignedEmployeeId: employeeId,
                    assignedAt: new Date(),
                },
            });
            await tx.assetActivityLog.create({
                data: {
                    tenantId,
                    assetId,
                    actionType: "assign",
                    performedBy: actorId,
                    details: `Assigned to ${employee.firstName} ${employee.lastName} (${employee.employeeCode || employee.email})`,
                },
            });
            return newAssignment;
        });
        await outbox_service_1.OutboxService.publish({
            tenantId,
            eventType: "asset.assigned",
            entityType: "Asset",
            entityId: asset.id,
            payload: { employeeId, assetTag: asset.assetTag, assetName: asset.name },
        });
        return assignment;
    }
    static async acknowledgeAsset(tenantId, assignmentId, employeeId, signature) {
        const db = (0, tenant_context_1.getTenantDb)();
        const assignment = await db.assetAssignment.findUnique({
            where: { id: assignmentId },
            include: { asset: true },
        });
        if (!assignment || assignment.employeeId !== employeeId) {
            throw new Error("Unauthorized asset assignment sign-off.");
        }
        return await db.assetAssignment.update({
            where: { id: assignmentId },
            data: {
                acknowledgedAt: new Date(),
                acknowledgementSignature: signature,
            },
        });
    }
    static async returnAsset(tenantId, actorId, assignmentId, conditionOnReturn, notes) {
        const db = (0, tenant_context_1.getTenantDb)();
        const assignment = await db.assetAssignment.findUnique({
            where: { id: assignmentId },
            include: { asset: true },
        });
        if (!assignment || assignment.asset.tenantId !== tenantId) {
            throw new Error("Assignment record not found.");
        }
        const updatedAssignment = await db.$transaction(async (tx) => {
            const res = await tx.assetAssignment.update({
                where: { id: assignmentId },
                data: {
                    status: "returned",
                    returnedAt: new Date(),
                    conditionOnReturn: conditionOnReturn || "good",
                    notes: notes || assignment.notes,
                },
            });
            await tx.asset.update({
                where: { id: assignment.assetId },
                data: {
                    status: "available",
                    assignedEmployeeId: null,
                    assignedAt: null,
                    condition: conditionOnReturn || assignment.asset.condition,
                },
            });
            await tx.assetActivityLog.create({
                data: {
                    tenantId,
                    assetId: assignment.assetId,
                    actionType: "return",
                    performedBy: actorId,
                    details: `Asset returned with condition '${conditionOnReturn || "good"}'`,
                },
            });
            return res;
        });
        return updatedAssignment;
    }
    /**
     * 3B. ASSET TRANSFER CUSTODY TRANSITION & HISTORY (FIX-060)
     */
    static async transferAsset(tenantId, actorId, assetId, toEmployeeId, conditionOnTransfer, notes, dbOverride) {
        const db = dbOverride || (0, tenant_context_1.getTenantDb)();
        const asset = await db.asset.findFirst({ where: { id: assetId, tenantId } });
        if (!asset || asset.tenantId !== tenantId) {
            const err = new Error("Asset not found in this organization.");
            err.statusCode = 404;
            throw err;
        }
        if (asset.status !== "assigned" || !asset.assignedEmployeeId) {
            const err = new Error("Only currently assigned assets can be transferred. Assign the asset first.");
            err.statusCode = 400;
            throw err;
        }
        if (asset.assignedEmployeeId === toEmployeeId) {
            const err = new Error("Destination employee already holds custody of this asset.");
            err.statusCode = 400;
            throw err;
        }
        const [fromEmployee, toEmployee] = await Promise.all([
            db.employee.findFirst({ where: { id: asset.assignedEmployeeId, tenantId } }),
            db.employee.findFirst({ where: { id: toEmployeeId, tenantId } }),
        ]);
        if (!toEmployee || toEmployee.tenantId !== tenantId) {
            const err = new Error("Target employee not found in this organization.");
            err.statusCode = 404;
            throw err;
        }
        const now = new Date();
        const fromEmployeeId = asset.assignedEmployeeId;
        const result = await db.$transaction(async (tx) => {
            const activeAssignment = await tx.assetAssignment.findFirst({
                where: { assetId, status: "active" },
                orderBy: { assignedAt: "desc" },
            });
            if (activeAssignment) {
                await tx.assetAssignment.update({
                    where: { id: activeAssignment.id },
                    data: {
                        status: "transferred",
                        returnedAt: now,
                        conditionOnReturn: conditionOnTransfer || asset.condition || "good",
                        notes: notes ? `Transferred to ${toEmployee.firstName} ${toEmployee.lastName}: ${notes}` : activeAssignment.notes,
                    },
                });
            }
            const newAssignment = await tx.assetAssignment.create({
                data: {
                    assetId,
                    employeeId: toEmployeeId,
                    departmentId: toEmployee.departmentId || null,
                    targetType: "employee",
                    quantity: 1,
                    assignedAt: now,
                    conditionOnAssign: conditionOnTransfer || asset.condition || "good",
                    status: "active",
                    notes: notes || `Transferred from ${fromEmployee ? `${fromEmployee.firstName} ${fromEmployee.lastName}` : fromEmployeeId}`,
                },
            });
            const updatedAsset = await tx.asset.update({
                where: { id: assetId },
                data: {
                    status: "assigned",
                    assignedEmployeeId: toEmployeeId,
                    assignedAt: now,
                    condition: conditionOnTransfer || asset.condition,
                },
            });
            await tx.assetActivityLog.create({
                data: {
                    tenantId,
                    assetId,
                    actionType: "transfer",
                    performedBy: actorId,
                    details: `Custody transferred from ${fromEmployee ? `${fromEmployee.firstName} ${fromEmployee.lastName}` : fromEmployeeId} (${fromEmployeeId}) to ${toEmployee.firstName} ${toEmployee.lastName} (${toEmployeeId})${notes ? ` — ${notes}` : ""}`,
                },
            });
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId,
                action: "ASSET_CUSTODY_TRANSFERRED",
                entityType: "Asset",
                entityId: assetId,
                oldState: { assignedEmployeeId: fromEmployeeId },
                newState: { assignedEmployeeId: toEmployeeId, assignmentId: newAssignment.id, condition: conditionOnTransfer || asset.condition },
            }, tx);
            return { asset: updatedAsset, assignment: newAssignment, fromEmployeeId, toEmployeeId };
        });
        return result;
    }
    static async getTransferHistory(tenantId, assetId, dbOverride) {
        const db = dbOverride || (0, tenant_context_1.getTenantDb)();
        const asset = await db.asset.findFirst({ where: { id: assetId, tenantId }, select: { id: true, assetTag: true, name: true } });
        if (!asset) {
            const err = new Error("Asset not found.");
            err.statusCode = 404;
            throw err;
        }
        const [assignments, logs] = await Promise.all([
            db.assetAssignment.findMany({
                where: { assetId },
                include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
                orderBy: { assignedAt: "desc" },
            }),
            db.assetActivityLog.findMany({
                where: { tenantId, assetId, actionType: { in: ["assign", "transfer", "return", "fnf_recovery"] } },
                orderBy: { createdAt: "desc" },
            }),
        ]);
        return { asset, assignments, logs };
    }
    /**
     * 3C. IDEMPOTENT FULL & FINAL ASSET RECOVERY DEDUCTION (FIX-060)
     */
    static async applyFnfAssetRecovery(tenantId, actorId, params, dbOverride) {
        const db = dbOverride || (0, tenant_context_1.getTenantDb)();
        const [exitRec, asset] = await Promise.all([
            db.employeeExit.findFirst({ where: { id: params.exitId, tenantId } }),
            db.asset.findFirst({ where: { id: params.assetId, tenantId } }),
        ]);
        if (!exitRec) {
            const err = new Error("Employee exit record not found.");
            err.statusCode = 404;
            throw err;
        }
        if (!asset) {
            const err = new Error("Asset not found.");
            err.statusCode = 404;
            throw err;
        }
        if (asset.assignedEmployeeId && asset.assignedEmployeeId !== exitRec.employeeId) {
            const err = new Error("Asset is not assigned to the exiting employee.");
            err.statusCode = 403;
            throw err;
        }
        const ledgerKey = `${exitRec.id}:${asset.id}`;
        const existingLedger = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "fnf_asset_recoveries",
                key: ledgerKey,
            },
        });
        if (existingLedger) {
            const err = new Error("Asset recovery deduction has already been applied to this Full & Final settlement.");
            err.statusCode = 409;
            err.code = "DUPLICATE_ASSET_RECOVERY";
            throw err;
        }
        // Derive book value via WDV/configured depreciation method if explicit recoveryAmount isn't specified
        const dep = this.computeDepreciationValues(asset);
        const amount = Math.round(Number(params.recoveryAmount ?? dep.currentBookValue) * 100) / 100;
        if (!Number.isFinite(amount) || amount <= 0) {
            const err = new Error("Recovery amount must be a positive number.");
            err.statusCode = 400;
            throw err;
        }
        return await db.$transaction(async (tx) => {
            const currentFnf = Number(exitRec.fnfSettlementAmount || 0);
            const nextFnf = Math.round((currentFnf - amount) * 100) / 100;
            const noteLine = `[Asset Recovery ${asset.assetTag}]: -INR ${amount} (${params.reason || "Unreturned/damaged asset"})`;
            const combinedNotes = exitRec.financeNotes ? `${exitRec.financeNotes}\n${noteLine}` : noteLine;
            const updatedExit = await tx.employeeExit.update({
                where: { id: exitRec.id },
                data: {
                    fnfSettlementAmount: new client_1.Prisma.Decimal(nextFnf),
                    financeNotes: combinedNotes,
                },
            });
            const ledger = await tx.setting.create({
                data: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    group: "fnf_asset_recoveries",
                    key: ledgerKey,
                    valueType: "json",
                    valueJson: {
                        exitId: exitRec.id,
                        employeeId: exitRec.employeeId,
                        assetId: asset.id,
                        assetTag: asset.assetTag,
                        recoveryAmount: amount,
                        bookValueAtRecovery: dep.currentBookValue,
                        depreciationMethod: dep.method,
                        reason: params.reason,
                        appliedBy: actorId,
                        appliedAt: new Date().toISOString(),
                    },
                },
            });
            await tx.assetActivityLog.create({
                data: {
                    tenantId,
                    assetId: asset.id,
                    actionType: "fnf_recovery",
                    performedBy: actorId,
                    details: `[exit:${exitRec.id}] F&F recovery deduction of INR ${amount} (${params.reason})`,
                },
            });
            await audit_service_1.AuditService.logMutation({
                tenantId,
                actorId,
                action: "ASSET_FNF_RECOVERY_DEDUCTED",
                entityType: "EmployeeExit",
                entityId: exitRec.id,
                oldState: { fnfSettlementAmount: currentFnf },
                newState: { fnfSettlementAmount: nextFnf, assetId: asset.id, recoveryAmount: amount },
            }, tx);
            return {
                exitId: exitRec.id,
                assetId: asset.id,
                recoveryAmount: amount,
                previousFnfAmount: currentFnf,
                updatedFnfAmount: nextFnf,
                ledgerId: ledger.id,
                exit: updatedExit,
            };
        });
    }
    /**
     * 4. DEPRECIATION CALCULATION ENGINE (SLM & Written Down Value / Declining Balance — FIX-060)
     */
    static computeDepreciationValues(asset, asOfDate = new Date()) {
        const purchasePrice = Math.max(0, Number(asset.purchasePrice || 0));
        const salvageValue = Math.max(0, Math.min(purchasePrice, Number(asset.salvageValue || 0)));
        const usefulLifeMonths = Math.max(1, Number(asset.usefulLifeMonths || 36));
        const usefulLifeYears = usefulLifeMonths / 12;
        const purchaseDate = asset.purchaseDate ? new Date(asset.purchaseDate) : asOfDate;
        const monthsElapsed = Math.max(0, Math.min(usefulLifeMonths, (asOfDate.getFullYear() - purchaseDate.getFullYear()) * 12 +
            (asOfDate.getMonth() - purchaseDate.getMonth())));
        const yearsElapsed = monthsElapsed / 12;
        const rawMethod = String(asset.depreciationMethod || "straight_line")
            .toLowerCase()
            .trim()
            .replace(/[\s-]+/g, "_");
        const method = rawMethod === "wdv" || rawMethod === "written_down_value" || rawMethod === "declining_balance" || rawMethod === "reducing_balance"
            ? "wdv"
            : rawMethod === "double_declining" || rawMethod === "double_declining_balance"
                ? "double_declining"
                : "straight_line";
        const depreciableBase = Math.max(0, purchasePrice - salvageValue);
        let totalAccumulatedDepreciation = 0;
        let currentBookValue = purchasePrice;
        let annualRate = 0;
        let monthlyDepreciation = 0;
        if (method === "wdv" || method === "double_declining") {
            // Documented WDV formula: r = 1 - (salvage / cost)^(1/n) when salvage > 0, else existing 1.5/n or 2/n declining multiplier
            if (method === "wdv" && purchasePrice > 0 && salvageValue > 0 && salvageValue < purchasePrice) {
                annualRate = 1 - Math.pow(salvageValue / purchasePrice, 1 / Math.max(usefulLifeYears, 1 / 12));
            }
            else {
                const multiplier = method === "double_declining" ? 2 : 1.5;
                annualRate = Math.min(1, multiplier / Math.max(usefulLifeYears, 1));
            }
            currentBookValue = Math.max(salvageValue, purchasePrice * Math.pow(1 - annualRate, yearsElapsed));
            totalAccumulatedDepreciation = Math.min(depreciableBase, Math.max(0, purchasePrice - currentBookValue));
            monthlyDepreciation = (currentBookValue * annualRate) / 12;
        }
        else {
            annualRate = usefulLifeYears > 0 ? 1 / usefulLifeYears : 0;
            monthlyDepreciation = depreciableBase / usefulLifeMonths;
            totalAccumulatedDepreciation = Math.min(depreciableBase, monthlyDepreciation * monthsElapsed);
            currentBookValue = Math.max(salvageValue, purchasePrice - totalAccumulatedDepreciation);
        }
        return {
            method,
            annualRatePct: Math.round(annualRate * 10000) / 100,
            purchasePrice: Math.round(purchasePrice * 100) / 100,
            salvageValue: Math.round(salvageValue * 100) / 100,
            usefulLifeMonths,
            monthsElapsed,
            monthlyDepreciation: Math.round(monthlyDepreciation * 100) / 100,
            totalAccumulatedDepreciation: Math.round(totalAccumulatedDepreciation * 100) / 100,
            currentBookValue: Math.round(currentBookValue * 100) / 100,
        };
    }
    static async calculateDepreciation(tenantId, assetId, dbOverride) {
        const db = dbOverride || (0, tenant_context_1.getTenantDb)();
        const asset = await db.asset.findFirst({ where: { id: assetId, tenantId } });
        if (!asset || asset.tenantId !== tenantId) {
            throw new Error("Asset not found.");
        }
        const now = new Date();
        const calc = this.computeDepreciationValues(asset, now);
        const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const schedule = await db.assetDepreciationSchedule.create({
            data: {
                tenantId,
                assetId,
                fiscalYear: now.getFullYear(),
                period,
                startingBookValue: new client_1.Prisma.Decimal(calc.purchasePrice),
                depreciationAmount: new client_1.Prisma.Decimal(calc.totalAccumulatedDepreciation),
                endingBookValue: new client_1.Prisma.Decimal(calc.currentBookValue),
            },
        });
        return {
            assetId,
            assetName: asset.name,
            ...calc,
            schedule,
        };
    }
    static async listDepreciationSchedules(tenantId, assetId) {
        const db = (0, tenant_context_1.getTenantDb)();
        const where = { tenantId };
        if (assetId)
            where.assetId = assetId;
        return await db.assetDepreciationSchedule.findMany({
            where,
            include: { asset: { select: { id: true, name: true, assetTag: true, category: true } } },
            orderBy: { calculationDate: "desc" },
        });
    }
    /**
     * 5. REQUESTS & MAINTENANCE
     */
    static async requestAsset(tenantId, employeeId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.assetRequest.create({
            data: {
                tenantId,
                employeeId,
                categoryName: data.categoryName,
                itemName: data.itemName,
                quantity: data.quantity ?? 1,
                purpose: data.purpose,
                priority: data.priority || "medium",
                status: "pending",
            },
        });
    }
    static async reviewAssetRequest(tenantId, actorId, requestId, status, adminNotes) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.assetRequest.update({
            where: { id: requestId },
            data: {
                status,
                adminNotes,
                reviewedAt: new Date(),
                reviewedBy: actorId,
            },
        });
    }
    static async createMaintenance(tenantId, assetId, data) {
        const db = (0, tenant_context_1.getTenantDb)();
        const maintenance = await db.assetMaintenance.create({
            data: {
                assetId,
                serviceType: data.serviceType || "corrective",
                vendor: data.vendor || null,
                cost: data.cost ? new client_1.Prisma.Decimal(data.cost) : new client_1.Prisma.Decimal(0),
                issueDescription: data.issueDescription,
                nextServiceDate: data.nextServiceDate ? new Date(data.nextServiceDate) : null,
                status: "in_progress",
            },
        });
        await db.asset.update({
            where: { id: assetId },
            data: { status: "maintenance" },
        });
        return maintenance;
    }
    static async completeMaintenance(tenantId, maintenanceId, resolutionDetails) {
        const db = (0, tenant_context_1.getTenantDb)();
        const maintenance = await db.assetMaintenance.update({
            where: { id: maintenanceId },
            data: {
                status: "completed",
                resolutionDetails: resolutionDetails || "Servicing and maintenance completed successfully.",
            },
        });
        await db.asset.update({
            where: { id: maintenance.assetId },
            data: { status: "available" },
        });
        return maintenance;
    }
    static async getEmployeeAssets(tenantId, employeeId) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.assetAssignment.findMany({
            where: { employeeId, status: "active" },
            include: {
                asset: {
                    include: { categoryRel: true },
                },
            },
            orderBy: { assignedAt: "desc" },
        });
    }
    static async getEmployeeRequests(tenantId, employeeId) {
        const db = (0, tenant_context_1.getTenantDb)();
        return await db.assetRequest.findMany({
            where: { tenantId, employeeId },
            orderBy: { requestedAt: "desc" },
        });
    }
}
exports.AssetService = AssetService;
exports.assetService = AssetService;
