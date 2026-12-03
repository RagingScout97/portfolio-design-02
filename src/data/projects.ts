import type { Project } from "@/types/projects";

/**
 * Selected builds (seed + fallback). Statements and tech come from each repo's own README /
 * GitHub language data — nothing invented. The live list is edited in the admin (Projects).
 */
export const projects: Project[] = [
  {
    id: "portfolio-design-02",
    index: "01",
    name: "RAGINGSCOUT97 // System Interface",
    year: "2026",
    statement:
      "This portfolio. One continuous dark page with hand-built canvas animations. Every piece of text is editable from an admin and goes live within seconds, served by a content API running on a phone behind Cloudflare Tunnel.",
    tech: ["Next.js", "React", "TypeScript", "Tailwind CSS", "Canvas 2D", "Hono", "SQLite", "Zod"],
    href: "https://github.com/RagingScout97/portfolio-design-02",
    demo: "https://www.ragingscout97.in",
    source: "github",
  },
  {
    id: "potato-horde",
    index: "02",
    name: "Potato Horde",
    year: "2026",
    statement:
      "Single-player survivors-style game with coloured-box art: level-up card drafts, bosses, and a virtual joystick on touch screens.",
    tech: ["TypeScript", "Phaser 4", "Vite", "Vitest"],
    href: "https://github.com/RagingScout97/Potato-Horde",
    source: "github",
  },
  {
    id: "bitesurvive",
    index: "03",
    name: "BiteSurvive",
    year: "2025",
    statement:
      "Grid-based pixel snake survival game. Manage energy while navigating procedurally generated levels and avoiding predator snakes, with an optional leaderboard backend.",
    tech: ["JavaScript", "HTML5 Canvas", "Java", "Spring Boot", "GraphQL", "PostgreSQL"],
    href: "https://github.com/RagingScout97/BITESURVIVE-Adaptive-Pixel-Snake-Survival-Game",
    demo: "https://bitesurvive.ragingscout97.in/",
    source: "github",
  },
  {
    id: "3dgame",
    index: "04",
    name: "3D Game",
    year: "2026",
    statement:
      "Browser-based 3D game with FPS-style movement: pointer-lock mouse look, first- and third-person cameras, jumping with gravity, character animations and a HUD.",
    tech: ["JavaScript", "Three.js", "Vite"],
    href: "https://github.com/RagingScout97/3dGame",
    source: "github",
  },
];
