"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { api, ApiError, type SectionSummary } from "@/features/admin/api";
import { SECTION_KEYS, SECTION_LABELS, type SectionKey } from "@/features/admin/schema";
import { SectionEditor } from "@/features/admin/SectionEditor";

type Auth = { state: "checking" } | { state: "out"; error?: string } | { state: "in"; username: string };

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ragingscout97.in";

function sectionFromHash(): SectionKey {
  const hash = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  return (SECTION_KEYS as string[]).includes(hash) ? (hash as SectionKey) : "profile";
}

export function AdminApp() {
  const [auth, setAuth] = useState<Auth>({ state: "checking" });

  useEffect(() => {
    api
      .me()
      .then((me) => setAuth({ state: "in", username: me.username }))
      .catch((err: unknown) =>
        setAuth({
          state: "out",
          error: err instanceof ApiError && err.status !== 401 ? err.message : undefined,
        }),
      );
  }, []);

  if (auth.state === "checking") {
    return (
      <main className="adm-center">
        <p className="adm-muted">Connecting to content server…</p>
      </main>
    );
  }
  if (auth.state === "out") {
    return <Login initialError={auth.error} onLogin={(username) => setAuth({ state: "in", username })} />;
  }
  return <Workspace username={auth.username} onSignedOut={() => setAuth({ state: "out" })} />;
}

function Login({ initialError, onLogin }: { initialError?: string; onLogin: (username: string) => void }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const res = await api.login(username, password);
      onLogin(res.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="adm-center">
      <form className="adm-login" onSubmit={submit}>
        <p className="adm-brand">R97 // CONTROL</p>
        <h1 className="adm-login__title">Sign in</h1>
        <label className="adm-field__label" htmlFor="adm-user">
          Username
        </label>
        <input
          id="adm-user"
          className="adm-input"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <label className="adm-field__label" htmlFor="adm-pass">
          Password
        </label>
        <input
          id="adm-pass"
          className="adm-input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && (
          <p className="adm-notice adm-notice--error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="adm-btn adm-btn--primary" disabled={busy || !password}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}

function Workspace({ username, onSignedOut }: { username: string; onSignedOut: () => void }) {
  const [section, setSection] = useState<SectionKey>(sectionFromHash);
  const [summaries, setSummaries] = useState<SectionSummary[]>([]);
  const [dirty, setDirty] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  const refresh = useCallback(() => {
    api
      .sections()
      .then((r) => setSummaries(r.sections))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) onSignedOut();
      });
  }, [onSignedOut]);

  useEffect(refresh, [refresh]);

  useEffect(() => {
    const onHash = () => setSection(sectionFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const choose = (key: SectionKey) => {
    if (key === section) return setNavOpen(false);
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    window.history.replaceState(null, "", `#${key}`);
    setSection(key);
    setNavOpen(false);
  };

  const signOut = async () => {
    if (dirty && !window.confirm("Discard unsaved changes and sign out?")) return;
    await api.logout().catch(() => undefined);
    onSignedOut();
  };

  const versionOf = (key: SectionKey) => summaries.find((s) => s.section === key)?.version;

  return (
    <div className="adm-shell">
      <header className="adm-topbar">
        <button
          type="button"
          className="adm-btn adm-topbar__menu"
          aria-expanded={navOpen}
          aria-controls="adm-nav"
          onClick={() => setNavOpen((v) => !v)}
        >
          Sections
        </button>
        <span className="adm-brand">R97 // CONTROL</span>
        <span className="adm-topbar__spacer" />
        <a className="adm-link" href={SITE_URL} target="_blank" rel="noreferrer">
          View site ↗
        </a>
        <span className="adm-muted">{username}</span>
        <button type="button" className="adm-btn" onClick={signOut}>
          Sign out
        </button>
      </header>

      <nav id="adm-nav" className={navOpen ? "adm-nav is-open" : "adm-nav"} aria-label="Content sections">
        <ol>
          {SECTION_KEYS.map((key) => (
            <li key={key}>
              <button
                type="button"
                className="adm-nav__item"
                aria-current={key === section ? "page" : undefined}
                onClick={() => choose(key)}
              >
                <span>{SECTION_LABELS[key].label}</span>
                <span className="adm-muted">v{versionOf(key) ?? "–"}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <main className="adm-main">
        <SectionEditor
          key={section}
          section={section}
          onSaved={refresh}
          onDirtyChange={setDirty}
          onUnauthorized={onSignedOut}
        />
      </main>
    </div>
  );
}
