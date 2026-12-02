/**
 * Usage: npm run set-password -- <username>
 * Reads the new password from stdin (so it never lands in shell history), e.g.
 *   read -rs P && printf %s "$P" | npm run set-password -- admin
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { text } from "node:stream/consumers";
import { AuthStore } from "./auth.ts";
import { API_ROOT, loadConfig } from "./config.ts";
import { openDb } from "./db.ts";

const envFile = resolve(API_ROOT, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const [command, username] = process.argv.slice(2);
if (command !== "set-password" || !username) {
  console.error("Usage: node src/cli.ts set-password <username>   (password on stdin)");
  process.exit(2);
}

const password = (await text(process.stdin)).replace(/\r?\n$/, "");
const db = openDb(loadConfig().dbPath);
try {
  new AuthStore(db).setPassword(username, password);
  console.log(`Password set for "${username}" (existing sessions signed out).`);
} catch (err) {
  console.error(String(err instanceof Error ? err.message : err));
  process.exitCode = 1;
} finally {
  db.close();
}
