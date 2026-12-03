"use client";

import { useState, type FormEvent } from "react";

import { fetchManifest, MANIFEST_FILE, type Manifest, type ManifestResult } from "@/features/admin/manifest";
import type { Project } from "@/types/projects";

/**
 * Projects editor helper: lists a user's public GitHub repos and appends the chosen ones
 * as project entries (into the draft — nothing is published until "Save & publish").
 * A repo's `portfolio.json` (see manifest.ts) wins over its GitHub metadata.
 * Talks to GitHub straight from the browser: one API call per load (60/hour unsigned),
 * manifests come from raw.githubusercontent.com (not rate limited).
 */

const DEFAULT_USER = "RagingScout97";

type Repo = {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  topics?: string[];
  fork: boolean;
  created_at: string;
  pushed_at: string;
};

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[-_]+|-+$/g, "")
    .slice(0, 76) || "project";

const title = (repoName: string) => repoName.replace(/[-_]+/g, " ").trim();
const isHttp = (url: string | null | undefined): url is string => !!url && /^https?:\/\//i.test(url);
const sameUrl = (a?: string, b?: string) => !!a && !!b && a.replace(/\/$/, "").toLowerCase() === b.replace(/\/$/, "").toLowerCase();

/** Project fields from GitHub, overridden by the repo's manifest where it sets them. */
function fieldsFor(repo: Repo, manifest?: Manifest) {
  const tech = manifest?.tech ?? [...new Set([repo.language, ...(repo.topics ?? [])].filter((t): t is string => !!t))];
  const demo = manifest?.demo ?? (isHttp(repo.homepage) ? repo.homepage : undefined);
  return {
    name: manifest?.name ?? title(repo.name),
    year: manifest?.year ?? repo.created_at.slice(0, 4),
    statement: manifest?.statement ?? repo.description ?? "",
    tech,
    href: repo.html_url,
    ...(demo ? { demo } : {}),
    source: "github" as const,
  };
}

type Props = {
  /** Current draft of the projects section. */
  value: unknown;
  onChange: (next: Project[]) => void;
};

export function GithubImport({ value, onChange }: Props) {
  const current = Array.isArray(value) ? (value as Project[]) : [];
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState(DEFAULT_USER);
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [manifests, setManifests] = useState<Map<number, ManifestResult>>(new Map());
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [showForks, setShowForks] = useState(false);
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();
  const [busy, setBusy] = useState(false);

  const imported = (repo: Repo) => current.some((p) => sameUrl(p.href, repo.html_url));
  const manifestOf = (repo: Repo) => {
    const m = manifests.get(repo.id);
    return m?.state === "ok" ? m.data : undefined;
  };

  const load = async (e?: FormEvent) => {
    e?.preventDefault();
    const name = user.trim();
    if (!name) return;
    setBusy(true);
    setError(undefined);
    setInfo(undefined);
    try {
      const res = await fetch(
        `https://api.github.com/users/${encodeURIComponent(name)}/repos?per_page=100&sort=pushed`,
        { headers: { accept: "application/vnd.github+json" } },
      );
      if (res.status === 404) throw new Error(`GitHub user "${name}" not found.`);
      if (res.status === 403 || res.status === 429)
        throw new Error("GitHub rate limit reached (60/hour without sign-in). Try again later.");
      if (!res.ok) throw new Error(`GitHub responded ${res.status}.`);
      const list = (await res.json()) as Repo[];
      setRepos(list);
      setPicked(new Set());
      const results = await Promise.all(list.map(async (r) => [r.id, await fetchManifest(r.full_name)] as const));
      setManifests(new Map(results));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const importPicked = () => {
    if (!repos) return;
    const taken = new Set(current.map((p) => p.id));
    const added = repos
      .filter((r) => picked.has(r.id))
      .map((repo, i): Project => {
        let id = slug(repo.name);
        for (let n = 2; taken.has(id); n++) id = `${slug(repo.name)}-${n}`;
        taken.add(id);
        return { id, index: String(current.length + i + 1).padStart(2, "0"), ...fieldsFor(repo, manifestOf(repo)) };
      });
    onChange([...current, ...added]);
    setPicked(new Set());
    setInfo(`Added ${added.length}. Review below, then Save & publish.`);
  };

  /** Refresh projects already imported from GitHub (keeps their id, order and index). */
  const syncImported = () => {
    if (!repos) return;
    let changed = 0;
    const next = current.map((p) => {
      const repo = repos.find((r) => sameUrl(p.href, r.html_url));
      if (!repo) return p;
      const m = manifestOf(repo);
      // Without a manifest, only fill what is still blank — don't overwrite hand edits.
      const fresh = fieldsFor(repo, m);
      const merged: Project = m
        ? { ...p, ...fresh }
        : {
            ...p,
            statement: p.statement || fresh.statement,
            tech: p.tech.length ? p.tech : fresh.tech,
            demo: p.demo ?? fresh.demo,
            source: "github",
          };
      if (merged.demo === undefined) delete merged.demo;
      if (JSON.stringify(merged) !== JSON.stringify(p)) changed++;
      return merged;
    });
    onChange(next);
    setInfo(changed ? `Updated ${changed} project(s). Review, then Save & publish.` : "Everything is already up to date.");
  };

  const visible = (repos ?? []).filter((r) => (showForks || !r.fork) && manifestOf(r)?.show !== false);
  const syncable = repos ? current.filter((p) => repos.some((r) => sameUrl(p.href, r.html_url))).length : 0;

  if (!open) {
    return (
      <div className="adm-gh adm-gh--closed">
        <button
          type="button"
          className="adm-btn"
          onClick={() => {
            setOpen(true);
            if (!repos) void load();
          }}
        >
          Import from GitHub
        </button>
        <span className="adm-muted">
          Reads each repo&apos;s <code>{MANIFEST_FILE}</code> when it has one. Non-GitHub project? Use “Add” at the
          bottom of the list (source: manual).
        </span>
      </div>
    );
  }

  return (
    <div className="adm-gh" role="region" aria-label="Import from GitHub">
      <form className="adm-gh__bar" onSubmit={load}>
        <label className="adm-field__label" htmlFor="adm-gh-user">
          GitHub user
        </label>
        <input
          id="adm-gh-user"
          className="adm-input"
          value={user}
          onChange={(e) => setUser(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        <button type="submit" className="adm-btn" disabled={busy}>
          {busy ? "Loading…" : "Reload"}
        </button>
        <label className="adm-gh__forks">
          <input type="checkbox" className="adm-check" checked={showForks} onChange={(e) => setShowForks(e.target.checked)} />
          show forks
        </label>
        <span className="adm-topbar__spacer" />
        <button type="button" className="adm-btn" onClick={() => setOpen(false)}>
          Close
        </button>
      </form>

      {error && (
        <p className="adm-notice adm-notice--error" role="alert">
          {error}
        </p>
      )}

      {repos && (
        <>
          <ul className="adm-gh__list">
            {visible.map((repo) => {
              const already = imported(repo);
              const m = manifests.get(repo.id);
              const meta = manifestOf(repo);
              return (
                <li key={repo.id}>
                  <label className={already ? "adm-gh__repo is-imported" : "adm-gh__repo"}>
                    <input
                      type="checkbox"
                      className="adm-check"
                      disabled={already}
                      checked={picked.has(repo.id)}
                      onChange={() => toggle(repo.id)}
                    />
                    <span className="adm-gh__name">
                      {meta?.name ?? repo.name}
                      {m?.state === "ok" && <span className="adm-pill adm-pill--ok">{MANIFEST_FILE}</span>}
                      {m?.state === "invalid" && <span className="adm-pill adm-pill--error">{MANIFEST_FILE} invalid</span>}
                      {repo.fork && <span className="adm-pill">fork</span>}
                      {already && <span className="adm-pill">added</span>}
                    </span>
                    <span className="adm-muted">
                      {[repo.language, repo.pushed_at.slice(0, 10)].filter(Boolean).join(" · ")}
                    </span>
                    {(meta?.statement ?? repo.description) && (
                      <span className="adm-gh__desc adm-muted">{meta?.statement ?? repo.description}</span>
                    )}
                    {m?.state === "invalid" && <span className="adm-gh__desc adm-field__error">{m.error}</span>}
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="adm-gh__bar">
            <button type="button" className="adm-btn adm-btn--primary" disabled={picked.size === 0} onClick={importPicked}>
              Add {picked.size || ""} to projects
            </button>
            <button type="button" className="adm-btn" disabled={syncable === 0} onClick={syncImported}>
              Sync {syncable || ""} imported
            </button>
            <span className="adm-muted">
              {info ?? "Changes go into the draft below; nothing is live until Save & publish."}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
