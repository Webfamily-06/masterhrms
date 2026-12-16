import "dotenv/config";
import { rawPrisma } from "../prisma";
import { getEmailCryptoConfigDiagnostics } from "../lib/crypto-config";
import {
  encryptEmailSecret,
  tryDecryptEmailSecret,
} from "../services/email/user-email-crypto.service";
import { parseOAuthMailSecret, OAUTH_SECRET_PREFIX } from "../services/email/mail-oauth.service";

export interface CredentialAuditItem {
  id: string;
  tenantId: string;
  userId: string;
  email: string;
  provider: string | null;
  authMode: string | null;
  status: string;
  incomingState: "ACTIVE" | "LEGACY_RING" | "KEY_MISMATCH" | "INVALID_PAYLOAD" | "MISSING";
  smtpState: "ACTIVE" | "LEGACY_RING" | "KEY_MISMATCH" | "INVALID_PAYLOAD" | "MISSING";
  action: "NOOP" | "REENCRYPT_ELIGIBLE" | "REENCRYPTED" | "REAUTH_REQUIRED" | "SKIPPED_INVALID";
}

export async function auditAndReencryptMailCredentials(
  dbClient: { userEmailAccount: { findMany: any; update: any } },
  options: { apply?: boolean; accountId?: string; tenantId?: string } = {}
): Promise<{
  diagnostics: ReturnType<typeof getEmailCryptoConfigDiagnostics>;
  totalScanned: number;
  activeCount: number;
  legacyUpgradeableCount: number;
  reencryptedCount: number;
  keyMismatchCount: number;
  missingCount: number;
  items: CredentialAuditItem[];
}> {
  const apply = Boolean(options.apply);
  const diagnostics = getEmailCryptoConfigDiagnostics();
  if (diagnostics.error) {
    throw new Error(`Email crypto configuration invalid: ${diagnostics.error}`);
  }

  const where: Record<string, any> = {};
  if (options.accountId) where.id = options.accountId;
  if (options.tenantId) where.tenantId = options.tenantId;

  const accounts = await dbClient.userEmailAccount.findMany({
    where,
    select: {
      id: true,
      tenantId: true,
      userId: true,
      email: true,
      provider: true,
      authMode: true,
      status: true,
      incomingPassCipher: true,
      incomingPassIv: true,
      incomingPassAuthTag: true,
      smtpPassCipher: true,
      smtpPassIv: true,
      smtpPassAuthTag: true,
    },
    orderBy: { createdAt: "asc" },
  });

  let activeCount = 0;
  let legacyUpgradeableCount = 0;
  let reencryptedCount = 0;
  let keyMismatchCount = 0;
  let missingCount = 0;
  const items: CredentialAuditItem[] = [];

  for (const acc of accounts) {
    const inRes = tryDecryptEmailSecret({
      ciphertext: acc.incomingPassCipher,
      iv: acc.incomingPassIv,
      authTag: acc.incomingPassAuthTag,
    });
    const smtpRes = tryDecryptEmailSecret({
      ciphertext: acc.smtpPassCipher,
      iv: acc.smtpPassIv,
      authTag: acc.smtpPassAuthTag,
    });

    const classify = (res: typeof inRes): CredentialAuditItem["incomingState"] => {
      if (res.ok) return res.usedLegacyKey ? "LEGACY_RING" : "ACTIVE";
      if (res.code === "MISSING") return "MISSING";
      if (res.code === "MAIL_CRYPTO_INVALID_PAYLOAD") return "INVALID_PAYLOAD";
      return "KEY_MISMATCH";
    };

    const incomingState = classify(inRes);
    const smtpState = classify(smtpRes);

    // Validate plaintext structure before allowing any re-encryption mutation
    const incomingOAuthValid =
      inRes.ok &&
      (!inRes.plaintext.startsWith(OAUTH_SECRET_PREFIX) || Boolean(parseOAuthMailSecret(inRes.plaintext)));
    const smtpOAuthValid =
      smtpRes.ok &&
      (!smtpRes.plaintext.startsWith(OAUTH_SECRET_PREFIX) || Boolean(parseOAuthMailSecret(smtpRes.plaintext)));

    let action: CredentialAuditItem["action"] = "NOOP";

    if (incomingState === "KEY_MISMATCH" || smtpState === "KEY_MISMATCH") {
      keyMismatchCount++;
      action = "REAUTH_REQUIRED";
    } else if (incomingState === "MISSING" && smtpState === "MISSING") {
      missingCount++;
      action = "NOOP";
    } else if (incomingState === "INVALID_PAYLOAD" || smtpState === "INVALID_PAYLOAD") {
      action = "SKIPPED_INVALID";
    } else if (
      (incomingState === "LEGACY_RING" && incomingOAuthValid) ||
      (smtpState === "LEGACY_RING" && smtpOAuthValid)
    ) {
      legacyUpgradeableCount++;
      if (apply) {
        const updateData: Record<string, any> = {};
        if (incomingState === "LEGACY_RING" && inRes.ok && incomingOAuthValid) {
          const encIn = encryptEmailSecret(inRes.plaintext);
          updateData.incomingPassCipher = encIn.ciphertext;
          updateData.incomingPassIv = encIn.iv;
          updateData.incomingPassAuthTag = encIn.authTag;
        }
        if (smtpState === "LEGACY_RING" && smtpRes.ok && smtpOAuthValid) {
          const encSmtp = encryptEmailSecret(smtpRes.plaintext);
          updateData.smtpPassCipher = encSmtp.ciphertext;
          updateData.smtpPassIv = encSmtp.iv;
          updateData.smtpPassAuthTag = encSmtp.authTag;
        }
        if (Object.keys(updateData).length > 0) {
          await dbClient.userEmailAccount.update({
            where: { id: acc.id },
            data: updateData,
          });
          reencryptedCount++;
          action = "REENCRYPTED";
        }
      } else {
        action = "REENCRYPT_ELIGIBLE";
      }
    } else if (incomingState === "ACTIVE" || smtpState === "ACTIVE") {
      activeCount++;
      action = "NOOP";
    }

    items.push({
      id: acc.id,
      tenantId: acc.tenantId,
      userId: acc.userId,
      email: acc.email,
      provider: acc.provider,
      authMode: acc.authMode,
      status: acc.status,
      incomingState,
      smtpState,
      action,
    });
  }

  return {
    diagnostics,
    totalScanned: accounts.length,
    activeCount,
    legacyUpgradeableCount,
    reencryptedCount,
    keyMismatchCount,
    missingCount,
    items,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const modeLabel = apply ? "APPLY (re-encrypting verified LEGACY_RING records only)" : "DRY-RUN (read-only audit)";

  const summary = await auditAndReencryptMailCredentials(rawPrisma as any, { apply });
  console.log(`\n[MailCredentialAudit] Mode: ${modeLabel}`);
  console.log("[MailCredentialAudit] Key Diagnostics:", JSON.stringify(summary.diagnostics));
  console.log(
    `[MailCredentialAudit] Scanned=${summary.totalScanned} Active=${summary.activeCount} LegacyUpgradeable=${summary.legacyUpgradeableCount} Reencrypted=${summary.reencryptedCount} KeyMismatch=${summary.keyMismatchCount} Missing=${summary.missingCount}`
  );
  console.table(
    summary.items.map((item) => ({
      id: item.id,
      email: item.email,
      provider: item.provider || "-",
      authMode: item.authMode || "-",
      incomingState: item.incomingState,
      smtpState: item.smtpState,
      action: item.action,
    }))
  );
  await rawPrisma.$disconnect();
}

const isCliEntry =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("/reencrypt-mail-credentials.ts");

if (isCliEntry) {
  main().catch(async (err) => {
    console.error("[MailCredentialAudit] Failed:", err?.message || err);
    await rawPrisma.$disconnect().catch(() => {});
    process.exit(1);
  });
}
