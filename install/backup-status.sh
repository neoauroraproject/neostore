#!/usr/bin/env bash
# Print last backup status (from backups/latest.json)
set -euo pipefail
INSTALL_DIR="${INSTALL_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
LATEST="$INSTALL_DIR/backups/latest.json"
if [[ -f "$LATEST" ]]; then
  cat "$LATEST"
else
  echo '{"ok":false,"message":"No backup recorded yet. Run install/backup.sh"}'
  exit 1
fi
