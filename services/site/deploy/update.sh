#!/bin/bash
# Put the newest website from GitHub live. tinkerbit-site-update.timer runs this every two minutes, as root.
# GitHub builds every push to main (.github/workflows/beginner-micropython.yml) and leaves two files at the
# release "site-live": site.txt with one line, "<commit> <sha256> <bytes>", and site.tar.gz.
# Only the website's own code and files are taken from there, and they run without rights. This script, the
# installer and the settings of nginx and systemd come only from deploy.sh: a push cannot change the server itself.
set -euo pipefail
BASE="${SITE_BASE:-/opt/tinkerbit-site}"
FEED="${SITE_FEED:-https://github.com/basheerbk/coder-gui/releases/download/site-live}"
INSTALL="${SITE_INSTALL:-$BASE/current/deploy/install.sh}"
SEEN="$BASE/update/seen" # the last package: "<sha256> <tries> <done|failed>"
TRIES=3
MAX=$((300 * 1024 * 1024))
log() { echo "[update] $*"; }

case "$FEED" in
  https://*) PROTO='=https' ;;
  http://127.0.0.1:*) PROTO='=http' ;;
  *) log "not a safe address: $FEED"; exit 1 ;;
esac
get() { curl -fsSL --proto "$PROTO" --connect-timeout 15 "$@"; }
mkdir -p "$BASE/update"

# Nothing there yet, or GitHub is just replacing it: the next round comes in two minutes.
LINE="$(get --max-time 30 --max-filesize 1000 "$FEED/site.txt" 2>/dev/null)" || exit 0
read -r COMMIT SUM BYTES _ <<<"$LINE"
if ! [[ "$COMMIT" =~ ^[0-9a-f]{40}$ && "$SUM" =~ ^[0-9a-f]{64}$ && "$BYTES" =~ ^[1-9][0-9]{0,9}$ ]]; then
  log "site.txt is not as expected"
  exit 1
fi

LAST='' N=0 STATE=''
if [ -f "$SEEN" ]; then read -r LAST N STATE <"$SEEN" || true; fi
if [ "$LAST" != "$SUM" ]; then
  N=0
elif [ "$STATE" = done ] || [ "$N" -ge "$TRIES" ]; then
  exit 0
fi
if [ "$COMMIT" = "$(cat "$BASE/current/build/version.txt" 2>/dev/null || true)" ]; then
  echo "$SUM $N done" >"$SEEN"
  exit 0
fi

WORK="$(mktemp -d "$BASE/update/new.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
N=$((N + 1))
if [ "$BYTES" -gt "$MAX" ]; then
  echo "$SUM $TRIES failed" >"$SEEN"
  log "${COMMIT:0:12} is too large ($BYTES bytes)"
  exit 1
fi
if ! get --max-time 600 --max-filesize "$MAX" -o "$WORK/site.tar.gz" "$FEED/site.tar.gz"; then
  log "could not download ${COMMIT:0:12}; trying again in two minutes"
  exit 0
fi
echo "$SUM $N failed" >"$SEEN"
if [ "$(sha256sum <"$WORK/site.tar.gz" | cut -d' ' -f1)" != "$SUM" ]; then
  log "the package is not the one site.txt describes (try $N of $TRIES)"
  exit 1
fi
log "installing ${COMMIT:0:12}"
if ! bash "$INSTALL" --pages-only "$WORK/site.tar.gz"; then
  log "${COMMIT:0:12} was not installed (try $N of $TRIES); the old version stays"
  exit 1
fi
echo "$SUM $N done" >"$SEEN"
log "${COMMIT:0:12} is live"
