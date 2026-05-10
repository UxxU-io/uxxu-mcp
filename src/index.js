#!/usr/bin/env node
import process from "node:process";

import { CfiveApiClient } from "./cfive-client.js";
import { loadLocalEnv } from "./load-env.js";
import { TOOL_DEFINITIONS } from "./tool-definitions.js";

const JSON_RPC_VERSION = "2.0";
const MCP_PROTOCOL_VERSION = "2024-11-05";

loadLocalEnv();

function success(text) {
  return {
    content: [
      {
        type: "text",
        text,
      },
    ],
  };
}

function pretty(value) {
  return JSON.stringify(value, null, 2);
}

class StdioJsonRpcServer {
  constructor() {
    this.buffer = Buffer.alloc(0);
    this.initialized = false;
    this.client = null;
  }

  start() {
    process.stdin.on("data", (chunk) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.processBuffer();
    });

    process.stdin.on("end", () => process.exit(0));
  }

  processBuffer() {
    while (true) {
      const headerEnd = this.buffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) return;

      const headerText = this.buffer.subarray(0, headerEnd).toString("utf8");
      const headers = new Map();
      for (const line of headerText.split("\r\n")) {
        const separatorIndex = line.indexOf(":");
        if (separatorIndex === -1) continue;
        const key = line.slice(0, separatorIndex).trim().toLowerCase();
        const value = line.slice(separatorIndex + 1).trim();
        headers.set(key, value);
      }

      const contentLength = Number(headers.get("content-length"));
      if (!Number.isFinite(contentLength)) {
        this.buffer = Buffer.alloc(0);
        return;
      }

      const messageStart = headerEnd + 4;
      const messageEnd = messageStart + contentLength;
      if (this.buffer.length < messageEnd) return;

      const body = this.buffer.subarray(messageStart, messageEnd).toString("utf8");
      this.buffer = this.buffer.subarray(messageEnd);

      let message;
      try {
        message = JSON.parse(body);
      } catch (error) {
        this.sendError(null, -32700, `Invalid JSON: ${error.message}`);
        continue;
      }

      this.handleMessage(message).catch((error) => {
        if (message?.id !== undefined) {
          this.sendError(message.id, -32603, error.message);
        }
      });
    }
  }

  send(payload) {
    const body = JSON.stringify(payload);
    const header = `Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n`;
    process.stdout.write(header);
    process.stdout.write(body);
  }

  sendResult(id, result) {
    this.send({
      jsonrpc: JSON_RPC_VERSION,
      id,
      result,
    });
  }

  sendError(id, code, message, data) {
    this.send({
      jsonrpc: JSON_RPC_VERSION,
      id,
      error: {
        code,
        message,
        ...(data !== undefined ? { data } : {}),
      },
    });
  }

  getClient() {
    if (!this.client) {
      this.client = new CfiveApiClient();
    }
    return this.client;
  }

  async handleToolCall(name, args = {}) {
    const client = this.getClient();
    const normalizedName = String(name || "").replace(/^uxxu_/, "cfive_");

    switch (normalizedName) {
      case "cfive_list_projects":
        return success(pretty(await client.listProjects(args.organizationId)));
      case "cfive_create_project":
        return success(pretty(await client.createProject(args)));
      case "cfive_update_project":
        return success(pretty(await client.updateProject(args)));
      case "cfive_list_diagrams":
        return success(pretty(await client.listDiagrams(args.organizationId, args.projectId)));
      case "cfive_get_project":
        return success(pretty(await client.getProject(args.organizationId, args.projectId)));
      case "cfive_get_project_object_model":
        return success(
          pretty(await client.getProjectObjectModel(args.organizationId, args.projectId)),
        );
      case "cfive_get_project_context":
        return success(
          pretty(await client.getProjectContext(args.organizationId, args.projectId)),
        );
      case "cfive_get_diagram":
        return success(
          pretty(await client.getDiagram(args.organizationId, args.projectId, args.diagramId)),
        );
      case "cfive_create_diagram":
        return success(pretty(await client.createDiagram(args)));
      case "cfive_update_diagram":
        return success(pretty(await client.updateDiagram(args)));
      case "cfive_add_diagram_content":
        return success(pretty(await client.addBulk(args)));
      case "cfive_update_diagram_elements":
        return success(pretty(await client.updateElements(args)));
      case "cfive_update_diagram_links":
        return success(pretty(await client.updateLinks(args)));
      case "cfive_create_c4_diagram":
        return success(pretty(await client.createC4Diagram(args)));
      default:
        throw new Error(`Unknown tool "${name}"`);
    }
  }

  async handleMessage(message) {
    if (!message || typeof message !== "object") {
      throw new Error("Invalid message");
    }

    if (message.method === "notifications/initialized") {
      return;
    }

    switch (message.method) {
      case "initialize": {
        this.initialized = true;
        this.sendResult(message.id, {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: {},
          },
          serverInfo: {
            name: "uxxu-mcp",
            version: "0.1.0",
          },
        });
        return;
      }
      case "ping":
        this.sendResult(message.id, {});
        return;
      case "tools/list":
        this.sendResult(message.id, { tools: TOOL_DEFINITIONS });
        return;
      case "tools/call": {
        const result = await this.handleToolCall(
          message.params?.name,
          message.params?.arguments || {},
        );
        this.sendResult(message.id, result);
        return;
      }
      case "shutdown":
        this.sendResult(message.id, {});
        return;
      case "exit":
        process.exit(0);
        return;
      default:
        if (message.id !== undefined) {
          this.sendError(message.id, -32601, `Method not found: ${message.method}`);
        }
    }
  }
}

const server = new StdioJsonRpcServer();
server.start();
