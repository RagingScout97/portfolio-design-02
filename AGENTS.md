<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Agent guidelines — Portfolio Design 02

## Follow the existing architecture

- Prefer `src/app`, `src/components`, `src/features`, `src/data`, `src/lib`, `src/types`.
- Keep portfolio content in typed data files under `src/data`, not hardcoded inside components.
- Put WebGL portrait work under `src/features/face`.
- Do not replace working systems without a clear, stated justification.

## Change discipline

- Make small, targeted changes.
- Do not install packages unless they are required for the requested work.
- Do not redesign UI unless specifically asked.
- Do not implement future roadmap / checklist items automatically.
- Do not expand scope into extra pages, features, or “nice to have” polish.

## WebGL / face work

- Prioritize measurable performance (frame time, draw calls, memory).
- Never represent individual particles as React components or DOM elements.
- Never drive the animation loop with React `setState`.
- Prefer Three.js objects, refs, typed arrays, uniforms, and shaders.
- Never hide a real image underneath particles and claim it is a particle portrait.

## Verification

- After substantive changes, run the appropriate checks: `npm run lint`, `npm run typecheck`, and/or `npm run build`.
- For `/face-lab` work, confirm the route still loads and the Canvas initializes.

## Docs

- Face lab notes: `docs/FACE_LAB.md`
