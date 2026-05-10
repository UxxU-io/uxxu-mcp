#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PACKAGE_NAME="$(node -p "require('./package.json').name")"
PACKAGE_VERSION="$(node -p "require('./package.json').version")"

export NPM_CONFIG_CACHE="${NPM_CONFIG_CACHE:-/tmp/uxxu-mcp-npm-cache}"

TEMP_NPMRC=""
cleanup() {
  if [[ -n "${TEMP_NPMRC}" && -f "${TEMP_NPMRC}" ]]; then
    rm -f "${TEMP_NPMRC}"
  fi
}
trap cleanup EXIT

if [[ -n "${NPM_TOKEN:-}" ]]; then
  TEMP_NPMRC="$(mktemp /tmp/uxxu-mcp-npmrc.XXXXXX)"
  cat >"${TEMP_NPMRC}" <<EOF
//registry.npmjs.org/:_authToken=${NPM_TOKEN}
EOF
  export NPM_CONFIG_USERCONFIG="${TEMP_NPMRC}"
fi

echo "Preparing to publish ${PACKAGE_NAME}@${PACKAGE_VERSION}"
echo "Using npm cache: ${NPM_CONFIG_CACHE}"

if [[ -n "${NPM_TOKEN:-}" ]]; then
  echo "Using NPM_TOKEN from environment"
else
  echo "No NPM_TOKEN detected; npm will use your existing local auth configuration"
fi

if [[ -n "${NPM_OTP:-}" ]]; then
  echo "Using one-time password from NPM_OTP"
fi

echo
echo "Running package dry-run..."
npm pack --dry-run >/dev/null

echo
echo "Publishing to npm..."
if [[ -n "${NPM_OTP:-}" ]]; then
  npm publish --otp="${NPM_OTP}" "$@"
else
  npm publish "$@"
fi
