# AGENTS.md

## Commit and push policy

- Commit and push after every small, self-contained change. Do not batch unrelated fixes.
- One logical change per commit. Keep commits reviewable and reversible.
- Push to `origin main` immediately after each commit; never leave work sitting locally.
- Never force-push shared history.

## Before pushing

Run these and fix any failures:

```sh
pnpm exec biome check --write src
pnpm exec tsc --noEmit
```

## Heavy operations

- Never run `pnpm build` unless the user explicitly tells you to in the current conversation. Shipping small commits is more important than local production builds.
- Never deploy to Cloudflare Workers or toggle the `SUCCESSFUL_BUILD` deployment variable unless the user explicitly asks. Only set `SUCCESSFUL_BUILD=true` after `pnpm lint` and `pnpm build` both pass with zero errors.
- Do not run Playwright tests (`pnpm exec playwright test`) or any other heavy end-to-end/browser suites unless explicitly instructed. They consume significant CPU/RAM and require the user to make room first.
- When you finish a test or preview session, stop every background dev server, browser, and container you started.

## Kylrix integration

- Use the Kylrix MCP server (`mcp__kylrix__*`) instead of the `kylrix` CLI for workspace operations such as ideas, goals, notes, and tracking Nulrix progress. The CLI remains only where a repo script explicitly invokes it (for example `scripts/env-run.mjs`).
- Keep the `Nulrix Technical Specification` idea in the `nulrix` Kylrix workspace up to date through MCP when shipped status or architecture changes.

## Project conventions

- Use pnpm only. Never run npm or yarn.
- TanStack Start + React 19. Design tokens live in `src/styles.css`; shared primitives in `src/components/ui.tsx`.
- Keep secret keys (nsec, API keys) out of commits, prompts, and external services.
- License is AGPL-3.0.
