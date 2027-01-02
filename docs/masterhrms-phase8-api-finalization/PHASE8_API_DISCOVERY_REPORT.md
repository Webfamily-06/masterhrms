# MasterHRMS Phase 8 — API Discovery Report

- **Router Files:** 188 files under `server/src/routes/` (3,669 route declarations)
- **Top-Level Mounts in `server/src/index.ts`:** 375
- **Recursively Resolved Mounted Handlers:** **7017** (**5216** unique paths)
- **CMS API Call Sites Audited:** 3,081
- **Mobile API Call Sites Audited:** 224
- **Unauthenticated Routers Inspected & Confirmed Intentional/Hardened:** `app-config.routes.ts` (public bootstrap), `public-files.routes.ts` (rate-limited token/public assets), `webdav.routes.ts` (Basic/Bearer token auth via rawPrisma), `qz.routes.ts` (hardened in `P8-API-005`).
- **Full Endpoint Inventory:** See [PHASE8_COMPLETE_ENDPOINT_INVENTORY.csv](./PHASE8_COMPLETE_ENDPOINT_INVENTORY.csv)
