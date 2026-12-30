#!/usr/bin/env bash
# Turnkey Plug-and-Play Provisioning Script for Raspberry Pi 4 Model B (4GB) + OV5647
# Target OS: Raspberry Pi OS Bookworm (64-bit)
# Idempotent: safe to run multiple times without duplicating /boot/firmware/config.txt entries.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
VENV_DIR="${SIGNCAM_VENV_DIR:-${REPO_DIR}/.venv}"
SERVICE_USER="${SIGNCAM_USER:-${SUDO_USER:-pi}}"

CONFIG_TXT="${SIGNCAM_CONFIG_TXT:-/boot/firmware/config.txt}"
if [[ ! -f "${CONFIG_TXT}" && -f "/boot/config.txt" ]]; then
  CONFIG_TXT="/boot/config.txt"
fi

AP_NAME="${SIGNCAM_AP_NAME:-SignCam-AI}"
AP_IP="${SIGNCAM_AP_IP:-192.168.4.1/24}"
AP_PSK="${SIGNCAM_AP_PSK:-12345678}"
AP_BAND_PRIMARY="${SIGNCAM_AP_BAND:-a}"   # 5GHz primary
AP_BAND_FALLBACK="bg"                     # 2.4GHz automatic fallback
HOSTNAME_TARGET="${SIGNCAM_HOSTNAME:-signcam}"
SERVICE_DEST="/etc/systemd/system/signcam-edge.service"

# Idempotent helper: ensures an exact key=value directive exists once in config.txt
# Replaces conflicting Bookworm defaults (e.g. camera_auto_detect=1, dtparam=spi=off, dtparam=i2s=off) in-place.
ensure_config_line() {
  local line="$1"
  local file="${2:-${CONFIG_TXT}}"
  local key="${line%%=*}"
  if [[ ! -f "${file}" ]]; then
    echo "WARNING: ${file} not found; creating it."
    sudo touch "${file}"
  fi

  # For single-value directives (camera_auto_detect=*, dtparam=spi=*, dtparam=i2s=*),
  # replace any active or commented conflicting setting in-place so no duplicate/conflicting lines remain.
  if [[ "${key}" == "camera_auto_detect" ]]; then
    if grep -qE "^#?[[:space:]]*camera_auto_detect=" "${file}"; then
      sudo sed -i -E "s|^#?[[:space:]]*camera_auto_detect=.*|${line}|" "${file}"
      return 0
    fi
  elif [[ "${line}" == dtparam=* ]]; then
    local param_name="${line#dtparam=}"
    param_name="${param_name%%=*}"
    if grep -qE "^#?[[:space:]]*dtparam=${param_name}=" "${file}"; then
      sudo sed -i -E "s|^#?[[:space:]]*dtparam=${param_name}=.*|${line}|" "${file}"
      return 0
    fi
  fi

  if grep -qxF "${line}" "${file}"; then
    return 0
  fi
  if grep -qE "^#[[:space:]]*${line}$" "${file}"; then
    sudo sed -i -E "s|^#[[:space:]]*${line}$|${line}|" "${file}"
    return 0
  fi
  echo "${line}" | sudo tee -a "${file}" >/dev/null
}

configure_boot_overlays() {
  echo "[2/6] Configuring ${CONFIG_TXT} (OV5647 CSI-2, SPI0 ST7735, I2S Full-Duplex)..."
  ensure_config_line "camera_auto_detect=0" "${CONFIG_TXT}"
  ensure_config_line "dtoverlay=ov5647" "${CONFIG_TXT}"
  ensure_config_line "dtparam=spi=on" "${CONFIG_TXT}"
  ensure_config_line "dtparam=i2s=on" "${CONFIG_TXT}"
  ensure_config_line "dtoverlay=googlevoicehat-soundcard" "${CONFIG_TXT}"
}

configure_user_groups_and_venv() {
  echo "[3/6] Adding user '${SERVICE_USER}' to hardware groups (video,spi,gpio,audio,i2c) & preparing .venv..."
  local grp
  for grp in video spi gpio audio i2c; do
    if getent group "${grp}" >/dev/null 2>&1; then
      sudo usermod -aG "${grp}" "${SERVICE_USER}" || true
    fi
  done

  if [[ ! -x "${VENV_DIR}/bin/python" ]]; then
    python3 -m venv --system-site-packages "${VENV_DIR}"
  fi
  "${VENV_DIR}/bin/python" -c "import aiohttp, PIL" >/dev/null 2>&1 || \
    "${VENV_DIR}/bin/pip" install --quiet --upgrade aiohttp pillow
}

configure_hostname_mdns() {
  echo "[4/6] Configuring hostname '${HOSTNAME_TARGET}' & mDNS (${HOSTNAME_TARGET}.local)..."
  sudo hostnamectl set-hostname "${HOSTNAME_TARGET}"
  if ! grep -qE "[[:space:]]${HOSTNAME_TARGET}(\$|[[:space:]])" /etc/hosts; then
    echo "127.0.1.1 ${HOSTNAME_TARGET}" | sudo tee -a /etc/hosts >/dev/null
  fi
  sudo systemctl enable --now avahi-daemon
}

configure_networkmanager_ap() {
  echo "[5/6] Configuring NetworkManager Hotspot '${AP_NAME}' (${AP_IP}, 5GHz with 2.4GHz bg fallback)..."
  sudo systemctl enable --now NetworkManager || true

  if nmcli -t -f NAME con show | grep -qxF "${AP_NAME}"; then
    sudo nmcli con modify "${AP_NAME}" \
      802-11-wireless.ssid "${AP_NAME}" \
      802-11-wireless.mode ap \
      802-11-wireless.band "${AP_BAND_PRIMARY}" \
      connection.autoconnect yes \
      ipv4.method shared \
      ipv4.addresses "${AP_IP}" \
      wifi-sec.key-mgmt wpa-psk \
      wifi-sec.psk "${AP_PSK}"
  else
    sudo nmcli con add type wifi ifname wlan0 con-name "${AP_NAME}" \
      autoconnect yes ssid "${AP_NAME}"
    sudo nmcli con modify "${AP_NAME}" \
      802-11-wireless.mode ap \
      802-11-wireless.band "${AP_BAND_PRIMARY}" \
      ipv4.method shared \
      ipv4.addresses "${AP_IP}" \
      wifi-sec.key-mgmt wpa-psk \
      wifi-sec.psk "${AP_PSK}"
  fi

  if ! sudo nmcli con up "${AP_NAME}" >/dev/null 2>&1; then
    echo "  -> 5GHz AP ('${AP_BAND_PRIMARY}') unavailable on this adapter/regdomain; falling back to 2.4GHz ('${AP_BAND_FALLBACK}')..."
    sudo nmcli con modify "${AP_NAME}" 802-11-wireless.band "${AP_BAND_FALLBACK}"
    sudo nmcli con up "${AP_NAME}" || true
  fi
}

install_systemd_service() {
  echo "[6/6] Installing & enabling systemd service signcam-edge.service (WatchdogSec=30, Restart=always)..."
  sudo sed \
    -e "s|^WorkingDirectory=.*|WorkingDirectory=${REPO_DIR}|" \
    -e "s|^ExecStartPre=.*|ExecStartPre=-${VENV_DIR}/bin/python -m scripts.rpi4_edge.selftest --boot|" \
    -e "s|^ExecStart=.*|ExecStart=${VENV_DIR}/bin/python -m scripts.rpi4_edge.server|" \
    "${SCRIPT_DIR}/signcam-edge.service" | sudo tee "${SERVICE_DEST}" >/dev/null

  sudo systemctl daemon-reload
  sudo systemctl enable signcam-edge.service

  echo "Running pre-reboot hardware POST check..."
  "${VENV_DIR}/bin/python" -m scripts.rpi4_edge.selftest --boot --no-beep || true
}

main() {
  echo "================================================================="
  echo " KHKT SignCam — Raspberry Pi 4B + OV5647 Turnkey Provisioning"
  echo " Electrical Safety Reminder (docs/HARDWARE_SIGNCAM.md):"
  echo "   - INMP441 Mic VDD  : 3.3V (Pin 17) ONLY — NEVER 5V!"
  echo "   - ST7735 TFT VCC   : 3.3V (Pin 1)"
  echo "   - MAX98357A Amp VIN: 5V (Pin 2/4), default volume 30%"
  echo "================================================================="

  echo "[1/6] Installing system packages (Picamera2, SPI, ALSA, Avahi mDNS, NetworkManager)..."
  sudo apt-get update -qq
  sudo apt-get install -y \
    python3-venv python3-pip python3-picamera2 python3-aiohttp python3-pil \
    python3-spidev python3-rpi.gpio alsa-utils avahi-daemon network-manager \
    fonts-dejavu-core libsqlite3-0

  configure_boot_overlays
  configure_user_groups_and_venv
  configure_hostname_mdns
  configure_networkmanager_ap
  install_systemd_service

  echo "================================================================="
  echo " DONE! Reboot once to activate OV5647/SPI0/I2S overlays:"
  echo "   sudo reboot"
  echo " After reboot, connect to Wi-Fi '${AP_NAME}' (pass: ${AP_PSK})"
  echo " and open SignCam -> http://${HOSTNAME_TARGET}.local or http://192.168.4.1"
  echo "================================================================="
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
