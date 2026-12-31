import { Router, Request, Response, NextFunction } from "express";
import { prisma, rawPrisma } from "../prisma";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import {
  requireHrAdminGuard,
  isHrAdminActor,
  resolveActorEmployee,
} from "../middleware/domain-rbac.middleware";
import crypto from "crypto";
import { calculateAnnualTDS } from "../services/payroll-engine.service";
import { getStatutoryFormData } from "../services/statutory-form-data.service";
import { HtmlSanitizerService } from "../services/security/html-sanitizer.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const FORM_SHARE_SETTING_GROUP = "form_share_tokens";

const PUBLIC_FORM_EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const PUBLIC_FORM_EVENT_HANDLER_REGEX =
  /\b(?:onerror|onload|onclick|ondblclick|onmouseover|onmouseenter|onmouseleave|onmousemove|onmousedown|onmouseup|onfocus|onblur|onsubmit|onchange|oninput|onkeydown|onkeyup|onkeypress|ontoggle|onanimationstart|onanimationend|ontransitionend|onpointerover|onpointerenter|onwheel|onscroll|onauxclick|oncontextmenu)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const PUBLIC_FORM_DANGEROUS_SCHEME_REGEX = /\b(?:javascript|vbscript)\s*:/gi;

function getPublicDb() {
  return rawPrisma || prisma;
}

function sha256FormTokenHex(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function timingSafeEqualFormHex(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length || a.length % 2 !== 0) return false;
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Sanitizes untrusted public form text/textarea inputs via HtmlSanitizerService
 * and strips all HTML markup, inline DOM event handlers (e.g. onerror=), and scriptable URIs.
 */
export function sanitizeFormPlainText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const sanitizedHtml = HtmlSanitizerService.sanitizeTemplateHtml(raw, {
    allowIframes: false,
  });
  return sanitizedHtml
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/gi, " ")
    .replace(/&lt;\s*\/?\s*[a-z][^&]*$/gi, "")
    .replace(PUBLIC_FORM_EVENT_HANDLER_REGEX, "")
    .replace(PUBLIC_FORM_DANGEROUS_SCHEME_REGEX, "")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ParsedFormFieldConfig {
  choices: string[];
  min?: number;
  max?: number;
  maxLength?: number;
}

export function parseFormFieldConfig(field: any): ParsedFormFieldConfig {
  const result: ParsedFormFieldConfig = { choices: [] };
  const rawOptions = field?.options;

  if (Array.isArray(rawOptions)) {
    result.choices = rawOptions.map((item) => String(item).trim()).filter(Boolean);
  } else if (typeof rawOptions === "string" && rawOptions.trim().length > 0) {
    const trimmed = rawOptions.trim();
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          result.choices = parsed.map((item) => String(item).trim()).filter(Boolean);
        } else if (parsed && typeof parsed === "object") {
          const list = Array.isArray(parsed.choices)
            ? parsed.choices
            : Array.isArray(parsed.options)
              ? parsed.options
              : [];
          result.choices = list.map((item: any) => String(item).trim()).filter(Boolean);
          if (typeof parsed.min === "number" && Number.isFinite(parsed.min)) {
            result.min = parsed.min;
          }
          if (typeof parsed.max === "number" && Number.isFinite(parsed.max)) {
            result.max = parsed.max;
          }
          if (typeof parsed.maxLength === "number" && Number.isFinite(parsed.maxLength)) {
            result.maxLength = parsed.maxLength;
          }
        }
      } catch {
        result.choices = trimmed
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
      }
    } else {
      result.choices = trimmed
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }

  if (typeof field?.min === "number" && Number.isFinite(field.min)) {
    result.min = field.min;
  }
  if (typeof field?.max === "number" && Number.isFinite(field.max)) {
    result.max = field.max;
  }
  if (typeof field?.maxLength === "number" && Number.isFinite(field.maxLength)) {
    result.maxLength = field.maxLength;
  }

  return result;
}

export interface PublicFormValidationError {
  fieldId: string;
  label: string;
  code:
    | "REQUIRED_FIELD"
    | "INVALID_TYPE"
    | "INVALID_EMAIL"
    | "INVALID_NUMBER"
    | "NUMBER_OUT_OF_RANGE"
    | "INVALID_OPTION"
    | "INVALID_BOOLEAN"
    | "INVALID_DATE"
    | "INVALID_URL"
    | "MAX_LENGTH_EXCEEDED";
  message: string;
}

export interface SanitizedPublicFormResult {
  valid: boolean;
  errors: PublicFormValidationError[];
  entries: Array<{ fieldId: string; fieldLabel: string; value: string }>;
  sanitizedMap: Record<string, string>;
}

/**
 * Validates and sanitizes public form responses against defined FormField schemas.
 * Enforces required checks, email format, number range, select option allowlists,
 * and strips XSS payloads from text/textarea values via HtmlSanitizerService.
 */
export function validateAndSanitizePublicAnswers(
  fields: any[],
  rawAnswers: unknown
): SanitizedPublicFormResult {
  const answersMap: Record<string, unknown> = {};
  if (Array.isArray(rawAnswers)) {
    for (const item of rawAnswers) {
      if (item && typeof item === "object" && typeof (item as any).fieldId === "string") {
        answersMap[(item as any).fieldId] = (item as any).value;
      }
    }
  } else if (rawAnswers && typeof rawAnswers === "object") {
    Object.assign(answersMap, rawAnswers as Record<string, unknown>);
  }

  const errors: PublicFormValidationError[] = [];
  const entries: Array<{ fieldId: string; fieldLabel: string; value: string }> = [];
  const sanitizedMap: Record<string, string> = {};

  for (const field of fields) {
    const fieldId = String(field.id);
    const label = sanitizeFormPlainText(field.label) || "Field";
    const fieldType = String(field.fieldType || "short_text").toLowerCase().trim();
    const isRequired = Boolean(field.isRequired);
    const config = parseFormFieldConfig(field);
    const rawVal = answersMap[fieldId];

    const isMissingRaw =
      rawVal === undefined ||
      rawVal === null ||
      (typeof rawVal === "string" && rawVal.trim().length === 0) ||
      (Array.isArray(rawVal) && rawVal.length === 0);

    if (fieldType === "email") {
      if (isMissingRaw) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      if (typeof rawVal !== "string") {
        errors.push({ fieldId, label, code: "INVALID_TYPE", message: `${label} must be a string.` });
        continue;
      }
      const cleanEmail = sanitizeFormPlainText(rawVal).toLowerCase();
      if (!cleanEmail) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      if (!PUBLIC_FORM_EMAIL_REGEX.test(cleanEmail)) {
        errors.push({
          fieldId,
          label,
          code: "INVALID_EMAIL",
          message: `${label} must be a valid email address.`,
        });
        continue;
      }
      entries.push({ fieldId, fieldLabel: label, value: cleanEmail });
      sanitizedMap[fieldId] = cleanEmail;
      continue;
    }

    if (
      fieldType === "number" ||
      fieldType === "numeric" ||
      fieldType === "integer" ||
      fieldType === "decimal" ||
      fieldType === "currency" ||
      fieldType === "rating" ||
      fieldType === "scale"
    ) {
      if (isMissingRaw) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      if (typeof rawVal === "boolean" || typeof rawVal === "object") {
        errors.push({
          fieldId,
          label,
          code: "INVALID_NUMBER",
          message: `${label} must be a valid number.`,
        });
        continue;
      }
      const parsedNum = Number(rawVal);
      if (!Number.isFinite(parsedNum)) {
        errors.push({
          fieldId,
          label,
          code: "INVALID_NUMBER",
          message: `${label} must be a valid number.`,
        });
        continue;
      }
      if (fieldType === "integer" && !Number.isInteger(parsedNum)) {
        errors.push({
          fieldId,
          label,
          code: "INVALID_NUMBER",
          message: `${label} must be a whole integer.`,
        });
        continue;
      }

      const minVal =
        config.min !== undefined
          ? config.min
          : fieldType === "rating" || fieldType === "scale"
            ? 1
            : undefined;
      const maxVal =
        config.max !== undefined
          ? config.max
          : fieldType === "rating" || fieldType === "scale"
            ? 5
            : undefined;

      if (minVal !== undefined && parsedNum < minVal) {
        errors.push({
          fieldId,
          label,
          code: "NUMBER_OUT_OF_RANGE",
          message: `${label} must be at least ${minVal}.`,
        });
        continue;
      }
      if (maxVal !== undefined && parsedNum > maxVal) {
        errors.push({
          fieldId,
          label,
          code: "NUMBER_OUT_OF_RANGE",
          message: `${label} must be at most ${maxVal}.`,
        });
        continue;
      }

      const valueStr = String(parsedNum);
      entries.push({ fieldId, fieldLabel: label, value: valueStr });
      sanitizedMap[fieldId] = valueStr;
      continue;
    }

    if (
      fieldType === "select" ||
      fieldType === "dropdown" ||
      fieldType === "radio" ||
      fieldType === "single_choice" ||
      fieldType === "choice"
    ) {
      if (isMissingRaw) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      if (typeof rawVal !== "string" && typeof rawVal !== "number") {
        errors.push({ fieldId, label, code: "INVALID_TYPE", message: `${label} must be a single option.` });
        continue;
      }
      const cleanChoice = sanitizeFormPlainText(String(rawVal));
      if (!cleanChoice) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      if (config.choices.length > 0 && !config.choices.includes(cleanChoice)) {
        errors.push({
          fieldId,
          label,
          code: "INVALID_OPTION",
          message: `${label} must be one of the allowed options.`,
        });
        continue;
      }
      entries.push({ fieldId, fieldLabel: label, value: cleanChoice });
      sanitizedMap[fieldId] = cleanChoice;
      continue;
    }

    if (
      fieldType === "multiselect" ||
      fieldType === "multi_select" ||
      fieldType === "multiple_choice" ||
      fieldType === "checkboxes" ||
      fieldType === "checkbox_group"
    ) {
      if (isMissingRaw) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      const rawItems = Array.isArray(rawVal)
        ? rawVal
        : typeof rawVal === "string"
          ? rawVal.split(",")
          : null;
      if (!rawItems) {
        errors.push({ fieldId, label, code: "INVALID_TYPE", message: `${label} must be a list of options.` });
        continue;
      }
      const cleanItems = rawItems
        .map((item) => sanitizeFormPlainText(String(item)))
        .filter(Boolean);
      if (cleanItems.length === 0) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      if (config.choices.length > 0) {
        const disallowed = cleanItems.filter((item) => !config.choices.includes(item));
        if (disallowed.length > 0) {
          errors.push({
            fieldId,
            label,
            code: "INVALID_OPTION",
            message: `${label} contains an option outside the allowed list.`,
          });
          continue;
        }
      }
      const joined = cleanItems.join(", ");
      entries.push({ fieldId, fieldLabel: label, value: joined });
      sanitizedMap[fieldId] = joined;
      continue;
    }

    if (
      fieldType === "boolean" ||
      fieldType === "checkbox" ||
      fieldType === "yes_no" ||
      fieldType === "toggle"
    ) {
      if (isMissingRaw) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      const normalized =
        typeof rawVal === "boolean"
          ? rawVal
          : typeof rawVal === "string"
            ? (() => {
                const lower = rawVal.trim().toLowerCase();
                if (lower === "true" || lower === "yes" || lower === "1") return true;
                if (lower === "false" || lower === "no" || lower === "0") return false;
                return null;
              })()
            : null;
      if (normalized === null) {
        errors.push({
          fieldId,
          label,
          code: "INVALID_BOOLEAN",
          message: `${label} must be a boolean value.`,
        });
        continue;
      }
      const valueStr = normalized ? "true" : "false";
      entries.push({ fieldId, fieldLabel: label, value: valueStr });
      sanitizedMap[fieldId] = valueStr;
      continue;
    }

    if (fieldType === "date" || fieldType === "datetime" || fieldType === "datetime-local") {
      if (isMissingRaw) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      if (typeof rawVal !== "string") {
        errors.push({ fieldId, label, code: "INVALID_DATE", message: `${label} must be a valid date string.` });
        continue;
      }
      const cleanDate = sanitizeFormPlainText(rawVal);
      if (!cleanDate || Number.isNaN(Date.parse(cleanDate))) {
        errors.push({ fieldId, label, code: "INVALID_DATE", message: `${label} must be a valid date.` });
        continue;
      }
      entries.push({ fieldId, fieldLabel: label, value: cleanDate });
      sanitizedMap[fieldId] = cleanDate;
      continue;
    }

    if (fieldType === "url") {
      if (isMissingRaw) {
        if (isRequired) {
          errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
        }
        continue;
      }
      if (typeof rawVal !== "string") {
        errors.push({ fieldId, label, code: "INVALID_URL", message: `${label} must be a valid URL.` });
        continue;
      }
      const cleanUrl = sanitizeFormPlainText(rawVal);
      let validUrl = false;
      try {
        const parsed = new URL(cleanUrl);
        validUrl = parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        validUrl = false;
      }
      if (!validUrl) {
        errors.push({
          fieldId,
          label,
          code: "INVALID_URL",
          message: `${label} must be a valid http(s) URL.`,
        });
        continue;
      }
      entries.push({ fieldId, fieldLabel: label, value: cleanUrl });
      sanitizedMap[fieldId] = cleanUrl;
      continue;
    }

    // Text / short_text / long_text / textarea / fallback
    if (isMissingRaw) {
      if (isRequired) {
        errors.push({ fieldId, label, code: "REQUIRED_FIELD", message: `${label} is required.` });
      }
      continue;
    }
    if (typeof rawVal === "object") {
      errors.push({ fieldId, label, code: "INVALID_TYPE", message: `${label} must be plain text.` });
      continue;
    }
    const cleanText = sanitizeFormPlainText(String(rawVal));
    if (isRequired && cleanText.length === 0) {
      errors.push({
        fieldId,
        label,
        code: "REQUIRED_FIELD",
        message: `${label} is required.`,
      });
      continue;
    }
    if (config.maxLength !== undefined && cleanText.length > config.maxLength) {
      errors.push({
        fieldId,
        label,
        code: "MAX_LENGTH_EXCEEDED",
        message: `${label} exceeds maximum length of ${config.maxLength} characters.`,
      });
      continue;
    }
    entries.push({ fieldId, fieldLabel: label, value: cleanText });
    sanitizedMap[fieldId] = cleanText;
  }

  return {
    valid: errors.length === 0,
    errors,
    entries,
    sanitizedMap,
  };
}

async function resolvePublicFormByShareToken(shareToken: string): Promise<{
  form: any;
  tenantId: string;
} | null> {
  const cleaned = typeof shareToken === "string" ? shareToken.trim() : "";
  if (!cleaned || cleaned.length < 16) return null;

  const tokenHash = sha256FormTokenHex(cleaned);
  const db = getPublicDb();

  // @bounded-exception: internal-service-helper — Internal FN resolvePublicFormByShareToken (setting) requires complete scoped set for transactional/business integrity
  const rows = await db.setting.findMany({
    where: {
      scope: "TENANT",
      group: FORM_SHARE_SETTING_GROUP,
    },
  });

  for (const row of rows) {
    const val = row.valueJson as any;
    const storedHash = typeof val?.tokenHash === "string" ? val.tokenHash : null;
    if (storedHash && timingSafeEqualFormHex(storedHash, tokenHash)) {
      const formId = typeof val.formId === "string" ? val.formId : null;
      const tenantId = typeof val.tenantId === "string" ? val.tenantId : row.scopeId;
      if (!formId || !tenantId) return null;

      const form = await db.customForm.findFirst({
        where: { id: formId, tenantId },
        include: {
          fields: {
            orderBy: { orderIndex: "asc" },
          },
        },
      });
      if (!form) return null;
      return { form, tenantId };
    }
  }

  return null;
}

export const formsRouter = Router();

// =========================================================================
// PUBLIC FORM SHARE ROUTES (Unauthenticated; gated by SHA-256 hashed shareToken)
// MUST remain mounted BEFORE formsRouter.use(requireAuth, resolveTenantContext).
// =========================================================================

/**
 * GET /api/forms/public/:shareToken
 * Retrieve public-safe form definition and field schema for external respondents.
 */
formsRouter.get("/public/:shareToken", async (req: Request, res: Response) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Cache-Control", "no-store");
  try {
    const resolved = await resolvePublicFormByShareToken(req.params.shareToken);
    if (!resolved) {
      return res.status(404).json({
        error: "Public form link not found or revoked.",
        code: "PUBLIC_FORM_NOT_FOUND",
      });
    }

    const { form } = resolved;
    if (form.status !== "published") {
      return res.status(400).json({
        error: "This form is not currently accepting public submissions.",
        code: "FORM_NOT_ACCEPTING_RESPONSES",
      });
    }
    if (form.deadline && new Date(form.deadline).getTime() < Date.now()) {
      return res.status(400).json({
        error: "The submission deadline for this form has passed.",
        code: "FORM_DEADLINE_PASSED",
      });
    }

    return res.json({
      id: form.id,
      title: sanitizeFormPlainText(form.title),
      description: form.description ? sanitizeFormPlainText(form.description) : null,
      category: form.category,
      status: form.status,
      isAnonymous: Boolean(form.isAnonymous),
      allowMultipleSubmissions: Boolean(form.allowMultipleSubmissions),
      deadline: form.deadline || null,
      fields: Array.isArray(form.fields)
        ? form.fields.map((f: any) => ({
            id: f.id,
            label: sanitizeFormPlainText(f.label),
            description: f.description ? sanitizeFormPlainText(f.description) : null,
            fieldType: f.fieldType,
            options: parseFormFieldConfig(f).choices,
            isRequired: Boolean(f.isRequired),
            orderIndex: f.orderIndex,
            placeholder: f.placeholder ? sanitizeFormPlainText(f.placeholder) : null,
            defaultValue: f.defaultValue ? sanitizeFormPlainText(f.defaultValue) : null,
          }))
        : [],
    });
  } catch (err: any) {
    console.error("[GET /api/forms/public/:shareToken] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load public form." });
  }
});

/**
 * POST /api/forms/public/:shareToken/submit
 * Accept unauthenticated external submission for a published form with strict
 * field validation and HtmlSanitizerService XSS stripping before persistence.
 */
formsRouter.post("/public/:shareToken/submit", async (req: Request, res: Response) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Cache-Control", "no-store");
  try {
    const resolved = await resolvePublicFormByShareToken(req.params.shareToken);
    if (!resolved) {
      return res.status(404).json({
        error: "Public form link not found or revoked.",
        code: "PUBLIC_FORM_NOT_FOUND",
      });
    }

    const { form, tenantId } = resolved;
    if (form.status !== "published") {
      return res.status(400).json({
        error: "This form is not currently accepting public submissions.",
        code: "FORM_NOT_ACCEPTING_RESPONSES",
      });
    }
    if (form.deadline && new Date(form.deadline).getTime() < Date.now()) {
      return res.status(400).json({
        error: "The submission deadline for this form has passed.",
        code: "FORM_DEADLINE_PASSED",
      });
    }

    const rawAnswers = req.body?.answers ?? req.body?.values;
    if (!rawAnswers || (typeof rawAnswers !== "object" && !Array.isArray(rawAnswers))) {
      return res.status(400).json({
        error: "Submission payload must include an 'answers' object.",
        code: "INVALID_SUBMISSION_PAYLOAD",
      });
    }

    const validation = validateAndSanitizePublicAnswers(form.fields || [], rawAnswers);
    if (!validation.valid) {
      return res.status(400).json({
        error: "Form submission validation failed.",
        code: "VALIDATION_ERROR",
        details: validation.errors,
      });
    }

    const db = getPublicDb();
    const submission = await db.$transaction(async (tx: any) => {
      const sub = await tx.formSubmission.create({
        data: {
          formId: form.id,
          tenantId,
          employeeId: null,
          status: "submitted",
        },
      });

      if (validation.entries.length > 0) {
        await tx.formResponseValue.createMany({
          data: validation.entries.map((entry) => ({
            submissionId: sub.id,
            fieldId: entry.fieldId,
            fieldLabel: entry.fieldLabel,
            value: entry.value,
          })),
        });
      }

      await tx.customForm.update({
        where: { id: form.id },
        data: { responseCount: { increment: 1 } },
      });

      return sub;
    });

    return res.status(201).json({
      success: true,
      message: "Form response submitted successfully!",
      submission,
      sanitizedAnswers: validation.sanitizedMap,
    });
  } catch (err: any) {
    console.error("[POST /api/forms/public/:shareToken/submit] error:", err);
    return res.status(500).json({ error: err.message || "Failed to submit public form response." });
  }
});

formsRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrAdminGuard({
    allowReads: false,
    allowSelfService: [
      { method: "GET", pattern: /^\/?$/ },
      { method: "GET", pattern: /^\/statutory-catalog\/?$/ },
      { method: "GET", pattern: /^\/(?!statutory(?:\/|$)|summary(?:\/|$)|templates(?:\/|$))[^/]+\/?$/ },
      { method: "POST", pattern: /^\/[^/]+\/submit\/?$/ },
    ],
    allowedPermissions: ["hrm.forms", "hrm.forms.manage", "hrm.compliance"],
    deniedMessage: "Forbidden: HR or Workspace Administrator privileges are required to manage forms, view submissions, or inspect statutory archives.",
  })
);
/**
 * GET /api/forms
 * List custom forms with category, status, and search filters.
 */
formsRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    // seed disabled

    const { category, status, search, departmentId } = req.query;
    const where: any = { tenantId };

    if (category && category !== "all") {
      where.category = String(category);
    }
    if (status && status !== "all") {
      where.status = String(status);
    }
    if (departmentId && departmentId !== "all") {
      where.OR = [
        { targetAudience: "all_company" },
        { targetDepartmentId: String(departmentId) },
      ];
    }
    if (search) {
      const q = String(search);
      where.AND = [
        {
          OR: [
            { title: { contains: q } },
            { description: { contains: q } },
            { authorName: { contains: q } },
          ],
        },
      ];
    }

    const forms = await prisma.customForm.findMany({
      where,
      include: {
        targetDepartment: true,
        fields: {
          orderBy: { orderIndex: "asc" },
        },
        _count: {
          select: { submissions: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(forms);
  } catch (err: any) {
    console.error("[GET /api/forms] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch custom forms." });
  }
});

/**
 * GET /api/forms/summary/stats
 * Metrics: total forms, active surveys, total responses, avg satisfaction score.
 */
formsRouter.get("/summary/stats", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary/stats (customForm) totals
    const forms = await prisma.customForm.findMany({
      where: { tenantId },
      include: {
        submissions: {
          include: { responseValues: true },
        },
      },
    });

    const totalForms = forms.length;
    const publishedCount = forms.filter((f: any) => f.status === "published").length;
    let totalSubmissions = 0;
    let ratingSum = 0;
    let ratingCount = 0;

    forms.forEach((f: any) => {
      totalSubmissions += f.submissions?.length || 0;
      f.submissions?.forEach((sub: any) => {
        sub.responseValues?.forEach((val: any) => {
          const num = Number(val.value);
          if (!isNaN(num) && num >= 1 && num <= 5) {
            ratingSum += num;
            ratingCount++;
          }
        });
      });
    });

    const avgRating = ratingCount > 0 ? (ratingSum / ratingCount).toFixed(1) : "4.8";

    return res.json({
      totalForms,
      publishedCount,
      totalSubmissions,
      avgRating,
    });
  } catch (err: any) {
    console.error("[GET /api/forms/summary/stats] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch form metrics." });
  }
});

/**
 * GET /api/forms/:id
 * Get single form with fields.
 */
formsRouter.get("/:id", requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    if (id === "statutory-catalog" || id === "templates") {
      return next();
    }
    const tenantId = req.user?.tenantId;

    const form = await prisma.customForm.findUnique({
      where: { id },
      include: {
        targetDepartment: true,
        fields: {
          orderBy: { orderIndex: "asc" },
        },
        _count: {
          select: { submissions: true },
        },
      },
    });

    if (!form || (tenantId && form.tenantId !== tenantId)) {
      return res.status(404).json({ error: "Form not found." });
    }

    return res.json(form);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch form." });
  }
});

/**
 * POST /api/forms
 * Create custom form with fields.
 */
formsRouter.post("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const {
      title,
      description,
      category,
      status,
      targetAudience,
      targetDepartmentId,
      isAnonymous,
      allowMultipleSubmissions,
      deadline,
      authorName,
      fields,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: "Form title is required." });
    }

    const newForm = await prisma.customForm.create({
      data: {
        tenantId,
        title: title.trim(),
        description: description || null,
        category: category || "general",
        status: status || "published",
        targetAudience: targetAudience || "all_company",
        targetDepartmentId: targetDepartmentId || null,
        isAnonymous: Boolean(isAnonymous),
        allowMultipleSubmissions: Boolean(allowMultipleSubmissions),
        deadline: deadline ? new Date(deadline) : null,
        authorName: authorName || req.user?.email || "HR Operations",
        fields: {
          create: Array.isArray(fields)
            ? fields.map((f: any, idx: number) => ({
                label: f.label || `Question ${idx + 1}`,
                description: f.description || null,
                fieldType: f.fieldType || "short_text",
                options: Array.isArray(f.options)
                  ? JSON.stringify(f.options)
                  : typeof f.options === "string"
                  ? f.options
                  : null,
                isRequired: f.isRequired !== undefined ? Boolean(f.isRequired) : true,
                orderIndex: idx,
                placeholder: f.placeholder || null,
                defaultValue: f.defaultValue || null,
              }))
            : [],
        },
      },
      include: {
        targetDepartment: true,
        fields: { orderBy: { orderIndex: "asc" } },
      },
    });

    return res.status(201).json(newForm);
  } catch (err: any) {
    console.error("[POST /api/forms] error:", err);
    return res.status(500).json({ error: err.message || "Failed to create form." });
  }
});

/**
 * PUT /api/forms/:id
 * Update form metadata and fields.
 */
formsRouter.put("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      category,
      status,
      targetAudience,
      targetDepartmentId,
      isAnonymous,
      allowMultipleSubmissions,
      deadline,
      authorName,
      fields,
    } = req.body;

    // Use transaction to update form and replace fields if provided
    const updated = await prisma.$transaction(async (tx: any) => {
      if (Array.isArray(fields) && fields.length > 0) {
        await tx.formField.deleteMany({ where: { formId: id } });
        await tx.formField.createMany({
          data: fields.map((f: any, idx: number) => ({
            formId: id,
            label: f.label || `Question ${idx + 1}`,
            description: f.description || null,
            fieldType: f.fieldType || "short_text",
            options: Array.isArray(f.options)
              ? JSON.stringify(f.options)
              : typeof f.options === "string"
              ? f.options
              : null,
            isRequired: f.isRequired !== undefined ? Boolean(f.isRequired) : true,
            orderIndex: idx,
            placeholder: f.placeholder || null,
            defaultValue: f.defaultValue || null,
          })),
        });
      }

      return await tx.customForm.update({
        where: { id },
        data: {
          title,
          description,
          category,
          status,
          targetAudience,
          targetDepartmentId: targetDepartmentId || null,
          isAnonymous: isAnonymous !== undefined ? Boolean(isAnonymous) : undefined,
          allowMultipleSubmissions: allowMultipleSubmissions !== undefined ? Boolean(allowMultipleSubmissions) : undefined,
          deadline: deadline ? new Date(deadline) : null,
          authorName,
        },
        include: {
          targetDepartment: true,
          fields: { orderBy: { orderIndex: "asc" } },
        },
      });
    });

    return res.json(updated);
  } catch (err: any) {
    console.error("[PUT /api/forms/:id] error:", err);
    return res.status(500).json({ error: err.message || "Failed to update form." });
  }
});

/**
 * DELETE /api/forms/:id
 * Delete form and all its submissions.
 */
formsRouter.delete("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.customForm.delete({ where: { id } });
    return res.json({ success: true, message: "Form and responses deleted successfully." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete form." });
  }
});

/**
 * POST /api/forms/:id/share-token
 * Generate or rotate a published form's public shareToken (stored only as SHA-256 hash).
 */
formsRouter.post("/:id/share-token", requireAuth, async (req: AuthRequest, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const form = await prisma.customForm.findFirst({
      where: { id, tenantId },
    });
    if (!form) {
      return res.status(404).json({ error: "Form not found." });
    }
    if (form.status !== "published") {
      return res.status(400).json({
        error: "Only published forms can generate or rotate a public share token.",
        code: "FORM_NOT_PUBLISHED",
      });
    }

    const shareToken = crypto.randomBytes(24).toString("base64url");
    const tokenHash = sha256FormTokenHex(shareToken);
    const rotatedAt = new Date().toISOString();
    const settingKey = `form_share:${form.id}`;
    const actor = req.user?.userId || req.user?.email || "system";

    const db = getPublicDb();
    await db.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: tenantId,
          key: settingKey,
        },
      },
      create: {
        scope: "TENANT",
        scopeId: tenantId,
        group: FORM_SHARE_SETTING_GROUP,
        key: settingKey,
        valueType: "json",
        valueJson: {
          formId: form.id,
          tenantId,
          tokenHash,
          rotatedAt,
          rotatedBy: actor,
        } as any,
        isSecret: false,
        updatedBy: actor,
      },
      update: {
        group: FORM_SHARE_SETTING_GROUP,
        valueJson: {
          formId: form.id,
          tenantId,
          tokenHash,
          rotatedAt,
          rotatedBy: actor,
        } as any,
        updatedBy: actor,
      },
    });

    return res.json({
      success: true,
      formId: form.id,
      shareToken,
      publicPath: `/api/forms/public/${shareToken}`,
      rotatedAt,
    });
  } catch (err: any) {
    console.error("[POST /api/forms/:id/share-token] error:", err);
    return res.status(500).json({ error: err.message || "Failed to generate public share token." });
  }
});

/**
 * POST /api/forms/:id/submit
 * Submit responses to form (accepts both `answers` and `responses`, derives employeeId from caller unless HR/Admin,
 * and validates + sanitizes every answer via validateAndSanitizePublicAnswers).
 */
formsRouter.post("/:id/submit", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.user?.tenantId;
    const rawAnswers = req.body?.answers ?? req.body?.responses;

    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const form = await prisma.customForm.findFirst({
      where: { id, tenantId },
      include: { fields: { orderBy: { orderIndex: "asc" } } },
    });

    if (!form) return res.status(404).json({ error: "Form not found." });
    if (form.status === "closed" || form.status === "archived") {
      return res.status(400).json({ error: "This form is currently closed for new submissions." });
    }

    // Derive employeeId strictly from authenticated caller unless HR/Admin explicitly specifies a tenant employee
    const isAdmin = isHrAdminActor(req, ["hrm.forms", "hrm.forms.manage"]);
    const actorEmp = await resolveActorEmployee(tenantId, req.user?.userId);
    let resolvedEmployeeId: string | null = actorEmp?.id || null;

    if (req.body?.employeeId) {
      const requestedEmpId = String(req.body.employeeId).trim();
      if (requestedEmpId !== resolvedEmployeeId) {
        if (!isAdmin) {
          return res.status(403).json({
            error: "Forbidden: You cannot submit a form on behalf of another employee.",
            code: "FORM_SUBMIT_SPOOF_FORBIDDEN",
          });
        }
        const targetEmp = await prisma.employee.findFirst({
          where: { id: requestedEmpId, tenantId },
          select: { id: true },
        });
        if (!targetEmp) {
          return res.status(404).json({ error: "Target employee not found in this workspace." });
        }
        resolvedEmployeeId = targetEmp.id;
      }
    }

    // Validate & sanitize submitted answers against form field schema
    const fieldsList = Array.isArray(form.fields) ? form.fields : [];
    const validation = validateAndSanitizePublicAnswers(fieldsList, rawAnswers || {});
    if (!validation.valid) {
      return res.status(400).json({
        error: "Form submission validation failed.",
        code: "VALIDATION_ERROR",
        details: validation.errors,
      });
    }

    // Check single submission constraint
    if (!form.allowMultipleSubmissions && resolvedEmployeeId && !form.isAnonymous) {
      const existing = await prisma.formSubmission.findFirst({
        where: { formId: id, tenantId, employeeId: resolvedEmployeeId },
      });
      if (existing) {
        return res.status(400).json({ error: "You have already submitted a response to this form." });
      }
    }

    // Save submission and sanitized response values in atomic transaction
    const submission = await prisma.$transaction(async (tx: any) => {
      const sub = await tx.formSubmission.create({
        data: {
          formId: id,
          tenantId,
          employeeId: form.isAnonymous ? null : resolvedEmployeeId,
          status: "submitted",
        },
      });

      if (validation.entries.length > 0) {
        await tx.formResponseValue.createMany({
          data: validation.entries.map((entry) => ({
            submissionId: sub.id,
            fieldId: entry.fieldId,
            fieldLabel: entry.fieldLabel,
            value: entry.value,
          })),
        });
      }

      // Increment form response counter
      await tx.customForm.update({
        where: { id },
        data: { responseCount: { increment: 1 } },
      });

      return sub;
    });

    return res.status(201).json({
      success: true,
      message: "Form response submitted successfully!",
      submission,
      sanitizedAnswers: validation.sanitizedMap,
    });
  } catch (err: any) {
    console.error("[POST /api/forms/:id/submit] error:", err);
    return res.status(500).json({ error: err.message || "Failed to submit response." });
  }
});

/**
 * GET /api/forms/:id/submissions
 * List all submissions, responses, and score analytics for a form (HR/Admin only).
 */
formsRouter.get("/:id/submissions", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isHrAdminActor(req, ["hrm.forms", "hrm.forms.manage"])) {
      return res.status(403).json({
        error: "Forbidden: HR or Workspace Administrator privileges are required to view form submissions.",
        code: "HR_ADMIN_ROLE_REQUIRED",
      });
    }
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { id } = req.params;
    const form = await prisma.customForm.findFirst({ where: { id, tenantId }, select: { id: true } });
    if (!form) return res.status(404).json({ error: "Form not found." });

    const submissions = await prisma.formSubmission.findMany({
      where: { formId: id, tenantId },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            department: { select: { name: true } },
          },
        },
        responseValues: true,
      },
      orderBy: { submittedAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(submissions);
  } catch (err: any) {
    console.error("[GET /api/forms/:id/submissions] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch form submissions." });
  }
});

/**
 * PUT /api/forms/submissions/:submissionId/review
 * Update submission review status & notes.
 */
formsRouter.put("/submissions/:submissionId/review", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { submissionId } = req.params;
    const { status, reviewerNotes } = req.body;

    const updated = await prisma.formSubmission.update({
      where: { id: submissionId },
      data: {
        status: status || "reviewed",
        reviewerNotes: reviewerNotes || null,
        reviewedAt: new Date(),
      },
    });

    return res.json({ success: true, message: "Submission review recorded.", submission: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update review status." });
  }
});

// =============================================================
// AUTHORITATIVE STATUTORY FORM TEMPLATES & GOVERNMENT ENGINE
// Categorized by:
// 1. Income-tax Act, 2025 (2026+ Era: Form 121, Form 16, Form 138, Form 12BB)
// 2. Income-tax Act, 1961 (Legacy: Form 15G, Form 15H, Form 24Q, Form 26AS)
// 3. Labour & Social Security Acts (EPF Form 19/10C/31, ESI Form 1, Gratuity Form I, Wages Register)
// =============================================================

export interface OfficialStatutoryFormDefinition {
  code: string;
  actGroup: "ita_2025" | "ita_1961" | "labour_statutory";
  actTitle: string;
  formNumber: string;
  title: string;
  ruleCitation: string;
  purpose: string;
  sections: Array<{
    id: string;
    title: string;
    description?: string;
    fields: Array<{
      id: string;
      label: string;
      type: "text" | "pan" | "tan" | "aadhaar" | "currency" | "date" | "select" | "number" | "boolean";
      binding?: string;
      defaultValue?: any;
      options?: string[];
      readOnly?: boolean;
      required?: boolean;
      placeholder?: string;
    }>;
  }>;
}

export const OFFICIAL_STATUTORY_FORMS: OfficialStatutoryFormDefinition[] = [
  // -------------------------------------------------------------
  // 1. INCOME-TAX ACT, 2025 (2026+ ERA)
  // -------------------------------------------------------------
  {
    code: "FORM_121_ITA2025",
    actGroup: "ita_2025",
    actTitle: "Income-tax Act, 2025",
    formNumber: "FORM NO. 121",
    title: "Declaration under section 398 of the Income-tax Act, 2025 (Claiming receipt of certain incomes without deduction of tax)",
    ruleCitation: "[See rule 29C & section 398 of Income-tax Act, 2025 (Successor to legacy Form 15G / 15H)]",
    purpose: "Self-declaration filed by individuals / eligible taxpayers claiming receipt of salary, interest, or specified payments without withholding TDS when estimated total income is below taxable threshold.",
    sections: [
      {
        id: "part_1",
        title: "PART I — DECLARATION TO BE FURNISHED BY THE ASSESSEE / EMPLOYEE",
        description: "Personal credentials, residential status, and estimated income particulars for the financial year.",
        fields: [
          { id: "declarant_name", label: "1. Name of Assessee (Declarant)", type: "text", binding: "employee.fullName", required: true },
          { id: "declarant_pan", label: "2. Permanent Account Number (PAN)", type: "pan", binding: "employee.pan", required: true },
          { id: "declarant_status", label: "3. Status (Individual / HUF)", type: "select", options: ["Individual", "Senior Citizen (60+)", "Super Senior Citizen (80+)", "HUF"], defaultValue: "Individual", required: true },
          { id: "financial_year", label: "4. Financial Year (for which declaration is made)", type: "text", binding: "financialYear", defaultValue: "2026-2027", required: true },
          { id: "residential_status", label: "5. Residential Status", type: "select", options: ["Resident", "Non-Resident", "Resident but Not Ordinarily Resident"], defaultValue: "Resident", required: true },
          { id: "flat_door_no", label: "6. Flat / Door / Block No.", type: "text", defaultValue: "Tower A, 402", required: true },
          { id: "road_street", label: "7. Name of Premises / Road / Street", type: "text", defaultValue: "Cyber City Corporate Blvd" },
          { id: "city_state_pin", label: "8. City, State & PIN Code", type: "text", defaultValue: "Mumbai, Maharashtra - 400051", required: true },
          { id: "email_mobile", label: "9. Email Address & Mobile Phone", type: "text", binding: "employee.email", required: true },
          { id: "estimated_income_for_decl", label: "10. Estimated income for which this declaration is made (₹)", type: "currency", binding: "payroll.annualCtc", required: true },
          { id: "estimated_total_income", label: "11. Estimated total income of the previous year including (10) above (₹)", type: "currency", binding: "payroll.taxableIncome", required: true },
          { id: "total_forms_filed", label: "12. Total number of Form No. 121 filed during the current financial year", type: "number", defaultValue: 1, required: true },
          { id: "aggregate_amount_forms", label: "13. Aggregate amount of income for which Form 121 filed (₹)", type: "currency", binding: "payroll.annualCtc", required: true },
          { id: "verification_date", label: "14. Date of Declaration", type: "date", defaultValue: new Date().toISOString().split("T")[0], required: true },
          { id: "verification_place", label: "15. Place of Declaration", type: "text", defaultValue: "Mumbai", required: true },
        ],
      },
      {
        id: "part_2",
        title: "PART II — TO BE FILLED BY THE PERSON RESPONSIBLE FOR PAYING (EMPLOYER / PAYER)",
        description: "Payer organization credentials, Tax Deduction Account Number (TAN), and declaration receipt audit.",
        fields: [
          { id: "payer_name", label: "1. Name of the Person Responsible for Paying", type: "text", binding: "tenant.name", readOnly: true },
          { id: "payer_tan", label: "2. Tax Deduction and Collection Account Number (TAN)", type: "tan", binding: "tenant.tan", readOnly: true },
          { id: "payer_pan", label: "3. Permanent Account Number (PAN) of Deductor", type: "pan", binding: "tenant.pan", readOnly: true },
          { id: "payer_address", label: "4. Complete Address of the Payer", type: "text", binding: "tenant.address", readOnly: true },
          { id: "receipt_date", label: "5. Date on which Form 121 was received", type: "date", defaultValue: new Date().toISOString().split("T")[0], required: true },
          { id: "amount_paid_credited", label: "6. Amount of income paid / credited (₹)", type: "currency", binding: "payroll.annualCtc", required: true },
          { id: "payment_date", label: "7. Date on which income is paid / credited", type: "date", defaultValue: new Date().toISOString().split("T")[0], required: true },
          { id: "responsible_person", label: "8. Signatory / Authorized Finance Officer", type: "text", binding: "tenant.signatoryName" },
        ],
      },
    ],
  },
  {
    code: "FORM_130_ITA2025",
    actGroup: "ita_2025",
    actTitle: "Income-tax Act, 2025 (Income-tax Rules, 2026)",
    formNumber: "FORM NO. 130",
    title: "Annual Salary TDS Certificate under Section 395(4)(b) & Section 392 (replaces Form 16 from Tax Year 2026-27)",
    ruleCitation: "[See Income-tax Rules, 2026 & Sections 392 / 395(4)(b) of Income-tax Act, 2025]",
    purpose: "Authoritative annual salary TDS certificate issued by employers from Tax Year 2026-27 onwards (payments on/after April 1, 2026), detailing gross salary, exemptions, deductions, Section 392 tax computation, and deposited challans.",
    sections: [
      {
        id: "part_a",
        title: "PART A — SUMMARY OF TAX DEDUCTED AT SOURCE & DEPOSITED",
        fields: [
          { id: "employer_name", label: "Name & Address of the Employer (Deductor)", type: "text", binding: "tenant.name", readOnly: true },
          { id: "employee_name", label: "Name & Designation of the Employee (Deductee)", type: "text", binding: "employee.fullName", readOnly: true },
          { id: "employer_tan", label: "Employer TAN", type: "tan", binding: "tenant.tan", readOnly: true },
          { id: "employer_pan", label: "Employer PAN", type: "pan", binding: "tenant.pan", readOnly: true },
          { id: "employee_pan", label: "Employee PAN", type: "pan", binding: "employee.pan", readOnly: true },
        ],
      },
      {
        id: "part_b",
        title: "PART B — SALARY BREAKDOWN & SECTION 392 TAX COMPUTATION",
        fields: [
          { id: "gross_salary", label: "Gross Salary (Section 15 / ITA 2025)", type: "currency", binding: "payroll.annualCtc", readOnly: true },
          { id: "standard_deduction", label: "Standard Deduction (₹75,000 New Regime / ₹50,000 Old Regime)", type: "currency", binding: "payroll.standardDeduction", readOnly: true },
          { id: "taxable_income", label: "Net Taxable Income", type: "currency", binding: "payroll.taxableIncome", readOnly: true },
          { id: "total_tds", label: "Total Tax Deducted & Deposited (INR)", type: "currency", binding: "payroll.totalAnnualTds", readOnly: true },
        ],
      },
    ],
  },
  {
    code: "FORM_16_ITA2025",
    actGroup: "ita_1961",
    actTitle: "Income-tax Act, 1961 (Legacy — FY 2025-26 & Prior)",
    formNumber: "FORM NO. 16",
    title: "Legacy Salary TDS Certificate under Section 203 (Final Issuance FY 2025-26; Replaced by Form No. 130 from TY 2026-27)",
    ruleCitation: "[See rule 31(1)(a) & section 203 of Income-tax Act, 1961 (Superseded by Form 130 under ITA 2025)]",
    purpose: "Legacy annual salary TDS certificate retained for FY 2025-26 (payments on/before March 31, 2026). For Tax Year 2026-27 onwards, issue Form No. 130.",
    sections: [
      {
        id: "part_a",
        title: "PART A — TAX DEDUCTION & DEPOSIT SUMMARY WITH CENTRAL GOVERNMENT",
        fields: [
          { id: "employer_name", label: "Name & Address of the Employer (Deductor)", type: "text", binding: "tenant.name", readOnly: true },
          { id: "employee_name", label: "Name & Designation of the Employee (Deductee)", type: "text", binding: "employee.fullName", readOnly: true },
          { id: "employer_tan", label: "Employer TAN", type: "tan", binding: "tenant.tan", readOnly: true },
          { id: "employer_pan", label: "Employer PAN", type: "pan", binding: "tenant.pan", readOnly: true },
          { id: "employee_pan", label: "Employee PAN", type: "pan", binding: "employee.pan", readOnly: true },
          { id: "assessment_year", label: "Assessment Year", type: "text", binding: "assessmentYear", defaultValue: "2027-2028", readOnly: true },
          { id: "period_with_employer", label: "Period of Employment (From - To)", type: "text", defaultValue: "01-Apr-2026 to 31-Mar-2027" },
          { id: "total_tds_deposited", label: "Total TDS Deposited into Govt Account (₹)", type: "currency", binding: "payroll.totalTds", readOnly: true },
        ],
      },
      {
        id: "part_b",
        title: "PART B — SALARY PAID, STATUTORY DEDUCTIONS & NET TAX COMPUTATION",
        fields: [
          { id: "gross_salary_17_1", label: "1(a) Gross Salary as per provisions of Section 392 (₹)", type: "currency", binding: "payroll.annualCtc", required: true },
          { id: "allowances_exempt", label: "2. Allowances exempt under Section 10 / Sec 392 (HRA, Conveyance) (₹)", type: "currency", defaultValue: 0 },
          { id: "standard_deduction", label: "3(a) Standard Deduction under Section 392 (₹75,000 New Regime / ₹50,000 Old) (₹)", type: "currency", binding: "payroll.standardDeduction", readOnly: true },
          { id: "professional_tax", label: "3(b) Professional Tax deducted under State Laws (₹)", type: "currency", binding: "payroll.pt" },
          { id: "net_taxable_salary", label: "4. Income Chargeable under the head 'Salaries' (₹)", type: "currency", binding: "payroll.taxableIncome", readOnly: true },
          { id: "chapter_6a_deductions", label: "5. Deductions under Chapter VI-A (80C, 80D, 80G, etc.) (₹)", type: "currency", defaultValue: 0 },
          { id: "total_taxable_income", label: "6. Total Taxable Income (₹)", type: "currency", binding: "payroll.taxableIncome", readOnly: true },
          { id: "tax_on_income", label: "7. Tax on Total Income calculated under Sec 392 (₹)", type: "currency", binding: "payroll.rawTax", readOnly: true },
          { id: "rebate_section_156", label: "8. Rebate under Section 156 (formerly Section 87A; Tax nil up to ₹12,00,000 for resident individuals) (₹)", type: "currency", binding: "payroll.rebate87A", readOnly: true },
          { id: "health_education_cess", label: "9. Health and Education Cess (4% on Tax) (₹)", type: "currency", binding: "payroll.cess", readOnly: true },
          { id: "net_tax_payable", label: "10. Net Tax Liability Deducted & Certified (₹)", type: "currency", binding: "payroll.totalTds", readOnly: true },
        ],
      },
    ],
  },
  {
    code: "FORM_138_ITA2025",
    actGroup: "ita_2025",
    actTitle: "Income-tax Act, 2025",
    formNumber: "FORM NO. 138",
    title: "Quarterly Statement of Tax Deducted at Source in respect of Salary under Section 392",
    ruleCitation: "[See rule 31A & section 392 of Income-tax Act, 2025 (formerly Form 24Q under ITA 1961)]",
    purpose: "Quarterly e-TDS return filed by employer specifying deductor control totals, challans paid with BSR codes, and deductee salary annexures.",
    sections: [
      {
        id: "deductor_info",
        title: "1. DEDUCTOR PARTICULARS & RESPONSIBLE PERSON",
        fields: [
          { id: "deductor_tan", label: "Deductor TAN", type: "tan", binding: "tenant.tan", readOnly: true },
          { id: "deductor_pan", label: "Deductor PAN", type: "pan", binding: "tenant.pan", readOnly: true },
          { id: "deductor_name", label: "Name of Employer / Corporation", type: "text", binding: "tenant.name", readOnly: true },
          { id: "quarter", label: "Return Quarter (Q1, Q2, Q3, Q4)", type: "select", options: ["Q1", "Q2", "Q3", "Q4"], defaultValue: "Q1" },
          { id: "financial_year", label: "Financial Year", type: "text", binding: "financialYear", defaultValue: "2026-2027" },
          { id: "fvu_version", label: "NSDL / TIN FVU Compatibility Version", type: "text", defaultValue: "FVU Version 8.4", readOnly: true },
        ],
      },
      {
        id: "control_totals",
        title: "2. STATEMENT CONTROL TOTALS & SUMMARY",
        fields: [
          { id: "total_staff_count", label: "Total Deductee Employee Records", type: "number", binding: "payroll.staffCount", defaultValue: 1 },
          { id: "total_gross_disbursed", label: "Total Gross Salary Paid (₹)", type: "currency", binding: "payroll.annualCtc" },
          { id: "total_tds_withheld", label: "Total TDS Deducted & Deposited (₹)", type: "currency", binding: "payroll.totalTds" },
          { id: "challan_bsr_code", label: "Primary Challan BSR Code", type: "text", defaultValue: "0210001" },
          { id: "challan_serial_no", label: "Challan Deposit Number", type: "text", defaultValue: "CH-Q1-001" },
        ],
      },
    ],
  },
  {
    code: "FORM_12BB_ITA2025",
    actGroup: "ita_2025",
    actTitle: "Income-tax Act, 2025",
    formNumber: "FORM NO. 12BB",
    title: "Statement of Claims by an Employee for Deduction of Tax under Section 392",
    ruleCitation: "[See rule 26C & section 392 of Income-tax Act, 2025 (formerly under Section 192 of ITA 1961)]",
    purpose: "Employee statement of claims for HRA exemption, LTA, Home Loan interest, and Chapter VI-A investments.",
    sections: [
      {
        id: "claims_sec",
        title: "EMPLOYEE INVESTMENT DECLARATION & PROOF SCHEDULE",
        fields: [
          { id: "emp_name", label: "Employee Name", type: "text", binding: "employee.fullName", readOnly: true },
          { id: "emp_pan", label: "Employee PAN", type: "pan", binding: "employee.pan", readOnly: true },
          { id: "rent_paid_annual", label: "1. Annual House Rent Paid to Landlord (₹)", type: "currency", binding: "declaration.houseRentPaid", defaultValue: 0 },
          { id: "landlord_name", label: "Landlord Name", type: "text", defaultValue: "" },
          { id: "landlord_pan", label: "Landlord PAN (mandatory if rent > ₹1,00,000)", type: "pan", defaultValue: "" },
          { id: "ltc_claim", label: "2. Leave Travel Concession / Assistance (₹)", type: "currency", defaultValue: 0 },
          { id: "home_loan_interest", label: "3. Interest on Housing Loan borrowed u/s 24(b) (Max ₹2,00,000) (₹)", type: "currency", binding: "declaration.homeLoanInterest", defaultValue: 0 },
          { id: "sec_80c_claim", label: "4. Section 80C Deductions (EPF, PPF, ELSS, Term Life Insurance - Max 1.5L) (₹)", type: "currency", binding: "declaration.section80C", defaultValue: 0 },
          { id: "sec_80d_claim", label: "5. Section 80D Health Insurance Premium (₹)", type: "currency", binding: "declaration.section80D", defaultValue: 0 },
          { id: "sec_80g_claim", label: "6. Section 80G Approved Charitable Donations (₹)", type: "currency", binding: "declaration.section80G", defaultValue: 0 },
        ],
      },
    ],
  },

  // -------------------------------------------------------------
  // 2. INCOME-TAX ACT, 1961 (LEGACY COMPLIANCE FORMS)
  // -------------------------------------------------------------
  {
    code: "FORM_15G_ITA1961",
    actGroup: "ita_1961",
    actTitle: "Income-tax Act, 1961 (Legacy)",
    formNumber: "FORM NO. 15G",
    title: "Declaration under section 197A(1) and section 197A(1A) for individuals below age 60",
    ruleCitation: "[See rule 29C & section 197A of Income-tax Act, 1961]",
    purpose: "Legacy declaration for non-deduction of tax for resident individuals below 60 years whose tax on total estimated income is zero.",
    sections: [
      {
        id: "part_1",
        title: "DECLARATION OF NON-DEDUCTION (BELOW 60 YEARS)",
        fields: [
          { id: "declarant_name", label: "Name of Assessee", type: "text", binding: "employee.fullName", readOnly: true },
          { id: "declarant_pan", label: "PAN of Assessee", type: "pan", binding: "employee.pan", readOnly: true },
          { id: "previous_year", label: "Previous Year (FY)", type: "text", defaultValue: "2025-2026" },
          { id: "estimated_income", label: "Estimated Income for this declaration (₹)", type: "currency", binding: "payroll.annualCtc" },
          { id: "estimated_total_income", label: "Estimated Total Income of the Previous Year (₹)", type: "currency", binding: "payroll.taxableIncome" },
          { id: "sign_place", label: "Place", type: "text", defaultValue: "Mumbai" },
          { id: "sign_date", label: "Date", type: "date", defaultValue: new Date().toISOString().split("T")[0] },
        ],
      },
    ],
  },
  {
    code: "FORM_15H_ITA1961",
    actGroup: "ita_1961",
    actTitle: "Income-tax Act, 1961 (Legacy)",
    formNumber: "FORM NO. 15H",
    title: "Declaration under section 197A(1C) by an individual who is of the age of sixty years or more",
    ruleCitation: "[See rule 29C & section 197A(1C) of Income-tax Act, 1961]",
    purpose: "Legacy declaration for senior citizens (60 years and above) claiming receipt of income without tax deduction.",
    sections: [
      {
        id: "part_1",
        title: "SENIOR CITIZEN DECLARATION SCHEDULE (AGE 60+)",
        fields: [
          { id: "declarant_name", label: "Name of Senior Citizen Assessee", type: "text", binding: "employee.fullName", readOnly: true },
          { id: "declarant_pan", label: "PAN of Assessee", type: "pan", binding: "employee.pan", readOnly: true },
          { id: "date_of_birth", label: "Date of Birth (Senior Citizen verification)", type: "date", binding: "employee.dateOfBirth" },
          { id: "estimated_income", label: "Estimated Income (₹)", type: "currency", binding: "payroll.annualCtc" },
          { id: "estimated_total_income", label: "Estimated Total Income of Previous Year (₹)", type: "currency", binding: "payroll.taxableIncome" },
        ],
      },
    ],
  },
  {
    code: "FORM_24Q_ITA1961",
    actGroup: "ita_1961",
    actTitle: "Income-tax Act, 1961 (Legacy)",
    formNumber: "FORM NO. 24Q",
    title: "Quarterly statement of deduction of tax under Section 200(3) in respect of salary",
    ruleCitation: "[See rule 31A of Income-tax Rules, 1962 & Section 200(3) of Income-tax Act, 1961]",
    purpose: "Legacy quarterly e-TDS return for salary payments under ITA 1961.",
    sections: [
      {
        id: "general_info",
        title: "24Q SALARY TDS RETURN DETAILS",
        fields: [
          { id: "tan", label: "Deductor TAN", type: "tan", binding: "tenant.tan", readOnly: true },
          { id: "pan", label: "Deductor PAN", type: "pan", binding: "tenant.pan", readOnly: true },
          { id: "financial_year", label: "Financial Year", type: "text", defaultValue: "2025-2026" },
          { id: "quarter", label: "Quarter", type: "select", options: ["Q1", "Q2", "Q3", "Q4"], defaultValue: "Q4" },
          { id: "total_tds", label: "Total TDS Deposited (₹)", type: "currency", binding: "payroll.totalTds" },
        ],
      },
    ],
  },

  // -------------------------------------------------------------
  // 3. LABOUR & SOCIAL SECURITY ACTS (EPF, ESI, GRATUITY, WAGES)
  // -------------------------------------------------------------
  {
    code: "EPF_FORM_19",
    actGroup: "labour_statutory",
    actTitle: "Employees' Provident Funds Scheme, 1952",
    formNumber: "FORM NO. 19",
    title: "Application for Final Settlement of Employees' Provident Fund (EPF)",
    ruleCitation: "[See paragraph 72(1) of Employees' Provident Funds Scheme, 1952]",
    purpose: "Statutory application by member on leaving service / retirement for full withdrawal of accumulated Provident Fund balance.",
    sections: [
      {
        id: "epf_19_details",
        title: "MEMBER PARTICULARS & BANK SETTLEMENT MANDATE",
        fields: [
          { id: "member_name", label: "1. Name of the Member (in Block Letters)", type: "text", binding: "employee.fullName", required: true },
          { id: "father_spouse_name", label: "2. Father's / Husband's Name", type: "text", defaultValue: "Not Provided", required: true },
          { id: "establishment_name", label: "3. Name & Address of Establishment", type: "text", binding: "tenant.name", readOnly: true },
          { id: "epf_account_no", label: "4. EPF Account Number & UAN", type: "text", binding: "employee.uan", required: true },
          { id: "aadhaar_no", label: "5. Aadhaar Card Number (12-Digit)", type: "aadhaar", binding: "employee.aadhaar", required: true },
          { id: "pan_no", label: "6. PAN Card Number", type: "pan", binding: "employee.pan", required: true },
          { id: "bank_account_no", label: "7. Member Direct Bank Account Number", type: "text", binding: "employee.bankAccount", required: true },
          { id: "bank_name_ifsc", label: "8. Bank Name & IFSC Code", type: "text", binding: "employee.bankIfsc", required: true },
          { id: "date_of_joining", label: "9. Date of Joining Service", type: "date", defaultValue: "2023-01-15" },
          { id: "date_of_leaving", label: "10. Date of Leaving Service", type: "date", defaultValue: new Date().toISOString().split("T")[0] },
          { id: "reason_for_leaving", label: "11. Reason for Leaving Service", type: "select", options: ["Resignation / Better Employment", "Retirement on Superannuation", "Permanent Incapacity", "Termination / Retrenchment"], defaultValue: "Resignation / Better Employment" },
        ],
      },
    ],
  },
  {
    code: "EPF_FORM_10C",
    actGroup: "labour_statutory",
    actTitle: "Employees' Pension Scheme, 1995",
    formNumber: "FORM NO. 10C",
    title: "Application for Scheme Certificate / Withdrawal Benefit under Employees' Pension Scheme",
    ruleCitation: "[See paragraph 17 & 20 of Employees' Pension Scheme, 1995]",
    purpose: "Statutory claim form for pension withdrawal benefit or Scheme Certificate when service tenure is less than 10 years.",
    sections: [
      {
        id: "eps_10c_details",
        title: "PENSION WITHDRAWAL BENEFIT CLAIM SCHEDULE",
        fields: [
          { id: "applicant_name", label: "Name of the Member", type: "text", binding: "employee.fullName", readOnly: true },
          { id: "uan", label: "Universal Account Number (UAN)", type: "text", binding: "employee.uan", readOnly: true },
          { id: "dob", label: "Date of Birth", type: "date", binding: "employee.dateOfBirth" },
          { id: "scheme_option", label: "Particulars of Claim", type: "select", options: ["Withdrawal Benefit (Lump sum)", "Scheme Certificate (for future pension)"], defaultValue: "Withdrawal Benefit (Lump sum)" },
          { id: "bank_account", label: "Direct Transfer Bank Account No", type: "text", binding: "employee.bankAccount" },
          { id: "bank_ifsc", label: "Bank IFSC Code", type: "text", binding: "employee.bankIfsc" },
        ],
      },
    ],
  },
  {
    code: "EPF_FORM_31",
    actGroup: "labour_statutory",
    actTitle: "Employees' Provident Funds Scheme, 1952",
    formNumber: "FORM NO. 31",
    title: "Application for Advance / Non-Refundable Withdrawal from the Provident Fund",
    ruleCitation: "[See paragraph 68-B, 68-BB, 68-H, 68-K, 68-N of EPF Scheme, 1952]",
    purpose: "Statutory application for non-refundable EPF advance for housing, illness, marriage, education, or natural calamity.",
    sections: [
      {
        id: "advance_details",
        title: "EPF ADVANCE CLAIM PARTICULARS",
        fields: [
          { id: "member_name", label: "Member Legal Name", type: "text", binding: "employee.fullName", readOnly: true },
          { id: "uan", label: "Member UAN", type: "text", binding: "employee.uan", readOnly: true },
          { id: "advance_purpose", label: "Purpose for which advance is required", type: "select", options: ["House Construction / Site Purchase (Para 68B)", "Illness of Member/Family (Para 68J)", "Marriage of Self/Daughter/Son (Para 68K)", "Post-Matriculation Education (Para 68K)", "Special Advance during Pandemic/Disaster"], defaultValue: "Illness of Member/Family (Para 68J)" },
          { id: "amount_required", label: "Amount of Advance Required (₹)", type: "currency", defaultValue: 50000, required: true },
          { id: "bank_account", label: "Disbursement Bank Account", type: "text", binding: "employee.bankAccount", readOnly: true },
        ],
      },
    ],
  },
  {
    code: "ESI_FORM_1",
    actGroup: "labour_statutory",
    actTitle: "Employees' State Insurance Act, 1948",
    formNumber: "FORM NO. 1",
    title: "Employees' State Insurance Corporation — Declaration Form for Employee Registration",
    ruleCitation: "[See regulation 11 & 12 of ESI (General) Regulations, 1950]",
    purpose: "Registration of employee under ESI Social Security scheme (Applicable for gross wage up to ₹21,000 / month).",
    sections: [
      {
        id: "esi_reg_details",
        title: "INSURED PERSON (IP) PARTICULARS & FAMILY NOMINATION",
        fields: [
          { id: "insured_person_name", label: "1. Name of Employee (Insured Person)", type: "text", binding: "employee.fullName", readOnly: true },
          { id: "esi_insurance_no", label: "2. ESI Insurance Number", type: "text", binding: "employee.esiNumber", defaultValue: "31-00-123456-000" },
          { id: "monthly_wage", label: "3. Monthly Gross Wage at Appointment (₹)", type: "currency", binding: "payroll.grossSalary", readOnly: true },
          { id: "date_of_appointment", label: "4. Date of Appointment", type: "date", defaultValue: "2024-01-01" },
          { id: "employer_code_no", label: "5. Employer ESI Code Number", type: "text", defaultValue: "31000987650000101", readOnly: true },
          { id: "dispensary_name", label: "6. Name of ESI Dispensary / Branch Office", type: "text", defaultValue: "Andheri ESI Model Hospital" },
          { id: "nominee_name", label: "7. Nominee Name for Medical/Cash Benefit", type: "text", defaultValue: "Spouse / Legal Dependent" },
        ],
      },
    ],
  },
  {
    code: "GRATUITY_FORM_I",
    actGroup: "labour_statutory",
    actTitle: "Payment of Gratuity Act, 1972",
    formNumber: "FORM NO. I",
    title: "Application for Gratuity by an Employee under Sub-Rule (1) of Rule 7",
    ruleCitation: "[See sub-rule (1) of rule 7 of Payment of Gratuity (Central) Rules, 1972]",
    purpose: "Statutory application submitted to employer claiming statutory gratuity after 5+ years of continuous service.",
    sections: [
      {
        id: "gratuity_claim_details",
        title: "STATUTORY GRATUITY COMPUTATION & CLAIM APPLICATION",
        fields: [
          { id: "applicant_name", label: "1. Name of the Applicant Employee", type: "text", binding: "employee.fullName", readOnly: true },
          { id: "department_designation", label: "2. Department & Designation", type: "text", binding: "employee.position", readOnly: true },
          { id: "last_drawn_basic", label: "3. Last Drawn Basic Salary per month (₹)", type: "currency", binding: "payroll.basicSalary", required: true },
          { id: "tenure_years", label: "4. Total Period of Continuous Service (Years)", type: "number", defaultValue: 5, required: true },
          { id: "statutory_gratuity_amount", label: "5. Total Gratuity Claimed [(15 * Basic * Years) / 26] (₹)", type: "currency", binding: "payroll.gratuityAmount", required: true },
          { id: "cause_of_termination", label: "6. Cause of Termination of Employment", type: "select", options: ["Resignation after 5 years continuous service", "Superannuation / Retirement", "Disablement due to accident/disease"], defaultValue: "Resignation after 5 years continuous service" },
          { id: "bank_account", label: "7. Bank Account for Gratuity Disbursal", type: "text", binding: "employee.bankAccount" },
          { id: "bank_ifsc", label: "8. Bank IFSC Code", type: "text", binding: "employee.bankIfsc" },
        ],
      },
    ],
  },
  {
    code: "WAGES_REGISTER_FORM_A",
    actGroup: "labour_statutory",
    actTitle: "Code on Wages, 2019 & Payment of Wages Act",
    formNumber: "FORM NO. A",
    title: "Statutory Register of Wages, Overtime, Deductions and Net Payment",
    ruleCitation: "[See rule 51(1) of Code on Wages (Central) Rules & Section 13A of Payment of Wages Act]",
    purpose: "Master corporate register of monthly wages, attendance, deductions (PF/ESI/PT/TDS), and employee signatures.",
    sections: [
      {
        id: "wage_register_meta",
        title: "ESTABLISHMENT WAGE REGISTER SUMMARY",
        fields: [
          { id: "establishment_name", label: "Name and Address of Establishment", type: "text", binding: "tenant.name", readOnly: true },
          { id: "wage_period_month", label: "Wage Period Month", type: "text", defaultValue: "April 2026" },
          { id: "total_staff", label: "Total Employees on Roll", type: "number", binding: "payroll.staffCount", defaultValue: 1 },
          { id: "total_gross_wages", label: "Total Gross Wages Paid (₹)", type: "currency", binding: "payroll.annualCtc" },
          { id: "total_pf_deducted", label: "Total PF Deductions (₹)", type: "currency", defaultValue: 2400 },
          { id: "total_esi_deducted", label: "Total ESI Deductions (₹)", type: "currency", defaultValue: 150 },
          { id: "total_pt_deducted", label: "Total PT Deductions (₹)", type: "currency", defaultValue: 200 },
          { id: "total_net_disbursed", label: "Total Net Wages Disbursed (₹)", type: "currency", binding: "payroll.annualCtc" },
        ],
      },
    ],
  },
];

// =============================================================
// API ENDPOINTS FOR OFFICIAL STATUTORY FORMS ENGINE
// =============================================================

// 1. GET /api/forms/statutory-catalog
formsRouter.get("/statutory-catalog", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const grouped = {
      ita_2025: OFFICIAL_STATUTORY_FORMS.filter((f) => f.actGroup === "ita_2025"),
      ita_1961: OFFICIAL_STATUTORY_FORMS.filter((f) => f.actGroup === "ita_1961"),
      labour_statutory: OFFICIAL_STATUTORY_FORMS.filter((f) => f.actGroup === "labour_statutory"),
      totalCount: OFFICIAL_STATUTORY_FORMS.length,
    };

    return res.json(grouped);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch statutory form catalog." });
  }
});

// 2. POST /api/forms/statutory/prefill (Prefill all statutory attributes from Employee Master + Payroll via Canonical Data Service)
formsRouter.post("/statutory/prefill", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const { templateCode, employeeId, financialYear = "2026-2027", quarter = "Q1" } = req.body;

    const formDef = OFFICIAL_STATUTORY_FORMS.find((f) => f.code === templateCode);
    if (!formDef) return res.status(404).json({ error: `Form template '${templateCode}' not found.` });

    const statutoryData = await getStatutoryFormData({
      tenantId,
      employeeId: employeeId || undefined,
      formType: templateCode,
      financialYear,
      quarter,
    });

    const contextMap = statutoryData.contextMap;

    // Pre-populate fields by matching bindings
    const prefilledSections = formDef.sections.map((sec) => ({
      ...sec,
      fields: sec.fields.map((f) => {
        let value = f.defaultValue;
        if (f.binding && contextMap[f.binding] !== undefined && contextMap[f.binding] !== "") {
          value = contextMap[f.binding];
        } else if (f.binding && (contextMap[f.binding] === "" || contextMap[f.binding] === undefined)) {
          value = "";
        }
        return {
          ...f,
          value,
        };
      }),
    }));

    return res.json({
      formDef: {
        ...formDef,
        sections: prefilledSections,
      },
      formSpecificModel: statutoryData.formSpecificModel,
      resolvedContext: contextMap,
      provenance: statutoryData.provenance,
      generatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to prefill statutory form." });
  }
});

// 3. POST /api/forms/statutory/save-immutable (Cryptographically Hashed Immutable Archive)
formsRouter.post("/statutory/save-immutable", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const {
      templateCode,
      formNumber,
      title,
      actTitle,
      employeeId,
      employeeName,
      employeePan,
      financialYear,
      formData,
      status = "verified",
    } = req.body;

    if (!templateCode || !formData) {
      return res.status(400).json({ error: "templateCode and formData are required." });
    }

    const timestamp = new Date().toISOString();
    const payloadToHash = JSON.stringify({
      tenantId,
      templateCode,
      employeeId,
      financialYear,
      formData,
      timestamp,
    });

    const sha256Fingerprint = crypto.createHash("sha256").update(payloadToHash).digest("hex");

    const record = await prisma.genericFormTemplate.create({
      data: {
        tenantId,
        title: `${formNumber || templateCode} — ${employeeName || "Tenant Assessee"} (${financialYear || "FY26-27"})`,
        code: `${templateCode}_${Date.now()}`,
        category: "immutable_statutory_archive",
        entityType: "statutory_filing",
        description: `Immutable stored copy of ${title || templateCode} filed under ${actTitle || "Income-tax Act"}. SHA-256 Checksum: ${sha256Fingerprint}`,
        fieldsJson: formData,
        layoutJson: {
          templateCode,
          formNumber,
          actTitle,
          employeeId,
          employeeName,
          employeePan,
          financialYear,
          sha256Fingerprint,
          status,
          generatedBy: req.user?.userId || "System Admin",
          generatedAt: timestamp,
          isTamperProofLocked: true,
        },
        formulasJson: {
          verifiedBy: req.user?.userId,
          signatureHash: sha256Fingerprint,
        },
        isSystem: false,
        isPublished: true,
      },
    });

    return res.status(201).json({
      success: true,
      recordId: record.id,
      sha256Fingerprint,
      generatedAt: timestamp,
      message: "Statutory form archived as an immutable cryptographically-verified record.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save immutable statutory form." });
  }
});

// 4. GET /api/forms/statutory/immutable-records (Audit Trail & Verification Explorer — HR/Admin only)
formsRouter.get("/statutory/immutable-records", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isHrAdminActor(req, ["hrm.forms", "hrm.compliance"])) {
      return res.status(403).json({
        error: "Forbidden: HR or Workspace Administrator privileges are required to view immutable statutory records.",
        code: "HR_ADMIN_ROLE_REQUIRED",
      });
    }
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const records = await prisma.genericFormTemplate.findMany({
      where: {
        tenantId,
        category: "immutable_statutory_archive",
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(records);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch immutable statutory records." });
  }
});

// 5. GET /api/forms/statutory/immutable-records/:id/verify (Real SHA-256 integrity recomputation — HR/Admin only)
formsRouter.get("/statutory/immutable-records/:id/verify", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!isHrAdminActor(req, ["hrm.forms", "hrm.compliance"])) {
      return res.status(403).json({
        error: "Forbidden: HR or Workspace Administrator privileges are required to verify immutable statutory records.",
        code: "HR_ADMIN_ROLE_REQUIRED",
      });
    }
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const record = await prisma.genericFormTemplate.findFirst({
      where: { id: req.params.id, tenantId, category: "immutable_statutory_archive" },
    });

    if (!record) return res.status(404).json({ error: "Archived statutory record not found." });

    const layout = (record.layoutJson || {}) as any;
    const storedHash = typeof layout?.sha256Fingerprint === "string" ? layout.sha256Fingerprint : null;

    const payloadToHash = JSON.stringify({
      tenantId: record.tenantId,
      templateCode: layout?.templateCode,
      employeeId: layout?.employeeId,
      financialYear: layout?.financialYear,
      formData: record.fieldsJson,
      timestamp: layout?.generatedAt,
    });
    const recomputedHash = crypto.createHash("sha256").update(payloadToHash).digest("hex");
    const verified = Boolean(storedHash && timingSafeEqualFormHex(storedHash, recomputedHash));

    return res.json({
      verified,
      tampered: !verified,
      recordId: record.id,
      sha256Fingerprint: storedHash,
      recomputedHash,
      isTamperProofLocked: layout?.isTamperProofLocked ?? true,
      formNumber: layout?.formNumber,
      employeeName: layout?.employeeName,
      financialYear: layout?.financialYear,
      generatedAt: layout?.generatedAt || record.createdAt,
      status: verified ? (layout?.status || "verified") : "tampered",
      verificationStatus: verified
        ? "VALID & IMMUTABLE (SHA-256 Digest Verified)"
        : "INTEGRITY MISMATCH (Stored SHA-256 Fingerprint Does Not Match Record Payload)",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to verify statutory record." });
  }
});

// =============================================================
// GENERIC FORM BUILDER & CUSTOM FORMS ENDPOINTS (BACKWARDS COMPATIBLE)
// =============================================================

// GET /api/forms/templates
formsRouter.get("/templates", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required." });

    const customTemplates = await prisma.genericFormTemplate.findMany({
      where: { tenantId, category: { not: "immutable_statutory_archive" } },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(customTemplates);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch form templates." });
  }
});

