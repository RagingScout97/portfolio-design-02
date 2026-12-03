import type { SkillGroup } from "@/types/skills";

/**
 * Capability index — no percentages. Temporary baseline taken from the languages and stacks
 * in the owner's public GitHub repos; refine in the admin (Skills).
 */
export const skills: SkillGroup[] = [
  {
    id: "languages",
    label: "Languages",
    items: ["TypeScript", "JavaScript", "Java", "Python", "C", "C++", "HTML", "CSS"],
  },
  {
    id: "frameworks",
    label: "Frameworks & libraries",
    items: ["React", "Next.js", "Angular", "Tailwind CSS", "Spring Boot", "Three.js", "Phaser", "Hono"],
  },
  {
    id: "data-tooling",
    label: "Data & tooling",
    items: ["PostgreSQL", "SQLite", "GraphQL", "Vite", "Git", "Jupyter"],
  },
];
