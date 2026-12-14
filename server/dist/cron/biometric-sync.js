"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_BIOMETRIC_ALLOWED_PORTS = void 0;
exports.validateBiometricDeviceEndpoint = validateBiometricDeviceEndpoint;
exports.runBiometricAutoSync = runBiometricAutoSync;
const net_1 = __importDefault(require("net"));
const prisma_1 = require("../prisma");
const zk_protocol_1 = require("../services/zk-protocol");
const biometric_routes_1 = require("../routes/biometric.routes");
const tenant_context_1 = require("../context/tenant-context");
const tenant_connection_manager_service_1 = require("../services/tenant-connection-manager.service");
const ssrf_guard_service_1 = require("../services/security/ssrf-guard.service");
exports.DEFAULT_BIOMETRIC_ALLOWED_PORTS = [
    4370, 80, 443, 8080, 8081, 8443,
];
const MAX_ENDPOINT_LENGTH = 2048;
/**
 * Strictly checks whether a normalized IPv4 address lies inside RFC-1918 private LAN space
 * (10.0.0.0/8, 172.16.0.0/12, or 192.168.0.0/16). Never matches loopback, link-local/IMDS,
 * CGNAT, unspecified, IPv6, or IPv4-mapped IPv6 addresses.
 */
function isStrictlyRfc1918Ipv4(ip) {
    if (!net_1.default.isIPv4(ip))
        return false;
    const parts = ip.split(".").map((segment) => Number.parseInt(segment, 10));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return false;
    }
    const [a, b] = parts;
    if (a === 10)
        return true;
    if (a === 172 && b >= 16 && b <= 31)
        return true;
    if (a === 192 && b === 168)
        return true;
    return false;
}
function looksLikeIpv4Literal(host) {
    return /^(0x[0-9a-f]+|0[0-7]+|\d+)(\.(0x[0-9a-f]+|0[0-7]+|\d+)){0,3}$/i.test(host);
}
/**
 * Validates a biometric hardware IP/host or ZKBioTime API URL against SSRF attacks.
 *
 * - Leverages `SsrfGuardService.isBlockedIpAddress` & `SsrfGuardService.assertSafeOutboundUrl`.
 * - ALWAYS blocks loopback (`127.0.0.0/8`, `::1`, `localhost`), link-local / cloud IMDS
 *   (`169.254.0.0/16`, `169.254.169.254`, `fe80::/10`, `fd00:ec2::254`, `metadata.google.internal`),
 *   embedded credentials, disallowed ports, and non-TCP/HTTP(S) schemes (`file://`, `gopher://`, `ftp://`, etc.).
 * - Permits explicitly configured on-premise RFC-1918 LAN biometric hardware IPv4 endpoints
 *   (`10.x.x.x`, `172.16-31.x.x`, `192.168.x.x`) on allowed ports when `allowPrivateLanHardware` is true.
 */
async function validateBiometricDeviceEndpoint(rawHostOrUrl, options = {}) {
    const allowPrivateLanHardware = options.allowPrivateLanHardware ?? true;
    const defaultPort = options.defaultPort ?? 4370;
    const allowedPorts = options.allowedPorts ?? [...exports.DEFAULT_BIOMETRIC_ALLOWED_PORTS];
    if (typeof rawHostOrUrl !== "string") {
        return {
            safe: false,
            host: "",
            port: defaultPort,
            scheme: "invalid",
            isPrivateLan: false,
            code: "INVALID_ENDPOINT",
            reason: "Biometric endpoint must be a non-empty string.",
        };
    }
    const trimmed = rawHostOrUrl.trim();
    if (!trimmed ||
        trimmed.length > MAX_ENDPOINT_LENGTH ||
        /[\x00-\x1f\x7f\s]/.test(trimmed)) {
        return {
            safe: false,
            host: trimmed,
            port: defaultPort,
            scheme: "invalid",
            isPrivateLan: false,
            code: "INVALID_ENDPOINT",
            reason: "Biometric endpoint is empty, too long, or contains whitespace/control characters.",
        };
    }
    let scheme = "tcp";
    let rawHostname = "";
    let port = defaultPort;
    let originalUrl;
    const schemeWithSlashes = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(trimmed);
    if (schemeWithSlashes) {
        const rawScheme = schemeWithSlashes[1].toLowerCase();
        if (rawScheme !== "http" && rawScheme !== "https" && rawScheme !== "tcp") {
            return {
                safe: false,
                host: trimmed,
                port: defaultPort,
                scheme: "invalid",
                isPrivateLan: false,
                code: "PROTOCOL_NOT_ALLOWED",
                reason: `Biometric endpoint scheme '${rawScheme}:' is prohibited; only tcp, http, and https are permitted.`,
            };
        }
        scheme = rawScheme;
        const parseable = rawScheme === "tcp" ? `http://${trimmed.slice("tcp://".length)}` : trimmed;
        let parsed;
        try {
            parsed = new URL(parseable);
        }
        catch {
            return {
                safe: false,
                host: trimmed,
                port: defaultPort,
                scheme: "invalid",
                isPrivateLan: false,
                code: "INVALID_ENDPOINT",
                reason: "Biometric endpoint is not a valid URL or host.",
            };
        }
        if (parsed.username || parsed.password) {
            return {
                safe: false,
                host: parsed.hostname,
                port: defaultPort,
                scheme,
                isPrivateLan: false,
                code: "CREDENTIALS_NOT_ALLOWED",
                reason: "Biometric endpoint must not contain embedded userinfo credentials.",
            };
        }
        if (rawScheme === "tcp" &&
            ((parsed.pathname && parsed.pathname !== "/") || parsed.search || parsed.hash)) {
            return {
                safe: false,
                host: parsed.hostname,
                port: defaultPort,
                scheme: "invalid",
                isPrivateLan: false,
                code: "INVALID_ENDPOINT",
                reason: "TCP biometric device endpoints must not include a URL path, query, or fragment.",
            };
        }
        rawHostname = parsed.hostname;
        port = parsed.port
            ? Number.parseInt(parsed.port, 10)
            : rawScheme === "https"
                ? 443
                : rawScheme === "http"
                    ? 80
                    : defaultPort;
        originalUrl = rawScheme === "tcp" ? undefined : parsed.toString();
    }
    else {
        // Reject non-URL schemes without "://" (e.g., javascript:, file:/etc/passwd, data:, gopher:)
        const colonCount = (trimmed.match(/:/g) || []).length;
        const isLikelyBareIpv6 = trimmed.startsWith("[") || colonCount >= 2;
        if (/^(file|javascript|data|vbscript|gopher|ftp|ftps|ssh|sftp|ldap|ldaps|dict|mailto|tel|ws|wss):/i.test(trimmed) ||
            (!isLikelyBareIpv6 && /^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d+$)/.test(trimmed))) {
            return {
                safe: false,
                host: trimmed,
                port: defaultPort,
                scheme: "invalid",
                isPrivateLan: false,
                code: "PROTOCOL_NOT_ALLOWED",
                reason: "Biometric endpoint uses an unsupported or prohibited URI scheme.",
            };
        }
        if (trimmed.includes("@")) {
            return {
                safe: false,
                host: trimmed,
                port: defaultPort,
                scheme: "invalid",
                isPrivateLan: false,
                code: "CREDENTIALS_NOT_ALLOWED",
                reason: "Biometric endpoint must not contain embedded userinfo credentials.",
            };
        }
        if (/[/?#\\]/.test(trimmed)) {
            return {
                safe: false,
                host: trimmed,
                port: defaultPort,
                scheme: "invalid",
                isPrivateLan: false,
                code: "INVALID_ENDPOINT",
                reason: "Bare biometric host/IP must not contain path, query, or fragment delimiters.",
            };
        }
        // Handle scoped IPv6 with zone IDs (e.g., fe80::1%eth0) directly via SSRF IP classifier
        if (isLikelyBareIpv6 && trimmed.includes("%")) {
            const stripped = trimmed.replace(/^\[|\]$/g, "");
            const ipCheck = ssrf_guard_service_1.SsrfGuardService.isBlockedIpAddress(stripped);
            return {
                safe: false,
                host: stripped,
                port: defaultPort,
                scheme: "tcp",
                isPrivateLan: false,
                code: "SSRF_BLOCKED_IP",
                reason: ipCheck.reason || "Scoped IPv6 address is blocked by SSRF guard.",
            };
        }
        const hostWithPort = !trimmed.startsWith("[") && colonCount >= 2 ? `[${trimmed}]` : trimmed;
        let parsed;
        try {
            parsed = new URL(`http://${hostWithPort}`);
        }
        catch {
            return {
                safe: false,
                host: trimmed,
                port: defaultPort,
                scheme: "invalid",
                isPrivateLan: false,
                code: "INVALID_ENDPOINT",
                reason: "Biometric host/IP is malformed.",
            };
        }
        rawHostname = parsed.hostname;
        port = parsed.port ? Number.parseInt(parsed.port, 10) : defaultPort;
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        return {
            safe: false,
            host: rawHostname,
            port: Number.isFinite(port) ? port : defaultPort,
            scheme,
            isPrivateLan: false,
            code: "PORT_NOT_ALLOWED",
            reason: `Invalid biometric endpoint port '${port}'.`,
        };
    }
    if (allowedPorts.length > 0 && !allowedPorts.includes(port)) {
        return {
            safe: false,
            host: rawHostname.replace(/^\[|\]$/g, ""),
            port,
            scheme,
            isPrivateLan: false,
            code: "PORT_NOT_ALLOWED",
            reason: `Biometric endpoint port ${port} is not in allowed biometric ports (${allowedPorts.join(", ")}).`,
        };
    }
    const isBracketedIpv6 = rawHostname.startsWith("[") && rawHostname.endsWith("]");
    const cleanHost = (isBracketedIpv6 ? rawHostname.slice(1, -1) : rawHostname)
        .toLowerCase()
        .replace(/\.+$/, "");
    if (!cleanHost) {
        return {
            safe: false,
            host: "",
            port,
            scheme: "invalid",
            isPrivateLan: false,
            code: "INVALID_ENDPOINT",
            reason: "Biometric endpoint hostname is empty.",
        };
    }
    // Direct IP literal evaluation via SsrfGuardService.isBlockedIpAddress
    const isIpLiteral = isBracketedIpv6 ||
        net_1.default.isIP(cleanHost) !== 0 ||
        cleanHost.includes(":") ||
        looksLikeIpv4Literal(cleanHost);
    if (isIpLiteral) {
        const ipCheck = ssrf_guard_service_1.SsrfGuardService.isBlockedIpAddress(cleanHost);
        const normalizedIp = ipCheck.normalizedIp || cleanHost;
        if (!ipCheck.blocked) {
            // Public routable IP address
            if (scheme === "http" || scheme === "https") {
                try {
                    const safeUrl = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(originalUrl, {
                        allowHttpInDev: options.allowHttpInDev ?? false,
                        allowedPorts,
                        dnsLookup: options.dnsLookup,
                        nodeEnv: options.nodeEnv,
                    });
                    return {
                        safe: true,
                        host: safeUrl.hostname,
                        port,
                        scheme,
                        isPrivateLan: false,
                        normalizedEndpoint: safeUrl.url,
                        resolvedAddresses: safeUrl.resolvedAddresses,
                    };
                }
                catch (err) {
                    const code = err instanceof ssrf_guard_service_1.SsrfGuardError ? err.code : "SSRF_BLOCKED";
                    return {
                        safe: false,
                        host: normalizedIp,
                        port,
                        scheme,
                        isPrivateLan: false,
                        code,
                        reason: err?.message || "Biometric endpoint URL rejected by SSRF guard.",
                    };
                }
            }
            return {
                safe: true,
                host: normalizedIp,
                port,
                scheme,
                isPrivateLan: false,
                normalizedEndpoint: `tcp://${normalizedIp}:${port}`,
                resolvedAddresses: [normalizedIp],
            };
        }
        // Explicitly permit ONLY strict RFC-1918 IPv4 LAN biometric hardware when enabled.
        // Loopback (127.0.0.0/8, ::1), cloud IMDS/link-local (169.254.0.0/16, fe80::/10,
        // fd00:ec2::254), unspecified (0.0.0.0/8), CGNAT, and IPv4-mapped IPv6 are ALWAYS blocked.
        if (allowPrivateLanHardware &&
            !isBracketedIpv6 &&
            ipCheck.normalizedIp &&
            isStrictlyRfc1918Ipv4(ipCheck.normalizedIp)) {
            return {
                safe: true,
                host: ipCheck.normalizedIp,
                port,
                scheme,
                isPrivateLan: true,
                normalizedEndpoint: scheme === "tcp" ? `tcp://${ipCheck.normalizedIp}:${port}` : originalUrl,
                resolvedAddresses: [ipCheck.normalizedIp],
            };
        }
        return {
            safe: false,
            host: cleanHost,
            port,
            scheme,
            isPrivateLan: false,
            code: "SSRF_BLOCKED_IP",
            reason: ipCheck.reason || `Biometric endpoint IP '${cleanHost}' is blocked by SSRF guard.`,
        };
    }
    // Domain hostname (e.g., cloud ZKBioTime API URL or DNS host): validate strictly via assertSafeOutboundUrl
    const urlToValidate = scheme === "http" || scheme === "https"
        ? originalUrl
        : `https://${cleanHost}:${port}`;
    try {
        const safeUrl = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(urlToValidate, {
            allowHttpInDev: options.allowHttpInDev ?? false,
            allowedPorts,
            dnsLookup: options.dnsLookup,
            nodeEnv: options.nodeEnv,
        });
        return {
            safe: true,
            host: safeUrl.hostname,
            port,
            scheme,
            isPrivateLan: false,
            normalizedEndpoint: scheme === "tcp" ? `tcp://${safeUrl.hostname}:${port}` : safeUrl.url,
            resolvedAddresses: safeUrl.resolvedAddresses,
        };
    }
    catch (err) {
        const code = err instanceof ssrf_guard_service_1.SsrfGuardError ? err.code : "SSRF_BLOCKED";
        return {
            safe: false,
            host: cleanHost,
            port,
            scheme,
            isPrivateLan: false,
            code,
            reason: err?.message || "Biometric endpoint hostname rejected by SSRF guard.",
        };
    }
}
async function runBiometricAutoSync(options = {}) {
    const startedAt = Date.now();
    let totalDevices = 0;
    let syncedDevices = 0;
    let failedDevices = 0;
    let skippedUnsafeDevices = 0;
    let punchesIngested = 0;
    const unsafeDevices = [];
    console.log("[CRON] Starting biometric auto-sync...");
    try {
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const devices = await db.biometricDevice.findMany({
            where: {
                status: "online",
                autoAttendanceSync: true,
            },
        });
        totalDevices = devices.length;
        for (const device of devices) {
            if (!device.ipAddress) {
                skippedUnsafeDevices += 1;
                unsafeDevices.push({
                    deviceId: device.id,
                    deviceName: device.deviceName,
                    endpoint: "",
                    code: "MISSING_ENDPOINT",
                    reason: "Device has no configured ipAddress or endpoint.",
                });
                continue;
            }
            const validation = await validateBiometricDeviceEndpoint(device.ipAddress, {
                defaultPort: device.port || 4370,
                allowPrivateLanHardware: options.allowPrivateLanHardware ?? true,
                allowedPorts: options.allowedPorts,
                dnsLookup: options.dnsLookup,
            });
            if (!validation.safe) {
                skippedUnsafeDevices += 1;
                unsafeDevices.push({
                    deviceId: device.id,
                    deviceName: device.deviceName,
                    endpoint: device.ipAddress,
                    code: validation.code,
                    reason: validation.reason || "Endpoint rejected by SSRF guard.",
                });
                console.warn(`[CRON] Skipping unsafe biometric device ${device.deviceName} (${device.ipAddress}): ${validation.reason}`);
                continue;
            }
            console.log(`[CRON] Syncing device ${device.deviceName} (${validation.host}:${validation.port})...`);
            try {
                const zkResult = await (0, zk_protocol_1.pullAttendanceLogsFromZkDevice)(validation.host, validation.port, 15000);
                if (!zkResult.success) {
                    failedDevices += 1;
                    console.log(`[CRON] Device ${device.deviceName} sync failed: ${zkResult.message}`);
                    continue;
                }
                const tenantId = device.tenantId;
                const connectionManager = tenant_connection_manager_service_1.TenantConnectionManager.getInstance();
                const { client, strategy, status } = await connectionManager.getClientForTenant(tenantId);
                await tenant_context_1.tenantStorage.run({
                    tenantId,
                    userId: "system_cron_worker",
                    roles: ["system_cron_worker"],
                    status,
                    tenancyStrategy: strategy,
                    db: client,
                }, async () => {
                    if (zkResult.records.length > 0) {
                        let syncedPunches = 0;
                        for (const record of zkResult.records) {
                            const bioId = String(record.employeeCode || "").trim();
                            if (!bioId)
                                continue;
                            const punchType = "auto";
                            await (0, biometric_routes_1.processBiometricPunch)({
                                tenantId,
                                deviceId: device.id,
                                employeeCode: bioId,
                                punchTime: new Date(record.punchTime),
                                punchType,
                                verificationMode: record.verifyModeName || "fingerprint",
                            });
                            syncedPunches += 1;
                        }
                        punchesIngested += syncedPunches;
                        console.log(`[CRON] Device ${device.deviceName} synced ${syncedPunches} punches for tenant ${tenantId}.`);
                        await client.biometricDevice.update({
                            where: { id: device.id },
                            data: { lastSyncAt: new Date() },
                        });
                    }
                    else {
                        console.log(`[CRON] Device ${device.deviceName} had no new punch records.`);
                    }
                });
                syncedDevices += 1;
            }
            catch (deviceErr) {
                failedDevices += 1;
                console.error(`[CRON] Device ${device.deviceName} encountered sync error:`, deviceErr?.message || deviceErr);
            }
        }
        return {
            totalDevices,
            syncedDevices,
            failedDevices,
            skippedUnsafeDevices,
            punchesIngested,
            durationMs: Date.now() - startedAt,
            ...(unsafeDevices.length > 0 ? { unsafeDevices } : {}),
        };
    }
    catch (err) {
        console.error("[CRON] Auto-sync failed:", err);
        throw err;
    }
}
