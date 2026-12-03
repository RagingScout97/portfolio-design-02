import type { Project } from "@/types/projects";

/**
 * Selected builds — sourced from the owner's public GitHub repositories
 * (README + repository languages), 2026-12-03. Admin-editable; this is the seed.
 */
export const projects: Project[] = [
  {
    id: "system-interface",
    index: "P01",
    name: "RAGINGSCOUT97 // System Interface",
    year: "2026",
    statement:
      "This portfolio: a living graph interface with an interactive cat, scroll-built sections, a mini game and an admin-editable content API.",
    tech: ["Next.js", "React", "TypeScript", "HTML5 Canvas", "Hono", "SQLite"],
    href: "https://github.com/RagingScout97/portfolio-design-02",
    demo: "https://www.ragingscout97.in",
  },
  {
    id: "bitesurvive",
    index: "P02",
    name: "BiteSurvive",
    year: "2025",
    statement:
      "Grid-based pixel snake survival game: manage energy and hunger, navigate procedurally generated levels, avoid predator snakes. Optional leaderboard backend.",
    tech: ["JavaScript", "HTML5 Canvas", "Java", "Spring Boot", "GraphQL", "PostgreSQL"],
    href: "https://github.com/RagingScout97/BITESURVIVE-Adaptive-Pixel-Snake-Survival-Game",
    demo: "https://bitesurvive.ragingscout97.in/",
  },
  {
    id: "potato-horde",
    index: "P03",
    name: "Potato Horde",
    year: "2026",
    statement: "Single-player Zombie.io-style survivors game with drafts, bosses and a debug overlay mode.",
    tech: ["TypeScript", "Phaser", "Vite"],
    href: "https://github.com/RagingScout97/Potato-Horde",
  },
  {
    id: "md2docx",
    index: "P04",
    name: "md2docx",
    year: "2026",
    statement:
      "Converts Markdown to Word documents from the command line or scripts — single files or whole folders — built for AI-generated Markdown and agent automation.",
    tech: ["Python", "Pandoc"],
    href: "https://github.com/RagingScout97/md2docx",
  },
  {
    id: "pdf-ocr-converter",
    index: "P05",
    name: "PDF OCR Converter",
    year: "2025",
    statement: "Turns scanned, image-based PDFs into searchable Markdown using optical character recognition.",
    tech: ["Python", "OCR"],
    href: "https://github.com/RagingScout97/pdf-ocr-converter",
  },
  {
    id: "portfolio-backend",
    index: "P06",
    name: "Portfolio Backend API",
    year: "2025",
    statement:
      "REST API for managing portfolio content: CRUD endpoints, JWT-secured admin routes, PostgreSQL persistence, environment-based configuration.",
    tech: ["Java", "Spring Boot", "Spring Security", "JWT", "PostgreSQL"],
    href: "https://github.com/RagingScout97/Portfolio-backend",
  },
  {
    id: "3d-game",
    index: "P07",
    name: "3D FPS Movement",
    year: "2026",
    statement:
      "Browser 3D game prototype: smooth WASD movement, pointer-lock mouse look, first/third-person cameras, jump physics and a HUD.",
    tech: ["JavaScript", "Three.js"],
    href: "https://github.com/RagingScout97/3dGame",
  },
  {
    id: "fc-elite",
    index: "P08",
    name: "FC Elite",
    year: "2025",
    statement: "Dark-themed football club website with team, academy and contact sections.",
    tech: ["Angular", "TypeScript", "Tailwind CSS"],
    href: "https://github.com/RagingScout97/Football-club-single-page-website-with-animation",
  },
];
