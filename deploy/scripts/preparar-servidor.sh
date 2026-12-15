#!/usr/bin/env bash
# Explicación: deja listo un Ubuntu 26.04 recién instalado para la Plataforma Colegio. Se corre UNA vez, con sudo, desde la carpeta deploy:
#   sudo bash scripts/preparar-servidor.sh 192.168.0.10 [dominio]
# Explicación: el dominio es opcional (por ejemplo plataforma.midominio.com, publicado con Cloudflare Tunnel); se puede agregar después volviendo a correr el script.
# Explicación: se puede volver a correr sin romper nada; lo que ya existe (base, usuario, contraseñas, certificados) se respeta.
set -euo pipefail

IP=${1:?Indica la IP del servidor, por ejemplo: sudo bash scripts/preparar-servidor.sh 192.168.0.10}
DOMINIO=${2:-}
DEPLOY=$(cd "$(dirname "$0")/.." && pwd)

# Explicación: paquetes oficiales de Ubuntu: Node 22, npm, MySQL 8.4, Nginx y el firewall.
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq nodejs npm mysql-server nginx ufw openssl rsync

# Explicación: usuario del sistema para la API, sin contraseña ni consola; no puede iniciar sesión.
id colegio >/dev/null 2>&1 || useradd --system --home-dir /srv/colegio --shell /usr/sbin/nologin colegio

# Explicación: usuario del sistema con el que el balanceador se lleva los respaldos cada noche. No tiene contraseña;
# Explicación: solo entra con la llave del balanceador y solo puede leer /var/backups/colegio (lo limita autorizar-copia-respaldos.sh).
id colegio-copia >/dev/null 2>&1 || useradd --system --home-dir /var/lib/colegio-copia --create-home --shell /bin/sh colegio-copia
usermod -p '*' colegio-copia

# Explicación: carpetas de la aplicación. releases guarda cada versión, current apunta a la que está en uso y uploads los archivos subidos.
install -d -o root -g root -m 755 /srv/colegio /srv/colegio/releases
install -d -o colegio -g colegio -m 750 /srv/colegio/uploads
install -d -o root -g colegio -m 750 /etc/colegio
install -d -o root -g root -m 700 /etc/colegio/pki
install -d -o root -g colegio-copia -m 750 /var/backups/colegio
install -d -o root -g root -m 755 /var/www/colegio-ca

# Explicación: MySQL solo escucha dentro del servidor (127.0.0.1); se comprueba en lugar de suponerlo.
grep -Eq '^\s*bind-address\s*=\s*127\.0\.0\.1' /etc/mysql/mysql.conf.d/mysqld.cnf || {
  echo 'MySQL no está limitado a 127.0.0.1; revisa /etc/mysql/mysql.conf.d/mysqld.cnf' >&2
  exit 1
}
systemctl enable --now mysql

# Explicación: archivo de configuración de la API. La contraseña de la base y la clave de las sesiones se generan aquí y nunca se muestran.
if [ ! -f /etc/colegio/api.env ]; then
  CLAVE_DB=$(openssl rand -base64 36 | tr -d '/+=\n' | cut -c1-40)
  CLAVE_JWT=$(openssl rand -base64 64 | tr -d '\n')
  umask 027
  cat > /etc/colegio/api.env <<ENV
NODE_ENV=production
PORT=4000
API_WORKERS=$(nproc)
LOG_LEVEL=info
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=colegio_app
DB_PASSWORD=$CLAVE_DB
DB_NAME=colegio_saas
DB_POOL_SIZE=10
JWT_ACCESS_SECRET=$CLAVE_JWT
JWT_ACCESS_TTL=15m
REFRESH_TTL_DAYS=30
CORS_ORIGINS=https://$IP
UPLOADS_DIR=/srv/colegio/uploads
REMINDER_INTERVAL_HOURS=24
JOBS_ENABLED=true
ENV
  umask 022
  chown root:colegio /etc/colegio/api.env
  chmod 640 /etc/colegio/api.env
fi
grep -q '^API_WORKERS=' /etc/colegio/api.env || echo "API_WORKERS=$(nproc)" >> /etc/colegio/api.env

# Explicación: la API solo acepta peticiones de las direcciones de CORS_ORIGINS; se agregan la IP y el dominio si todavía no están.
for ORIGEN in "https://$IP" ${DOMINIO:+"https://$DOMINIO"}; do
  grep -Eq "^CORS_ORIGINS=(.*,)?${ORIGEN//./\\.}(,|$)" /etc/colegio/api.env || sed -i "s#^CORS_ORIGINS=.*#&,$ORIGEN#" /etc/colegio/api.env
done

# Explicación: base de datos y usuario de la aplicación; el usuario solo entra desde el propio servidor y solo a colegio_saas.
CLAVE_DB=$(grep '^DB_PASSWORD=' /etc/colegio/api.env | cut -d= -f2-)
mysql <<SQL
CREATE DATABASE IF NOT EXISTS colegio_saas CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'colegio_app'@'localhost' IDENTIFIED BY '$CLAVE_DB';
ALTER USER 'colegio_app'@'localhost' IDENTIFIED BY '$CLAVE_DB';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES, CREATE TEMPORARY TABLES, LOCK TABLES ON colegio_saas.* TO 'colegio_app'@'localhost';
FLUSH PRIVILEGES;
SQL

# Explicación: autoridad certificadora propia (CA) y certificado del servidor para la IP. La llave de la CA nunca sale de /etc/colegio/pki.
cd /etc/colegio/pki
if [ ! -f ca.key ]; then
  openssl genrsa -out ca.key 4096 2>/dev/null
  openssl req -x509 -new -key ca.key -sha256 -days 3650 -subj "/CN=CA Plataforma Colegio/O=Plataforma Colegio" -out ca.crt
fi
if [ ! -f servidor.crt ] || ! openssl x509 -in servidor.crt -noout -ext subjectAltName 2>/dev/null | grep -q "IP Address:$IP"; then
  openssl genrsa -out servidor.key 2048 2>/dev/null
  openssl req -new -key servidor.key -subj "/CN=$IP/O=Plataforma Colegio" -out servidor.csr
  printf 'subjectAltName=IP:%s\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n' "$IP" > servidor.ext
  openssl x509 -req -in servidor.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 825 -sha256 -extfile servidor.ext -out servidor.crt
  rm -f servidor.csr servidor.ext
fi
chmod 600 ca.key servidor.key
chmod 644 ca.crt servidor.crt
# Explicación: copia pública del certificado de la CA, para descargarlo desde http://IP/ca.crt e instalarlo en cada equipo.
install -m 644 ca.crt /var/www/colegio-ca/colegio-ca.crt
cd "$DEPLOY"

# Explicación: sitio de Nginx; se quita el sitio de ejemplo y se valida la configuración antes de recargar.
install -m 644 nginx/colegio.conf /etc/nginx/sites-available/colegio
ln -sfn /etc/nginx/sites-available/colegio /etc/nginx/sites-enabled/colegio
rm -f /etc/nginx/sites-enabled/default
# Explicación: si este equipo era el balanceador, su sitio se desactiva (queda guardado en sites-available): ahora la plataforma se sirve aquí mismo.
rm -f /etc/nginx/sites-enabled/balanceador
nginx -t
systemctl enable nginx
systemctl reload nginx || systemctl restart nginx

# Explicación: servicios de systemd (API y respaldo diario), el script de respaldo y el instalador de versiones.
install -m 644 systemd/colegio-api.service systemd/colegio-respaldo.service systemd/colegio-respaldo.timer /etc/systemd/system/
install -m 750 scripts/respaldo.sh /usr/local/sbin/colegio-respaldo
install -m 755 scripts/instalar-version.sh /usr/local/sbin/colegio-instalar-version

# Explicación: el usuario que publica (quien corrió este script con sudo) puede instalar versiones sin contraseña; solo ese comando, nada más.
PUBLICADOR=${SUDO_USER:-edu}
printf '%s ALL=(root) NOPASSWD: /usr/local/sbin/colegio-instalar-version\n' "$PUBLICADOR" > /etc/sudoers.d/90-colegio-publicar.tmp
chmod 440 /etc/sudoers.d/90-colegio-publicar.tmp
visudo -cf /etc/sudoers.d/90-colegio-publicar.tmp
mv -f /etc/sudoers.d/90-colegio-publicar.tmp /etc/sudoers.d/90-colegio-publicar
systemctl daemon-reload
systemctl enable colegio-api.service
systemctl enable --now colegio-respaldo.timer

# Explicación: firewall; por defecto se bloquea lo que entra y solo se abren SSH (22), HTTP (80) y HTTPS (443). El 4000 de la API y el 3306 de MySQL quedan cerrados.
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

# Explicación: si la API ya estaba corriendo, se reinicia para que tome los cambios de CORS_ORIGINS.
if systemctl is-active --quiet colegio-api; then
  systemctl restart colegio-api
fi

echo
echo "Servidor preparado. Falta instalar una versión de la aplicación (publicar.ps1) y, si aplica, migrar los datos."
