export type Profile = {
  handle: string;
  shortHandle: string;
  name: string;
  roles: string[];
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
