"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prismaProxy = exports.createDynamicPrismaProxy = exports.prisma = exports.rawPrisma = exports.buildPooledDatabaseUrl = void 0;
const client_1 = require("@prisma/client");
const db_url_1 = require("./lib/db-url");
Object.defineProperty(exports, "buildPooledDatabaseUrl", { enumerable: true, get: function () { return db_url_1.buildPooledDatabaseUrl; } });
const prisma_proxy_facade_1 = require("./facade/prisma-proxy.facade");
Object.defineProperty(exports, "prismaProxy", { enumerable: true, get: function () { return prisma_proxy_facade_1.prismaProxy; } });
Object.defineProperty(exports, "createDynamicPrismaProxy", { enumerable: true, get: function () { return prisma_proxy_facade_1.createDynamicPrismaProxy; } });
(0, db_url_1.ensureLocalEnvLoaded)();
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);
const dbUrl = (0, db_url_1.buildPooledDatabaseUrl)(process.env.DATABASE_URL, {
    connectionLimit: process.env.DB_POOL_MAX || (isServerless ? "5" : "15"),
    poolTimeout: process.env.DB_POOL_TIMEOUT_SEC || "10",
    connectTimeout: process.env.DB_CONNECT_TIMEOUT_SEC || "5",
});
if (!dbUrl) {
    console.warn("⚠️ [WARN] DATABASE_URL is not configured. Database operations will be unavailable until DATABASE_URL is provided.");
}
// Un-proxied base PrismaClient (retained for explicit system/admin access or rollback)
exports.rawPrisma = global.__rawPrisma ||
    new client_1.PrismaClient(dbUrl
        ? {
            datasources: {
                db: {
                    url: dbUrl,
                },
            },
        }
        : undefined);
// Dynamic Prisma Proxy Facade exported as the default application-wide 'prisma' client instance
exports.prisma = (global.__prismaProxy || prisma_proxy_facade_1.prismaProxy);
// Retain Prisma singleton across lambda / hot-reloads
global.__rawPrisma = exports.rawPrisma;
global.__prismaProxy = exports.prisma;
