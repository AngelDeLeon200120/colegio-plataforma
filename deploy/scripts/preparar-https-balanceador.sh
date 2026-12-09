#!/usr/bin/env bash
# Explicación: deja el balanceador con HTTPS usando una CA propia creada en el mismo balanceador. Se corre en el balanceador, con sudo, desde la carpeta donde se copiaron los archivos:
#   sudo bash /tmp/preparar-https-balanceador.sh 192.168.0.10
# Explicación: en esa carpeta deben estar también balanceador.conf y caido.html. La llave de la CA se crea en /etc/colegio/pki y nunca sale de ahí.
# Explicación: se puede volver a correr sin romper nada: la CA y el certificado que ya existen se respetan, y si Nginx marca error se regresa al sitio anterior.
set -euo pipefail

IP=${1:?Indica la IP del balanceador, por ejemplo: sudo bash /tmp/preparar-https-balanceador.sh 192.168.0.10}
ORIGEN=$(cd "$(dirname "$0")" && pwd)
PKI=${PKI:-/etc/colegio/pki}
SSL=${SSL:-/etc/nginx/ssl/colegio}
WEB=${WEB:-/var/www}
NGINX=${NGINX:-/etc/nginx}
SITIO="$NGINX/sites-available/balanceador"

for archivo in balanceador.conf caido.html; do
  if [ ! -f "$ORIGEN/$archivo" ]; then
    echo "Falta $ORIGEN/$archivo. Cópialo junto con este script." >&2
    exit 1
  fi
done

# Explicación: CA propia (válida 10 años). Es la que se instala una sola vez en cada equipo y celular.
install -d -m 700 "$PKI"
cd "$PKI"
if [ ! -f ca.key ]; then
  openssl genrsa -out ca.key 4096 2>/dev/null
  openssl req -x509 -new -key ca.key -sha256 -days 3650 -subj "/CN=CA Plataforma Colegio/O=Plataforma Colegio" -out ca.crt
  echo "CA nueva creada en $PKI."
fi

# Explicación: certificado del balanceador para su IP, válido 825 días (el máximo que aceptan iPhone y Mac). Solo se crea si falta o si cambió la IP.
if [ ! -f balanceador.crt ] || ! openssl x509 -in balanceador.crt -noout -ext subjectAltName 2>/dev/null | grep -q "IP Address:$IP"; then
  openssl genrsa -out balanceador.key 2048 2>/dev/null
  openssl req -new -key balanceador.key -subj "/CN=$IP/O=Plataforma Colegio" -out balanceador.csr
  printf 'subjectAltName=IP:%s\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n' "$IP" > balanceador.ext
  openssl x509 -req -in balanceador.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 825 -sha256 -extfile balanceador.ext -out balanceador.crt 2>/dev/null
  rm -f balanceador.csr balanceador.ext
fi
chmod 600 ca.key balanceador.key
chmod 644 ca.crt balanceador.crt

# Explicación: certificado y llave para Nginx; copia pública de la CA para http://IP/ca.crt; y la página del robot.
install -d -m 755 "$SSL" "$WEB/colegio-ca" "$WEB/colegio-caido"
install -m 644 balanceador.crt "$SSL/balanceador.crt"
install -m 600 balanceador.key "$SSL/balanceador.key"
install -m 644 ca.crt "$WEB/colegio-ca/colegio-ca.crt"
install -m 644 "$ORIGEN/caido.html" "$WEB/colegio-caido/caido.html"

# Explicación: guarda el sitio actual, pone el nuevo (sin finales de línea de Windows) y lo activa.
RESPALDO=""
if [ -f "$SITIO" ]; then
  RESPALDO="$NGINX/balanceador.respaldo-$(date +%F-%H%M%S)"
  cp "$SITIO" "$RESPALDO"
fi
sed 's/\r$//' "$ORIGEN/balanceador.conf" > "$SITIO"
ln -sf "$SITIO" "$NGINX/sites-enabled/balanceador"

# Explicación: si la configuración tiene errores, regresa al sitio anterior y no cambia nada más.
if ! nginx -t; then
  if [ -n "$RESPALDO" ]; then
    cp "$RESPALDO" "$SITIO"
    echo "La configuración nueva tiene errores; se regresó al sitio anterior ($RESPALDO)." >&2
  fi
  exit 1
fi
systemctl reload nginx

# Explicación: abre el puerto 443 si el firewall está instalado (si está apagado, no cambia nada).
if command -v ufw > /dev/null; then
  ufw allow 443/tcp > /dev/null
fi

rm -f "$ORIGEN/balanceador.conf" "$ORIGEN/caido.html"

echo
echo "Listo: https://$IP"
echo "Certificado vence: $(openssl x509 -in balanceador.crt -noout -enddate | cut -d= -f2)"
echo "Instala la CA en cada equipo y celular desde: http://$IP/ca.crt"
if [ -n "$RESPALDO" ]; then
  echo "Sitio anterior guardado en: $RESPALDO"
fi
