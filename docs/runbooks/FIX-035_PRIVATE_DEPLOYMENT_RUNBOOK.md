# FIX-035 — Private Deployment, Operations & Recovery Runbook

> **Deployment Guardrail:** Never expose port `8081` publicly. Keep `FACE_MATCH_PROVIDER` unset in production until all gates in [FIX-035_PAD_CALIBRATION_AND_DPDP_READINESS.md](FIX-035_PAD_CALIBRATION_AND_DPDP_READINESS.md) receive explicit sign-off.

## 1. Architecture & Artifacts
- Compose blueprint: [docker-compose.private.yml](../../services/face-recognition/docker-compose.private.yml)
- Internal mTLS template: [internal-mtls.conf.example](../../services/face-recognition/nginx/internal-mtls.conf.example)
- Model manifest: [models.manifest.json](../../services/face-recognition/models.manifest.json)

## 2. Network Isolation & HTTPS/mTLS
1. Attach `face-recognition` strictly to an **`internal: true`** Docker bridge / private VPC subnet (no NAT/public IP, no published host `ports:`).
2. Permit ingress **only** from the MasterHRMS Node.js API service security group/subnet on TCP `8443` (internal mTLS nginx proxy) → `face-recognition:8081`.
3. Enforce **TLS 1.3** + **mutual TLS (`ssl_verify_client on`)** with short-lived certificates issued from your internal PKI (AWS Private CA / Vault PKI / cert-manager).

## 3. Secret Management
- Store `FACE_SERVICE_API_KEY` (32+ bytes CSPRNG) in AWS Secrets Manager / GCP Secret Manager / HashiCorp Vault / Azure Key Vault — inject at runtime (never bake into image or commit `.env`).
- Rotate `FACE_SERVICE_API_KEY` quarterly and immediately upon suspected exposure; support dual-key staging rollout when rotating zero-downtime.
- Keep `BIOMETRIC_ENCRYPTION_KEY` (for DB-stored embeddings) **distinct** from `PII_ENCRYPTION_KEY` and `PII_BLIND_INDEX_KEY`.

## 4. Resource Limits & Capacity
- Baseline per replica (`docker-compose.private.yml`): `2.0` vCPU limit (`0.5` reservation), `1 GiB` RAM limit (`256 MiB` reservation), `128` PIDs, `64 MiB` `/tmp` `tmpfs`.
- Read-only root filesystem (`read_only: true`), `cap_drop: [ALL]`, `no-new-privileges:true`, non-root UID `10001`.
- Scale horizontally behind an internal load balancer based on `p95` `/v1/embed` latency (`< 500ms` target) rather than increasing container privileges.

## 5. Health Monitoring & Alerting
| Signal | Endpoint / Source | Alert Condition |
|---|---|---|
| Process liveness | `GET /health/live` | Any failure for `> 60s` |
| Readiness & checksums | `GET /health/ready` | Non-`200` (`MODEL_CHECKSUM_MISMATCH`, missing weights, unconfigured auth) |
| Auth anomalies | HTTP `401` / `413` counts | Any `401` spike inside private network (possible misconfig or lateral probe) |
| Timeout / errors | HTTP `503` / `504` | `> 1%` over 5 minutes → fall back to non-biometric attendance |

> Logs omit request bodies, base64 images, and embeddings (`--no-access-log` in uvicorn, `access_log off` in nginx).

## 6. Backup, Recovery & Fail-Closed Fallback
- **Stateless service:** The container stores **zero** employee data or raw images.
- **Model recovery:** Re-fetch official OpenCV Zoo weights via `scripts/download_models.py` and verify exact SHA-256 against `models.manifest.json` before starting containers.
- **Graceful outage fallback:** Whenever `face-recognition` or the independent PAD verifier is unavailable, `verifyFaceWithIndependentLiveness()` returns `provider_unavailable` / `livenessPassed: false` (**fail-closed**). Attendance UI must gracefully offer non-biometric check-in fallback (e.g., geo-fenced web check-in / PIN / manager approval).
- **Emergency kill switch:** Unset `FACE_MATCH_PROVIDER` (or set `LIVENESS_MODE=fail_closed`) and restart Node.js API — immediately disables biometric matching with zero DB schema changes.
