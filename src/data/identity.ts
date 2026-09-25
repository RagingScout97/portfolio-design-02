import type { IdentityContent } from "@/types/identity";

/** 01 / IDENTITY — typed copy only. No invented employers or metrics. */
export const identityContent: IdentityContent = {
  code: "01",
  title: "IDENTITY",
  name: "PRAKHAR SINGH RAJPUT",
  roles: ["SOFTWARE DEVELOPER", "AI PLATFORM ENGINEER"],
  headline: ["I WORK BETWEEN SOFTWARE", "AND INTELLIGENT SYSTEMS."],
  body: [
    "Building applications is one part of the work. The other is figuring out where AI can remove friction, connect systems, and make software behave more intelligently.",
    "I move across software development, AI platforms, internal agents, and automation — solving practical engineering problems end to end.",
  ],
  trace: [
    {
      id: "developer",
      label: "DEVELOPER",
      glitchLabel: "D3V3L0PER",
      annotation: "SOFTWARE DEVELOPMENT",
      details: ["applications", "integrations", "problem solving"],
    },
    {
      id: "systems",
      label: "SYSTEMS",
      glitchLabel: "SYST3MS",
      annotation: "CONNECTED SOFTWARE",
      details: ["architecture", "interfaces", "reliability"],
    },
    {
      id: "ai",
      label: "AI",
      glitchLabel: "A1",
      annotation: "AI PLATFORM ENGINEERING",
      details: ["internal agents", "orchestration", "practical automation"],
    },
    {
      id: "agents",
      label: "AGENTS",
      glitchLabel: "4GENTS",
      annotation: "AGENTIC WORKFLOWS",
      details: ["task routing", "tool use", "human-in-the-loop"],
    },
    {
      id: "automation",
      label: "AUTOMATION",
      glitchLabel: "AUT0",
      annotation: "OPERATIONAL LEVERAGE",
      details: ["repeatable pipelines", "less friction", "faster loops"],
    },
  ],
  offline: {
    label: "OFFLINE PROCESSES",
    items: ["DRAWING / PAINTING", "MOTORCYCLE TRAVEL", "GAMING"],
  },
};
