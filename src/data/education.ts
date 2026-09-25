import type { EducationEntry } from "@/types/education";

/**
 * Education — typed storage only.
 * renderNow: false — not shown yet; may be included intentionally later.
 * School education remains out of the portfolio UI for now.
 */
export const education: EducationEntry[] = [
  {
    id: "mit-wpu-btech",
    degree: "B.Tech",
    degreeFull: "Bachelor of Technology (B.Tech)",
    field: "Electronics and Communications Engineering",
    institution: "MIT World Peace University",
    period: "2019 – 2023",
    location: "Pune, India",
    cgpa: "9.02",
    activities: ["Brainwave Robotics Workshop"],
    renderNow: false,
  },
];
