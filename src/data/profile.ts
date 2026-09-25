import type { Profile } from "@/types/profile";

/** Core identity — keep copy out of UI components. */
export const profile: Profile = {
  handle: "RAGINGSCOUT97",
  shortHandle: "R97",
  name: "PRAKHAR SINGH RAJPUT",
  roles: ["SOFTWARE DEVELOPER", "AI PLATFORM ENGINEER"],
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
