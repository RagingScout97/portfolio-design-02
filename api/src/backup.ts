import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "./db.ts";

/** Writes a consistent copy of the database (VACUUM INTO) and keeps the newest `keep` copies. */
export function backupDb(db: Db, dir: string, keep = 14): string {
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = join(dir, `portfolio-${stamp}.db`);
  db.prepare("VACUUM INTO ?").run(file);

  const old = readdirSync(dir)
    .filter((f) => /^portfolio-.*\.db$/.test(f))
    .sort()
    .slice(0, -keep);
  for (const f of old) rmSync(join(dir, f));
  return file;
}

/** Backs up shortly after start, then every 24 h. */
export function scheduleBackups(db: Db, dir: string): void {
  const run = () => {
    try {
      console.log(`[backup] wrote ${backupDb(db, dir)}`);
    } catch (err) {
      console.error(`[backup] failed: ${String(err)}`);
    }
  };
  setTimeout(run, 60_000).unref();
  setInterval(run, 24 * 3_600_000).unref();
}
