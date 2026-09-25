export type Profile = {
  handle: string;
  shortHandle: string;
  name: string;
  location: string;
  roles: string[];
  /** Approximate total professional experience — not an employment start date. */
  totalExperience: string;
  primaryBackground: string;
  statement: string[];
  actions: {
    explore: {
      label: string;
      href?: string;
      locked?: boolean;
      lockedHint?: string;
    };
    identity: { label: string; href: string };
  };
  nextSignal: { code: string; label: string; href: string };
};
