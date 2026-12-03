import type { SkillGroup } from "@/types/skills";

/**
 * Capability index — no percentages. Derived only from evidence: the verified
 * profile (primary background: Java) and the languages/tools used in the
 * owner's public GitHub repositories (2026-12-03). Admin-editable; this is the seed.
 */
export const skills: SkillGroup[] = [
  {
    id: "languages",
    label: "Languages",
    items: ["Java", "TypeScript", "JavaScript", "Python", "C", "C++"],
  },
  {
    id: "backend",
    label: "Backend & data",
    items: ["Spring Boot", "Spring Security", "GraphQL", "JWT", "PostgreSQL", "Hono", "SQLite"],
  },
  {
    id: "frontend",
    label: "Frontend",
    items: ["Next.js", "React", "Angular", "Tailwind CSS", "HTML5 Canvas"],
  },
  {
    id: "games",
    label: "Games & graphics",
    items: ["Phaser", "Three.js", "Vite"],
  },
  {
    id: "tools",
    label: "Tools & automation",
    items: ["Pandoc", "OCR", "Jupyter"],
  },
  {
    id: "learning",
    label: "Currently learning",
    items: ["Kubernetes"],
  },
];
