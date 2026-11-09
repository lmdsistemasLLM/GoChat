# Gera o certificado HTTPS da rede local em certs\ (server.key e server.crt), valendo para localhost e
# para os IPs atuais desta maquina. Rode de novo se o IP do computador mudar e reinicie o sistema.
# Com esses arquivos presentes, backend e frontend sobem em HTTPS; apagando a pasta certs, voltam a HTTP.

$root = Split-Path -Parent $PSScriptRoot
$certs = Join-Path $root "certs"
New-Item -ItemType Directory -Force $certs | Out-Null

$openssl = (Get-Command openssl.exe -ErrorAction SilentlyContinue).Source
if (-not $openssl) {
  $openssl = @("$env:ProgramFiles\Git\usr\bin\openssl.exe", "$env:ProgramFiles\Git\mingw64\bin\openssl.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $openssl) { Write-Host "OpenSSL nao encontrado (vem junto com o Git for Windows)." -ForegroundColor Red; exit 1 }

$ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -notmatch '^169\.254\.' } | Select-Object -ExpandProperty IPAddress -Unique
$san = (@("DNS:localhost", "DNS:$env:COMPUTERNAME") + ($ips | ForEach-Object { "IP:$_" })) -join ","

& $openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 825 `
  -keyout (Join-Path $certs "server.key") -out (Join-Path $certs "server.crt") `
  -subj "/CN=ConnexaChat rede local" `
  -addext "subjectAltName=$san" `
  -addext "basicConstraints=critical,CA:TRUE,pathlen:0" `
  -addext "keyUsage=critical,digitalSignature,keyEncipherment,keyCertSign" `
  -addext "extendedKeyUsage=serverAuth" 2>$null

if (-not (Test-Path (Join-Path $certs "server.crt"))) { Write-Host "Falha ao gerar o certificado." -ForegroundColor Red; exit 1 }
Write-Host "Certificado gerado em $certs para: $san" -ForegroundColor Green
