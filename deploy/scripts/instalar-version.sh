#!/usr/bin/env bash
# Explicación: instala en el servidor una versión de la aplicación ya subida como .tar.gz y la pone en uso.
# Explicación: queda instalado como /usr/local/sbin/colegio-instalar-version y lo llama publicar.ps1:
#   sudo colegio-instalar-version /tmp/colegio-<commit>.tar.gz <commit>
# Explicación: si algo falla antes del cambio de versión, la versión anterior sigue funcionando.
set -euo pipefail

PAQUETE=${1:?Falta el archivo .tar.gz de la versión}
VERSION=${2:?Falta el identificador de la versión (commit)}
DESTINO=/srv/colegio/releases/$VERSION
GUARDAR=5

# Explicación: descomprime la versión en su propia carpeta (si ya existía, se reemplaza).
rm -rf "$DESTINO"
install -d -m 755 "$DESTINO"
tar -xzf "$PAQUETE" -C "$DESTINO"

# Explicación: dependencias de la API, solo las de producción, exactamente las del package-lock.
cd "$DESTINO/backend"
npm ci --omit=dev --no-audit --no-fund --loglevel=error

# Explicación: compila la página en el servidor (mismo origen: VITE_API_URL vacío) y borra lo que solo hacía falta para compilar.
cd "$DESTINO/frontend"
npm ci --no-audit --no-fund --loglevel=error
VITE_API_URL= npm run build --silent
rm -rf node_modules

# Explicación: los archivos quedan de root y legibles; el usuario colegio solo puede leerlos, no cambiarlos.
chown -R root:root "$DESTINO"
chmod -R a+rX,go-w "$DESTINO"

# Explicación: cambia la versión en uso de golpe (enlace current), reinicia la API y recarga Nginx.
ln -sfn "$DESTINO" /srv/colegio/current.nueva
mv -Tf /srv/colegio/current.nueva /srv/colegio/current
systemctl restart colegio-api
systemctl reload nginx

# Explicación: espera a que la API responda; si no responde, avisa con las últimas líneas del registro.
for intento in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:4000/api/v1/health >/dev/null 2>&1; then
    echo "Versión $VERSION en uso."
    break
  fi
  if [ "$intento" -eq 30 ]; then
    echo "La API no respondió. Últimas líneas del registro:" >&2
    journalctl -u colegio-api -n 30 --no-pager >&2
    exit 1
  fi
  sleep 1
done

# Explicación: guarda solo las 5 versiones más recientes (para poder volver atrás) y borra el paquete subido.
ls -1dt /srv/colegio/releases/*/ | tail -n +$((GUARDAR + 1)) | while read -r vieja; do
  [ "$(readlink -f /srv/colegio/current)" = "$(readlink -f "$vieja")" ] || rm -rf "$vieja"
done
rm -f "$PAQUETE"
