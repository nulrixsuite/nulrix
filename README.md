# Nulrix

Web application built with [TanStack Start](https://tanstack.com/start) (React), Tailwind CSS v4, and Biome.

## Requirements

- Node.js 22.12+
- pnpm

## Development

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

## Scripts

| Command         | Description                       |
| --------------- | --------------------------------- |
| `pnpm dev`      | Start the dev server              |
| `pnpm build`    | Build for production              |
| `pnpm preview`  | Preview the production build      |
| `pnpm db:migrate` | Apply pending migrations        |
| `pnpm db:generate` | Generate a migration from schema changes |
| `pnpm lint`     | Lint with Biome                   |
| `pnpm format`   | Format with Biome                 |
| `pnpm check`    | Run Biome lint and format checks  |

## Production

1. Copy `.env.example` and set:
   - `BETTER_AUTH_SECRET` — 32+ random bytes for session signing.
   - `BETTER_AUTH_URL` — the public HTTPS origin (passkeys bind to this host).
   - `DATABASE_URL` — a libSQL/Turso URL; `DATABASE_AUTH_TOKEN` when hosted.
2. `pnpm install && pnpm build`
3. `pnpm db:migrate`
4. Run `node dist/server/server.js` behind TLS and point health checks at
   `GET /api/health` (503 when libSQL cannot answer).

Operational notes:

- API keys are limited to 120 requests per minute using in-process memory.
  Run one instance per database or add a shared limiter before scaling out.
- Email verification and password reset need a mail provider and are not wired
  yet. Users can change their password from Settings.
- Passkeys require HTTPS in production; browsers exempt only `localhost`.
- API and server function requests emit one JSON line each on stdout (`msg:
  "request"` or `"request_failed"`). Ship stdout to your log collector.
- Cookie-backed server function calls are rejected unless `Sec-Fetch-Site`,
  `Origin`, or `Referer` matches the app origin. Bearer-key API routes are
  unaffected.

## Structure

- `src/routes` — file-based routes; `__root.tsx` is the app shell
- `src/routes/api` — REST handlers (`/api/v1`, `/api/auth`, `/api/health`)
- `src/server` — auth, database, schema, and server functions
- `drizzle` — generated SQL migrations
- `src/router.tsx` — router setup
- `src/styles.css` — Tailwind entry point

## License

[AGPL-3.0](LICENSE)
