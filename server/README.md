# portfolio-api

Content API for ragingscout97.in. The admin site edits content here; the public site
reads it (cached on Vercel, refreshed on save). Runs on the 24/7 phone (Termux) behind
a Cloudflare Tunnel at `https://portfolio-api.ragingscout97.in`.

- **Stack:** Node 24 (runs `.ts` directly, no build), Hono, built-in `node:sqlite`, zod.
- **Data:** one SQLite file (`data/portfolio.db`). Each section is a validated JSON
  document; every save is kept as a version for history and rollback.
- **First boot:** imports `seed/content.json`, generated from the site's `src/data`
  via `npm run seed:export`.

## Run

```sh
cp .env.example .env   # fill ADMIN_PASSWORD, REVALIDATE_SECRET
npm install
npm start              # http://127.0.0.1:8082
npm test
```

## Endpoints

| Method | Path | Auth |
|---|---|---|
| GET | `/api/health` | – |
| GET | `/api/content` · `/api/content/:section` | – |
| POST | `/api/auth/login` · `/api/auth/logout` · GET `/api/auth/me` | – |
| GET | `/api/admin/sections` | session |
| GET / PUT | `/api/admin/content/:section` (PUT body: `{ data, expectedVersion? }`) | session |
| GET | `/api/admin/content/:section/versions[/:id]` | session |
| POST | `/api/admin/content/:section/versions/:id/restore` | session |

Sections: `profile, identity, interests, experience, history, education, navigation, projects, skills, social`.

## Security notes

- Binds to `127.0.0.1` only; the tunnel is the sole way in.
- Password hashed with scrypt; session token is a random 256-bit value stored as a SHA-256 hash, sent as an httpOnly `SameSite=Lax` cookie.
- Failed logins are rate-limited per IP (`cf-connecting-ip`).
- CORS and CSRF checks allow only `CORS_ORIGINS`. Links are restricted to http(s)/mailto/#/ paths.
- Reset a password: `printf %s "$NEW" | npm run set-password -- admin`.

## Backups

Nightly (and 60 s after start): a SQLite copy in `data/backups/` (newest 14 kept) and a JSON
export in `data/export/` — `content.json` (same shape as `seed/content.json`) and `history.json`
(every saved version). No admin or session data is exported.

If `BACKUP_HOOK` is set, it runs afterwards with the export dir as its argument. On the phone it is
`deploy/termux/offsite-backup.sh`, which commits the export to a private GitHub repo using a
repo-only deploy key (`~/projects/portfolio-api/offsite-key`).

**Restore:** stop the API, move the DB aside, copy the backup's `content.json` to `seed/content.json`,
start the API (an empty DB is seeded from it). Or copy a `data/backups/*.db` file over `DB_PATH`.
