# The website on our own server

`www.tinkerbit.io` runs on the same AWS server as TinkerBit Cloud (`services/iot-api`). It has two parts:

- **Files** (Studio, the landing page, pictures, firmware): sent by nginx straight from the current release.
- **This service** (`src/`, 127.0.0.1:20115): Google sign-in, the waitlist, and who may open which page. It runs the
  same code as Vercel did: `api/`, `lib/` and `middleware.js` in the repo root. A page is only sent after this service
  says so (`X-Accel-Redirect`), so there is no address that skips sign-in.

## Put a new version live

**Push to `main`.** GitHub runs all tests, builds the website and offers it at the release `site-live`
(`.github/workflows/beginner-micropython.yml`). The server looks there every two minutes (`deploy/update.sh`), tries the
new version on another port and then switches. If it does not start, the old version stays. The job "Put the website live"
turns green once `https://www.tinkerbit.io/version.txt` shows the new commit. To go back, revert the commit and push.

GitHub has no key of the server, and a push changes only the website: pages, files and the code that runs without rights.
**After a change in `deploy/`** (nginx, certificate, service or installer), also run this once:

```
services/site/deploy/deploy.sh ec2-user@13.127.144.30 path/to/key.pem
```

The last five versions are kept in `/opt/tinkerbit-site/releases`.

## On the server

| What | Where |
|---|---|
| Settings | `/etc/tinkerbit-site/env`; `sudo /opt/tinkerbit-site/bin/settings` asks for the secret ones |
| Certificate | `sudo /opt/tinkerbit-site/bin/cert status` (also `request` and `final`, see `deploy/cert.sh`) |
| Waitlist | `/var/lib/tinkerbit-site/waitlist.jsonl`, one line per email |
| Log | `journalctl -u tinkerbit-site` |
| Automatic updates | `journalctl -u tinkerbit-site-update`; pause with `systemctl disable --now tinkerbit-site-update.timer` |
| nginx | `/etc/nginx/conf.d/tinkerbit-site.conf`, replaced by every `deploy.sh` |

`AUTH_SECRET` must be the same here and in `/etc/tinkerbit-iot/env`: TinkerBit Cloud reads the same sign-in cookie.

## Moving here from Vercel (December 2026)

Steps 1 to 4 were done on 24 December 2026: the DNS points to this server, and the certificate renews by itself.
Still open: deleting the Vercel project (step 6).

1. `sudo /opt/tinkerbit-site/bin/settings`: the Google secret, and a first copy of the waitlist from Upstash.
2. `sudo /opt/tinkerbit-site/bin/cert request`: prints two TXT records for Namecheap; the certificate follows by itself.
3. At Namecheap, `A @` points to 13.127.144.30 and `CNAME www` to `api.tinkerbit.io`. The mail records stay.
4. `sudo /opt/tinkerbit-site/bin/cert final`: the certificate that renews by itself. Then remove the two TXT records.
5. The signups in the old waitlist are not needed (decided on 24 December 2026), so nothing was copied.
6. After about a week without trouble, delete the project on Vercel.

To go back before step 6, put the old records back at Namecheap: `A @` 216.198.79.1 and `CNAME www`
`b8dc4040cdd54fb3.vercel-dns-017.com`.

## Tests

`npm test` in this folder. They also check that every page address in `vercel.json` still works.

## The AI helper

Studio's wish box and Helper ask Google Gemini through `/api/wish` (`api/wish.mjs`, `lib/wish/`). It is off until there is a key:

```bash
sudo /opt/tinkerbit-site/bin/settings ai
```

- The same command switches it off: type `off` instead of a key.
- Google's terms: only for people of 18 and older, and not for a website that people under 18 are likely to use. Each account confirms its age once (`/var/lib/tinkerbit-site/ai-adults.jsonl`).
- 20 wishes a day for each account and 300 for everyone (`WISH_PER_DAY` and `WISH_TOTAL_PER_DAY` in `/etc/tinkerbit-site/env`). The count starts again at midnight in India, and when the service restarts.
- The log has the result, the model and the time of each wish, never who asked or what.
