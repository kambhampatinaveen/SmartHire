<#
.SYNOPSIS
Starts SmartHire infrastructure (PostgreSQL & Redis via Docker Compose if available),
FastAPI backend, Celery worker (--pool=solo on Windows), Celery Beat, and Vite frontend.
#>

$ErrorActionPreference = "Continue"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"
$VenvScripts = Join-Path $BackendDir ".venv\Scripts"

if (-not (Test-Path $VenvPython)) {
    Write-Error "Backend virtual environment not found at $VenvPython. Run python -m venv .venv and pip install -r requirements.txt first."
    exit 1
}

Write-Host "Checking Docker for PostgreSQL & Redis..." -ForegroundColor Cyan
$dockerRunning = $false
try {
    docker info *> $null
    if ($LASTEXITCODE -eq 0) { $dockerRunning = $true }
} catch {
    $dockerRunning = $false
}

if ($dockerRunning) {
    Push-Location $RootDir
    docker compose up -d
    Pop-Location
} else {
    Write-Warning "Docker daemon is not running. Start Docker Desktop if you need local PostgreSQL (port 5433) and Redis (port 6379) for Celery."
}

$celeryPoolArg = if ($env:OS -eq "Windows_NT") { "--pool=solo" } else { "" }

Write-Host "Starting FastAPI server on http://localhost:8000 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$BackendDir'; & '$VenvScripts\uvicorn.exe' app.main:app --reload --host 0.0.0.0 --port 8000"
)

Write-Host "Starting Celery worker ($celeryPoolArg) ..." -ForegroundColor Green
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$BackendDir'; & '$VenvScripts\celery.exe' -A app.celery_app worker --loglevel=info $celeryPoolArg"
)

Write-Host "Starting Celery Beat scheduler ..." -ForegroundColor Green
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$BackendDir'; & '$VenvScripts\celery.exe' -A app.celery_app beat --loglevel=info"
)

Write-Host "Starting Vite frontend on http://localhost:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$FrontendDir'; npm run dev -- --port 5173"
)

Write-Host "All SmartHire services launched in separate terminals." -ForegroundColor Cyan
