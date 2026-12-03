import { resolve } from "node:path";

export type Config = {
  host: string;
  port: number;
  dbPath: string;
  isProd: boolean;
  corsOrigins: string[];
  adminUsername: string;
  /** Only used to create the first admin when none exists. */
  adminPassword: string | undefined;
  sessionTtlHours: number;
  revalidateUrl: string | undefined;
  revalidateSecret: string | undefined;
  /** Executable run after each nightly backup with the JSON export dir as its argument (e.g. off-site push). */
  backupHook: string | undefined;
};

const API_ROOT = resolve(import.meta.dirname, "..");

function int(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${name} must be a positive integer`);
  return n;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    host: env.HOST || "127.0.0.1",
    port: int(env.PORT, 8082, "PORT"),
    dbPath: resolve(API_ROOT, env.DB_PATH || "./data/portfolio.db"),
    isProd: env.NODE_ENV === "production",
    corsOrigins: (env.CORS_ORIGINS || "http://localhost:3000")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    adminUsername: env.ADMIN_USERNAME || "admin",
    adminPassword: env.ADMIN_PASSWORD || undefined,
    sessionTtlHours: int(env.SESSION_TTL_HOURS, 168, "SESSION_TTL_HOURS"),
    revalidateUrl: env.SITE_REVALIDATE_URL || undefined,
    revalidateSecret: env.REVALIDATE_SECRET || undefined,
    backupHook: env.BACKUP_HOOK || undefined,
  };
}

export { API_ROOT };
