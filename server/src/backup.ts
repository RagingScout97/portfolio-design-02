import { execFile } from "node:child_process";
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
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

type ContentRow = { section: string; data: string };
type VersionRow = { section: string; version: number; data: string; created_at: string; author: string; note: string | null };

/**
 * Plain-JSON export of the content (no admins/sessions), for off-device backups:
 * - content.json: current sections, same shape as seed/content.json (drop it in seed/ to restore)
 * - history.json: every saved version of every section
 */
export function exportJson(db: Db, dir: string): void {
  mkdirSync(dir, { recursive: true });
  const content: Record<string, unknown> = {};
  for (const r of db.prepare("SELECT section, data FROM content ORDER BY section").all() as ContentRow[]) {
    content[r.section] = JSON.parse(r.data);
  }
  const history = (
    db
      .prepare("SELECT section, version, data, created_at, author, note FROM content_versions ORDER BY section, version")
      .all() as VersionRow[]
  ).map((r) => ({
    section: r.section,
    version: r.version,
    createdAt: r.created_at,
    author: r.author,
    note: r.note,
    data: JSON.parse(r.data),
  }));
  writeAtomic(join(dir, "content.json"), content);
  writeAtomic(join(dir, "history.json"), history);
}

function writeAtomic(file: string, value: unknown): void {
  writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

/** Backs up (db copy + JSON export, then the optional hook) shortly after start, then every 24 h. */
export function scheduleBackups(db: Db, dataDir: string, hook?: string): void {
  const run = () => {
    try {
      console.log(`[backup] wrote ${backupDb(db, join(dataDir, "backups"))}`);
      exportJson(db, join(dataDir, "export"));
    } catch (err) {
      console.error(`[backup] failed: ${String(err)}`);
      return;
    }
    if (!hook) return;
    execFile(hook, [join(dataDir, "export")], { timeout: 120_000 }, (err, stdout, stderr) => {
      const out = `${stdout}${stderr}`.trim();
      if (err) console.error(`[backup] hook failed: ${String(err.message)}${out ? `\n${out}` : ""}`);
      else console.log(`[backup] hook ok${out ? `: ${out}` : ""}`);
    });
  };
  setTimeout(run, 60_000).unref();
  setInterval(run, 24 * 3_600_000).unref();
}
