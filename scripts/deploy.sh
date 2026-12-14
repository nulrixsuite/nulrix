#!/usr/bin/env sh
set -eu

export CLOUDFLARE_API_TOKEN="${CLOUDFLARE_API_TOKEN:-${CLOUDFLARE_API:-}}"
if [ -z "$CLOUDFLARE_API_TOKEN" ]; then
	echo "Missing CLOUDFLARE_API. Run this under kylrix env run." >&2
	exit 1
fi

pnpm build
pnpm exec wrangler deploy
