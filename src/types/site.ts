export type SiteLink = {
  href: string;
  label: string;
};

export type SiteContent = {
  name: string;
  tagline: string;
  links: SiteLink[];
};
