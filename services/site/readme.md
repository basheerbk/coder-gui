# The website on our own server

`www.tinkerbit.io` runs on the same AWS server as TinkerBit Cloud (`services/iot-api`). It has two parts:

- **Files** (Studio, the landing page, pictures, firmware): sent by nginx straight from the current release.
- **This service** (`src/`, 127.0.0.1:20115): Google sign-in, the waitlist, and who may open which page. It runs the
  same code as Vercel did: `api/`, `lib/` and `middleware.js` in the repo root. A page is only sent after this service
  says so (`X-Accel-Redirect`), so there is no address that skips sign-in.

## Put a new version live

```
services/site/deploy/deploy.sh ec2-user@13.127.144.30 path/to/key.pem
```

It runs the tests, builds the committed code, tries the new version on another port and then switches. If it does not
start, the old version stays. The last five versions are kept in `/opt/tinkerbit-site/releases`.

## On the server

| What | Where |
|---|---|
| Settings | `/etc/tinkerbit-site/env`; `sudo /opt/tinkerbit-site/bin/settings` asks for the secret ones |
| Certificate | `sudo /opt/tinkerbit-site/bin/cert status` (also `request` and `final`, see `deploy/cert.sh`) |
| Waitlist | `/var/lib/tinkerbit-site/waitlist.jsonl`, one line per email |
| Log | `journalctl -u tinkerbit-site` |
| nginx | `/etc/nginx/conf.d/tinkerbit-site.conf`, replaced by every release |

`AUTH_SECRET` must be the same here and in `/etc/tinkerbit-iot/env`: TinkerBit Cloud reads the same sign-in cookie.

## Tests

`npm test` in this folder. They also check that every page address in `vercel.json` still works.
