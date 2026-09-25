import type { HistoryRecord } from "@/types/history";

/**
 * Verified historical records.
 * Current Amdocs titles (manual) take precedence over older LinkedIn wording.
 */
export const employmentHistory: HistoryRecord[] = [
  {
    id: "amdocs-software-engineering-associate",
    kind: "employment",
    organization: "Amdocs",
    role: "Software Engineering Associate",
    period: "Dec 2023 – Jun 2025",
    source: "linkedin",
  },
  {
    id: "amdocs-software-developer",
    kind: "employment",
    organization: "Amdocs",
    role: "Software Developer",
    period: "Jul 2025 – Aug 2026",
    source: "manual",
  },
  {
    id: "amdocs-current",
    kind: "employment",
    organization: "Amdocs",
    role: "Software Engineer + AI Platform Engineer",
    roles: ["Software Engineer", "AI Platform Engineer"],
    period: "Sep 2026 – Present",
    source: "manual",
    notes:
      "Concurrent responsibilities under one Amdocs employment state. Began September 2026.",
  },
  {
    id: "elliot-software-engineer-internship",
    kind: "internship",
    organization: "Elliot Systems",
    role: "Software Engineer Internship",
    period: "Feb 2022 – Jul 2022",
    source: "linkedin",
  },
  {
    id: "elliot-java-developer-intern",
    kind: "internship",
    organization: "Elliot Systems",
    role: "Java Developer Intern",
    period: "Jul 2022 – Oct 2022",
    source: "linkedin",
  },
];

export const activityHistory: HistoryRecord[] = [
  {
    id: "mit-ncc-troop",
    kind: "volunteer",
    organization: "MIT NCC TROOP",
    role: "Volunteer",
    period: "2019 – Jun 2022",
    source: "linkedin",
  },
  {
    id: "codersera-mit-wpu",
    kind: "activity",
    organization: "CODERSERA MIT WPU",
    role: "Team Member",
    period: "Oct 2019 – 2020",
    source: "linkedin",
  },
];
