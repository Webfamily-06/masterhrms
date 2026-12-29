# CB-5 Dependency Tree & Lockfile Consistency Report (FIX-046)

**Date:** 2026-12-29

## 1. Lockfile Consistency Verification
| Lockfile | Declared Workspace `zod` | Resolved `node_modules/zod` | Duplicate `CMS/node_modules/zod` |
|---|---|---|---|
| `package-lock.json` (Root) | `^3.25.76` (root, `server`, `CMS`) | `3.25.76` | **None (Removed)** |
| `server/package-lock.json` | `^3.25.76` | `3.25.76` | N/A |
| `CMS/package-lock.json` | `^3.25.76` | `3.25.76` | N/A |

## 2. `npm ls zod` Verified Output (`exit 0`)
```text
tanstack_start_ts@
+-- @hookform/resolvers@5.9.2 -> zod@3.25.76 deduped
+-- hrms-server@1.0.0 -> zod@3.25.76 deduped
+-- masterhrms-cms@1.0.0
|   +-- @hookform/resolvers@6.0.2 -> zod@3.25.76 deduped
|   +-- eslint-config-next@16.5.3 -> eslint-plugin-react-hooks@7.1.1 -> zod@3.25.76 deduped
|   +-- zod@3.25.76 deduped
|   +-- @astryxdesign/cli@0.7.17 -> zod@4.6.7 (isolated CLI dev-tool copy)
+-- zod@3.25.76
```

## 3. Isolated Third-Party CLI/Plugin Dependencies
External dev/tooling packages (`@astryxdesign/cli@0.7.17`, `@codedthemes/uiable-mcp@0.1.0`, `@tanstack/router-plugin@1.168.42`, `@modelcontextprotocol/server@2.3.1`) keep their own nested `node_modules/<pkg>/node_modules/zod@4.6.7` isolated from application workspaces, producing zero hoisting conflicts and zero TypeScript mismatches.
