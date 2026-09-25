<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Agent guidelines — RAGINGSCOUT97 // System Interface

## Creative direction

- Brand: **RAGINGSCOUT97** — Software Engineer / AI Platform Engineer.
- Concept: experimental system interface — premium dark editorial + controlled glitch events.
- Glitch is an **event**, not permanent decoration (~80% clean / ~20% rare corruption).
- Single continuous page experience. System nav codes: `00 / ROOT` … `05 / UPLINK`.

## Follow the architecture

- Prefer `src/app`, `src/components`, `src/features`, `src/data`, `src/lib`, `src/types`.
- Keep portfolio content in typed data under `src/data`, not hardcoded in UI.
- System chrome: `src/components/system`. Sections: `src/components/sections`.
- Glitch / boot features: `src/features/glitch`, `src/features/boot`.
- Do not replace working systems without a clear, stated justification.

## Strict content / data rules

Portfolio copy and facts come **only** from verified typed data (or explicit user-provided updates).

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
| A | Clean reset + architecture (done on this branch) |
| B | Design system + typography + global shell |
| C | Hero only (+ short boot) |
| D–H | Identity → Experience → Builds → Arsenal → Uplink |
| I | Transitions / glitch / interaction |
| J | Responsive + a11y + performance |

## Anti-template rules

Do **not** ship:

- Matrix rain, neon purple cyberpunk, permanent scanlines/CRT, constant shake
- Fake terminal-everywhere, generic particle/Three.js blob/globe backgrounds
- Glassmorphism card grids, bento grids, six identical project cards
- Skill percentage bars or circular skill meters
- Generic navbar + hero + cards developer-template layout
- WebGL/Three.js unless a specific visual need beats HTML/CSS

If the design starts looking like a ThemeForest/Webflow template, stop and reconsider.

## Motion / performance

- Prefer transforms/opacity; never drive animation loops with React `setState`.
- Respect `prefers-reduced-motion` (see `src/lib/motion.ts`).
- Idle UI should stay mostly calm; corruption is rare and decays.

## Verification

- After substantive changes: `npm run lint`, `npm run typecheck`, and/or `npm run build`.
- Confirm `/` loads. Do not treat checks as visual sign-off.
