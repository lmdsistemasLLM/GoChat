# Inicia PostgreSQL (porta 5433) e Redis (porta 6379) instalados em modo portatil
# Pasta do PostgreSQL/Redis portateis. Fica no perfil do usuario (fora do AppData) porque programas
# instalados pela Microsoft Store, como o app do Claude, enxergam outra versao do AppData\Local.
$base = if ($env:CONEXA_DEPS) { $env:CONEXA_DEPS } else { "$env:USERPROFILE\ConexaDeps" }
if (-not (Test-Path "$base\pg\pgsql\bin\pg_ctl.exe")) { Write-Host "PostgreSQL nao encontrado em $base" -ForegroundColor Red; exit 1 }
$pgBin = "$base\pg\pgsql\bin"

& "$pgBin\pg_ctl.exe" -D "$base\pgdata" status *> $null
if ($LASTEXITCODE -ne 0) {
  & "$pgBin\pg_ctl.exe" -D "$base\pgdata" -l "$base\pg.log" -o "-p 5433" -w start
} else {
  Write-Host "PostgreSQL ja esta rodando."
}

$redisUp = Get-NetTCPConnection -LocalPort 6379 -State Listen -ErrorAction SilentlyContinue
if (-not $redisUp) {
  Start-Process -FilePath "$base\redis\redis-server.exe" -ArgumentList "`"$base\redis.conf`"" -WindowStyle Hidden
  Start-Sleep -Seconds 1
}
& "$base\redis\redis-cli.exe" ping
