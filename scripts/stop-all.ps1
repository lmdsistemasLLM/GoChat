# Desliga o ConnexaChat: backend, frontend, Redis e PostgreSQL.
# Uso: dois cliques em "Parar ConnexaChat.cmd" ou powershell -ExecutionPolicy Bypass -File scripts\stop-all.ps1

$root = Split-Path -Parent $PSScriptRoot
Write-Host "== Desligando o ConnexaChat ==" -ForegroundColor Cyan

# Processos Node do backend (dist/server.js) e do frontend (vite) desta pasta
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match 'dist/server\.js' -or ($_.CommandLine -match 'vite' -and $_.CommandLine -match [regex]::Escape($root)) }
foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
Write-Host "Backend/frontend encerrados: $(@($procs).Count) processo(s)."

# Abertos em janela de Administrador o Windows esconde a linha de comando: encerra pelo dono das portas
foreach ($port in 3000, 8080) {
  $owner = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
  if ($owner -and (Get-Process -Id $owner -ErrorAction SilentlyContinue).Name -eq "node") {
    try { Stop-Process -Id $owner -Force -ErrorAction Stop }
    catch { Write-Host "Não consegui encerrar o processo da porta $port. Feche a janela dele ou rode como Administrador." -ForegroundColor Yellow }
  }
}

# Fecha as janelas minimizadas abertas pelo start-all
Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" |
  Where-Object { $_.CommandLine -match 'title ConnexaChat (backend|frontend)' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

& powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "stop-deps.ps1")
Write-Host "Pronto." -ForegroundColor Green
