#!/usr/bin/env bash
# Explicación: respalda la base colegio_saas y la carpeta de archivos subidos. Se instala como /usr/local/sbin/colegio-respaldo.
# Explicación: lo ejecuta colegio-respaldo.timer cada día; también se puede correr a mano con: sudo colegio-respaldo
set -euo pipefail

# Explicación: carpeta de respaldos, cuántos días se guardan en este servidor y marca de tiempo para el nombre del archivo.
# Explicación: aquí solo se guardan 3 días para no llenar el SSD; el balanceador se lleva una copia cada noche y la guarda 30 días.
DESTINO=/var/backups/colegio
DIAS=3
FECHA=$(date -u +%Y%m%d-%H%M)

# Explicación: los respaldos traen datos personales. Solo los lee root y, si existe, el usuario colegio-copia (el que usa el balanceador para llevárselos).
GRUPO=root
if getent group colegio-copia >/dev/null; then
  GRUPO=colegio-copia
fi
umask 027
install -d -o root -g "$GRUPO" -m 750 "$DESTINO"

# Explicación: copia consistente de la base sin bloquear la plataforma; entra como root de MySQL por el socket local, sin contraseña.
mysqldump --single-transaction --routines --events --triggers --hex-blob --default-character-set=utf8mb4 colegio_saas \
  | gzip -9 > "$DESTINO/colegio_saas-$FECHA.sql.gz"

# Explicación: archivos subidos (material de actividades, entregas, adjuntos).
tar -czf "$DESTINO/uploads-$FECHA.tar.gz" -C /srv/colegio uploads

# Explicación: todos los respaldos quedan con el mismo dueño y permisos (también los de antes de este cambio).
find "$DESTINO" -type f \( -name 'colegio_saas-*.sql.gz' -o -name 'uploads-*.tar.gz' \) -exec chown root:"$GRUPO" {} + -exec chmod 640 {} +

# Explicación: borra los respaldos con más de 3 días.
find "$DESTINO" -type f \( -name 'colegio_saas-*.sql.gz' -o -name 'uploads-*.tar.gz' \) -mtime +"$DIAS" -delete

echo "Respaldo listo: $DESTINO (base y archivos, $FECHA UTC)"
