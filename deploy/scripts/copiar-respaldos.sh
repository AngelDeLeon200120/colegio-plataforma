#!/usr/bin/env bash
# Explicación: se instala en el BALANCEADOR como /usr/local/sbin/colegio-copiar-respaldos. Trae los respaldos del servidor de la plataforma.
# Explicación: lo ejecuta colegio-copia-respaldos.timer cada noche; a mano: sudo systemctl start colegio-copia-respaldos
set -euo pipefail

# Explicación: IP del servidor de la plataforma (la escribe preparar-copia-respaldos.sh).
. /etc/colegio-copia.env

# Explicación: aquí se guardan las copias y cuántos días se conservan (el servidor solo guarda 3).
DESTINO=/srv/respaldos-colegio
DIAS=30
LLAVE=/var/lib/colegio-respaldos/.ssh/id_ed25519

# Explicación: trae solo los archivos nuevos o cambiados. No borra nada aquí aunque el servidor ya los haya borrado.
rsync -rt --partial --chmod=D700,F600 \
  -e "ssh -i $LLAVE -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20" \
  "colegio-copia@$SERVIDOR:./" "$DESTINO/"

# Explicación: borra las copias con más de 30 días.
find "$DESTINO" -type f \( -name 'colegio_saas-*.sql.gz' -o -name 'uploads-*.tar.gz' \) -mtime +"$DIAS" -delete

echo "Copia lista en $DESTINO: $(find "$DESTINO" -type f -name 'colegio_saas-*.sql.gz' | wc -l) respaldos de la base, $(du -sh "$DESTINO" | cut -f1) en total."
