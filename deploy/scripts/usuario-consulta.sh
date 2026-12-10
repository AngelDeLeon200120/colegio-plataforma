#!/usr/bin/env bash
# Explicación: se corre en el SERVIDOR, con sudo, desde la carpeta deploy:
#   sudo bash scripts/usuario-consulta.sh
# Explicación: crea (o renueva) el usuario de MySQL "consulta", que solo puede LEER la base colegio_saas: no puede cambiar, borrar ni crear nada.
# Explicación: solo entra desde el propio servidor (localhost); desde la computadora se llega por SSH (TablePlus "Over SSH"). MySQL sigue cerrado a la red.
# Explicación: cada vez que se corre genera una contraseña nueva y la muestra una sola vez; también queda en /etc/colegio/consulta.env (solo root).
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo 'Córrelo con sudo: sudo bash scripts/usuario-consulta.sh' >&2
  exit 1
fi

# Explicación: contraseña larga al azar; se pasa a MySQL por la entrada estándar, así no aparece en la lista de procesos.
CLAVE=$(openssl rand -base64 36 | tr -d '/+=\n' | cut -c1-32)
mysql <<SQL
CREATE USER IF NOT EXISTS 'consulta'@'localhost' IDENTIFIED BY '$CLAVE';
ALTER USER 'consulta'@'localhost' IDENTIFIED BY '$CLAVE';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'consulta'@'localhost';
GRANT SELECT, SHOW VIEW ON colegio_saas.* TO 'consulta'@'localhost';
FLUSH PRIVILEGES;
SQL

# Explicación: copia de la contraseña que solo root puede leer, por si se pierde (se vuelve a ver con: sudo cat /etc/colegio/consulta.env).
umask 077
printf 'MYSQL_USUARIO=consulta\nMYSQL_CLAVE=%s\n' "$CLAVE" > /etc/colegio/consulta.env
chmod 600 /etc/colegio/consulta.env

echo
echo 'Usuario de solo lectura listo. Datos para TablePlus (sección 6 de la guía):'
echo '  MySQL  -> Host: 127.0.0.1   Puerto: 3306   Usuario: consulta   Base: colegio_saas'
echo "  Contraseña (se muestra solo ahora; guárdala en TablePlus): $CLAVE"
