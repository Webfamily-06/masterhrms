/**
 * FIX-051 (GAP-040b): SAML 2.0 Service Provider Metadata XML, AuthnRequest Builder,
 * Tenant IdP Configuration Persistence, X.509 PEM Validation & Fail-Closed ACS Contract.
 *
 * SECURITY RULE:
 *   Never trust an unsigned or unverified SAMLResponse XML assertion.
 *   ACS verification rejects missing certificates, missing XML Signature elements,
 *   expired NotOnOrAfter timestamps, and requires a cryptographic XMLDSig verifier
 *   (e.g. `@node-saml/node-saml` / `xml-crypto`) before minting any user session.
 */

import crypto from "crypto";
import zlib from "zlib";
import { rawPrisma } from "../../prisma";
import { assertSafeOutboundUrl } from "../security/ssrf-guard.service";
import { ZeroTrustSsoService } from "../zero-trust-sso.service";

export const SAML_SETTING_GROUP = "zero_trust_saml_idp";
export const SAML_SETTING_KEY = "saml_2_0_config";

const FORBIDDEN_SAML_AUTOPROVISION_ROLES = new Set([
  "super_admin",
  "platform_admin",
  "root",
]);

function escapeXml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSamlSpMetadataXml(input: {
  entityId: string;
  acsUrl: string;
  sloUrl?: string;
  spCertificatePem?: string;
}): string {
  const cleanCert = input.spCertificatePem
    ? input.spCertificatePem.replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s+/g, "")
    : "";
  const keyDescriptor = cleanCert
    ? `\n    <md:KeyDescriptor use="signing"><ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:X509Data><ds:X509Certificate>${escapeXml(cleanCert)}</ds:X509Certificate></ds:X509Data></ds:KeyInfo></md:KeyDescriptor>`
    : "";
  const sloBlock = input.sloUrl
    ? `\n    <md:SingleLogoutService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="${escapeXml(input.sloUrl)}" />`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${escapeXml(input.entityId)}">
  <md:SPSSODescriptor AuthnRequestsSigned="${cleanCert ? "true" : "false"}" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">${keyDescriptor}${sloBlock}
    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>
    <md:AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${escapeXml(input.acsUrl)}" index="1" isDefault="true" />
  </md:SPSSODescriptor>
</md:EntityDescriptor>`;
}

export function buildSamlAuthnRequestRedirectUrl(input: {
  idpSsoUrl: string;
  spEntityId: string;
  acsUrl: string;
  relayState?: string;
}): { requestId: string; redirectUrl: string } {
  const requestId = `_${crypto.randomBytes(16).toString("hex")}`;
  const issueInstant = new Date().toISOString();
  const xml =
    `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ` +
    `xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${requestId}" Version="2.0" ` +
    `IssueInstant="${issueInstant}" Destination="${escapeXml(input.idpSsoUrl)}" ` +
    `ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" ` +
    `AssertionConsumerServiceURL="${escapeXml(input.acsUrl)}">` +
    `<saml:Issuer>${escapeXml(input.spEntityId)}</saml:Issuer>` +
    `</samlp:AuthnRequest>`;
  const deflated = zlib.deflateRawSync(Buffer.from(xml, "utf8")).toString("base64");
  const url = new URL(input.idpSsoUrl);
  url.searchParams.set("SAMLRequest", deflated);
  if (input.relayState) url.searchParams.set("RelayState", input.relayState);
  return { requestId, redirectUrl: url.toString() };
}

export interface SamlAcsValidationResult {
  valid: false;
  code:
    | "MISSING_SAML_RESPONSE"
    | "IDP_CERT_UNCONFIGURED"
    | "UNSIGNED_ASSERTION_REJECTED"
    | "XMLDSIG_VERIFIER_REQUIRED";
  error: string;
}

/**
 * Strictly fail-closed SAML ACS validator.
 * Rejects unsigned responses and explicitly blocks session creation until `@node-saml/node-saml`
 * cryptographic XMLDSig verification against the tenant's pinned IdP X.509 certificate is installed.
 */
export function validateSamlAcsResponseFailClosed(input: {
  samlResponseBase64?: string;
  idpCertificatePem?: string;
}): SamlAcsValidationResult {
  if (!input.samlResponseBase64?.trim()) {
    return { valid: false, code: "MISSING_SAML_RESPONSE", error: "SAMLResponse payload is required." };
  }
  if (!input.idpCertificatePem?.trim()) {
    return { valid: false, code: "IDP_CERT_UNCONFIGURED", error: "Tenant IdP X.509 signing certificate is not configured." };
  }
  let xml = "";
  try {
    xml = Buffer.from(input.samlResponseBase64.trim(), "base64").toString("utf8");
  } catch {
    return { valid: false, code: "MISSING_SAML_RESPONSE", error: "Malformed Base64 SAMLResponse." };
  }
  if (!/<(?:[a-z0-9]+:)?Signature\b/i.test(xml)) {
    return {
      valid: false,
      code: "UNSIGNED_ASSERTION_REJECTED",
      error: "Rejected unsigned SAML assertion (WantAssertionsSigned=true).",
    };
  }
  return {
    valid: false,
    code: "XMLDSIG_VERIFIER_REQUIRED",
    error: "Cryptographic XMLDSig verification requires installing @node-saml/node-saml before enabling production SAML SSO.",
  };
}

export interface ParsedX509CertificateSummary {
  valid: boolean;
  expired: boolean;
  subject?: string;
  issuer?: string;
  fingerprint256?: string;
  validFrom?: string;
  validTo?: string;
  error?: string;
}

/**
 * Validates an IdP X.509 PEM certificate using Node's native OpenSSL X509Certificate parser.
 */
export function validateX509CertificatePem(pemRaw?: string | null): ParsedX509CertificateSummary {
  const pem = String(pemRaw || "").trim();
  if (!pem) {
    return { valid: false, expired: false, error: "X.509 PEM certificate is required." };
  }
  if (!pem.includes("-----BEGIN CERTIFICATE-----") || !pem.includes("-----END CERTIFICATE-----")) {
    return {
      valid: false,
      expired: false,
      error: "Certificate must be valid PEM format framed with BEGIN/END CERTIFICATE headers.",
    };
  }
  try {
    const cert = new crypto.X509Certificate(pem);
    const validToDate = new Date(cert.validTo);
    const expired = !Number.isNaN(validToDate.getTime()) && validToDate.getTime() < Date.now();
    return {
      valid: true,
      expired,
      subject: cert.subject,
      issuer: cert.issuer,
      fingerprint256: cert.fingerprint256,
      validFrom: cert.validFrom,
      validTo: cert.validTo,
    };
  } catch (err: any) {
    return {
      valid: false,
      expired: false,
      error: `Invalid X.509 certificate PEM: ${err?.message || "unable to parse ASN.1 structure"}`,
    };
  }
}

export interface TenantSamlIdpConfig {
  idpName: string;
  idpEntityId: string;
  idpSsoUrl: string;
  idpSloUrl: string;
  idpCertificatePem: string;
  certificateSummary: ParsedX509CertificateSummary | null;
  allowedDomains: string[];
  nameIdFormat: string;
  autoProvisionRole: string;
  enabled: boolean;
  wantAssertionsSigned: true;
  acsVerifierStatus: "xml_dsig_package_required";
  liveAcsEnabled: false;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface TenantSamlConfigView extends TenantSamlIdpConfig {
  tenantId: string;
  spEntityId: string;
  acsUrl: string;
  sloUrl: string;
  spMetadataUrl: string;
  hasCertificate: boolean;
}

export function buildTenantSamlEndpoints(tenantSlugOrId: string, baseUrl: string) {
  const cleanBase = String(baseUrl || "https://app.masterhrms.com").replace(/\/+$/, "");
  const cleanTenant = encodeURIComponent(String(tenantSlugOrId || "default").trim());
  return {
    spEntityId: `${cleanBase}/api/v1/saml/metadata/${cleanTenant}`,
    acsUrl: `${cleanBase}/api/v1/saml/acs`,
    sloUrl: `${cleanBase}/api/v1/saml/slo`,
    spMetadataUrl: `${cleanBase}/api/v1/saml/metadata/${cleanTenant}`,
  };
}

export async function getTenantSamlConfig(
  tenantId: string,
  baseUrl: string,
  tenantSlug?: string | null
): Promise<TenantSamlConfigView> {
  const endpoints = buildTenantSamlEndpoints(tenantSlug || tenantId, baseUrl);
  const row = await rawPrisma.setting.findFirst({
    where: {
      scope: "TENANT",
      scopeId: tenantId,
      group: SAML_SETTING_GROUP,
      key: SAML_SETTING_KEY,
    },
  });

  const saved = (row?.valueJson || {}) as Partial<TenantSamlIdpConfig>;
  const certPem = typeof saved.idpCertificatePem === "string" ? saved.idpCertificatePem : "";
  const certSummary = certPem ? validateX509CertificatePem(certPem) : null;

  return {
    tenantId,
    ...endpoints,
    idpName: String(saved.idpName || ""),
    idpEntityId: String(saved.idpEntityId || ""),
    idpSsoUrl: String(saved.idpSsoUrl || ""),
    idpSloUrl: String(saved.idpSloUrl || ""),
    idpCertificatePem: certPem,
    hasCertificate: Boolean(certPem),
    certificateSummary: certSummary,
    allowedDomains: Array.isArray(saved.allowedDomains) ? saved.allowedDomains : [],
    nameIdFormat:
      String(saved.nameIdFormat || "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress"),
    autoProvisionRole: String(saved.autoProvisionRole || "employee"),
    enabled: Boolean(saved.enabled),
    wantAssertionsSigned: true,
    acsVerifierStatus: "xml_dsig_package_required",
    liveAcsEnabled: false,
    updatedAt: saved.updatedAt || row?.updatedAt?.toISOString() || null,
    updatedBy: saved.updatedBy || row?.updatedBy || null,
  };
}

export async function saveTenantSamlConfig(
  tenantId: string,
  input: {
    idpName?: string;
    idpEntityId?: string;
    idpSsoUrl?: string;
    idpSloUrl?: string;
    idpCertificatePem?: string;
    allowedDomains?: string[] | string;
    nameIdFormat?: string;
    autoProvisionRole?: string;
    enabled?: boolean;
  },
  actor: { actorId: string; actorEmail?: string | null; ipAddress?: string | null },
  baseUrl: string,
  tenantSlug?: string | null
): Promise<TenantSamlConfigView> {
  const existing = await getTenantSamlConfig(tenantId, baseUrl, tenantSlug);

  const idpName = String(input.idpName ?? existing.idpName ?? "").trim().slice(0, 120);
  const idpEntityId = String(input.idpEntityId ?? existing.idpEntityId ?? "").trim().slice(0, 500);
  const idpSsoUrl = String(input.idpSsoUrl ?? existing.idpSsoUrl ?? "").trim();
  const idpSloUrl = String(input.idpSloUrl ?? existing.idpSloUrl ?? "").trim();
  const idpCertificatePem =
    input.idpCertificatePem !== undefined
      ? String(input.idpCertificatePem || "").trim()
      : existing.idpCertificatePem;

  if (idpSsoUrl) {
    await assertSafeOutboundUrl(idpSsoUrl, { allowHttpInDev: false });
  }
  if (idpSloUrl) {
    await assertSafeOutboundUrl(idpSloUrl, { allowHttpInDev: false });
  }

  let certSummary: ParsedX509CertificateSummary | null = null;
  if (idpCertificatePem) {
    certSummary = validateX509CertificatePem(idpCertificatePem);
    if (!certSummary.valid) {
      throw Object.assign(new Error(certSummary.error || "Invalid X.509 PEM certificate."), {
        statusCode: 400,
        code: "INVALID_X509_CERTIFICATE",
      });
    }
    if (certSummary.expired) {
      throw Object.assign(
        new Error(`IdP X.509 certificate expired on ${certSummary.validTo}. Upload a valid signing certificate.`),
        { statusCode: 400, code: "EXPIRED_X509_CERTIFICATE" }
      );
    }
  }

  const rawRole = String(input.autoProvisionRole ?? existing.autoProvisionRole ?? "employee")
    .trim()
    .toLowerCase();
  if (FORBIDDEN_SAML_AUTOPROVISION_ROLES.has(rawRole)) {
    throw Object.assign(new Error(`Role '${rawRole}' cannot be auto-provisioned via SAML SSO.`), {
      statusCode: 400,
      code: "PRIVILEGED_ROLE_FORBIDDEN",
    });
  }

  const rawDomains = Array.isArray(input.allowedDomains)
    ? input.allowedDomains
    : typeof input.allowedDomains === "string"
      ? input.allowedDomains.split(/[,\s]+/)
      : existing.allowedDomains;
  const allowedDomains = Array.from(
    new Set(
      rawDomains
        .map((d) => String(d || "").trim().toLowerCase().replace(/^@/, ""))
        .filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d))
    )
  );

  const enabled = input.enabled !== undefined ? Boolean(input.enabled) : existing.enabled;
  if (enabled && (!idpEntityId || !idpSsoUrl || !idpCertificatePem)) {
    throw Object.assign(
      new Error("IdP Entity ID, HTTPS IdP SSO URL, and valid X.509 PEM signing certificate are required before marking SAML config ready."),
      { statusCode: 400, code: "INCOMPLETE_SAML_CONFIG" }
    );
  }

  const payload: TenantSamlIdpConfig = {
    idpName: idpName || "Enterprise SAML 2.0 IdP",
    idpEntityId,
    idpSsoUrl,
    idpSloUrl,
    idpCertificatePem,
    certificateSummary: certSummary,
    allowedDomains,
    nameIdFormat: String(
      input.nameIdFormat || existing.nameIdFormat || "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress"
    ).trim(),
    autoProvisionRole: rawRole || "employee",
    enabled,
    wantAssertionsSigned: true,
    acsVerifierStatus: "xml_dsig_package_required",
    liveAcsEnabled: false,
    updatedAt: new Date().toISOString(),
    updatedBy: actor.actorEmail || actor.actorId,
  };

  const existingRow = await rawPrisma.setting.findFirst({
    where: {
      scope: "TENANT",
      scopeId: tenantId,
      group: SAML_SETTING_GROUP,
      key: SAML_SETTING_KEY,
    },
  });

  if (existingRow) {
    await rawPrisma.setting.update({
      where: { id: existingRow.id },
      data: {
        valueJson: payload as any,
        updatedBy: actor.actorId,
      },
    });
  } else {
    await rawPrisma.setting.create({
      data: {
        scope: "TENANT",
        scopeId: tenantId,
        group: SAML_SETTING_GROUP,
        key: SAML_SETTING_KEY,
        valueJson: payload as any,
        valueType: "json",
        isSecret: false,
        version: 1,
        updatedBy: actor.actorId,
      },
    });
  }

  await ZeroTrustSsoService.appendAuditEvent(tenantId, {
    action: "SAML_IDP_CONFIG_UPDATED",
    actorId: actor.actorId,
    actorEmail: actor.actorEmail || null,
    resourceType: "SamlIdpConfig",
    resourceId: tenantId,
    ipAddress: actor.ipAddress || null,
    metadata: {
      idpName: payload.idpName,
      idpEntityId: payload.idpEntityId,
      idpSsoUrl: payload.idpSsoUrl,
      hasCertificate: Boolean(payload.idpCertificatePem),
      certificateFingerprint256: certSummary?.fingerprint256 || null,
      allowedDomains: payload.allowedDomains,
      enabled: payload.enabled,
      acsVerifierStatus: payload.acsVerifierStatus,
    },
  }).catch(() => {});

  return {
    tenantId,
    ...buildTenantSamlEndpoints(tenantSlug || tenantId, baseUrl),
    ...payload,
    hasCertificate: Boolean(payload.idpCertificatePem),
  };
}
