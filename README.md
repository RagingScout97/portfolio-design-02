# RAGINGSCOUT97 // System Interface

Portfolio for **RAGINGSCOUT97**: Software Engineer / AI Platform Engineer.

- Site: https://www.ragingscout97.in
- Admin: https://admin.ragingscout97.in (also `/admin` on the site)
- Content API: https://portfolio-api.ragingscout97.in/api/health

The site is one continuous dark page with hand-built canvas animations. All of its text and
data can be edited from the admin, and changes go live within seconds without a redeploy.

## How it fits together

```
 Visitor ──► Vercel (Next.js site) ──fetch, cached──► Cloudflare ──tunnel──► Phone (Termux)
                                                                          └─ Hono API + SQLite
 You ──► admin.ragingscout97.in ──login / save──► same API ──"revalidate"──► Vercel refreshes the page
                                                       └─ nightly backups ──► private GitHub repo
```

## Tech stack, and what each piece does

### Website: `src/`

| Tech                                   | Used for                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| **Next.js 16** (App Router, Turbopack) | Pages, server rendering, caching, the `/api/revalidate` route                         |
| **React 19**                           | UI components (server components fetch content, client components handle interaction) |
| **TypeScript**                         | Everything, in strict mode                                                            |
| **Tailwind CSS 4** + CSS variables     | Layout and design tokens (colours, fonts) in `globals.css`                            |
| **Canvas 2D API** (no libraries)       | All animations: the graph cat, the scroll "assemble" effect, the untangle game        |
| **next/font** (Syne, IBM Plex Mono)    | Display and monospace type, self-hosted                                               |
| **zod 4**                              | Validates content (shared with the API and the admin form)                            |

Main folders:

- `src/app/(site)`: the public site. `src/app/(admin)/admin` is the admin app. `src/app/api/revalidate` is the cache-refresh hook.
- `src/components/sections`: page sections (Hero, Identity, Experience, Playground, Uplink …).
- `src/components/system`: the "system" chrome (rail, navigator, status labels).
- `src/features/creature`: the interactive graph cat in the hero (see below).
- `src/features/assemble`: blocks build in from a node mesh as you scroll, and break apart at the top.
- `src/features/games`: the Untangle puzzle game.
- `src/features/face`, `glitch`, `boot`: the portrait graph, glitch accents and the boot sequence.
- `src/features/admin`: the admin UI (login, form editor, JSON editor, version history).
- `src/lib/content.ts`: `getContent()`, the single place the site reads content from.
- `src/data`: the original content, used as the seed and as the fallback if the API is unreachable.

### Admin: `src/features/admin`

Part of the same Next.js app, served on its own subdomain. The edit form is **generated
automatically from the API's zod schemas** (`z.toJSONSchema`), so the form, the browser check and the
server check always agree. It has form and raw-JSON modes, version history with one-click restore,
and conflict protection if the same section is edited in two tabs.

### Content API: `server/`

| Tech                              | Used for                                                           |
| --------------------------------- | ------------------------------------------------------------------ |
| **Node.js 24**                    | Runtime. Runs `.ts` files directly, with no build step             |
| **Hono**                          | Small, fast HTTP framework: routes, CORS, CSRF, secure headers     |
| **node:sqlite** (built into Node) | Database. One file, no separate DB server                          |
| **zod 4**                         | Validates every save against the content schemas                   |
| **scrypt** (`node:crypto`)        | Password hashing. Sessions use httpOnly cookies with hashed tokens |

Content is stored as versioned JSON per section, and every save keeps the previous version.
See [server/README.md](server/README.md) for endpoints, security and backups.

### Hosting and infrastructure (all free)

| Service                    | Used for                                                                 |
| -------------------------- | ------------------------------------------------------------------------ |
| **Vercel**                 | Hosts the Next.js site and admin. Every push to `main` auto-deploys      |
| **Samsung phone + Termux** | Runs the content API 24/7 (supervisor script, auto-start on boot)        |
| **Cloudflare Tunnel**      | Gives the phone a public HTTPS address without a static IP or open ports |
| **Cloudflare DNS**         | DNS for `ragingscout97.in` (domain registered at GoDaddy)                |
| **GitHub**                 | Code. The phone also pushes nightly content backups to a private repo    |

### How an edit reaches the site

1. You save in the admin. The API validates it, stores a new version in SQLite, and returns.
2. The API calls `www.ragingscout97.in/api/revalidate` with a shared secret.
3. Next.js drops its cached content, so the next visit fetches fresh data and the page updates.
4. Safety net: the cache also refreshes every 60 s. If the phone is offline, the last good page keeps being served.

## The graph cat (hero)

`src/features/creature`: a cat drawn as a wireframe graph that you can pet, poke, boop and annoy.
It is all plain Canvas 2D and typed arrays, with no animation libraries and no WebGL.

- `anatomy.ts`: the body as a graph. A sphere of latitude/longitude nodes, plus eyes, irises, nose, mouth, ears, whiskers and tail. `shapeFace` reshapes the face each frame from expression settings (eyes open, happy, angry, pupil slits …).
- `behavior.ts`: the "brain". It reads the pointer (distance, speed, clicks, hold) and picks a mood or action (happy, sleepy, sulk, boop, hiss, attack, eat your cursor …). Each expression setting **eases toward its target** a fraction per frame, so moods blend instead of snapping.
- `GraphCreature.tsx`: physics and drawing. Every node is a **spring** pulled toward its home position, with **damping**; the pointer pushes nodes away, and clicks send shockwaves. The head turns with a simple 3D rotation (yaw/pitch) and perspective projection, and back-facing edges are drawn fainter.

Why it's smooth:

- One `requestAnimationFrame` loop, and **no React state** inside it, so React never re-renders per frame.
- Positions and velocities live in `Float32Array`s: fast, with no garbage collection pauses.
- Edges are batched into a few `beginPath`/`stroke` calls instead of one per line.
- Springs, damping and per-frame easing give natural overshoot and settle.
- Canvas is scaled for the screen's pixel ratio (capped at 2×). The loop stops when the canvas is off-screen (`IntersectionObserver`).
- `prefers-reduced-motion` gets a single still frame.

## Adding projects from GitHub (`portfolio.json`)

Admin → Projects → **Import from GitHub** lists your public repos. Tick some and click **Add**, then
**Save & publish**. **Sync imported** refreshes projects you've already added.

To control how a repo shows on the site, copy [`templates/portfolio.json`](templates/portfolio.json)
into the repo's root and edit it:

```json
{
  "$schema": "https://www.ragingscout97.in/portfolio.schema.json",
  "name": "Project name as shown on the site",
  "year": "2026",
  "statement": "One or two sentences: what it is and what is interesting about it.",
  "tech": ["TypeScript", "React"],
  "demo": "https://example.com",
  "show": true
}
```

- Every field is optional. Anything missing comes from GitHub: the repo name, its creation year,
  description, language and topics, and its Website field.
- `tech` names that match a skill in Admin → Skills light up in the Arsenal skill tree.
- `"show": false` hides the repo from the import list.
- The `$schema` line gives autocomplete and checks in VS Code.
- The admin reads the file from the repo's default branch. A broken file is flagged in the import list.

This repo's own [`portfolio.json`](portfolio.json) is a working example.

## Scripts

Site (repo root):

- `npm run dev`: development server
- `npm run build`: production build
- `npm run lint`: ESLint
- `npm run typecheck`: TypeScript (`tsc --noEmit`)
- `npm run format`: Prettier

API (`server/`, Node 24):

- `npm start`: run the API locally
- `npm test`: API tests
- `npm run typecheck`
- `npm run seed:export`: regenerate `seed/content.json` from `src/data`

## Branches

- `main`: live. Vercel deploys it, and the phone pulls `server/` from it.
- Feature branches: `feat/*`, `portfolio-system-glitch`.

## Working on it

Design direction, content rules (never invent facts) and phase gates are in [AGENTS.md](AGENTS.md).
