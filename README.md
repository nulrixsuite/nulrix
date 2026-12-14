# Nulrix

Web application built with [TanStack Start](https://tanstack.com/start) (React), Tailwind CSS v4, and Biome.

## Requirements

- Node.js 22.12+
- pnpm
- Kylrix CLI, authenticated with `kylrix login`

## Environment

Project secrets live in a Kylrix vault bundle. `.env.local` holds only
`SECRETS_ID=...`; every script that needs secrets runs under
`kylrix env run -- <command>`, which decrypts the bundle into the child
process without writing values to disk. `pnpm dev` already does this.

Use `pnpm env:pull` when you need a plaintext `.env` locally (gitignored), and
`pnpm env:push` to rewrite `.env` back to names plus the `SECRETS_ID`
reference. The CLI key is `SECRETS_ID`; `.env.local` may also carry
`SECRET_ID` for tooling that expects the shorter name.

The checked-in `.env.example` lists the bundle's variable names. The Turso URI
key is spelled `TURSO_DATABSE_URI` in the existing bundle.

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
| `pnpm db:migrate:remote` | Apply migrations to the Turso bundle database |
| `pnpm db:generate` | Generate a migration from schema changes |
| `pnpm env:pull` | Write a plaintext `.env` from the Kylrix bundle |
| `pnpm env:push` | Push `.env` to Kylrix and rewrite it to names only |
| `pnpm lint`     | Lint with Biome                   |
| `pnpm format`   | Format with Biome                 |
| `pnpm check`    | Run Biome lint and format checks  |

## Production

Runtime secrets come from the Kylrix bundle and are uploaded with
`pnpm run deploy`:

- `TURSO_DATABSE_URI` / `TURSO_DATABASE_TOKEN` — the libSQL database and its
  auth token.
- `BETTER_AUTH_SECRET` — 32+ random bytes for session signing.
- `NOWPAYMENTS_API` / `NOWPAYMENTS_IPN`, `NULRIX_MEK`.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` and `GITHUB_CLIENT_ID` /
  `GITHUB_CLIENT_SECRET` — social sign-in. Set `GOOGLE_REDIRECT_URI` and
  `GITHUB_REDIRECT_URI` when the registered callback differs from
  `$BETTER_AUTH_URL/api/auth/callback/{google,github}`.
- `AGENTID_CLIENT` / `AGENTID_SECRET` — "Continue with AgentID" through Better
  Auth Generic OAuth. Register `$BETTER_AUTH_URL/api/auth/callback/agentid` in
  the AgentID console.

Providers stay disabled until their credentials are present, so local setups
can run without them. `BETTER_AUTH_URL` is a plain Worker var in
`cloudflare.config.ts` and must match the public origin. Health checks hit `GET /api/health` (503 when libSQL cannot
answer). Migrations run against Turso with `pnpm db:migrate:remote`.

Operational notes:

- API keys are limited to 120 requests per minute through the Cloudflare Rate
  Limiting binding, with an in-process fallback when the binding is absent.
- Creating intents, invoices, payment links, payouts, keys, agents, and mesh
  posts honors an `Idempotency-Key` header. Replays return the first response for 24 hours and
  set `idempotent-replayed: true`. JSON request bodies on `/api/v1` are capped
  at 32 KB.
- Workspace mutations append to a Turso `workspace_event` outbox. The dashboard
  subscribes to `GET /api/events` (cookie session, `text/event-stream`) and
  refreshes its snapshot as events arrive. Event rows older than seven days are
  pruned when a stream connects. The same mutations also write the audit trail
  shown in Settings → Recent activity.
- Email verification and password reset need a mail provider and are not wired
  yet. Users can change their password from Settings.
- Passkeys require HTTPS in production; browsers exempt only `localhost`.
- API and server function requests emit one JSON line each on stdout (`msg:
  "request"` or `"request_failed"`). Ship stdout to your log collector.
- Cookie-backed server function calls are rejected unless `Sec-Fetch-Site`,
  `Origin`, or `Referer` matches the app origin. Bearer-key API routes are
  unaffected.
- Wallet invoices can generate hosted NOWPayments links. Set the provider IPN
  URL to `https://<origin>/api/webhooks/nowpayments`; unsigned or tampered
  callbacks are rejected with 401. Without `NOWPAYMENTS_API` and
  `NOWPAYMENTS_IPN`, invoices stay on manual settlement.

## Cloudflare Workers

The app targets Cloudflare Workers through `@cloudflare/vite-plugin` and the
`cf` CLI. The Worker is named `app` and runs at
https://app.nulrix.workers.dev. `cloudflare.config.ts` declares the Worker,
its secret bindings, and the `BETTER_AUTH_URL` text binding. Local development
runs in the Workers runtime, so Turso is used there too.

```sh
pnpm db:migrate:remote
pnpm run deploy     # builds, deploys, and uploads vault secrets
```

`.github/workflows/deploy.yml` deploys on every push to `main` without touching
secrets. Add these repository secrets:

- `CLOUDFLARE_API` — API token with Workers Scripts:Edit.
- `CLOUDFLARE_ACCOUNT_ID`
- `TURSO_DATABSE_URI`
- `TURSO_DATABASE_TOKEN`

Runtime secrets (`BETTER_AUTH_SECRET`, Turso, NOWPayments, and `NULRIX_MEK`)
stay in the Kylrix bundle and are uploaded by `pnpm run deploy` through
`cf deploy --secrets-file`.

## Structure

- `src/routes` — file-based routes; `__root.tsx` is the app shell
- `src/routes/api` — REST handlers (`/api/v1`, `/api/auth`, `/api/health`)
- `src/server` — auth, database, schema, and server functions
- `drizzle` — generated SQL migrations
- `src/router.tsx` — router setup
- `src/styles.css` — Tailwind entry point

## License

[AGPL-3.0](LICENSE)
