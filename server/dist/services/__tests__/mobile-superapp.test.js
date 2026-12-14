"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const crypto_1 = __importDefault(require("crypto"));
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const credential_vault_service_1 = require("../security/credential-vault.service");
// ─── Hoisted Prisma & Auth Middleware Mocks (DB-Free Deterministic Suite) ────
const mockState = vitest_1.vi.hoisted(() => ({
    settings: new Map(),
}));
function settingCompositeKey(scope, scopeId, key) {
    return `${scope}::${scopeId ?? ""}::${key}`;
}
const mockPrisma = vitest_1.vi.hoisted(() => ({
    setting: {
        findFirst: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            const entry = mockState.settings.get(settingCompositeKey(w.scope || "TENANT", w.scopeId, w.key));
            if (!entry)
                return null;
            if (w.group && entry.group !== w.group)
                return null;
            return entry;
        }),
        create: vitest_1.vi.fn(async (args) => {
            const data = args?.data || {};
            const k = settingCompositeKey(data.scope || "TENANT", data.scopeId, data.key);
            const now = new Date();
            const record = {
                id: `set_${mockState.settings.size + 1}_${crypto_1.default.randomBytes(4).toString("hex")}`,
                version: 1,
                ...data,
                createdAt: now,
                updatedAt: now,
            };
            mockState.settings.set(k, record);
            return record;
        }),
        update: vitest_1.vi.fn(async (args) => {
            const targetId = args?.where?.id;
            for (const [k, entry] of mockState.settings.entries()) {
                if (entry.id === targetId) {
                    const data = { ...(args?.data || {}) };
                    let nextVersion = entry.version || 1;
                    if (data.version && typeof data.version === "object" && data.version.increment) {
                        nextVersion += Number(data.version.increment);
                        delete data.version;
                    }
                    const updated = { ...entry, ...data, version: nextVersion, updatedAt: new Date() };
                    mockState.settings.set(k, updated);
                    return updated;
                }
            }
            throw new Error(`Setting '${targetId}' not found`);
        }),
        upsert: vitest_1.vi.fn(async (args) => {
            const uniq = args?.where?.scope_scopeId_key;
            const k = settingCompositeKey(uniq.scope, uniq.scopeId, uniq.key);
            const existing = mockState.settings.get(k);
            const now = new Date();
            const record = existing
                ? { ...existing, ...args.update, version: (existing.version || 1) + 1, updatedAt: now }
                : {
                    id: `set_${mockState.settings.size + 1}_${crypto_1.default.randomBytes(4).toString("hex")}`,
                    version: 1,
                    ...args.create,
                    createdAt: now,
                    updatedAt: now,
                };
            mockState.settings.set(k, record);
            return record;
        }),
    },
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: "Unauthorized: Missing or invalid token format" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (req, res, next) => {
        if (!req.user?.tenantId) {
            return res.status(403).json({ error: "Forbidden: Missing tenant context." });
        }
        req.tenantId = req.user.tenantId;
        return next();
    },
}));
const mobile_superapp_service_1 = require("../mobile-superapp.service");
const mobile_superapp_routes_1 = require("../../routes/mobile-superapp.routes");
// ─── In-Process HTTP Invocation Helper ───────────────────────────────────────
async function invokeApp(app, method, path, body, extraHeaders) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const headers = { ...(extraHeaders || {}) };
            if (payload !== undefined) {
                headers["content-type"] = "application/json";
                headers["content-length"] = Buffer.byteLength(payload);
            }
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers,
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = text ? JSON.parse(text) : null;
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => resolve({ status: res.statusCode || 0, json, text }));
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload !== undefined)
                req.write(payload);
            req.end();
        });
    });
}
// ─── Unit Tests: MobileSuperappService ───────────────────────────────────────
(0, vitest_1.describe)("MobileSuperappService — Dynamic RBAC Bootstrap, Offline Sync, Push Vault & Unified Approvals", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        store = new mobile_superapp_service_1.InMemoryMobileSuperappStore();
        mobile_superapp_service_1.MobileSuperappService.setStore(store);
        mobile_superapp_service_1.MobileSuperappService.resetEntitlementResolver();
    });
    (0, vitest_1.afterEach)(() => {
        mobile_superapp_service_1.MobileSuperappService.resetStore();
        mobile_superapp_service_1.MobileSuperappService.resetEntitlementResolver();
    });
    // ─── 1. Dynamic RBAC & Tenant Entitlement Bootstrap ────────────────────────
    (0, vitest_1.describe)("Dynamic RBAC & Tenant Entitlement Bootstrap Manifest", () => {
        (0, vitest_1.it)("exports all 9 Super-App modules including the 5 consolidated WorkDo mobile apps", () => {
            (0, vitest_1.expect)(mobile_superapp_service_1.MOBILE_SUPERAPP_MODULE_KEYS).toEqual([
                "attendance",
                "projects",
                "sales",
                "leads",
                "tickets",
                "ess",
                "approvals",
                "chat",
                "calendar",
            ]);
            (0, vitest_1.expect)(mobile_superapp_service_1.MOBILE_SUPERAPP_MODULES).toHaveLength(9);
            const workdoConsolidated = mobile_superapp_service_1.MOBILE_SUPERAPP_MODULES.filter((m) => m.workdoMobileApp).map((m) => m.key);
            (0, vitest_1.expect)(workdoConsolidated).toEqual(["attendance", "projects", "sales", "leads", "tickets"]);
        });
        (0, vitest_1.it)("gates modules strictly by RBAC roles/permissions and tenant entitlements", async () => {
            // Seed 1 pending approval to confirm standard employee never gets manager approval count leaked
            await mobile_superapp_service_1.MobileSuperappService.createMobileApprovalItem("tenant-alpha", {
                category: "leave",
                title: "Annual Leave — 3 Days",
                requesterId: "emp-2",
                requesterName: "Aarav Patel",
            });
            // 1. Standard employee without CRM/Sales/Project/Approvals permissions
            const empManifest = await mobile_superapp_service_1.MobileSuperappService.buildBootstrapManifest({
                tenantId: "tenant-alpha",
                userId: "emp-1",
                roles: ["employee"],
                permissions: [],
                tenantName: "Alpha Corp",
                primaryColor: "#16a34a",
                timezone: "Asia/Kolkata",
            });
            (0, vitest_1.expect)(empManifest.enabledModuleKeys).toEqual([
                "attendance",
                "tickets",
                "ess",
                "chat",
                "calendar",
            ]);
            (0, vitest_1.expect)(empManifest.modules.map((m) => m.key)).toEqual(empManifest.enabledModuleKeys);
            (0, vitest_1.expect)(empManifest.enabledModuleKeys).not.toContain("projects");
            (0, vitest_1.expect)(empManifest.enabledModuleKeys).not.toContain("sales");
            (0, vitest_1.expect)(empManifest.enabledModuleKeys).not.toContain("leads");
            (0, vitest_1.expect)(empManifest.enabledModuleKeys).not.toContain("approvals");
            (0, vitest_1.expect)(empManifest.counts.pendingApprovals).toBe(0);
            (0, vitest_1.expect)(empManifest.branding).toEqual({
                tenantName: "Alpha Corp",
                primaryColor: "#16a34a",
                timezone: "Asia/Kolkata",
            });
            (0, vitest_1.expect)(empManifest.offlinePolicy).toEqual({
                maxQueueSize: 50,
                requireGpsOnFieldVisit: true,
            });
            // 2. Sales Manager with crm.leads.view + sales.view unlocks leads & sales (still no projects/approvals)
            const salesManifest = await mobile_superapp_service_1.MobileSuperappService.buildBootstrapManifest({
                tenantId: "tenant-alpha",
                userId: "sales-1",
                roles: ["sales_manager"],
                permissions: ["crm.leads.view", "sales.view"],
            });
            (0, vitest_1.expect)(salesManifest.enabledModuleKeys).toContain("leads");
            (0, vitest_1.expect)(salesManifest.enabledModuleKeys).toContain("sales");
            (0, vitest_1.expect)(salesManifest.enabledModuleKeys).not.toContain("projects");
            (0, vitest_1.expect)(salesManifest.enabledModuleKeys).not.toContain("approvals");
            (0, vitest_1.expect)(salesManifest.modules.find((m) => m.key === "leads")?.canCreate).toBe(true);
            (0, vitest_1.expect)(salesManifest.modules.find((m) => m.key === "sales")?.canCreate).toBe(true);
            // 3. Project member with project.tasks.view unlocks projects
            const projectManifest = await mobile_superapp_service_1.MobileSuperappService.buildBootstrapManifest({
                tenantId: "tenant-alpha",
                userId: "dev-1",
                roles: ["employee"],
                permissions: ["project.tasks.view"],
            });
            (0, vitest_1.expect)(projectManifest.enabledModuleKeys).toContain("projects");
            (0, vitest_1.expect)(projectManifest.enabledModuleKeys).not.toContain("sales");
            (0, vitest_1.expect)(projectManifest.enabledModuleKeys).not.toContain("leads");
            (0, vitest_1.expect)(projectManifest.enabledModuleKeys).not.toContain("approvals");
            // 4. Manager with leave.approve unlocks approvals and sees pendingApprovals count
            const managerManifest = await mobile_superapp_service_1.MobileSuperappService.buildBootstrapManifest({
                tenantId: "tenant-alpha",
                userId: "mgr-1",
                roles: ["employee"],
                permissions: ["leave.approve"],
            });
            (0, vitest_1.expect)(managerManifest.enabledModuleKeys).toContain("approvals");
            (0, vitest_1.expect)(managerManifest.counts.pendingApprovals).toBe(1);
            (0, vitest_1.expect)(managerManifest.modules.find((m) => m.key === "approvals")?.badgeCount).toBe(1);
            // 5. Workspace Admin unlocks all 9 modules when tenant has full entitlements
            const adminFullManifest = await mobile_superapp_service_1.MobileSuperappService.buildBootstrapManifest({
                tenantId: "tenant-alpha",
                userId: "admin-1",
                roles: ["workspace_admin"],
                permissions: [],
                entitledSlugs: ["hrms", "projects", "commerce", "crm", "support"],
            });
            (0, vitest_1.expect)(adminFullManifest.enabledModuleKeys).toEqual([...mobile_superapp_service_1.MOBILE_SUPERAPP_MODULE_KEYS]);
            (0, vitest_1.expect)(adminFullManifest.counts.pendingApprovals).toBe(1);
            // 6. Unentitled tenant addons hide modules EVEN FOR Workspace Admin
            const adminRestrictedManifest = await mobile_superapp_service_1.MobileSuperappService.buildBootstrapManifest({
                tenantId: "tenant-alpha",
                userId: "admin-1",
                roles: ["workspace_admin", "tenant_admin"],
                permissions: ["crm.leads.view", "sales.view", "project.projects.view", "support.tickets.view"],
                entitledSlugs: ["hrms", "projects"],
            });
            (0, vitest_1.expect)(adminRestrictedManifest.enabledModuleKeys).toContain("projects");
            (0, vitest_1.expect)(adminRestrictedManifest.enabledModuleKeys).toContain("attendance");
            (0, vitest_1.expect)(adminRestrictedManifest.enabledModuleKeys).toContain("approvals");
            (0, vitest_1.expect)(adminRestrictedManifest.enabledModuleKeys).not.toContain("sales");
            (0, vitest_1.expect)(adminRestrictedManifest.enabledModuleKeys).not.toContain("leads");
            (0, vitest_1.expect)(adminRestrictedManifest.enabledModuleKeys).not.toContain("tickets");
            // 7. Restricted guest role without support permission cannot access ESS tickets
            const guestManifest = await mobile_superapp_service_1.MobileSuperappService.buildBootstrapManifest({
                tenantId: "tenant-alpha",
                userId: "guest-1",
                roles: ["guest"],
                permissions: [],
                entitledSlugs: ["hrms", "support"],
            });
            (0, vitest_1.expect)(guestManifest.enabledModuleKeys).toEqual(["attendance"]);
            (0, vitest_1.expect)(guestManifest.enabledModuleKeys).not.toContain("tickets");
        });
    });
    // ─── 2. Offline Punch Idempotent Sync & GPS Validation ─────────────────────
    (0, vitest_1.describe)("Offline Punch Idempotency & GPS Bounds Validation", () => {
        (0, vitest_1.it)("deduplicates replayed offline punches by tenantId:userId:offlineClientUuid and rejects invalid GPS/timestamps", async () => {
            const now = new Date("2026-12-08T10:00:00.000Z");
            const validBatch = [
                {
                    offlineClientUuid: "punch-uuid-001",
                    punchType: "check_in",
                    captureMode: "field_gps",
                    punchTime: "2026-12-08T09:00:00.000Z",
                    latitude: 12.9716,
                    longitude: 77.5946,
                    note: "Client site check-in",
                },
                {
                    offlineClientUuid: "punch-uuid-002",
                    punchType: "check_out",
                    captureMode: "offline_sync",
                    punchTime: "2026-12-08T09:45:00.000Z",
                    latitude: -33.8688,
                    longitude: 151.2093,
                },
            ];
            // First sync -> both synced
            const firstRun = await mobile_superapp_service_1.MobileSuperappService.syncOfflinePunches("tenant-alpha", "emp-1", validBatch, { now });
            (0, vitest_1.expect)(firstRun.total).toBe(2);
            (0, vitest_1.expect)(firstRun.syncedCount).toBe(2);
            (0, vitest_1.expect)(firstRun.duplicateCount).toBe(0);
            (0, vitest_1.expect)(firstRun.rejectedCount).toBe(0);
            (0, vitest_1.expect)(firstRun.results[0].status).toBe("synced");
            (0, vitest_1.expect)(firstRun.results[0].dedupeKey).toBe("tenant-alpha:emp-1:punch-uuid-001");
            (0, vitest_1.expect)(firstRun.results[1].status).toBe("synced");
            // Replayed batch -> strictly deduplicated with 0 new records
            const replayRun = await mobile_superapp_service_1.MobileSuperappService.syncOfflinePunches("tenant-alpha", "emp-1", validBatch, { now });
            (0, vitest_1.expect)(replayRun.total).toBe(2);
            (0, vitest_1.expect)(replayRun.syncedCount).toBe(0);
            (0, vitest_1.expect)(replayRun.duplicateCount).toBe(2);
            (0, vitest_1.expect)(replayRun.rejectedCount).toBe(0);
            (0, vitest_1.expect)(replayRun.results[0].status).toBe("duplicate");
            (0, vitest_1.expect)(replayRun.results[0].punchId).toBe(firstRun.results[0].punchId);
            // Verify store still has exactly 2 persisted punches
            const persisted = await mobile_superapp_service_1.MobileSuperappService.listSyncedOfflinePunches("tenant-alpha", "emp-1");
            (0, vitest_1.expect)(persisted).toHaveLength(2);
            // Different user / different tenant with same UUID does NOT collide
            const otherUserSync = await mobile_superapp_service_1.MobileSuperappService.syncOfflinePunches("tenant-alpha", "emp-2", [validBatch[0]], { now });
            (0, vitest_1.expect)(otherUserSync.syncedCount).toBe(1);
            (0, vitest_1.expect)(otherUserSync.results[0].dedupeKey).toBe("tenant-alpha:emp-2:punch-uuid-001");
            const otherTenantSync = await mobile_superapp_service_1.MobileSuperappService.syncOfflinePunches("tenant-beta", "emp-1", [validBatch[0]], { now });
            (0, vitest_1.expect)(otherTenantSync.syncedCount).toBe(1);
            (0, vitest_1.expect)(otherTenantSync.results[0].dedupeKey).toBe("tenant-beta:emp-1:punch-uuid-001");
            // Invalid GPS coordinates, NaN, partial GPS, future skew >24h, invalid punchType, intra-batch duplicate
            const mixedInvalidBatch = [
                {
                    offlineClientUuid: "bad-lat-999",
                    punchType: "check_in",
                    punchTime: "2026-12-08T09:10:00.000Z",
                    latitude: 999,
                    longitude: 77.5946,
                },
                {
                    offlineClientUuid: "bad-lon-181",
                    punchType: "check_in",
                    punchTime: "2026-12-08T09:10:00.000Z",
                    latitude: 12.9716,
                    longitude: -181,
                },
                {
                    offlineClientUuid: "bad-nan-gps",
                    punchType: "check_in",
                    punchTime: "2026-12-08T09:10:00.000Z",
                    latitude: Number.NaN,
                    longitude: 77.5946,
                },
                {
                    offlineClientUuid: "bad-partial-gps",
                    punchType: "check_in",
                    punchTime: "2026-12-08T09:10:00.000Z",
                    latitude: 12.9716,
                    longitude: null,
                },
                {
                    offlineClientUuid: "bad-future-time",
                    punchType: "check_in",
                    punchTime: "2026-12-10T12:00:00.000Z", // >24h in future
                    latitude: 12.9716,
                    longitude: 77.5946,
                },
                {
                    offlineClientUuid: "bad-type",
                    punchType: "lunch_break",
                    punchTime: "2026-12-08T09:10:00.000Z",
                },
                {
                    offlineClientUuid: "",
                    punchType: "check_in",
                    punchTime: "2026-12-08T09:10:00.000Z",
                },
                {
                    offlineClientUuid: "intra-batch-dup",
                    punchType: "check_in",
                    punchTime: "2026-12-08T09:15:00.000Z",
                },
                {
                    offlineClientUuid: "intra-batch-dup",
                    punchType: "check_in",
                    punchTime: "2026-12-08T09:15:00.000Z",
                },
            ];
            const mixedResult = await mobile_superapp_service_1.MobileSuperappService.syncOfflinePunches("tenant-alpha", "emp-1", mixedInvalidBatch, { now });
            (0, vitest_1.expect)(mixedResult.total).toBe(9);
            (0, vitest_1.expect)(mixedResult.syncedCount).toBe(1);
            (0, vitest_1.expect)(mixedResult.duplicateCount).toBe(1);
            (0, vitest_1.expect)(mixedResult.rejectedCount).toBe(7);
            (0, vitest_1.expect)(mixedResult.results[0]).toMatchObject({
                offlineClientUuid: "bad-lat-999",
                status: "rejected",
                code: "INVALID_GPS_COORDINATES",
            });
            (0, vitest_1.expect)(mixedResult.results[1].code).toBe("INVALID_GPS_COORDINATES");
            (0, vitest_1.expect)(mixedResult.results[2].code).toBe("INVALID_GPS_COORDINATES");
            (0, vitest_1.expect)(mixedResult.results[3].code).toBe("INVALID_GPS_COORDINATES");
            (0, vitest_1.expect)(mixedResult.results[4].code).toBe("INVALID_PUNCH_TIME");
            (0, vitest_1.expect)(mixedResult.results[5].code).toBe("INVALID_PUNCH_TYPE");
            (0, vitest_1.expect)(mixedResult.results[6].code).toBe("INVALID_CLIENT_UUID");
            (0, vitest_1.expect)(mixedResult.results[7].status).toBe("synced");
            (0, vitest_1.expect)(mixedResult.results[8].status).toBe("duplicate");
        });
        (0, vitest_1.it)("rejects batches larger than maxQueueSize (50)", async () => {
            const oversized = Array.from({ length: 51 }, (_, idx) => ({
                offlineClientUuid: `u-${idx}`,
                punchType: "check_in",
                punchTime: new Date().toISOString(),
            }));
            await (0, vitest_1.expect)(mobile_superapp_service_1.MobileSuperappService.syncOfflinePunches("tenant-alpha", "emp-1", oversized)).rejects.toMatchObject({ statusCode: 400, code: "BATCH_LIMIT_EXCEEDED" });
        });
    });
    // ─── 3. Push Token Vault Encryption & AAD Isolation ────────────────────────
    (0, vitest_1.describe)("Vault-Encrypted Push Device Registry", () => {
        (0, vitest_1.it)("encrypts Expo/FCM push tokens via AES-256-GCM bound to tenant:mobile_push:userId:deviceId AAD and masks reads", async () => {
            const rawExpoToken = "ExponentPushToken[AbCdEfGhIjKlMnOpQrStUvWxYz9876]";
            const reg = await mobile_superapp_service_1.MobileSuperappService.registerPushDevice("tenant-alpha", "user-42", {
                deviceId: "iphone-16-pro",
                platform: "ios",
                pushToken: rawExpoToken,
                appVersion: "2.4.0",
                deviceName: "Riya's iPhone",
            });
            (0, vitest_1.expect)(reg.deviceId).toBe("iphone-16-pro");
            (0, vitest_1.expect)(reg.platform).toBe("ios");
            (0, vitest_1.expect)(reg.hasPushToken).toBe(true);
            (0, vitest_1.expect)(reg.maskedPushToken).toBe("****...876]");
            (0, vitest_1.expect)(JSON.stringify(reg)).not.toContain(rawExpoToken);
            (0, vitest_1.expect)(reg.encryptedTokenEnvelope).toBeUndefined();
            // Raw persisted snapshot must NEVER contain plaintext token — only valid v1 GCM envelope
            const rawSnapshot = store.getRawSnapshot();
            (0, vitest_1.expect)(JSON.stringify(rawSnapshot)).not.toContain(rawExpoToken);
            const storedDevices = rawSnapshot.pushDevices["tenant-alpha"];
            (0, vitest_1.expect)(storedDevices).toHaveLength(1);
            const envelope = storedDevices[0].encryptedTokenEnvelope;
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(envelope)).toBe(true);
            // Exact AAD decryption succeeds
            const decrypted = credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "mobile_push:user-42:iphone-16-pro", envelope);
            (0, vitest_1.expect)(decrypted.pushToken).toBe(rawExpoToken);
            (0, vitest_1.expect)(await mobile_superapp_service_1.MobileSuperappService.decryptPushToken("tenant-alpha", "user-42", "iphone-16-pro")).toBe(rawExpoToken);
            // Cross-tenant, cross-user, and cross-device AAD replay MUST fail closed
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-beta", "mobile_push:user-42:iphone-16-pro", envelope)).toThrowError(credential_vault_service_1.CredentialVaultError);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "mobile_push:user-99:iphone-16-pro", envelope)).toThrowError(credential_vault_service_1.CredentialVaultError);
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", "mobile_push:user-42:pixel-9-pro", envelope)).toThrowError(credential_vault_service_1.CredentialVaultError);
            // List returns masked device only to owning tenant & user
            const listed = await mobile_superapp_service_1.MobileSuperappService.listPushDevices("tenant-alpha", "user-42");
            (0, vitest_1.expect)(listed).toHaveLength(1);
            (0, vitest_1.expect)(JSON.stringify(listed)).not.toContain(rawExpoToken);
            (0, vitest_1.expect)(await mobile_superapp_service_1.MobileSuperappService.listPushDevices("tenant-beta", "user-42")).toEqual([]);
            (0, vitest_1.expect)(await mobile_superapp_service_1.MobileSuperappService.listPushDevices("tenant-alpha", "user-99")).toEqual([]);
            // Bootstrap manifest reports registeredDevices count accurately
            const manifest = await mobile_superapp_service_1.MobileSuperappService.buildBootstrapManifest({
                tenantId: "tenant-alpha",
                userId: "user-42",
                roles: ["employee"],
            });
            (0, vitest_1.expect)(manifest.counts.registeredDevices).toBe(1);
            // Cross-tenant unregister fails 404; valid unregister succeeds
            await (0, vitest_1.expect)(mobile_superapp_service_1.MobileSuperappService.unregisterPushDevice("tenant-beta", "user-42", "iphone-16-pro")).rejects.toMatchObject({ statusCode: 404, code: "DEVICE_NOT_FOUND" });
            const removed = await mobile_superapp_service_1.MobileSuperappService.unregisterPushDevice("tenant-alpha", "user-42", "iphone-16-pro");
            (0, vitest_1.expect)(removed).toEqual({ removed: true, deviceId: "iphone-16-pro" });
            (0, vitest_1.expect)(await mobile_superapp_service_1.MobileSuperappService.listPushDevices("tenant-alpha", "user-42")).toEqual([]);
        });
        (0, vitest_1.it)("rejects malformed push tokens and invalid platforms", async () => {
            await (0, vitest_1.expect)(mobile_superapp_service_1.MobileSuperappService.registerPushDevice("tenant-alpha", "u1", {
                deviceId: "d1",
                platform: "blackberry",
                pushToken: "fcm_valid_token_1234567890abcdef",
            })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_PLATFORM" });
            for (const badToken of ["", "short123", "ExponentPushToken[tiny]", "token with spaces 1234567890"]) {
                await (0, vitest_1.expect)(mobile_superapp_service_1.MobileSuperappService.registerPushDevice("tenant-alpha", "u1", {
                    deviceId: "d1",
                    platform: "android",
                    pushToken: badToken,
                })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_PUSH_TOKEN" });
            }
        });
    });
    // ─── 4. Unified Approvals Lifecycle, Double-Decision 409 & Isolation ───────
    (0, vitest_1.describe)("Unified Approvals Lifecycle & Cross-Tenant Isolation", () => {
        (0, vitest_1.it)("approves pending item, rejects double-decision with HTTP 409 ALREADY_DECIDED, and enforces cross-tenant isolation", async () => {
            const item = await mobile_superapp_service_1.MobileSuperappService.createMobileApprovalItem("tenant-alpha", {
                category: "expense",
                title: "Client Travel Reimbursement",
                description: "Bengaluru field sales flight",
                requesterId: "emp-10",
                requesterName: "Vikram Rao",
                amount: 8450,
                currency: "INR",
            });
            (0, vitest_1.expect)(item.status).toBe("pending");
            // Plain employee gets empty list & canApprove=false
            const empView = await mobile_superapp_service_1.MobileSuperappService.listUnifiedApprovals("tenant-alpha", "emp-10", {
                roles: ["employee"],
            });
            (0, vitest_1.expect)(empView.canApprove).toBe(false);
            (0, vitest_1.expect)(empView.items).toEqual([]);
            // Manager sees the pending item
            const mgrView = await mobile_superapp_service_1.MobileSuperappService.listUnifiedApprovals("tenant-alpha", "mgr-1", {
                roles: ["manager"],
            });
            (0, vitest_1.expect)(mgrView.canApprove).toBe(true);
            (0, vitest_1.expect)(mgrView.items).toHaveLength(1);
            (0, vitest_1.expect)(mgrView.summary.pendingCount).toBe(1);
            // Cross-tenant isolation: tenant-beta cannot see or decide tenant-alpha's item
            const betaView = await mobile_superapp_service_1.MobileSuperappService.listUnifiedApprovals("tenant-beta", "mgr-beta", {
                roles: ["workspace_admin"],
            });
            (0, vitest_1.expect)(betaView.items).toEqual([]);
            await (0, vitest_1.expect)(mobile_superapp_service_1.MobileSuperappService.decideApproval("tenant-beta", item.id, {
                actorId: "mgr-beta",
                decision: "approved",
                roles: ["workspace_admin"],
            })).rejects.toMatchObject({ statusCode: 404, code: "APPROVAL_NOT_FOUND" });
            // Approve once -> succeeds
            const decided = await mobile_superapp_service_1.MobileSuperappService.decideApproval("tenant-alpha", item.id, {
                actorId: "mgr-1",
                decision: "approved",
                comment: "Receipts verified",
                roles: ["manager"],
            });
            (0, vitest_1.expect)(decided.status).toBe("approved");
            (0, vitest_1.expect)(decided.decidedBy).toBe("mgr-1");
            (0, vitest_1.expect)(decided.decisionComment).toBe("Receipts verified");
            (0, vitest_1.expect)(decided.decidedAt).toBeTruthy();
            // Double-decision (approve or reject again) -> strictly HTTP 409 ALREADY_DECIDED
            await (0, vitest_1.expect)(mobile_superapp_service_1.MobileSuperappService.decideApproval("tenant-alpha", item.id, {
                actorId: "mgr-2",
                decision: "rejected",
                comment: "Too late",
                roles: ["workspace_admin"],
            })).rejects.toThrowError(mobile_superapp_service_1.MobileSuperappError);
            await (0, vitest_1.expect)(mobile_superapp_service_1.MobileSuperappService.decideApproval("tenant-alpha", item.id, {
                actorId: "mgr-2",
                decision: "approved",
                roles: ["workspace_admin"],
            })).rejects.toMatchObject({ statusCode: 409, code: "ALREADY_DECIDED" });
            // Approved filter reflects finalized item; pending filter is now empty
            const pendingAfter = await mobile_superapp_service_1.MobileSuperappService.listUnifiedApprovals("tenant-alpha", "mgr-1", { roles: ["manager"], status: "pending" });
            (0, vitest_1.expect)(pendingAfter.items).toHaveLength(0);
            (0, vitest_1.expect)(pendingAfter.summary).toEqual({
                pendingCount: 0,
                approvedCount: 1,
                rejectedCount: 0,
                total: 1,
            });
            const approvedAfter = await mobile_superapp_service_1.MobileSuperappService.listUnifiedApprovals("tenant-alpha", "mgr-1", { roles: ["manager"], status: "approved" });
            (0, vitest_1.expect)(approvedAfter.items).toHaveLength(1);
            (0, vitest_1.expect)(approvedAfter.items[0].id).toBe(item.id);
        });
    });
    // ─── 5. Prisma Setting Store Persistence Verification ──────────────────────
    (0, vitest_1.describe)("PrismaMobileSuperappStore — Tenant-Scoped Setting Persistence", () => {
        (0, vitest_1.it)("persists punches, push devices, and approvals under Prisma Setting scope=TENANT group=mobile_superapp", async () => {
            mobile_superapp_service_1.MobileSuperappService.setStore(new mobile_superapp_service_1.PrismaMobileSuperappStore());
            await mobile_superapp_service_1.MobileSuperappService.registerPushDevice("tenant-prisma", "u-1", {
                deviceId: "android-1",
                platform: "android",
                pushToken: "fcm_token_abcdef1234567890_secret",
            });
            const storedSetting = mockState.settings.get(settingCompositeKey("TENANT", "tenant-prisma", "mobile_push_devices"));
            (0, vitest_1.expect)(storedSetting).toBeDefined();
            (0, vitest_1.expect)(storedSetting.group).toBe(mobile_superapp_service_1.MOBILE_SUPERAPP_SETTING_GROUP);
            (0, vitest_1.expect)(JSON.stringify(storedSetting)).not.toContain("fcm_token_abcdef1234567890_secret");
            const devices = await mobile_superapp_service_1.MobileSuperappService.listPushDevices("tenant-prisma", "u-1");
            (0, vitest_1.expect)(devices).toHaveLength(1);
            (0, vitest_1.expect)(devices[0].maskedPushToken).toBe("****...cret");
        });
    });
});
// ─── Express HTTP Integration Tests ──────────────────────────────────────────
(0, vitest_1.describe)("mobile-superapp.routes.ts — Express HTTP Integration", () => {
    let store;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        store = new mobile_superapp_service_1.InMemoryMobileSuperappStore();
        mobile_superapp_service_1.MobileSuperappService.setStore(store);
        mobile_superapp_service_1.MobileSuperappService.resetEntitlementResolver();
    });
    (0, vitest_1.afterEach)(() => {
        mobile_superapp_service_1.MobileSuperappService.resetStore();
        mobile_superapp_service_1.MobileSuperappService.resetEntitlementResolver();
    });
    function buildMobileApp(userResolver) {
        const app = (0, express_1.default)();
        app.use(express_1.default.json());
        app.use((req, _res, next) => {
            const user = userResolver();
            if (user) {
                req.user = user;
                req.tenantId = user.tenantId;
            }
            next();
        });
        app.use(["/api/mobile", "/api/v1/mobile"], mobile_superapp_routes_1.mobileSuperappRouter);
        return app;
    }
    (0, vitest_1.it)("rejects all unauthenticated requests with HTTP 401", async () => {
        const app = buildMobileApp(() => null);
        (0, vitest_1.expect)((await invokeApp(app, "GET", "/api/v1/mobile/bootstrap")).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "GET", "/api/mobile/bootstrap")).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "POST", "/api/v1/mobile/sync-offline-punches", { punches: [] })).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "GET", "/api/v1/mobile/push/devices")).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "POST", "/api/v1/mobile/push/register", {
            deviceId: "d1",
            platform: "ios",
            pushToken: "ExponentPushToken[abcdefghijkl1234]",
        })).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "DELETE", "/api/v1/mobile/push/d1")).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "GET", "/api/v1/mobile/approvals/unified")).status).toBe(401);
        (0, vitest_1.expect)((await invokeApp(app, "POST", "/api/v1/mobile/approvals/app-1/decision", {
            decision: "approved",
        })).status).toBe(401);
    });
    (0, vitest_1.it)("serves RBAC & entitlement scoped GET /api/v1/mobile/bootstrap and /api/mobile/bootstrap", async () => {
        let currentUser = {
            userId: "emp-1",
            tenantId: "tenant-http-a",
            roles: ["employee"],
            permissions: [],
        };
        const app = buildMobileApp(() => currentUser);
        // 1. Standard employee: projects/sales/leads/approvals strictly hidden
        const empRes = await invokeApp(app, "GET", "/api/v1/mobile/bootstrap");
        (0, vitest_1.expect)(empRes.status).toBe(200);
        (0, vitest_1.expect)(empRes.json.enabledModuleKeys).toEqual([
            "attendance",
            "tickets",
            "ess",
            "chat",
            "calendar",
        ]);
        (0, vitest_1.expect)(empRes.json.enabledModuleKeys).not.toContain("projects");
        (0, vitest_1.expect)(empRes.json.enabledModuleKeys).not.toContain("sales");
        (0, vitest_1.expect)(empRes.json.enabledModuleKeys).not.toContain("leads");
        (0, vitest_1.expect)(empRes.json.enabledModuleKeys).not.toContain("approvals");
        // 2. Sales Manager with crm.leads.view + sales.view via unversioned alias /api/mobile/bootstrap
        currentUser = {
            userId: "sales-1",
            tenantId: "tenant-http-a",
            roles: ["sales_manager"],
            permissions: ["crm.leads.view", "sales.view"],
        };
        const salesRes = await invokeApp(app, "GET", "/api/mobile/bootstrap");
        (0, vitest_1.expect)(salesRes.status).toBe(200);
        (0, vitest_1.expect)(salesRes.json.enabledModuleKeys).toContain("leads");
        (0, vitest_1.expect)(salesRes.json.enabledModuleKeys).toContain("sales");
        (0, vitest_1.expect)(salesRes.json.enabledModuleKeys).not.toContain("projects");
        // 3. Tenant entitlement gating hides unentitled modules even for Workspace Admin
        mobile_superapp_service_1.MobileSuperappService.setEntitlementResolver(async () => ["hrms", "crm"]);
        currentUser = {
            userId: "admin-1",
            tenantId: "tenant-http-a",
            roles: ["workspace_admin"],
            permissions: ["sales.view", "project.projects.view"],
        };
        const adminRes = await invokeApp(app, "GET", "/api/v1/mobile/bootstrap");
        (0, vitest_1.expect)(adminRes.status).toBe(200);
        (0, vitest_1.expect)(adminRes.json.enabledModuleKeys).toContain("leads");
        (0, vitest_1.expect)(adminRes.json.enabledModuleKeys).not.toContain("sales");
        (0, vitest_1.expect)(adminRes.json.enabledModuleKeys).not.toContain("projects");
        (0, vitest_1.expect)(adminRes.json.enabledModuleKeys).not.toContain("tickets");
    });
    (0, vitest_1.it)("handles idempotent POST /api/v1/mobile/sync-offline-punches and GPS validation over HTTP", async () => {
        const app = buildMobileApp(() => ({
            userId: "emp-sync-1",
            tenantId: "tenant-http-sync",
            roles: ["employee"],
            permissions: [],
        }));
        const batchPayload = {
            punches: [
                {
                    offlineClientUuid: "http-punch-1",
                    punchType: "check_in",
                    captureMode: "field_gps",
                    punchTime: new Date().toISOString(),
                    latitude: 28.6139,
                    longitude: 77.209,
                },
                {
                    offlineClientUuid: "http-punch-bad-gps",
                    punchType: "check_out",
                    punchTime: new Date().toISOString(),
                    latitude: 999,
                    longitude: 77.209,
                },
            ],
        };
        const first = await invokeApp(app, "POST", "/api/v1/mobile/sync-offline-punches", batchPayload);
        (0, vitest_1.expect)(first.status).toBe(200);
        (0, vitest_1.expect)(first.json).toMatchObject({
            total: 2,
            syncedCount: 1,
            duplicateCount: 0,
            rejectedCount: 1,
        });
        (0, vitest_1.expect)(first.json.results[0].status).toBe("synced");
        (0, vitest_1.expect)(first.json.results[1].status).toBe("rejected");
        (0, vitest_1.expect)(first.json.results[1].code).toBe("INVALID_GPS_COORDINATES");
        // Replaying identical payload returns duplicateCount=1, syncedCount=0
        const replay = await invokeApp(app, "POST", "/api/v1/mobile/sync-offline-punches", batchPayload);
        (0, vitest_1.expect)(replay.status).toBe(200);
        (0, vitest_1.expect)(replay.json).toMatchObject({
            total: 2,
            syncedCount: 0,
            duplicateCount: 1,
            rejectedCount: 1,
        });
        (0, vitest_1.expect)(replay.json.results[0].status).toBe("duplicate");
    });
    (0, vitest_1.it)("registers Vault-encrypted masked push devices and supports list + delete over HTTP", async () => {
        const app = buildMobileApp(() => ({
            userId: "emp-push-1",
            tenantId: "tenant-http-push",
            roles: ["employee"],
            permissions: [],
        }));
        const rawPushToken = "ExponentPushToken[HttpVaultSecretToken4321]";
        const created = await invokeApp(app, "POST", "/api/v1/mobile/push/register", {
            deviceId: "pixel-9",
            platform: "android",
            pushToken: rawPushToken,
            appVersion: "3.0.1",
            deviceName: "Pixel 9",
        });
        (0, vitest_1.expect)(created.status).toBe(201);
        (0, vitest_1.expect)(created.json.deviceId).toBe("pixel-9");
        (0, vitest_1.expect)(created.json.platform).toBe("android");
        (0, vitest_1.expect)(created.json.maskedPushToken).toBe("****...321]");
        (0, vitest_1.expect)(created.text).not.toContain(rawPushToken);
        const listed = await invokeApp(app, "GET", "/api/v1/mobile/push/devices");
        (0, vitest_1.expect)(listed.status).toBe(200);
        (0, vitest_1.expect)(listed.json.total).toBe(1);
        (0, vitest_1.expect)(listed.json.devices[0].maskedPushToken).toBe("****...321]");
        (0, vitest_1.expect)(listed.text).not.toContain(rawPushToken);
        const deleted = await invokeApp(app, "DELETE", "/api/v1/mobile/push/pixel-9");
        (0, vitest_1.expect)(deleted.status).toBe(200);
        (0, vitest_1.expect)(deleted.json).toEqual({ removed: true, deviceId: "pixel-9" });
        const deleteAgain = await invokeApp(app, "DELETE", "/api/v1/mobile/push/pixel-9");
        (0, vitest_1.expect)(deleteAgain.status).toBe(404);
        (0, vitest_1.expect)(deleteAgain.json.code).toBe("DEVICE_NOT_FOUND");
    });
    (0, vitest_1.it)("processes unified approvals decision (200), rejects double-decision (409), blocks non-approvers (403), and isolates tenants (404)", async () => {
        const approval = await mobile_superapp_service_1.MobileSuperappService.createMobileApprovalItem("tenant-http-a", {
            category: "leave",
            title: "Sick Leave — 2 Days",
            requesterId: "emp-req-1",
            requesterName: "Meera Nair",
        });
        let currentUser = {
            userId: "emp-plain",
            tenantId: "tenant-http-a",
            roles: ["employee"],
            permissions: [],
        };
        const app = buildMobileApp(() => currentUser);
        // 1. Plain employee cannot decide approval -> 403
        const forbidden = await invokeApp(app, "POST", `/api/v1/mobile/approvals/${approval.id}/decision`, { decision: "approved" });
        (0, vitest_1.expect)(forbidden.status).toBe(403);
        (0, vitest_1.expect)(forbidden.json.code).toBe("APPROVAL_FORBIDDEN");
        // 2. Cross-tenant admin gets 404
        currentUser = {
            userId: "admin-b",
            tenantId: "tenant-http-b",
            roles: ["workspace_admin"],
            permissions: [],
        };
        const crossTenant = await invokeApp(app, "POST", `/api/v1/mobile/approvals/${approval.id}/decision`, { decision: "approved" });
        (0, vitest_1.expect)(crossTenant.status).toBe(404);
        (0, vitest_1.expect)(crossTenant.json.code).toBe("APPROVAL_NOT_FOUND");
        // 3. Authorized manager sees approval in GET /approvals/unified and approves -> 200
        currentUser = {
            userId: "mgr-a",
            tenantId: "tenant-http-a",
            roles: ["manager"],
            permissions: [],
        };
        const listRes = await invokeApp(app, "GET", "/api/v1/mobile/approvals/unified");
        (0, vitest_1.expect)(listRes.status).toBe(200);
        (0, vitest_1.expect)(listRes.json.canApprove).toBe(true);
        (0, vitest_1.expect)(listRes.json.items).toHaveLength(1);
        (0, vitest_1.expect)(listRes.json.items[0].id).toBe(approval.id);
        const firstDecision = await invokeApp(app, "POST", `/api/v1/mobile/approvals/${approval.id}/decision`, { decision: "approved", comment: "Approved via Super-App" });
        (0, vitest_1.expect)(firstDecision.status).toBe(200);
        (0, vitest_1.expect)(firstDecision.json.status).toBe("approved");
        (0, vitest_1.expect)(firstDecision.json.decidedBy).toBe("mgr-a");
        // 4. Second decision on same item -> HTTP 409 ALREADY_DECIDED
        const secondDecision = await invokeApp(app, "POST", `/api/v1/mobile/approvals/${approval.id}/decision`, { decision: "rejected", comment: "Attempting double decision" });
        (0, vitest_1.expect)(secondDecision.status).toBe(409);
        (0, vitest_1.expect)(secondDecision.json.code).toBe("ALREADY_DECIDED");
    });
});
