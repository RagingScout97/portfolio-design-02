/**
 * Historical employment / activity records.
 * Activity / volunteer entries are stored but not shown in Experience UI yet.
 */

export type HistoryRecordKind =
  | "employment"
  | "internship"
  | "volunteer"
  | "activity";

export type HistoryRecord = {
  id: string;
  kind: HistoryRecordKind;
  organization: string;
  role: string;
  /** Concurrent titles when one employment state has multiple roles. */
  roles?: string[];
  period: string;
  source: "linkedin" | "manual";
  notes?: string;
};
