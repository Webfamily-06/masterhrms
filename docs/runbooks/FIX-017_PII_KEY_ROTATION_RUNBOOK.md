# FIX-017 — Production PII Encryption Key Rotation Runbook

> **Status:** Prepared & Code-Ready — **DO NOT execute against production without explicit change approval.**
> **Never commit, print, log, or paste real key values into chat, tickets, or Git.**

## 1. Encryption Architecture Summary

Implementation: `server/src/lib/pii-encryption.ts`
Backfill & Rotation Script: `server/scripts/backfill-pii-encryption.ts`
Protected Fields (13 columns on `employees`):
- Encrypted (`AES-256-GCM`, 96-bit random IV, 128-bit auth tag): `pan_enc`, `aadhaar_enc`, `uan_enc`, `esi_number_enc`, `pf_number_enc`, `bank_account_enc`, `bank_ifsc_enc`
- Blind Indexes (`HMAC-SHA256`, tenant + field scoped): `pan_bidx`, `aadhaar_bidx`, `uan_bidx`, `esi_number_bidx`, `pf_number_bidx`, `bank_account_bidx`

### Ciphertext Formats
- **Legacy (Phase 1–3 backfilled rows):** `enc:v1:<ivHex>:<authTagHex>:<ciphertextHex>` (interpreted as key version `"1"`)
- **Versioned (Phase 4+ writes & rotated rows):** `enc:v1:k<N>:<ivHex>:<authTagHex>:<ciphertextHex>`

### Key Derivation & Format
- Raw env var values are normalized via UTF-8 domain-separated SHA-256 KDF:
  - Encryption key: `SHA-256("masterhrms:pii:enc:v1:" + secret)` → 32-byte (256-bit) AES key
  - Blind index key: `SHA-256("masterhrms:pii:bidx:v1:" + secret)` → 32-byte (256-bit) HMAC key
- **Required format:** Any cryptographically random string **≥ 32 characters** (recommended: 32 random bytes base64-encoded = 44 chars).

### Dual-Write Coverage (Verified)
- `server/src/services/employee.service.ts` (`createEmployeeAtomic`, `updateEmployee`)
- `server/src/routes/employees.routes.ts` (`POST /`, `PUT /:id` reactivation & normal update, `POST /bulk`)
- `server/src/routes/preboarding-bgv.routes.ts` (candidate onboarding conversion)
- `server/src/services/employee-change-request.service.ts` (approved banking/tax/identity change requests)

> **Important Read-Path Note:** `EMPLOYEE_PHYSICAL_COLUMNS_SELECT` and existing statutory/payroll exports still read plaintext columns during the transition window. Do **not** execute `staged_wave1_fix017_drop_plaintext_after_verification.sql` until all read paths are switched to `readEmployeePii()` and verified in staging and production.

---

## 2. Production Hosting Environment Variables Checklist

Generate **two distinct** CSPRNG secrets directly on your secure operator workstation or secret manager (never paste output into chat):

```powershell
# Generate fresh PII_ENCRYPTION_KEY (v2) — copy straight into secret manager
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# Generate separate PII_BLIND_INDEX_KEY — copy straight into secret manager
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Configure these environment variables in production hosting (Render / Railway / ECS / Fly / Vercel):

| Variable | Value | Purpose |
|---|---|---|
| `PII_KEY_VERSION` | `2` | Tags all new ciphertexts as `enc:v1:k2:...` |
| `PII_ENCRYPTION_KEY` | `<NEW_V2_KEY>` | Active encryption & primary decryption key |
| `PII_ENCRYPTION_KEY_PREVIOUS` | `<OLD_V1_KEY>` | Temporary fallback to decrypt `enc:v1:` and `enc:v1:k1:` rows |
| `PII_KEY_RING` | `{"1":"<OLD_V1_KEY>","2":"<NEW_V2_KEY>"}` | Optional explicit version-to-key map (recommended for multi-hop rotations) |
| `PII_BLIND_INDEX_KEY` | `<SEPARATE_BLIND_INDEX_KEY>` | Dedicated HMAC key kept **fixed** across future encryption key rotations |

> **Critical Blind Index Rule:** Because Phase 1–3 backfilled rows without `PII_BLIND_INDEX_KEY`, their existing `*_bidx` values were derived from `PII_ENCRYPTION_KEY` (v1). Running `--rotate --apply` recomputes every `*_bidx` under the new dedicated `PII_BLIND_INDEX_KEY`. After this migration, future rotations of `PII_ENCRYPTION_KEY` leave `PII_BLIND_INDEX_KEY` untouched so blind indexes remain permanently searchable without re-indexing.

---

## 3. Step-by-Step Zero-Downtime Rotation Procedure

### Step 1 — Verify Production DB Backup & Staging Restore
1. Trigger an on-demand Supabase / PostgreSQL backup (`pg_dump` or PITR snapshot) with `employees` table checksums recorded.
2. Restore that backup into an **isolated staging database**.
3. Never proceed until staging restore succeeds and row counts match production.

### Step 2 — Confirm Current Production Key Recovery
1. Verify you have a recoverable copy of `<OLD_V1_KEY>` in your approved vault (separate from chat history).
2. On staging, verify decrypting existing `enc:v1:` rows returns plaintext parity matching the plaintext columns.

### Step 3 — Deploy Compatible Dual-Key Code
1. Deploy this commit (containing versioned `enc:v1:k<N>:`, `PII_KEY_RING`, `PII_ENCRYPTION_KEY_PREVIOUS`, `PII_BLIND_INDEX_KEY`, and all 6 secondary dual-write fixes) to production **before** changing `PII_ENCRYPTION_KEY`.
2. Application continues reading legacy `enc:v1:` rows seamlessly while writing new records with the active key.

### Step 4 — Stage Environment Variables & Validate (Secret-Free)
Set the 5 env vars from Section 2 in production hosting and restart/redeploy. Run the secret-free config check:

```powershell
node --env-file=server/.env node_modules/tsx/dist/cli.mjs server/scripts/backfill-pii-encryption.ts --check-config
```

Expected output: `"ok": true`, `"keyVersion": "2"`, `"primaryKeyConfigured": true`, `"previousKeyConfigured": true`, `"dedicatedBlindIndexKeyConfigured": true`, `"errors": []`, `"warnings": []`.

### Step 5 — Dry-Run Key Rotation Audit (Read-Only)
```powershell
node --env-file=server/.env node_modules/tsx/dist/cli.mjs server/scripts/backfill-pii-encryption.ts --rotate
```
Confirm `"mode": "ROTATE_DRY_RUN"`, expected `totalRows`, and `pending` count.

### Step 6 — Execute Rotation (Idempotent & Retry-Safe)
> **Requires separate explicit production execution approval.**

```powershell
node --env-file=server/.env node_modules/tsx/dist/cli.mjs server/scripts/backfill-pii-encryption.ts --rotate --apply
```
If interrupted mid-run, simply re-run the exact same command: rows already on `enc:v1:k2:` are skipped cleanly.

### Step 7 — Post-Rotation Verification
1. Re-run dry-run:
   ```powershell
   node --env-file=server/.env node_modules/tsx/dist/cli.mjs server/scripts/backfill-pii-encryption.ts --rotate
   ```
   Must report `"pending": 0`.
2. Verify in SQL (non-PII counts only):
   - Zero rows where `pan_enc LIKE 'enc:v1:%' AND pan_enc NOT LIKE 'enc:v1:k2:%'` (repeat across all 7 `*_enc` columns).
   - Confirm blind index search works for a known test employee using `computePiiBlindIndex(tenantId, field, value)`.
3. Verify create/update/read/export flows in staging & smoke-test in production.

### Step 8 — Decommission Old Compromised Key (After Soak Period)
1. Only after `pending === 0` AND a soak window (e.g., 24–72 hours) with zero decryption errors:
   - Remove `PII_ENCRYPTION_KEY_PREVIOUS` and remove key `"1"` from `PII_KEY_RING`.
   - Retain `<OLD_V1_KEY>` encrypted in offline archive only while backups containing `enc:v1:`/`k1` rows remain within retention.
2. **Do NOT drop plaintext columns** until all read paths switch to `readEmployeePii()`, `EMPLOYEE_PHYSICAL_COLUMNS_SELECT` includes `*_enc`/`*_bidx`, and explicit final sign-off is granted.

---

## 4. Rollback & Recovery Procedure

1. **Before `--rotate --apply`:** Revert `PII_KEY_VERSION=1` and restore `PII_ENCRYPTION_KEY=<OLD_V1_KEY>`. Zero DB changes were made.
2. **After partial/full `--rotate --apply`:**
   - Keep **both** `<NEW_V2_KEY>` and `<OLD_V1_KEY>` in `PII_KEY_RING` so both `k1` and `k2` rows continue decrypting with zero downtime.
   - To roll forward back to `k1` (only if required): set `PII_KEY_VERSION=1`, `PII_ENCRYPTION_KEY=<OLD_V1_KEY>`, `PII_ENCRYPTION_KEY_PREVIOUS=<NEW_V2_KEY>`, and re-run `--rotate --apply`.
   - Worst case: restore the verified Step 1 PostgreSQL backup in an isolated DB and compare row-by-row.
3. **Key Loss Prevention:** Losing all copies of an active key makes `*_enc` columns permanently unrecoverable (AES-256-GCM). While plaintext columns still exist in Phase 4, recovery is possible via re-encryption from plaintext (`backfill-pii-encryption.ts --apply`), which is another reason **not** to drop plaintext columns prematurely.
