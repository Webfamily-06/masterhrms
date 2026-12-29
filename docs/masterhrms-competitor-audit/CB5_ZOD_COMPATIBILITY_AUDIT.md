# CB-5 Workspace Zod Compatibility Audit (FIX-046)

**Date:** 2026-12-29

## 1. Pre-Alignment Version Split
| Workspace / Package | Declared Range | Resolved Installed Version |
|---|---|---|
| Root `package.json` | `^3.24.2` | `3.25.76` |
| `server/package.json` | `^3.23.8` | `3.25.76` (hoisted) |
| `CMS/package.json` | `^4.6.7` | `4.6.7` (duplicate nested `CMS/node_modules/zod`) |
| `mobile-app/package.json` | *(none)* | — |

## 2. Source Code Usage Audit
- **`server/src` (22 files):** Production security, env, auth, onboarding, employee statutory, shift, and public API schemas actively use Zod v3 APIs (`.error.errors`, `ZodSchema`, `.passthrough()`, `errorMap`, `.flatten()`, `ZodIssueCode`).
- **`CMS/src` (4 files):** `me/team/hub/page.tsx`, `payment/failed/page.tsx`, `payment/pending/page.tsx`, `payment/success/page.tsx` use ONLY basic `z.object({ field: z.string().optional() })` and `z.enum([...]).catch(...).optional()` — **zero** Zod v4-only APIs!
- **React Hook Form & Linting Compatibility:**
  - Root `@hookform/resolvers@5.9.2` peerDependency: `"zod": "^3.25.0 || ^4.0.0"`
  - CMS `@hookform/resolvers@6.0.2` peerDependency: `"zod": "^3.25.0 || ^4.0.0"`
  - `eslint-plugin-react-hooks@7.1.1` dependency: `"zod": "^3.25.0 || ^4.0.0"`
  - `zod-validation-error@4.0.2` peerDependency: `"zod": "^3.25.0 || ^4.0.0"`

## 3. Alignment Decision
- **Selected Strategy:** Align all three workspace application manifests (`package.json`, `server/package.json`, `CMS/package.json`) onto a **single unified `zod@^3.25.76`**.
- **Why Safest:** Preserves 100% of all 22 security-critical Server schemas with zero runtime behavior drift, satisfies all 4 CMS schemas and `@hookform/resolvers@6.0.2` natively (`^3.25.0 || ^4.0.0`), eliminates duplicate `CMS/node_modules/zod@4.6.7`, and requires zero `any` casts or weakened validation.
