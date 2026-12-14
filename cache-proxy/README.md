# Smart Caching Proxy

A reverse proxy that caches upstream HTTP responses using pluggable eviction policies (**FIFO**, **LRU**, **LFU**), per-entry TTL, request coalescing, live metrics, and offline trace replay.

## Project Layout

```text
cache-proxy/
  backend/
    src/core/     # Pluggable policies, CacheStore, simulator, benchmark CLI
    src/server/   # Express caching proxy, metrics, REST API
    tests/        # Vitest unit & integration tests
  frontend/       # React + Vite dashboard (upcoming)
  tools/          # Manual verification scripts
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP server port |
| `UPSTREAM_URL` | `http://localhost:4000` | Base URL of the upstream API |
| `CAPACITY` | `100` | Initial cache capacity (entries) |
| `POLICY` | `lru` | Initial eviction policy (`fifo`, `lru`, `lfu`) |
| `DEFAULT_TTL_MS` | `0` | Fallback TTL in ms when upstream omits `Cache-Control: max-age` (`0` = no expiry) |

## PowerShell Quickstart

### 1. Run tests and policy benchmark

```powershell
Set-Location cache-proxy\backend
npm test
npm run benchmark
```

### 2. Start the caching proxy server

```powershell
Set-Location cache-proxy\backend
$env:PORT = "3000"
$env:UPSTREAM_URL = "http://localhost:4000"
$env:CAPACITY = "100"
$env:POLICY = "lru"
$env:DEFAULT_TTL_MS = "30000"
npm start
```

### 3. Interact with the Proxy and REST API (`Invoke-RestMethod`)

Check server health and current stats:

```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/health"
Invoke-RestMethod -Uri "http://localhost:3000/api/stats"
```

Send proxied requests and inspect the `X-Cache` response header (`MISS` then `HIT`):

```powershell
$res1 = Invoke-WebRequest -Uri "http://localhost:3000/proxy/items?b=2&a=1"
$res1.Headers["X-Cache"]   # MISS

$res2 = Invoke-WebRequest -Uri "http://localhost:3000/proxy/items?a=1&b=2"
$res2.Headers["X-Cache"]   # HIT (query string normalized)
```

View recent proxy events and recorded trace:

```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/events?limit=20"
Invoke-RestMethod -Uri "http://localhost:3000/api/trace"
```

Switch eviction policy live (migrating cached entries):

```powershell
Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3000/api/policy" `
  -ContentType "application/json" `
  -Body '{"policy":"lfu"}'
```

Resize cache capacity (evicts excess entries when shrinking):

```powershell
Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3000/api/capacity" `
  -ContentType "application/json" `
  -Body '{"capacity":50}'
```

Replay the recorded request trace (requires at least 50 recorded requests) to compare policies:

```powershell
Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3000/api/replay" `
  -ContentType "application/json" `
  -Body '{"capacity":50}'
```

Clear cached entries:

```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/cache/clear"
```
