import type { NavItem } from "@/types/navigation";

/** System coordinate navigation. */
export const navigation: NavItem[] = [
  { code: "00", id: "root", label: "ROOT", href: "#root", available: true },
  {
    code: "01",
    id: "identity",
    label: "IDENTITY",
    href: "#identity",
    available: true,
  },
  {
    code: "02",
    id: "experience",
    label: "EXPERIENCE",
    href: "#experience",
    available: true,
  },
  {
    code: "03",
    id: "playground",
    label: "PLAY",
    href: "#playground",
    available: true,
  },
  { code: "04", id: "builds", label: "BUILDS", href: "#builds", available: false },
  {
    code: "05",
    id: "arsenal",
    label: "ARSENAL",
    href: "#arsenal",
    available: false,
  },
  { code: "06", id: "uplink", label: "UPLINK", href: "#uplink", available: true },
];

export const availableNavigation = navigation.filter((item) => item.available);
