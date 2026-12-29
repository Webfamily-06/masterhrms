import { z } from "zod";

const booleanString = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((v) => {
    if (typeof v === "boolean") return v;
    if (typeof v === "string") return v.trim().toLowerCase() === "true" || v.trim() === "1";
    return false;
  });

const positiveInt = (fallback: number, min = 1, max = 100000) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === null || String(v).trim() === "") return fallback;
      const n = Number(v);
      return Number.isFinite(n) ? Math.trunc(n) : NaN;
    })
    .refine((n) => Number.isFinite(n) && n >= min && n <= max, {
      message: `Must be an integer between ${min} and ${max}`,
    });

export const ServerEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: positiveInt(4000, 1, 65535),
    HOST: z.string().trim().min(1).default("0.0.0.0"),
    DATABASE_URL: z.string().trim().optional(),
    DIRECT_URL: z.string().trim().optional(),
    JWT_SECRET: z.string().trim().optional(),
    JWT_EXPIRES_IN: z.string().trim().min(1).default("1h"),
    EMAIL_CRYPTO_SECRET: z.string().trim().optional(),
    REDIS_URL: z.string().trim().optional(),
    CORS_ORIGIN: z.string().trim().optional(),
    BASE_DOMAIN: z.string().trim().optional(),
    DB_POOL_MAX: positiveInt(15, 1, 100),
    DB_POOL_TIMEOUT_SEC: positiveInt(10, 1, 120),
    DB_CONNECT_TIMEOUT_SEC: positiveInt(5, 1, 60),
    SHUTDOWN_TIMEOUT_MS: positiveInt(30000, 1000, 120000),
    METRICS_TOKEN: z.string().trim().optional(),
    SENTRY_DSN: z.string().trim().optional(),
    OTEL_EXPORTER_OTLP_ENDPOINT: z.string().trim().optional(),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    EXTERNAL_PROVIDERS_MOCK: booleanString,
    ENABLE_BACKGROUND_WORKERS: z.string().trim().optional(),
    LOCAL_ENABLED_WORKERS: z.string().trim().optional(),
    ALLOW_LOCAL_EXTERNAL_DISPATCH: booleanString,
    VERCEL: z.string().optional(),
    AWS_LAMBDA_FUNCTION_NAME: z.string().optional(),
    LAMBDA_TASK_ROOT: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    const isProd = env.NODE_ENV === "production";
    const isTest = env.NODE_ENV === "test";

    if (env.DATABASE_URL && !/^postgres(ql)?:\/\//i.test(env.DATABASE_URL)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["DATABASE_URL"],
        message: "DATABASE_URL must be a valid postgres:// or postgresql:// URI",
      });
    }

    if (env.REDIS_URL && !/^rediss?:\/\//i.test(env.REDIS_URL)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["REDIS_URL"],
        message: "REDIS_URL must be a valid redis:// or rediss:// URI",
      });
    }

    if (env.SENTRY_DSN && !/^https?:\/\//i.test(env.SENTRY_DSN)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SENTRY_DSN"],
        message: "SENTRY_DSN must be a valid http(s) URL",
      });
    }

    if (isProd) {
      if (!env.DATABASE_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DATABASE_URL"],
          message: "DATABASE_URL is required in production",
        });
      }
      if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_SECRET"],
          message: "JWT_SECRET must be at least 32 characters in production",
        });
      }
      if (env.EXTERNAL_PROVIDERS_MOCK) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["EXTERNAL_PROVIDERS_MOCK"],
          message: "EXTERNAL_PROVIDERS_MOCK=true is strictly prohibited in production",
        });
      }
    }

    if (!isTest && !isProd && !env.DATABASE_URL) {
      // Allow booting dev tools/tests cleanly while reporting warning via validateServerEnv()
    }
  });

export type ValidatedServerEnv = z.infer<typeof ServerEnvSchema>;

export interface EnvValidationResult {
  valid: boolean;
  env?: ValidatedServerEnv;
  errors: string[];
  warnings: string[];
}

export function validateServerEnv(rawEnv: NodeJS.ProcessEnv = process.env): EnvValidationResult {
  const parsed = ServerEnvSchema.safeParse(rawEnv);
  const warnings: string[] = [];

  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.errors.map((e) => `${e.path.join(".") || "ENV"}: ${e.message}`),
      warnings,
    };
  }

  const env = parsed.data;
  const isServerless = Boolean(env.VERCEL || env.AWS_LAMBDA_FUNCTION_NAME || env.LAMBDA_TASK_ROOT);

  if (env.NODE_ENV === "production" && isServerless && env.DATABASE_URL?.includes(":5432")) {
    warnings.push("Serverless production DATABASE_URL targets direct port :5432 instead of PgBouncer pooler :6543.");
  }
  if (env.NODE_ENV === "production" && !env.REDIS_URL) {
    warnings.push("REDIS_URL is unset; rate limits and caches are running in bounded single-instance memory mode.");
  }

  return {
    valid: true,
    env,
    errors: [],
    warnings,
  };
}
