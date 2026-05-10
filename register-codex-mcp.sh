#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_NAME="uxxu"
SERVER_ENTRY="$SCRIPT_DIR/src/index.js"
INSTALLED_MCP_BIN="${UXXU_MCP_BIN:-}"
DEFAULT_CODEX_BIN="/Applications/Codex.app/Contents/Resources/codex"
CODEX_BIN="${CODEX_BIN:-}"

if [[ -z "$CODEX_BIN" ]]; then
  if command -v codex >/dev/null 2>&1; then
    CODEX_BIN="$(command -v codex)"
  elif [[ -x "$DEFAULT_CODEX_BIN" ]]; then
    CODEX_BIN="$DEFAULT_CODEX_BIN"
  else
    echo "Error: codex CLI is not installed or not on PATH." >&2
    echo "Set CODEX_BIN=/full/path/to/codex and rerun this script." >&2
    exit 1
  fi
fi

if [[ ! -f "$SERVER_ENTRY" ]]; then
  echo "Error: MCP entrypoint not found at $SERVER_ENTRY" >&2
  exit 1
fi

if [[ -z "$INSTALLED_MCP_BIN" ]] && command -v uxxu-mcp >/dev/null 2>&1; then
  INSTALLED_MCP_BIN="$(command -v uxxu-mcp)"
fi

"$CODEX_BIN" mcp remove "$SERVER_NAME" >/dev/null 2>&1 || true
if [[ -n "$INSTALLED_MCP_BIN" ]]; then
  "$CODEX_BIN" mcp add "$SERVER_NAME" -- "$INSTALLED_MCP_BIN"
else
  "$CODEX_BIN" mcp add "$SERVER_NAME" -- node "$SERVER_ENTRY"
fi

echo
echo "Registered Codex MCP server '$SERVER_NAME'."
"$CODEX_BIN" mcp get "$SERVER_NAME" --json
