#!/bin/bash
# The certificate (https) of www.tinkerbit.io and tinkerbit.io. On the server, as root:
#   /opt/tinkerbit-site/bin/cert request   before the move: prints two TXT records, then waits for them in the background
#   /opt/tinkerbit-site/bin/cert status    which certificate is in use
#   /opt/tinkerbit-site/bin/cert final     after the move: the usual one, which renews by itself
set -euo pipefail
NAME=www.tinkerbit.io
DOMAINS=(-d www.tinkerbit.io -d tinkerbit.io)
ETC=/etc/tinkerbit-site
ACME="$ETC/acme"
RECORDS="$ETC/txt-records"
SELF=/opt/tinkerbit-site/bin/cert
[ "$(id -u)" = 0 ] || { echo "Run this with sudo."; exit 1; }
use() {
  ln -sfn "$1" "$ETC/tls.new"
  mv -T "$ETC/tls.new" "$ETC/tls"
  nginx -t 2>/dev/null && systemctl reload nginx
}
in_dns() {
  local name value server
  while read -r name value; do
    for server in dns1.registrar-servers.com dns2.registrar-servers.com; do
      dig +short +time=3 +tries=2 TXT "$name" "@$server" | tr -d '"' | grep -qxF -- "$value" || return 1
    done
  done < "$RECORDS"
}

case "${1:-status}" in
  request)
    if systemctl is-active --quiet tinkerbit-site-cert; then
      echo "already waiting for these TXT records:"; cat "$RECORDS"; exit 0
    fi
    rm -f "$RECORDS"
    install -d -m 0700 "$ACME"
    # Same Let's Encrypt account as the other certificates, but a folder of its own: the wait must not hold up their renewal.
    [ -e "$ACME/accounts" ] || ln -s /etc/letsencrypt/accounts "$ACME/accounts"
    systemd-run --quiet --collect --unit tinkerbit-site-cert certbot certonly --non-interactive \
      --config-dir "$ACME" --work-dir "$ACME/work" --logs-dir "$ACME/logs" \
      --manual --preferred-challenges dns --manual-auth-hook "$SELF hook" --deploy-hook "$SELF use-dns" \
      --cert-name "$NAME" "${DOMAINS[@]}"
    for _ in $(seq 1 60); do
      [ "$(wc -l < "$RECORDS" 2>/dev/null || echo 0)" -ge 2 ] && { cat "$RECORDS"; exit 0; }
      systemctl is-active --quiet tinkerbit-site-cert || break
      sleep 1
    done
    journalctl -u tinkerbit-site-cert -n 30 --no-pager
    exit 1 ;;
  hook)
    echo "_acme-challenge.$CERTBOT_DOMAIN $CERTBOT_VALIDATION" >> "$RECORDS"
    [ "${CERTBOT_REMAINING_CHALLENGES:-0}" -eq 0 ] || exit 0
    for _ in $(seq 1 17280); do   # six days
      if in_dns; then sleep 30; exit 0; fi
      sleep 30
    done
    exit 1 ;;
  use-dns) use "$ACME/live/$NAME" ;;
  final)
    certbot certonly --non-interactive --webroot -w /var/www/letsencrypt --cert-name "$NAME" "${DOMAINS[@]}"
    use "/etc/letsencrypt/live/$NAME"
    "$SELF" status ;;
  status)
    openssl x509 -noout -subject -issuer -enddate -in "$ETC/tls/fullchain.pem"
    if systemctl is-active --quiet tinkerbit-site-cert; then
      if in_dns; then echo "both TXT records are there; the certificate follows in a minute"; else echo "still waiting for the TXT records:"; cat "$RECORDS"; fi
    fi ;;
  *) echo "request, status or final"; exit 2 ;;
esac
