---
phase: 4
plan: 1
wave: 1
depends_on: []
files_modified:
  - server/src/services/workflow-dag.service.ts
  - server/src/routes/workflows.routes.ts
  - server/src/services/__tests__/workflow-dag.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Multi-step Workflow DAGs are topologically validated via Kahn's algorithm and cyclic graphs are rejected with HTTP 400 WORKFLOW_CYCLE_DETECTED"
    - "Conditional branch nodes evaluate payload dot-paths (eq, neq, gt, gte, lt, lte, contains, in, exists) and route execution strictly down matching edges with full step-by-step execution trace"
    - "Unified iPaaS connectors (zapier, n8n, make, pabbly_connect, custom_webhook) encrypt secrets via CredentialVaultService (masked reads), validate destination URLs via assertSafeOutboundUrl (SSRF guard), and sign outbound payloads with HMAC-SHA256"
    - "All existing /api/workflows/rules and /api/workflows/logs endpoints remain 100% backward compatible"
  artifacts:
    - "server/src/services/workflow-dag.service.ts exists and exports WorkflowDagService, IPAAS_CONNECTOR_CATALOG, and validateDagGraph"
    - "server/src/routes/workflows.routes.ts exposes /dags/* and /ipaas/* endpoints while preserving existing /rules and /logs routes"
    - "server/src/services/__tests__/workflow-dag.test.ts passes under vitest"
  key_links:
    - "workflow-dag.service.ts uses CredentialVaultService from ./security/credential-vault.service and assertSafeOutboundUrl from ./security/ssrf-guard.service"
    - "workflows.routes.ts delegates DAG CRUD, topological validation, dry-run simulation, execution traces, and iPaaS connector config to WorkflowDagService"
---

# Plan 4.1: Visual Workflow DAG Engine & Unified iPaaS Connector Hub

<objective>
Consolidate WorkDo's fragmented automation & iPaaS add-ons (`Workflow Automation`, `Webhook`, `Zapier`, `n8n`, `Pabbly Connect`, `Make`, `Custom Alert`, `Reminder`) into a cycle-safe, multi-step Directed Acyclic Graph (DAG) workflow engine and Vault-backed iPaaS connector hub inside Master HRMS.

Purpose: Upgrade Master HRMS from single-step flat `AutomationRule` triggers to full multi-step conditional branching DAG workflows with dry-run simulation, step-level audit traces, and SSRF-safe HMAC-signed iPaaS webhook delivery.
Output: `WorkflowDagService`, extended `workflows.routes.ts`, and passing Vitest suite (`workflow-dag.test.ts`).
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/services/security/credential-vault.service.ts
- server/src/services/security/ssrf-guard.service.ts
- server/src/routes/workflows.routes.ts
- server/src/services/workflow.service.ts
</context>

<tasks>

<task type="auto">
  <name>Build WorkflowDagService with Kahn's cycle detection, conditional branch execution, and Vault/SSRF-hardened iPaaS hub</name>
  <files>server/src/services/workflow-dag.service.ts, server/src/services/__tests__/workflow-dag.test.ts</files>
  <action>
    1. Create `server/src/services/workflow-dag.service.ts`:
       - Define `IPAAS_CONNECTOR_CATALOG` covering all 5 unified iPaaS providers (`zapier`, `n8n`, `make`, `pabbly_connect`, `custom_webhook`) with metadata, default signature header name, and required secret/header schema.
       - Implement `validateDagGraph(nodes, edges)`:
         - Verify at least one `trigger` node exists, all edge source/target node IDs exist, no self-loops exist, and execute Kahn's topological sort; throw `WorkflowDagError` with HTTP `400` and code `WORKFLOW_CYCLE_DETECTED` if any cycle exists.
         - Detect unreachable nodes from triggers and return topological execution order.
       - Implement safe condition evaluator supporting nested dot-paths (`payload.employee.salary`, `amount`, etc.) and operators `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `in`, `exists` (never using `eval` or `new Function`).
       - Implement `saveDag`, `listDags`, `getDag`, `deleteDag` persisted cleanly per-tenant in Prisma `Setting` (`scope: "TENANT"`, `group: "workflow_dag"`) with an injectable `InMemoryWorkflowDagStore` for fast DB-free Vitest execution.
       - Implement `executeDag(tenantId, dagId, triggerPayload, { dryRun?: boolean })`: traverses the validated DAG in topological order, evaluates condition nodes (routing `true`/`false` branch handles cleanly), executes action/notification/approval/delay/ipaas_webhook nodes (validating iPaaS URLs via `assertSafeOutboundUrl`, signing outbound bodies with HMAC-SHA256 using decrypted Vault secret, skipping external HTTP in `dryRun` while returning signed preview), and persists a sanitized `WorkflowDagRun` trace.
       - Implement `saveIpaasConnector` (validating webhook URL via `assertSafeOutboundUrl` and encrypting `signingSecret` & `apiKey` via `CredentialVaultService.encryptJson` with tenant AAD), `listIpaasConnectors` (masked secret values, never plaintext), and `listRuns(tenantId, dagId?)`.
    2. Create `server/src/services/__tests__/workflow-dag.test.ts` verifying:
       - Kahn's topological sort passes valid multi-branch DAGs and rejects direct/indirect cycles with HTTP 400 `WORKFLOW_CYCLE_DETECTED`.
       - Conditional branching routes `true` vs `false` paths accurately on nested payloads without executing skipped branches.
       - Dry-run simulation produces full step-by-step traces and HMAC preview without leaking plaintext secrets.
       - iPaaS connectors encrypt secrets via `CredentialVaultService` (masked reads), reject SSRF URLs (`http://169.254.169.254`, `http://127.0.0.1`), and enforce cross-tenant isolation.
    AVOID: Using `eval()`, `new Function()`, plaintext secret storage, or mutating existing `AutomationRule` Prisma tables.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/workflow-dag.test.ts && npm run typecheck:server</verify>
  <done>All workflow DAG and iPaaS unit tests pass and TypeScript server check exits 0.</done>
</task>

<task type="auto">
  <name>Mount /dags/* and /ipaas/* endpoints in workflows.routes.ts while preserving all legacy rules and logs routes</name>
  <files>server/src/routes/workflows.routes.ts, server/src/services/__tests__/workflow-dag.test.ts</files>
  <action>
    1. Read `server/src/routes/workflows.routes.ts` completely so all existing `/rules` and `/logs` endpoints stay 100% intact.
    2. Add authenticated tenant-scoped routes to `workflowsRouter`:
       - `GET /dags`, `POST /dags`, `GET /dags/:id`, `PUT /dags/:id`, `DELETE /dags/:id`
       - `POST /dags/validate` (returns `{ valid, topologicalOrder, warnings }` or HTTP 400 on cycle)
       - `POST /dags/:id/simulate` (executes `dryRun: true` and returns full step trace)
       - `POST /dags/:id/execute` (executes live run and records trace)
       - `GET /dags/:id/runs`
       - `GET /ipaas/connectors`, `PUT /ipaas/connectors/:providerKey` (validates URL via SSRF guard, encrypts secrets via Vault, returns masked config)
    3. Add Express router integration tests to `server/src/services/__tests__/workflow-dag.test.ts` verifying HTTP 400 cycle rejection, HTTP 200 dry-run simulation, HTTP 400 SSRF block on `/ipaas/connectors/zapier`, masked reads, and preservation of all existing `/rules` and `/logs` routes.
    AVOID: Breaking any existing `/api/workflows/rules*` or `/api/workflows/logs` response contract.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/workflow-dag.test.ts && npm run typecheck:server</verify>
  <done>All workflow DAG service and Express router tests pass and typecheck:server exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/workflow-dag.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Cyclic DAGs return HTTP 400 `WORKFLOW_CYCLE_DETECTED`, SSRF iPaaS URLs return HTTP 400, and secrets never leak in responses
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
