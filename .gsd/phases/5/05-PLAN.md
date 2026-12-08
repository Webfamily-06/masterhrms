---
phase: 5
plan: 5
wave: 2
depends_on: ["03"]
files_modified:
  - CMS/src/app/(workspace)/public-api/page.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "/public-api is upgraded to AGENTS.md Root Theme preserving 100% of existing API Keys CRUD & OpenAPI viewer while adding key rotation, the 9-Provider WorkDo OAuth/OIDC SSO Hub (+ custom_oidc), Zero-Trust 2FA & CIDR Policy Simulator, and Tamper-Evident Hash-Chained Audit Stream Verifier"
    - "All dialogs use overscroll-contain (with autoFocus on Cancel for destructive Revoke/Delete actions), all tables use tabIndex={0} role='region', all secret inputs include accessible reveal toggles, and ZERO raw emojis appear anywhere in the file"
    - "npm run typecheck:all exits 0 across root, server, and CMS"
  artifacts:
    - "CMS/src/app/(workspace)/public-api/page.tsx renders Scoped Public API Keys & Rotation, OpenAPI Docs, 9-Provider OAuth/OIDC SSO Hub, Zero-Trust Policy Simulator, and Hash-Chained Security Audit Stream"
  key_links:
    - "public-api/page.tsx consumes /public-api/keys*, /public-api/specs/openapi.json, /public-api/sso/*, /public-api/security-policy*, and /public-api/audit-stream*"
---

# Plan 5.5: Zero-Trust SSO Hub (9 OAuth Providers + 2FA/CIDR Policy + Hash-Chained Audit) & Scoped Public API Portal (`/public-api`)

<objective>
Upgrade `/public-api` into Master HRMS's flagship **Zero-Trust Security, 9-Provider SSO Hub & Scoped Developer API Portal**, unifying API key rotation & OpenAPI specs with all 9 WorkDo OAuth/OIDC providers (+ custom OIDC), interactive 2FA/CIDR Zero-Trust policy evaluation, and one-click cryptographic audit chain verification.

Purpose: Give Workspace & Security Admins full visibility and control over OAuth SSO identity providers, Zero-Trust 2FA/IP policies, tamper-evident hash-chained logs, and scoped developer API keys from one `AGENTS.md`-compliant console.
Output: Upgraded `CMS/src/app/(workspace)/public-api/page.tsx` passing `npm run typecheck:all` and `AGENTS.md` / 0-emoji audit.
</objective>

<context>
Load for context:
- AGENTS.md
- .agents/skills/modern-web-guidance/SKILL.md
- CMS/src/app/(workspace)/public-api/page.tsx
- server/src/modules/public-api/public-api.routes.ts
- server/src/services/zero-trust-sso.service.ts
</context>

<tasks>

<task type="auto">
  <name>Upgrade /public-api to AGENTS.md Root Theme with Scoped API Key Rotation, 9-Provider OAuth SSO Hub, Zero-Trust Policy Simulator, and Hash-Chained Audit Verifier</name>
  <files>CMS/src/app/(workspace)/public-api/page.tsx</files>
  <action>
    Read `CMS/src/app/(workspace)/public-api/page.tsx` and `server/src/modules/public-api/public-api.routes.ts` completely, then upgrade `/public-api`:
    1. Outer wrapper `<div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">` with `<PageHeader>`, 4 `<StatCard>` KPIs (Active Scoped API Keys, Configured SSO Providers, 2FA Enforcement Status, Audit Chain Integrity), and a single-row horizontally scrollable 5-tab `TabsList` (`flex-nowrap overflow-x-auto`, non-color-only active bottom border):
       - **`Scoped API Keys`** (default): preserves 100% of existing `/public-api/keys` listing, `Create API Key` modal, one-time rawKey display modal (cleared on dismiss), Revoke & Delete confirmations (`autoFocus` on Cancel), PLUS adds one-click **`Rotate Key`** action (`POST /public-api/keys/:id/rotate`) inside a `tabIndex={0}` `role="region"` table.
       - **`SSO Identity Hub (9+ Providers)`**: consumes `GET /public-api/sso/providers` displaying all 9 WorkDo providers (`Google`, `Microsoft`, `Outlook`, `LinkedIn`, `Facebook`, `Twitter`, `GitHub`, `Slack`, `Bitbucket`) + `Custom OIDC`, with dynamic `Configure SSO` dialog (`PUT /public-api/sso/providers/:providerKey`, masked Vault Client Secret + reveal toggle + SSRF-safe OIDC Issuer URL notice + Allowed Email Domains + Auto-Provision Role) and `Test PKCE S256` preview (`POST /public-api/sso/providers/:providerKey/pkce-preview`).
       - **`Zero-Trust Policy`**: consumes `GET/PUT /public-api/security-policy` (switches for `Enforce 2FA for Admins`, `Enforce 2FA for All Users`, `Turnstile on Public Forms`, allowed auth methods checkboxes, session timeout input, IPv4 CIDR allowlist editor) AND an interactive **`Simulate Access Decision`** tester (`POST /public-api/security-policy/evaluate`) showing deterministic `ALLOW` / `CHALLENGE_2FA` / `DENY_IP_RESTRICTED` / `DENY_AUTH_METHOD` verdicts + reasons.
       - **`Hash-Chained Audit`**: consumes `GET /public-api/audit-stream` inside a `tabIndex={0}` `role="region"` table showing sequence number, action, actor, resource, `prevHash` -> `eventHash` prefixes, timestamp, PLUS one-click **`Verify Cryptographic Chain`** button (`POST /public-api/audit-stream/verify`) displaying `Chain Intact` vs `Tampering Detected` banner.
       - **`OpenAPI & Docs`**: preserves existing `/public-api/specs/openapi.json` spec viewer & copyable cURL examples.
    2. Strictly obey `AGENTS.md` and Modern Web Guidance: ZERO raw emojis, Lucide icons only, `overscroll-contain` on every dialog, `autoFocus` on Cancel in destructive modals, accessible `<button type="button" aria-pressed>` password reveal toggles, safe `res?.data || res || {}` unwraps.
    AVOID: Caching raw API keys or client secrets in state after one-time modals close or breaking any existing `/public-api/keys` contract.
  </action>
  <verify>npm run typecheck:all</verify>
  <done>/public-api compiles cleanly with all 5 tabs, 0 raw emojis, and npm run typecheck:all exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run typecheck:all` exits 0 across root, server, and CMS
- [ ] `CMS/src/app/(workspace)/public-api/page.tsx` passes `AGENTS.md` Root Theme, Modern Web Guidance, and 0-emoji audit
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
