import type { ExperienceContent } from "@/types/experience";

/**
 * 02 / EXPERIENCE — visible Amdocs execution progression.
 * Historical activity/volunteer data stays in history.ts (not rendered here).
 * No invented responsibilities for past roles.
 */
export const experienceContent: ExperienceContent = {
  code: "02",
  title: "EXPERIENCE",
  subtitle: "EXECUTION HISTORY",
  totalExperienceLabel: "PRO EXPERIENCE / 2.5+ YEARS",
  lede: "Amdocs progression — associate, developer, then concurrent Software Engineer and AI Platform Engineer.",
  organization: "AMDOCS",
  organizationLegalName: "Amdocs",
  records: [
    {
      id: "exe-01",
      code: "EXE.01",
      periodStart: "DEC 2023",
      periodEnd: "JUN 2025",
      periodLabel: "DEC 2023 → JUN 2025",
      roles: ["SOFTWARE ENGINEERING ASSOCIATE"],
      state: "complete",
      inspection: {
        title: "RECORD",
        items: [
          "Amdocs",
          "Software Engineering Associate",
          "Dec 2023 – Jun 2025",
        ],
      },
    },
    {
      id: "exe-02",
      code: "EXE.02",
      periodStart: "JUL 2025",
      periodEnd: "AUG 2026",
      periodLabel: "JUL 2025 → AUG 2026",
      roles: ["SOFTWARE DEVELOPER"],
      state: "complete",
      inspection: {
        title: "RECORD",
        items: ["Amdocs", "Software Developer", "Jul 2025 – Aug 2026"],
      },
    },
    {
      id: "exe-03",
      code: "EXE.03",
      periodStart: "SEP 2026",
      periodEnd: "PRESENT",
      periodLabel: "SEP 2026 → PRESENT",
      roles: ["SOFTWARE ENGINEER", "AI PLATFORM ENGINEER"],
      state: "active",
      stateLabel: "STATE / RUNNING",
      concurrentBranches: ["SOFTWARE ENGINEERING", "AI PLATFORM"],
      focus: [
        "SOFTWARE DEVELOPMENT",
        "AI SOLUTIONS",
        "AGENTIC SOLUTIONS",
        "SYSTEM INTEGRATION",
      ],
      inspection: {
        title: "FOCUS",
        items: [
          "Software engineering",
          "AI / agentic solutions",
          "Applications and systems",
          "Platform engineering",
        ],
      },
    },
  ],
  earlyLog: {
    label: "PRE-PRODUCTION / EARLY LOG",
    organization: "Elliot Systems",
    entries: [
      {
        id: "elliot-se-intern",
        role: "Software Engineer Internship",
        period: "Feb 2022 – Jul 2022",
      },
      {
        id: "elliot-java-intern",
        role: "Java Developer Intern",
        period: "Jul 2022 – Oct 2022",
      },
    ],
  },
};
