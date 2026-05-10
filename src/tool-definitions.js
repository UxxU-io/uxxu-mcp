export const TOOL_DEFINITIONS = [
  {
    name: "uxxu_list_projects",
    description: "List projects for an organization.",
    inputSchema: {
      type: "object",
      required: ["organizationId"],
      properties: {
        organizationId: { type: "string" },
      },
    },
  },
  {
    name: "uxxu_create_project",
    description: "Create a project in an organization.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "name"],
      properties: {
        organizationId: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        color: { type: ["string", "null"] },
        parentId: { type: ["string", "null"] },
      },
    },
  },
  {
    name: "uxxu_update_project",
    description: "Update project metadata.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        color: { type: ["string", "null"] },
      },
    },
  },
  {
    name: "uxxu_get_project",
    description: "Fetch a project with its metadata.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
      },
    },
  },
  {
    name: "uxxu_list_diagrams",
    description: "List diagrams for a project.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
      },
    },
  },
  {
    name: "uxxu_get_project_object_model",
    description:
      "Fetch the project object model tree. Use this when you want to understand existing reusable elements before creating or updating diagrams.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
      },
    },
  },
  {
    name: "uxxu_get_project_context",
    description:
      "Fetch a chat-friendly bundle of project metadata, diagrams, and object model. This is the best first call before creating diagrams from natural language.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
      },
    },
  },
  {
    name: "uxxu_get_diagram",
    description: "Fetch a diagram with its elements and links.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId", "diagramId"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
        diagramId: { type: "string" },
      },
    },
  },
  {
    name: "uxxu_create_diagram",
    description: "Create an empty diagram of type SYSTEM_CONTEXT, CONTAINER, COMPONENT, or DEPLOYMENT.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId", "name", "diagramType"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
        name: { type: "string" },
        diagramType: { type: ["string", "number"] },
        description: { type: "string" },
        mainElementId: { type: "string" },
        sourceDiagramId: { type: "string" },
        projectElementId: { type: "string" },
      },
    },
  },
  {
    name: "uxxu_update_diagram",
    description: "Update diagram metadata such as name and description.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId", "diagramId", "name"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
        diagramId: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        updatedById: { type: "string" },
      },
    },
  },
  {
    name: "uxxu_add_diagram_content",
    description: "Bulk-add elements and links to an existing diagram.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId", "diagramId"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
        diagramId: { type: "string" },
        connectionId: { type: "string" },
        elements: {
          type: "array",
          items: { type: "object" },
        },
        links: {
          type: "array",
          items: { type: "object" },
        },
      },
    },
  },
  {
    name: "uxxu_update_diagram_elements",
    description: "Update existing elements in a diagram. Each item must include id and diagram_id.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId", "diagramId", "items"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
        diagramId: { type: "string" },
        connectionId: { type: "string" },
        items: {
          type: "array",
          items: { type: "object" },
        },
      },
    },
  },
  {
    name: "uxxu_update_diagram_links",
    description: "Update existing links in a diagram. Each item must include id.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId", "diagramId", "items"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
        diagramId: { type: "string" },
        connectionId: { type: "string" },
        items: {
          type: "array",
          items: { type: "object" },
        },
      },
    },
  },
  {
    name: "uxxu_create_c4_diagram",
    description:
      "Create a C4 diagram and populate it from a model of actors, systems, applications, stores, components, and relationships. This is the main tool a chat model should use after understanding the project context.",
    inputSchema: {
      type: "object",
      required: ["organizationId", "projectId", "name", "diagramType", "elements"],
      properties: {
        organizationId: { type: "string" },
        projectId: { type: "string" },
        name: { type: "string" },
        diagramType: { type: ["string", "number"] },
        description: { type: "string" },
        connectionId: { type: "string" },
        autoLayout: { type: "boolean" },
        elements: {
          type: "array",
          items: {
            type: "object",
            required: ["key", "type", "name"],
            properties: {
              key: { type: "string" },
              type: { type: "string" },
              name: { type: "string" },
              description: { type: "string" },
              longDescription: { type: "string" },
              technology: { type: "string" },
              external: { type: "boolean" },
              status: { type: "string" },
              parentKey: { type: "string" },
              x: { type: "number" },
              y: { type: "number" },
              w: { type: "number" },
              h: { type: "number" }
            }
          }
        },
        relationships: {
          type: "array",
          items: {
            type: "object",
            required: ["from", "to"],
            properties: {
              from: { type: "string" },
              to: { type: "string" },
              note: { type: "string" },
              fromConnector: { type: "number" },
              toConnector: { type: "number" },
              position: { type: "number" }
            }
          }
        }
      },
    },
  },
];
