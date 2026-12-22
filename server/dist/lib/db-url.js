"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureLocalEnvLoaded = ensureLocalEnvLoaded;
exports.buildPooledDatabaseUrl = buildPooledDatabaseUrl;
const child_process_1 = require("child_process");
const net_1 = __importDefault(require("net"));
const path_1 = __importDefault(require("path"));
const isServerless = Boolean(process.env.VERCEL ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT);
const isProduction = process.env.NODE_ENV === "production";
let envLoaded = false;
/**
 * Loads root `.env` and `server/.env` synchronously in local development BEFORE
 * PrismaClient or TenantConnectionManager instantiate, preventing ESM import hoisting
 * from seeing an empty `process.env.DATABASE_URL`.
 */
function ensureLocalEnvLoaded() {
    if (envLoaded || isServerless || isProduction)
        return;
    envLoaded = true;
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const dotenv = require("dotenv");
        dotenv.config({ path: path_1.default.resolve(__dirname, "../../../.env") }); // project root .env
        dotenv.config({ path: path_1.default.resolve(__dirname, "../../.env"), override: true }); // server/.env
    }
    catch {
        // Ignore if dotenv is unavailable
    }
}
const resolvedHostCache = new Map();
function resolveNat64SafeHostname(hostname) {
    if (isServerless || isProduction || process.env.PRISMA_DISABLE_IPV4_FALLBACK === "1") {
        return hostname;
    }
    const clean = hostname.trim().toLowerCase();
    if (!clean || clean === "localhost" || net_1.default.isIP(clean) !== 0) {
        return hostname;
    }
    const cached = resolvedHostCache.get(clean);
    if (cached)
        return cached;
    let chosen = hostname;
    try {
        // Check whether local DNS/hotspot is synthesizing NAT64 IPv6 records (64:ff9b::/96)
        // which commonly drop PostgreSQL TCP 5432/6543 packets on carrier hotspots while IPv4 succeeds in <100ms.
        const aaaaOut = (0, child_process_1.execFileSync)("dig", ["+short", "+time=2", "+tries=1", clean, "AAAA"], {
            encoding: "utf8",
            timeout: 3000,
            stdio: ["ignore", "pipe", "ignore"],
        });
        const hasNat64Ipv6 = aaaaOut
            .split(/\r?\n/)
            .some((line) => line.trim().toLowerCase().startsWith("64:ff9b::"));
        if (hasNat64Ipv6) {
            const aOut = (0, child_process_1.execFileSync)("dig", ["+short", "+time=2", "+tries=1", clean, "A"], {
                encoding: "utf8",
                timeout: 3000,
                stdio: ["ignore", "pipe", "ignore"],
            });
            const ipv4 = aOut
                .split(/\r?\n/)
                .map((line) => line.trim())
                .find((line) => net_1.default.isIP(line) === 4);
            if (ipv4) {
                chosen = ipv4;
                console.log(`🌐 [DB] Detected NAT64 IPv6 (64:ff9b::) for ${hostname} — routing local Prisma pool via live IPv4 (${ipv4})`);
            }
        }
    }
    catch {
        // If `dig` is unavailable or DNS lookup fails, preserve the original hostname untouched
    }
    resolvedHostCache.set(clean, chosen);
    return chosen;
}
function buildPooledDatabaseUrl(rawUrl, defaults) {
    ensureLocalEnvLoaded();
    const effectiveRaw = rawUrl || process.env.DATABASE_URL;
    if (!effectiveRaw)
        return undefined;
    const isServerlessRuntime = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);
    try {
        const u = new URL(effectiveRaw);
        const safeHost = resolveNat64SafeHostname(u.hostname);
        if (safeHost !== u.hostname) {
            u.hostname = safeHost;
        }
        // CHK-09.03: Auto-enforce PgBouncer transaction pooler flags when targeting Supabase pooler port :6543
        if (u.port === "6543") {
            if (!u.searchParams.has("pgbouncer")) {
                u.searchParams.set("pgbouncer", "true");
            }
            if (!u.searchParams.has("statement_cache_size")) {
                u.searchParams.set("statement_cache_size", "0");
            }
        }
        // CHK-09.02: Environment-aware connection pool sizing (serverless: 5, dedicated: 15, overridable via DB_POOL_MAX)
        const defaultPoolLimit = isServerlessRuntime ? "5" : "15";
        if (!u.searchParams.has("connection_limit")) {
            u.searchParams.set("connection_limit", process.env.PRISMA_CONNECTION_LIMIT || process.env.DB_POOL_MAX || defaults?.connectionLimit || defaultPoolLimit);
        }
        if (!u.searchParams.has("pool_timeout")) {
            u.searchParams.set("pool_timeout", process.env.PRISMA_POOL_TIMEOUT || process.env.DB_POOL_TIMEOUT_SEC || defaults?.poolTimeout || "10");
        }
        if (!u.searchParams.has("connect_timeout")) {
            u.searchParams.set("connect_timeout", process.env.DB_CONNECT_TIMEOUT_SEC || defaults?.connectTimeout || "5");
        }
        return u.toString();
    }
    catch {
        return effectiveRaw;
    }
}
