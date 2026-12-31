# DEP-003 — Upstash Redis REST & Production PII Key Rotation Runbook

**Upstream References:** `P4-DEP-003`, `P3-DEP-003`, `FIX-068`, `FIX-017`  
**Status:** `EXTERNAL_DEPENDENCY` (bounded in-process fallback active; dual-key PII code ready)  
**Owner:** Project Owner / DevOps  

## Verified Current Repository Implementation

1. **Distributed-Ready Security Cache (`server/src/lib/security-cache.ts`):**
   - Uses **Upstash Redis REST** (`UpstashRedisRestSecurityStore`) when BOTH `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured.
   - Falls back cleanly to `BoundedMemorySecurityStore` (`maxKeys = 20_000`, expired-entry eviction first, then oldest eviction) when Upstash env vars are absent or unreachable.
   - **Honesty invariant:** `isDistributed` is `true` ONLY when backed by Upstash Redis REST; otherwise `backend === "in_memory_bounded"` and `scope === "process_local_bounded"`.
   - Protects `login-protection.ts`, `pqc-crypto.ts`, and `middleware/auth.ts`.
2. **PII Field Encryption & Dual-Key Rotation (`server/src/lib/pii-encryption.ts`):**
   - Supports legacy unversioned `enc:v1:` reads, versioned `enc:v1:k<N>` writes, `PII_KEY_RING`, `PII_ENCRYPTION_KEY_PREVIOUS` fallback, and separate `PII_BLIND_INDEX_KEY`.
   - Exposes secret-free `validatePiiEncryptionConfig()` (never prints or returns raw key material).
   - Detailed rotation steps live in `docs/runbooks/FIX-017_PII_KEY_ROTATION_RUNBOOK.md`.

## Pending DevOps Actions (Requires Separate Explicit Approval)

### 1. Upstash Redis REST Provisioning (Multi-Instance Deployments)
1. Provision a TLS-enabled **Upstash Redis** database in the region closest to the API (`ap-south-1`).
2. Inject via hosting secret manager (never commit to Git or paste into chat):
   - `UPSTASH_REDIS_REST_URL`
   - `UPSTASH_REDIS_REST_TOKEN`
3. Verify runtime status reports `backend: "upstash_redis_rest"`, `isDistributed: true`, `scope: "distributed_redis"`.
4. Verify distributed login-protection lockout and token revocation across 2+ API instances.
5. Verify failure-safe behavior: simulate Upstash unreachable in staging and confirm graceful degradation without exposing secrets or crashing requests.

### 2. Production PII Encryption Key Rotation (`FIX-017`)
1. Confirm `DEP-001` backup + key escrow recovery of the current production key BEFORE introducing `PII_KEY_VERSION=2`.
2. Configure via hosting secret manager (never paste secrets into chat):
   - `PII_KEY_VERSION=2`
   - `PII_ENCRYPTION_KEY=<NEW_KEY>`
   - `PII_ENCRYPTION_KEY_PREVIOUS=<OLD_KEY>`
   - `PII_BLIND_INDEX_KEY=<SEPARATE_BLIND_INDEX_KEY>`
3. Run `validatePiiEncryptionConfig()` and confirm `ok: true` with zero secret leakage.
4. Run `backfill-pii-encryption.ts --rotate` in **dry-run mode first**; execute `--rotate --apply` only after explicit maintenance approval.
5. Confirm blind indexes remain searchable and legacy `enc:v1:` + versioned `enc:v1:k2:` reads both succeed.
6. **Rollback:** keep `PII_ENCRYPTION_KEY_PREVIOUS` (or `PII_KEY_RING`) active until 100% parity is verified; rollback restores app env to read via ring without dropping ciphertext.
7. Do **not** run `staged_wave1_fix017_drop_plaintext_after_verification.sql` until separate explicit approval after complete parity verification.
