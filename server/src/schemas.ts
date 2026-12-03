/**
 * Content schemas — mirror src/types/* of the Next.js site.
 * Every section saved through the admin API is validated here, so bad data
 * can never reach the public site.
 */
import { z } from "zod";

const id = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9][a-z0-9_-]*$/i, "letters, digits, - and _ only");
const short = z.string().max(200);
const text = z.string().max(4000);
const list = (item: z.ZodType<string> = short) => z.array(item).max(100);

/** Links must be http(s), mailto, in-page anchors or site-relative paths (blocks javascript: etc). */
const href = z
  .string()
  .max(500)
  .refine((v) => /^(https?:\/\/|mailto:|#|\/)/i.test(v), "must start with http(s)://, mailto:, # or /");

export const profileSchema = z.strictObject({
  handle: short,
  shortHandle: short,
  name: short,
  location: short,
  roles: list(),
  totalExperience: short,
  primaryBackground: short,
  statement: list(text),
  actions: z.strictObject({
    explore: z.strictObject({
      label: short,
      href: href.optional(),
      locked: z.boolean().optional(),
      lockedHint: short.optional(),
    }),
    identity: z.strictObject({ label: short, href }),
  }),
  nextSignal: z.strictObject({ code: short, label: short, href }),
});

export const identitySchema = z.strictObject({
  code: short,
  title: short,
  name: short,
  roles: list(),
  headline: list(text),
  body: list(text),
  trace: z
    .array(
      z.strictObject({
        id,
        label: short,
        glitchLabel: short,
        annotation: text,
        details: list(text),
      }),
    )
    .max(50),
  offline: z.strictObject({ label: short, items: list() }),
});

export const interestsSchema = z.strictObject({
  offlineVisible: list(),
  gaming: list(),
  creative: list(),
  creativeNotes: z.record(short, text),
});

const experienceRecord = z.strictObject({
  id,
  code: short,
  periodStart: short,
  periodEnd: short,
  periodLabel: short,
  roles: list(),
  state: z.enum(["complete", "active"]),
  stateLabel: short.optional(),
  concurrentBranches: list().optional(),
  focus: list(text).optional(),
  inspection: z.strictObject({ title: short, items: list(text) }),
});

export const experienceSchema = z.strictObject({
  code: short,
  title: short,
  subtitle: short,
  totalExperienceLabel: short,
  lede: text,
  organization: short,
  organizationLegalName: short,
  records: z.array(experienceRecord).max(50),
  earlyLog: z
    .strictObject({
      label: short,
      organization: short,
      entries: z.array(z.strictObject({ id, role: short, period: short })).max(50),
    })
    .optional(),
});

const historyRecord = z.strictObject({
  id,
  kind: z.enum(["employment", "internship", "volunteer", "activity"]),
  organization: short,
  role: short,
  roles: list().optional(),
  period: short,
  source: z.enum(["linkedin", "manual"]),
  notes: text.optional(),
});

export const historySchema = z.strictObject({
  employment: z.array(historyRecord).max(100),
  activity: z.array(historyRecord).max(100),
});

export const educationSchema = z
  .array(
    z.strictObject({
      id,
      degree: short,
      degreeFull: short,
      field: short,
      institution: short,
      period: short,
      location: short,
      cgpa: short.optional(),
      activities: list().optional(),
      renderNow: z.boolean(),
    }),
  )
  .max(20);

export const navigationSchema = z
  .array(z.strictObject({ code: short, id, label: short, href, available: z.boolean() }))
  .max(30);

export const projectsSchema = z
  .array(
    z.strictObject({
      id,
      index: short,
      name: short,
      year: short,
      statement: text,
      tech: list(),
      href: href.optional(),
      demo: href.optional(),
      source: z.enum(["github", "manual"]).optional(),
    }),
  )
  .max(100);

export const skillsSchema = z
  .array(
    z.strictObject({
      id,
      label: short,
      items: list(),
      details: z
        .array(z.strictObject({ skill: short, level: short.optional(), note: text }))
        .max(100)
        .optional(),
    }),
  )
  .max(50);

export const socialSchema = z
  .array(z.strictObject({ id, label: short, href }))
  .max(30);

export const sectionSchemas = {
  profile: profileSchema,
  identity: identitySchema,
  interests: interestsSchema,
  experience: experienceSchema,
  history: historySchema,
  education: educationSchema,
  navigation: navigationSchema,
  projects: projectsSchema,
  skills: skillsSchema,
  social: socialSchema,
} as const;

export type SectionKey = keyof typeof sectionSchemas;
export const SECTION_KEYS = Object.keys(sectionSchemas) as SectionKey[];

export function isSectionKey(value: string): value is SectionKey {
  return Object.hasOwn(sectionSchemas, value);
}
