import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { z } from "zod";
import { LoginLimiter, type Admin, type AuthStore } from "./auth.ts";
import type { Config } from "./config.ts";
import { ConflictError, type ContentStore } from "./content.ts";
import { isSectionKey, type SectionKey } from "./schemas.ts";

export const SESSION_COOKIE = "rs_session";
export const API_VERSION = "0.1.0";

export type AppDeps = {
  config: Pick<Config, "corsOrigins" | "isProd" | "sessionTtlHours">;
  content: ContentStore;
  auth: AuthStore;
  /** Called after content changes so the public site can refresh its cache. Must not throw. */
  notify?: (sections: SectionKey[]) => void;
  limiter?: LoginLimiter;
};

type Env = { Variables: { admin: Admin } };

const loginBody = z.strictObject({ username: z.string().min(1).max(100), password: z.string().min(1).max(200) });
const saveBody = z.strictObject({ data: z.unknown(), expectedVersion: z.number().int().nonnegative().optional() });

function sectionParam(c: Context): SectionKey {
  const section = c.req.param("section") ?? "";
  if (!isSectionKey(section)) throw new HTTPException(404, { message: `Unknown section "${section}"` });
  return section;
}

function idParam(c: Context): number {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || id <= 0) throw new HTTPException(400, { message: "Invalid version id" });
  return id;
}

async function jsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new HTTPException(400, { message: "Body must be valid JSON" });
  }
}

const clientIp = (c: Context) => c.req.header("cf-connecting-ip") ?? "local";

export function createApp({ config, content, auth, notify = () => {}, limiter = new LoginLimiter() }: AppDeps) {
  const app = new Hono<Env>();

  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    if (err instanceof z.ZodError) {
      return c.json(
        { error: "Validation failed", issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
        400,
      );
    }
    if (err instanceof ConflictError) return c.json({ error: err.message, currentVersion: err.currentVersion }, 409);
    console.error(err);
    return c.json({ error: "Internal server error" }, 500);
  });
  app.notFound((c) => c.json({ error: "Not found" }, 404));

  app.use("*", secureHeaders());
  app.use(
    "/api/*",
    cors({
      origin: (origin) => (config.corsOrigins.includes(origin) ? origin : null),
      credentials: true,
      allowMethods: ["GET", "POST", "PUT", "OPTIONS"],
      allowHeaders: ["Content-Type"],
      maxAge: 600,
    }),
  );
  // Blocks cross-site form posts; JSON requests from other origins are already stopped by CORS preflight.
  app.use("/api/*", csrf({ origin: config.corsOrigins }));
  app.use("/api/*", bodyLimit({ maxSize: 512 * 1024 }));

  // ── Public ────────────────────────────────────────────────────────────────
  app.get("/api/health", (c) => c.json({ ok: true, version: API_VERSION, time: new Date().toISOString() }));

  app.get("/api/content", (c) => {
    c.header("Cache-Control", "public, max-age=30");
    return c.json(content.getAll());
  });

  app.get("/api/content/:section", (c) => {
    const state = content.get(sectionParam(c));
    if (!state) throw new HTTPException(404, { message: "Section has no content yet" });
    c.header("Cache-Control", "public, max-age=30");
    return c.json(state);
  });

  // ── Auth ──────────────────────────────────────────────────────────────────
  app.post("/api/auth/login", async (c) => {
    const ip = clientIp(c);
    if (limiter.blocked(ip)) throw new HTTPException(429, { message: "Too many failed logins; try again later" });
    const { username, password } = loginBody.parse(await jsonBody(c));
    const admin = auth.verify(username, password);
    if (!admin) {
      limiter.fail(ip);
      throw new HTTPException(401, { message: "Invalid username or password" });
    }
    limiter.reset(ip);
    const { token, expiresAt } = auth.createSession(admin.id, config.sessionTtlHours);
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      secure: config.isProd,
      sameSite: "Lax",
      path: "/",
      expires: expiresAt,
    });
    return c.json({ username: admin.username, expiresAt: expiresAt.toISOString() });
  });

  app.post("/api/auth/logout", (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) auth.deleteSession(token);
    deleteCookie(c, SESSION_COOKIE, { path: "/", secure: config.isProd });
    return c.json({ ok: true });
  });

  app.get("/api/auth/me", (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    const admin = token ? auth.getSession(token) : null;
    if (!admin) throw new HTTPException(401, { message: "Not signed in" });
    return c.json({ username: admin.username });
  });

  // ── Admin (session required) ──────────────────────────────────────────────
  app.use("/api/admin/*", async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);
    const admin = token ? auth.getSession(token) : null;
    if (!admin) throw new HTTPException(401, { message: "Not signed in" });
    c.set("admin", admin);
    c.header("Cache-Control", "no-store");
    await next();
  });

  app.get("/api/admin/sections", (c) => c.json({ sections: content.listSections() }));

  app.get("/api/admin/content/:section", (c) => {
    const section = sectionParam(c);
    return c.json(content.get(section) ?? { data: null, version: 0, updatedAt: null });
  });

  app.put("/api/admin/content/:section", async (c) => {
    const section = sectionParam(c);
    const { data, expectedVersion } = saveBody.parse(await jsonBody(c));
    const saved = content.save(section, data, c.get("admin").username, { expectedVersion });
    notify([section]);
    return c.json(saved);
  });

  app.get("/api/admin/content/:section/versions", (c) =>
    c.json({ versions: content.listVersions(sectionParam(c)) }),
  );

  app.get("/api/admin/content/:section/versions/:id", (c) => {
    const version = content.getVersion(sectionParam(c), idParam(c));
    if (!version) throw new HTTPException(404, { message: "Version not found" });
    return c.json(version);
  });

  app.post("/api/admin/content/:section/versions/:id/restore", (c) => {
    const section = sectionParam(c);
    const restored = content.restore(section, idParam(c), c.get("admin").username);
    if (!restored) throw new HTTPException(404, { message: "Version not found" });
    notify([section]);
    return c.json(restored);
  });

  return app;
}
