#!/usr/bin/env bash
# Explicación: firma con la CA propia un certificado HTTPS para el balanceador. Se corre en el servidor de la plataforma (donde vive la CA), con sudo:
#   sudo bash /tmp/certificado-balanceador.sh 192.168.0.10
# Explicación: la llave de la CA no sale de /etc/colegio/pki; solo se entregan el certificado del balanceador, su llave y la parte pública de la CA.
set -euo pipefail

IP=${1:?Indica la IP del balanceador, por ejemplo: sudo bash /tmp/certificado-balanceador.sh 192.168.0.10}
USUARIO=${SUDO_USER:-root}
NOMBRE="balanceador-$IP"
SALIDA="/tmp/certificado-$IP"

# Explicación: sin la CA no hay con qué firmar; se crea con scripts/preparar-servidor.sh.
cd /etc/colegio/pki
if [ ! -f ca.key ] || [ ! -f ca.crt ]; then
  echo "No existe la CA en /etc/colegio/pki. Primero corre scripts/preparar-servidor.sh." >&2
  exit 1
fi

# Explicación: llave nueva del balanceador y certificado válido 825 días (el máximo que aceptan iPhone y Mac) para su IP.
openssl genrsa -out "$NOMBRE.key" 2048 2>/dev/null
openssl req -new -key "$NOMBRE.key" -subj "/CN=$IP/O=Plataforma Colegio" -out "$NOMBRE.csr"
printf 'subjectAltName=IP:%s\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n' "$IP" > "$NOMBRE.ext"
openssl x509 -req -in "$NOMBRE.csr" -CA ca.crt -CAkey ca.key -CAcreateserial -days 825 -sha256 -extfile "$NOMBRE.ext" -out "$NOMBRE.crt" 2>/dev/null
rm -f "$NOMBRE.csr" "$NOMBRE.ext"
chmod 600 "$NOMBRE.key"
chmod 644 "$NOMBRE.crt"

# Explicación: copia para llevar al balanceador, en una carpeta que solo puede leer quien corrió el comando.
rm -rf "$SALIDA"
install -d -m 700 -o "$USUARIO" "$SALIDA"
install -m 600 -o "$USUARIO" "$NOMBRE.key" "$SALIDA/balanceador.key"
install -m 644 -o "$USUARIO" "$NOMBRE.crt" "$SALIDA/balanceador.crt"
install -m 644 -o "$USUARIO" ca.crt "$SALIDA/colegio-ca.crt"

echo "Listo. Vence: $(openssl x509 -in "$NOMBRE.crt" -noout -enddate | cut -d= -f2)"
echo "Archivos para el balanceador en $SALIDA: balanceador.crt, balanceador.key y colegio-ca.crt"
