const LOOKUP_OPS = {
  ADD: "ADD",
};

const LOOKUPS = {
  project_elements_technologies: "project_elements_technologies",
};

const TECHNOLOGY_ALIASES = new Map([
  ["postgres", "postgresql"],
  ["postgresql", "postgresql"],
  ["node", "nodejs"],
  ["nodejs", "nodejs"],
  ["node.js", "nodejs"],
  ["ts", "typescript"],
  ["js", "javascript"],
  ["golang", "go"],
  ["dotnet", ".net"],
  ["dot-net", ".net"],
  ["k8s", "kubernetes"],
  ["redis cache", "redis"],
]);

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function normalizeCompact(value) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, "");
}

function tokenize(value) {
  return normalizeText(value)
    .replace(/[^a-z0-9.]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function extractTechnologyNames(element) {
  const values = [];

  if (typeof element?.technology === "string") {
    values.push(...element.technology.split(","));
  } else if (element?.technology?.name) {
    values.push(element.technology.name);
  }

  for (const tech of element?.technologies || []) {
    if (typeof tech === "string") {
      values.push(...tech.split(","));
    } else if (tech?.name) {
      values.push(tech.name);
    }
  }

  return [...new Set(values.map((value) => String(value || "").trim()).filter(Boolean))];
}

function aliasName(value) {
  const normalized = normalizeText(value);
  return TECHNOLOGY_ALIASES.get(normalized) || normalized;
}

function overlapScore(inputTokens, candidateTokens) {
  if (!inputTokens.length || !candidateTokens.length) return 0;
  const input = new Set(inputTokens);
  const candidate = new Set(candidateTokens);
  let intersection = 0;
  for (const token of input) {
    if (candidate.has(token)) intersection += 1;
  }
  return intersection / Math.max(input.size, candidate.size);
}

function bestTechnologyMatch(name, technologiesByName) {
  const normalized = normalizeText(name);
  const compact = normalizeCompact(name);
  const alias = aliasName(name);
  const aliasCompact = normalizeCompact(alias);

  if (!normalized && !compact) return null;

  const exact =
    technologiesByName.get(normalized) ||
    technologiesByName.get(alias) ||
    [...technologiesByName.values()].find(
      (item) =>
        normalizeCompact(item?.name) === compact ||
        normalizeCompact(item?.name) === aliasCompact,
    );
  if (exact) return exact;

  const inputTokens = tokenize(alias);
  let best = null;

  for (const technology of technologiesByName.values()) {
    const candidateName = technology?.name || "";
    const candidateNormalized = normalizeText(candidateName);
    const candidateCompact = normalizeCompact(candidateName);
    const candidateTokens = tokenize(candidateName);

    let score = 0;
    if (candidateNormalized.includes(alias) || alias.includes(candidateNormalized)) {
      score += 0.7;
    }
    if (candidateCompact.includes(aliasCompact) || aliasCompact.includes(candidateCompact)) {
      score += 0.2;
    }
    score += overlapScore(inputTokens, candidateTokens);

    if (!best || score > best.score) {
      best = { technology, score };
    }
  }

  return best && best.score >= 0.75 ? best.technology : null;
}

async function loadTechnologyCatalog(client, organizationId) {
  if (!client.__uxxuTechnologyCatalog) {
    client.__uxxuTechnologyCatalog = new Map();
  }
  if (client.__uxxuTechnologyCatalog.has(organizationId)) {
    return client.__uxxuTechnologyCatalog.get(organizationId);
  }

  let page = 1;
  const byName = new Map();

  while (true) {
    const result = await client.listTechnologies({
      search: "",
      page,
      pageSize: 500,
      orgId: organizationId,
    });
    const items = result?.items || [];

    for (const item of items) {
      const key = normalizeText(item?.name);
      if (!key) continue;
      const current = byName.get(key);
      if (!current || (!current.is_custom && item.is_custom)) {
        byName.set(key, item);
      }
    }

    if (!result?.hasMore) break;
    page += 1;
  }

  client.__uxxuTechnologyCatalog.set(organizationId, byName);
  return byName;
}

function buildProjectElementUpdatePayload(client, payload, primaryTechnology) {
  return {
    id: payload.project_element_id,
    name: payload.name ?? "",
    short_description: payload.shortDescription ?? null,
    long_description: payload.longDescription ?? payload.shortDescription ?? null,
    technology_id: primaryTechnology?.id ?? null,
    external: payload.external ?? false,
    status: payload.status ?? "production",
    updated_by_id: client.userId ?? null,
  };
}

async function bulkUpdateProjectElementsSafely({
  client,
  organizationId,
  projectId,
  items,
}) {
  if (!items?.length) return;

  try {
    await client.bulkUpdateProjectElements({
      organizationId,
      projectId,
      items,
    });
    return;
  } catch (error) {
    const message = String(error?.message || "");
    if (
      !message.includes("/projectElements") ||
      (!message.includes("HTTP 403") &&
        !message.includes("HTTP 404") &&
        !message.includes("Cannot PUT") &&
        !message.includes("Method Not Allowed"))
    ) {
      throw error;
    }
  }

  for (const item of items) {
    await client.updateProjectElement({
      organizationId,
      projectId,
      element: item,
    });
  }
}

async function bulkLookupProjectElementsSafely({
  client,
  organizationId,
  projectId,
  items,
}) {
  if (!items?.length) return;

  try {
    await client.bulkLookupProjectElements({
      organizationId,
      projectId,
      items,
    });
    return;
  } catch (error) {
    const message = String(error?.message || "");
    const shouldFallbackToIndividual =
      message.includes("duplicate key value") ||
      (message.includes("/projectElements/lookupBulk") &&
        (message.includes("HTTP 403") ||
          message.includes("HTTP 404") ||
          message.includes("Cannot POST") ||
          message.includes("Method Not Allowed")));

    if (!shouldFallbackToIndividual) throw error;
  }

  for (const item of items) {
    try {
      await client.lookupProjectElement({
        organizationId,
        projectId,
        projectElementId: item.project_element_id,
        itemId: item.item_id,
        opp: item.opp,
        collection: item.collection,
        extra: item.extra,
      });
    } catch (error) {
      const message = String(error?.message || "");
      if (!message.includes("duplicate key value")) {
        throw error;
      }
    }
  }
}

export async function syncDiagramTechnologies({
  client,
  organizationId,
  projectId,
  desiredElements,
  elementPayloadsByKey,
}) {
  const technologiesByName = await loadTechnologyCatalog(client, organizationId);
  const updates = [];
  const secondaryLookups = [];

  for (const element of desiredElements || []) {
    const payload = elementPayloadsByKey.get(element.key);
    if (!payload?.project_element_id) continue;

    const names = extractTechnologyNames(element);
    const resolved = [];
    const seenIds = new Set();

    for (const name of names) {
      const technology = bestTechnologyMatch(name, technologiesByName);
      if (!technology?.id || seenIds.has(technology.id)) continue;
      seenIds.add(technology.id);
      resolved.push(technology);
    }

    if (resolved[0]) {
      updates.push(buildProjectElementUpdatePayload(client, payload, resolved[0]));
    }

    for (const technology of resolved.slice(1)) {
      secondaryLookups.push({
        project_element_id: payload.project_element_id,
        item_id: technology.id,
        opp: LOOKUP_OPS.ADD,
        collection: LOOKUPS.project_elements_technologies,
      });
    }
  }

  await bulkUpdateProjectElementsSafely({
    client,
    organizationId,
    projectId,
    items: updates,
  });

  await bulkLookupProjectElementsSafely({
    client,
    organizationId,
    projectId,
    items: secondaryLookups,
  });

  return {
    updatedPrimaryCount: updates.length,
    addedSecondaryCount: secondaryLookups.length,
  };
}
