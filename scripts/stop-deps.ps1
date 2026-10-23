# Para PostgreSQL e Redis locais do ConnexaChat
$base = "$env:LOCALAPPDATA\ConexaDeps"
& "$base\pg\pgsql\bin\pg_ctl.exe" -D "$base\pgdata" -m fast stop
& "$base\redis\redis-cli.exe" shutdown nosave
