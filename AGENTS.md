<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Agent guidelines — RAGINGSCOUT97 // System Interface

## Creative direction

- Brand: **RAGINGSCOUT97** — Software Engineer / AI Platform Engineer.
- Concept (approved 2026-12-01): **living graph + workbench**.
  - **Living graph:** the owner's portrait as a node graph (`src/features/face`), sampled from a photo into points. The pointer scatters nodes; links stretch, glow and rejoin. Later stages morph the same graph into section shapes on scroll.
  - **Workbench:** content pieces visitors can temporarily drag/rearrange, with a way to snap everything back.
- Motion is welcome and can be everywhere, but must be smooth, purposeful, and degrade under `prefers-reduced-motion`.
- Single continuous page experience. Dark editorial base; glitch may remain as an accent.

## Follow the architecture

- Prefer `src/app`, `src/components`, `src/features`, `src/data`, `src/lib`, `src/types`.
- Content is admin-editable (decided 2026-12-02). UI reads it via `getContent()` (`src/lib/content.ts`) from the content API (`server/`, runs on the owner's phone behind Cloudflare Tunnel at `portfolio-api.ragingscout97.in`). `src/data` is the seed + fallback; never hardcode content in UI.
- Content shape: `src/types/*` ↔ zod schemas in `server/src/schemas.ts` (the admin form is generated from these). Change both together.
- Admin UI: `src/app/(admin)/admin` + `src/features/admin`, served at `admin.ragingscout97.in`. Site lives in `src/app/(site)`.
- System chrome: `src/components/system`. Sections: `src/components/sections`.
- Glitch / boot features: `src/features/glitch`, `src/features/boot`.
- Do not replace working systems without a clear, stated justification.

## Strict content / data rules

Portfolio copy and facts come **only** from verified typed data, the owner's edits in the admin, or explicit user-provided updates.

**NEVER invent:**

- employers
- employment dates or start dates
- internships
- projects
- technologies
- skills
- achievements
- metrics
- awards
- responsibilities
- team sizes, revenue, user counts, or similar claims

If data is missing, leave it missing. Do not create plausible filler.

Role titles use **Software Engineer** / **AI Platform Engineer**.  
“Software development” may still describe the domain of work — do not blindly replace every occurrence.

The Next.js circular **N** badge is local development tooling. Do not style around it, hide it with CSS hacks, or treat it as site design.

## Change discipline

- Make small, targeted changes.
- Do not install packages unless required for the requested work.
- Do not redesign UI unless specifically asked.
- Do not implement future roadmap / checklist items automatically.
- Do not expand scope past the current approved phase.
- **Visual approval is required before advancing phases.** Lint/build success is not visual approval.

## Phase gates

| Phase | Scope |
|-------|--------|
| A–E | Reset, design system, hero, Identity, Experience (done; pre-redesign) |
| 1 | Face-graph hero (living graph + pointer scatter) |
| 2 | Workbench: draggable pieces + snap-back |
| 3 | Scroll morph: graph re-forms into section shapes |
| 4 | Builds → Arsenal → Uplink content, as workbench pieces |
| 5 | Chrome / navigation rework |
| 6 | Responsive + a11y + performance pass |

## Anti-template rules

Do **not** ship:

- Matrix rain, neon purple cyberpunk, permanent scanlines/CRT, constant shake
- Fake terminal-everywhere, *generic* particle/Three.js blob/globe backgrounds (the portrait graph is specific to the owner and is allowed)
- Glassmorphism card grids, bento grids, six identical project cards
- Skill percentage bars or circular skill meters
- Generic navbar + hero + cards developer-template layout
- WebGL/Three.js unless a specific visual need beats HTML/CSS

If the design starts looking like a ThemeForest/Webflow template, stop and reconsider.

## Motion / performance

- Prefer transforms/opacity; never drive animation loops with React `setState`.
- Respect `prefers-reduced-motion` (see `src/lib/motion.ts`).
- Animation loops run on canvas/typed arrays or CSS; pause when offscreen. Keep 60fps on a mid-range laptop and stay usable on phones.

## Verification

- After substantive changes: `npm run lint`, `npm run typecheck`, and/or `npm run build`.
- Confirm `/` loads. Do not treat checks as visual sign-off.
