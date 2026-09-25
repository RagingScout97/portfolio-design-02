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
