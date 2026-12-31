import crypto from "crypto";
import fs from "fs";
import jwt from "jsonwebtoken";
import { rawPrisma as prisma } from "../prisma";
import { decryptSecret, encryptSecret } from "./settings/settings.service";

const DIGITAL_WALLET_CONFIG_SLUG = "system-platform-digital-wallet";
const DEFAULT_GOOGLE_PROJECT_ID = String(process.env.GOOGLE_CLOUD_PROJECT_ID || "").trim();
const DEFAULT_PRODUCTION_DOMAIN = "https://masterhrms.com";

export const MASTERHRMS_GOOGLE_SUITE_APIS = [
  "walletobjects.googleapis.com",
  "slides.googleapis.com",
  "sheets.googleapis.com",
  "forms.googleapis.com",
  "docs.googleapis.com",
  "calendar-json.googleapis.com",
  "meet.googleapis.com",
  "drive.googleapis.com",
  "apikeys.googleapis.com",
] as const;

interface EncryptedBlob {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion?: string;
}

interface StoredDigitalWalletConfig {
  googleEnabled?: boolean;
  googleProjectId?: string;
  googleIssuerId?: string;
  googleServiceAccountEmail?: string;
  googlePrivateKeyEnc?: string;
  googleApiKeyEnc?: string;
  googleApiKeyUid?: string;
  googleEnabledApis?: string[];
  googleProductionDomain?: string;
  googleLastTestStatus?: "success" | "failed" | "idle";
  googleLastTestMessage?: string;
  googleLastTestedAt?: string;

  appleEnabled?: boolean;
  applePassTypeId?: string;
  appleTeamId?: string;
  applePassCertEnc?: string;
  applePassKeyEnc?: string;
  appleWwdrCertEnc?: string;
  appleKeyPassphraseEnc?: string;

  updatedAt?: string;
  updatedBy?: string;
}

export interface ResolvedDigitalWalletConfig {
  google: {
    enabled: boolean;
    configured: boolean;
    projectId: string;
    issuerId: string | null;
    serviceAccountEmail: string | null;
    privateKey: string | null;
    apiKey: string | null;
    apiKeyUid: string | null;
    enabledApis: string[];
    productionDomain: string;
    missingFields: string[];
    source: "super-admin" | "env" | "none";
    lastTestStatus: "success" | "failed" | "idle";
    lastTestMessage: string;
    lastTestedAt: string | null;
  };
  apple: {
    enabled: boolean;
    configured: boolean;
    passTypeIdentifier: string;
    teamIdentifier: string;
    passCertPem: string | null;
    passKeyPem: string | null;
    wwdrCertPem: string | null;
    passKeyPassphrase?: string;
    missingFields: string[];
    source: "super-admin" | "env" | "none";
  };
  updatedAt: string | null;
}

function encStr(plain?: string | null): string | undefined {
  const val = (plain || "").trim();
  if (!val) return undefined;
  return JSON.stringify(encryptSecret(val));
}

function decStr(blob?: string | null): string | null {
  if (!blob) return null;
  try {
    const parsed = JSON.parse(blob) as any;
    if (parsed?.ciphertext && parsed?.iv && parsed?.authTag) {
      return decryptSecret(parsed.ciphertext, parsed.iv, parsed.authTag);
    }
    return blob;
  } catch {
    return blob;
  }
}

function resolvePemEnv(envName: string): string | null {
  const raw = (process.env[envName] || "").trim();
  if (!raw) return null;
  if (raw.includes("-----BEGIN")) return raw.replace(/\\n/g, "\n");
  if (fs.existsSync(raw)) return fs.readFileSync(raw, "utf8");
  try {
    const decoded = Buffer.from(raw, "base64").toString("utf8");
    if (decoded.includes("-----BEGIN")) return decoded;
  } catch {
    // ignore
  }
  return null;
}

function normalizePem(raw?: string | null): string | null {
  const val = (raw || "").trim();
  if (!val) return null;
  const unescaped = val.replace(/\\n/g, "\n");
  if (unescaped.includes("-----BEGIN")) return unescaped;
  try {
    const decoded = Buffer.from(val, "base64").toString("utf8");
    if (decoded.includes("-----BEGIN")) return decoded;
  } catch {
    // ignore
  }
  return unescaped;
}

export async function loadStoredWalletConfig(): Promise<StoredDigitalWalletConfig> {
  try {
    const page = await prisma.cmsPage.findUnique({
      where: { slug: DIGITAL_WALLET_CONFIG_SLUG },
    });
    const content = (page?.content as unknown as StoredDigitalWalletConfig) || {};
    return typeof content === "object" && content !== null ? content : {};
  } catch {
    return {};
  }
}

export async function getResolvedDigitalWalletConfig(): Promise<ResolvedDigitalWalletConfig> {
  const stored = await loadStoredWalletConfig();

  // Google Wallet: DB Super Admin config takes priority over process.env
  const dbGoogleKey = normalizePem(decStr(stored.googlePrivateKeyEnc));
  const envGoogleKey = resolvePemEnv("GOOGLE_WALLET_PRIVATE_KEY");
  const googlePrivateKey = dbGoogleKey || envGoogleKey;

  const dbGoogleApiKey = decStr(stored.googleApiKeyEnc);
  const envGoogleApiKey = (process.env.GOOGLE_CLOUD_API_KEY || process.env.GOOGLE_API_KEY || "").trim() || null;
  const googleApiKey = dbGoogleApiKey || envGoogleApiKey;
  const googleApiKeyUid = (stored.googleApiKeyUid || "").trim() || null;
  const googleEnabledApis = Array.isArray(stored.googleEnabledApis) ? stored.googleEnabledApis : [];
  const googleProductionDomain =
    (stored.googleProductionDomain || "").trim().replace(/\/+$/, "") || DEFAULT_PRODUCTION_DOMAIN;

  const googleIssuerId =
    (stored.googleIssuerId || "").trim() || (process.env.GOOGLE_WALLET_ISSUER_ID || "").trim() || null;
  const googleServiceAccountEmail =
    (stored.googleServiceAccountEmail || "").trim() ||
    (process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL || "").trim() ||
    null;
  const googleProjectId =
    (stored.googleProjectId || "").trim() ||
    (process.env.GOOGLE_CLOUD_PROJECT || "").trim() ||
    DEFAULT_GOOGLE_PROJECT_ID;

  const googleMissing: string[] = [];
  if (!googleIssuerId) googleMissing.push("GOOGLE_WALLET_ISSUER_ID");
  if (!googleServiceAccountEmail) googleMissing.push("GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL");
  if (!googlePrivateKey) googleMissing.push("GOOGLE_WALLET_PRIVATE_KEY");

  const hasDbGoogle = Boolean(
    stored.googleIssuerId ||
      stored.googleServiceAccountEmail ||
      stored.googlePrivateKeyEnc ||
      stored.googleApiKeyEnc
  );
  const googleEnabled =
    stored.googleEnabled !== undefined ? Boolean(stored.googleEnabled) : googleMissing.length === 0;
  const googleConfigured = googleEnabled && googleMissing.length === 0;

  // Apple Wallet: DB Super Admin config takes priority over process.env
  const dbAppleCert = normalizePem(decStr(stored.applePassCertEnc));
  const dbAppleKey = normalizePem(decStr(stored.applePassKeyEnc));
  const dbAppleWwdr = normalizePem(decStr(stored.appleWwdrCertEnc));
  const dbApplePassphrase = decStr(stored.appleKeyPassphraseEnc) || undefined;

  const applePassTypeIdentifier =
    (stored.applePassTypeId || "").trim() ||
    (process.env.APPLE_WALLET_PASS_TYPE_ID || "pass.com.masterhrms.employeeid").trim();
  const appleTeamIdentifier =
    (stored.appleTeamId || "").trim() || (process.env.APPLE_WALLET_TEAM_ID || "").trim();
  const applePassCertPem = dbAppleCert || resolvePemEnv("APPLE_WALLET_PASS_CERT_PEM");
  const applePassKeyPem = dbAppleKey || resolvePemEnv("APPLE_WALLET_PASS_KEY_PEM");
  const appleWwdrCertPem = dbAppleWwdr || resolvePemEnv("APPLE_WALLET_WWDR_CERT_PEM");
  const appleKeyPassphrase =
    dbApplePassphrase || (process.env.APPLE_WALLET_KEY_PASSPHRASE || "").trim() || undefined;

  const appleMissing: string[] = [];
  if (!appleTeamIdentifier) appleMissing.push("APPLE_WALLET_TEAM_ID");
  if (!applePassCertPem) appleMissing.push("APPLE_WALLET_PASS_CERT_PEM");
  if (!applePassKeyPem) appleMissing.push("APPLE_WALLET_PASS_KEY_PEM");
  if (!appleWwdrCertPem) appleMissing.push("APPLE_WALLET_WWDR_CERT_PEM");

  const hasDbApple = Boolean(stored.appleTeamId || stored.applePassCertEnc || stored.applePassKeyEnc);
  const appleEnabled =
    stored.appleEnabled !== undefined ? Boolean(stored.appleEnabled) : appleMissing.length === 0;
  const appleConfigured = appleEnabled && appleMissing.length === 0;

  return {
    google: {
      enabled: googleEnabled,
      configured: googleConfigured,
      projectId: googleProjectId,
      issuerId: googleIssuerId,
      serviceAccountEmail: googleServiceAccountEmail,
      privateKey: googlePrivateKey,
      apiKey: googleApiKey,
      apiKeyUid: googleApiKeyUid,
      enabledApis: googleEnabledApis,
      productionDomain: googleProductionDomain,
      missingFields: googleMissing,
      source: hasDbGoogle ? "super-admin" : envGoogleKey ? "env" : "none",
      lastTestStatus: stored.googleLastTestStatus || "idle",
      lastTestMessage: stored.googleLastTestMessage || "",
      lastTestedAt: stored.googleLastTestedAt || null,
    },
    apple: {
      enabled: appleEnabled,
      configured: appleConfigured,
      passTypeIdentifier: applePassTypeIdentifier,
      teamIdentifier: appleTeamIdentifier,
      passCertPem: applePassCertPem,
      passKeyPem: applePassKeyPem,
      wwdrCertPem: appleWwdrCertPem,
      passKeyPassphrase: appleKeyPassphrase,
      missingFields: appleMissing,
      source: hasDbApple ? "super-admin" : applePassCertPem ? "env" : "none",
    },
    updatedAt: stored.updatedAt || null,
  };
}

export async function getSanitizedDigitalWalletConfig() {
  const resolved = await getResolvedDigitalWalletConfig();
  return {
    google: {
      enabled: resolved.google.enabled,
      configured: resolved.google.configured,
      projectId: resolved.google.projectId,
      issuerId: resolved.google.issuerId || "",
      serviceAccountEmail: resolved.google.serviceAccountEmail || "",
      hasPrivateKey: Boolean(resolved.google.privateKey),
      hasApiKey: Boolean(resolved.google.apiKey),
      apiKeyUid: resolved.google.apiKeyUid || "",
      enabledApis: resolved.google.enabledApis,
      productionDomain: resolved.google.productionDomain,
      missingFields: resolved.google.missingFields,
      source: resolved.google.source,
      lastTestStatus: resolved.google.lastTestStatus,
      lastTestMessage: resolved.google.lastTestMessage,
      lastTestedAt: resolved.google.lastTestedAt,
      consoleEnableApiUrl: `https://console.cloud.google.com/apis/library/walletobjects.googleapis.com?project=${encodeURIComponent(
        resolved.google.projectId
      )}`,
      consoleCredentialsUrl: `https://console.cloud.google.com/apis/credentials?project=${encodeURIComponent(
        resolved.google.projectId
      )}`,
      walletBusinessConsoleUrl: "https://pay.google.com/business/console",
    },
    apple: {
      enabled: resolved.apple.enabled,
      configured: resolved.apple.configured,
      passTypeIdentifier: resolved.apple.passTypeIdentifier,
      teamIdentifier: resolved.apple.teamIdentifier,
      hasPassCert: Boolean(resolved.apple.passCertPem),
      hasPassKey: Boolean(resolved.apple.passKeyPem),
      hasWwdrCert: Boolean(resolved.apple.wwdrCertPem),
      hasKeyPassphrase: Boolean(resolved.apple.passKeyPassphrase),
      missingFields: resolved.apple.missingFields,
      source: resolved.apple.source,
    },
    updatedAt: resolved.updatedAt,
  };
}

export interface SaveDigitalWalletInput {
  googleEnabled?: boolean;
  googleProjectId?: string;
  googleIssuerId?: string;
  googleServiceAccountEmail?: string;
  googlePrivateKey?: string;
  googleApiKey?: string;
  googleProductionDomain?: string;
  googleServiceAccountJson?: string;
  clearGooglePrivateKey?: boolean;
  clearGoogleApiKey?: boolean;

  appleEnabled?: boolean;
  applePassTypeId?: string;
  appleTeamId?: string;
  applePassCertPem?: string;
  applePassKeyPem?: string;
  appleWwdrCertPem?: string;
  appleKeyPassphrase?: string;
}

export async function saveDigitalWalletConfig(
  input: SaveDigitalWalletInput,
  userId?: string
) {
  const existing = await loadStoredWalletConfig();
  const next: StoredDigitalWalletConfig = { ...existing };

  // Optional 1-paste Google Service Account JSON parser
  if (input.googleServiceAccountJson && input.googleServiceAccountJson.trim()) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(input.googleServiceAccountJson.trim()) as Record<string, unknown>;
    } catch {
      throw new Error("Invalid Google Service Account JSON format.");
    }
    if (typeof parsed.client_email === "string" && parsed.client_email.trim()) {
      next.googleServiceAccountEmail = parsed.client_email.trim();
    }
    if (typeof parsed.project_id === "string" && parsed.project_id.trim()) {
      next.googleProjectId = parsed.project_id.trim();
    }
    if (typeof parsed.private_key === "string" && parsed.private_key.includes("-----BEGIN")) {
      next.googlePrivateKeyEnc = encStr(parsed.private_key);
    }
  }

  if (typeof input.googleEnabled === "boolean") next.googleEnabled = input.googleEnabled;
  if (typeof input.googleProjectId === "string") next.googleProjectId = input.googleProjectId.trim();
  if (typeof input.googleIssuerId === "string") next.googleIssuerId = input.googleIssuerId.trim();
  if (typeof input.googleServiceAccountEmail === "string") {
    next.googleServiceAccountEmail = input.googleServiceAccountEmail.trim();
  }
  if (input.clearGooglePrivateKey) {
    delete next.googlePrivateKeyEnc;
  } else if (
    typeof input.googlePrivateKey === "string" &&
    input.googlePrivateKey.trim() &&
    !input.googlePrivateKey.includes("••••")
  ) {
    next.googlePrivateKeyEnc = encStr(input.googlePrivateKey);
  }

  if (input.clearGoogleApiKey) {
    delete next.googleApiKeyEnc;
  } else if (
    typeof input.googleApiKey === "string" &&
    input.googleApiKey.trim() &&
    !input.googleApiKey.includes("••••")
  ) {
    next.googleApiKeyEnc = encStr(input.googleApiKey);
  }

  if (typeof input.googleProductionDomain === "string" && input.googleProductionDomain.trim()) {
    next.googleProductionDomain = input.googleProductionDomain.trim().replace(/\/+$/, "");
  }

  if (typeof input.appleEnabled === "boolean") next.appleEnabled = input.appleEnabled;
  if (typeof input.applePassTypeId === "string") next.applePassTypeId = input.applePassTypeId.trim();
  if (typeof input.appleTeamId === "string") next.appleTeamId = input.appleTeamId.trim();
  if (
    typeof input.applePassCertPem === "string" &&
    input.applePassCertPem.trim() &&
    !input.applePassCertPem.includes("••••")
  ) {
    next.applePassCertEnc = encStr(input.applePassCertPem);
  }
  if (
    typeof input.applePassKeyPem === "string" &&
    input.applePassKeyPem.trim() &&
    !input.applePassKeyPem.includes("••••")
  ) {
    next.applePassKeyEnc = encStr(input.applePassKeyPem);
  }
  if (
    typeof input.appleWwdrCertPem === "string" &&
    input.appleWwdrCertPem.trim() &&
    !input.appleWwdrCertPem.includes("••••")
  ) {
    next.appleWwdrCertEnc = encStr(input.appleWwdrCertPem);
  }
  if (
    typeof input.appleKeyPassphrase === "string" &&
    input.appleKeyPassphrase.trim() &&
    !input.appleKeyPassphrase.includes("••••")
  ) {
    next.appleKeyPassphraseEnc = encStr(input.appleKeyPassphrase);
  }

  next.updatedAt = new Date().toISOString();
  next.updatedBy = userId || "super-admin";

  await prisma.cmsPage.upsert({
    where: { slug: DIGITAL_WALLET_CONFIG_SLUG },
    update: {
      title: "System Platform Digital Wallet Config",
      content: next as any,
      published: true,
      updatedBy: userId || "super-admin",
    },
    create: {
      slug: DIGITAL_WALLET_CONFIG_SLUG,
      title: "System Platform Digital Wallet Config",
      content: next as any,
      published: true,
      updatedBy: userId || "super-admin",
    },
  });

  return getSanitizedDigitalWalletConfig();
}

/**
 * Tests Google Wallet RS256 signing locally AND verifies/batch-enables all 9 Google Cloud Suite APIs
 * (Wallet, Slides, Sheets, Forms, Docs, Calendar, Meet, Drive, API Keys) on the configured GCP project
 * using the stored Service Account credentials.
 */
export async function testAndEnableGoogleWalletApi(userId?: string): Promise<{
  ok: boolean;
  jwtSigned: boolean;
  apiEnabled: boolean | null;
  enabledApis: string[];
  hasApiKey: boolean;
  message: string;
}> {
  const resolved = await getResolvedDigitalWalletConfig();
  const { issuerId, serviceAccountEmail, privateKey, projectId, apiKey } = resolved.google;

  if (!serviceAccountEmail || !privateKey) {
    return {
      ok: false,
      jwtSigned: false,
      apiEnabled: null,
      enabledApis: resolved.google.enabledApis,
      hasApiKey: Boolean(apiKey),
      message: `Missing Service Account credentials: ${resolved.google.missingFields.join(", ")}`,
    };
  }

  let jwtSigned = false;
  try {
    // 1. Validate RS256 private key by signing a dry-run savetowallet JWT
    jwt.sign(
      {
        iss: serviceAccountEmail,
        aud: "google",
        typ: "savetowallet",
        iat: Math.floor(Date.now() / 1000),
        payload: { genericObjects: [] },
      },
      privateKey,
      { algorithm: "RS256" }
    );
    jwtSigned = true;
  } catch (err: any) {
    const msg = `RS256 private key signing failed: ${err?.message || "Invalid PEM private key"}`;
    await recordGoogleTestResult("failed", msg, userId);
    return {
      ok: false,
      jwtSigned: false,
      apiEnabled: null,
      enabledApis: resolved.google.enabledApis,
      hasApiKey: Boolean(apiKey),
      message: msg,
    };
  }

  // 2. Exchange Service Account JWT for Google OAuth2 access token to check/batch-enable all 9 Google Suite APIs
  let apiEnabled: boolean | null = null;
  let verifiedEnabledApis: string[] = [...resolved.google.enabledApis];
  let detailMsg = issuerId
    ? `Google Wallet RS256 JWT signing verified on ${projectId}! Ready to issue employee passes.`
    : `Service Account RS256 key verified on ${projectId}! Add your 19-digit Google Wallet Issuer ID from pay.google.com/business/console to activate 1-tap Wallet passes.`;

  try {
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
    const claim = Buffer.from(
      JSON.stringify({
        iss: serviceAccountEmail,
        scope:
          "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/wallet_object.issuer",
        aud: "https://oauth2.googleapis.com/token",
        exp: now + 3600,
        iat: now,
      })
    ).toString("base64url");
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(`${header}.${claim}`);
    const sig = signer.sign(privateKey, "base64url");

    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: `${header}.${claim}.${sig}`,
      }),
    });
    const tokenData = (await tokenResp.json()) as { access_token?: string };

    if (tokenData.access_token && projectId) {
      // Batch-enable all 9 Google Cloud Suite APIs
      const batchUrl = `https://serviceusage.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/services:batchEnable`;
      const batchResp = await fetch(batchUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ serviceIds: [...MASTERHRMS_GOOGLE_SUITE_APIS] }),
      });

      if (batchResp.ok) {
        apiEnabled = true;
        verifiedEnabledApis = [...MASTERHRMS_GOOGLE_SUITE_APIS];
        detailMsg = issuerId
          ? `Verified RS256 signing & all ${verifiedEnabledApis.length} Google Suite APIs are ENABLED on ${projectId}.`
          : `All ${verifiedEnabledApis.length} Google Suite APIs & RS256 signing verified on ${projectId}. Add your Google Wallet Issuer ID to complete live pass issuance.`;
      } else {
        // Fallback: check individual walletobjects service status
        const checkUrl = `https://serviceusage.googleapis.com/v1/projects/${encodeURIComponent(
          projectId
        )}/services/walletobjects.googleapis.com`;
        const checkResp = await fetch(checkUrl, {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (checkResp.ok) {
          const checkJson = (await checkResp.json()) as { state?: string };
          apiEnabled = checkJson.state === "ENABLED";
          if (apiEnabled) {
            detailMsg = issuerId
              ? `Verified RS256 signing & confirmed walletobjects.googleapis.com is ENABLED on ${projectId}.`
              : `Verified RS256 signing & confirmed walletobjects.googleapis.com is ENABLED on ${projectId}. Add your Google Wallet Issuer ID to issue live passes.`;
          }
        }
      }
    }
  } catch {
    // Network/scope restriction on serviceusage is non-fatal when RS256 signing succeeded
  }

  await recordGoogleTestResult("success", detailMsg, userId, verifiedEnabledApis);
  return {
    ok: true,
    jwtSigned,
    apiEnabled,
    enabledApis: verifiedEnabledApis,
    hasApiKey: Boolean(apiKey),
    message: detailMsg,
  };
}

async function recordGoogleTestResult(
  status: "success" | "failed",
  message: string,
  userId?: string,
  enabledApis?: string[]
) {
  const existing = await loadStoredWalletConfig();
  await prisma.cmsPage.upsert({
    where: { slug: DIGITAL_WALLET_CONFIG_SLUG },
    update: {
      title: "System Platform Digital Wallet Config",
      content: {
        ...existing,
        ...(enabledApis && enabledApis.length > 0 ? { googleEnabledApis: enabledApis } : {}),
        googleLastTestStatus: status,
        googleLastTestMessage: message,
        googleLastTestedAt: new Date().toISOString(),
      } as any,
      published: true,
      updatedBy: userId || "super-admin",
    },
    create: {
      slug: DIGITAL_WALLET_CONFIG_SLUG,
      title: "System Platform Digital Wallet Config",
      content: {
        ...existing,
        ...(enabledApis && enabledApis.length > 0 ? { googleEnabledApis: enabledApis } : {}),
        googleLastTestStatus: status,
        googleLastTestMessage: message,
        googleLastTestedAt: new Date().toISOString(),
      } as any,
      published: true,
      updatedBy: userId || "super-admin",
    },
  });
}
