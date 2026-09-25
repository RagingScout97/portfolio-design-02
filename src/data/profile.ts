import type { Profile } from "@/types/profile";

/** Core identity — keep copy out of UI components. Verified data only. */
export const profile: Profile = {
  handle: "RAGINGSCOUT97",
  shortHandle: "R97",
  name: "PRAKHAR SINGH RAJPUT",
  location: "Pune, India",
  roles: ["SOFTWARE ENGINEER", "AI PLATFORM ENGINEER"],
  totalExperience: "2.5+ years",
  primaryBackground: "Java",
  statement: ["I BUILD SYSTEMS", "THAT THINK, CONNECT", "& SCALE."],
  actions: {
    explore: {
      label: "EXPLORE WORK",
      locked: true,
      lockedHint: "MODULE LOCKED",
    },
    identity: { label: "IDENTITY", href: "#identity" },
  },
  nextSignal: {
    code: "01",
    label: "IDENTITY",
    href: "#identity",
  },
};
