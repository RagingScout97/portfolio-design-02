/**
 * The admin form is generated from the API's own zod schemas (server/src/schemas.ts),
 * so the editor and the server always agree on what is valid.
 */
import { z } from "zod";

import { sectionSchemas, type SectionKey } from "../../../server/src/schemas";

export { sectionSchemas, type SectionKey };
export const SECTION_KEYS = Object.keys(sectionSchemas) as SectionKey[];

export type JsonSchema = {
  type?: string | string[];
  enum?: unknown[];
  maxLength?: number;
  items?: JsonSchema;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
};

const cache = new Map<SectionKey, JsonSchema>();

export function jsonSchemaFor(section: SectionKey): JsonSchema {
  let schema = cache.get(section);
  if (!schema) {
    schema = z.toJSONSchema(sectionSchemas[section], { unrepresentable: "any" }) as JsonSchema;
    cache.set(section, schema);
  }
  return schema;
}

export const isRecord = (s: JsonSchema) =>
  s.type === "object" &&
  Object.keys(s.properties ?? {}).length === 0 &&
  typeof s.additionalProperties === "object";

/** An empty value that satisfies the shape (required keys only). */
export function blank(schema: JsonSchema): unknown {
  if (schema.enum) return schema.enum[0];
  switch (schema.type) {
    case "string":
      return "";
    case "boolean":
      return false;
    case "number":
    case "integer":
      return 0;
    case "array":
      return [];
    case "object": {
      if (isRecord(schema)) return {};
      const out: Record<string, unknown> = {};
      for (const key of schema.required ?? []) {
        const prop = schema.properties?.[key];
        if (prop) out[key] = blank(prop);
      }
      return out;
    }
    default:
      return null;
  }
}

/** Drops optional fields left empty ("" / null) so they validate as "not set". */
export function prune(value: unknown, schema: JsonSchema): unknown {
  if (Array.isArray(value)) return value.map((v) => (schema.items ? prune(v, schema.items) : v));
  if (value && typeof value === "object" && schema.type === "object" && !isRecord(schema)) {
    const required = new Set(schema.required ?? []);
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      const prop = schema.properties?.[key];
      const empty = v === "" || v === null || v === undefined || (Array.isArray(v) && v.length === 0);
      if (!required.has(key) && empty) continue;
      out[key] = prop ? prune(v, prop) : v;
    }
    return out;
  }
  return value;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[-_]+|-+$/g, "")
    .slice(0, 72);

const ID_SOURCES = ["label", "name", "title", "role", "degree", "organization"];

/**
 * Gives every list item that needs an `id` one, derived from its label/name, so the admin never
 * has to ask for it. Existing ids are kept (they are stable keys); only blank ones are filled.
 */
export function fillIds(value: unknown, schema: JsonSchema): unknown {
  if (Array.isArray(value)) {
    const items = value.map((v) => (schema.items ? fillIds(v, schema.items) : v));
    if (schema.items?.properties?.id?.type !== "string") return items;
    const taken = new Set(items.map((v) => (v as Record<string, unknown>)?.id).filter((id) => typeof id === "string" && id));
    return items.map((item, i) => {
      if (!item || typeof item !== "object") return item;
      const obj = item as Record<string, unknown>;
      if (typeof obj.id === "string" && obj.id) return obj;
      const source = ID_SOURCES.map((k) => obj[k]).find((v): v is string => typeof v === "string" && !!v.trim());
      const base = slugify(source ?? "") || `item-${i + 1}`;
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      taken.add(id);
      return { ...obj, id };
    });
  }
  if (value && typeof value === "object" && schema.type === "object" && !isRecord(schema)) {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      const prop = schema.properties?.[key];
      out[key] = prop ? fillIds(v, prop) : v;
    }
    return out;
  }
  return value;
}

export function validate(section: SectionKey, value: unknown) {
  const result = sectionSchemas[section].safeParse(value);
  if (result.success) return { ok: true as const, data: result.data, issues: [] };
  return {
    ok: false as const,
    issues: result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
  };
}

export const SECTION_LABELS: Record<SectionKey, { label: string; hint: string }> = {
  profile: { label: "Profile", hint: "Hero: name, roles, statement, actions" },
  identity: { label: "Identity", hint: "Identity section and trace" },
  interests: { label: "Interests", hint: "Personal layer (stored)" },
  experience: { label: "Experience", hint: "Execution history" },
  history: { label: "History", hint: "Employment and activity records" },
  education: { label: "Education", hint: "Degrees" },
  navigation: { label: "Navigation", hint: "Rail / index modules" },
  projects: { label: "Projects", hint: "Builds" },
  skills: { label: "Skills", hint: "Skill groups" },
  social: { label: "Social", hint: "Uplink channels" },
};

export function humanize(key: string): string {
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
