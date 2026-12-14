#!/usr/bin/env bash
set -euo pipefail

IP=${1:?Indica la IP que se queda fija, por ejemplo: sudo bash scripts/fijar-ip.sh 192.168.0.5}
PUERTA=${2:-192.168.0.1}
ARCHIVO=/etc/netplan/90-ip-fija.yaml

INTERFAZ=$(ip -4 route show default | awk '{print $5; exit}')
if [ -z "$INTERFAZ" ]; then
  echo "No se encontró la interfaz con salida a internet." >&2
  exit 1
fi
case "$INTERFAZ" in
  wl*)
    echo "La interfaz $INTERFAZ es Wi-Fi; este script es para el cable de red." >&2
    exit 1
    ;;
esac
if ! ip -4 addr show "$INTERFAZ" | grep -q "inet $IP/"; then
  echo "La interfaz $INTERFAZ no tiene ahora la IP $IP. Revisa la IP antes de fijarla." >&2
  exit 1
fi

cat > "$ARCHIVO" <<NETPLAN
network:
  version: 2
  ethernets:
    $INTERFAZ:
      dhcp4: false
      addresses: [$IP/24]
      routes:
        - to: default
          via: $PUERTA
      nameservers:
        addresses: [$PUERTA, 1.1.1.1]
NETPLAN
chmod 600 "$ARCHIVO"

netplan generate
netplan apply
sleep 3

ip -4 addr show "$INTERFAZ" | grep "inet "
if ping -c 1 -W 3 "$PUERTA" >/dev/null && getent hosts cloudflare.com >/dev/null; then
  echo "Listo: $INTERFAZ queda fija en $IP (MAC $(cat /sys/class/net/"$INTERFAZ"/address))."
else
  echo "La IP quedó fija, pero no hay salida a internet. Para volver a DHCP: sudo rm $ARCHIVO && sudo netplan apply" >&2
  exit 1
fi
