# Uxxu MCP Registry Coverage

This file tracks where `uxxu-mcp` can be listed and what is already prepared in this repository.

## 1. Official MCP Registry

Status: ready in-repo, not published from this workspace

Prepared files:

- `mcp/package.json`
- `mcp/server.json`
- `.github/workflows/publish-uxxu-mcp-registry.yml`

What this does:

- declares the canonical MCP server name via `mcpName`
- provides a valid `server.json` for the official registry
- automates npm + MCP Registry publication on tags

What is still required:

1. `uxxu-mcp` must be publicly published on npm
2. the repository must have an `NPM_TOKEN` secret
3. you must push a tag like `uxxu-mcp-v0.1.2`

Why this matters:

The official MCP Registry is the canonical metadata source and is consumed by downstream aggregators.

## 2. PulseMCP

Status: expected to flow from the official registry

Notes:

- PulseMCP is part of the official registry downstream ecosystem.
- Once `uxxu-mcp` is published to the official MCP Registry, PulseMCP should be able to ingest it as an aggregator.

No separate repo metadata file is required here.

## 3. Glama

Status: manual submission still required

Notes:

- Glama has an `Add Server` flow on its MCP servers page.
- The package metadata, README, and public npm install path are now in good shape for submission.

What is still required:

- submit `uxxu-mcp` through Glama’s web flow
- optionally claim the listing after it appears

## 4. mcp.so

Status: manual submission still required

Notes:

- `mcp.so` is a community directory/marketplace rather than the canonical registry.
- There is no special repo-side manifest that we found for it.

What is still required:

- submit the package/repository through the site’s listing flow

## 5. Smithery

Status: not eligible yet

Why:

- Smithery’s publishing flow expects a public HTTPS MCP endpoint
- it requires Streamable HTTP transport
- if authentication is required, it expects OAuth support

`uxxu-mcp` is currently a local stdio MCP server, so it is not ready for Smithery publishing yet.

What would be needed:

1. host a remote Uxxu MCP endpoint publicly
2. expose Streamable HTTP transport
3. add a `remotes` entry to `server.json`
4. publish the hosted URL through Smithery

## 6. Other Directories

We also found community directories and indexes in the ecosystem, but they are not the primary source of truth:

- `mcpservers.org`
- `mcpmarket.com`
- `Portkey.ai` MCP listings
- awesome/community lists

For now, the strongest strategy is:

1. publish to npm
2. publish to the official MCP Registry
3. let downstream aggregators pick it up
4. manually submit to Glama and `mcp.so`
5. revisit Smithery only after a hosted remote version exists
