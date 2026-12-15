# @nulrix/cli

Official command-line client for Nulrix.

```sh
pnpm add -g @nulrix/cli
nulrix login --host https://app.nulrix.workers.dev --key nrx_live_...
nulrix whoami
nulrix plans
nulrix inbox send --to npub1… --subject "Weekly brief" --payload "probe"
nulrix apps create --name "Brief Bot" --description "Queues weekly briefs"
nulrix apps publish --manifest nulrix.app.json
```

The CLI stores its host and API key in `~/.config/nulrix/config.json` with mode
0600, or reads `NULRIX_HOST` / `NULRIX_API_KEY`. It never prints stored keys.
Use `--json` on any command for scriptable output.
