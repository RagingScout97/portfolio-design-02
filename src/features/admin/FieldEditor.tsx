"use client";

import { useId } from "react";

import { blank, humanize, isRecord, type JsonSchema } from "@/features/admin/schema";

type FieldProps = {
  schema: JsonSchema;
  value: unknown;
  onChange: (next: unknown) => void;
  path: string;
  label: string;
  optional?: boolean;
  errors: Map<string, string>;
};

const join = (path: string, key: string | number) => (path ? `${path}.${key}` : String(key));

function hasErrorUnder(errors: Map<string, string>, path: string) {
  for (const key of errors.keys()) if (key === path || key.startsWith(`${path}.`)) return true;
  return false;
}

function ErrorText({ message }: { message?: string }) {
  return message ? <p className="adm-field__error">{message}</p> : null;
}

/** Renders the right control for a JSON-schema node, recursively. */
export function FieldEditor(props: FieldProps) {
  const { schema } = props;
  if (schema.enum) return <EnumField {...props} />;
  if (schema.type === "string") return <StringField {...props} />;
  if (schema.type === "boolean") return <BooleanField {...props} />;
  if (schema.type === "array") return <ArrayField {...props} />;
  if (schema.type === "object" && isRecord(schema)) return <RecordField {...props} />;
  if (schema.type === "object") return <ObjectField {...props} />;
  return <p className="adm-field__error">Unsupported field: {props.path}</p>;
}

function FieldLabel({ htmlFor, label, optional }: { htmlFor?: string; label: string; optional?: boolean }) {
  return (
    <label className="adm-field__label" htmlFor={htmlFor}>
      {label}
      {optional && <span className="adm-field__optional">optional</span>}
    </label>
  );
}

function StringField({ schema, value, onChange, path, label, optional, errors }: FieldProps) {
  const id = useId();
  const text = typeof value === "string" ? value : "";
  const long = (schema.maxLength ?? 0) > 200;
  const error = errors.get(path);
  return (
    <div className="adm-field">
      <FieldLabel htmlFor={id} label={label} optional={optional} />
      {long ? (
        <textarea
          id={id}
          className="adm-input adm-input--area"
          value={text}
          rows={Math.min(10, Math.max(2, Math.ceil(text.length / 70)))}
          maxLength={schema.maxLength}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          className="adm-input"
          value={text}
          maxLength={schema.maxLength}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      <ErrorText message={error} />
    </div>
  );
}

function EnumField({ schema, value, onChange, path, label, optional, errors }: FieldProps) {
  const id = useId();
  return (
    <div className="adm-field">
      <FieldLabel htmlFor={id} label={label} optional={optional} />
      <select id={id} className="adm-input" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
        {optional && <option value="">—</option>}
        {(schema.enum ?? []).map((option) => (
          <option key={String(option)} value={String(option)}>
            {String(option)}
          </option>
        ))}
      </select>
      <ErrorText message={errors.get(path)} />
    </div>
  );
}

function BooleanField({ value, onChange, path, label, errors }: FieldProps) {
  const id = useId();
  return (
    <div className="adm-field adm-field--inline">
      <input id={id} type="checkbox" className="adm-check" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
      <label htmlFor={id} className="adm-field__label">
        {label}
      </label>
      <ErrorText message={errors.get(path)} />
    </div>
  );
}

function itemTitle(item: unknown, index: number): string {
  if (typeof item === "string") return item || `Item ${index + 1}`;
  if (item && typeof item === "object") {
    const o = item as Record<string, unknown>;
    for (const key of ["name", "label", "title", "role", "degree", "id"]) {
      if (typeof o[key] === "string" && o[key]) return o[key] as string;
    }
  }
  return `Item ${index + 1}`;
}

function ArrayField({ schema, value, onChange, path, label, optional, errors }: FieldProps) {
  const items = Array.isArray(value) ? value : [];
  const itemSchema = schema.items ?? { type: "string" };
  const primitive = itemSchema.type === "string" && !itemSchema.enum;

  const set = (next: unknown[]) => onChange(next);
  const move = (from: number, to: number) => {
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    set(next);
  };
  const remove = (index: number) => set(items.filter((_, i) => i !== index));
  const update = (index: number, v: unknown) => set(items.map((item, i) => (i === index ? v : item)));

  const controls = (index: number) => (
    <span className="adm-item__controls">
      <button type="button" className="adm-icon" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label="Move up">
        ↑
      </button>
      <button
        type="button"
        className="adm-icon"
        disabled={index === items.length - 1}
        onClick={() => move(index, index + 1)}
        aria-label="Move down"
      >
        ↓
      </button>
      <button type="button" className="adm-icon adm-icon--danger" onClick={() => remove(index)} aria-label="Remove">
        ×
      </button>
    </span>
  );

  return (
    <fieldset className="adm-group">
      <legend className="adm-group__legend">
        {label}
        {optional && <span className="adm-field__optional">optional</span>}
        <span className="adm-group__count">{items.length}</span>
      </legend>
      <ErrorText message={errors.get(path)} />

      {primitive ? (
        <ol className="adm-list">
          {items.map((item, index) => {
            const itemPath = join(path, index);
            const error = errors.get(itemPath);
            const long = (itemSchema.maxLength ?? 0) > 200;
            return (
              <li key={index} className="adm-list__row">
                {long ? (
                  <textarea
                    className="adm-input adm-input--area"
                    rows={Math.min(8, Math.max(2, Math.ceil(String(item).length / 70)))}
                    value={String(item ?? "")}
                    aria-label={`${label} ${index + 1}`}
                    aria-invalid={!!error}
                    onChange={(e) => update(index, e.target.value)}
                  />
                ) : (
                  <input
                    className="adm-input"
                    value={String(item ?? "")}
                    aria-label={`${label} ${index + 1}`}
                    aria-invalid={!!error}
                    onChange={(e) => update(index, e.target.value)}
                  />
                )}
                {controls(index)}
                <ErrorText message={error} />
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="adm-items">
          {items.map((item, index) => {
            const itemPath = join(path, index);
            const invalid = hasErrorUnder(errors, itemPath);
            return (
              <details key={index} className="adm-item" open={invalid || items.length <= 2}>
                <summary className="adm-item__summary" data-invalid={invalid || undefined}>
                  <span className="adm-item__index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="adm-item__title">{itemTitle(item, index)}</span>
                  {controls(index)}
                </summary>
                <div className="adm-item__body">
                  <FieldEditor
                    schema={itemSchema}
                    value={item}
                    onChange={(v) => update(index, v)}
                    path={itemPath}
                    label={itemTitle(item, index)}
                    errors={errors}
                  />
                </div>
              </details>
            );
          })}
        </div>
      )}

      <button type="button" className="adm-add" onClick={() => set([...items, blank(itemSchema)])}>
        + Add {primitive ? "line" : "item"}
      </button>
    </fieldset>
  );
}

function ObjectField({ schema, value, onChange, path, label, optional, errors }: FieldProps) {
  const obj = value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  const required = new Set(schema.required ?? []);

  if (!obj) {
    return (
      <div className="adm-field">
        <button type="button" className="adm-add" onClick={() => onChange(blank(schema))}>
          + Add {label.toLowerCase()}
        </button>
      </div>
    );
  }

  // `id` is an internal key: hidden here and generated from the name/label on save (fillIds).
  const fields = Object.entries(schema.properties ?? {}).filter(([key, prop]) => !(key === "id" && prop.type === "string"));
  const body = fields.map(([key, prop]) => (
    <FieldEditor
      key={key}
      schema={prop}
      value={obj[key]}
      onChange={(v) => onChange({ ...obj, [key]: v })}
      path={join(path, key)}
      label={humanize(key)}
      optional={!required.has(key)}
      errors={errors}
    />
  ));

  // Top-level and array-item objects render flat; nested objects get a frame.
  if (path === "" || /\.\d+$|^\d+$/.test(path)) return <div className="adm-object">{body}</div>;

  return (
    <fieldset className="adm-group">
      <legend className="adm-group__legend">
        {label}
        {optional && (
          <button type="button" className="adm-link adm-link--danger" onClick={() => onChange(undefined)}>
            remove
          </button>
        )}
      </legend>
      <ErrorText message={errors.get(path)} />
      <div className="adm-object">{body}</div>
    </fieldset>
  );
}

function RecordField({ schema, value, onChange, path, label, optional, errors }: FieldProps) {
  const entries = Object.entries(value && typeof value === "object" ? (value as Record<string, string>) : {});
  const valueSchema = typeof schema.additionalProperties === "object" ? schema.additionalProperties : { type: "string" };
  const long = (valueSchema.maxLength ?? 0) > 200;
  const commit = (next: [string, string][]) => onChange(Object.fromEntries(next));

  return (
    <fieldset className="adm-group">
      <legend className="adm-group__legend">
        {label}
        {optional && <span className="adm-field__optional">optional</span>}
      </legend>
      {entries.map(([key, v], index) => (
        <div key={index} className="adm-record">
          <input
            className="adm-input"
            value={key}
            aria-label="Key"
            onChange={(e) => commit(entries.map((entry, i) => (i === index ? [e.target.value, entry[1]] : entry)))}
          />
          {long ? (
            <textarea
              className="adm-input adm-input--area"
              rows={2}
              value={v}
              aria-label={`${key} value`}
              onChange={(e) => commit(entries.map((entry, i) => (i === index ? [entry[0], e.target.value] : entry)))}
            />
          ) : (
            <input
              className="adm-input"
              value={v}
              aria-label={`${key} value`}
              onChange={(e) => commit(entries.map((entry, i) => (i === index ? [entry[0], e.target.value] : entry)))}
            />
          )}
          <button
            type="button"
            className="adm-icon adm-icon--danger"
            aria-label="Remove"
            onClick={() => commit(entries.filter((_, i) => i !== index))}
          >
            ×
          </button>
          <ErrorText message={errors.get(join(path, key))} />
        </div>
      ))}
      <button type="button" className="adm-add" onClick={() => commit([...entries, [`key${entries.length + 1}`, ""]])}>
        + Add entry
      </button>
    </fieldset>
  );
}
