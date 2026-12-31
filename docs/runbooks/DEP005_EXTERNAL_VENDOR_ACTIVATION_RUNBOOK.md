# DEP-005 — External SAML, Aadhaar eSign & Biometric PAD Activation Runbook

**Upstream References:** `P4-DEP-005`, `FIX-051`, `FIX-049`, `FIX-035`  
**Status:** `EXTERNAL_DEPENDENCY` (all integrations verified fail-closed; zero paid vendors activated)  
**Owner:** Project Owner / Legal / Security  

> **Strict Rule:** Do not activate paid vendors, perform real Aadhaar eSign signing, or enable production biometric face matching without explicit owner, vendor, security, and DPDP legal sign-off.

## Integration Matrix & Verified Fail-Closed Behavior

| Integration | Code Reference | Current Fail-Closed Behavior | Required Activation Prerequisites |
|---|---|---|---|
| **SAML 2.0 XMLDSig ACS (`FIX-051`)** | `server/src/routes/saml-sso.routes.ts`, `server/src/services/saml/saml-sp.service.ts` | `POST /acs` rejects unsigned responses and blocks session creation until `@node-saml/node-saml` cryptographic XMLDSig verification is installed and configured | Install/approve `@node-saml/node-saml` (or `xml-crypto`), verify X.509 IdP cert pinning, replay protection (`InResponseTo`/`AssertionID`), clock-skew tolerance, disallow `super_admin` JIT provisioning, run IdP staging interoperability tests |
| **CCA Aadhaar eSign ESP (`FIX-049`)** | `server/src/routes/esignature.routes.ts`, `server/src/services/esign/aadhaar-esign-adapter.service.ts` | `POST /api/esignature/envelopes/:id/initiate-aadhaar-esign` returns **`HTTP 503 ESIGN_ESP_NOT_CONFIGURED`** when no licensed ESP credentials exist | Commercial contract with CCA-licensed ESP (e.g., Leegality/Digio), sandbox testing first, webhook HMAC verification, audit trail retention, document hash integrity validation |
| **Commercial ISO 30107-3 PAD (`FIX-035`)** | `services/face-recognition/` (`/v1/liveness`), `docs/runbooks/FIX-035_PAD_CALIBRATION_AND_DPDP_READINESS.md` | `/v1/liveness` stays strictly fail-closed; blink/head-turn challenges are NOT treated as anti-spoof protection | Select commercially licensed ISO/IEC 30107-3 PAD solution (printed-photo, screen-replay, video, mask resistance), calibrate threshold with consented dataset (FAR/FRR/TAR), private internal mTLS deployment (`FIX-035_PRIVATE_DEPLOYMENT_RUNBOOK.md`) |
| **DPDP Biometric Legal Sign-Off (`FIX-035`)** | `server/src/services/privacy/biometric-consent.service.ts` + consent UI | Enrollment blocked with `403 BIOMETRIC_CONSENT_REQUIRED` until explicit consent recorded; non-biometric fallback preserved | Legal review under applicable Indian DPDP Act/Rules: purpose notice, retention & deletion SLA, consent withdrawal flow, access restrictions, encryption-at-rest, breach/incident procedure |

## Testing Strategy (Pre-Activation)

1. Verify every unconfigured endpoint fails closed (`403`/`503`) with structured error codes and zero session/signature bypass.
2. When approved for staging, execute isolated sandbox tests with synthetic/consented test subjects only — never production employee biometrics or live Aadhaar identities.
3. Obtain written Security + Legal + Project Owner sign-off before enabling any production feature flag.
