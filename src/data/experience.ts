import type { ExperienceContent } from "@/types/experience";

/**
 * 02 / EXPERIENCE — execution history.
 * Only known facts: M-DOCS, parallel Software Developer + AI Platform Engineer roles.
 * No invented dates, metrics, employers, or achievements.
 */
export const experienceContent: ExperienceContent = {
  code: "02",
  title: "EXPERIENCE",
  subtitle: "EXECUTION HISTORY",
  modules: [
    {
      id: "m-docs",
      organization: "M-DOCS",
      period: "CURRENT",
      state: "active",
      stateLabel: "STATE / RUNNING",
      tracks: [
        {
          id: "software",
          code: "EXE.01",
          role: "SOFTWARE DEVELOPER",
          branch: "SOFTWARE",
          focus: [
            "APPLICATION DEVELOPMENT",
            "SYSTEM INTEGRATION",
            "PROBLEM SOLVING",
          ],
          inspection: {
            title: "FOCUS",
            items: [
              "Application development",
              "System integration",
              "Problem solving",
            ],
          },
        },
        {
          id: "ai-platform",
          code: "EXE.02",
          role: "AI PLATFORM ENGINEER",
          branch: "AI PLATFORM",
          focus: [
            "AGENTIC SYSTEMS",
            "INTERNAL AGENTS",
            "AUTOMATION",
            "PLATFORM ENGINEERING",
          ],
          inspection: {
            title: "FOCUS",
            items: [
              "Agentic AI platforms",
              "Internal AI agents",
              "Automation",
              "System integration",
            ],
          },
        },
      ],
    },
  ],
};
