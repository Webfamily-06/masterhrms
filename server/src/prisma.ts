import { PrismaClient } from "@prisma/client";
import { buildPooledDatabaseUrl, ensureLocalEnvLoaded } from "./lib/db-url";
import { prismaProxy, createDynamicPrismaProxy } from "./facade/prisma-proxy.facade";

ensureLocalEnvLoaded();

export { buildPooledDatabaseUrl };

const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);
const dbUrl = buildPooledDatabaseUrl(process.env.DATABASE_URL, {
  connectionLimit: process.env.DB_POOL_MAX || (isServerless ? "5" : "15"),
  poolTimeout: process.env.DB_POOL_TIMEOUT_SEC || "10",
  connectTimeout: process.env.DB_CONNECT_TIMEOUT_SEC || "5",
});

if (!dbUrl) {
  console.warn("⚠️ [WARN] DATABASE_URL is not configured. Database operations will be unavailable until DATABASE_URL is provided.");
}

declare global {
  // eslint-disable-next-line no-var
  var __rawPrisma: any;
  // eslint-disable-next-line no-var
  var __prismaProxy: any;
}

// Un-proxied base PrismaClient (retained for explicit system/admin access or rollback)
export const rawPrisma: PrismaClient =
  global.__rawPrisma ||
  new PrismaClient(
    dbUrl
      ? {
          datasources: {
            db: {
              url: dbUrl,
            },
          },
        }
      : undefined
  );

// Dynamic Prisma Proxy Facade exported as the default application-wide 'prisma' client instance
export const prisma: PrismaClient & Record<string, any> = (global.__prismaProxy || prismaProxy) as any;

// Retain Prisma singleton across lambda / hot-reloads
global.__rawPrisma = rawPrisma;
global.__prismaProxy = prisma;

export { createDynamicPrismaProxy, prismaProxy };

