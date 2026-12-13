# Lancement de Finary Local sur localhost + LAN + Tailscale (port 3000)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Test-Path "dist")) {
  Write-Host "Build initial du frontend..." -ForegroundColor Yellow
  npm run build
}

Write-Host "Démarrage de Finary Local (Ctrl+C pour arrêter)..." -ForegroundColor Green
npm start
