#!/bin/bash
# Build the website from the committed code into one file for the server: build.sh <out.tar.gz>
# Needs the repo's node_modules. Runs in Git Bash, WSL, macOS and Linux.
set -euo pipefail
OUT="${1:?output file required}"
case "$OUT" in /*) ;; *) OUT="$PWD/$OUT" ;; esac
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
COMMIT="$(git -C "$ROOT" rev-parse HEAD)"
WORK="$(mktemp -d)"
SRC="$WORK/src"
LINK="$SRC/node_modules"
windows() { case "$(uname -s)" in MINGW*|MSYS*) return 0 ;; esac; return 1; }
clean() {
  # The link first and on its own: deleting through it would empty the real node_modules.
  if windows; then [ ! -e "$LINK" ] || cmd //c rmdir "$(cygpath -w "$LINK")"; else rm -f "$LINK"; fi
  [ -e "$LINK" ] || rm -rf "$WORK"
}
trap clean EXIT

(cd "$ROOT/services/site" && npm test --silent)
# A clean copy with the line endings as committed, not as Windows writes them.
mkdir "$SRC"
git -C "$ROOT" -c core.autocrlf=false -c core.eol=lf archive "$COMMIT" | tar -C "$SRC" -xf -
MODULES="$(cd "$ROOT/node_modules" && pwd -P)"
if windows; then cmd //c mklink //J "$(cygpath -w "$LINK")" "$(cygpath -w "$MODULES")" >/dev/null; else ln -s "$MODULES" "$LINK"; fi
(cd "$SRC" && set -a && . services/site/deploy/build.env && set +a && npm run build)
[ -f "$SRC/build/index.html" ] && [ -f "$SRC/build/beginner.html" ] || { echo "the build is not complete"; exit 1; }

STAGE="$WORK/stage"
mkdir -p "$STAGE/app/node_modules" "$STAGE/build"
tar -C "$SRC" -cf - middleware.js api lib services/site/src services/site/tools | tar -C "$STAGE/app" -xf -
echo '{"type": "module", "private": true}' > "$STAGE/app/package.json"
# What the AI is told about the kit, from the same code as the pages.
(cd "$SRC" && node services/site/tools/kit-text.cjs) > "$STAGE/app/lib/wish/kit.txt"
grep -q '^{' "$STAGE/app/lib/wish/kit.txt" || { echo "the kit text is not complete"; exit 1; }
cp -rL "$MODULES/jose" "$STAGE/app/node_modules/jose"
cp -r "$SRC/services/site/deploy" "$STAGE/deploy"
# What settings.sh runs as root. Its own copy, because app/ also comes from GitHub without deploy.sh.
mkdir "$STAGE/deploy/app"
tar -C "$SRC" -cf - lib/waitlist services/site/tools | tar -C "$STAGE/deploy/app" -xf -
cp "$STAGE/app/package.json" "$STAGE/deploy/app/package.json"
echo "$COMMIT" > "$STAGE/deploy/commit"
# Source maps stay here; they are not public on Vercel either.
tar -C "$SRC/build" --exclude='*.map' -cf - . | tar -C "$STAGE/build" -xf -
# www.tinkerbit.io/version.txt: which commit is live
cp "$STAGE/deploy/commit" "$STAGE/build/version.txt"
tar -C "$STAGE" -czf "$OUT" app build deploy
echo "packed $(find "$STAGE/build" -type f | wc -l) files, $(du -m "$OUT" | cut -f1) MB: $OUT"
