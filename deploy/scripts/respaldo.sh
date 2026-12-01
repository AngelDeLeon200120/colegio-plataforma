#!/usr/bin/env bash
# Explicación: respalda la base colegio_saas y la carpeta de archivos subidos. Se instala como /usr/local/sbin/colegio-respaldo.
# Explicación: lo ejecuta colegio-respaldo.timer cada día; también se puede correr a mano con: sudo colegio-respaldo
set -euo pipefail

# Explicación: carpeta de respaldos, cuántos días se guardan y marca de tiempo para el nombre del archivo.
DESTINO=/var/backups/colegio
DIAS=14
FECHA=$(date -u +%Y%m%d-%H%M)

# Explicación: solo root puede leer los respaldos (traen datos personales de estudiantes y familias).
umask 077
mkdir -p "$DESTINO"

# Explicación: copia consistente de la base sin bloquear la plataforma; entra como root de MySQL por el socket local, sin contraseña.
mysqldump --single-transaction --routines --events --triggers --hex-blob --default-character-set=utf8mb4 colegio_saas \
  | gzip -9 > "$DESTINO/colegio_saas-$FECHA.sql.gz"

# Explicación: archivos subidos (material de actividades, entregas, adjuntos).
tar -czf "$DESTINO/uploads-$FECHA.tar.gz" -C /srv/colegio uploads

# Explicación: borra los respaldos con más de 14 días.
find "$DESTINO" -type f \( -name 'colegio_saas-*.sql.gz' -o -name 'uploads-*.tar.gz' \) -mtime +"$DIAS" -delete

echo "Respaldo listo: $DESTINO (base y archivos, $FECHA UTC)"
