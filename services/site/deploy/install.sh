#!/bin/bash
# Install one release of the website on the server and switch to it. As root: install.sh [--pages-only] site.tar.gz
# Sets up what is missing first, so the first release needs nothing else. It changes nothing of
# TinkerBit Cloud or the other sites here. If the new release does not start, the old one stays.
# --pages-only (update.sh, packages from GitHub): takes only the website's code and files, which run without rights.
# Everything that root or nginx reads stays as the last deploy.sh left it.
set -euo pipefail
PAGES_ONLY=
if [ "${1:-}" = --pages-only ]; then PAGES_ONLY=1; shift; fi
PKG="${1:?release file required}"
BASE=/opt/tinkerbit-site
ETC=/etc/tinkerbit-site
NODE=/opt/tinkerbit-iot/node/bin/node
CONF=/etc/nginx/conf.d/tinkerbit-site.conf
SNIPPET=/etc/nginx/tinkerbit-site/ask-site.conf
KEEP=5
log() { echo "[site] $*"; }
die() { echo "[site] ERROR: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "run as root (sudo)"
[ -x "$NODE" ] || die "no Node at $NODE (it comes with TinkerBit Cloud)"
[ "$(df -Pm / | awk 'NR==2{print $4}')" -ge 1024 ] || die "less than 1 GB free"
[ -z "$PAGES_ONLY" ] || [ -f "$BASE/current/deploy/install.sh" ] || die "the first release comes with deploy.sh"
exec 9>/run/tinkerbit-site-install.lock
flock -w 300 9 || die "another release is being installed"

# ---- once
id tinkerbit-site >/dev/null 2>&1 || useradd --system --user-group --no-create-home --home-dir /var/lib/tinkerbit-site --shell /sbin/nologin tinkerbit-site
install -d -m 0755 "$BASE" "$BASE/releases" "$BASE/bin" /etc/nginx/tinkerbit-site
install -d -m 0750 -o root -g tinkerbit-site "$ETC"

NEW="$BASE/releases/$(date -u +%Y%m%dT%H%M%SZ)"
install -d -m 0755 "$NEW"
if [ -n "$PAGES_ONLY" ]; then
  # A link in the package could make nginx send any file of the server.
  if ! tar -xzf "$PKG" -C "$NEW" --no-same-owner --no-same-permissions app build \
    || [ -n "$(find "$NEW" ! -type f ! -type d -print -quit)" ] || [ ! -s "$NEW/build/version.txt" ]; then
    rm -rf "$NEW"
    die "the package is not a website; nothing was changed"
  fi
  cp -a "$(readlink -f "$BASE/current")/deploy" "$NEW/deploy"
else
  tar -xzf "$PKG" -C "$NEW" --no-same-owner
fi
chmod -R u=rwX,go=rX "$NEW"
chmod 0755 "$NEW"/deploy/*.sh

if [ ! -f "$ETC/env" ]; then
  log "first time: writing $ETC/env"
  (umask 077; { cat "$NEW/deploy/env.example"; grep -E '^AUTH_SECRET=.{32,}' /etc/tinkerbit-iot/env; } > "$ETC/env.new") \
    || { rm -f "$ETC/env.new"; die "no AUTH_SECRET in /etc/tinkerbit-iot/env"; }
  chown root:tinkerbit-site "$ETC/env.new"
  chmod 0640 "$ETC/env.new"
  mv "$ETC/env.new" "$ETC/env"
fi
if [ ! -e "$ETC/tls/fullchain.pem" ]; then
  log "first time: a stand-in certificate, only for testing (see cert.sh)"
  install -d -m 0700 "$ETC/stand-in"
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 60 -subj "/CN=www.tinkerbit.io" \
    -addext "subjectAltName=DNS:www.tinkerbit.io,DNS:tinkerbit.io" \
    -keyout "$ETC/stand-in/privkey.pem" -out "$ETC/stand-in/fullchain.pem" 2>/dev/null
  ln -sfn "$ETC/stand-in" "$ETC/tls"
fi

# ---- the new release, tried out next to the running one
log "compressing"
find "$NEW/build" -type f -size +1k \( -name '*.js' -o -name '*.css' -o -name '*.html' -o -name '*.svg' -o -name '*.json' \
  -o -name '*.webmanifest' -o -name '*.txt' -o -name '*.xml' -o -name '*.ttf' -o -name '*.ico' -o -name '*.bin' \) -print0 \
  | nice -n 19 xargs -0 -r gzip -9 -k -n

ready() {
  for _ in $(seq 1 30); do
    curl -fsS -o /dev/null "http://127.0.0.1:$1/healthz" 2>/dev/null && return 0
    sleep 0.5
  done
  return 1
}
log "trying it on another port"
systemd-run --quiet --collect --unit tinkerbit-site-try --uid tinkerbit-site --gid tinkerbit-site \
  --property "EnvironmentFile=$ETC/env" --property "WorkingDirectory=$NEW/app" --setenv SITE_PORT=20116 \
  "$NODE" services/site/src/main.mjs
if ! ready 20116; then
  journalctl -u tinkerbit-site-try -n 20 --no-pager || true
  systemctl stop tinkerbit-site-try 2>/dev/null || true
  rm -rf "$NEW"
  die "the new release does not start; nothing was changed"
fi
systemctl stop tinkerbit-site-try

# ---- switch
OLD="$(readlink -f "$BASE/current" 2>/dev/null || true)"
switch_to() {
  ln -sfn "$1" "$BASE/current.new"
  mv -T "$BASE/current.new" "$BASE/current"
  install -m 0644 "$1"/deploy/tinkerbit-site*.service "$1"/deploy/tinkerbit-site*.timer /etc/systemd/system/
  systemctl daemon-reload
  systemctl restart tinkerbit-site
}
put_nginx() {
  install -m 0644 "$1/deploy/nginx-ask-site.conf" "$SNIPPET"
  install -m 0644 "$1/deploy/nginx-site.conf" "$CONF"
}
back() {
  log "$1; going back"
  if [ -n "$OLD" ] && [ -d "$OLD" ]; then
    put_nginx "$OLD"
    switch_to "$OLD"
  else
    rm -f "$CONF" "$BASE/current"
    systemctl disable --now --quiet tinkerbit-site || true
  fi
  nginx -t 2>/dev/null && systemctl reload nginx
  rm -rf "$NEW"
  exit 1
}
switch_to "$NEW"
ready 20115 || { journalctl -u tinkerbit-site -n 20 --no-pager || true; back "the service did not start"; }
systemctl enable --quiet tinkerbit-site
put_nginx "$NEW"
nginx -t 2>/tmp/tinkerbit-site-nginx || { cat /tmp/tinkerbit-site-nginx; back "nginx does not accept the settings"; }
rm -f /tmp/tinkerbit-site-nginx
systemctl reload nginx
sleep 1
ask() { curl -sk -o /dev/null -w '%{http_code}' --max-time 10 --resolve www.tinkerbit.io:443:127.0.0.1 "https://www.tinkerbit.io$1"; }
[ "$(ask /) $(ask /login) $(ask /beginner) $(ask /beginner.html) $(ask /beginner.html.gz)" = "200 200 302 302 404" ] \
  || back "the pages do not answer as they should"

ln -sfn ../current/deploy/settings.sh "$BASE/bin/settings"
ln -sfn ../current/deploy/cert.sh "$BASE/bin/cert"
install -m 0755 "$NEW/deploy/reload-nginx-hook.sh" /etc/letsencrypt/renewal-hooks/deploy/tinkerbit-site.sh
log "release $(basename "$NEW") is running: $(cut -c1-12 "$NEW/build/version.txt")"
ls -1d "$BASE"/releases/*/ | sed 's:/$::' | sort | head -n -"$KEEP" | while read -r old; do
  [ "$old" = "$(readlink -f "$BASE/current")" ] || rm -rf "$old"
done
