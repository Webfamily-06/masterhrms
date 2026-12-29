/**
 * FIX-057 (GAP-049): ATS Extensions — Secure PDF/DOCX Resume Parser, Manpower Requisition Approval,
 * and Indian Offer Letter CTC Breakup PDF Generator (zero paid external APIs).
 */

import { Router, Response } from "express";
import multer from "multer";
import PDFDocument from "pdfkit";
import mammoth from "mammoth";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireHrOrAdmin } from "../middleware/hr-rbac.middleware";
import { getTenantDb } from "../context/tenant-context";
import { AuditService } from "../services/audit.service";
import {
  buildIndianOfferCtcBreakup,
  parseResumePlainText,
} from "../services/recruitment/ats-helpers.service";
import { dispatchLifecycleNotification } from "../services/recruitment-lifecycle-notifications.service";

export const atsWave4ExtensionsRouter = Router();
atsWave4ExtensionsRouter.use(requireAuth, resolveTenantContext);

const requireRecruiterOrHr = requireHrOrAdmin({
  allowedPermissions: ["hrm.recruitment.manage", "hrm.recruitment.view", "hrm.candidates.manage"],
  deniedMessage: "Forbidden: Recruitment or HR Administrator privileges required.",
});

const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB
const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES },
});

const DANGEROUS_EXT_RE = /\.(exe|bat|cmd|sh|js|mjs|cjs|html|htm|svg|php|ps1|vbs|dll|scr)$/i;

export function detectResumeFileType(
  buffer: Buffer,
  fileName: string,
  mimeType?: string
): { valid: boolean; kind?: "pdf" | "docx" | "txt"; error?: string } {
  const cleanName = String(fileName || "").trim();
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "Resume file is empty." };
  }
  if (buffer.length > MAX_RESUME_BYTES) {
    return { valid: false, error: "Resume file exceeds the 5 MB limit." };
  }
  if (DANGEROUS_EXT_RE.test(cleanName)) {
    return { valid: false, error: "Blocked executable or script file extension." };
  }

  const lowerName = cleanName.toLowerCase();
  const lowerMime = String(mimeType || "").toLowerCase();

  // PDF magic bytes: %PDF-
  const isPdfMagic = buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if (lowerName.endsWith(".pdf") || lowerMime === "application/pdf") {
    if (!isPdfMagic) {
      return { valid: false, error: "Invalid or corrupted PDF file (missing %PDF header)." };
    }
    return { valid: true, kind: "pdf" };
  }

  // DOCX magic bytes: ZIP PK\x03\x04
  const isZipMagic =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
  if (
    lowerName.endsWith(".docx") ||
    lowerMime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    if (!isZipMagic) {
      return { valid: false, error: "Invalid or corrupted DOCX archive." };
    }
    return { valid: true, kind: "docx" };
  }

  if (lowerName.endsWith(".txt") || lowerMime === "text/plain") {
    // Reject binary null-byte payloads masquerading as plain text
    if (buffer.includes(0x00)) {
      return { valid: false, error: "Binary payload rejected for plain-text resume." };
    }
    return { valid: true, kind: "txt" };
  }

  return { valid: false, error: "Unsupported resume format. Upload a valid PDF, DOCX, or TXT file." };
}

export async function extractTextFromResumeBuffer(
  buffer: Buffer,
  kind: "pdf" | "docx" | "txt"
): Promise<string> {
  if (kind === "txt") {
    return buffer.toString("utf8");
  }
  if (kind === "docx") {
    const res = await mammoth.extractRawText({ buffer });
    return String(res?.value || "");
  }
  // PDF via pdf-parse (supports v1 default function or v2 PDFParse class)
  const pdfMod: any = await import("pdf-parse");
  if (typeof pdfMod?.PDFParse === "function") {
    const parser = new pdfMod.PDFParse({ data: buffer });
    try {
      const out = await parser.getText();
      return String(out?.text || "");
    } finally {
      if (typeof parser.destroy === "function") await parser.destroy().catch(() => {});
    }
  }
  const fn = typeof pdfMod === "function" ? pdfMod : pdfMod?.default;
  if (typeof fn === "function") {
    const out = await fn(buffer);
    return String(out?.text || "");
  }
  throw new Error("PDF parser runtime unavailable.");
}

// 1. POST /parse-resume — Secure PDF/DOCX/TXT resume extraction (editable pre-save review)
atsWave4ExtensionsRouter.post(
  "/parse-resume",
  requireRecruiterOrHr,
  resumeUpload.single("resume"),
  async (req: AuthRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: "No resume file uploaded (field name: 'resume')." });
      }
      const typeCheck = detectResumeFileType(file.buffer, file.originalname, file.mimetype);
      if (!typeCheck.valid || !typeCheck.kind) {
        return res.status(400).json({ error: typeCheck.error, code: "INVALID_RESUME_FILE" });
      }

      let extractedText = "";
      try {
        extractedText = await extractTextFromResumeBuffer(file.buffer, typeCheck.kind);
      } catch (parseErr: any) {
        return res.status(400).json({
          error: "Could not read text from the uploaded resume file. The document may be corrupt or encrypted.",
          code: "CORRUPT_RESUME_FILE",
          detail: parseErr?.message,
        });
      }

      const parsed = parseResumePlainText(extractedText);
      const firstNonEmptyLine = extractedText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.length >= 2 && l.length <= 80 && !l.includes("@") && !/\d{6,}/.test(l));

      return res.json({
        success: true,
        advisory: true,
        fileType: typeCheck.kind,
        fileName: file.originalname,
        parsed: {
          suggestedName: firstNonEmptyLine || null,
          ...parsed,
        },
        extractedTextPreview: extractedText.slice(0, 1500),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Resume parsing failed." });
    }
  }
);

// 2. POST /offers/ctc-pdf — Generates real downloadable Indian Offer Letter + CTC Breakup PDF
atsWave4ExtensionsRouter.post(
  "/offers/ctc-pdf",
  requireRecruiterOrHr,
  async (req: AuthRequest, res: Response) => {
    try {
      const {
        candidateName,
        roleTitle,
        annualCtcInr,
        joiningDate,
        companyName,
        metroHra = true,
        pfCapped = true,
      } = req.body || {};

      const annual = Number(annualCtcInr);
      if (!candidateName || !roleTitle || !Number.isFinite(annual) || annual <= 0) {
        return res.status(400).json({
          error: "candidateName, roleTitle, and positive annualCtcInr are required.",
        });
      }

      const breakup = buildIndianOfferCtcBreakup(annual, {
        metroHra: Boolean(metroHra),
        pfCapped: Boolean(pfCapped),
      });

      const doc = new PDFDocument({ size: "A4", margin: 50 });
      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      const finished = new Promise<Buffer>((resolve, reject) => {
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
      });

      doc.fontSize(18).text(String(companyName || "MasterHRMS Organization"), { align: "left" });
      doc.moveDown(0.3);
      doc.fontSize(13).text("Offer of Employment & Compensation Structure", { underline: true });
      doc.moveDown(0.8);
      doc.fontSize(10).text(`Candidate Name: ${String(candidateName).trim()}`);
      doc.text(`Offered Role: ${String(roleTitle).trim()}`);
      if (joiningDate) doc.text(`Expected Joining Date: ${String(joiningDate).slice(0, 10)}`);
      doc.text(`Annual CTC: INR ${breakup.annualCtcInr.toLocaleString("en-IN")}`);
      doc.moveDown(1);

      doc.fontSize(11).text("Itemized CTC Breakdown (INR)", { underline: true });
      doc.moveDown(0.4);
      doc.fontSize(10);
      for (const comp of breakup.components) {
        doc.text(
          `${comp.name} (${comp.code}): Monthly INR ${comp.monthlyInr.toLocaleString("en-IN")} | Annual INR ${comp.annualInr.toLocaleString("en-IN")}`
        );
      }
      doc.moveDown(0.5);
      doc.text(`Total Monthly Gross: INR ${breakup.grossMonthlyInr.toLocaleString("en-IN")}`);
      doc.text(`Employer Statutory Contributions (Monthly): INR ${breakup.employerStatutoryMonthlyInr.toLocaleString("en-IN")}`);
      doc.text(`Total Monthly CTC: INR ${breakup.monthlyCtcInr.toLocaleString("en-IN")}`);
      doc.end();

      const pdfBuffer = await finished;
      const safeSlug = String(candidateName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "offer";

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="offer-ctc-${safeSlug}.pdf"`);
      return res.send(pdfBuffer);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to generate Offer CTC PDF." });
    }
  }
);

// 3. Manpower Requisition Approval Workflow (GET / POST / PATCH decision)
atsWave4ExtensionsRouter.get("/requisitions", requireRecruiterOrHr, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb(req);
    const status = req.query.status ? String(req.query.status) : undefined;
    const rows = await db.manpowerRequisition.findMany({
      where: { tenantId, ...(status && status !== "all" ? { status } : {}) },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return res.json({ success: true, data: rows });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load manpower requisitions." });
  }
});

atsWave4ExtensionsRouter.post("/requisitions", requireRecruiterOrHr, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const db = getTenantDb(req);
    const {
      roleTitle,
      departmentId,
      branchId,
      designationId,
      openingsCount = 1,
      targetAnnualCtc = 0,
      justification,
      requisitionType = "new_budgeted",
    } = req.body || {};

    if (!roleTitle || String(roleTitle).trim().length < 2) {
      return res.status(400).json({ error: "roleTitle is required." });
    }
    const count = Math.max(1, Math.min(500, Number(openingsCount) || 1));
    const ctc = Math.max(0, Number(targetAnnualCtc) || 0);
    const requisitionCode = `REQ-${Date.now().toString(36).toUpperCase().slice(-6)}`;

    const created = await db.manpowerRequisition.create({
      data: {
        tenantId,
        requisitionCode,
        roleTitle: String(roleTitle).trim(),
        departmentId: departmentId || null,
        branchId: branchId || null,
        designationId: designationId || null,
        openingsCount: count,
        targetAnnualCtc: ctc,
        requisitionType: String(requisitionType || "new_budgeted"),
        justification: justification ? String(justification).trim() : null,
        requestedById: req.user?.userId || null,
        status: "pending_approval",
      },
    });
    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      action: "MANPOWER_REQUISITION_CREATED",
      entityType: "ManpowerRequisition",
      entityId: created.id,
      newState: { requisitionCode, roleTitle: created.roleTitle, openingsCount: count },
    }).catch(() => {});
    // FIX-076: Post-commit durable lifecycle notification
    dispatchLifecycleNotification(
      {
        tenantId,
        event: "requisition.submitted",
        entityId: created.id,
        recipientEmail: req.body?.approverEmail || req.user?.email,
        recipientUserId: req.user?.userId,
        context: { requisitionCode, jobTitle: created.roleTitle },
      },
      { db }
    ).catch(() => {});
    return res.status(201).json({ success: true, data: created });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create requisition." });
  }
});

atsWave4ExtensionsRouter.patch(
  "/requisitions/:id/decision",
  requireRecruiterOrHr,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const db = getTenantDb(req);
      const decision = String(req.body?.decision || "").trim().toLowerCase();
      if (decision !== "approved" && decision !== "rejected") {
        return res.status(400).json({ error: "decision must be 'approved' or 'rejected'." });
      }
      const existing = await db.manpowerRequisition.findFirst({
        where: { id: req.params.id, tenantId },
      });
      if (!existing) {
        return res.status(404).json({ error: "Manpower requisition not found." });
      }
      const updated = await db.manpowerRequisition.update({
        where: { id: existing.id },
        data: {
          status: decision,
          approvedBy: req.user?.userId || null,
          approvedAt: new Date(),
        },
      });
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId,
        action: `MANPOWER_REQUISITION_${decision.toUpperCase()}`,
        entityType: "ManpowerRequisition",
        entityId: updated.id,
        oldState: { status: existing.status },
        newState: { status: decision },
      }).catch(() => {});
      // FIX-076: Post-commit requisition decision lifecycle notification
      dispatchLifecycleNotification(
        {
          tenantId,
          event: decision === "approved" ? "requisition.approved" : "requisition.rejected",
          entityId: updated.id,
          recipientEmail: req.body?.requesterEmail || req.user?.email,
          recipientUserId: existing.requestedById || undefined,
          context: { requisitionCode: existing.requisitionCode, jobTitle: existing.roleTitle },
        },
        { db }
      ).catch(() => {});
      return res.json({ success: true, data: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Failed to update requisition decision." });
    }
  }
);
