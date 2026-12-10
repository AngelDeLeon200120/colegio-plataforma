# Explicación: publica en el servidor la versión del último commit (lo que está en Git, no los cambios sin commit). Uso desde la carpeta del proyecto:
#   powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\publicar.ps1
param(
  [string]$Servidor = 'tecnoedu@192.168.0.10',
  [string]$Llave = (Join-Path $env:USERPROFILE '.ssh\colegio_server_ed25519')
)
$ErrorActionPreference = 'Stop'

# Explicación: carpeta raíz del proyecto (dos niveles arriba de este script) y commit que se va a publicar.
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Set-Location $raiz
$version = (git rev-parse --short HEAD).Trim()

# Explicación: avisa si hay cambios sin commit, porque esos no se publican.
$pendientes = git status --porcelain -- backend frontend
if ($pendientes) {
  Write-Host 'Aviso: hay cambios sin commit en backend o frontend; no se incluyen en esta publicación:' -ForegroundColor Yellow
  $pendientes | ForEach-Object { Write-Host "  $_" }
}

# Explicación: empaqueta solo backend y frontend tal como están en el commit.
$paquete = Join-Path $env:TEMP "colegio-$version.tar.gz"
git archive --format=tar.gz -o $paquete HEAD backend frontend

# Explicación: sube el paquete a /tmp del servidor por SSH con la llave.
scp -q -i $Llave $paquete "${Servidor}:/tmp/"
if ($LASTEXITCODE -ne 0) { throw 'No se pudo subir la versión al servidor.' }

# Explicación: instala la versión con el comando del servidor (dependencias, compilación de la página, cambio de versión y reinicio); es lo único que se permite con sudo sin contraseña.
ssh -i $Llave $Servidor "sudo -n /usr/local/sbin/colegio-instalar-version /tmp/colegio-$version.tar.gz $version"
if ($LASTEXITCODE -ne 0) { throw 'La instalación en el servidor falló; la versión anterior sigue en uso.' }

Remove-Item $paquete -Force
Write-Host "Publicada la versión $version en https://$($Servidor.Split('@')[1])" -ForegroundColor Green
