"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { api, ApiError, type Issue, type VersionMeta } from "@/features/admin/api";
import { FieldEditor } from "@/features/admin/FieldEditor";
import { GithubImport } from "@/features/admin/GithubImport";
import {
  fillIds,
  jsonSchemaFor,
  prune,
  SECTION_LABELS,
  validate,
  type SectionKey,
} from "@/features/admin/schema";
import { fallbackContent } from "@/lib/content";

type Props = {
  section: SectionKey;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onUnauthorized: () => void;
};

type Notice = { tone: "ok" | "error"; text: string } | null;

const formatTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";

export function SectionEditor({ section, onSaved, onDirtyChange, onUnauthorized }: Props) {
  const schema = useMemo(() => jsonSchemaFor(section), [section]);
  const [loaded, setLoaded] = useState<{ data: unknown; version: number; updatedAt: string | null } | null>(null);
  const [draft, setDraft] = useState<unknown>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(true);
  const [mode, setMode] = useState<"form" | "json">("form");
  const [jsonText, setJsonText] = useState("");
  const [history, setHistory] = useState<VersionMeta[] | null>(null);

  const fail = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized();
      setNotice({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    },
    [onUnauthorized],
  );

  // The editor is keyed by section, so this runs once per section (and after a restore).
  const load = useCallback(
    () =>
      api.get(section).then((state) => {
        setLoaded(state);
        setDraft(state.data);
        setJsonText(JSON.stringify(state.data, null, 2));
        setIssues([]);
      }),
    [section],
  );

  useEffect(() => {
    load()
      .catch(fail)
      .finally(() => setBusy(false));
  }, [load, fail]);

  const dirty = loaded !== null && JSON.stringify(draft) !== JSON.stringify(loaded.data);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const errors = useMemo(() => new Map(issues.map((i) => [i.path, i.message])), [issues]);

  const switchMode = (next: "form" | "json") => {
    if (next === mode) return;
    if (next === "json") setJsonText(JSON.stringify(draft, null, 2));
    else {
      try {
        setDraft(JSON.parse(jsonText));
      } catch {
        return setNotice({ tone: "error", text: "JSON is not valid — fix it before switching back to the form." });
      }
    }
    setMode(next);
  };

  const save = async () => {
    if (!loaded) return;
    let value = draft;
    if (mode === "json") {
      try {
        value = JSON.parse(jsonText);
      } catch {
        return setNotice({ tone: "error", text: "JSON is not valid." });
      }
    }
    const cleaned = fillIds(prune(value, schema), schema);
    const check = validate(section, cleaned);
    if (!check.ok) {
      setIssues(check.issues);
      return setNotice({ tone: "error", text: `${check.issues.length} field(s) need attention.` });
    }
    setBusy(true);
    setIssues([]);
    try {
      const saved = await api.save(section, check.data, loaded.version);
      setLoaded({ data: check.data, version: saved.version, updatedAt: saved.updatedAt });
      setDraft(check.data);
      setJsonText(JSON.stringify(check.data, null, 2));
      setNotice({ tone: "ok", text: `Saved v${saved.version}. The live site refreshes within a few seconds.` });
      if (history) setHistory((await api.versions(section)).versions);
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setNotice({ tone: "error", text: "Someone saved this section after you opened it. Reload to get the latest version." });
      } else if (err instanceof ApiError && err.issues.length) {
        setIssues(err.issues);
        setNotice({ tone: "error", text: err.message });
      } else fail(err);
    } finally {
      setBusy(false);
    }
  };

  const toggleHistory = async () => {
    if (history) return setHistory(null);
    try {
      setHistory((await api.versions(section)).versions);
    } catch (err) {
      fail(err);
    }
  };

  const restore = async (v: VersionMeta) => {
    if (dirty && !window.confirm("You have unsaved changes that will be lost. Continue?")) return;
    if (!window.confirm(`Restore v${v.version} from ${formatTime(v.createdAt)}? It becomes a new version.`)) return;
    setBusy(true);
    try {
      const res = await api.restore(section, v.id);
      await load();
      setHistory((await api.versions(section)).versions);
      setNotice({ tone: "ok", text: `Restored v${v.version} as v${res.version}.` });
      onSaved();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  /** Replace the draft with the seed in src/data (not published until saved). */
  const loadDefaults = () => {
    if (!window.confirm("Replace the form with the site defaults (src/data)? Nothing is published until you save.")) return;
    const seed = structuredClone(fallbackContent[section]);
    setDraft(seed);
    setJsonText(JSON.stringify(seed, null, 2));
    setIssues([]);
  };

  const meta = SECTION_LABELS[section];

  return (
    <section className="adm-editor" aria-labelledby="adm-editor-title">
      <header className="adm-editor__head">
        <div>
          <h1 id="adm-editor-title" className="adm-editor__title">
            {meta.label}
          </h1>
          <p className="adm-editor__meta">
            {meta.hint} · v{loaded?.version ?? "–"} · updated {formatTime(loaded?.updatedAt ?? null)}
          </p>
        </div>
        <div className="adm-editor__actions">
          <div className="adm-tabs" role="tablist" aria-label="Editor mode">
            <button type="button" role="tab" aria-selected={mode === "form"} onClick={() => switchMode("form")}>
              Form
            </button>
            <button type="button" role="tab" aria-selected={mode === "json"} onClick={() => switchMode("json")}>
              JSON
            </button>
          </div>
          <button type="button" className="adm-btn" disabled={busy || loaded === null} onClick={loadDefaults}>
            Load defaults
          </button>
          <button type="button" className="adm-btn" onClick={toggleHistory}>
            {history ? "Hide history" : "History"}
          </button>
          <button
            type="button"
            className="adm-btn"
            disabled={!dirty || busy}
            onClick={() => {
              if (loaded) {
                setDraft(loaded.data);
                setJsonText(JSON.stringify(loaded.data, null, 2));
                setIssues([]);
              }
            }}
          >
            Discard
          </button>
          <button type="button" className="adm-btn adm-btn--primary" disabled={!dirty || busy} onClick={save}>
            {busy ? "Working…" : "Save & publish"}
          </button>
        </div>
      </header>

      {notice && (
        <p className={`adm-notice adm-notice--${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"}>
          {notice.text}
        </p>
      )}
      {issues.length > 0 && (
        <ul className="adm-issues">
          {issues.map((i) => (
            <li key={`${i.path}:${i.message}`}>
              <code>{i.path || "(root)"}</code> {i.message}
            </li>
          ))}
        </ul>
      )}

      <div className={history ? "adm-editor__body adm-editor__body--split" : "adm-editor__body"}>
        <div className="adm-editor__form">
          {loaded === null ? (
            <p className="adm-muted">{busy ? "Loading…" : "Not loaded."}</p>
          ) : mode === "form" ? (
            <>
              {section === "projects" && <GithubImport value={draft} onChange={setDraft} />}
              <FieldEditor schema={schema} value={draft} onChange={setDraft} path="" label={meta.label} errors={errors} />
            </>
          ) : (
            <textarea
              className="adm-input adm-input--code"
              spellCheck={false}
              value={jsonText}
              aria-label={`${meta.label} JSON`}
              onChange={(e) => {
                setJsonText(e.target.value);
                try {
                  setDraft(JSON.parse(e.target.value));
                } catch {
                  /* keep last valid draft while typing */
                }
              }}
            />
          )}
        </div>

        {history && (
          <aside className="adm-history" aria-label="Version history">
            <h2 className="adm-history__title">History</h2>
            <ol className="adm-history__list">
              {history.map((v, index) => (
                <li key={v.id} className="adm-history__row">
                  <div>
                    <strong>v{v.version}</strong> <span className="adm-muted">{v.author}</span>
                    <div className="adm-muted">{formatTime(v.createdAt)}</div>
                    {v.note && <div className="adm-muted">{v.note}</div>}
                  </div>
                  {index === 0 ? (
                    <span className="adm-pill">current</span>
                  ) : (
                    <button type="button" className="adm-link" disabled={busy} onClick={() => restore(v)}>
                      restore
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </section>
  );
}
