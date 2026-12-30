"use strict";
/**
 * FIX-056 (GAP-048): Department Parent-Child Circular Hierarchy Guard
 * Prevents self-parenting, cross-tenant parent/head linking, and multi-hop cycles (A -> B -> C -> A).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectDepartmentCycle = detectDepartmentCycle;
exports.validateDepartmentHierarchyMiddleware = validateDepartmentHierarchyMiddleware;
const tenant_context_1 = require("../context/tenant-context");
function detectDepartmentCycle(departmentId, proposedParentId, parentLookup) {
    if (!proposedParentId)
        return { hasCycle: false };
    if (proposedParentId === departmentId) {
        return { hasCycle: true, reason: "A department cannot be its own parent." };
    }
    const visited = new Set([departmentId]);
    let cursor = proposedParentId;
    let guard = 0;
    while (cursor && guard < 100) {
        if (visited.has(cursor)) {
            return {
                hasCycle: true,
                reason: "Circular department hierarchy detected. Choose a parent outside this department's subtree.",
            };
        }
        visited.add(cursor);
        cursor = parentLookup.get(cursor) ?? null;
        guard++;
    }
    return { hasCycle: false };
}
async function validateDepartmentHierarchyMiddleware(req, res, next) {
    const method = req.method.toUpperCase();
    if (method !== "POST" && method !== "PUT" && method !== "PATCH") {
        return next();
    }
    const tenantId = req.user?.tenantId;
    if (!tenantId || !req.body || typeof req.body !== "object")
        return next();
    const rawParentId = req.body.parentId;
    const rawHeadId = req.body.headEmployeeId;
    if (rawParentId === "")
        req.body.parentId = null;
    if (rawHeadId === "")
        req.body.headEmployeeId = null;
    const parentId = req.body.parentId ? String(req.body.parentId).trim() : null;
    const headEmployeeId = req.body.headEmployeeId ? String(req.body.headEmployeeId).trim() : null;
    const currentId = req.params?.id ? String(req.params.id) : null;
    try {
        const db = (0, tenant_context_1.getTenantDb)(req);
        if (parentId) {
            const allDepts = await db.department.findMany({
                where: { tenantId },
                select: { id: true, parentId: true },
            });
            const parentExists = allDepts.some((d) => d.id === parentId);
            if (!parentExists) {
                return res.status(400).json({
                    error: "Selected parent department does not exist in this organization.",
                    code: "INVALID_PARENT_DEPARTMENT",
                });
            }
            if (currentId) {
                const lookup = new Map(allDepts.map((d) => [d.id, d.parentId ?? null]));
                const cycle = detectDepartmentCycle(currentId, parentId, lookup);
                if (cycle.hasCycle) {
                    return res.status(400).json({
                        error: cycle.reason,
                        code: "CIRCULAR_DEPARTMENT_HIERARCHY",
                    });
                }
            }
        }
        if (headEmployeeId) {
            const emp = await db.employee.findFirst({
                where: { id: headEmployeeId, tenantId },
                select: { id: true },
            });
            if (!emp) {
                return res.status(400).json({
                    error: "Selected department head does not belong to this organization.",
                    code: "INVALID_DEPARTMENT_HEAD",
                });
            }
        }
        return next();
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to validate department hierarchy." });
    }
}
