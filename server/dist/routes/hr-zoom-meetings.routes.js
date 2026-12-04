"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrZoomMeetingsRouter = void 0;
const express_1 = require("express");
const auth_js_1 = require("../middleware/auth.js");
const tenant_context_middleware_js_1 = require("../middleware/tenant-context.middleware.js");
const hr_rbac_middleware_js_1 = require("../middleware/hr-rbac.middleware.js");
const prisma_js_1 = require("../prisma.js");
exports.hrZoomMeetingsRouter = (0, express_1.Router)();
// DEFECT-041: Allow tenant employees to read assigned Zoom meetings, but restrict creation/modification/deletion to HR/Admin/Manager
exports.hrZoomMeetingsRouter.use(auth_js_1.requireAuth, tenant_context_middleware_js_1.resolveTenantContext, (0, hr_rbac_middleware_js_1.requireHrOrAdmin)({
    allowReads: true,
    allowedPermissions: ["hrm.meetings", "meetings.manage", "zoom.manage"],
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required to manage Zoom meetings.",
}));
function computeEndTime(startTime, durationMinutes) {
    const parts = String(startTime || "10:00").split(":");
    const h = parseInt(parts[0] || "10", 10) || 0;
    const m = parseInt(parts[1] || "0", 10) || 0;
    const total = h * 60 + m + (Number(durationMinutes) || 30);
    const endH = Math.floor(total / 60) % 24;
    const endM = total % 60;
    return `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
}
function generatePasscode() {
    return String(Math.floor(100000 + Math.random() * 900000));
}
function formatZoomMeeting(m, empMap) {
    const startDateStr = m.startDate
        ? new Date(m.startDate).toISOString().split("T")[0]
        : new Date().toISOString().split("T")[0];
    const rawIds = Array.isArray(m.attendeeIds) ? m.attendeeIds : [];
    const attendees = rawIds
        .map((id) => empMap.get(String(id)))
        .filter(Boolean);
    return {
        id: m.id,
        topic: m.topic,
        title: m.topic,
        startDate: startDateStr,
        startTime: m.startTime || "10:00",
        endTime: computeEndTime(m.startTime || "10:00", m.durationMinutes || 30),
        durationMinutes: Number(m.durationMinutes || 30),
        passcode: m.passcode || "",
        description: m.description || "",
        status: String(m.status || "scheduled").toLowerCase(),
        attendeeIds: rawIds.map(String),
        attendees,
        hostName: m.hostName || "Company",
        hostEmail: m.hostEmail || "",
        hostAvatar: m.hostAvatar || null,
        zoomMeetingId: m.zoomMeetingId || "",
        joinUrl: m.joinUrl || "",
        startUrl: m.startUrl || "",
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
    };
}
async function buildEmployeeMap(tenantId) {
    const employees = await prisma_js_1.prisma.employee.findMany({
        where: { tenantId },
        select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            user: { select: { profile: { select: { avatarUrl: true } } } },
        },
    });
    const map = new Map();
    for (const e of employees) {
        map.set(e.id, {
            id: e.id,
            name: `${e.firstName} ${e.lastName}`.trim(),
            firstName: e.firstName,
            lastName: e.lastName,
            email: e.email,
            avatarUrl: e.user?.profile?.avatarUrl || null,
        });
    }
    return map;
}
exports.hrZoomMeetingsRouter.get("/", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const isAdmin = (0, hr_rbac_middleware_js_1.isHrOrAdminUser)(req, ["hrm.meetings", "meetings.manage", "zoom.manage"]);
        const [meetings, empMap] = await Promise.all([
            prisma_js_1.prisma.zoomMeeting.findMany({
                where: { tenantId },
                orderBy: [{ startDate: "asc" }, { startTime: "asc" }],
            }),
            buildEmployeeMap(tenantId),
        ]);
        let visibleMeetings = meetings;
        if (!isAdmin) {
            const callerEmp = await prisma_js_1.prisma.employee.findFirst({
                where: { tenantId, userId: req.user?.userId },
                select: { id: true, email: true },
            });
            const callerEmail = String(req.user?.email || callerEmp?.email || "").toLowerCase();
            visibleMeetings = meetings.filter((m) => {
                const attendees = Array.isArray(m.attendeeIds) ? m.attendeeIds.map(String) : [];
                const isAttendee = callerEmp ? attendees.includes(callerEmp.id) : false;
                const isHost = callerEmail && m.hostEmail ? m.hostEmail.toLowerCase() === callerEmail : false;
                return isAttendee || isHost;
            });
        }
        return res.json(visibleMeetings.map((m) => formatZoomMeeting(m, empMap)));
    }
    catch (err) {
        return res.status(500).json({ error: err.message });
    }
});
exports.hrZoomMeetingsRouter.post("/", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const { topic, title, startDate, startTime, durationMinutes, passcode, attendeeIds, description, status, } = req.body || {};
        const resolvedTopic = String(topic || title || "").trim();
        if (!resolvedTopic)
            return res.status(400).json({ error: "Meeting Title / Topic is required." });
        if (!startDate)
            return res.status(400).json({ error: "Start Date is required." });
        let hostName = req.user?.email?.split("@")[0] || "Company";
        let hostEmail = req.user?.email || "";
        let hostAvatar = null;
        if (req.user?.userId) {
            const me = await prisma_js_1.prisma.user.findUnique({
                where: { id: req.user.userId },
                select: { email: true, profile: { select: { fullName: true, avatarUrl: true } } },
            });
            if (me) {
                hostName = me.profile?.fullName || hostName;
                hostEmail = me.email || hostEmail;
                hostAvatar = me.profile?.avatarUrl || null;
            }
        }
        const cleanPasscode = passcode ? String(passcode).trim() : generatePasscode();
        const generatedMeetingNum = String(Math.floor(10000000000 + Math.random() * 89999999999));
        const created = await prisma_js_1.prisma.zoomMeeting.create({
            data: {
                tenantId,
                topic: resolvedTopic,
                startDate: new Date(startDate),
                startTime: String(startTime || "10:00").trim(),
                durationMinutes: Math.max(5, Number(durationMinutes) || 30),
                passcode: cleanPasscode,
                description: description ? String(description).trim() : null,
                status: status ? String(status).toLowerCase() : "scheduled",
                attendeeIds: Array.isArray(attendeeIds) ? attendeeIds.map(String) : [],
                hostName,
                hostEmail,
                hostAvatar,
                zoomMeetingId: generatedMeetingNum,
                joinUrl: `https://zoom.us/j/${generatedMeetingNum}?pwd=${cleanPasscode}`,
                startUrl: `https://zoom.us/s/${generatedMeetingNum}?pwd=${cleanPasscode}`,
            },
        });
        const empMap = await buildEmployeeMap(tenantId);
        return res.status(201).json(formatZoomMeeting(created, empMap));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrZoomMeetingsRouter.put("/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.zoomMeeting.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Zoom meeting not found." });
        const { topic, title, startDate, startTime, durationMinutes, passcode, attendeeIds, description, status, } = req.body || {};
        const updated = await prisma_js_1.prisma.zoomMeeting.update({
            where: { id: existing.id },
            data: {
                ...(topic || title ? { topic: String(topic || title).trim() } : {}),
                ...(startDate ? { startDate: new Date(startDate) } : {}),
                ...(startTime ? { startTime: String(startTime).trim() } : {}),
                ...(durationMinutes !== undefined
                    ? { durationMinutes: Math.max(5, Number(durationMinutes) || 30) }
                    : {}),
                ...(passcode !== undefined ? { passcode: String(passcode).trim() || null } : {}),
                ...(attendeeIds !== undefined
                    ? { attendeeIds: Array.isArray(attendeeIds) ? attendeeIds.map(String) : [] }
                    : {}),
                ...(description !== undefined
                    ? { description: description ? String(description).trim() : null }
                    : {}),
                ...(status ? { status: String(status).toLowerCase() } : {}),
            },
        });
        const empMap = await buildEmployeeMap(tenantId);
        return res.json(formatZoomMeeting(updated, empMap));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrZoomMeetingsRouter.patch("/:id/status", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.zoomMeeting.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Zoom meeting not found." });
        const nextStatus = String(req.body?.status || "scheduled").toLowerCase();
        if (!["scheduled", "started", "ended", "cancelled"].includes(nextStatus)) {
            return res.status(400).json({ error: "Invalid status value." });
        }
        const updated = await prisma_js_1.prisma.zoomMeeting.update({
            where: { id: existing.id },
            data: { status: nextStatus },
        });
        const empMap = await buildEmployeeMap(tenantId);
        return res.json(formatZoomMeeting(updated, empMap));
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
exports.hrZoomMeetingsRouter.delete("/:id", auth_js_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const existing = await prisma_js_1.prisma.zoomMeeting.findFirst({
            where: { id: req.params.id, tenantId },
        });
        if (!existing)
            return res.status(404).json({ error: "Zoom meeting not found." });
        await prisma_js_1.prisma.zoomMeeting.delete({ where: { id: existing.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ error: err.message });
    }
});
