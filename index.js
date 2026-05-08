import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import WebSocket from "ws";

const TD_WS_URL = process.env.TD_WS_URL || "ws://localhost:9980";

let ws = null;
let connected = false;

function connectTD() {
  ws = new WebSocket(TD_WS_URL);

  ws.on("open", () => {
    connected = true;
    console.error(`[td-mcp] Connected to TouchDesigner at ${TD_WS_URL}`);
  });

  ws.on("close", () => {
    connected = false;
    console.error("[td-mcp] Disconnected from TouchDesigner. Reconnecting in 3s...");
    setTimeout(connectTD, 3000);
  });

  ws.on("error", (err) => {
    console.error(`[td-mcp] WebSocket error: ${err.message}`);
  });
}

function sendAndWait(payload, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    if (!connected) {
      reject(new Error("Not connected to TouchDesigner. Is TD running with the WebSocket server?"));
      return;
    }

    const timer = setTimeout(() => {
      reject(new Error("TouchDesigner response timeout"));
    }, timeoutMs);

    ws.once("message", (data) => {
      clearTimeout(timer);
      resolve(data.toString());
    });

    ws.send(JSON.stringify(payload));
  });
}

function sendFire(payload) {
  if (!connected) {
    throw new Error("Not connected to TouchDesigner. Is TD running with the WebSocket server?");
  }
  ws.send(JSON.stringify(payload));
}

// --- MCP Server Setup ---

const server = new McpServer({
  name: "touchdesigner",
  version: "1.0.0",
});

// Tool 1: Get TD project info
server.tool(
  "td_get_info",
  "Get TouchDesigner project info (FPS, frame, operators, etc.)",
  {},
  async () => {
    try {
      const result = await sendAndWait({ action: "get_info" });
      return { content: [{ type: "text", text: result }] };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
  }
);

// Tool 2: Set operator parameter
server.tool(
  "td_set_parameter",
  "Set a parameter value on a TouchDesigner operator",
  {
    path: z.string().describe("Operator path, e.g. /project1/geo1"),
    param: z.string().describe("Parameter name, e.g. tx, ty, tz, rx, ry, rz, sx, sy, sz"),
    value: z.union([z.number(), z.string()]).describe("Value to set"),
  },
  async ({ path, param, value }) => {
    try {
      const result = await sendAndWait({
        action: "set_parameter",
        path,
        param,
        value,
      });
      return { content: [{ type: "text", text: result || `Set ${path}.par.${param} = ${value}` }] };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
  }
);

// Tool 3: Get operator parameter
server.tool(
  "td_get_parameter",
  "Get a parameter value from a TouchDesigner operator",
  {
    path: z.string().describe("Operator path, e.g. /project1/geo1"),
    param: z.string().describe("Parameter name"),
  },
  async ({ path, param }) => {
    try {
      const result = await sendAndWait({
        action: "get_parameter",
        path,
        param,
      });
      return { content: [{ type: "text", text: result }] };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
  }
);

// Tool 4: Run Python script in TD
server.tool(
  "td_run_script",
  "Execute Python code inside TouchDesigner",
  {
    code: z.string().describe("Python code to execute in TouchDesigner's Python environment"),
  },
  async ({ code }) => {
    try {
      const result = await sendAndWait({
        action: "run_script",
        code,
      }, 10000);
      return { content: [{ type: "text", text: result || "Script executed successfully" }] };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
  }
);

// Tool 5: Create operator
server.tool(
  "td_create_op",
  "Create a new operator in TouchDesigner",
  {
    parent: z.string().describe("Parent operator path, e.g. /project1"),
    type: z.string().describe("Operator type, e.g. 'circleSOP', 'noiseTOP', 'waveCHOP', 'textDAT'"),
    name: z.string().optional().describe("Optional name for the new operator"),
  },
  async ({ parent, type, name }) => {
    try {
      const result = await sendAndWait({
        action: "create_op",
        parent,
        type,
        name,
      });
      return { content: [{ type: "text", text: result || `Created ${type} in ${parent}` }] };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
  }
);

// Tool 6: Connect operators
server.tool(
  "td_connect",
  "Connect two operators in TouchDesigner",
  {
    from: z.string().describe("Source operator path"),
    to: z.string().describe("Destination operator path"),
    fromIndex: z.number().optional().describe("Source output index (default 0)"),
    toIndex: z.number().optional().describe("Destination input index (default 0)"),
  },
  async ({ from, to, fromIndex, toIndex }) => {
    try {
      const result = await sendAndWait({
        action: "connect",
        from,
        to,
        fromIndex: fromIndex ?? 0,
        toIndex: toIndex ?? 0,
      });
      return { content: [{ type: "text", text: result || `Connected ${from} → ${to}` }] };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
  }
);

// Tool 7: Delete operator
server.tool(
  "td_delete_op",
  "Delete an operator in TouchDesigner",
  {
    path: z.string().describe("Operator path to delete"),
  },
  async ({ path }) => {
    try {
      const result = await sendAndWait({ action: "delete_op", path });
      return { content: [{ type: "text", text: result || `Deleted ${path}` }] };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
  }
);

// Tool 8: List children of an operator
server.tool(
  "td_list_children",
  "List child operators of a given parent in TouchDesigner",
  {
    path: z.string().describe("Parent operator path, e.g. /project1"),
    depth: z.number().optional().describe("Search depth (default 1)"),
  },
  async ({ path, depth }) => {
    try {
      const result = await sendAndWait({
        action: "list_children",
        path,
        depth: depth ?? 1,
      });
      return { content: [{ type: "text", text: result }] };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }], isError: true };
    }
  }
);

// Start
connectTD();

await server.connect(new StdioServerTransport());
