# Active le démarrage automatique d'Aureo à l'ouverture de session Windows (pour accès permanent via Tailscale)
$AppDir = $PSScriptRoot
$StartupDir = [Environment]::GetFolderPath("Startup")
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut((Join-Path $StartupDir "Aureo-Server.lnk"))
$Shortcut.TargetPath = "cmd.exe"
$Shortcut.Arguments = "/c cd /d `"$AppDir`" && npm start"
$Shortcut.WorkingDirectory = $AppDir
$Shortcut.WindowStyle = 7
$Shortcut.IconLocation = (Join-Path $AppDir "public\aureo.ico")
$Shortcut.Save()
Write-Host "Démarrage automatique activé : $StartupDir\Aureo-Server.lnk" -ForegroundColor Green
