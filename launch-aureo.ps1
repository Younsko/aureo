$ErrorActionPreference = "SilentlyContinue"
$AppDir = $PSScriptRoot
$Port = 3000
$Url = "http://localhost:$Port"

function Test-AureoReady {
  try {
    $resp = Invoke-WebRequest -Uri "$Url/api/health" -UseBasicParsing -TimeoutSec 2
    return ($resp.StatusCode -eq 200)
  } catch {
    return $false
  }
}

if (-not (Test-AureoReady)) {
  if (-not (Test-Path (Join-Path $AppDir "dist"))) {
    Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run build" -WorkingDirectory $AppDir -WindowStyle Hidden -Wait
  }
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm start" -WorkingDirectory $AppDir -WindowStyle Hidden
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 400
    if (Test-AureoReady) { break }
  }
}

Start-Process $Url
