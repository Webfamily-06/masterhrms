/**
 * FIX-049 (GAP-039): India Aadhaar eSign / CCA DSC ESP Adapter Layer
 * Supports Leegality & Digio HTTP contracts + fail-closed default when unconfigured.
 * Links Offer Release, Appointment, Revision, and Exit letters via a unified envelope helper.
 */

export type EsignProviderName = "leegality" | "digio" | "unconfigured_fail_closed";
export type HrLetterWorkflowType = "offer_letter" | "appointment_letter" | "salary_revision" | "exit_relieving_letter";

export const HR_LETTER_WORKFLOW_TYPES: readonly HrLetterWorkflowType[] = [
  "offer_letter",
  "appointment_letter",
  "salary_revision",
  "exit_relieving_letter",
] as const;

export interface AadhaarEsignEspStatus {
  configured: boolean;
  provider: EsignProviderName;
  mode: "esp_configured" | "esp_not_configured";
  supportedWorkflows: readonly HrLetterWorkflowType[];
  legalBasis: string;
  missingConfig: string[];
  message: string;
}

/**
 * Honest fail-closed ESP readiness status without leaking any secret values.
 */
export function getAadhaarEsignEspStatus(): AadhaarEsignEspStatus {
  const mode = String(process.env.ESIGN_PROVIDER || "").trim().toLowerCase();
  if (mode === "leegality") {
    const missing: string[] = [];
    if (!String(process.env.LEEGALITY_AUTH_TOKEN || "").trim()) missing.push("LEEGALITY_AUTH_TOKEN");
    if (!String(process.env.LEEGALITY_PROFILE_ID || "").trim()) missing.push("LEEGALITY_PROFILE_ID");
    const configured = missing.length === 0;
    return {
      configured,
      provider: configured ? "leegality" : "unconfigured_fail_closed",
      mode: configured ? "esp_configured" : "esp_not_configured",
      supportedWorkflows: HR_LETTER_WORKFLOW_TYPES,
      legalBasis: "IT Act 2000 Section 3A / CCA-Licensed ESP (Leegality)",
      missingConfig: missing,
      message: configured
        ? "Leegality CCA Aadhaar eSign / DSC ESP is configured."
        : "Leegality selected but credentials are incomplete. Aadhaar eSign fails closed.",
    };
  }
  if (mode === "digio") {
    const missing: string[] = [];
    if (!String(process.env.DIGIO_CLIENT_ID || "").trim()) missing.push("DIGIO_CLIENT_ID");
    if (!String(process.env.DIGIO_CLIENT_SECRET || "").trim()) missing.push("DIGIO_CLIENT_SECRET");
    const configured = missing.length === 0;
    return {
      configured,
      provider: configured ? "digio" : "unconfigured_fail_closed",
      mode: configured ? "esp_configured" : "esp_not_configured",
      supportedWorkflows: HR_LETTER_WORKFLOW_TYPES,
      legalBasis: "IT Act 2000 Section 3A / CCA-Licensed ESP (Digio)",
      missingConfig: missing,
      message: configured
        ? "Digio CCA Aadhaar eSign / DSC ESP is configured."
        : "Digio selected but credentials are incomplete. Aadhaar eSign fails closed.",
    };
  }
  return {
    configured: false,
    provider: "unconfigured_fail_closed",
    mode: "esp_not_configured",
    supportedWorkflows: HR_LETTER_WORKFLOW_TYPES,
    legalBasis: "IT Act 2000 Section 3A / CCA-Licensed ESP",
    missingConfig: ["ESIGN_PROVIDER", "LEEGALITY_AUTH_TOKEN|DIGIO_CLIENT_ID"],
    message:
      "ESP Not Configured — No CCA-licensed Aadhaar eSign provider (Leegality / Digio) is configured. Standard cryptographic envelopes remain available; legal Aadhaar eSign fails closed.",
  };
}

export interface EsignRequestPayload {
  tenantId: string;
  workflowType: HrLetterWorkflowType;
  referenceId: string;
  documentName: string;
  documentBase64Pdf: string;
  signers: Array<{
    name: string;
    email: string;
    phone?: string;
    signMode: "aadhaar_esign" | "dsc" | "virtual_sign";
  }>;
  expiryDays?: number;
}

export interface EsignProviderResponse {
  ok: boolean;
  provider: EsignProviderName;
  status: "initiated" | "unconfigured" | "failed";
  externalDocumentId?: string;
  signingUrls?: Array<{ email: string; signUrl: string }>;
  error?: string;
}

export interface EsignEspAdapter {
  readonly name: EsignProviderName;
  initiateSigning(payload: EsignRequestPayload): Promise<EsignProviderResponse>;
}

export class UnconfiguredFailClosedEsignAdapter implements EsignEspAdapter {
  readonly name: EsignProviderName = "unconfigured_fail_closed";
  async initiateSigning(): Promise<EsignProviderResponse> {
    return {
      ok: false,
      provider: this.name,
      status: "unconfigured",
      error: "No CCA-licensed Aadhaar eSign ESP configured (ESIGN_PROVIDER / credentials unset). Never simulates legal eSign.",
    };
  }
}

export class LeegalityEsignAdapter implements EsignEspAdapter {
  readonly name: EsignProviderName = "leegality";
  constructor(
    private readonly authToken: string,
    private readonly profileId: string,
    private readonly baseUrl = "https://app1.leegality.com/api/v3.0",
    private readonly timeoutMs = 12_000
  ) {}

  async initiateSigning(payload: EsignRequestPayload): Promise<EsignProviderResponse> {
    if (!this.authToken || !this.profileId) {
      return { ok: false, provider: this.name, status: "unconfigured", error: "LEEGALITY_AUTH_TOKEN and LEEGALITY_PROFILE_ID are required." };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl.replace(/\/+$/, "")}/sign/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Auth-Token": this.authToken },
        body: JSON.stringify({
          profileId: this.profileId,
          file: { name: payload.documentName, file: payload.documentBase64Pdf },
          invitees: payload.signers.map((s) => ({
            name: s.name,
            email: s.email,
            phone: s.phone,
            signatures: [{ type: s.signMode === "dsc" ? "DSC" : "AADHAAR" }],
          })),
          irn: `${payload.tenantId}:${payload.workflowType}:${payload.referenceId}`,
        }),
        signal: controller.signal,
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || json?.status !== 1) {
        return { ok: false, provider: this.name, status: "failed", error: json?.messages?.[0]?.message || `Leegality HTTP ${res.status}` };
      }
      const urls = (json?.data?.invitees || []).map((inv: any) => ({
        email: String(inv.email || ""),
        signUrl: String(inv.signUrl || ""),
      }));
      return {
        ok: true,
        provider: this.name,
        status: "initiated",
        externalDocumentId: String(json?.data?.documentId || ""),
        signingUrls: urls,
      };
    } catch (err: any) {
      return { ok: false, provider: this.name, status: "failed", error: err?.message || "Leegality request failed." };
    } finally {
      clearTimeout(timer);
    }
  }
}

export class DigioEsignAdapter implements EsignEspAdapter {
  readonly name: EsignProviderName = "digio";
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly baseUrl = "https://api.digio.in",
    private readonly timeoutMs = 12_000
  ) {}

  async initiateSigning(payload: EsignRequestPayload): Promise<EsignProviderResponse> {
    if (!this.clientId || !this.clientSecret) {
      return { ok: false, provider: this.name, status: "unconfigured", error: "DIGIO_CLIENT_ID and DIGIO_CLIENT_SECRET are required." };
    }
    const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl.replace(/\/+$/, "")}/v2/client/document/uploadpdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Basic ${basic}` },
        body: JSON.stringify({
          file_name: payload.documentName,
          file_data: payload.documentBase64Pdf,
          expire_in_days: payload.expiryDays ?? 10,
          signers: payload.signers.map((s) => ({
            identifier: s.email,
            name: s.name,
            sign_type: s.signMode === "dsc" ? "dsc" : "aadhaar",
          })),
        }),
        signal: controller.signal,
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || !json?.id) {
        return { ok: false, provider: this.name, status: "failed", error: json?.message || `Digio HTTP ${res.status}` };
      }
      return {
        ok: true,
        provider: this.name,
        status: "initiated",
        externalDocumentId: String(json.id),
      };
    } catch (err: any) {
      return { ok: false, provider: this.name, status: "failed", error: err?.message || "Digio request failed." };
    } finally {
      clearTimeout(timer);
    }
  }
}

export function resolveConfiguredEsignAdapter(): EsignEspAdapter {
  const mode = String(process.env.ESIGN_PROVIDER || "").trim().toLowerCase();
  if (mode === "leegality") {
    return new LeegalityEsignAdapter(
      String(process.env.LEEGALITY_AUTH_TOKEN || "").trim(),
      String(process.env.LEEGALITY_PROFILE_ID || "").trim(),
      process.env.LEEGALITY_BASE_URL || undefined
    );
  }
  if (mode === "digio") {
    return new DigioEsignAdapter(
      String(process.env.DIGIO_CLIENT_ID || "").trim(),
      String(process.env.DIGIO_CLIENT_SECRET || "").trim(),
      process.env.DIGIO_BASE_URL || undefined
    );
  }
  return new UnconfiguredFailClosedEsignAdapter();
}
