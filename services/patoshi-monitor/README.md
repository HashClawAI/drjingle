# Patoshi mempool monitor

Long-running worker for [drjingle.com/patoshi/](https://drjingle.com/patoshi/). It watches the public mempool over WebSocket, records spends of Patoshi candidate coinbase outputs, persists hits in SQLite (or Postgres), and periodically confirms whether mempool hits landed on-chain via mempool.space / Esplora HTTP APIs.

The static site on GitHub Pages reads persisted data from this service (default base URL `https://monitor.drjingle.com`).

## Layout

- `data/watched-outpoints.json` — deduplicated watch list extracted from `public/patoshi/monitor.html`
- `src/` — worker, HTTP API, confirmation poller
- `docker-compose.yml` — production-style container with persistent volume
- `patoshi-monitor.service` — optional systemd unit

## Regenerate watch list

After updating `public/patoshi/monitor.html`:

```bash
npm run extract-watched
```

## Environment

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `8787` | HTTP listen port |
| `HOST` | `0.0.0.0` | Bind address |
| `SQLITE_PATH` | `./data/monitor.sqlite` | SQLite file when `DATABASE_URL` unset |
| `DATABASE_URL` | — | Postgres connection string (optional) |
| `WATCHED_OUTPOINTS_PATH` | `./data/watched-outpoints.json` | Watch list JSON |
| `MEMPOOL_WS_URL` | `wss://mempool.space/api/v1/ws` | Mempool WebSocket |
| `ESPLORA_BASE_URL` | `https://mempool.space/api` | Esplora REST base |
| `CONFIRM_INTERVAL_MS` | `300000` | Confirm poller interval |
| `CONFIRM_BATCH_SIZE` | `40` | Max mempool hits checked per run |
| `CONFIRM_MIN_DELAY_MS` | `1200` | Min delay between Esplora requests |
| `CORS_ORIGINS` | `https://drjingle.com`, `https://www.drjingle.com`, local Astro dev | Comma-separated allowed browser origins |
| `WS_STALE_AFTER_MS` | `180000` | Reconnect if connected but no WS frames with mempool adds for this long |
| `WS_OPEN_GRACE_MS` | `90000` | Reconnect if the socket opens but never delivers a message |
| `WS_HEALTH_INTERVAL_MS` | `30000` | How often to evaluate WS staleness |

No secrets are required for the public mempool APIs.

## HTTP API

- `GET /health` — liveness
- `GET /api/status` — WebSocket state, scan counts, confirm poller metadata
- `GET /api/hits?status=mempool|confirmed|all&limit=100` — persisted hits (newest first)
- `GET /api/events` — Server-Sent Events (`hit`, `confirmed`, `hello`)

CORS allows configured site origins so the GitHub Pages frontend can call the API from the browser.

## Local development

```bash
cd services/patoshi-monitor
npm install
npm test
npm run dev
```

`npm run dev` listens on `http://127.0.0.1:8787`. Point the site at it with:

```bash
PUBLIC_PATOSHI_MONITOR_URL=http://127.0.0.1:8787 npm run dev
```

(from the repo root)

## Docker

```bash
cd services/patoshi-monitor
docker compose up -d --build
docker compose logs -f
```

Data is stored in the `patoshi-monitor-data` volume at `/data/monitor.sqlite`.

## Deploy at monitor.drjingle.com (VPS)

1. Clone the repo on the server (or pull the image you build in CI).
2. Copy `docker-compose.yml` (or build from `Dockerfile`).
3. Put a reverse proxy in front (Caddy example):

```caddy
monitor.drjingle.com {
  reverse_proxy 127.0.0.1:8787
}
```

4. Set `CORS_ORIGINS` if you add staging hosts.
5. `docker compose up -d --build` and confirm `GET https://monitor.drjingle.com/api/status`.

### systemd fallback (without Docker)

```bash
cd services/patoshi-monitor
npm ci
npm run build
sudo useradd --system patoshi-monitor || true
sudo mkdir -p /var/lib/patoshi-monitor
sudo cp -r dist package.json data /opt/patoshi-monitor/
sudo cp patoshi-monitor.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now patoshi-monitor
```

Use `/etc/patoshi-monitor.env` for overrides (`SQLITE_PATH`, `CORS_ORIGINS`, etc.).

## Frontend

The Astro Patoshi pages use `PUBLIC_PATOSHI_MONITOR_URL` (default `https://monitor.drjingle.com`) to load `/api/status` and `/api/hits`, merge persisted hits with the iframe’s live mempool feed, and render them in the page header.