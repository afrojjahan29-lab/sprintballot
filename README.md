# SprintBallot

Collect planning votes on a shared dashboard and reveal team estimates together.

## Run the live service

Use Node.js 22.10+ and run **node server.js**. Open http://127.0.0.1:4317 in two tabs. No package installation is needed. Opening index.html directly gives a single-tab preview with temporary state.

## Try it

1. Start with the fictional sample records. Submit **Vote · Alex · 5**.
2. Watch both tabs update. The affected row should read **Alex · 5 · 1 · Open**.
3. On a fresh instance, **Reveal · Alex · 5** should be rejected.

Votes are masked visually until all three have voted and Reveal is selected. This is a trust-based exercise. Raw API responses contain votes. Next resets the round.

## Design

The domain module applies a validated command to a copy of the current rows. The server checks the revision, writes a replacement JSON file and broadcasts the committed snapshot over Server-Sent Events. A reconnect receives the latest snapshot. The dashboard retains 40 recent changes.

| Endpoint | Purpose |
| --- | --- |
| GET /state | Current rows and revision |
| GET /events | Live snapshot stream |
| GET /health | Readiness check |
| POST /commands | JSON command with an id, revision and ordered values |

Example first request body for POST /commands with Content-Type application/json

    {"id":"demo-1","revision":0,"values":["Vote","Alex","5"]}

Retry the same ID and values for a replay response. Stale revisions and conflicting IDs return HTTP 409. The latest 512 receipts survive a restart.

## Verification and limits

Run **node --test test.cjs**. Tests cover business rules, invalid input, concurrent writes, streaming, retry handling and restart recovery.

This single-process prototype binds to loopback. Use sample data only. It has no user authentication or tenant isolation. Synchronous file replacement is for modest local workloads. Public deployment would require access control, TLS, durable transactional storage and monitoring. Keep state.json private.
