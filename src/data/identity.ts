import type { IdentityContent, PersonalInterests } from "@/types/identity";

/** 01 / IDENTITY — verified copy only. No invented employers or metrics. */
export const identityContent: IdentityContent = {
  code: "01",
  title: "IDENTITY",
  name: "PRAKHAR SINGH RAJPUT",
  roles: ["SOFTWARE ENGINEER", "AI PLATFORM ENGINEER"],
  headline: ["I WORK BETWEEN SOFTWARE", "AND INTELLIGENT SYSTEMS."],
  body: [
    "Building applications and systems is one part of the work. The other is designing AI and agentic solutions that remove friction and make software behave more intelligently.",
    "My primary technical background is Java. I work across software engineering, AI platforms, and intelligent systems — applications, websites, and AI-driven solutions.",
  ],
  trace: [
    {
      id: "engineer",
      label: "ENGINEER",
      glitchLabel: "ENG1NEER",
      annotation: "SOFTWARE ENGINEERING",
      details: ["applications", "websites", "systems", "problem solving"],
    },
    {
      id: "systems",
      label: "SYSTEMS",
      glitchLabel: "SYST3MS",
      annotation: "CONNECTED SOFTWARE",
      details: ["architecture", "interfaces", "integrations"],
    },
    {
      id: "ai",
      label: "AI",
      glitchLabel: "A1",
      annotation: "AI PLATFORM ENGINEERING",
      details: ["AI solutions", "agentic solutions", "intelligent systems"],
    },
    {
      id: "agents",
      label: "AGENTS",
      glitchLabel: "4GENTS",
      annotation: "AGENTIC WORKFLOWS",
      details: ["agentic solutions", "internal platforms", "practical automation"],
    },
    {
      id: "automation",
      label: "AUTOMATION",
      glitchLabel: "AUT0",
      annotation: "OPERATIONAL LEVERAGE",
      details: ["repeatable workflows", "less friction", "faster loops"],
    },
  ],
  offline: {
    label: "OFFLINE PROCESSES",
    items: ["DRAWING / PAINTING", "MOTORCYCLE TRAVEL", "GAMING"],
  },
};

/**
 * Extended personal interests — stored for later use.
 * Do not dump these into Identity offline metadata.
 */
export const personalInterests: PersonalInterests = {
  offlineVisible: ["DRAWING / PAINTING", "MOTORCYCLE TRAVEL", "GAMING"],
  gaming: ["FPS games", "PUBG PC", "Valorant", "Minecraft"],
  creative: ["drawing", "painting", "video editing"],
  creativeNotes: {
    "video editing": "Interest / basic experience only — not a professional specialty.",
  },
};
