"use strict";
/**
 * FIX-063 (GAP-055): Authorized Custom Report Builder, Export & Scheduled Email Dispatch
 *
 * Security & operational guarantees:
 * - Strictly allowlisted entity sources and non-PII/authorized columns (never exposes password hashes,
 *   encrypted Aadhaar/PAN/bank blobs, or cross-tenant rows).
 * - Tenant isolation enforced on every query via mandatory `tenantId` predicate.
 * - Hard row limits (default 50, preview max 200, export max 2000) to prevent unbounded memory dumps.
 * - RFC-4180 CSV with spreadsheet formula-injection neutralization + real PDF generation via `pdfkit`.
 * - Scheduled delivery via existing durable `EmailOutboxService` with idempotency keys.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.REPORT_ENTITY_CATALOG = void 0;
exports.validateReportSpec = validateReportSpec;
exports.runCustomReportQuery = runCustomReportQuery;
exports.renderCustomReportCsv = renderCustomReportCsv;
exports.renderCustomReportPdf = renderCustomReportPdf;
exports.dispatchScheduledCustomReports = dispatchScheduledCustomReports;
const pdfkit_1 = __importDefault(require("pdfkit"));
const email_outbox_service_1 = require("../email-outbox.service");
exports.REPORT_ENTITY_CATALOG = {
    employees: {
        label: "Employees Roster",
        description: "Authorized directory, department, status, and joining metadata.",
        fields: [
            { key: "employeeCode", label: "Employee Code", type: "string", sortable: true },
            { key: "fullName", label: "Full Name", type: "string", sortable: true },
            { key: "email", label: "Work Email", type: "string", sortable: true },
            { key: "departmentName", label: "Department", type: "string" },
            { key: "position", label: "Position / Title", type: "string", sortable: true },
            { key: "employmentType", label: "Employment Type", type: "string", sortable: true },
            { key: "status", label: "Status", type: "string", sortable: true },
            { key: "dateOfJoining", label: "Date of Joining", type: "date", sortable: true },
        ],
    },
    attendance: {
        label: "Attendance Logs",
        description: "Daily check-in, check-out, work hours, and punch statuses.",
        fields: [
            { key: "date", label: "Date", type: "date", sortable: true },
            { key: "employeeName", label: "Employee", type: "string" },
            { key: "employeeCode", label: "Employee Code", type: "string" },
            { key: "status", label: "Attendance Status", type: "string", sortable: true },
            { key: "checkIn", label: "Check In", type: "date", sortable: true },
            { key: "checkOut", label: "Check Out", type: "date", sortable: true },
            { key: "workHours", label: "Work Hours", type: "number", sortable: true },
        ],
    },
    leaves: {
        label: "Leave Applications",
        description: "Leave requests, durations, approval states, and dates.",
        fields: [
            { key: "employeeName", label: "Employee", type: "string" },
            { key: "leaveType", label: "Leave Type", type: "string" },
            { key: "startDate", label: "Start Date", type: "date", sortable: true },
            { key: "endDate", label: "End Date", type: "date", sortable: true },
            { key: "totalDays", label: "Days", type: "number", sortable: true },
            { key: "status", label: "Status", type: "string", sortable: true },
            { key: "createdAt", label: "Applied On", type: "date", sortable: true },
        ],
    },
    assets: {
        label: "IT & Workplace Assets",
        description: "Inventory tags, categories, assignment custody, and valuation.",
        fields: [
            { key: "assetTag", label: "Asset Tag", type: "string", sortable: true },
            { key: "name", label: "Asset Name", type: "string", sortable: true },
            { key: "category", label: "Category", type: "string", sortable: true },
            { key: "status", label: "Status", type: "string", sortable: true },
            { key: "condition", label: "Condition", type: "string" },
            { key: "purchasePrice", label: "Purchase Price", type: "number", sortable: true },
            { key: "assignedTo", label: "Assigned Employee", type: "string" },
        ],
    },
    helpdesk: {
        label: "Helpdesk & SLA Tickets",
        description: "Support requests, priorities, SLA targets, and CSAT ratings.",
        fields: [
            { key: "ticketCode", label: "Ticket Code", type: "string", sortable: true },
            { key: "subject", label: "Subject", type: "string", sortable: true },
            { key: "category", label: "Category", type: "string", sortable: true },
            { key: "priority", label: "Priority", type: "string", sortable: true },
            { key: "status", label: "Status", type: "string", sortable: true },
            { key: "slaHours", label: "SLA (hrs)", type: "number", sortable: true },
            { key: "csatRating", label: "CSAT Rating", type: "number", sortable: true },
            { key: "createdAt", label: "Created At", type: "date", sortable: true },
        ],
    },
};
function validateReportSpec(spec) {
    const source = String(spec.entitySource || "").trim().toLowerCase();
    const catalogEntry = exports.REPORT_ENTITY_CATALOG[source];
    if (!catalogEntry) {
        throw new Error(`Unsupported report entitySource "${spec.entitySource}". Allowed: ${Object.keys(exports.REPORT_ENTITY_CATALOG).join(", ")}.`);
    }
    const allowedMap = new Map(catalogEntry.fields.map((f) => [f.key, f]));
    const requested = Array.isArray(spec.selectedFields) && spec.selectedFields.length > 0
        ? spec.selectedFields
        : catalogEntry.fields.map((f) => f.key);
    const columns = [];
    for (const key of requested) {
        const field = allowedMap.get(String(key));
        if (!field) {
            throw new Error(`Unauthorized or unknown field "${key}" for source "${source}".`);
        }
        if (!columns.some((c) => c.key === field.key)) {
            columns.push(field);
        }
    }
    return { entitySource: source, columns };
}
function fmtDate(val) {
    if (!val)
        return "";
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? String(val) : d.toISOString().slice(0, 10);
}
function pickColumns(row, columns) {
    const out = {};
    for (const col of columns) {
        out[col.key] = row[col.key] ?? "";
    }
    return out;
}
async function runCustomReportQuery(tenantId, spec, db) {
    if (!tenantId)
        throw new Error("Tenant context is required.");
    const { entitySource, columns } = validateReportSpec(spec);
    const maxCap = Math.min(2000, Math.max(1, Number(spec.maxLimit ?? 200)));
    const pageSize = Math.min(maxCap, Math.max(1, Math.round(Number(spec.pageSize ?? 50))));
    const page = Math.max(1, Math.round(Number(spec.page ?? 1)));
    const skip = (page - 1) * pageSize;
    const sortDir = spec.sortDir === "asc" ? "asc" : "desc";
    const filters = spec.filters || {};
    let total = 0;
    let mapped = [];
    if (entitySource === "employees") {
        const where = { tenantId };
        if (filters.status && filters.status !== "all")
            where.status = String(filters.status);
        if (filters.search) {
            const q = String(filters.search).trim();
            where.OR = [
                { firstName: { contains: q, mode: "insensitive" } },
                { lastName: { contains: q, mode: "insensitive" } },
                { employeeCode: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
            ];
        }
        const allowedSort = {
            employeeCode: { employeeCode: sortDir },
            fullName: { firstName: sortDir },
            email: { email: sortDir },
            position: { position: sortDir },
            employmentType: { employmentType: sortDir },
            status: { status: sortDir },
            dateOfJoining: { hireDate: sortDir },
        };
        const orderBy = (spec.sortBy && allowedSort[spec.sortBy]) || { createdAt: "desc" };
        const [count, items] = await Promise.all([
            db.employee.count({ where }),
            db.employee.findMany({
                where,
                select: {
                    employeeCode: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    position: true,
                    employmentType: true,
                    status: true,
                    hireDate: true,
                    department: { select: { name: true } },
                },
                orderBy,
                skip,
                take: pageSize,
            }),
        ]);
        total = count;
        mapped = items.map((e) => pickColumns({
            employeeCode: e.employeeCode || "",
            fullName: `${e.firstName || ""} ${e.lastName || ""}`.trim(),
            email: e.email || "",
            departmentName: e.department?.name || "",
            position: e.position || "",
            employmentType: e.employmentType || "",
            status: e.status || "",
            dateOfJoining: fmtDate(e.hireDate),
        }, columns));
    }
    else if (entitySource === "attendance") {
        const where = { tenantId };
        if (filters.status && filters.status !== "all")
            where.status = String(filters.status);
        if (filters.dateFrom || filters.dateTo) {
            where.date = {};
            if (filters.dateFrom)
                where.date.gte = new Date(filters.dateFrom);
            if (filters.dateTo)
                where.date.lte = new Date(filters.dateTo);
        }
        const [count, items] = await Promise.all([
            db.attendance.count({ where }),
            db.attendance.findMany({
                where,
                select: {
                    date: true,
                    status: true,
                    checkIn: true,
                    checkOut: true,
                    workHours: true,
                    employee: { select: { firstName: true, lastName: true, employeeCode: true } },
                },
                orderBy: { date: sortDir },
                skip,
                take: pageSize,
            }),
        ]);
        total = count;
        mapped = items.map((a) => pickColumns({
            date: fmtDate(a.date),
            employeeName: `${a.employee?.firstName || ""} ${a.employee?.lastName || ""}`.trim(),
            employeeCode: a.employee?.employeeCode || "",
            status: a.status || "",
            checkIn: a.checkIn ? new Date(a.checkIn).toISOString() : "",
            checkOut: a.checkOut ? new Date(a.checkOut).toISOString() : "",
            workHours: Number(a.workHours ?? 0),
        }, columns));
    }
    else if (entitySource === "leaves") {
        const where = { tenantId };
        if (filters.status && filters.status !== "all")
            where.status = String(filters.status);
        if (filters.dateFrom || filters.dateTo) {
            where.startDate = {};
            if (filters.dateFrom)
                where.startDate.gte = new Date(filters.dateFrom);
            if (filters.dateTo)
                where.startDate.lte = new Date(filters.dateTo);
        }
        const [count, items] = await Promise.all([
            db.leaveRequest.count({ where }),
            db.leaveRequest.findMany({
                where,
                select: {
                    startDate: true,
                    endDate: true,
                    days: true,
                    status: true,
                    createdAt: true,
                    leaveType: { select: { name: true } },
                    employee: { select: { firstName: true, lastName: true } },
                },
                orderBy: { createdAt: sortDir },
                skip,
                take: pageSize,
            }),
        ]);
        total = count;
        mapped = items.map((l) => pickColumns({
            employeeName: `${l.employee?.firstName || ""} ${l.employee?.lastName || ""}`.trim(),
            leaveType: l.leaveType?.name || "",
            startDate: fmtDate(l.startDate),
            endDate: fmtDate(l.endDate),
            totalDays: Number(l.days ?? 0),
            status: l.status || "",
            createdAt: fmtDate(l.createdAt),
        }, columns));
    }
    else if (entitySource === "assets") {
        const where = { tenantId };
        if (filters.status && filters.status !== "all")
            where.status = String(filters.status);
        if (filters.category && filters.category !== "all")
            where.category = String(filters.category);
        if (filters.search) {
            where.OR = [
                { name: { contains: String(filters.search), mode: "insensitive" } },
                { assetTag: { contains: String(filters.search), mode: "insensitive" } },
            ];
        }
        const [count, items] = await Promise.all([
            db.asset.count({ where }),
            db.asset.findMany({
                where,
                select: {
                    assetTag: true,
                    name: true,
                    category: true,
                    status: true,
                    condition: true,
                    purchasePrice: true,
                    assignedEmployee: { select: { firstName: true, lastName: true } },
                },
                orderBy: { createdAt: sortDir },
                skip,
                take: pageSize,
            }),
        ]);
        total = count;
        mapped = items.map((a) => pickColumns({
            assetTag: a.assetTag || "",
            name: a.name || "",
            category: a.category || "",
            status: a.status || "",
            condition: a.condition || "",
            purchasePrice: Number(a.purchasePrice ?? 0),
            assignedTo: a.assignedEmployee
                ? `${a.assignedEmployee.firstName || ""} ${a.assignedEmployee.lastName || ""}`.trim()
                : "Unassigned",
        }, columns));
    }
    else if (entitySource === "helpdesk") {
        const where = { tenantId };
        if (filters.status && filters.status !== "all")
            where.status = String(filters.status);
        if (filters.priority && filters.priority !== "all")
            where.priority = String(filters.priority);
        if (filters.category && filters.category !== "all")
            where.category = String(filters.category);
        const [count, items] = await Promise.all([
            db.helpdeskTicket.count({ where }),
            db.helpdeskTicket.findMany({
                where,
                select: {
                    ticketCode: true,
                    subject: true,
                    category: true,
                    priority: true,
                    status: true,
                    slaHours: true,
                    csatRating: true,
                    createdAt: true,
                },
                orderBy: { createdAt: sortDir },
                skip,
                take: pageSize,
            }),
        ]);
        total = count;
        mapped = items.map((t) => pickColumns({
            ticketCode: t.ticketCode || "",
            subject: t.subject || "",
            category: t.category || "",
            priority: t.priority || "",
            status: t.status || "",
            slaHours: Number(t.slaHours ?? 24),
            csatRating: t.csatRating ?? "",
            createdAt: fmtDate(t.createdAt),
        }, columns));
    }
    return {
        entitySource,
        columns,
        rows: mapped,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
}
/**
 * Neutralizes CSV formula injection (`=`, `+`, `-`, `@`) and encodes RFC-4180 CSV.
 */
function renderCustomReportCsv(result) {
    const escapeCell = (raw) => {
        let s = raw === null || raw === undefined ? "" : String(raw);
        if (/^[=+\-@\t\r]/.test(s)) {
            s = `'${s}`;
        }
        if (/[",\r\n]/.test(s)) {
            return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
    };
    const header = result.columns.map((c) => escapeCell(c.label)).join(",");
    const lines = result.rows.map((r) => result.columns.map((c) => escapeCell(r[c.key])).join(","));
    return [header, ...lines].join("\r\n");
}
/**
 * Renders a real PDF buffer using `pdfkit` from live report rows.
 */
async function renderCustomReportPdf(result, title) {
    return new Promise((resolve, reject) => {
        const doc = new pdfkit_1.default({ margin: 36, size: "A4", layout: "landscape" });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        doc.fontSize(15).font("Helvetica-Bold").text(title || "MasterHRMS Custom Report");
        doc
            .fontSize(9)
            .font("Helvetica")
            .fillColor("#475569")
            .text(`Source: ${result.entitySource.toUpperCase()} | Rows Exported: ${result.rows.length} of ${result.total} | Generated: ${new Date().toISOString()}`);
        doc.moveDown(0.8);
        const colWidth = Math.max(60, Math.floor((doc.page.width - 72) / Math.max(1, result.columns.length)));
        const startX = 36;
        let y = doc.y;
        const drawRow = (values, isHeader = false) => {
            if (y > doc.page.height - 60) {
                doc.addPage();
                y = 36;
            }
            doc.font(isHeader ? "Helvetica-Bold" : "Helvetica").fontSize(isHeader ? 8.5 : 8);
            doc.fillColor(isHeader ? "#0f172a" : "#334155");
            values.forEach((v, i) => {
                doc.text(String(v ?? "").slice(0, 40), startX + i * colWidth, y, {
                    width: colWidth - 6,
                    ellipsis: true,
                    lineBreak: false,
                });
            });
            y += isHeader ? 18 : 15;
            if (isHeader) {
                doc
                    .moveTo(startX, y - 4)
                    .lineTo(doc.page.width - 36, y - 4)
                    .strokeColor("#cbd5e1")
                    .stroke();
            }
        };
        drawRow(result.columns.map((c) => c.label), true);
        if (result.rows.length === 0) {
            doc.font("Helvetica-Oblique").fontSize(9).fillColor("#64748b").text("No matching records found.", startX, y + 4);
        }
        else {
            for (const row of result.rows) {
                drawRow(result.columns.map((c) => String(row[c.key] ?? "")));
            }
        }
        doc.end();
    });
}
/**
 * Dispatches scheduled ReportDefinitions via durable `EmailOutboxService` with idempotency keys.
 */
async function dispatchScheduledCustomReports(opts) {
    const queueEmail = opts.queueEmailFn || email_outbox_service_1.EmailOutboxService.queueEmail.bind(email_outbox_service_1.EmailOutboxService);
    const scheduled = await opts.db.reportDefinition.findMany({
        where: {
            ...(opts.tenantId ? { tenantId: opts.tenantId } : {}),
            isActive: true,
            scheduleCron: { not: null },
        },
        take: 200,
    });
    const bucket = new Date().toISOString().slice(0, 13); // hourly idempotency bucket
    let dispatched = 0;
    let errors = 0;
    for (const def of scheduled) {
        const recipients = Array.isArray(def.recipientsJson)
            ? def.recipientsJson.map((r) => String(r || "").trim()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
            : [];
        if (recipients.length === 0)
            continue;
        try {
            const result = await runCustomReportQuery(def.tenantId, {
                entitySource: def.entitySource,
                selectedFields: Array.isArray(def.selectedFieldsJson) ? def.selectedFieldsJson : undefined,
                filters: (def.filtersJson && typeof def.filtersJson === "object" ? def.filtersJson : {}),
                page: 1,
                pageSize: 500,
                maxLimit: 500,
            }, opts.db);
            const csv = renderCustomReportCsv(result);
            for (const to of recipients) {
                await queueEmail({
                    tenantId: def.tenantId,
                    to,
                    subject: `[Scheduled Report] ${def.name} (${result.rows.length} rows)`,
                    text: `Scheduled MasterHRMS report "${def.name}" (${result.entitySource}).\nRows: ${result.rows.length} of ${result.total}.\n\nCSV Preview:\n${csv.slice(0, 8000)}`,
                    html: `<p>Scheduled MasterHRMS report <strong>${def.name}</strong> (${result.entitySource}).</p><p>Rows exported: <strong>${result.rows.length}</strong> of ${result.total}.</p><pre style="font-size:11px;background:#f8fafc;padding:10px;border:1px solid #e2e8f0;overflow:auto;">${csv.slice(0, 8000).replace(/</g, "&lt;")}</pre>`,
                    eventType: "report.scheduled_dispatch",
                    idempotencyKey: `sched-report:${def.id}:${to}:${bucket}`,
                    metadata: {
                        reportDefinitionId: def.id,
                        attachmentFilename: `${def.name.replace(/[^a-zA-Z0-9_-]+/g, "_")}.csv`,
                        csvContentBase64: Buffer.from(csv, "utf8").toString("base64"),
                    },
                });
                dispatched++;
            }
        }
        catch (err) {
            errors++;
            console.warn(`[CustomReportBuilder] Scheduled dispatch failed for report ${def.id}:`, err?.message || err);
        }
    }
    return {
        job: "reports.scheduled_dispatch",
        status: dispatched > 0 ? "dispatched" : scheduled.length > 0 ? "schedules_checked_no_recipients" : "no_schedules_pending",
        scheduledCount: scheduled.length,
        dispatched,
        errors,
    };
}
