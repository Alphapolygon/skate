# Verified leaderboards

The [game](https://alphapolygon.github.io/skate/) is static. Its leaderboard uses a separate Cloudflare Worker at `https://keep-rolling-scores.janne-piekkola.workers.dev`, a D1 database, a Turnstile widget for `alphapolygon.github.io`, and a private Durable Object to run the full 120 Hz physics simulation. The service has its own signing key, rate limits and data. Nothing is shared with Rail.

## Player flow

Each start requests a signed 15-minute ticket tied to an anonymous browser identifier, the rules version, track, mode and fixed traffic seed for that course. The request runs in parallel with gameplay. Offline runs can still unlock tracks and save local times. On the results screen, choose **Post run** and enter a leaderboard name of 1–10 letters (A–Z). The game converts lowercase letters to uppercase and remembers the last successfully posted name. The verification widget loads only after you confirm. Online posting supports up to five minutes of riding per descent.

The Worker checks the challenge, the ticket and the elapsed wall time. It resimulates the controls with the same physics, traffic, collisions and boost logic as the game. Rules version 2 records rain for each simulation tick alongside the steering and buttons, so a change while paused takes effect at the same point during verification. The game still plays version 1 personal ghosts locally with their original handling. The Worker derives the finish time in hundredths, near misses and falls. It rejects a truncated run, extra input after the finish, unknown controls, unsupported versions and mismatched tickets. A retry of an accepted run is idempotent. Verification checks whether the run was possible. It cannot rule out scripted inputs, deliberate seed selection or multiple browser identities.

World and Country show the best result per player for each track, mode and metric. Fastest times and most near misses are ranked separately. Weekly boards reset Monday at 00:00 UTC. Ties favor the earlier result. The first 100 and your own rank are available. Device shows local results, including the saved top ten and up to 200 recent runs per track and mode.

Posting shares your leaderboard name, a country code derived from the connection, finish time, falls and near misses. D1 stores a hash of the device token, personal bests, timestamps and verification receipts. It does not store raw replays, IP addresses or Turnstile tokens. Clearing site data removes the device token and local records. Published results remain.

## Maintenance

Use Node.js 22+ and Wrangler 4. The Worker bindings, origin, limits and object migration are in [wrangler.jsonc](wrangler.jsonc). The production schema in [worker/schema.sql](worker/schema.sql) is already installed. Deploy Worker changes from this repository with `npx.cmd wrangler@4 deploy`. Keep `RUN_SECRET`, `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` in Worker secrets. Only the public site key is returned to the browser. Rotating the signing key invalidates pending runs.

If the game rules change, update the version in [src/run.js](src/run.js) and release the Worker and browser code together. Recheck leaderboard compatibility when changing course length or vehicle physics.

## Isolated tests

`node --test` runs the real SQL in memory, signs tickets and replays all tracks in both modes. It simulates Siteverify and makes no live score requests. The local game normally uses only Device. For a full integration test, override the score service origin in a local browser test to `http://127.0.0.1:8795` and open the game at `http://127.0.0.1:5173/skate/`. Keep Wrangler local. These public test credentials work only with the loopback configuration in the Worker.

```powershell
npx.cmd wrangler@4 d1 execute keep-rolling-scores --local --file=worker/schema.sql
$key = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
npx.cmd wrangler@4 dev --local --ip 127.0.0.1 --port 8795 --var GAME_ORIGIN:http://127.0.0.1:5173 --var LOCAL_COUNTRY:FI --var TURNSTILE_SITE_KEY:1x00000000000000000000AA --var TURNSTILE_SECRET:1x0000000000000000000000000000000AA --var "RUN_SECRET:$key"
```
