<#
.SYNOPSIS
  One-command PowerShell demo for Smart Caching Proxy.
  Starts mock-upstream (4000), backend proxy (3000), and Vite frontend (5173),
  seeds Zipfian + recency workloads with loadgen.js, and opens the dashboard.
#>
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

Write-Host "Starting Smart Caching Proxy demo stack..." -ForegroundColor Cyan

$env:PORT = "4000"
$env:DELAY_MS = if ($env:DELAY_MS) { $env:DELAY_MS } else { "400" }
$upstream = Start-Process -FilePath "node" -ArgumentList "index.js" -WorkingDirectory "$root\tools\mock-upstream" -PassThru -NoNewWindow

$env:PORT = "3000"
$env:UPSTREAM_URL = "http://localhost:4000"
$env:CAPACITY = if ($env:CAPACITY) { $env:CAPACITY } else { "60" }
$env:POLICY = if ($env:POLICY) { $env:POLICY } else { "lru" }
$proxy = Start-Process -FilePath "node" -ArgumentList "src\server\index.js" -WorkingDirectory "$root\backend" -PassThru -NoNewWindow

$frontend = Start-Process -FilePath "node" -ArgumentList "node_modules\vite\bin\vite.js" -WorkingDirectory "$root\frontend" -PassThru -NoNewWindow

try {
  Write-Host "Waiting for mock-upstream (4000), backend (3000), and frontend (5173)..."
  $ready = $false
  for ($i = 0; $i -lt 50; $i++) {
    try {
      $null = Invoke-RestMethod -Uri "http://localhost:4000/_stats" -TimeoutSec 1
      $h = Invoke-RestMethod -Uri "http://localhost:3000/api/health" -TimeoutSec 1
      $f = Invoke-WebRequest -Uri "http://localhost:5173" -UseBasicParsing -TimeoutSec 1
      if ($h.status -eq "ok" -and $f.StatusCode -eq 200) {
        $ready = $true
        break
      }
    } catch {
      Start-Sleep -Milliseconds 250
    }
  }

  if (-not $ready) {
    throw "Timed out waiting for one or more demo services to become ready."
  }

  Write-Host "`nRunning Zipfian traffic workload (250 requests)..." -ForegroundColor Green
  node "$root\tools\loadgen.js" --requests 250 --pattern zipf --alpha 1.0 --unique 250 --concurrency 15

  Write-Host "`nRunning Recency-biased traffic workload (250 requests)..." -ForegroundColor Green
  node "$root\tools\loadgen.js" --requests 250 --pattern recency --window 35 --unique 250 --concurrency 15

  Write-Host "`nOpening dashboard at http://localhost:5173 ..." -ForegroundColor Cyan
  Start-Process "http://localhost:5173"

  Write-Host "`nDemo stack is running. Press ENTER to stop all servers and exit." -ForegroundColor Yellow
  [void](Read-Host)
} finally {
  Write-Host "Stopping demo servers..." -ForegroundColor Yellow
  if ($frontend -and -not $frontend.HasExited) { Stop-Process -Id $frontend.Id -Force }
  if ($proxy -and -not $proxy.HasExited) { Stop-Process -Id $proxy.Id -Force }
  if ($upstream -and -not $upstream.HasExited) { Stop-Process -Id $upstream.Id -Force }
}
