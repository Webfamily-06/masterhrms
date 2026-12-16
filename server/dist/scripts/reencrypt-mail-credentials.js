"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditAndReencryptMailCredentials = auditAndReencryptMailCredentials;
require("dotenv/config");
const prisma_1 = require("../prisma");
const crypto_config_1 = require("../lib/crypto-config");
const user_email_crypto_service_1 = require("../services/email/user-email-crypto.service");
const mail_oauth_service_1 = require("../services/email/mail-oauth.service");
async function auditAndReencryptMailCredentials(dbClient, options = {}) {
    const apply = Boolean(options.apply);
    const diagnostics = (0, crypto_config_1.getEmailCryptoConfigDiagnostics)();
    if (diagnostics.error) {
        throw new Error(`Email crypto configuration invalid: ${diagnostics.error}`);
    }
    const where = {};
    if (options.accountId)
        where.id = options.accountId;
    if (options.tenantId)
        where.tenantId = options.tenantId;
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
    const items = [];
    for (const acc of accounts) {
        const inRes = (0, user_email_crypto_service_1.tryDecryptEmailSecret)({
            ciphertext: acc.incomingPassCipher,
            iv: acc.incomingPassIv,
            authTag: acc.incomingPassAuthTag,
        });
        const smtpRes = (0, user_email_crypto_service_1.tryDecryptEmailSecret)({
            ciphertext: acc.smtpPassCipher,
            iv: acc.smtpPassIv,
            authTag: acc.smtpPassAuthTag,
        });
        const classify = (res) => {
            if (res.ok)
                return res.usedLegacyKey ? "LEGACY_RING" : "ACTIVE";
            if (res.code === "MISSING")
                return "MISSING";
            if (res.code === "MAIL_CRYPTO_INVALID_PAYLOAD")
                return "INVALID_PAYLOAD";
            return "KEY_MISMATCH";
        };
        const incomingState = classify(inRes);
        const smtpState = classify(smtpRes);
        // Validate plaintext structure before allowing any re-encryption mutation
        const incomingOAuthValid = inRes.ok &&
            (!inRes.plaintext.startsWith(mail_oauth_service_1.OAUTH_SECRET_PREFIX) || Boolean((0, mail_oauth_service_1.parseOAuthMailSecret)(inRes.plaintext)));
        const smtpOAuthValid = smtpRes.ok &&
            (!smtpRes.plaintext.startsWith(mail_oauth_service_1.OAUTH_SECRET_PREFIX) || Boolean((0, mail_oauth_service_1.parseOAuthMailSecret)(smtpRes.plaintext)));
        let action = "NOOP";
        if (incomingState === "KEY_MISMATCH" || smtpState === "KEY_MISMATCH") {
            keyMismatchCount++;
            action = "REAUTH_REQUIRED";
        }
        else if (incomingState === "MISSING" && smtpState === "MISSING") {
            missingCount++;
            action = "NOOP";
        }
        else if (incomingState === "INVALID_PAYLOAD" || smtpState === "INVALID_PAYLOAD") {
            action = "SKIPPED_INVALID";
        }
        else if ((incomingState === "LEGACY_RING" && incomingOAuthValid) ||
            (smtpState === "LEGACY_RING" && smtpOAuthValid)) {
            legacyUpgradeableCount++;
            if (apply) {
                const updateData = {};
                if (incomingState === "LEGACY_RING" && inRes.ok && incomingOAuthValid) {
                    const encIn = (0, user_email_crypto_service_1.encryptEmailSecret)(inRes.plaintext);
                    updateData.incomingPassCipher = encIn.ciphertext;
                    updateData.incomingPassIv = encIn.iv;
                    updateData.incomingPassAuthTag = encIn.authTag;
                }
                if (smtpState === "LEGACY_RING" && smtpRes.ok && smtpOAuthValid) {
                    const encSmtp = (0, user_email_crypto_service_1.encryptEmailSecret)(smtpRes.plaintext);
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
            }
            else {
                action = "REENCRYPT_ELIGIBLE";
            }
        }
        else if (incomingState === "ACTIVE" || smtpState === "ACTIVE") {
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
    const summary = await auditAndReencryptMailCredentials(prisma_1.rawPrisma, { apply });
    console.log(`\n[MailCredentialAudit] Mode: ${modeLabel}`);
    console.log("[MailCredentialAudit] Key Diagnostics:", JSON.stringify(summary.diagnostics));
    console.log(`[MailCredentialAudit] Scanned=${summary.totalScanned} Active=${summary.activeCount} LegacyUpgradeable=${summary.legacyUpgradeableCount} Reencrypted=${summary.reencryptedCount} KeyMismatch=${summary.keyMismatchCount} Missing=${summary.missingCount}`);
    console.table(summary.items.map((item) => ({
        id: item.id,
        email: item.email,
        provider: item.provider || "-",
        authMode: item.authMode || "-",
        incomingState: item.incomingState,
        smtpState: item.smtpState,
        action: item.action,
    })));
    await prisma_1.rawPrisma.$disconnect();
}
const isCliEntry = typeof process !== "undefined" &&
    Array.isArray(process.argv) &&
    process.argv[1]?.replace(/\\/g, "/").endsWith("/reencrypt-mail-credentials.ts");
if (isCliEntry) {
    main().catch(async (err) => {
        console.error("[MailCredentialAudit] Failed:", err?.message || err);
        await prisma_1.rawPrisma.$disconnect().catch(() => { });
        process.exit(1);
    });
}
