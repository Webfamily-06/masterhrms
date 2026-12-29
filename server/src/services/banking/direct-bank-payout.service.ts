/**
 * FIX-072 (GAP-064): Direct Bank Payout API Adapter (RazorpayX Payouts + Webhook UTR Verification)
 *
 * Security & Compliance Rules:
 *   - Strictly fail-closed when RAZORPAYX_KEY_ID / RAZORPAYX_KEY_SECRET / RAZORPAYX_ACCOUNT_NUMBER are unset.
 *   - Mandatory idempotency key (`X-Payout-Idempotency`) to prevent double salary disbursements.
 *   - Mandatory maker-checker assertion (`approvedBy !== createdBy`) before dispatching funds.
 *   - Constant-time HMAC-SHA256 webhook signature verification for automated UTR reconciliation.
 */

import crypto from "crypto";

export interface DirectBankPayoutItem {
  idempotencyKey: string;
  payrollRunId: string;
  employeeId: string;
  beneficiaryName: string;
  accountNumber: string;
  ifsc: string;
  amountInr: number;
  mode: "NEFT" | "IMPS" | "RTGS";
  narration: string;
  createdBy: string;
  approvedBy: string;
}

export interface DirectBankPayoutResult {
  ok: boolean;
  provider: "razorpayx" | "unconfigured_fail_closed";
  status: "queued" | "unconfigured" | "rejected_sod" | "failed";
  payoutId?: string;
  utr?: string | null;
  error?: string;
}

export interface DirectBankPayoutStatus {
  configured: boolean;
  provider: "razorpayx" | "unconfigured_fail_closed";
  mode: "live_api_ready" | "fail_closed_unconfigured";
  webhookConfigured: boolean;
  requiresMakerChecker: true;
  requiresIdempotencyKey: true;
  missingConfig: string[];
  message: string;
}

/**
 * Honest fail-closed status descriptor for the Direct Bank Payout gateway.
 * Never reveals any credential values — only reports missing env var names.
 */
export function getDirectBankPayoutStatus(): DirectBankPayoutStatus {
  const keyId = String(process.env.RAZORPAYX_KEY_ID || "").trim();
  const keySecret = String(process.env.RAZORPAYX_KEY_SECRET || "").trim();
  const accountNumber = String(process.env.RAZORPAYX_ACCOUNT_NUMBER || "").trim();
  const webhookSecret = String(process.env.RAZORPAYX_WEBHOOK_SECRET || "").trim();

  const missingConfig: string[] = [];
  if (!keyId) missingConfig.push("RAZORPAYX_KEY_ID");
  if (!keySecret) missingConfig.push("RAZORPAYX_KEY_SECRET");
  if (!accountNumber) missingConfig.push("RAZORPAYX_ACCOUNT_NUMBER");

  const configured = missingConfig.length === 0;
  return {
    configured,
    provider: configured ? "razorpayx" : "unconfigured_fail_closed",
    mode: configured ? "live_api_ready" : "fail_closed_unconfigured",
    webhookConfigured: Boolean(webhookSecret),
    requiresMakerChecker: true,
    requiresIdempotencyKey: true,
    missingConfig,
    message: configured
      ? "RazorpayX Direct Bank Payout API is configured with Maker-Checker SoD and mandatory Idempotency-Key enforcement."
      : "Direct Bank API Payout is fail-closed (not configured). Bank file export (HDFC/ICICI/SBI) remains active until live treasury credentials are provisioned.",
  };
}

export async function dispatchRazorpayXPayout(item: DirectBankPayoutItem): Promise<DirectBankPayoutResult> {
  // Enforce strict Maker-Checker SoD before any bank API call
  if (
    !item.approvedBy?.trim() ||
    !item.createdBy?.trim() ||
    item.approvedBy.trim().toLowerCase() === item.createdBy.trim().toLowerCase()
  ) {
    return {
      ok: false,
      provider: "razorpayx",
      status: "rejected_sod",
      error: "Segregation of Duties violation: bank payout requires an independent approver (approvedBy !== createdBy).",
    };
  }
  if (!item.idempotencyKey?.trim()) {
    return { ok: false, provider: "razorpayx", status: "failed", error: "Idempotency key is mandatory for salary payouts." };
  }

  const keyId = String(process.env.RAZORPAYX_KEY_ID || "").trim();
  const keySecret = String(process.env.RAZORPAYX_KEY_SECRET || "").trim();
  const accountNumber = String(process.env.RAZORPAYX_ACCOUNT_NUMBER || "").trim();
  if (!keyId || !keySecret || !accountNumber) {
    return {
      ok: false,
      provider: "unconfigured_fail_closed",
      status: "unconfigured",
      error: "RazorpayX credentials (RAZORPAYX_KEY_ID, RAZORPAYX_KEY_SECRET, RAZORPAYX_ACCOUNT_NUMBER) are not configured.",
    };
  }

  const basic = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch("https://api.razorpay.com/v1/payouts", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/json",
        "X-Payout-Idempotency": item.idempotencyKey,
      },
      body: JSON.stringify({
        account_number: accountNumber,
        amount: Math.round(item.amountInr * 100), // paise
        currency: "INR",
        mode: item.mode,
        purpose: "salary",
        fund_account: {
          account_type: "bank_account",
          bank_account: {
            name: item.beneficiaryName,
            ifsc: item.ifsc,
            account_number: item.accountNumber,
          },
          contact: { name: item.beneficiaryName, type: "employee", reference_id: item.employeeId },
        },
        queue_if_low_balance: true,
        reference_id: item.payrollRunId,
        narration: item.narration.slice(0, 30),
      }),
      signal: controller.signal,
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, provider: "razorpayx", status: "failed", error: json?.error?.description || `RazorpayX HTTP ${res.status}` };
    }
    return {
      ok: true,
      provider: "razorpayx",
      status: "queued",
      payoutId: String(json?.id || ""),
      utr: json?.utr ?? null,
    };
  } catch (err: any) {
    return { ok: false, provider: "razorpayx", status: "failed", error: err?.message || "RazorpayX payout request failed." };
  } finally {
    clearTimeout(timer);
  }
}

/** Constant-time HMAC-SHA256 verification for RazorpayX payout webhook UTR updates */
export function verifyRazorpayXWebhookSignature(
  rawBody: string,
  presentedSignature: string,
  webhookSecret = process.env.RAZORPAYX_WEBHOOK_SECRET
): boolean {
  const secret = String(webhookSecret || "").trim();
  if (!secret || !presentedSignature?.trim()) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(presentedSignature.trim(), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface RazorpayXWebhookVerificationResult {
  valid: boolean;
  statusCode: number;
  code:
    | "VERIFIED"
    | "DIRECT_PAYOUT_WEBHOOK_UNCONFIGURED"
    | "MISSING_WEBHOOK_SIGNATURE"
    | "INVALID_WEBHOOK_SIGNATURE"
    | "INVALID_WEBHOOK_PAYLOAD";
  error?: string;
  event?: string;
  payoutId?: string | null;
  utr?: string | null;
  payoutStatus?: string | null;
  referenceId?: string | null;
}

export function verifyAndParseRazorpayXWebhook(
  rawBody: string,
  presentedSignature: string,
  webhookSecret = process.env.RAZORPAYX_WEBHOOK_SECRET
): RazorpayXWebhookVerificationResult {
  const secret = String(webhookSecret || "").trim();
  if (!secret) {
    return {
      valid: false,
      statusCode: 503,
      code: "DIRECT_PAYOUT_WEBHOOK_UNCONFIGURED",
      error: "RazorpayX webhook secret (RAZORPAYX_WEBHOOK_SECRET) is not configured.",
    };
  }
  if (!presentedSignature?.trim()) {
    return {
      valid: false,
      statusCode: 401,
      code: "MISSING_WEBHOOK_SIGNATURE",
      error: "Missing X-Razorpay-Signature header.",
    };
  }
  if (!verifyRazorpayXWebhookSignature(rawBody, presentedSignature, secret)) {
    return {
      valid: false,
      statusCode: 401,
      code: "INVALID_WEBHOOK_SIGNATURE",
      error: "Invalid RazorpayX webhook HMAC-SHA256 signature.",
    };
  }

  let parsed: any = null;
  try {
    parsed = JSON.parse(rawBody || "{}");
  } catch {
    return {
      valid: false,
      statusCode: 400,
      code: "INVALID_WEBHOOK_PAYLOAD",
      error: "Malformed JSON webhook body.",
    };
  }

  const entity = parsed?.payload?.payout?.entity || parsed?.payout || {};
  return {
    valid: true,
    statusCode: 200,
    code: "VERIFIED",
    event: String(parsed?.event || "payout.updated"),
    payoutId: entity?.id ? String(entity.id) : null,
    utr: entity?.utr ? String(entity.utr) : null,
    payoutStatus: entity?.status ? String(entity.status) : null,
    referenceId: entity?.reference_id ? String(entity.reference_id) : null,
  };
}
