#!/bin/bash
# Ask for the settings that only the owner of the website has. Run on the server: sudo /opt/tinkerbit-site/bin/settings
# Only the AI key, or to switch the AI off: sudo /opt/tinkerbit-site/bin/settings ai
# What is pasted here is not shown and not logged. It goes into /etc/tinkerbit-site/env, and to Google to check it.
set -euo pipefail
ETC=/etc/tinkerbit-site
TOOL="$(dirname "$(readlink -f "$0")")/app/services/site/tools/settings.mjs"
NODE=/opt/tinkerbit-iot/node/bin/node
[ "$(id -u)" = 0 ] || { echo "Run this with sudo."; exit 1; }
tool() { "$NODE" "$TOOL" "$@"; }
has() { grep -qE "^$1=." "$ETC/env"; }
secret() { local value; read -rsp "$1" value; echo >&2; printf '%s' "$value"; }

if [ "${1:-}" = ai ]; then
  echo
  echo "The AI helper in Studio (Google Gemini)"
  echo "  Google's rules: only for people of 18 and older, and not for a website that people under 18 are likely to use."
  has GEMINI_API_KEY && echo "  There is a key already. Press Enter to keep it, or type off to switch the AI off."
  while :; do
    VALUE="$(secret '  Paste your Gemini key and press Enter (nothing shows while you paste): ')"
    [ -n "$VALUE" ] || break
    if [ "$VALUE" = off ]; then printf '' | tool set "$ETC/env" GEMINI_API_KEY; break; fi
    ANSWER="$(printf '%s' "$VALUE" | tool gemini || true)"
    case "$ANSWER" in
      right) printf '%s' "$VALUE" | tool set "$ETC/env" GEMINI_API_KEY; echo "  Google accepts it. Saved."; break ;;
      wrong) echo "  Google does not accept this one. Nothing was saved. Try again, or press Enter to stop." ;;
      *) echo "  Could not check it (${ANSWER:-no answer}). Nothing was saved. Try again, or press Enter to stop." ;;
    esac
  done
  systemctl restart tinkerbit-site
  echo
  has GEMINI_API_KEY && echo "The AI helper: on" || echo "The AI helper: off"
  exit 0
fi

echo
echo "1 of 2: Google sign-in"
has GOOGLE_CLIENT_SECRET && echo "  There is a secret already. Press Enter to keep it."
while :; do
  VALUE="$(secret '  Paste GOOGLE_CLIENT_SECRET and press Enter (nothing shows while you paste): ')"
  [ -n "$VALUE" ] || break
  ANSWER="$(printf '%s' "$VALUE" | tool google "$ETC/env" || true)"
  case "$ANSWER" in
    right) printf '%s' "$VALUE" | tool set "$ETC/env" GOOGLE_CLIENT_SECRET; echo "  Google accepts it. Saved."; break ;;
    wrong) echo "  Google does not accept this one. Nothing was saved. Try again, or press Enter to stop." ;;
    *) echo "  Could not check it (${ANSWER:-no answer}). Nothing was saved. Try again, or press Enter to stop." ;;
  esac
done

echo
echo "2 of 2: the emails on the waitlist"
echo "  If Vercel has no KV_REST_API_URL, just press Enter."
read -rp "  Paste KV_REST_API_URL and press Enter: " URL
if [ -n "$URL" ]; then
  VALUE="$(secret '  Paste KV_REST_API_TOKEN and press Enter (nothing shows): ')"
  printf '%s' "${URL#KV_REST_API_URL=}" | tool set "$ETC/env" OLD_KV_REST_API_URL
  printf '%s' "${VALUE#KV_REST_API_TOKEN=}" | tool set "$ETC/env" OLD_KV_REST_API_TOKEN
fi
if has OLD_KV_REST_API_URL; then
  if RESULT="$(systemd-run --quiet --wait --pipe --collect --uid tinkerbit-site --gid tinkerbit-site --property "EnvironmentFile=$ETC/env" \
      --property StateDirectory=tinkerbit-site --property StateDirectoryMode=0700 --property UMask=0077 \
      "$NODE" "$TOOL" import 2>&1)"; then
    echo "  $RESULT"
  else
    echo "  The emails could not be copied: $RESULT"
  fi
fi

systemctl restart tinkerbit-site
echo
has GOOGLE_CLIENT_SECRET && echo "Google sign-in: ready" || echo "Google sign-in: still needs its secret"
