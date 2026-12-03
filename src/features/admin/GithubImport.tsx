"use client";

import { useState, type FormEvent } from "react";

import type { Project } from "@/types/projects";

/**
 * Projects editor helper: lists a user's public GitHub repos and appends the chosen ones
 * as project entries (into the draft — nothing is published until "Save & publish").
 * Talks to the public GitHub API straight from the browser (no token, 60 requests/hour).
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
  archived: boolean;
  created_at: string;
  pushed_at: string;
};

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[-_]+|-+$/g, "")
    .slice(0, 80) || "project";

const title = (repoName: string) => repoName.replace(/[-_]+/g, " ").trim();

const isHttp = (url: string | null): url is string => !!url && /^https?:\/\//i.test(url);

/** Map a repo to a project entry. Only what GitHub says — description may be empty; fill it in. */
function toProject(repo: Repo, index: number, takenIds: Set<string>): Project {
  let id = slug(repo.name);
  for (let n = 2; takenIds.has(id); n++) id = `${slug(repo.name).slice(0, 76)}-${n}`;
  takenIds.add(id);

  const tech = [repo.language, ...(repo.topics ?? [])].filter((t): t is string => !!t);
  return {
    id,
    index: String(index).padStart(2, "0"),
    name: title(repo.name),
    year: repo.created_at.slice(0, 4),
    statement: repo.description ?? "",
    tech: [...new Set(tech)],
    href: repo.html_url,
    ...(isHttp(repo.homepage) ? { demo: repo.homepage } : {}),
    source: "github",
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
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [showForks, setShowForks] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const imported = new Set(current.map((p) => p.href?.toLowerCase()).filter(Boolean));

  const load = async (e?: FormEvent) => {
    e?.preventDefault();
    const name = user.trim();
    if (!name) return;
    setBusy(true);
    setError(undefined);
    try {
      const res = await fetch(
        `https://api.github.com/users/${encodeURIComponent(name)}/repos?per_page=100&sort=pushed`,
        { headers: { accept: "application/vnd.github+json" } },
      );
      if (res.status === 404) throw new Error(`GitHub user "${name}" not found.`);
      if (res.status === 403 || res.status === 429)
        throw new Error("GitHub rate limit reached (60/hour without sign-in). Try again later.");
      if (!res.ok) throw new Error(`GitHub responded ${res.status}.`);
      setRepos((await res.json()) as Repo[]);
      setPicked(new Set());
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
    const chosen = repos.filter((r) => picked.has(r.id));
    const added = chosen.map((repo, i) => toProject(repo, current.length + i + 1, taken));
    onChange([...current, ...added]);
    setPicked(new Set());
    setOpen(false);
  };

  const visible = (repos ?? []).filter((r) => showForks || !r.fork);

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
          Non-GitHub project? Use “Add” at the bottom of the list and fill it in by hand (source: manual).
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
          {busy ? "Loading…" : "Load repos"}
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
              const already = imported.has(repo.html_url.toLowerCase());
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
                      {repo.name}
                      {repo.fork && <span className="adm-pill">fork</span>}
                      {already && <span className="adm-pill">added</span>}
                    </span>
                    <span className="adm-muted">
                      {[repo.language, repo.pushed_at.slice(0, 10)].filter(Boolean).join(" · ")}
                    </span>
                    {repo.description && <span className="adm-gh__desc adm-muted">{repo.description}</span>}
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="adm-gh__bar">
            <button type="button" className="adm-btn adm-btn--primary" disabled={picked.size === 0} onClick={importPicked}>
              Add {picked.size || ""} to projects
            </button>
            <span className="adm-muted">
              Added to the draft below — review the text (repos without a description come in blank), then Save & publish.
            </span>
          </div>
        </>
      )}
    </div>
  );
}
