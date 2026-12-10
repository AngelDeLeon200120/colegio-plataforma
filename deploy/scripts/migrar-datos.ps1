# Explicación: copia la base y los archivos subidos de la computadora de desarrollo al servidor. Se usa UNA vez (migración);
# Explicación: REEMPLAZA los datos del servidor. Uso desde la carpeta del proyecto, con la plataforma local encendida (MySQL en 3399):
#   powershell -NoProfile -ExecutionPolicy Bypass -File deploy\scripts\migrar-datos.ps1
param(
  [string]$Servidor = 'tecnoedu@192.168.0.10',
  [string]$Llave = (Join-Path $env:USERPROFILE '.ssh\colegio_server_ed25519'),
  [string]$MysqlBin = 'C:\Program Files\MySQL\MySQL Server 8.0\bin',
  [int]$PuertoLocal = 3399,
  [string]$UploadsLocal = 'C:\Users\ANGEL~1.DEL\colegio-dev\uploads'
)
$ErrorActionPreference = 'Stop'
# Explicación: lo que se envía al servidor va en UTF-8 sin BOM; con BOM, bash no reconoce la primera línea.
$OutputEncoding = New-Object System.Text.UTF8Encoding $false
$temporal = Join-Path $env:TEMP 'colegio-migracion'
New-Item -ItemType Directory -Force $temporal | Out-Null
$dump = Join-Path $temporal 'colegio_saas.sql'
$archivos = Join-Path $temporal 'uploads.tar.gz'
$guion = Join-Path $temporal 'migrar-datos.sh'

# Explicación: copia de la base local (consistente, con rutinas y eventos), en UTF-8.
& (Join-Path $MysqlBin 'mysqldump.exe') -h 127.0.0.1 -P $PuertoLocal -u root --single-transaction --routines --events --triggers --hex-blob --set-gtid-purged=OFF --default-character-set=utf8mb4 --result-file=$dump colegio_saas
if ($LASTEXITCODE -ne 0) { throw 'No se pudo exportar la base local (¿está encendida la plataforma local?).' }

# Explicación: empaqueta la carpeta de archivos subidos.
tar -czf $archivos -C (Split-Path $UploadsLocal) (Split-Path $UploadsLocal -Leaf)
if ($LASTEXITCODE -ne 0) { throw 'No se pudieron empaquetar los archivos subidos.' }

# Explicación: en el servidor detiene la API, respalda lo que hubiera, importa la base, coloca los archivos con su dueño y vuelve a encender la API.
$remoto = @'
set -e
sudo systemctl stop colegio-api || true
sudo colegio-respaldo || true
sudo mysql --default-character-set=utf8mb4 colegio_saas < /tmp/colegio_saas.sql
sudo rm -rf /srv/colegio/uploads.anterior
sudo mv /srv/colegio/uploads /srv/colegio/uploads.anterior
sudo mkdir -p /srv/colegio/uploads
sudo tar -xzf /tmp/uploads.tar.gz -C /srv/colegio/uploads --strip-components=1
sudo chown -R colegio:colegio /srv/colegio/uploads
sudo chmod 750 /srv/colegio/uploads
sudo rm -rf /srv/colegio/uploads.anterior
rm -f /tmp/colegio_saas.sql /tmp/uploads.tar.gz
sudo systemctl start colegio-api
echo DATOS-MIGRADOS
'@
[System.IO.File]::WriteAllText($guion, ($remoto -replace "`r", ''), $OutputEncoding)

# Explicación: sube la base, los archivos y los pasos al servidor.
scp -q -i $Llave $dump $archivos $guion "${Servidor}:/tmp/"
if ($LASTEXITCODE -ne 0) { throw 'No se pudieron subir los datos al servidor.' }

# Explicación: corre los pasos en el servidor con una consola (-t), para que sudo pueda pedir la contraseña.
ssh -t -i $Llave $Servidor 'bash /tmp/migrar-datos.sh; resultado=$?; rm -f /tmp/migrar-datos.sh; exit $resultado'
if ($LASTEXITCODE -ne 0) { throw 'La importación en el servidor falló.' }

# Explicación: borra las copias temporales de esta computadora (traen datos personales).
Remove-Item $temporal -Recurse -Force
Write-Host 'Datos migrados al servidor.' -ForegroundColor Green
