#!/bin/bash
# SMB WebAdmin – installatieScript
# Gebruik: sudo bash install.sh
set -euo pipefail

INSTALL_DIR="/opt/smbadmin"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ $EUID -ne 0 ]]; then
  echo "Voer dit script uit als root: sudo bash install.sh" >&2
  exit 1
fi

AUTH_FILE="/etc/smbadmin/auth"

set_password() {
  install -d -m 750 -o root -g www-data "$(dirname "$AUTH_FILE")"
  "$INSTALL_DIR/api/venv/bin/python" "$SCRIPT_DIR/api/set_password.py" "$AUTH_FILE"
  chown root:www-data "$AUTH_FILE"
  chmod 640 "$AUTH_FILE"
}

# Wachtwoord van de webinterface instellen of wijzigen
if [[ "${1:-}" == "password" ]]; then
  set_password
  exit 0
fi

# Snelle update-modus: bestanden verversen zonder volledige herinstallatie
if [[ "${1:-}" == "update" ]]; then
  echo "=== SMB WebAdmin update ==="
  echo "→ Bestanden bijwerken in $INSTALL_DIR..."
  cp -r "$SCRIPT_DIR/index.html" "$SCRIPT_DIR/app.js" "$SCRIPT_DIR/favicon.ico" \
        "$SCRIPT_DIR/logo.svg" "$SCRIPT_DIR/api" "$SCRIPT_DIR/scripts" "$SCRIPT_DIR/config" \
        "$INSTALL_DIR/"
  echo "$SCRIPT_DIR" > "$INSTALL_DIR/config/git-repo-path"
  chown -R root:www-data "$INSTALL_DIR/api" "$INSTALL_DIR/scripts"
  chmod -R 750 "$INSTALL_DIR/scripts/"* "$INSTALL_DIR/api"
  chmod 644 "$INSTALL_DIR/index.html" "$INSTALL_DIR/app.js" "$INSTALL_DIR/favicon.ico" "$INSTALL_DIR/logo.svg"
  visudo -cf "$INSTALL_DIR/config/sudoers-smb-webadmin"
  cp "$INSTALL_DIR/config/sudoers-smb-webadmin" /etc/sudoers.d/smb-webadmin
  chmod 440 /etc/sudoers.d/smb-webadmin
  systemd-run --on-active=5 systemctl restart smb-webadmin
  echo "✓ Update klaar – service wordt over 5 seconden herstart."
  if [[ ! -s "$AUTH_FILE" ]]; then
    echo "! Nog geen wachtwoord ingesteld. Voer uit: sudo bash $SCRIPT_DIR/install.sh password"
  fi
  exit 0
fi

echo "=== SMB WebAdmin installatie ==="

# 1. Benodigde pakketten installeren
echo "→ Pakketten installeren (samba, nfs-kernel-server, python3, acl, jq)..."
apt-get update -q
apt-get install -y -q samba nfs-kernel-server python3 python3-venv acl jq

# 2. Bestanden kopiëren
echo "→ Bestanden kopiëren naar $INSTALL_DIR..."
mkdir -p "$INSTALL_DIR"
cp -r "$SCRIPT_DIR/index.html" "$SCRIPT_DIR/app.js" "$SCRIPT_DIR/favicon.ico" \
      "$SCRIPT_DIR/logo.svg" "$SCRIPT_DIR/api" "$SCRIPT_DIR/scripts" "$SCRIPT_DIR/config" \
      "$INSTALL_DIR/"
echo "$SCRIPT_DIR" > "$INSTALL_DIR/config/git-repo-path"

chown -R root:www-data "$INSTALL_DIR"
chmod -R 750 "$INSTALL_DIR"
chmod 644 "$INSTALL_DIR/index.html" "$INSTALL_DIR/app.js" "$INSTALL_DIR/favicon.ico" "$INSTALL_DIR/logo.svg"
chmod 750 "$INSTALL_DIR/scripts/"*

# 3. Python-omgeving aanmaken
echo "→ Python-omgeving aanmaken en Flask installeren..."
python3 -m venv "$INSTALL_DIR/api/venv"
"$INSTALL_DIR/api/venv/bin/pip" install --quiet -r "$INSTALL_DIR/api/requirements.txt"

# 4. Sudoers instellen
echo "→ Sudoers instellen..."
visudo -cf "$INSTALL_DIR/config/sudoers-smb-webadmin"
cp "$INSTALL_DIR/config/sudoers-smb-webadmin" /etc/sudoers.d/smb-webadmin
chmod 440 /etc/sudoers.d/smb-webadmin

# Wachtwoord voor de webinterface
if [[ ! -s "$AUTH_FILE" ]]; then
  if [[ -t 0 ]]; then
    set_password
  else
    echo "! Stel later een wachtwoord in: sudo bash $SCRIPT_DIR/install.sh password"
  fi
fi

# 5. Systemd service instellen
echo "→ Service instellen en starten..."
cp "$INSTALL_DIR/config/smb-webadmin.service" /etc/systemd/system/smb-webadmin.service
systemctl daemon-reload
systemctl enable --now smb-webadmin
systemctl enable --now nfs-kernel-server

# 6. Toegangs-URL tonen
IP=$(hostname -I | awk "{print \$1}")
echo ""
echo "✓ SMB WebAdmin is geïnstalleerd en actief!"
echo "  Open in de browser: http://${IP}:5000"
echo ""
echo "  Status bekijken:  sudo systemctl status smb-webadmin"
echo "  Logs bekijken:    sudo journalctl -u smb-webadmin -f"
