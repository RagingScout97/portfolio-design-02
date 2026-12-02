import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Db } from "./db.ts";

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 } as const;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), hash.toString("base64")].join("$");
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algo, n, r, p, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !n || !r || !p || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = scryptSync(password, Buffer.from(salt, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(actual, expected);
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export const MIN_PASSWORD_LENGTH = 12;

export type Admin = { id: number; username: string };

export class AuthStore {
  private readonly db: Db;
  // Precomputed so unknown usernames take as long as wrong passwords.
  private readonly dummyHash = hashPassword(randomBytes(16).toString("hex"));

  constructor(db: Db) {
    this.db = db;
  }

  hasAdmin(): boolean {
    return (this.db.prepare("SELECT COUNT(*) AS n FROM admins").get() as { n: number }).n > 0;
  }

  /** Creates the first admin if none exists. Returns true if one was created. */
  ensureAdmin(username: string, password: string | undefined): boolean {
    if (this.hasAdmin() || !password) return false;
    this.setPassword(username, password);
    return true;
  }

  /** Creates the admin or replaces its password, and signs out all of its sessions. */
  setPassword(username: string, password: string): void {
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    const hash = hashPassword(password);
    this.db
      .prepare(
        `INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)
         ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash`,
      )
      .run(username, hash, new Date().toISOString());
    this.db
      .prepare("DELETE FROM sessions WHERE admin_id = (SELECT id FROM admins WHERE username = ?)")
      .run(username);
  }

  verify(username: string, password: string): Admin | null {
    const row = this.db.prepare("SELECT id, username, password_hash FROM admins WHERE username = ?").get(username) as
      | { id: number; username: string; password_hash: string }
      | undefined;
    const ok = verifyPassword(password, row?.password_hash ?? this.dummyHash);
    return row && ok ? { id: row.id, username: row.username } : null;
  }

  createSession(adminId: number, ttlHours: number): { token: string; expiresAt: Date } {
    const token = randomBytes(32).toString("base64url");
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlHours * 3_600_000);
    this.db
      .prepare("INSERT INTO sessions (token_hash, admin_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .run(sha256(token), adminId, now.toISOString(), expiresAt.toISOString());
    return { token, expiresAt };
  }

  getSession(token: string): Admin | null {
    const row = this.db
      .prepare(
        `SELECT a.id, a.username FROM sessions s JOIN admins a ON a.id = s.admin_id
         WHERE s.token_hash = ? AND s.expires_at > ?`,
      )
      .get(sha256(token), new Date().toISOString()) as Admin | undefined;
    return row ? { id: row.id, username: row.username } : null;
  }

  deleteSession(token: string): void {
    this.db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
  }

  purgeExpired(): void {
    this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(new Date().toISOString());
  }
}

/** Fixed-window limiter for failed logins, keyed by client IP. In-memory is fine for one process. */
export class LoginLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  private readonly max: number;
  private readonly windowMs: number;

  constructor(max = 5, windowMs = 15 * 60_000) {
    this.max = max;
    this.windowMs = windowMs;
  }

  blocked(key: string): boolean {
    const entry = this.hits.get(key);
    if (!entry) return false;
    if (Date.now() >= entry.resetAt) {
      this.hits.delete(key);
      return false;
    }
    return entry.count >= this.max;
  }

  fail(key: string): void {
    const now = Date.now();
    const entry = this.hits.get(key);
    if (!entry || now >= entry.resetAt) this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
    else entry.count++;
  }

  reset(key: string): void {
    this.hits.delete(key);
  }
}
