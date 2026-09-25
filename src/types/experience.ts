export type ExperienceInspection = {
  title: string;
  items: string[];
};

/** A single execution-log record in the Amdocs progression. */
export type ExperienceRecord = {
  id: string;
  code: string;
  /** Display start marker, e.g. DEC 2023 */
  periodStart: string;
  /** Display end marker, e.g. JUN 2025 or PRESENT */
  periodEnd: string;
  /** Full span for metadata, e.g. DEC 2023 → JUN 2025 */
  periodLabel: string;
  /** One or more concurrent role titles under this record. */
  roles: string[];
  state: "complete" | "active";
  stateLabel?: string;
  /** Optional concurrent branch labels (current record only). */
  concurrentBranches?: string[];
  focus?: string[];
  inspection: ExperienceInspection;
};

export type EarlyLogEntry = {
  id: string;
  role: string;
  period: string;
};

export type ExperienceEarlyLog = {
  label: string;
  organization: string;
  entries: EarlyLogEntry[];
};

export type ExperienceContent = {
  code: string;
  title: string;
  subtitle: string;
  totalExperienceLabel: string;
  lede: string;
  organization: string;
  organizationLegalName: string;
  records: ExperienceRecord[];
  earlyLog?: ExperienceEarlyLog;
};
