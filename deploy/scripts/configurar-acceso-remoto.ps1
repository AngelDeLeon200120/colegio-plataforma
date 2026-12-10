# Explicación: prepara ESTA computadora para entrar al servidor desde fuera de la red del colegio, por Cloudflare Tunnel + Cloudflare Access.
# Explicación: agrega a ~/.ssh/config el nombre "colegio-remoto"; después se usa igual que la IP, por ejemplo:
#   ssh colegio-remoto
#   powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\publicar.ps1 -Servidor tecnoedu@colegio-remoto
# Explicación: requiere cloudflared instalado (winget install --id Cloudflare.cloudflared). Se puede volver a correr sin duplicar nada.
param(
  [string]$Dominio = 'ssh.tecnoedu.site',
  [string]$Alias = 'colegio-remoto'
)
$ErrorActionPreference = 'Stop'

# Explicación: busca cloudflared en las carpetas donde lo deja el instalador de Cloudflare y, si no, en el PATH.
$candidatos = @(
  (Join-Path ${env:ProgramFiles(x86)} 'cloudflared\cloudflared.exe'),
  (Join-Path $env:ProgramFiles 'cloudflared\cloudflared.exe')
)
$comando = Get-Command cloudflared -ErrorAction SilentlyContinue
if ($comando) { $candidatos += $comando.Source }
$cloudflared = $candidatos | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $cloudflared) {
  throw 'No se encontró cloudflared. Instálalo con: winget install --id Cloudflare.cloudflared  (y abre una ventana nueva de PowerShell).'
}

# Explicación: ssh de Windows no acepta espacios ni acentos en ProxyCommand; se usa el nombre corto 8.3 de la ruta (por ejemplo C:\PROGRA~2\...).
$corto = (New-Object -ComObject Scripting.FileSystemObject).GetFile($cloudflared).ShortPath
if ($corto -match '[^\x21-\x7E]') {
  throw "La ruta de cloudflared tiene espacios o acentos y no tiene nombre corto: $cloudflared"
}

# Explicación: si ya existe la entrada, no se toca.
$carpeta = Join-Path $env:USERPROFILE '.ssh'
$config = Join-Path $carpeta 'config'
New-Item -ItemType Directory -Force $carpeta | Out-Null
if ((Test-Path $config) -and (Select-String -Path $config -Pattern "^\s*Host\s+$([regex]::Escape($Alias))\s*$" -Quiet)) {
  Write-Host "Ya estaba configurado: ssh $Alias" -ForegroundColor DarkGray
  exit 0
}

# Explicación: entrada nueva. La llave es la misma de siempre; Cloudflare además pide iniciar sesión en el navegador (código al correo).
$bloque = @"

Host $Alias
  HostName $Dominio
  User tecnoedu
  IdentityFile ~/.ssh/colegio_server_ed25519
  IdentitiesOnly yes
  ProxyCommand $corto access ssh --hostname %h
"@
# Explicación: ssh no lee el archivo si empieza con la marca BOM, por eso se escribe en UTF-8 sin BOM.
[System.IO.File]::AppendAllText($config, ($bloque -replace "`r`n", "`n"), (New-Object System.Text.UTF8Encoding $false))
Write-Host "Listo. Prueba con: ssh $Alias" -ForegroundColor Green
