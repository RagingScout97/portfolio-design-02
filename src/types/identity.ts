export type IdentityTraceItem = {
  id: string;
  label: string;
  /** Brief corrupted / system alternate shown on hover. */
  glitchLabel: string;
  annotation: string;
  details: string[];
};

export type IdentityContent = {
  code: string;
  title: string;
  name: string;
  roles: string[];
  headline: string[];
  body: string[];
  trace: IdentityTraceItem[];
  offline: {
    label: string;
    items: string[];
  };
};

/** Stored for later personal-layer use — not all items are shown in Identity. */
export type PersonalInterests = {
  offlineVisible: string[];
  gaming: string[];
  creative: string[];
  /** Interest / basic experience only — not a professional specialty. */
  creativeNotes: Record<string, string>;
};
