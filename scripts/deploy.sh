#!/usr/bin/env sh
set -eu

export CLOUDFLARE_API_TOKEN="${CLOUDFLARE_API_TOKEN:-${CLOUDFLARE_API:-}}"
if [ -z "$CLOUDFLARE_API_TOKEN" ]; then
	echo 'Missing CLOUDFLARE_API. Run this through `pnpm deploy` (scripts/env-run.mjs).' >&2
	exit 1
fi

secret_file="$(mktemp "${TMPDIR:-/tmp}/nulrix-secrets.XXXXXX")"
trap 'rm -f "$secret_file"' EXIT INT TERM

node -e '
const keys = [
	"BETTER_AUTH_SECRET",
	"TURSO_DATABSE_URI",
	"TURSO_DATABASE_TOKEN",
	"NOWPAYMENTS_API",
	"NOWPAYMENTS_IPN",
	"NULRIX_MEK",
	"GOOGLE_REDIRECT_URI",
	"GOOGLE_CLIENT_ID",
	"GOOGLE_CLIENT_SECRET",
	"GITHUB_REDIRECT_URI",
	"GITHUB_CLIENT_ID",
	"GITHUB_CLIENT_SECRET",
	"AGENTID_CLIENT",
	"AGENTID_SECRET",
];
const out = {};
for (const key of keys) {
	const value = process.env[key];
	if (value) out[key] = value;
}
process.stdout.write(JSON.stringify(out));
' > "$secret_file"

pnpm exec cf deploy --secrets-file "$secret_file"
