#!/usr/bin/env bash
# Automated provisioning script for Raspberry Pi 4 Model B (4GB RAM) + Camera OV5647
# Target OS: Raspberry Pi OS Bookworm (64-bit)
set -euo pipefail

CONFIG_TXT="/boot/firmware/config.txt"
AP_NAME="SignCam-AI"
AP_PSK="${SIGNCAM_AP_PSK:-12345678}"
AP_BAND="${SIGNCAM_AP_BAND:-a}" # 'a' = 5GHz, 'bg' = 2.4GHz
SERVICE_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "[1/5] Installing system dependencies (Picamera2, SPI, ALSA, Avahi mDNS)..."
sudo apt-get update -qq
sudo apt-get install -y python3-picamera2 python3-aiohttp python3-pil python3-spidev \
    python3-rpi.gpio alsa-utils avahi-daemon network-manager fonts-dejavu-core

echo "[2/5] Configuring ${CONFIG_TXT} for OV5647 CSI-2, SPI0, and I2S Full-Duplex..."
ensure_line() {
  local line="$1"
  if ! grep -qxF "${line}" "${CONFIG_TXT}"; then
    echo "${line}" | sudo tee -a "${CONFIG_TXT}" >/dev/null
  fi
}
ensure_line "camera_auto_detect=0"
ensure_line "dtoverlay=ov5647"
ensure_line "dtparam=spi=on"
ensure_line "dtparam=i2s=on"
ensure_line "dtoverlay=googlevoicehat-soundcard"

echo "[3/5] Setting mDNS hostname 'signcam' (signcam.local)..."
sudo hostnamectl set-hostname signcam
sudo systemctl enable --now avahi-daemon

echo "[4/5] Configuring NetworkManager Hotspot '${AP_NAME}' at static IP 192.168.4.1/24..."
if nmcli con show "${AP_NAME}" >/dev/null 2>&1; then
  sudo nmcli con delete "${AP_NAME}"
fi
sudo nmcli con add type wifi ifname wlan0 con-name "${AP_NAME}" autoconnect yes ssid "${AP_NAME}"
sudo nmcli con modify "${AP_NAME}" \
  802-11-wireless.mode ap \
  802-11-wireless.band "${AP_BAND}" \
  ipv4.method shared \
  ipv4.addresses 192.168.4.1/24 \
  wifi-sec.key-mgmt wpa-psk \
  wifi-sec.psk "${AP_PSK}"

echo "[5/5] Installing and enabling systemd service signcam-edge.service..."
sudo cp "${SERVICE_DIR}/signcam-edge.service" /etc/systemd/system/signcam-edge.service
sudo systemctl daemon-reload
sudo systemctl enable signcam-edge.service

echo "DONE. Reboot required to apply OV5647/SPI0/I2S overlays: sudo reboot"
