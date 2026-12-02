import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { scheduleBackups } from "./backup.ts";
import { AuthStore } from "./auth.ts";
import { API_ROOT, loadConfig } from "./config.ts";
import { ContentStore } from "./content.ts";
import { openDb } from "./db.ts";
import { createRevalidateNotifier } from "./notify.ts";

const envFile = resolve(API_ROOT, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig();
const db = openDb(config.dbPath);
const content = new ContentStore(db);
const auth = new AuthStore(db);

const seedFile = resolve(API_ROOT, "seed/content.json");
if (content.isEmpty() && existsSync(seedFile)) {
  const seeded = content.seed(JSON.parse(readFileSync(seedFile, "utf8")));
  console.log(`[seed] imported: ${seeded.join(", ")}`);
}

if (auth.ensureAdmin(config.adminUsername, config.adminPassword)) {
  console.log(`[auth] created admin "${config.adminUsername}"`);
} else if (!auth.hasAdmin()) {
  console.warn("[auth] no admin exists — set ADMIN_PASSWORD or run `npm run set-password`");
}

auth.purgeExpired();
if (config.dbPath !== ":memory:") scheduleBackups(db, resolve(dirname(config.dbPath), "backups"));
setInterval(() => auth.purgeExpired(), 3_600_000).unref();

const app = createApp({
  config,
  content,
  auth,
  notify: createRevalidateNotifier(config.revalidateUrl, config.revalidateSecret),
});

const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  console.log(`[api] listening on http://${info.address}:${info.port} (db: ${config.dbPath})`);
});

function shutdown(signal: string) {
  console.log(`[api] ${signal} — shutting down`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5_000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
