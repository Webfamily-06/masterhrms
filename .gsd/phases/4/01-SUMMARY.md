# Phase 4, Plan 4.1 Summary — Visual Workflow DAG Engine & Unified iPaaS Connector Hub

- **Status:** Completed (Vitest + TypeScript verified)
- **Plan:** `.gsd/phases/4/01-PLAN.md`
- **Commit Handling:** Deferred to wave orchestrator (no `git add` / `git commit` executed)

## Files Modified / Created

1. **`server/src/services/workflow-dag.service.ts`**
   - **Unified iPaaS Connector Catalog (`IPAAS_CONNECTOR_CATALOG`):** Consolidated WorkDo's fragmented automation/webhook add-ons (`Workflow Automation`, `Webhook`, `Zapier`, `n8n`, `Pabbly Connect`, `Make`, `Custom Alert`, `Reminder`) into 5 typed providers (`zapier`, `n8n`, `make`, `pabbly_connect`, `custom_webhook`) with default HMAC-SHA256 signature headers (`X-MasterHRMS-Signature`, `X-N8N-Signature`, `X-Make-Signature`, `X-Pabbly-Signature`), secret schemas (`signingSecret`, `apiKey`), and custom header schemas.
   - **Kahn's Algorithm DAG Validation (`validateDagGraph`):** Validates presence of at least one `trigger` node, unique node IDs, valid node types (`trigger`, `condition`, `action`, `notification`, `approval`, `delay`, `ipaas_webhook`), existing edge source/target IDs, and executes deterministic Kahn's topological sort — rejecting self-loops, direct cycles, indirect cycles, and disconnected cycles with `WorkflowDagError` HTTP `400` `WORKFLOW_CYCLE_DETECTED` (with `details.cycleNodes`), while reporting unreachable nodes and missing branch warnings.
   - **Safe Zero-Eval Condition Evaluator (`resolveDotPath`, `evaluateConditionRule`, `evaluateConditionConfig`):** Resolves nested dot-paths (`payload.employee.salary`, `employee.salary`, `amount`, array indices) with prototype-chain traversal blocking (`__proto__`, `constructor`, `prototype`), supports all 9 operators (`eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `in`, `exists`) plus `and`/`or` compound rules, and uses zero `eval` / `new Function`.
   - **DAG Execution & Dry-Run Simulation (`WorkflowDagService.executeDag`):** Traverses validated graphs in topological order, strictly routes `condition` nodes down matching `true`/`false` edge handles without executing skipped branches, supports built-in `action`, `notification` (safe `{{dot.path}}` interpolation), `approval`, `delay`, and `ipaas_webhook` nodes, re-validates outbound URLs via `assertSafeOutboundUrl`, signs outbound JSON bodies with HMAC-SHA256 (`computeHmacSignature`), skips external HTTP in `dryRun: true` while returning signed & masked previews, dispatches with `redirect: "error"` in live runs, and records sanitized `WorkflowDagRun` traces.
   - **Vault-Encrypted & SSRF-Hardened Persistence (`PrismaWorkflowDagStore`, `InMemoryWorkflowDagStore`):** Persists per-tenant DAGs, runs, and connectors in Prisma `Setting` (`scope: "TENANT"`, `group: "workflow_dag"`) with `isSecret: true` for connectors. Encrypts `signingSecret` and `apiKey` via `CredentialVaultService.encryptJson` bound to `${tenantId}:workflow_ipaas:${providerKey}` AAD, masks secrets on all read responses (`CredentialVaultService.maskSecret`), preserves Vault secrets on masked updates, and blocks SSRF/DNS-rebinding URLs with HTTP `400` `WORKFLOW_SSRF_BLOCKED`.

2. **`server/src/routes/workflows.routes.ts`**
   - Preserved all **6** legacy endpoints (`GET /rules`, `POST /rules`, `PUT /rules/:id`, `DELETE /rules/:id`, `GET /logs`, `POST /rules/:id/trigger`) 100% intact with identical response contracts.
   - Mounted authenticated, tenant-scoped DAG routes: `GET /dags`, `POST /dags/validate`, `POST /dags`, `GET /dags/:id`, `PUT /dags/:id`, `DELETE /dags/:id`, `POST /dags/:id/simulate`, `POST /dags/:id/execute`, and `GET /dags/:id/runs`.
   - Mounted authenticated, tenant-scoped iPaaS Hub routes: `GET /ipaas/connectors` and `PUT /ipaas/connectors/:providerKey` (SSRF-validated, Vault-encrypted, masked reads only).

3. **`server/src/services/__tests__/workflow-dag.test.ts`**
   - Added **18** Vitest unit & Express HTTP router integration tests verifying Kahn's topological sort and cycle rejection (self-loop, direct 2-node, indirect 3-node, disconnected), unreachable node warnings, all 9 condition operators & prototype-pollution blocking, conditional `true`/`false` branch isolation, dry-run HMAC preview with zero secret leakage, live HMAC-signed HTTP dispatch (`redirect: "error"`), Vault AES-256-GCM encryption + cross-tenant AAD failure + masked reads, SSRF rejection (IMDS `169.254.169.254`, loopback `127.0.0.1`, localhost, RFC-1918, DNS rebinding), `PrismaWorkflowDagStore` persistence, cross-tenant isolation, and full backward compatibility of all `/api/workflows/rules*` and `/api/workflows/logs` endpoints.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Vitest Suite | `npm --prefix server run test -- src/services/__tests__/workflow-dag.test.ts` | **PASS — 1 test file, 18 / 18 tests passed** (exit 0) |
| Server Typecheck | `npm run typecheck:server` | **PASS — 0 TypeScript errors** (exit 0) |

## Must-Haves Verified

- [x] Multi-step Workflow DAGs topologically validated via Kahn's algorithm; cyclic graphs rejected with HTTP 400 `WORKFLOW_CYCLE_DETECTED`
- [x] Conditional branch nodes evaluate payload dot-paths (`eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `in`, `exists`) without `eval`/`new Function` and route strictly down matching edges with full step-by-step execution trace
- [x] Unified iPaaS connectors (`zapier`, `n8n`, `make`, `pabbly_connect`, `custom_webhook`) encrypt secrets via `CredentialVaultService` (masked reads), validate URLs via `assertSafeOutboundUrl` (SSRF guard), and sign outbound payloads with HMAC-SHA256
- [x] All existing `/api/workflows/rules*` and `/api/workflows/logs` endpoints remain 100% backward compatible
