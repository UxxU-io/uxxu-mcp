import { randomUUID } from "node:crypto";
import { ensureCompoundElementBounds, layoutC4Diagram } from "./layout-c4.js";
import { syncDiagramTechnologies } from "./technology-sync.js";

const DEFAULT_UXXU_API_URL = "https://app.uxxu.io";

export const DIAGRAM_TYPE_IDS = {
  SYSTEM_CONTEXT: 1,
  CONTAINER: 2,
  COMPONENT: 3,
  DEPLOYMENT: 4,
};

export const ELEMENT_DEFAULTS = {
  ACTOR: { w: 220, h: 120 },
  SYSTEM: { w: 320, h: 180 },
  APPLICATION: { w: 300, h: 170 },
  STORE: { w: 280, h: 160 },
  COMPONENT: { w: 240, h: 140 },
  GROUP: { w: 360, h: 220 },
  NOTE: { w: 220, h: 120 },
};

function trimTrailingSlash(value) {
  return value.replace(/\/+$/, "");
}

function buildViewerUrl(baseUrl, diagramId) {
  if (!diagramId) return null;
  return `${trimTrailingSlash(baseUrl)}/viewer/index.html?id=${encodeURIComponent(diagramId)}`;
}

function withViewerUrl(baseUrl, diagram) {
  if (!diagram || typeof diagram !== "object") return diagram;
  return {
    ...diagram,
    viewerUrl: buildViewerUrl(baseUrl, diagram.id),
  };
}

function withViewerUrls(baseUrl, diagrams) {
  if (!Array.isArray(diagrams)) return diagrams;
  return diagrams.map((diagram) => withViewerUrl(baseUrl, diagram));
}

function buildQueryString(params = {}) {
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    searchParams.set(key, String(value));
  }

  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(normalized + padding, "base64").toString("utf8");
}

export function extractUserIdFromToken(token) {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length < 2) return null;

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1]));
    return payload?.userId || payload?.sub || null;
  } catch {
    return null;
  }
}

export function parseDiagramType(value) {
  if (typeof value === "number") return value;
  if (typeof value !== "string") {
    throw new Error("diagramType must be a string or number");
  }

  const normalized = value.trim().toUpperCase();
  const resolved = DIAGRAM_TYPE_IDS[normalized];
  if (!resolved) {
    throw new Error(
      `Unsupported diagramType "${value}". Use SYSTEM_CONTEXT, CONTAINER, COMPONENT, or DEPLOYMENT.`,
    );
  }

  return resolved;
}

function ensureOk(response, bodyText) {
  if (response.ok) return;

  let message = `HTTP ${response.status}`;
  try {
    const parsed = JSON.parse(bodyText);
    message =
      parsed?.message ||
      parsed?.error ||
      parsed?.errorCode ||
      `${message} ${response.statusText}`.trim();
  } catch {
    if (bodyText) {
      message = `${message} ${bodyText}`.trim();
    }
  }

  throw new Error(message);
}

function withOptional(target, source, key, nextKey = key) {
  if (source[key] !== undefined) {
    target[nextKey] = source[key];
  }
}

export function defaultPosition(index) {
  const cols = 3;
  const row = Math.floor(index / cols);
  const col = index % cols;
  return {
    x: 120 + col * 320,
    y: 120 + row * 220,
  };
}

export function makeElementPayload(
  diagramId,
  element,
  index,
  byKey,
  existing = null,
) {
  if (!element?.key) {
    throw new Error("Every element requires a stable key");
  }
  if (!element?.type) {
    throw new Error(`Element "${element.key}" is missing type`);
  }
  if (!element?.name) {
    throw new Error(`Element "${element.key}" is missing name`);
  }

  const size = ELEMENT_DEFAULTS[element.type] || { w: 240, h: 140 };
  const position = {
    ...defaultPosition(index),
    ...(typeof element.x === "number" ? { x: element.x } : {}),
    ...(typeof element.y === "number" ? { y: element.y } : {}),
  };

  const payload = {
    id: existing?.id || randomUUID(),
    diagram_id: diagramId,
    project_element_id:
      element.projectElementId ||
      existing?.project_element_id ||
      randomUUID(),
    type: element.type,
    name: element.name,
    x: position.x,
    y: position.y,
    w: element.w ?? size.w,
    h: element.h ?? size.h,
    technology: element.technology ?? null,
    shortDescription: element.description ?? null,
    longDescription: element.longDescription ?? element.description ?? null,
    external: element.external ?? false,
    status: element.status ?? null,
    project_element_parent_id:
      existing?.project_element_parent_id || existing?.parent_id || null,
  };

  if (element.parentKey) {
    const parent = byKey.get(element.parentKey);
    if (!parent) {
      throw new Error(
        `Element "${element.key}" references unknown parentKey "${element.parentKey}"`,
      );
    }
    payload.project_element_parent_id = parent.project_element_id;
  }

  return payload;
}

export function makeLinkPayload(
  diagramId,
  relationship,
  elementsByKey,
  existing = null,
) {
  if (!relationship?.from || !relationship?.to) {
    throw new Error("Every relationship requires from and to");
  }

  const from = elementsByKey.get(relationship.from);
  const to = elementsByKey.get(relationship.to);

  if (!from) {
    throw new Error(`Unknown relationship source "${relationship.from}"`);
  }
  if (!to) {
    throw new Error(`Unknown relationship target "${relationship.to}"`);
  }

  return {
    id: existing?.id || randomUUID(),
    diagram_id: diagramId,
    from_id: from.id,
    fromcon: relationship.fromConnector ?? 0,
    to_id: to.id,
    tocon: relationship.toConnector ?? 0,
    note: relationship.note ?? "",
    position: relationship.position ?? 0.5,
  };
}

export class CfiveApiClient {
  constructor({
    baseUrl = process.env.UXXU_API_URL || process.env.CFIVE_API_URL || DEFAULT_UXXU_API_URL,
    apiKey = process.env.UXXU_API_KEY || process.env.CFIVE_API_KEY,
    token = process.env.UXXU_API_TOKEN || process.env.CFIVE_API_TOKEN,
    userId =
      process.env.UXXU_USER_ID ||
      process.env.CFIVE_USER_ID ||
      extractUserIdFromToken(process.env.UXXU_API_TOKEN || process.env.CFIVE_API_TOKEN),
  } = {}) {
    const normalizedBaseUrl = String(baseUrl || "").trim();
    const normalizedApiKey = String(apiKey || "").trim();
    const normalizedToken = String(token || "").trim();

    if (!normalizedApiKey && !normalizedToken) {
      throw new Error(
        "UXXU_API_KEY or UXXU_API_TOKEN is required (CFIVE_* aliases are also supported)",
      );
    }

    this.baseUrl = trimTrailingSlash(normalizedBaseUrl);
    this.token = normalizedToken;
    this.apiKey = normalizedApiKey;
    this.authorizationHeader = normalizedApiKey
      ? `ApiKey ${normalizedApiKey}`
      : `Bearer ${normalizedToken}`;
    this.userId = userId || null;
  }

  async request(path, { method = "GET", body } = {}) {
    const url = `${this.baseUrl}${path}`;
    let response;

    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: this.authorizationHeader,
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      throw new Error(
        `Fetch failed for ${method} ${url}: ${error?.message || "unknown network error"}`,
      );
    }

    const text = await response.text();
    try {
      ensureOk(response, text);
    } catch (error) {
      throw new Error(`${error.message} (${method} ${url})`);
    }

    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  listProjects(organizationId) {
    return this.request(`/api/organizations/${organizationId}/projects/list`);
  }

  getProject(organizationId, projectId) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}`,
    );
  }

  getProjectObjectModel(organizationId, projectId) {
    return this.request(
      `/api/organizations/${organizationId}/projects/object_model/${projectId}`,
    );
  }

  async getProjectContext(organizationId, projectId) {
    const [project, diagrams, objectModel] = await Promise.all([
      this.getProject(organizationId, projectId),
      this.listDiagrams(organizationId, projectId),
      this.getProjectObjectModel(organizationId, projectId),
    ]);

    return {
      project,
      diagrams,
      objectModel,
      summary: {
        diagramCount: Array.isArray(diagrams) ? diagrams.length : 0,
        objectElementCount: Array.isArray(objectModel) ? objectModel.length : 0,
      },
    };
  }

  listTechnologies({ search = "", page = 1, pageSize, orgId } = {}) {
    return this.request(
      `/api/technologies${buildQueryString({ search, page, pageSize, orgId })}`,
    );
  }

  createProject({
    organizationId,
    name,
    description = "",
    color = null,
    parentId = null,
  }) {
    return this.request(`/api/organizations/${organizationId}/projects`, {
      method: "POST",
      body: {
        organization_id: organizationId,
        name,
        description,
        color,
        parent_id: parentId,
      },
    });
  }

  updateProject({ organizationId, projectId, name, description, color }) {
    const body = { id: projectId };
    withOptional(body, { name, description, color }, "name");
    withOptional(body, { name, description, color }, "description");
    withOptional(body, { name, description, color }, "color");

    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}`,
      {
        method: "POST",
        body,
      },
    );
  }

  listDiagrams(organizationId, projectId) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/diagrams/list`,
    ).then((diagrams) => withViewerUrls(this.baseUrl, diagrams));
  }

  getDiagram(organizationId, projectId, diagramId) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/diagrams/${diagramId}`,
    ).then((diagram) => withViewerUrl(this.baseUrl, diagram));
  }

  createDiagram({
    organizationId,
    projectId,
    name,
    diagramType,
    description = "",
    mainElementId,
    sourceDiagramId,
    projectElementId,
  }) {
    const body = {
      id: projectId,
      project_id: projectId,
      name,
      description,
      type: parseDiagramType(diagramType),
    };
    if (mainElementId !== undefined) body.main_element_id = mainElementId;
    if (sourceDiagramId !== undefined) body.source_diagram_id = sourceDiagramId;
    if (projectElementId !== undefined)
      body.project_element_id = projectElementId;

    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/diagrams`,
      {
        method: "POST",
        body,
      },
    ).then((diagram) => withViewerUrl(this.baseUrl, diagram));
  }

  updateDiagram({
    organizationId,
    projectId,
    diagramId,
    name,
    description,
    updatedById,
  }) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/diagrams/${diagramId}`,
      {
        method: "PUT",
        body: {
          id: diagramId,
          name,
          description,
          updated_by_id: updatedById || this.userId,
        },
      },
    ).then((diagram) => withViewerUrl(this.baseUrl, diagram));
  }

  addBulk({
    organizationId,
    projectId,
    diagramId,
    elements = [],
    links = [],
    connectionId = "",
  }) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/diagrams/${diagramId}/bulk`,
      {
        method: "POST",
        body: {
          elements,
          links,
          connectionId,
        },
      },
    );
  }

  createElement({
    organizationId,
    projectId,
    diagramId,
    item,
    connectionId = "",
  }) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/diagrams/${diagramId}/elements`,
      {
        method: "POST",
        body: {
          item,
          connectionId,
        },
      },
    );
  }

  createLink({
    organizationId,
    projectId,
    diagramId,
    data,
    connectionId = "",
  }) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/diagrams/${diagramId}/links`,
      {
        method: "POST",
        body: {
          data,
          connectionId,
        },
      },
    );
  }

  lookupProjectElement({
    organizationId,
    projectId,
    projectElementId,
    itemId,
    opp,
    collection,
    extra,
  }) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/projectElements/${projectElementId}/lookup`,
      {
        method: "POST",
        body: {
          item_id: itemId,
          project_element_id: projectElementId,
          opp,
          collection,
          extra,
        },
      },
    );
  }

  updateProjectElement({
    organizationId,
    projectId,
    element,
  }) {
    if (!element?.id) {
      throw new Error("updateProjectElement requires element.id");
    }

    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/projectElements/${element.id}`,
      {
        method: "PUT",
        body: element,
      },
    );
  }

  bulkUpdateProjectElements({
    organizationId,
    projectId,
    items,
  }) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/projectElements`,
      {
        method: "PUT",
        body: {
          items,
        },
      },
    );
  }

  reparentProjectElement({
    organizationId,
    projectId,
    projectElementId,
    newParentId,
  }) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/projectElements/reparent`,
      {
        method: "POST",
        body: {
          project_element_id: projectElementId,
          new_parent_id: newParentId,
        },
      },
    );
  }

  bulkLookupProjectElements({
    organizationId,
    projectId,
    items,
  }) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/projectElements/lookupBulk`,
      {
        method: "POST",
        body: {
          items,
        },
      },
    );
  }

  async addItemsIndividually({
    organizationId,
    projectId,
    diagramId,
    elements = [],
    links = [],
    connectionId = "",
  }) {
    const createdElements = [];
    const createdLinks = [];

    for (const item of elements) {
      const created = await this.createElement({
        organizationId,
        projectId,
        diagramId,
        item,
        connectionId,
      });
      createdElements.push(created);
    }

    for (const data of links) {
      const created = await this.createLink({
        organizationId,
        projectId,
        diagramId,
        data,
        connectionId,
      });
      createdLinks.push(created);
    }

    return {
      elements: createdElements,
      links: createdLinks,
    };
  }

  updateElements({
    organizationId,
    projectId,
    diagramId,
    items,
    connectionId = "",
  }) {
    return this.request(
      `/api/organizations/${organizationId}/projects/${projectId}/diagrams/${diagramId}/elements`,
      {
        method: "PUT",
        body: {
          items,
          connectionId,
        },
      },
    );
  }

  updateLinks({
    organizationId,
    projectId,
    diagramId,
    items,
    connectionId = "",
  }) {
    return Promise.all(
      items.map((item) =>
        this.request(
          `/api/organizations/${organizationId}/projects/${projectId}/diagrams/${diagramId}/links/${item.id}`,
          {
            method: "PUT",
            body: {
              data: item,
              connectionId,
            },
          },
        ),
      ),
    );
  }

  async createC4Diagram({
    organizationId,
    projectId,
    name,
    diagramType,
    description = "",
    elements = [],
    relationships = [],
    connectionId = "",
    mainElementId,
    sourceDiagramId,
    projectElementId,
    autoLayout = true,
  }) {
    let preparedDiagram = {
      name,
      description,
      diagramType,
      elements,
      relationships,
      metadata: {},
    };

    if (autoLayout !== false && (elements?.length || relationships?.length)) {
      try {
        preparedDiagram = await layoutC4Diagram(preparedDiagram);
      } catch (error) {
        preparedDiagram = {
          ...preparedDiagram,
          metadata: {
            ...preparedDiagram.metadata,
            layout: {
              engine: "elk",
              status: "failed",
              error: error?.message || "unknown layout error",
            },
          },
        };
      }
    }

    preparedDiagram = {
      ...preparedDiagram,
      elements: ensureCompoundElementBounds(preparedDiagram.elements || []),
    };

    const diagram = await this.createDiagram({
      organizationId,
      projectId,
      name,
      diagramType,
      description,
      mainElementId,
      sourceDiagramId,
      projectElementId,
    });

    const elementsByKey = new Map();
    const elementPayloads = preparedDiagram.elements.map((element, index) => {
      const payload = makeElementPayload(
        diagram.id,
        element,
        index,
        elementsByKey,
      );
      elementsByKey.set(element.key, payload);
      return payload;
    });

    const linkPayloads = preparedDiagram.relationships.map((relationship) =>
      makeLinkPayload(diagram.id, relationship, elementsByKey),
    );

    if (elementPayloads.length || linkPayloads.length) {
      try {
        await this.addBulk({
          organizationId,
          projectId,
          diagramId: diagram.id,
          elements: elementPayloads,
          links: linkPayloads,
          connectionId,
        });
      } catch (error) {
        if (!String(error?.message || "").includes("/bulk")) {
          throw error;
        }

        await this.addItemsIndividually({
          organizationId,
          projectId,
          diagramId: diagram.id,
          elements: elementPayloads,
          links: linkPayloads,
          connectionId,
        });
      }
    }

    let reparentedCount = 0;
    for (const element of preparedDiagram.elements || []) {
      if (!element?.parentKey) continue;
      const payload = elementsByKey.get(element.key);
      const parent = elementsByKey.get(element.parentKey);
      if (!payload?.project_element_id || !parent?.project_element_id) continue;
      await this.reparentProjectElement({
        organizationId,
        projectId,
        projectElementId: payload.project_element_id,
        newParentId: parent.project_element_id,
      });
      reparentedCount += 1;
    }

    const technologySync = await syncDiagramTechnologies({
      client: this,
      organizationId,
      projectId,
      desiredElements: preparedDiagram.elements,
      elementPayloadsByKey: elementsByKey,
    });

    return {
      diagram,
      viewerUrl: buildViewerUrl(this.baseUrl, diagram.id),
      elements: elementPayloads,
      links: linkPayloads,
      layout: preparedDiagram.metadata?.layout || null,
      reparentedCount,
      technologySync,
    };
  }
}
