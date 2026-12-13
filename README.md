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
| `pnpm lint`     | Lint with Biome                   |
| `pnpm format`   | Format with Biome                 |
| `pnpm check`    | Run Biome lint and format checks  |

## Structure

- `src/routes` — file-based routes; `__root.tsx` is the app shell
- `src/router.tsx` — router setup
- `src/styles.css` — Tailwind entry point

## License

[AGPL-3.0](LICENSE)
