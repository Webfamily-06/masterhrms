"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const credential_vault_service_1 = require("../security/credential-vault.service");
const ssrf_guard_service_1 = require("../security/ssrf-guard.service");
const mockState = vitest_1.vi.hoisted(() => ({
    settings: new Map(),
    connections: new Map(),
    tasks: [],
    projects: new Map(),
}));
function settingKey(scope, scopeId, key) {
    return `${scope}::${scopeId ?? ""}::${key}`;
}
function connKey(projectId, providerKey) {
    return `${projectId}::${providerKey}`;
}
const mockPrisma = vitest_1.vi.hoisted(() => ({
    setting: {
        findFirst: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            const entry = mockState.settings.get(settingKey(w.scope || "TENANT", w.scopeId, w.key));
            if (!entry)
                return null;
            if (w.group && entry.group !== w.group)
                return null;
            return entry;
        }),
        findMany: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            const prefix = w?.key?.startsWith || "";
            const results = [];
            for (const entry of mockState.settings.values()) {
                if (w.scope && entry.scope !== w.scope)
                    continue;
                if (w.scopeId && entry.scopeId !== w.scopeId)
                    continue;
                if (w.group && entry.group !== w.group)
                    continue;
                if (prefix && !String(entry.key || "").startsWith(prefix))
                    continue;
                results.push(entry);
            }
            return results;
        }),
        upsert: vitest_1.vi.fn(async (args) => {
            const uniq = args?.where?.scope_scopeId_key;
            const k = settingKey(uniq.scope, uniq.scopeId, uniq.key);
            const existing = mockState.settings.get(k);
            const now = new Date();
            const record = existing
                ? { ...existing, ...args.update, updatedAt: now }
                : { id: `set_${mockState.settings.size + 1}`, ...args.create, createdAt: now, updatedAt: now };
            mockState.settings.set(k, record);
            return record;
        }),
    },
    project: {
        findFirst: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            const proj = mockState.projects.get(w.id);
            if (!proj || (w.tenantId && proj.tenantId !== w.tenantId))
                return null;
            return { ...proj, members: proj.members || [], tasks: mockState.tasks.filter((t) => t.projectId === proj.id) };
        }),
        update: vitest_1.vi.fn(async (args) => {
            const proj = mockState.projects.get(args?.where?.id);
            if (!proj)
                return null;
            const updated = { ...proj, ...args.data };
            mockState.projects.set(proj.id, updated);
            return updated;
        }),
    },
    projectIntegrationConnection: {
        findMany: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            return Array.from(mockState.connections.values()).filter((c) => (!w.tenantId || c.tenantId === w.tenantId) && (!w.projectId || c.projectId === w.projectId));
        }),
        findUnique: vitest_1.vi.fn(async (args) => {
            const uniq = args?.where?.projectId_providerKey;
            if (!uniq)
                return null;
            return mockState.connections.get(connKey(uniq.projectId, uniq.providerKey)) || null;
        }),
        upsert: vitest_1.vi.fn(async (args) => {
            const uniq = args?.where?.projectId_providerKey;
            const k = connKey(uniq.projectId, uniq.providerKey);
            const existing = mockState.connections.get(k);
            const now = new Date();
            const record = existing
                ? { ...existing, ...args.update, updatedAt: now }
                : { id: `conn_${mockState.connections.size + 1}`, ...args.create, updatedAt: now };
            mockState.connections.set(k, record);
            return record;
        }),
    },
    projectTask: {
        findMany: vitest_1.vi.fn(async (args) => {
            const w = args?.where || {};
            return mockState.tasks.filter((t) => (!w.tenantId || t.tenantId === w.tenantId) && (!w.projectId || t.projectId === w.projectId));
        }),
        create: vitest_1.vi.fn(async (args) => {
            const now = new Date();
            const record = {
                id: `task_${mockState.tasks.length + 1}`,
                ...args.data,
                createdAt: now,
                updatedAt: now,
            };
            mockState.tasks.push(record);
            return record;
        }),
        update: vitest_1.vi.fn(async (args) => {
            const idx = mockState.tasks.findIndex((t) => t.id === args?.where?.id);
            if (idx === -1)
                throw new Error("Task not found");
            mockState.tasks[idx] = { ...mockState.tasks[idx], ...args.data, updatedAt: new Date() };
            return mockState.tasks[idx];
        }),
    },
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!req.user)
            return res.status(401).json({ error: "Unauthorized" });
        return next();
    },
    requirePermission: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../middleware/entitlements", () => ({
    requireCoreModule: () => (_req, _res, next) => next(),
}));
const project_connectors_service_1 = require("../project-connectors.service");
const projects_workspace_routes_1 = require("../../routes/projects-workspace.routes");
const deterministicDnsLookup = async (hostname) => {
    if (hostname === "rebind-imds.evil.test") {
        return [{ address: "169.254.169.254", family: 4 }];
    }
    if (hostname === "rebind-loopback.evil.test") {
        return [{ address: "127.0.0.1", family: 4 }];
    }
    return [{ address: "93.184.216.34", family: 4 }];
};
async function invokeApp(app, method, path, body) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: payload !== undefined
                    ? { "content-type": "application/json", "content-length": Buffer.byteLength(payload) }
                    : {},
            }, (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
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
(0, vitest_1.describe)("ProjectConnectorsService & Projects Workspace Integration Routes", () => {
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        mockState.settings.clear();
        mockState.connections.clear();
        mockState.tasks = [];
        mockState.projects.clear();
        project_connectors_service_1.ProjectConnectorsService.resetStore();
    });
    (0, vitest_1.afterEach)(() => {
        project_connectors_service_1.ProjectConnectorsService.resetStore();
    });
    (0, vitest_1.describe)("10-Provider Catalog Registration", () => {
        (0, vitest_1.it)("registers all 10 management and communications connectors including trello and microsoft_todo", () => {
            const expectedKeys = [
                "github",
                "clickup",
                "asana",
                "jira",
                "trello",
                "microsoft_todo",
                "wrike",
                "slack",
                "telegram",
                "whatsapp",
            ];
            (0, vitest_1.expect)(project_connectors_service_1.PROJECT_CONNECTOR_PROVIDER_KEYS).toEqual(expectedKeys);
            (0, vitest_1.expect)(project_connectors_service_1.PROJECT_INTEGRATION_CATALOG.map((c) => c.providerKey)).toEqual(expectedKeys);
            (0, vitest_1.expect)(projects_workspace_routes_1.DEFAULT_INTEGRATION_CATALOG.map((c) => c.providerKey)).toEqual(expectedKeys);
            const management = project_connectors_service_1.PROJECT_INTEGRATION_CATALOG.filter((c) => c.category === "management");
            const communications = project_connectors_service_1.PROJECT_INTEGRATION_CATALOG.filter((c) => c.category === "communications");
            (0, vitest_1.expect)(management.map((c) => c.providerKey)).toEqual([
                "github",
                "clickup",
                "asana",
                "jira",
                "trello",
                "microsoft_todo",
                "wrike",
            ]);
            (0, vitest_1.expect)(communications.map((c) => c.providerKey)).toEqual(["slack", "telegram", "whatsapp"]);
        });
    });
    (0, vitest_1.describe)("CredentialVaultService AES-256-GCM Encryption & Cross-Tenant Isolation", () => {
        (0, vitest_1.it)("encrypts apiToken & webhookSecret at rest, returns masked reads, and enforces tenant AAD isolation", async () => {
            const store = new project_connectors_service_1.InMemoryProjectConnectorsStore();
            project_connectors_service_1.ProjectConnectorsService.setStore(store);
            const rawToken = "ghp_superSecretTokenValue9876543210";
            const rawWebhookSecret = "whsec_projectWebhookSigningSecret4321";
            const saved = await project_connectors_service_1.ProjectConnectorsService.saveConnectorConfig({
                tenantId: "tenant-alpha",
                projectId: "proj-100",
                providerKey: "github",
                isEnabled: true,
                scopes: ["contact", "timeline_events", "basic_auth"],
                baseUrl: "https://github.acme-corp.example/api/v3",
                apiToken: rawToken,
                webhookSecret: rawWebhookSecret,
                workspaceKey: "acme-org/hrms",
                actor: "Alice Admin",
                ssrfOptions: { dnsLookup: deterministicDnsLookup },
            });
            // Masked response must NEVER expose raw plaintext secrets
            (0, vitest_1.expect)(saved.providerKey).toBe("github");
            (0, vitest_1.expect)(saved.isEnabled).toBe(true);
            (0, vitest_1.expect)(saved.hasApiToken).toBe(true);
            (0, vitest_1.expect)(saved.hasWebhookSecret).toBe(true);
            (0, vitest_1.expect)(saved.maskedToken).toContain("3210");
            (0, vitest_1.expect)(saved.maskedToken).not.toContain("superSecretTokenValue");
            (0, vitest_1.expect)(saved.maskedWebhookSecret).toContain("4321");
            (0, vitest_1.expect)(saved.maskedWebhookSecret).not.toContain("projectWebhookSigningSecret");
            (0, vitest_1.expect)(JSON.stringify(saved)).not.toContain(rawToken);
            (0, vitest_1.expect)(JSON.stringify(saved)).not.toContain(rawWebhookSecret);
            // Stored payload must hold a valid v1 AES-256-GCM Vault envelope (no plaintext)
            const storedRecord = await project_connectors_service_1.ProjectConnectorsService.getStoredConnectorRecord("tenant-alpha", "proj-100", "github");
            (0, vitest_1.expect)(storedRecord).not.toBeNull();
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(storedRecord.encryptedCredentials)).toBe(true);
            (0, vitest_1.expect)(JSON.stringify(storedRecord)).not.toContain(rawToken);
            (0, vitest_1.expect)(JSON.stringify(storedRecord)).not.toContain(rawWebhookSecret);
            // Authorized decryption succeeds for exact tenant + project + provider
            const decrypted = await project_connectors_service_1.ProjectConnectorsService.decryptConnectorSecrets("tenant-alpha", "proj-100", "github");
            (0, vitest_1.expect)(decrypted.apiToken).toBe(rawToken);
            (0, vitest_1.expect)(decrypted.webhookSecret).toBe(rawWebhookSecret);
            // Cross-tenant AAD decryption MUST fail closed
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-beta", project_connectors_service_1.ProjectConnectorsService.vaultNamespace("proj-100", "github"), storedRecord.encryptedCredentials)).toThrow(credential_vault_service_1.CredentialVaultError);
            // Cross-project AAD decryption MUST also fail closed
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant-alpha", project_connectors_service_1.ProjectConnectorsService.vaultNamespace("proj-999", "github"), storedRecord.encryptedCredentials)).toThrow(credential_vault_service_1.CredentialVaultError);
            // Cross-tenant read returns clean unconfigured defaults (zero leakage)
            const tenantBetaView = await project_connectors_service_1.ProjectConnectorsService.getMaskedConnectorConfig("tenant-beta", "proj-100", "github");
            (0, vitest_1.expect)(tenantBetaView.isEnabled).toBe(false);
            (0, vitest_1.expect)(tenantBetaView.hasApiToken).toBe(false);
            (0, vitest_1.expect)(tenantBetaView.maskedToken).toBe("");
            // Partial update without resending secrets preserves encrypted credentials
            const toggled = await project_connectors_service_1.ProjectConnectorsService.saveConnectorConfig({
                tenantId: "tenant-alpha",
                projectId: "proj-100",
                providerKey: "github",
                isEnabled: true,
                apiToken: saved.maskedToken, // masked sentinel must NOT overwrite secret
                workspaceKey: "acme-org/hrms-v2",
            });
            (0, vitest_1.expect)(toggled.hasApiToken).toBe(true);
            (0, vitest_1.expect)(toggled.workspaceKey).toBe("acme-org/hrms-v2");
            const decryptedAfterPartial = await project_connectors_service_1.ProjectConnectorsService.decryptConnectorSecrets("tenant-alpha", "proj-100", "github");
            (0, vitest_1.expect)(decryptedAfterPartial.apiToken).toBe(rawToken);
            (0, vitest_1.expect)(decryptedAfterPartial.webhookSecret).toBe(rawWebhookSecret);
        });
    });
    (0, vitest_1.describe)("SSRF Guard on Custom baseUrl", () => {
        (0, vitest_1.it)("rejects cloud IMDS, loopback, RFC-1918, and DNS rebinding baseUrls with SsrfGuardError (HTTP 400)", async () => {
            const store = new project_connectors_service_1.InMemoryProjectConnectorsStore();
            project_connectors_service_1.ProjectConnectorsService.setStore(store);
            const maliciousUrls = [
                "http://169.254.169.254/latest/meta-data/",
                "https://169.254.169.254/latest/meta-data/",
                "http://127.0.0.1:8080/rest/api/3",
                "https://127.0.0.1/rest/api/3",
                "https://localhost/jira",
                "https://10.0.0.12/jira",
                "https://192.168.1.50/jira",
                "https://rebind-imds.evil.test/rest/api/3",
                "https://rebind-loopback.evil.test/rest/api/3",
            ];
            for (const badUrl of maliciousUrls) {
                await (0, vitest_1.expect)(project_connectors_service_1.ProjectConnectorsService.saveConnectorConfig({
                    tenantId: "tenant-ssrf",
                    projectId: "proj-ssrf",
                    providerKey: "jira",
                    isEnabled: true,
                    baseUrl: badUrl,
                    ssrfOptions: { dnsLookup: deterministicDnsLookup },
                })).rejects.toThrow(ssrf_guard_service_1.SsrfGuardError);
            }
            // Valid public HTTPS custom endpoint succeeds
            const ok = await project_connectors_service_1.ProjectConnectorsService.saveConnectorConfig({
                tenantId: "tenant-ssrf",
                projectId: "proj-ssrf",
                providerKey: "jira",
                isEnabled: true,
                baseUrl: "https://jira.enterprise-tenant.example/rest/api/3",
                ssrfOptions: { dnsLookup: deterministicDnsLookup },
            });
            (0, vitest_1.expect)(ok.baseUrl).toBe("https://jira.enterprise-tenant.example/rest/api/3");
        });
    });
    (0, vitest_1.describe)("External Task Normalization (Jira, Trello, Asana, Microsoft To Do, GitHub, ClickUp, Wrike)", () => {
        (0, vitest_1.it)("normalizes Jira issue payloads deterministically", () => {
            const task = project_connectors_service_1.ProjectConnectorsService.normalizeExternalTask("jira", {
                key: "ENG-42",
                self: "https://acme.atlassian.net/browse/ENG-42",
                fields: {
                    summary: "Enforce AES-256-GCM vault keys",
                    description: "Migrate all plaintext connector keys to Vault.",
                    status: { name: "In Progress" },
                    priority: { name: "Highest" },
                    duedate: "2026-12-20",
                    labels: ["security", "phase-4"],
                    assignee: { displayName: "Priya Sharma" },
                },
            });
            (0, vitest_1.expect)(task.externalKey).toBe("jira:ENG-42");
            (0, vitest_1.expect)(task.taskKey).toBe("ENG-42");
            (0, vitest_1.expect)(task.title).toBe("Enforce AES-256-GCM vault keys");
            (0, vitest_1.expect)(task.status).toBe("in_progress");
            (0, vitest_1.expect)(task.priority).toBe("critical");
            (0, vitest_1.expect)(task.dueDate).toBe("2026-12-20T00:00:00.000Z");
            (0, vitest_1.expect)(task.assigneeName).toBe("Priya Sharma");
            (0, vitest_1.expect)(task.tags).toEqual(["jira", "security", "phase-4"]);
        });
        (0, vitest_1.it)("normalizes Trello card payloads deterministically", () => {
            const task = project_connectors_service_1.ProjectConnectorsService.normalizeExternalTask("trello", {
                id: "65f1a2b3c4d5",
                idShort: 88,
                name: "Launch Partner Onboarding Board",
                desc: "Finalize checklists before kickoff",
                idList: "list-in-review",
                due: "2026-12-22T15:30:00.000Z",
                labels: [{ name: "High" }, { name: "Operations" }],
                shortUrl: "https://trello.com/c/abc123",
            });
            (0, vitest_1.expect)(task.externalKey).toBe("trello:65f1a2b3c4d5");
            (0, vitest_1.expect)(task.taskKey).toBe("TRL-88");
            (0, vitest_1.expect)(task.title).toBe("Launch Partner Onboarding Board");
            (0, vitest_1.expect)(task.status).toBe("in_review");
            (0, vitest_1.expect)(task.priority).toBe("high");
            (0, vitest_1.expect)(task.dueDate).toBe("2026-12-22T15:30:00.000Z");
            (0, vitest_1.expect)(task.tags).toContain("trello");
            (0, vitest_1.expect)(task.tags).toContain("Operations");
        });
        (0, vitest_1.it)("normalizes Asana task payloads deterministically", () => {
            const task = project_connectors_service_1.ProjectConnectorsService.normalizeExternalTask("asana", {
                gid: "120987654321",
                name: "Approve Q4 Payroll Audit",
                notes: "Verify overtime adjustments",
                completed: true,
                due_on: "2026-12-18",
                tags: [{ name: "Finance" }],
                permalink_url: "https://app.asana.com/0/123/120987654321",
            });
            (0, vitest_1.expect)(task.externalKey).toBe("asana:120987654321");
            (0, vitest_1.expect)(task.title).toBe("Approve Q4 Payroll Audit");
            (0, vitest_1.expect)(task.status).toBe("done");
            (0, vitest_1.expect)(task.dueDate).toBe("2026-12-18T00:00:00.000Z");
            (0, vitest_1.expect)(task.tags).toEqual(["asana", "Finance"]);
        });
        (0, vitest_1.it)("normalizes Microsoft To Do Graph payloads deterministically", () => {
            const task = project_connectors_service_1.ProjectConnectorsService.normalizeExternalTask("microsoft_todo", {
                id: "AAMkAGI2TG93AAA=",
                title: "Prepare ISO 27001 evidence bundle",
                status: "inProgress",
                importance: "high",
                dueDateTime: { dateTime: "2026-12-25T09:00:00.0000000", timeZone: "UTC" },
                categories: ["Compliance"],
            });
            (0, vitest_1.expect)(task.externalKey).toBe("microsoft_todo:AAMkAGI2TG93AAA=");
            (0, vitest_1.expect)(task.title).toBe("Prepare ISO 27001 evidence bundle");
            (0, vitest_1.expect)(task.status).toBe("in_progress");
            (0, vitest_1.expect)(task.priority).toBe("high");
            (0, vitest_1.expect)(task.dueDate).toBe("2026-12-25T09:00:00.000Z");
            (0, vitest_1.expect)(task.tags).toEqual(["microsoft_todo", "Compliance"]);
        });
        (0, vitest_1.it)("normalizes GitHub, ClickUp, and Wrike payloads cleanly", () => {
            const gh = project_connectors_service_1.ProjectConnectorsService.normalizeExternalTask("github", {
                number: 305,
                title: "Fix RBAC tab gating",
                state: "closed",
                labels: [{ name: "bug" }, { name: "high" }],
            });
            (0, vitest_1.expect)(gh.externalKey).toBe("github:305");
            (0, vitest_1.expect)(gh.status).toBe("done");
            (0, vitest_1.expect)(gh.priority).toBe("high");
            const cu = project_connectors_service_1.ProjectConnectorsService.normalizeExternalTask("clickup", {
                id: "cu_991",
                name: "Sprint capacity review",
                status: { status: "in progress" },
                priority: { priority: "urgent" },
                due_date: "1797724800000",
            });
            (0, vitest_1.expect)(cu.externalKey).toBe("clickup:cu_991");
            (0, vitest_1.expect)(cu.status).toBe("in_progress");
            (0, vitest_1.expect)(cu.priority).toBe("critical");
            (0, vitest_1.expect)(cu.dueDate).toBe(new Date(1797724800000).toISOString());
            const wrk = project_connectors_service_1.ProjectConnectorsService.normalizeExternalTask("wrike", {
                id: "IEAAABBB",
                title: "Quarterly roadmap alignment",
                status: "Active",
                importance: "Low",
                dates: { due: "2026-12-30T12:00:00Z" },
            });
            (0, vitest_1.expect)(wrk.externalKey).toBe("wrike:IEAAABBB");
            (0, vitest_1.expect)(wrk.status).toBe("in_progress");
            (0, vitest_1.expect)(wrk.priority).toBe("low");
            (0, vitest_1.expect)(wrk.dueDate).toBe("2026-12-30T12:00:00.000Z");
        });
    });
    (0, vitest_1.describe)("Idempotent Sync Deduplication & HTTP Route Integration", () => {
        (0, vitest_1.it)("deduplicates tasks by externalKey so re-syncing produces 0 duplicates", async () => {
            const store = new project_connectors_service_1.InMemoryProjectConnectorsStore();
            project_connectors_service_1.ProjectConnectorsService.setStore(store);
            const jiraItems = [
                { key: "ENG-101", fields: { summary: "Task One", status: { name: "To Do" }, priority: { name: "Medium" } } },
                { key: "ENG-102", fields: { summary: "Task Two", status: { name: "Done" }, priority: { name: "High" } } },
                // Duplicate in same incoming payload
                { key: "ENG-101", fields: { summary: "Task One Duplicate", status: { name: "To Do" } } },
                // Invalid payload missing summary
                { key: "ENG-BAD", fields: {} },
            ];
            const firstRun = await project_connectors_service_1.ProjectConnectorsService.syncExternalTasks({
                tenantId: "tenant-sync",
                projectId: "proj-sync",
                providerKey: "jira",
                items: jiraItems,
                existingExternalKeys: [],
            });
            (0, vitest_1.expect)(firstRun.providerKey).toBe("jira");
            (0, vitest_1.expect)(firstRun.created).toBe(2);
            (0, vitest_1.expect)(firstRun.updated).toBe(0);
            (0, vitest_1.expect)(firstRun.skipped).toBe(2);
            (0, vitest_1.expect)(firstRun.syncedCount).toBe(2);
            (0, vitest_1.expect)(firstRun.lastSyncedAt).toBeTruthy();
            const persistedKeys = firstRun.createdTasks.map((t) => t.externalKey);
            // Replay exact same batch with existing keys -> 0 created, 2 updated
            const replayRun = await project_connectors_service_1.ProjectConnectorsService.syncExternalTasks({
                tenantId: "tenant-sync",
                projectId: "proj-sync",
                providerKey: "jira",
                items: jiraItems.slice(0, 2),
                existingExternalKeys: persistedKeys,
            });
            (0, vitest_1.expect)(replayRun.created).toBe(0);
            (0, vitest_1.expect)(replayRun.updated).toBe(2);
            (0, vitest_1.expect)(replayRun.skipped).toBe(0);
            (0, vitest_1.expect)(replayRun.syncedCount).toBe(2);
            // Replay without explicit existingExternalKeys still deduplicates via persisted connector sync state
            const autoReplay = await project_connectors_service_1.ProjectConnectorsService.syncExternalTasks({
                tenantId: "tenant-sync",
                projectId: "proj-sync",
                providerKey: "jira",
                items: jiraItems.slice(0, 2),
            });
            (0, vitest_1.expect)(autoReplay.created).toBe(0);
            (0, vitest_1.expect)(autoReplay.updated).toBe(2);
        });
        (0, vitest_1.it)("wires GET/PUT integrations and POST /:id/integrations/:providerKey/sync with SSRF protection and idempotent task persistence", async () => {
            mockState.projects.set("proj-http", {
                id: "proj-http",
                tenantId: "tenant-http",
                name: "Alpha Launch",
                members: [],
            });
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use((req, _res, next) => {
                req.user = {
                    id: "u-admin",
                    userId: "u-admin",
                    tenantId: "tenant-http",
                    email: "admin@acme.test",
                    roles: ["tenant_admin"],
                    profile: { fullName: "Acme Admin" },
                };
                next();
            });
            app.use("/projects", projects_workspace_routes_1.projectsWorkspaceRouter);
            // 1. GET lists all 10 providers
            const listRes = await invokeApp(app, "GET", "/projects/proj-http/integrations");
            (0, vitest_1.expect)(listRes.status).toBe(200);
            (0, vitest_1.expect)(listRes.json.integrations).toHaveLength(10);
            (0, vitest_1.expect)(listRes.json.integrations.map((i) => i.providerKey)).toContain("trello");
            (0, vitest_1.expect)(listRes.json.integrations.map((i) => i.providerKey)).toContain("microsoft_todo");
            // 2. PUT blocks malicious IMDS baseUrl with HTTP 400
            const ssrfRes = await invokeApp(app, "PUT", "/projects/proj-http/integrations/trello", {
                isEnabled: true,
                baseUrl: "http://169.254.169.254/latest/meta-data",
            });
            (0, vitest_1.expect)(ssrfRes.status).toBe(400);
            (0, vitest_1.expect)(ssrfRes.json.error).toBeTruthy();
            // 3. PUT enables Trello with Vault-encrypted apiToken and returns masked view
            const enableRes = await invokeApp(app, "PUT", "/projects/proj-http/integrations/trello", {
                isEnabled: true,
                apiToken: "trello_secret_token_998877",
            });
            (0, vitest_1.expect)(enableRes.status).toBe(200);
            (0, vitest_1.expect)(enableRes.json.isEnabled).toBe(true);
            (0, vitest_1.expect)(enableRes.json.hasApiToken).toBe(true);
            (0, vitest_1.expect)(enableRes.json.maskedToken).toContain("8877");
            (0, vitest_1.expect)(enableRes.text).not.toContain("trello_secret_token_998877");
            // 4. First POST sync creates 2 Trello tasks
            const payload = {
                items: [
                    { id: "card-1", name: "Draft release notes", idList: "todo", due: "2026-12-21T00:00:00Z" },
                    { id: "card-2", name: "QA sign-off", idList: "done", due: "2026-12-22T00:00:00Z" },
                ],
            };
            const sync1 = await invokeApp(app, "POST", "/projects/proj-http/integrations/trello/sync", payload);
            (0, vitest_1.expect)(sync1.status).toBe(200);
            (0, vitest_1.expect)(sync1.json.created).toBe(2);
            (0, vitest_1.expect)(sync1.json.updated).toBe(0);
            (0, vitest_1.expect)(mockState.tasks).toHaveLength(2);
            // 5. Re-running POST sync updates in place with 0 duplicates in DB
            const sync2 = await invokeApp(app, "POST", "/projects/proj-http/integrations/trello/sync", {
                items: [
                    { id: "card-1", name: "Draft release notes (Updated)", idList: "in_progress", due: "2026-12-21T00:00:00Z" },
                    { id: "card-2", name: "QA sign-off", idList: "done", due: "2026-12-22T00:00:00Z" },
                ],
            });
            (0, vitest_1.expect)(sync2.status).toBe(200);
            (0, vitest_1.expect)(sync2.json.created).toBe(0);
            (0, vitest_1.expect)(sync2.json.updated).toBe(2);
            (0, vitest_1.expect)(mockState.tasks).toHaveLength(2);
            (0, vitest_1.expect)(mockState.tasks.find((t) => t.customFields?.externalKey === "trello:card-1")?.title).toBe("Draft release notes (Updated)");
        });
    });
});
