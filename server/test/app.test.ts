import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, it } from "node:test";
import { createApp, SESSION_COOKIE } from "../src/app.ts";
import { AuthStore, LoginLimiter } from "../src/auth.ts";
import { ContentStore } from "../src/content.ts";
import { openDb } from "../src/db.ts";
import type { SectionKey } from "../src/schemas.ts";

// Tests read loosely-typed JSON bodies.
declare global {
  interface Response {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    json(): Promise<any>;
  }
}

const ADMIN_ORIGIN = "https://admin.example.test";
const PASSWORD = "correct-horse-battery";
const seed = JSON.parse(readFileSync(resolve(import.meta.dirname, "../seed/content.json"), "utf8"));

function setup() {
  const db = openDb(":memory:");
  const content = new ContentStore(db);
  const auth = new AuthStore(db);
  content.seed(seed);
  auth.ensureAdmin("admin", PASSWORD);
  const notified: SectionKey[][] = [];
  const app = createApp({
    config: { corsOrigins: [ADMIN_ORIGIN], isProd: false, sessionTtlHours: 1 },
    content,
    auth,
    notify: (s) => notified.push(s),
    limiter: new LoginLimiter(3, 60_000),
  });
  return { app, content, notified };
}

type Ctx = ReturnType<typeof setup>;

const json = (body: unknown, extra: Record<string, string> = {}) => ({
  headers: { "content-type": "application/json", origin: ADMIN_ORIGIN, ...extra },
  body: JSON.stringify(body),
});

async function login(app: Ctx["app"], password = PASSWORD) {
  const res = await app.request("/api/auth/login", { method: "POST", ...json({ username: "admin", password }) });
  const cookie = res.headers.get("set-cookie")?.split(";")[0] ?? "";
  return { res, cookie };
}

describe("public content", () => {
  let ctx: Ctx;
  beforeEach(() => (ctx = setup()));

  it("serves health", async () => {
    const res = await ctx.app.request("/api/health");
    assert.equal(res.status, 200);
    assert.equal((await res.json()).ok, true);
  });

  it("serves all seeded sections unchanged", async () => {
    const body = await (await ctx.app.request("/api/content")).json();
    assert.deepEqual(body.sections, seed);
  });

  it("404s an unknown section", async () => {
    assert.equal((await ctx.app.request("/api/content/nope")).status, 404);
  });
});

describe("auth", () => {
  let ctx: Ctx;
  beforeEach(() => (ctx = setup()));

  it("rejects admin routes without a session", async () => {
    assert.equal((await ctx.app.request("/api/admin/sections")).status, 401);
  });

  it("logs in with an httpOnly cookie and logs out", async () => {
    const { res, cookie } = await login(ctx.app);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("set-cookie") ?? "", /HttpOnly/i);
    const me = await ctx.app.request("/api/auth/me", { headers: { cookie } });
    assert.equal((await me.json()).username, "admin");

    await ctx.app.request("/api/auth/logout", { method: "POST", headers: { cookie, origin: ADMIN_ORIGIN } });
    assert.equal((await ctx.app.request("/api/auth/me", { headers: { cookie } })).status, 401);
  });

  it("rejects a wrong password and rate-limits repeated failures", async () => {
    for (let i = 0; i < 3; i++) assert.equal((await login(ctx.app, "wrong-password!!")).res.status, 401);
    assert.equal((await login(ctx.app)).res.status, 429);
  });

  it("only sends CORS headers to allowed origins", async () => {
    const ok = await ctx.app.request("/api/content", { headers: { origin: ADMIN_ORIGIN } });
    assert.equal(ok.headers.get("access-control-allow-origin"), ADMIN_ORIGIN);
    const bad = await ctx.app.request("/api/content", { headers: { origin: "https://evil.test" } });
    assert.equal(bad.headers.get("access-control-allow-origin"), null);
  });

  it("blocks cross-site form posts", async () => {
    const res = await ctx.app.request("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://evil.test" },
      body: "username=admin&password=x",
    });
    assert.equal(res.status, 403);
  });
});

describe("admin editing", () => {
  let ctx: Ctx;
  let cookie: string;
  beforeEach(async () => {
    ctx = setup();
    cookie = (await login(ctx.app)).cookie;
  });

  const put = (section: string, body: unknown) =>
    ctx.app.request(`/api/admin/content/${section}`, { method: "PUT", ...json(body, { cookie }) });

  it("saves a section, bumps the version, notifies the site and shows it publicly", async () => {
    const social = [{ id: "github", label: "GitHub", href: "https://github.com/example" }];
    const res = await put("social", { data: social, expectedVersion: 1 });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).version, 2);
    assert.deepEqual(ctx.notified, [["social"]]);
    const pub = await (await ctx.app.request("/api/content/social")).json();
    assert.deepEqual(pub.data, social);
  });

  it("rejects invalid data with field-level issues", async () => {
    const res = await put("social", { data: [{ id: "x", label: "X", href: "javascript:alert(1)" }] });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.issues[0].path, "0.href");
  });

  it("rejects unknown fields", async () => {
    const res = await put("skills", { data: [{ id: "a", label: "A", items: [], extra: true }] });
    assert.equal(res.status, 400);
  });

  it("rejects stale saves with 409", async () => {
    const res = await put("skills", { data: [], expectedVersion: 0 });
    assert.equal(res.status, 409);
    assert.equal((await res.json()).currentVersion, 1);
  });

  it("lists history and restores an old version as a new version", async () => {
    await put("skills", { data: [{ id: "a", label: "A", items: ["x"] }] });
    const { versions } = await (
      await ctx.app.request("/api/admin/content/skills/versions", { headers: { cookie } })
    ).json();
    assert.deepEqual(
      versions.map((v: { version: number }) => v.version),
      [2, 1],
    );
    const first = versions[1];
    const res = await ctx.app.request(`/api/admin/content/skills/versions/${first.id}/restore`, {
      method: "POST",
      headers: { cookie, origin: ADMIN_ORIGIN },
    });
    assert.equal((await res.json()).version, 3);
    assert.deepEqual(ctx.content.get("skills")?.data, seed.skills);
  });
});

describe("backups", () => {
  it("writes a readable copy and keeps only the newest N", async () => {
    const { mkdtempSync, readdirSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { backupDb } = await import("../src/backup.ts");
    const dir = mkdtempSync(join(tmpdir(), "rs-backup-"));
    const db = openDb(join(dir, "live.db"));
    new ContentStore(db).seed(seed);
    for (let i = 0; i < 3; i++) {
      backupDb(db, join(dir, "b"), 2);
      await new Promise((r) => setTimeout(r, 5));
    }
    const files = readdirSync(join(dir, "b"));
    assert.equal(files.length, 2);
    const copy = new ContentStore(openDb(join(dir, "b", files[1]!)));
    assert.deepEqual(copy.getAll().sections, seed);
  });
  it("exports content and history as restorable JSON", async () => {
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { exportJson } = await import("../src/backup.ts");
    const dir = mkdtempSync(join(tmpdir(), "rs-export-"));
    const db = openDb(":memory:");
    const store = new ContentStore(db);
    store.seed(seed);
    store.save("skills", seed.skills, "admin", { note: "edit" });
    exportJson(db, dir);
    const content = JSON.parse(readFileSync(join(dir, "content.json"), "utf8"));
    assert.deepEqual(content, seed);
    const fresh = new ContentStore(openDb(":memory:"));
    fresh.seed(content);
    assert.deepEqual(fresh.getAll().sections, seed);
    const history = JSON.parse(readFileSync(join(dir, "history.json"), "utf8"));
    assert.equal(history.filter((h: { section: string }) => h.section === "skills").length, 2);
    assert.ok(!readFileSync(join(dir, "history.json"), "utf8").includes("password"));
  });
});
