#!/usr/bin/env bash
# Explicación: se corre en el SERVIDOR de la plataforma, una vez, con sudo. Autoriza la llave del balanceador para llevarse los respaldos:
#   sudo bash scripts/autorizar-copia-respaldos.sh "ssh-ed25519 AAAA... colegio-respaldos@tecnoedu" 192.168.0.10
# Explicación: la llave solo sirve desde esa IP y solo para LEER /var/backups/colegio con rsync: no abre consola, no reenvía puertos ni puede borrar o escribir.
set -euo pipefail

LLAVE=${1:?Indica la llave pública que mostró preparar-copia-respaldos.sh en el balanceador, entre comillas}
ORIGEN=${2:-192.168.0.10}

# Explicación: solo se aceptan llaves ed25519 de una sola línea, para no autorizar algo distinto por error.
case "$LLAVE$ORIGEN" in
  *$'\n'* | *$'\r'*)
    echo 'La llave o la IP traen saltos de línea; copia solo la línea de la llave.' >&2
    exit 1
    ;;
esac
if ! printf '%s' "$LLAVE" | grep -Eq '^ssh-ed25519 [A-Za-z0-9+/=]+( [^[:cntrl:]"]*)?$'; then
  echo 'La llave no parece una llave pública ssh-ed25519 completa.' >&2
  exit 1
fi
if ! printf '%s' "$ORIGEN" | grep -Eq '^[0-9]{1,3}(\.[0-9]{1,3}){3}$'; then
  echo 'La IP del balanceador no es válida.' >&2
  exit 1
fi

# Explicación: rrsync viene con el paquete rsync y es el que limita la llave a leer una sola carpeta.
RRSYNC=$(command -v rrsync || true)
if [ -z "$RRSYNC" ]; then
  echo 'No se encontró rrsync; corre primero preparar-servidor.sh (instala rsync).' >&2
  exit 1
fi
id colegio-copia >/dev/null 2>&1 || { echo 'Falta el usuario colegio-copia; corre primero preparar-servidor.sh.' >&2; exit 1; }

# Explicación: reemplaza la llave autorizada (si se vuelve a correr, queda solo la nueva).
CASA=$(getent passwd colegio-copia | cut -d: -f6)
install -d -o colegio-copia -g colegio-copia -m 700 "$CASA/.ssh"
printf 'restrict,from="%s",command="%s -ro /var/backups/colegio" %s\n' "$ORIGEN" "$RRSYNC" "$LLAVE" > "$CASA/.ssh/authorized_keys"
chown colegio-copia:colegio-copia "$CASA/.ssh/authorized_keys"
chmod 600 "$CASA/.ssh/authorized_keys"

echo "Listo: el equipo $ORIGEN puede llevarse los respaldos (solo lectura)."
