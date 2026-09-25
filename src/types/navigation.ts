export type NavItem = {
  code: string;
  id: string;
  label: string;
  href: string;
  /** When false, section is not yet on the continuous page. */
  available: boolean;
};
