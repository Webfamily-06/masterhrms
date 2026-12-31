# MASTERHRMS — INDEPENDENT ENCRYPTION-KEY ESCROW & RECOVERY PREPARATION

**Date:** 31 December 2026  
**Gate Reference:** `P2-SA12-003` / `REM-04` (Section 6 — Independent Key Escrow Preparation)  
**Security Rule:** Zero secret values printed, copied, transferred, or rotated. Authoritative sources and independent vault references documented strictly by variable name and metadata only.

---

## 1. Core Security Principle — Strict Key / Ciphertext Separation

- **Encrypted SQL backups** (`masterhrms_20261231_roles.sql.enc`, `schema.sql.enc`, `data.sql.enc`) are stored in **Cloudflare R2 (`masterhrms-production-backups`)**.
- **NEVER upload `.backup_aes256gcm.key` or any application encryption key into Cloudflare R2 (`masterhrms-production-backups`) or Git.**
- All decryption keys and production credentials must be escrowed into an **independent enterprise secret vault / password manager** (e.g., 1Password Business, Bitwarden Enterprise, AWS KMS/Secrets Manager, or GCP Secret Manager) protected by hardware/TOTP MFA and a separate emergency recovery kit.
- **No secrets were transferred to any new service and no paid vault was created** without separate explicit project-owner approval.

---

## 2. Authoritative Secret & Key Inventory (`12` Required Keys Accounted For)

| # | Key / Secret Name | Authoritative Source Verified | Current Presence | What It Protects / Impact If Lost | Target Independent Vault Path (Recommended) |
|---:|---|---|---|---|---|
| 1 | **`.backup_aes256gcm.key`** *(fingerprint `6e6dce7ea356ff6c`)* | Local user-ACL file `%LOCALAPPDATA%\MasterHRMS\backups\pre-migration-20261231\.backup_aes256gcm.key` (`44` B base64, 256-bit) | **PRESENT (Local only — NOT yet escrowed off-machine)** | Decrypts the 3 AES-256-GCM pre-migration SQL backups (`roles`, `schema`, `data`). **Loss = encrypted backups permanently unrecoverable.** | `MasterHRMS-DR-Vault / Backups / 2026-12-31-pre-migration-aes256gcm-key` |
| 2 | **`PII_ENCRYPTION_KEY`** *(+ future `PII_ENCRYPTION_KEY_PREVIOUS`, `PII_BLIND_INDEX_KEY`)* | `server/.env` + production backend hosting env | **PRESENT (`server/.env`)** *(Note: NOT in Vercel `masterhrms` env list — confirm production backend host!)* | Decrypts `5` employees' `pan_enc`, `aadhaar_enc`, `bank_account_enc` (`FIX-017`, `masterhrms:pii:enc:v1`). **Loss = permanent statutory/banking PII loss.** | `MasterHRMS-DR-Vault / Prod-App-Crypto / PII_ENCRYPTION_KEY` |
| 3 | **`JWT_SECRET`** | Vercel Production (`masterhrms`, `sensitive`) & `server/.env` | **PRESENT (Vercel + `server/.env`)** | Signs auth JWTs and acts as legacy scrypt derivation fallback for historical encrypted records (`crypto-config.ts`). | `MasterHRMS-DR-Vault / Prod-App-Crypto / JWT_SECRET` |
| 4 | **`SETTINGS_ENCRYPTION_KEY`** | Vercel Production (`masterhrms`, `sensitive` + `preview`) | **PRESENT (Vercel Prod)** | Decrypts `is_secret = true` rows in `public.settings` (SMTP, Razorpay, storage, WhatsApp, integrations). | `MasterHRMS-DR-Vault / Prod-App-Crypto / SETTINGS_ENCRYPTION_KEY` |
| 5 | **`ENCRYPTION_KEY`** | Optional shared fallback (`crypto-config.ts` lines 489, 591, 637) | **UNSET in Vercel & `server/.env`** *(dedicated per-service keys are set on Vercel Production instead — superior security posture)* | Legacy fallback for email/settings/AI if dedicated keys are absent. Record `NOT_USED_DEDICATED_KEYS_ACTIVE` in vault. | `MasterHRMS-DR-Vault / Prod-App-Crypto / ENCRYPTION_KEY (N/A - Dedicated Keys Active)` |
| 6 | **`EMAIL_CRYPTO_SECRET`** | Vercel Production (`masterhrms`, `sensitive` + `preview`) | **PRESENT (Vercel Prod)** | Decrypts user personal mailbox SMTP/IMAP credentials (`master-hrms-user-email-secret-salt-v1`). | `MasterHRMS-DR-Vault / Prod-App-Crypto / EMAIL_CRYPTO_SECRET` |
| 7 | **`STORAGE_ENCRYPTION_KEY`** | Vercel Production (`masterhrms`, `sensitive` + `preview`) | **PRESENT (Vercel Prod)** | Decrypts AES-256-GCM encrypted tenant documents stored via `StorageFactory`. | `MasterHRMS-DR-Vault / Prod-App-Crypto / STORAGE_ENCRYPTION_KEY` |
| 8 | **`CONNECTOR_ENCRYPTION_KEY`** | Vercel Production (`masterhrms`, `sensitive` + `preview`) | **PRESENT (Vercel Prod)** | Decrypts external OAuth connector credentials (`public.external_storage_connections` incl. Google Drive). | `MasterHRMS-DR-Vault / Prod-App-Crypto / CONNECTOR_ENCRYPTION_KEY` |
| 9 | **`AI_ENCRYPTION_KEY`** | Vercel Production (`masterhrms`, `sensitive` + `preview`) | **PRESENT (Vercel Prod)** | Decrypts AI Assistant provider API credentials. | `MasterHRMS-DR-Vault / Prod-App-Crypto / AI_ENCRYPTION_KEY` |
| 10 | **`FILE_SIGNING_SECRET`** | Vercel Production (`masterhrms`, `sensitive`) | **PRESENT (Vercel Prod)** | HMAC verification of signed file download/upload URLs. | `MasterHRMS-DR-Vault / Prod-App-Crypto / FILE_SIGNING_SECRET` |
| 11 | **`DATABASE_URL`** | Vercel Production (`masterhrms`, `sensitive`) & `.env` / `server/.env` | **PRESENT (Vercel + Local)** | Pooled Supabase Transaction Pooler (`:6543`) connection string for `ofzbhbcnizyegroggkxl`. | `MasterHRMS-DR-Vault / Prod-DB / DATABASE_URL` |
| 12 | **`DIRECT_URL`** | Vercel Production (`masterhrms`, `sensitive`) & `server/.env` | **PRESENT (Vercel + Local)** | Direct/Session Pooler (`:5432`) connection string for dumps, migrations, and Prisma introspection. | `MasterHRMS-DR-Vault / Prod-DB / DIRECT_URL` |

> **Critical Parity Audit Finding (`PII_ENCRYPTION_KEY`):** Our non-decrypting Vercel environment audit (`70` variables on `prj_03qwbUkl5urfoTX8Dvut6ecCrxA2`) confirmed `PII_ENCRYPTION_KEY` is currently present in `server/.env` locally, and **NOT** listed among the `70` env vars on Vercel project `masterhrms`. Before any future production cutover or PII key rotation (`FIX-017`), confirm the exact production backend host holding `PII_ENCRYPTION_KEY` and escrow that authoritative value alongside the Vercel keys above.

---

## 3. Step-by-Step Independent Escrow Procedure (Operator Execution — Requires Explicit Transfer Approval)

1. **Designate Vault:** Select your organization's existing MFA-protected enterprise vault (or approve provisioning one). Confirm at least **two designated custodians** (primary owner + break-glass backup custodian) have independent recovery access.
2. **Escrow Backup Archive Key (`.backup_aes256gcm.key`):**
   - Copy the 44-char base64 contents directly from `%LOCALAPPDATA%\MasterHRMS\backups\pre-migration-20261231\.backup_aes256gcm.key` into vault entry `2026-12-31-pre-migration-aes256gcm-key`.
   - Record custom non-secret metadata fields in the vault entry:
     - `Cipher`: `AES-256-GCM (MHRMSENC v1: 8B magic + 1B ver + 12B IV + 16B authTag + ciphertext)`
     - `Key SHA-256 Fingerprint Prefix`: `6e6dce7ea356ff6c`
     - `Target R2 Bucket`: `masterhrms-production-backups`
     - `Target Object Prefix`: `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/`
3. **Escrow Production Application Crypto Keys (`#2`–`#12`):**
   - Retrieve each authoritative secret directly from Vercel Production (`masterhrms` → Settings → Environment Variables) and the production backend host (`PII_ENCRYPTION_KEY`) and store each under `MasterHRMS-DR-Vault / Prod-App-Crypto` with creation date and rotation owner.
   - Do **NOT** rotate any existing key during escrow.
4. **Escrow Dedicated Backup R2 Token (Once Created):**
   - Store `BACKUP_R2_ACCESS_KEY_ID` and `BACKUP_R2_SECRET_ACCESS_KEY` (bucket-scoped to `masterhrms-production-backups`) in `MasterHRMS-DR-Vault / Backups / R2-Backup-Token` with expiration/rotation date.
5. **Escrow Verification Drill (Mandatory Before Deleting Local Keyfile):**
   - Retrieve `.backup_aes256gcm.key` back from the independent vault into a clean operator session.
   - Compute `sha256(Buffer.from(vaultKeyBase64, "base64")).slice(0, 16)` and assert it equals **`6e6dce7ea356ff6c`**.
   - Decrypt `masterhrms_20261231_roles.sql.enc` using the vault-retrieved key and verify plaintext SHA-256 equals `25873cec56a2cc6514e204f420231777f85c03da818caa7090cdcdfa89776ecd`.

---

## 4. Disaster Recovery Decryption & Restore Runbook

In a full disaster recovery event targeting a fresh PostgreSQL `17.11` / Supabase instance:
1. Download the 4 objects from `masterhrms-production-backups` under `supabase/ofzbhbcnizyegroggkxl/2026-12-31/pre-migration/` using the read-only R2 backup token.
2. Verify encrypted SHA-256 checksums against `SUPABASE_BACKUP_SHA256SUMS.txt`.
3. Retrieve `.backup_aes256gcm.key` (fingerprint `6e6dce7ea356ff6c`) from the independent vault and decrypt `roles.sql.enc`, `schema.sql.enc`, and `data.sql.enc` to an ephemeral memory/ACL-restricted directory; verify decrypted SHA-256 against the plaintext reference checksums in `SUPABASE_BACKUP_SHA256SUMS.txt`.
4. Restore `roles.sql`, then `schema.sql`, then `data.sql` via `psql` into the new target database (never over an unverified live instance).
5. Inject the escrowed application secrets (`PII_ENCRYPTION_KEY`, `JWT_SECRET`, `SETTINGS_ENCRYPTION_KEY`, `STORAGE_ENCRYPTION_KEY`, `EMAIL_CRYPTO_SECRET`, `CONNECTOR_ENCRYPTION_KEY`, `AI_ENCRYPTION_KEY`, `FILE_SIGNING_SECRET`) into the recovered application runtime and verify `431` tables, `42,264` rows, and `5/5` employee PII decryptions.
6. Securely wipe temporary decrypted `.sql` files from disk immediately after restore completes.

---

## 5. Escrow Completion Status

- **Preparation & Inventory:** **COMPLETE (`12 / 12` keys audited & documented; zero secrets exposed)**
- **Physical Transfer to Independent Vault:** **PENDING SEPARATE OWNER EXECUTION / APPROVAL** (zero secrets copied out of Vercel or local disk without explicit vault target authorization).
