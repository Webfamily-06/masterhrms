/**
 * FIX-017 (GAP-002 / P3-02): Safe, dry-run-by-default PII Encryption Backfill & Key Rotation Script.
 *
 * Usage:
 *   Dry-run backfill audit:   node --env-file=server/.env node_modules/tsx/dist/cli.mjs server/scripts/backfill-pii-encryption.ts
 *   Apply backfill:           node --env-file=server/.env node_modules/tsx/dist/cli.mjs server/scripts/backfill-pii-encryption.ts --apply
 *   Dry-run key rotation:     PII_KEY_VERSION=2 PII_ENCRYPTION_KEY=<new> PII_ENCRYPTION_KEY_PREVIOUS=<old> ... --rotate
 *   Apply key rotation:       ... --rotate --apply
 *
 * Prerequisites:
 *   1. Full PostgreSQL backup completed & verified.
 *   2. server/prisma/migrations/staged_wave1_fix017_pii_encryption.sql applied.
 *   3. PII_ENCRYPTION_KEY (and PII_ENCRYPTION_KEY_PREVIOUS when rotating) set in environment.
 */
import { PrismaClient } from "@prisma/client";
import {
  computePiiBlindIndex,
  decryptPii,
  encryptPii,
  extractPiiKeyVersion,
  getCurrentPiiKeyVersion,
  reencryptPii,
  validatePiiEncryptionConfig,
} from "../src/lib/pii-encryption";

const APPLY = process.argv.includes("--apply");
const ROTATE = process.argv.includes("--rotate");
const CHECK_CONFIG = process.argv.includes("--check-config");

async function main() {
  if (CHECK_CONFIG) {
    const summary = validatePiiEncryptionConfig();
    console.log(JSON.stringify({ mode: "CHECK_CONFIG", ...summary }, null, 2));
    if (!summary.ok) process.exit(1);
    return;
  }

  if (!process.env.PII_ENCRYPTION_KEY?.trim()) {
    throw new Error("Refusing to run: PII_ENCRYPTION_KEY must be explicitly set in the environment.");
  }
  const configSummary = validatePiiEncryptionConfig();
  if (!configSummary.ok) {
    throw new Error(`Invalid PII config: ${configSummary.errors.join("; ")}`);
  }
  if (ROTATE && !configSummary.dedicatedBlindIndexKeyConfigured) {
    console.warn(
      "[backfill-pii-encryption] WARNING: PII_BLIND_INDEX_KEY is unset. Blind indexes will be recomputed from PII_ENCRYPTION_KEY during rotation."
    );
  }
  const targetVersion = getCurrentPiiKeyVersion();

  const prisma = new PrismaClient();
  try {
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        id: string;
        tenant_id: string;
        pan: string | null;
        aadhaar: string | null;
        uan: string | null;
        esi_number: string | null;
        pf_number: string | null;
        bank_account: string | null;
        bank_ifsc: string | null;
        pan_enc: string | null;
        aadhaar_enc: string | null;
        uan_enc: string | null;
        esi_number_enc: string | null;
        pf_number_enc: string | null;
        bank_account_enc: string | null;
        bank_ifsc_enc: string | null;
      }>
    >(
      `SELECT id, tenant_id, pan, aadhaar, uan, esi_number, pf_number, bank_account, bank_ifsc,
              pan_enc, aadhaar_enc, uan_enc, esi_number_enc, pf_number_enc, bank_account_enc, bank_ifsc_enc
       FROM employees
       ORDER BY id`
    );

    let pending = 0;
    let updated = 0;

    const needsRotate = (enc: string | null) =>
      Boolean(enc && extractPiiKeyVersion(enc) !== targetVersion);

    for (const row of rows) {
      const missingEnc =
        (row.pan && !row.pan_enc) ||
        (row.aadhaar && !row.aadhaar_enc) ||
        (row.uan && !row.uan_enc) ||
        (row.esi_number && !row.esi_number_enc) ||
        (row.pf_number && !row.pf_number_enc) ||
        (row.bank_account && !row.bank_account_enc) ||
        (row.bank_ifsc && !row.bank_ifsc_enc);

      const outdatedKey =
        ROTATE &&
        (needsRotate(row.pan_enc) ||
          needsRotate(row.aadhaar_enc) ||
          needsRotate(row.uan_enc) ||
          needsRotate(row.esi_number_enc) ||
          needsRotate(row.pf_number_enc) ||
          needsRotate(row.bank_account_enc) ||
          needsRotate(row.bank_ifsc_enc));

      if (!missingEnc && !outdatedKey) continue;
      pending++;
      if (!APPLY) continue;

      const processField = (plain: string | null, enc: string | null) => {
        if (ROTATE && enc) {
          const rotated = reencryptPii(enc);
          if (rotated && decryptPii(rotated) !== decryptPii(enc)) {
            throw new Error(`Key rotation parity check failed for employee ${row.id}`);
          }
          return rotated;
        }
        if (plain && !enc) {
          const next = encryptPii(plain);
          if (next && decryptPii(next) !== plain.trim()) {
            throw new Error(`Encryption round-trip check failed for employee ${row.id}`);
          }
          return next;
        }
        return enc;
      };

      const panEnc = processField(row.pan, row.pan_enc);
      const aadhaarEnc = processField(row.aadhaar, row.aadhaar_enc);
      const uanEnc = processField(row.uan, row.uan_enc);
      const esiEnc = processField(row.esi_number, row.esi_number_enc);
      const pfEnc = processField(row.pf_number, row.pf_number_enc);
      const bankEnc = processField(row.bank_account, row.bank_account_enc);
      const ifscEnc = processField(row.bank_ifsc, row.bank_ifsc_enc);

      const panPlain = panEnc ? decryptPii(panEnc) : row.pan;
      const aadhaarPlain = aadhaarEnc ? decryptPii(aadhaarEnc) : row.aadhaar;
      const uanPlain = uanEnc ? decryptPii(uanEnc) : row.uan;
      const esiPlain = esiEnc ? decryptPii(esiEnc) : row.esi_number;
      const pfPlain = pfEnc ? decryptPii(pfEnc) : row.pf_number;
      const bankPlain = bankEnc ? decryptPii(bankEnc) : row.bank_account;

      await prisma.$executeRawUnsafe(
        `UPDATE employees
         SET pan_enc=$1, pan_bidx=$2,
             aadhaar_enc=$3, aadhaar_bidx=$4,
             uan_enc=$5, uan_bidx=$6,
             esi_number_enc=$7, esi_number_bidx=$8,
             pf_number_enc=$9, pf_number_bidx=$10,
             bank_account_enc=$11, bank_account_bidx=$12,
             bank_ifsc_enc=$13
         WHERE id=$14`,
        panEnc, computePiiBlindIndex(row.tenant_id, "pan", panPlain),
        aadhaarEnc, computePiiBlindIndex(row.tenant_id, "aadhaar", aadhaarPlain),
        uanEnc, computePiiBlindIndex(row.tenant_id, "uan", uanPlain),
        esiEnc, computePiiBlindIndex(row.tenant_id, "esi_number", esiPlain),
        pfEnc, computePiiBlindIndex(row.tenant_id, "pf_number", pfPlain),
        bankEnc, computePiiBlindIndex(row.tenant_id, "bank_account", bankPlain),
        ifscEnc, row.id
      );
      updated++;
    }

    console.log(
      JSON.stringify(
        { mode: `${ROTATE ? "ROTATE_" : ""}${APPLY ? "APPLY" : "DRY_RUN"}`, targetVersion, totalRows: rows.length, pending, updated },
        null,
        2
      )
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("[backfill-pii-encryption] Error:", err.message);
  process.exit(1);
});
