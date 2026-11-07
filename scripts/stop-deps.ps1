# Para PostgreSQL e Redis locais do ConnexaChat
$base = if ($env:CONEXA_DEPS) { $env:CONEXA_DEPS } else { "$env:USERPROFILE\ConexaDeps" }
& "$base\pg\pgsql\bin\pg_ctl.exe" -D "$base\pgdata" -m fast stop
& "$base\redis\redis-cli.exe" shutdown nosave
