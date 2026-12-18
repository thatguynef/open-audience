#!/bin/sh
# Serves the app for the browser tests from a fresh copy of this checkout, so
# they start on an empty database and never touch .cloudflare/state or the
# treg token in .dev.vars. Reads go to the fake treg (src/server/fakeTreg.ts).
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
copy=$tmp/open-audience
mkdir -p "$copy"
# The dev server's own children (vite) outlive a stopped parent: stop them all, and drop the copy.
cleanup() {
  pkill -f "$copy/" 2>/dev/null || true
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
cd "$root"
git ls-files -co --exclude-standard -z | rsync -a --from0 --files-from=- ./ "$copy/"
printf 'TREG_API_TOKEN=e2e\n' > "$copy/.dev.vars"
cd "$copy"
pnpm install --offline --frozen-lockfile --silent
pnpm exec everyapp dev --port "${E2E_PORT:-8790}" &
wait $!
