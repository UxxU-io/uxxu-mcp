#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MCP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${MCP_DIR}"

if ! command -v mcp-publisher >/dev/null 2>&1; then
  echo "mcp-publisher is not installed."
  echo "Install it first from the official MCP Registry docs, then run this script again."
  exit 1
fi

npm run registry:check

echo "Publishing ${PWD}/server.json to the official MCP Registry..."
mcp-publisher publish
