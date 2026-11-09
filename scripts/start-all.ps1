# Liga o ConnexaChat inteiro: PostgreSQL + Redis, backend (porta 8080) e frontend (porta 3000).
# Uso: dois cliques em "Iniciar ConnexaChat.cmd" (na pasta do projeto) ou
#      powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1
# O backend e o frontend abrem em janelas minimizadas ("ConnexaChat backend" / "ConnexaChat frontend").
# Não feche essas janelas: fechar = desligar o sistema. Para desligar tudo use "Parar ConnexaChat.cmd".

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

function Test-Port($port) {
  [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

Write-Host "== ConnexaChat ==" -ForegroundColor Cyan

# 1) Banco e Redis
Write-Host "[1/3] Banco de dados e Redis..."
& powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "start-deps.ps1")

# Certificado HTTPS da rede local (necessário para o microfone quando se acessa pelo IP)
if (-not (Test-Path (Join-Path $root "certs\server.crt"))) {
  & powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "generate-https-cert.ps1")
}

# 2) Backend: compila e roda sem recarga automática (mais estável no dia a dia)
if (Test-Port 8080) {
  Write-Host "[2/3] Backend já está rodando (porta 8080)."
} else {
  Write-Host "[2/3] Iniciando o backend..."
  Start-Process -FilePath "cmd.exe" -WindowStyle Minimized -WorkingDirectory (Join-Path $root "backend") `
    -ArgumentList '/k title ConnexaChat backend && npm.cmd run build && npm.cmd start'
}

# 3) Frontend: aceita acesso pelo IP da rede (vite host: true)
if (Test-Port 3000) {
  Write-Host "[3/3] Frontend já está rodando (porta 3000)."
} else {
  Write-Host "[3/3] Iniciando o frontend..."
  Start-Process -FilePath "cmd.exe" -WindowStyle Minimized -WorkingDirectory (Join-Path $root "frontend") `
    -ArgumentList '/k title ConnexaChat frontend && npm.cmd run dev'
}

# Espera os dois responderem (o backend compila antes de subir: ~30-60 s)
Write-Host "Aguardando o sistema responder..." -NoNewline
$deadline = (Get-Date).AddMinutes(3)
while (-not ((Test-Port 8080) -and (Test-Port 3000))) {
  if ((Get-Date) -gt $deadline) {
    Write-Host ""
    Write-Host "O sistema não respondeu em 3 minutos. Abra as janelas 'ConnexaChat backend' e 'ConnexaChat frontend' na barra de tarefas para ver o erro." -ForegroundColor Red
    exit 1
  }
  Start-Sleep -Seconds 3
  Write-Host "." -NoNewline
}
Write-Host " pronto!" -ForegroundColor Green

$lan = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -match '^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)' -and $_.PrefixOrigin -ne 'WellKnown' } |
  Select-Object -First 1 -ExpandProperty IPAddress

$scheme = if (Test-Path (Join-Path $root "certs\server.crt")) { "https" } else { "http" }
Write-Host ""
Write-Host "Neste computador:      $($scheme)://localhost:3000" -ForegroundColor Green
if ($lan) { Write-Host "Outros computadores:   $($scheme)://$($lan):3000" -ForegroundColor Green }
Write-Host ""
Start-Process "$($scheme)://localhost:3000"
