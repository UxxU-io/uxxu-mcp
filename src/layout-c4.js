import ELK from "elkjs/lib/elk.bundled.js";

const elk = new ELK();

const CONNECTORS_TYPE = {
  TC: "tc",
  TL: "tl",
  TR: "tr",
  RC: "rc",
  RU: "ru",
  RD: "rd",
  LC: "lc",
  LU: "lu",
  LD: "ld",
  DC: "dc",
  DL: "dl",
  DR: "dr",
  LD_ACTOR: "ld_a",
  RD_ACTOR: "rd_a",
};

const DEFAULT_CONNECTORS = [
  CONNECTORS_TYPE.TC,
  CONNECTORS_TYPE.TL,
  CONNECTORS_TYPE.TR,
  CONNECTORS_TYPE.DC,
  CONNECTORS_TYPE.DL,
  CONNECTORS_TYPE.DR,
  CONNECTORS_TYPE.RU,
  CONNECTORS_TYPE.RC,
  CONNECTORS_TYPE.RD,
  CONNECTORS_TYPE.LU,
  CONNECTORS_TYPE.LC,
  CONNECTORS_TYPE.LD,
];

const ACTOR_CONNECTORS = [
  CONNECTORS_TYPE.TC,
  CONNECTORS_TYPE.LD_ACTOR,
  CONNECTORS_TYPE.RD_ACTOR,
  CONNECTORS_TYPE.DC,
  CONNECTORS_TYPE.DL,
  CONNECTORS_TYPE.DR,
];

const CENTER_CONNECTORS = new Set([
  CONNECTORS_TYPE.TC,
  CONNECTORS_TYPE.RC,
  CONNECTORS_TYPE.LC,
  CONNECTORS_TYPE.DC,
]);

const CHILD_MARGIN = 8;
const TOP_MARGIN = 32;

const ELEMENT_DEFAULTS = {
  ACTOR: { w: 220, h: 120 },
  SYSTEM: { w: 320, h: 180 },
  APPLICATION: { w: 300, h: 170 },
  STORE: { w: 280, h: 160 },
  COMPONENT: { w: 240, h: 140 },
  GROUP: { w: 360, h: 220 },
  NOTE: { w: 220, h: 120 },
};

const BASE_LAYOUT_OPTIONS = {
  "elk.algorithm": "layered",
  "elk.direction": "RIGHT",
  "elk.edgeRouting": "ORTHOGONAL",
  "elk.hierarchyHandling": "INCLUDE_CHILDREN",
  "elk.padding": "[top=72,left=72,bottom=72,right=72]",
  "elk.spacing.nodeNode": "80",
  "elk.layered.spacing.nodeNodeBetweenLayers": "120",
  "elk.layered.spacing.edgeNodeBetweenLayers": "60",
  "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
  "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
};

const DIAGRAM_LAYOUT_OPTIONS = {
  SYSTEM_CONTEXT: {
    "elk.spacing.nodeNode": "120",
    "elk.layered.spacing.nodeNodeBetweenLayers": "160",
  },
  CONTAINER: {
    "elk.spacing.nodeNode": "90",
    "elk.layered.spacing.nodeNodeBetweenLayers": "140",
  },
  COMPONENT: {
    "elk.spacing.nodeNode": "70",
    "elk.layered.spacing.nodeNodeBetweenLayers": "110",
  },
  DEPLOYMENT: {
    "elk.spacing.nodeNode": "90",
    "elk.layered.spacing.nodeNodeBetweenLayers": "140",
  },
};

function cloneElements(elements = []) {
  return elements.map((element) => ({ ...element }));
}

function elementSize(element) {
  const defaults = ELEMENT_DEFAULTS[element?.type] || { w: 240, h: 140 };
  return {
    width: Number.isFinite(element?.w) ? element.w : defaults.w,
    height: Number.isFinite(element?.h) ? element.h : defaults.h,
  };
}

export function ensureCompoundElementBounds(elements = []) {
  const cloned = cloneElements(elements);
  const byKey = new Map(cloned.map((element) => [element.key, element]));
  const childrenByParent = new Map();

  for (const element of cloned) {
    const parentKey = element.parentKey || null;
    if (!childrenByParent.has(parentKey)) childrenByParent.set(parentKey, []);
    childrenByParent.get(parentKey).push(element);
  }

  function process(parentKey) {
    const children = childrenByParent.get(parentKey) || [];

    for (const child of children) {
      process(child.key);
    }

    if (!parentKey) return;

    const parent = byKey.get(parentKey);
    if (!parent || children.length === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = 0;
    let maxY = 0;

    for (const child of children) {
      const { width, height } = elementSize(child);
      const childX = Number.isFinite(child.x) ? child.x : CHILD_MARGIN;
      const childY = Number.isFinite(child.y) ? child.y : TOP_MARGIN;

      minX = Math.min(minX, childX);
      minY = Math.min(minY, childY);
      maxX = Math.max(maxX, childX + width);
      maxY = Math.max(maxY, childY + height);
    }

    const shiftX = Number.isFinite(minX) && minX < CHILD_MARGIN ? CHILD_MARGIN - minX : 0;
    const shiftY = Number.isFinite(minY) && minY < TOP_MARGIN ? TOP_MARGIN - minY : 0;

    if (shiftX || shiftY) {
      for (const child of children) {
        child.x = (Number.isFinite(child.x) ? child.x : CHILD_MARGIN) + shiftX;
        child.y = (Number.isFinite(child.y) ? child.y : TOP_MARGIN) + shiftY;
      }
      maxX += shiftX;
      maxY += shiftY;
    }

    const { width: parentDefaultW, height: parentDefaultH } = elementSize(parent);
    parent.w = Math.max(parentDefaultW, Math.round(maxX + CHILD_MARGIN));
    parent.h = Math.max(parentDefaultH, Math.round(maxY + CHILD_MARGIN));

    if (!Number.isFinite(parent.x)) parent.x = 0;
    if (!Number.isFinite(parent.y)) parent.y = 0;
  }

  process(null);
  return cloned;
}

function buildElementTree(elements) {
  const childrenByParent = new Map();

  for (const element of elements || []) {
    const parentKey = element.parentKey || null;
    if (!childrenByParent.has(parentKey)) childrenByParent.set(parentKey, []);
    childrenByParent.get(parentKey).push(element);
  }

  return {
    roots: childrenByParent.get(null) || [],
    childrenFor(parentKey) {
      return childrenByParent.get(parentKey) || [];
    },
  };
}

function buildElkNode(element, tree) {
  const { width, height } = elementSize(element);
  const children = tree.childrenFor(element.key).map((child) => buildElkNode(child, tree));
  const isCompound = children.length > 0;

  return {
    id: element.key,
    width,
    height,
    ...(isCompound ? { children } : {}),
    layoutOptions: {
      ...(element.external
        ? { "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED" }
        : {}),
      ...(isCompound
        ? {
            "elk.padding": `[top=${TOP_MARGIN},left=${CHILD_MARGIN},bottom=${CHILD_MARGIN},right=${CHILD_MARGIN}]`,
            "elk.nodeSize.constraints": "MINIMUM_SIZE",
          }
        : {}),
    },
  };
}

function buildElkEdge(relationship, index) {
  return {
    id: `edge:${index}:${relationship.from}->${relationship.to}`,
    sources: [relationship.from],
    targets: [relationship.to],
  };
}

function collectNodePositions(node, offset = { x: 0, y: 0 }, positions = new Map()) {
  const localX = Math.round(node.x || 0);
  const localY = Math.round(node.y || 0);
  const absX = offset.x + localX;
  const absY = offset.y + localY;

  if (node.id && !String(node.id).startsWith("root:")) {
    positions.set(node.id, {
      x: localX,
      y: localY,
      absX: Math.round(absX),
      absY: Math.round(absY),
      w: Math.round(node.width || 0),
      h: Math.round(node.height || 0),
    });
  }

  for (const child of node.children || []) {
    collectNodePositions(child, { x: absX, y: absY }, positions);
  }

  return positions;
}

function absoluteOriginForElement(element, elementsByKey, cache = new Map()) {
  if (!element) return { x: 0, y: 0 };
  if (cache.has(element.key)) return cache.get(element.key);

  let origin = { x: element.x || 0, y: element.y || 0 };

  if (element.parentKey) {
    const parent = elementsByKey.get(element.parentKey);
    const parentOrigin = absoluteOriginForElement(parent, elementsByKey, cache);
    origin = {
      x: parentOrigin.x + (element.x || 0),
      y: parentOrigin.y + (element.y || 0),
    };
  }

  cache.set(element.key, origin);
  return origin;
}

function connectorCandidates(element) {
  return element?.type === "ACTOR" ? ACTOR_CONNECTORS : DEFAULT_CONNECTORS;
}

function getConnectorPoint(element, connectorType, elementsByKey, originCache) {
  const origin = absoluteOriginForElement(element, elementsByKey, originCache);
  const x = origin.x;
  const y = origin.y;
  const w = element?.w || 0;
  const h = element?.h || 0;

  switch (connectorType) {
    case CONNECTORS_TYPE.TC:
      return { x: x + w / 2, y };
    case CONNECTORS_TYPE.TR:
      return { x: x + w / 4, y };
    case CONNECTORS_TYPE.TL:
      return { x: x + (3 * w) / 4, y };
    case CONNECTORS_TYPE.RC:
      return { x: x + w, y: y + h / 2 };
    case CONNECTORS_TYPE.RU:
      return { x: x + w, y: y + h / 4 };
    case CONNECTORS_TYPE.RD:
      return { x: x + w, y: y + (3 * h) / 4 };
    case CONNECTORS_TYPE.LC:
      return { x, y: y + h / 2 };
    case CONNECTORS_TYPE.LU:
      return { x, y: y + h / 4 };
    case CONNECTORS_TYPE.LD:
      return { x, y: y + (3 * h) / 4 };
    case CONNECTORS_TYPE.DC:
      return { x: x + w / 2, y: y + h };
    case CONNECTORS_TYPE.DL:
      return { x: x + w / 4, y: y + h };
    case CONNECTORS_TYPE.DR:
      return { x: x + (3 * w) / 4, y: y + h };
    case CONNECTORS_TYPE.LD_ACTOR:
      return { x, y: y + h / 2 + 33 };
    case CONNECTORS_TYPE.RD_ACTOR:
      return { x: x + w, y: y + h / 2 + 33 };
    default:
      return { x, y };
  }
}

function centerPenalty(fromConnector, toConnector) {
  return (
    (CENTER_CONNECTORS.has(fromConnector) ? 0 : 1) +
    (CENTER_CONNECTORS.has(toConnector) ? 0 : 1)
  );
}

function connectorScore(distance, penalty) {
  return distance + penalty * 24;
}

function chooseRelationshipConnectors(fromElement, toElement, elementsByKey, originCache) {
  const fromCandidates = connectorCandidates(fromElement);
  const toCandidates = connectorCandidates(toElement);
  let best = null;

  for (const fromConnector of fromCandidates) {
    const fromPoint = getConnectorPoint(
      fromElement,
      fromConnector,
      elementsByKey,
      originCache,
    );

    for (const toConnector of toCandidates) {
      const toPoint = getConnectorPoint(
        toElement,
        toConnector,
        elementsByKey,
        originCache,
      );
      const dx = toPoint.x - fromPoint.x;
      const dy = toPoint.y - fromPoint.y;
      const distance = Math.hypot(dx, dy);
      const penalty = centerPenalty(fromConnector, toConnector);
      const candidate = {
        fromConnector,
        toConnector,
        distance,
        penalty,
        score: connectorScore(distance, penalty),
      };

      if (
        !best ||
        candidate.score < best.score - 0.001 ||
        (Math.abs(candidate.score - best.score) <= 0.001 &&
          candidate.distance < best.distance - 0.001) ||
        (Math.abs(candidate.score - best.score) <= 0.001 &&
          Math.abs(candidate.distance - best.distance) <= 0.001 &&
          candidate.penalty < best.penalty)
      ) {
        best = candidate;
      }
    }
  }

  return {
    fromConnector: best?.fromConnector || CONNECTORS_TYPE.RC,
    toConnector: best?.toConnector || CONNECTORS_TYPE.LC,
  };
}

function assignRelationshipConnectors(diagram) {
  const elementsByKey = new Map((diagram?.elements || []).map((element) => [element.key, element]));
  const originCache = new Map();

  return (diagram?.relationships || []).map((relationship) => {
    const fromElement = elementsByKey.get(relationship.from);
    const toElement = elementsByKey.get(relationship.to);

    if (!fromElement || !toElement) return relationship;

    const connectors = chooseRelationshipConnectors(
      fromElement,
      toElement,
      elementsByKey,
      originCache,
    );

    return {
      ...relationship,
      fromConnector: relationship.fromConnector ?? connectors.fromConnector,
      toConnector: relationship.toConnector ?? connectors.toConnector,
    };
  });
}

export async function layoutC4Diagram(diagram) {
  const tree = buildElementTree(diagram?.elements || []);
  const graph = {
    id: diagram?.metadata?.diagramKey || `root:${diagram?.name || "diagram"}`,
    layoutOptions: {
      ...BASE_LAYOUT_OPTIONS,
      ...(DIAGRAM_LAYOUT_OPTIONS[diagram?.diagramType] || {}),
    },
    children: tree.roots.map((element) => buildElkNode(element, tree)),
    edges: (diagram?.relationships || []).map(buildElkEdge),
  };

  const layout = await elk.layout(graph);
  const positions = collectNodePositions(layout);

  const elements = (diagram?.elements || []).map((element) => {
    const positioned = positions.get(element.key);
    if (!positioned) return element;
    return {
      ...element,
      x: positioned.x,
      y: positioned.y,
      w: positioned.w || element.w,
      h: positioned.h || element.h,
    };
  });

  const boundedElements = ensureCompoundElementBounds(elements);
  const relationships = assignRelationshipConnectors({
    ...diagram,
    elements: boundedElements,
  });

  return {
    ...diagram,
    elements: boundedElements,
    relationships,
    metadata: {
      ...diagram?.metadata,
      layout: {
        engine: "elk",
        algorithm: "layered",
        direction: "RIGHT",
      },
    },
  };
}
