#!/bin/bash
# Put the website on the server. If the new version does not start there, the old one stays.
# From the repo root, in Git Bash, WSL, macOS or Linux:
#   services/site/deploy/deploy.sh ec2-user@13.127.144.30 path/to/key.pem [site.tar.gz from build.sh]
set -euo pipefail
HOST="${1:?server required, e.g. ec2-user@13.127.144.30}"
KEY="${2:?key file required}"
PKG="${3:-}"
if [ -z "$PKG" ]; then
  PKG="$(mktemp -d)/site.tar.gz"
  bash "$(dirname "$0")/build.sh" "$PKG"
fi
OPTS=(-i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes)
TMP="/tmp/tinkerbit-site-$(date -u +%Y%m%dT%H%M%SZ)"
scp -q "${OPTS[@]}" "$PKG" "$HOST:$TMP.tar.gz"
ssh "${OPTS[@]}" "$HOST" "mkdir $TMP && tar -xzf $TMP.tar.gz -C $TMP deploy && sudo bash $TMP/deploy/install.sh $TMP.tar.gz; code=\$?; rm -rf $TMP $TMP.tar.gz; exit \$code"
