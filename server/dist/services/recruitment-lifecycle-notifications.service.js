"use strict";
/**
 * FIX-076 (GAP-068): 19 Candidate-to-Employee Lifecycle Notification Triggers
 *
 * Uses durable `EmailOutboxService` with deterministic idempotency keys + optional
 * tenant-scoped in-app notifications. Always called AFTER transaction commit so
 * uncommitted transactions never trigger external emails.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.LIFECYCLE_NOTIFICATION_EVENTS = void 0;
exports.dispatchLifecycleNotification = dispatchLifecycleNotification;
const email_outbox_service_1 = require("./email-outbox.service");
exports.LIFECYCLE_NOTIFICATION_EVENTS = [
    "requisition.submitted",
    "requisition.approved",
    "requisition.rejected",
    "job.published",
    "application.received",
    "candidate.shortlisted",
    "candidate.rejected",
    "interview.scheduled",
    "interview.rescheduled",
    "interview.feedback_submitted",
    "offer.approval_requested",
    "offer.released",
    "offer.accepted",
    "offer.declined",
    "preboarding.invite_sent",
    "preboarding.document_verified",
    "preboarding.bgv_status_updated",
    "employee.converted_welcome",
    "probation.confirmed",
];
const EVENT_TEMPLATES = {
    "requisition.submitted": (c) => ({
        subject: `Manpower Requisition Submitted: ${c.jobTitle || c.requisitionCode || "New Role"}`,
        headline: "New Requisition Awaiting Approval",
        body: `A manpower requisition (${c.requisitionCode || c.jobTitle || "Role"}) has been submitted for approval. ${c.details || ""}`.trim(),
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "requisition.approved": (c) => ({
        subject: `Requisition Approved: ${c.jobTitle || c.requisitionCode || "Role"}`,
        headline: "Requisition Approved",
        body: `Your manpower requisition for ${c.jobTitle || c.requisitionCode || "the requested role"} has been approved and is ready for publishing.`,
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "requisition.rejected": (c) => ({
        subject: `Requisition Rejected: ${c.jobTitle || c.requisitionCode || "Role"}`,
        headline: "Requisition Not Approved",
        body: `The manpower requisition for ${c.jobTitle || c.requisitionCode || "the requested role"} was rejected. ${c.details || ""}`.trim(),
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "job.published": (c) => ({
        subject: `Job Opening Published: ${c.jobTitle || "Position"}`,
        headline: "Job Opening Is Live",
        body: `The approved job opening "${c.jobTitle || "Position"}" is now published on the careers portal.`,
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "application.received": (c) => ({
        subject: `Application Received — ${c.jobTitle || "Career Opportunity"}`,
        headline: "We Received Your Application",
        body: `Dear ${c.candidateName || c.recipientName || "Applicant"}, thank you for applying for ${c.jobTitle || "our open position"}. Our hiring team will review your profile shortly.`,
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "candidate.shortlisted": (c) => ({
        subject: `Shortlisted for ${c.jobTitle || "Next Round"}`,
        headline: "Profile Shortlisted",
        body: `Congratulations ${c.candidateName || c.recipientName || ""}! Your application for ${c.jobTitle || "the role"} has been shortlisted for the next stage.`,
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "candidate.rejected": (c) => ({
        subject: `Update on Your Application — ${c.jobTitle || "Role"}`,
        headline: "Application Status Update",
        body: `Dear ${c.candidateName || c.recipientName || "Applicant"}, thank you for your interest in ${c.jobTitle || "the role"}. At this time we have decided to move forward with other candidates.`,
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "interview.scheduled": (c) => ({
        subject: `Interview Scheduled: ${c.jobTitle || "Position"} (${c.interviewDate || "Upcoming"})`,
        headline: "Interview Confirmed",
        body: `An interview for ${c.candidateName || "candidate"} (${c.jobTitle || "Role"}) is scheduled for ${c.interviewDate || "the confirmed slot"}. ${c.details || ""}`.trim(),
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "interview.rescheduled": (c) => ({
        subject: `Interview Rescheduled: ${c.jobTitle || "Position"}`,
        headline: "Interview Timing Updated",
        body: `The interview for ${c.candidateName || "candidate"} (${c.jobTitle || "Role"}) has been rescheduled to ${c.interviewDate || "a new slot"}.`,
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "interview.feedback_submitted": (c) => ({
        subject: `Interview Scorecard Submitted: ${c.candidateName || "Candidate"}`,
        headline: "Interview Evaluation Completed",
        body: `Interview feedback has been submitted for ${c.candidateName || "candidate"} (${c.jobTitle || "Role"}). ${c.details || ""}`.trim(),
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "offer.approval_requested": (c) => ({
        subject: `Offer Approval Required: ${c.candidateName || "Candidate"}`,
        headline: "Offer Pending Sign-Off",
        body: `Offer ${c.offerCode || ""} for ${c.candidateName || "candidate"} (${c.jobTitle || "Role"}) requires approval before release.`,
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "offer.released": (c) => ({
        subject: `Formal Offer of Employment — ${c.jobTitle || "Role"}`,
        headline: "Your Offer Letter Is Ready",
        body: `Dear ${c.candidateName || c.recipientName || "Candidate"}, we are pleased to release your offer (${c.offerCode || ""}) for ${c.jobTitle || "the role"}. Please review and accept before the expiry date.`,
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "offer.accepted": (c) => ({
        subject: `Offer Accepted: ${c.candidateName || "Candidate"} (${c.jobTitle || "Role"})`,
        headline: "Offer Accepted by Candidate",
        body: `${c.candidateName || "Candidate"} has formally accepted offer ${c.offerCode || ""} for ${c.jobTitle || "the role"}. Preboarding can now begin.`,
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "offer.declined": (c) => ({
        subject: `Offer Declined: ${c.candidateName || "Candidate"}`,
        headline: "Candidate Declined Offer",
        body: `${c.candidateName || "Candidate"} declined offer ${c.offerCode || ""} for ${c.jobTitle || "the role"}. ${c.details || ""}`.trim(),
        module: "recruitment",
        linkTo: "/hr/recruitment",
    }),
    "preboarding.invite_sent": (c) => ({
        subject: `Welcome to Preboarding — Complete Your Joining Checklist`,
        headline: "Preboarding Portal Activated",
        body: `Dear ${c.candidateName || c.recipientName || "New Hire"}, please upload your identity, education, and bank verification documents ahead of your joining date.`,
        module: "onboarding",
        linkTo: "/hr/onboarding",
    }),
    "preboarding.document_verified": (c) => ({
        subject: `Preboarding Document Verified`,
        headline: "Document Verification Updated",
        body: `Your preboarding document verification status has been updated for ${c.candidateName || c.recipientName || "your onboarding profile"}. ${c.details || ""}`.trim(),
        module: "onboarding",
        linkTo: "/hr/onboarding",
    }),
    "preboarding.bgv_status_updated": (c) => ({
        subject: `Background Verification (BGV) Status Update`,
        headline: "BGV Milestone Updated",
        body: `Background verification status for ${c.candidateName || "candidate"} has been updated. ${c.details || ""}`.trim(),
        module: "onboarding",
        linkTo: "/hr/onboarding",
    }),
    "employee.converted_welcome": (c) => ({
        subject: `Welcome Aboard! Your Employee ID (${c.employeeCode || "New Hire"}) Is Active`,
        headline: "Welcome to the Team",
        body: `Welcome ${c.candidateName || c.recipientName || ""}! Your employee profile (${c.employeeCode || ""}) is now active and Day-1 induction tasks are assigned.`,
        module: "onboarding",
        linkTo: "/me",
    }),
    "probation.confirmed": (c) => ({
        subject: `Employment Confirmation — Congratulations ${c.recipientName || c.candidateName || ""}`,
        headline: "Probation Period Confirmed",
        body: `Congratulations! Your probation period has been successfully completed and your employment (${c.employeeCode || ""}) is officially confirmed.`,
        module: "lifecycle",
        linkTo: "/me",
    }),
};
async function dispatchLifecycleNotification(input, deps) {
    const builder = EVENT_TEMPLATES[input.event];
    if (!builder) {
        throw new Error(`Unsupported lifecycle notification event: ${String(input.event)}`);
    }
    const tpl = builder(input.context || {});
    const email = input.recipientEmail ? String(input.recipientEmail).trim().toLowerCase() : "";
    const idempotencyKey = `lifecycle:${input.event}:${input.tenantId}:${input.entityId}:${email || input.recipientUserId || "anon"}${input.idempotencySuffix ? `:${input.idempotencySuffix}` : ""}`;
    let emailResult = null;
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        const queueEmail = deps?.queueEmail || email_outbox_service_1.EmailOutboxService.queueEmail.bind(email_outbox_service_1.EmailOutboxService);
        emailResult = await queueEmail({
            tenantId: input.tenantId,
            to: email,
            subject: tpl.subject,
            text: tpl.body,
            html: `<div style="font-family:sans-serif;line-height:1.5"><h3>${tpl.headline}</h3><p>${tpl.body}</p></div>`,
            eventType: `lifecycle.${input.event}`,
            idempotencyKey,
            metadata: { entityId: input.entityId, event: input.event },
        });
    }
    let inAppCreated = false;
    if (input.recipientUserId && deps?.db?.notification?.create) {
        const existing = deps.db.notification.findFirst
            ? await deps.db.notification.findFirst({
                where: {
                    tenantId: input.tenantId,
                    userId: input.recipientUserId,
                    module: tpl.module,
                    title: tpl.subject,
                },
                select: { id: true },
            })
            : null;
        if (!existing) {
            await deps.db.notification.create({
                data: {
                    tenantId: input.tenantId,
                    userId: input.recipientUserId,
                    module: tpl.module,
                    channel: "IN_APP",
                    title: tpl.subject,
                    body: tpl.body,
                    linkTo: tpl.linkTo,
                    metadataJson: { event: input.event, entityId: input.entityId, idempotencyKey },
                },
            });
            inAppCreated = true;
        }
    }
    return {
        event: input.event,
        idempotencyKey,
        emailQueued: Boolean(emailResult?.queued),
        isDuplicateEmail: Boolean(emailResult?.isDuplicate),
        inAppCreated,
    };
}
