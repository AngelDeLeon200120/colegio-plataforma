#!/usr/bin/env bash
# Explicación: se corre en el BALANCEADOR (192.168.0.10), una vez, con sudo, desde la carpeta deploy:
#   sudo bash scripts/preparar-copia-respaldos.sh 192.168.0.9
# Explicación: deja una copia nocturna de los respaldos del servidor en /srv/respaldos-colegio. Se puede volver a correr sin romper nada.
set -euo pipefail

SERVIDOR=${1:?Indica la IP del servidor de la plataforma, por ejemplo: sudo bash scripts/preparar-copia-respaldos.sh 192.168.0.9}
if ! printf '%s' "$SERVIDOR" | grep -Eq '^[0-9]{1,3}(\.[0-9]{1,3}){3}$'; then
  echo 'La IP del servidor no es válida.' >&2
  exit 1
fi
DEPLOY=$(cd "$(dirname "$0")/.." && pwd)

# Explicación: rsync copia solo lo nuevo; el cliente SSH ya viene con Ubuntu.
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq rsync openssh-client

# Explicación: usuario del sistema para la copia, sin contraseña ni consola.
id colegio-respaldos >/dev/null 2>&1 || useradd --system --home-dir /var/lib/colegio-respaldos --create-home --shell /usr/sbin/nologin colegio-respaldos
install -d -o colegio-respaldos -g colegio-respaldos -m 700 /var/lib/colegio-respaldos /var/lib/colegio-respaldos/.ssh /srv/respaldos-colegio

# Explicación: llave propia de este equipo para entrar al servidor (solo se crea si no existe). La parte privada no sale de aquí.
if [ ! -f /var/lib/colegio-respaldos/.ssh/id_ed25519 ]; then
  runuser -u colegio-respaldos -- ssh-keygen -q -t ed25519 -N '' -C "colegio-respaldos@$(hostname)" -f /var/lib/colegio-respaldos/.ssh/id_ed25519
fi

# Explicación: IP del servidor, el script de copia y su servicio programado.
printf 'SERVIDOR=%s\n' "$SERVIDOR" > /etc/colegio-copia.env
chmod 644 /etc/colegio-copia.env
install -m 755 "$DEPLOY/scripts/copiar-respaldos.sh" /usr/local/sbin/colegio-copiar-respaldos
install -m 644 "$DEPLOY/systemd/colegio-copia-respaldos.service" "$DEPLOY/systemd/colegio-copia-respaldos.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now colegio-copia-respaldos.timer

echo
echo "Copia programada (03:30 hora de Guatemala). Ahora autoriza esta llave en el servidor $SERVIDOR (guía, sección 9.3):"
echo
cat /var/lib/colegio-respaldos/.ssh/id_ed25519.pub
