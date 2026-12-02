import { transaction, type Db } from "./db.ts";
import { SECTION_KEYS, sectionSchemas, type SectionKey } from "./schemas.ts";

export class ConflictError extends Error {
  readonly currentVersion: number;
  constructor(currentVersion: number) {
    super("Section was changed by someone else; reload and try again.");
    this.currentVersion = currentVersion;
  }
}

export type SectionState = { data: unknown; version: number; updatedAt: string };
export type VersionMeta = { id: number; version: number; createdAt: string; author: string; note: string | null };

type ContentRow = { section: string; data: string; version: number; updated_at: string };
type VersionRow = { id: number; version: number; data: string; created_at: string; author: string; note: string | null };

export class ContentStore {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  isEmpty(): boolean {
    const row = this.db.prepare("SELECT COUNT(*) AS n FROM content").get() as { n: number };
    return row.n === 0;
  }

  /** Everything the public site needs, keyed by section. */
  getAll(): { sections: Partial<Record<SectionKey, unknown>>; updatedAt: string | null } {
    const rows = this.db.prepare("SELECT section, data, version, updated_at FROM content").all() as ContentRow[];
    const sections: Partial<Record<SectionKey, unknown>> = {};
    let updatedAt: string | null = null;
    for (const row of rows) {
      sections[row.section as SectionKey] = JSON.parse(row.data);
      if (!updatedAt || row.updated_at > updatedAt) updatedAt = row.updated_at;
    }
    return { sections, updatedAt };
  }

  get(section: SectionKey): SectionState | null {
    const row = this.db
      .prepare("SELECT section, data, version, updated_at FROM content WHERE section = ?")
      .get(section) as ContentRow | undefined;
    return row ? { data: JSON.parse(row.data), version: row.version, updatedAt: row.updated_at } : null;
  }

  listSections(): { section: SectionKey; version: number | null; updatedAt: string | null }[] {
    return SECTION_KEYS.map((section) => {
      const state = this.get(section);
      return { section, version: state?.version ?? null, updatedAt: state?.updatedAt ?? null };
    });
  }

  /**
   * Validates and stores a new version of a section.
   * Pass expectedVersion (the version the editor loaded) to reject stale overwrites.
   */
  save(
    section: SectionKey,
    input: unknown,
    author: string,
    opts: { expectedVersion?: number; note?: string } = {},
  ): { version: number; updatedAt: string; data: unknown } {
    const data = sectionSchemas[section].parse(input);
    const json = JSON.stringify(data);
    const now = new Date().toISOString();

    return transaction(this.db, () => {
      const current = this.db.prepare("SELECT version FROM content WHERE section = ?").get(section) as
        | { version: number }
        | undefined;
      const currentVersion = current?.version ?? 0;
      if (opts.expectedVersion !== undefined && opts.expectedVersion !== currentVersion) {
        throw new ConflictError(currentVersion);
      }
      const version = currentVersion + 1;
      this.db
        .prepare(
          `INSERT INTO content (section, data, version, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(section) DO UPDATE SET data = excluded.data, version = excluded.version, updated_at = excluded.updated_at`,
        )
        .run(section, json, version, now);
      this.db
        .prepare(
          "INSERT INTO content_versions (section, version, data, created_at, author, note) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(section, version, json, now, author, opts.note ?? null);
      return { version, updatedAt: now, data };
    });
  }

  listVersions(section: SectionKey, limit = 50): VersionMeta[] {
    const rows = this.db
      .prepare(
        "SELECT id, version, created_at, author, note FROM content_versions WHERE section = ? ORDER BY version DESC LIMIT ?",
      )
      .all(section, limit) as Omit<VersionRow, "data">[];
    return rows.map((r) => ({ id: r.id, version: r.version, createdAt: r.created_at, author: r.author, note: r.note }));
  }

  getVersion(section: SectionKey, id: number): (VersionMeta & { data: unknown }) | null {
    const r = this.db
      .prepare("SELECT id, version, data, created_at, author, note FROM content_versions WHERE section = ? AND id = ?")
      .get(section, id) as VersionRow | undefined;
    return r
      ? { id: r.id, version: r.version, createdAt: r.created_at, author: r.author, note: r.note, data: JSON.parse(r.data) }
      : null;
  }

  /** Restoring creates a new version (history is never rewritten). */
  restore(section: SectionKey, id: number, author: string): { version: number; updatedAt: string } | null {
    const old = this.getVersion(section, id);
    if (!old) return null;
    const { version, updatedAt } = this.save(section, old.data, author, { note: `restored v${old.version}` });
    return { version, updatedAt };
  }

  /** Loads initial content (only sections not yet present). Returns the sections seeded. */
  seed(content: Partial<Record<SectionKey, unknown>>): SectionKey[] {
    const seeded: SectionKey[] = [];
    for (const section of SECTION_KEYS) {
      if (content[section] === undefined || this.get(section)) continue;
      this.save(section, content[section], "seed", { note: "initial import from src/data" });
      seeded.push(section);
    }
    return seeded;
  }
}
