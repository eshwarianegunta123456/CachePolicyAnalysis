# Smart Caching Proxy

A full-stack HTTP reverse caching proxy with pluggable eviction policies (**FIFO**, **LRU**, **LFU**), per-entry TTL, `Cache-Control` compliance, in-flight request coalescing, size-aware entry filtering, live telemetry, and an offline policy replay analyzer.

## Project Layout

```text
cache-proxy/
  backend/
    src/core/            # O(1) FIFO, LRU, LFU policies, CacheStore, simulator, benchmark CLI
    src/server/          # Express proxy handler, Metrics ring buffers, REST API
    tests/               # Vitest unit & supertest integration tests (24 tests)
    Dockerfile
  frontend/              # React + Vite + Recharts live dashboard & Replay Analyzer
    src/
    tests/               # Frontend helper unit tests
    Dockerfile
  tools/
    mock-upstream/       # Express upstream API with configurable artificial delay
      Dockerfile
    loadgen.js           # Concurrent workload generator (zipf, recency, scan, mixed)
    manual-core-check.mjs
    manual-phase2-check.mjs
  docker-compose.yml
  demo.ps1               # One-command PowerShell live demo
  Start Smart Cache.bat  # Double-click Windows launcher (opens 3 server windows + browser)
```

---

## Complete Website Demonstration (No Terminal Needed)

You can run the entire demonstration directly from the React web interface on **`http://localhost:5173`** without using PowerShell, Postman, or a separate CLI after launching the stack:

1. **Launch once:** Double-click **`Start Smart Cache.bat`** in `cache-proxy\` (or run `.\demo.ps1`). It starts the mock upstream (`4000`), proxy backend (`3000`), and React frontend (`5173`) in separate terminal windows, waits for readiness, and opens `http://localhost:5173`.
2. **Request Playground:** Test live `GET /proxy/products/:id` (IDs `1–5000`) and `GET /proxy/weather?city=...` calls. Click **Send Request** (`X-Cache: MISS`), then click **Send Same Request Again** (`X-Cache: HIT`) to inspect response JSON, headers, status, latency drop, and request history.
3. **Load Testing:** Configure requests (`1–5000`), concurrency (`1–50`), pattern (`Zipf`, `Recency`, `Scan`, `Mixed`), Zipf alpha, recency window, and unique key count, then click **Start Test** (or **Stop Test**) to stream live traffic through the proxy and view `p50`/`p95` latency, hit rate, and upstream calls saved.
4. **Overview:** Watch live stat cards, the 2-second hit-rate chart, top keys bar chart, and latest `HIT`/`MISS` events update, and switch policies (`FIFO`, `LRU`, `LFU`), resize capacity, or clear cache live.
5. **Replay Analyzer:** Replay the recorded traffic trace across FIFO, LRU, and LFU, view the grouped chart and comparison table, see the percentage-point difference for the recommended policy, and apply it in one click.

---

## Quickstart (CLI / PowerShell)

### One-Command Demo

Starts the mock upstream (`4000`), proxy backend (`3000`), and React dashboard (`5173`), seeds Zipfian + recency traffic, and opens the dashboard:

```powershell
Set-Location cache-proxy
.\demo.ps1
```

### Manual 3-Terminal Setup

**Terminal 1 — Mock Upstream (400 ms artificial delay):**
```powershell
Set-Location cache-proxy\tools\mock-upstream
$env:PORT = "4000"
$env:DELAY_MS = "400"
npm start
```

**Terminal 2 — Caching Proxy Backend:**
```powershell
Set-Location cache-proxy\backend
$env:PORT = "3000"
$env:UPSTREAM_URL = "http://localhost:4000"
$env:CAPACITY = "100"
$env:POLICY = "lru"
$env:DEFAULT_TTL_MS = "0"
$env:MAX_ENTRY_BYTES = "0"
npm start
```

**Terminal 3 — Frontend Dashboard (`http://localhost:5173`):**
```powershell
Set-Location cache-proxy\frontend
npm run dev
```

**Run Workload Generator (`loadgen.js`):**
```powershell
Set-Location cache-proxy
node tools\loadgen.js --requests 500 --pattern zipf --alpha 1.0 --unique 300 --concurrency 10
node tools\loadgen.js --requests 500 --pattern recency --window 40 --unique 300 --concurrency 10
node tools\loadgen.js --requests 500 --pattern scan --unique 300 --concurrency 10
node tools\loadgen.js --requests 500 --pattern mixed --alpha 1.0 --window 40 --unique 300 --concurrency 10
```

---

## Environment Variables

| Service | Variable | Default | Description |
| --- | --- | --- | --- |
| Backend | `PORT` | `3000` | Proxy HTTP listen port |
| Backend | `UPSTREAM_URL` | `http://localhost:4000` | Upstream origin base URL |
| Backend | `CAPACITY` | `100` | Initial cache capacity (entries) |
| Backend | `POLICY` | `lru` | Initial eviction policy (`fifo`, `lru`, `lfu`) |
| Backend | `DEFAULT_TTL_MS` | `0` | Fallback TTL in ms when upstream omits `Cache-Control: max-age` (`0` = no expiry) |
| Backend | `MAX_ENTRY_BYTES` | `0` | Size-aware cap per response body in bytes (`0` = unlimited; larger payloads are bypassed) |
| Backend | `CORS_ORIGIN` | `http://localhost:5173` | Allowed origin or comma-separated list of origins |
| Mock Upstream | `DELAY_MS` | `400` | Artificial upstream latency in ms |
| Frontend | `VITE_API_BASE_URL` | `http://localhost:3000` | Build-time backend API URL for the React app |

---

## Results

### 1. Live Proxy Benchmarks (`loadgen.js` -> Proxy -> Mock Upstream)

Measured against the running Express stack (`DELAY_MS=400`, `CAPACITY=40`, `uniqueKeys=200`, `requests=300`, `concurrency=15`).

- **Baseline without proxy** (`100` requests direct to `http://localhost:4000/products/:id`, `concurrency=20`):
  - Hit Rate: `0.00%` | **p50: `411.07 ms`** | **p95: `434.51 ms`** | Upstream Calls Saved: `0`

| Pattern | Policy | Hit Rate | Hits / Misses | Evictions | Upstream Calls | Upstream Calls Saved | p50 Latency | p95 Latency |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **zipf** (`alpha=1.0`) | FIFO | 43.33% | 130 / 170 | 97 | 137 | 130 | 406.36 ms | 437.52 ms |
| **zipf** (`alpha=1.0`) | LRU | 51.33% | 154 / 146 | 85 | 125 | 154 | 14.56 ms | 431.06 ms |
| **zipf** (`alpha=1.0`) | **LFU** | **56.67%** | **170 / 130** | **75** | **115** | **170** | **13.25 ms** | **427.89 ms** |
| **recency** (`window=30`) | FIFO | 61.00% | 183 / 117 | 30 | 70 | 183 | 6.63 ms | 425.29 ms |
| **recency** (`window=30`) | **LRU** | **61.00%** | **183 / 117** | **30** | **70** | **183** | **6.72 ms** | **429.30 ms** |
| **recency** (`window=30`) | LFU | 52.67% | 158 / 142 | 51 | 91 | 158 | 5.39 ms | 427.10 ms |
| **scan** (`unique=200`) | FIFO | 0.00% | 0 / 300 | 260 | 300 | 0 | 418.68 ms | 433.87 ms |
| **scan** (`unique=200`) | LRU | 0.00% | 0 / 300 | 260 | 300 | 0 | 418.04 ms | 437.04 ms |
| **scan** (`unique=200`) | LFU | 0.00% | 0 / 300 | 260 | 300 | 0 | 418.29 ms | 437.87 ms |
| **mixed** (50% zipf / 30% recency / 20% scan) | FIFO | 36.67% | 110 / 190 | 124 | 164 | 110 | 406.59 ms | 434.63 ms |
| **mixed** (50% zipf / 30% recency / 20% scan) | LRU | 39.00% | 117 / 183 | 121 | 161 | 117 | 406.88 ms | 433.70 ms |
| **mixed** (50% zipf / 30% recency / 20% scan) | **LFU** | **43.00%** | **129 / 171** | **107** | **147** | **129** | **406.22 ms** | **435.09 ms** |

> **Latency note:** Under `DELAY_MS=400`, cache hits served from memory averaged **`0.026–0.037 ms`** (vs. **`362–412 ms`** on misses), cutting **p50 latency** by **31x–61x** (`411.07 ms` -> `6.72–13.25 ms`) on Zipfian and recency workloads. In these 300-request runs, `p95` stays near `~427–437 ms` because miss rates exceed `5%`, meaning the slowest 5% of requests still traverse the `400 ms` upstream; notice also that **request coalescing** reduced upstream calls below total misses on every cacheable pattern (e.g., `130` misses produced only `115` upstream calls under Zipf LFU).

### 2. High-Volume Core Benchmark (`100,000` Requests, `capacity=100`, `uniqueKeys=1,000`)

Measured with `npm run benchmark` in `cache-proxy/backend`:

| Workload | FIFO | LRU | LFU | Winner |
| --- | --- | --- | --- | --- |
| **Zipfian (`alpha=1.0`)** | 51.86% | 57.45% | **65.43%** | **LFU** |
| **Recency-Biased (`windowSize=80`)** | 83.49% | **91.10%** | 10.87% | **LRU** |

### Why Each Policy Wins (and When LFU Fails)

- **Why LFU wins Zipfian & Mixed workloads:** Popularity distributions have a stable set of hot items plus a long tail of rare keys. LFU retains the highest-frequency keys (`freq >= 2`) and immediately evicts one-hit wonders at `minFreq = 1`, giving it strong **scan resistance** in mixed traffic (`43.00%` vs. LRU `39.00%` and FIFO `36.67%`).
- **Why LRU wins Recency-Biased workloads:** When traffic shifts through temporal working sets, LRU adapts within one cache-size cycle by promoting newly active keys to the MRU head and aging out inactive keys toward the LRU tail.
- **When LFU fails (Frequency Pollution):** A key that was heavily accessed yesterday accumulates a high frequency count (e.g. `50+`). Once that key goes cold and traffic moves to a new working set, LFU keeps the stale high-frequency entry pinned in memory while newly arriving hot keys repeatedly evict one another at `freq = 1`—causing LFU's hit rate to collapse to **`10.87%`** vs. LRU's **`91.10%`** in the 100k shifting-window benchmark.
- **Sequential Scan (`scan`):** When a sequential scan cycles over more unique keys than cache capacity (`200 > 40`), FIFO, LRU, and LFU all achieve `0.00%` hit rate because every item is evicted before its next recurrence.

---

## REST API Reference

- `GET /api/health`
- `GET /api/stats` -> `{ policy, capacity, size, hits, misses, hitRate, evictions, upstreamCalls, avgHitLatencyMs, avgMissLatencyMs, topKeys }`
- `GET /api/events?limit=50`
- `GET /api/trace`
- `POST /api/policy` `{ "policy": "fifo" | "lru" | "lfu" }`
- `POST /api/capacity` `{ "capacity": 100 }`
- `POST /api/cache/clear` `{ "resetStats": false }`
- `POST /api/replay` `{ "capacity": 100 }` (requires >= 50 recorded keys in trace)
- `GET /api/load-test` (current/latest load test status, progress, and measured metrics)
- `POST /api/load-test` `{ "requests": 200, "concurrency": 10, "pattern": "zipf", "alpha": 1.0, "windowSize": 40, "uniqueKeys": 200 }`
- `POST /api/load-test/stop` (aborts an active load test early and preserves completed measurements)

---

## Deployment

### Option 1: Docker Compose (Local Full Stack)

Starts `mock-upstream` (`4000`), `backend` (`3000`, `UPSTREAM_URL=http://mock-upstream:4000`), and `frontend` (`5173`):

```powershell
Set-Location cache-proxy
docker compose up --build
```

Open `http://localhost:5173` in your browser, or stop with:

```powershell
docker compose down
```

### Option 2: Render or Railway (Backend Web Service + Static Frontend)

1. **Deploy Mock Upstream (optional demo origin) or point to your real API:**
   - **Root Directory:** `cache-proxy/tools/mock-upstream`
   - **Build Command:** `npm install`
   - **Start Command:** `node index.js`
   - **Env Vars:** `PORT=4000`, `DELAY_MS=400`

2. **Deploy Backend Proxy (Web Service):**
   - **Root Directory:** `cache-proxy/backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Env Vars:**
     - `PORT=3000` (or platform-injected `PORT`)
     - `UPSTREAM_URL=https://<your-upstream-service>.onrender.com`
     - `CAPACITY=100`
     - `POLICY=lru`
     - `DEFAULT_TTL_MS=30000`
     - `MAX_ENTRY_BYTES=1048576` (optional 1 MB cap per cached response)
     - `CORS_ORIGIN=https://<your-frontend-domain>`

3. **Deploy Frontend Dashboard (Static Site):**
   - **Root Directory:** `cache-proxy/frontend`
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
   - **Build-Time Env Var:** `VITE_API_BASE_URL=https://<your-backend-service>.onrender.com`
     *(Vite bakes `VITE_API_BASE_URL` into the static bundle during `npm run build`, so set it before building and redeploy if the backend URL changes.)*

---

## Resume-Ready Summary

- **Project:** **Smart Caching Proxy** — Full-stack HTTP reverse caching proxy, O(1) eviction engine, and live policy replay analyzer.
- **What Was Built:** Implemented O(1) FIFO, hand-rolled doubly-linked-list LRU, and frequency-bucketed LFU eviction policies behind a unified `CacheStore` with per-entry TTL, lazy + timer expiration, live policy migration, and size-aware entry limits (`MAX_ENTRY_BYTES`). Built an Express proxy supporting canonical query-sorted cache keys, `Cache-Control` (`no-store`, `max-age`), concurrent request coalescing, a 500-event ring buffer, a 200k-key trace recorder, and an offline `POST /api/replay` simulator paired with a React + Recharts telemetry dashboard and containerized Docker Compose setup.
- **Stack:** Node.js 20 (ESM), Express 5, React 19, Vite, Recharts, Vitest, Supertest, Docker.
- **Measured Results:** Cut median (`p50`) response latency by **31x–61x** (`411.07 ms` direct upstream -> `6.72–13.25 ms` proxied under `400 ms` upstream delay; `0.03 ms` average cache-hit latency) and eliminated up to **56.7%** of upstream calls on Zipfian traffic and **61.0%** on recency traffic in live load tests. Across 100,000-request trace benchmarks (`capacity=100`), **LFU** led Zipfian workloads (**65.43%** vs. LRU `57.45%` and FIFO `51.86%`), while **LRU** led shifting recency workloads (**91.10%** vs. FIFO `83.49%` and LFU `10.87%`), demonstrating why workload-aware policy replay outperforms static policy selection.
