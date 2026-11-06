# Desliga o ConnexaChat: backend, frontend, Redis e PostgreSQL.
# Uso: dois cliques em "Parar ConnexaChat.cmd" ou powershell -ExecutionPolicy Bypass -File scripts\stop-all.ps1

$root = Split-Path -Parent $PSScriptRoot
Write-Host "== Desligando o ConnexaChat ==" -ForegroundColor Cyan

# Processos Node do backend (dist/server.js) e do frontend (vite) desta pasta
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match 'dist/server\.js' -or ($_.CommandLine -match 'vite' -and $_.CommandLine -match [regex]::Escape($root)) }
foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
Write-Host "Backend/frontend encerrados: $(@($procs).Count) processo(s)."

# Fecha as janelas minimizadas abertas pelo start-all
Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" |
  Where-Object { $_.CommandLine -match 'title ConnexaChat (backend|frontend)' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

& powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "stop-deps.ps1")
Write-Host "Pronto." -ForegroundColor Green
