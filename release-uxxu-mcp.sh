#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "${SCRIPT_DIR}"

PACKAGE_VERSION="$(node -p "require('./package.json').version")"

echo "Preparing release checks for uxxu-mcp@${PACKAGE_VERSION}"
echo

npm run release:check

cat <<EOF

Release checks passed.

Suggested next steps:

1. Publish to npm
   export NPM_TOKEN=your-publish-token
   ./publish-npm.sh

2. Publish to the official MCP Registry
   mcp-publisher login github
   npm run registry:publish

3. Push the release tag
   git tag uxxu-mcp-v${PACKAGE_VERSION}
   git push origin uxxu-mcp-v${PACKAGE_VERSION}

EOF
