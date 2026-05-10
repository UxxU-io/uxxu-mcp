#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_NAME="uxxu"
SERVER_ENTRY="$SCRIPT_DIR/src/index.js"
INSTALLED_MCP_BIN="${UXXU_MCP_BIN:-}"
CLAUDE_BIN="${CLAUDE_BIN:-claude}"
SCOPE="${CLAUDE_MCP_SCOPE:-local}"

if ! command -v "$CLAUDE_BIN" >/dev/null 2>&1; then
  echo "Error: claude CLI is not installed or not on PATH." >&2
  echo "Set CLAUDE_BIN=/full/path/to/claude and rerun this script." >&2
  exit 1
fi

if [[ ! -f "$SERVER_ENTRY" ]]; then
  echo "Error: MCP entrypoint not found at $SERVER_ENTRY" >&2
  exit 1
fi

if [[ -z "$INSTALLED_MCP_BIN" ]] && command -v uxxu-mcp >/dev/null 2>&1; then
  INSTALLED_MCP_BIN="$(command -v uxxu-mcp)"
fi

"$CLAUDE_BIN" mcp remove "$SERVER_NAME" --scope "$SCOPE" >/dev/null 2>&1 || true
if [[ -n "$INSTALLED_MCP_BIN" ]]; then
  "$CLAUDE_BIN" mcp add --transport stdio "$SERVER_NAME" --scope "$SCOPE" \
    --env UXXU_API_URL=https://app.uxxu.io \
    --env UXXU_API_KEY="${UXXU_API_KEY:-}" \
    -- "$INSTALLED_MCP_BIN"
else
  "$CLAUDE_BIN" mcp add --transport stdio "$SERVER_NAME" --scope "$SCOPE" \
    --env UXXU_API_URL=https://app.uxxu.io \
    --env UXXU_API_KEY="${UXXU_API_KEY:-}" \
    -- node "$SERVER_ENTRY"
fi

echo
echo "Registered Claude Code MCP server '$SERVER_NAME' with scope '$SCOPE'."
"$CLAUDE_BIN" mcp get "$SERVER_NAME"
