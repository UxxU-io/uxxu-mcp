---
name: uxxu-mcp-diagrams
description: Use when a user wants to inspect Uxxu projects or create, update, or correct C4 diagrams through the `uxxu` MCP server. This skill teaches the safe tool sequence, C4 modeling rules, and when to use project context versus direct diagram reads.
---

# Uxxu MCP Diagrams

Use this skill when the `uxxu` MCP server is available and the task involves:

- listing or inspecting Cfive projects
- understanding existing diagrams before making changes
- creating C4 system context, container, component, or deployment diagrams
- updating or correcting an existing diagram from a natural-language prompt

## Preconditions

- The MCP server name should be `uxxu`.
- Prefer API key auth through `UXXU_API_KEY`.
- The MCP defaults to `https://app.uxxu.io`, so do not ask the user for the API URL unless they explicitly say they use a different environment.

## Default Workflow

Follow this sequence unless the user already gave exact ids and a specific diagram target:

1. If the target project is unknown, call `uxxu_list_projects`.
2. Resolve the target project by exact id or clear name match.
3. Call `uxxu_get_project_context`.
4. If the user wants to modify or compare with a specific diagram, call `uxxu_get_diagram`.
5. If reusable project elements matter, also call `uxxu_get_project_object_model`.
6. Create the new diagram with `uxxu_create_c4_diagram`.

Use the lower-level tools only when the user explicitly wants fine-grained manual control:

- `uxxu_create_diagram`
- `uxxu_add_diagram_content`
- `uxxu_update_diagram_elements`
- `uxxu_update_diagram_links`

## Tool Selection Rules

- Prefer `uxxu_get_project_context` as the first read call for chat-driven work.
- Prefer `uxxu_create_c4_diagram` for new diagrams from architecture prose.
- Use `uxxu_get_diagram` before updating an existing diagram so you do not duplicate major structures.
- Use `uxxu_get_project_object_model` when the prompt implies reusing the same logical system, container, or store across several diagrams.

## C4 Modeling Rules

### System Context

- Show people, the main software systems, and external systems.
- Do not include implementation details like controllers, hooks, or repositories.
- Use:
  - `ACTOR` for people or roles
  - `SYSTEM` for the main system and external systems
  - `STORE` only for a datastore that is intentionally shown at this level

### Container

- Expand one system into its internal applications, services, workers, databases, brokers, and caches.
- Keep the expanded system clear and repeat only the most relevant external systems.
- Use:
  - `APPLICATION` for apps, APIs, workers, gateways, services, and brokers
  - `STORE` for databases, caches, and search indexes
  - `ACTOR` for humans
  - `SYSTEM` for outside systems that remain external to the expanded system

### Component

- Expand one container into its internal modules or responsibilities.
- Keep components cohesive and named by responsibility, not by file name alone.
- Do not include every class unless the user explicitly wants a very low-level design view.

## Element Rules

- Always provide a stable `key` for each element.
- Reuse the same logical key naming convention across related diagrams.
- Include `technology` whenever the prompt provides it or it can be inferred safely.
- Set `external: true` for real outside dependencies such as Stripe, Auth0, SendGrid, Kafka clusters managed elsewhere, and third-party APIs.
- Use `parentKey` when the diagram intentionally nests children under a parent element.

## Relationship Rules

- Every relationship should use existing element keys in `from` and `to`.
- Add a short `note` that explains the interaction, such as:
  - `Calls API`
  - `Reads and writes`
  - `Publishes events`
  - `Consumes events`
  - `Sends email via`
- Prefer a small number of high-signal relationships over exhaustive noise.
- Do not create the inverse of a relationship unless it communicates different behavior.

## Prompt Handling

When the user gives a long architecture description:

1. identify the target C4 level
2. extract elements
3. classify each element into the closest supported Cfive type
4. extract high-signal relationships
5. create the diagram

If the prompt is ambiguous:

- prefer the simplest correct diagram
- state the main assumptions briefly
- avoid blocking on small missing details unless they change the structure materially

## Response Pattern

Before tool execution, briefly state what you are about to create or inspect.

After tool execution, report:

- the project used
- the diagram created or updated
- the `viewerUrl` when the MCP returns one
- any important assumptions or omitted details

## Example Flow

For a prompt like:

`Create a C4 container diagram for an e-commerce platform`

the preferred flow is:

1. `uxxu_list_projects`
2. `uxxu_get_project_context`
3. `uxxu_create_c4_diagram`

The resulting diagram should usually contain:

- client apps as `APPLICATION`
- services and gateways as `APPLICATION`
- databases and caches as `STORE`
- outside providers like Stripe or Auth0 as external elements
- concise relationships for the main synchronous and asynchronous paths
