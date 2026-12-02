"use client";

/** Browser client for the content API (portfolio-api.ragingscout97.in). Session is an httpOnly cookie. */

const API = (process.env.NEXT_PUBLIC_CONTENT_API_URL || "https://portfolio-api.ragingscout97.in").replace(/\/$/, "");

export type Issue = { path: string; message: string };

export class ApiError extends Error {
  readonly status: number;
  readonly issues: Issue[];
  readonly currentVersion?: number;
  constructor(status: number, message: string, issues: Issue[] = [], currentVersion?: number) {
    super(message);
    this.status = status;
    this.issues = issues;
    this.currentVersion = currentVersion;
  }
}

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method: init.method ?? "GET",
      credentials: "include",
      headers: init.body === undefined ? undefined : { "content-type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the content server. Is the phone online?");
  }
  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    issues?: Issue[];
    currentVersion?: number;
  } & T;
  if (!res.ok) throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`, body.issues, body.currentVersion);
  return body;
}

export type SectionSummary = { section: string; version: number | null; updatedAt: string | null };
export type SectionState = { data: unknown; version: number; updatedAt: string | null };
export type VersionMeta = { id: number; version: number; createdAt: string; author: string; note: string | null };

export const api = {
  me: () => call<{ username: string }>("/api/auth/me"),
  login: (username: string, password: string) =>
    call<{ username: string }>("/api/auth/login", { method: "POST", body: { username, password } }),
  logout: () => call<{ ok: true }>("/api/auth/logout", { method: "POST" }),
  sections: () => call<{ sections: SectionSummary[] }>("/api/admin/sections"),
  get: (section: string) => call<SectionState>(`/api/admin/content/${section}`),
  save: (section: string, data: unknown, expectedVersion: number) =>
    call<{ version: number; updatedAt: string }>(`/api/admin/content/${section}`, {
      method: "PUT",
      body: { data, expectedVersion },
    }),
  versions: (section: string) => call<{ versions: VersionMeta[] }>(`/api/admin/content/${section}/versions`),
  version: (section: string, id: number) =>
    call<VersionMeta & { data: unknown }>(`/api/admin/content/${section}/versions/${id}`),
  restore: (section: string, id: number) =>
    call<{ version: number }>(`/api/admin/content/${section}/versions/${id}/restore`, { method: "POST" }),
};
