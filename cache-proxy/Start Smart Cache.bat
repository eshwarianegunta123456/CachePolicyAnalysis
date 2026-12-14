@echo off
setlocal EnableExtensions

set "ROOT=%~dp0"
if "%DELAY_MS%"=="" set "DELAY_MS=400"
if "%CAPACITY%"=="" set "CAPACITY=60"
if "%POLICY%"=="" set "POLICY=lru"

title Smart Caching Proxy Launcher
echo ============================================================
echo   Smart Caching Proxy - Windows Launcher
echo ============================================================
echo Project root: %ROOT%
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js was not found in PATH. Install Node.js 20+ and try again.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm was not found in PATH. Install Node.js 20+ and try again.
  pause
  exit /b 1
)

if not exist "%ROOT%tools\mock-upstream\index.js" (
  echo [ERROR] Missing tools\mock-upstream\index.js
  pause
  exit /b 1
)
if not exist "%ROOT%backend\src\server\index.js" (
  echo [ERROR] Missing backend\src\server\index.js
  pause
  exit /b 1
)
if not exist "%ROOT%frontend\package.json" (
  echo [ERROR] Missing frontend\package.json
  pause
  exit /b 1
)

if not exist "%ROOT%tools\mock-upstream\node_modules" (
  echo [ERROR] Missing dependencies in tools\mock-upstream\node_modules.
  echo         Run: cd tools\mock-upstream ^&^& npm install
  pause
  exit /b 1
)
if not exist "%ROOT%backend\node_modules" (
  echo [ERROR] Missing dependencies in backend\node_modules.
  echo         Run: cd backend ^&^& npm install
  pause
  exit /b 1
)
if not exist "%ROOT%frontend\node_modules" (
  echo [ERROR] Missing dependencies in frontend\node_modules.
  echo         Run: cd frontend ^&^& npm install
  pause
  exit /b 1
)

echo [1/3] Starting Mock Upstream server on http://localhost:4000 (DELAY_MS=%DELAY_MS%)...
start "Smart Cache - Mock Upstream (4000)" /D "%ROOT%tools\mock-upstream" cmd /k "set PORT=4000&& set DELAY_MS=%DELAY_MS%&& node index.js"

echo [2/3] Starting Proxy Backend server on http://localhost:3000 (POLICY=%POLICY%, CAPACITY=%CAPACITY%)...
start "Smart Cache - Proxy Backend (3000)" /D "%ROOT%backend" cmd /k "set PORT=3000&& set UPSTREAM_URL=http://localhost:4000&& set CAPACITY=%CAPACITY%&& set POLICY=%POLICY%&& node src\server\index.js"

echo [3/3] Starting Frontend Dev Server on http://localhost:5173...
start "Smart Cache - Frontend (5173)" /D "%ROOT%frontend" cmd /k "npm run dev"

echo.
echo Waiting for all 3 servers to become ready (matching demo.ps1 health checks)...

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $uOk=$false; $bOk=$false; $fOk=$false; for($i=0; $i -lt 60; $i++){ if(-not $uOk){ try{ $null=Invoke-RestMethod -Uri 'http://localhost:4000/_stats' -TimeoutSec 1; $uOk=$true }catch{} }; if(-not $bOk){ try{ $h=Invoke-RestMethod -Uri 'http://localhost:3000/api/health' -TimeoutSec 1; if($h.status -eq 'ok'){ $bOk=$true } }catch{} }; if(-not $fOk){ try{ $f=Invoke-WebRequest -Uri 'http://localhost:5173' -UseBasicParsing -TimeoutSec 1; if($f.StatusCode -eq 200){ $fOk=$true } }catch{} }; if($uOk -and $bOk -and $fOk){ break }; Start-Sleep -Milliseconds 500 }; Write-Host ('  Mock Upstream (4000) : ' + $(if($uOk){'READY'}else{'FAILED - see Mock Upstream window'})); Write-Host ('  Proxy Backend (3000) : ' + $(if($bOk){'READY'}else{'FAILED - see Proxy Backend window'})); Write-Host ('  Frontend Vite (5173) : ' + $(if($fOk){'READY'}else{'FAILED - see Frontend window'})); if(-not ($uOk -and $bOk -and $fOk)){ exit 1 }"

if errorlevel 1 (
  echo.
  echo [ERROR] One or more servers failed to start within 30 seconds.
  echo         Check the open server terminal windows for error logs.
  pause
  exit /b 1
)

echo.
echo All servers are ready! Opening dashboard at http://localhost:5173 ...
start "" "http://localhost:5173"

echo.
echo Dashboard opened. Keep the three server windows open to monitor logs.
echo Optional: run traffic with "node tools\loadgen.js --requests 500 --pattern zipf"
echo.
pause
exit /b 0
