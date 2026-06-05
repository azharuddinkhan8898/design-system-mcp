#!/usr/bin/env node

import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadKnowledge } from "./utils/loadKnowledge.js";
import { listComponents } from "./tools/listComponents.js";
import { getComponent } from "./tools/getComponent.js";
import { getComponentProps } from "./tools/getComponentProps.js";
import { getComponentFromCode } from "./tools/getComponentFromCode.js";
import { getComponentUsageSnippet } from "./tools/getComponentUsageSnippet.js";
import { searchComponents } from "./tools/searchComponents.js";
import { getRelatedComponents } from "./tools/getRelatedComponents.js";

const knowledge = loadKnowledge();

const componentNames = Object.keys(knowledge.components).join(", ");
const componentList = Object.keys(knowledge.components);

const server = new McpServer({
  name: `design-system-mcp (${knowledge.packageName})`,
  version: "1.0.0",
  description: `Design system component library MCP for "${knowledge.packageName}" (v${knowledge.version}) with ${knowledge.totalComponents} components. Use these tools whenever the user asks about UI components, design system usage, component props, how to build UI, or mentions "${knowledge.packageName}", design system, component, UI elements, or any of these components: ${componentNames}.`,
});

// Resource: full component index (static)
server.registerResource(
  "component-index",
  "design-system://components",
  {
    mimeType: "application/json",
    description: `Full index of all ${knowledge.totalComponents} components in the ${knowledge.packageName} design system, with names, categories, and descriptions.`,
  },
  async (uri) => ({
    contents: [
      {
        uri: uri.toString(),
        mimeType: "application/json",
        text: JSON.stringify(listComponents(knowledge, {}), null, 2),
      },
    ],
  })
);

// Resource: individual component detail (template)
server.registerResource(
  "component",
  new ResourceTemplate("design-system://components/{name}", {
    list: async () => ({
      resources: componentList.map((name) => ({
        uri: `design-system://components/${name}`,
        name,
        mimeType: "application/json",
        description: knowledge.components[name]?.description ?? "",
      })),
    }),
    complete: {
      name: async (value) =>
        componentList.filter((n) => n.toLowerCase().startsWith(value.toLowerCase())),
    },
  }),
  {
    mimeType: "application/json",
    description: `Full details for a ${knowledge.packageName} component (props, examples, usage, related). URI pattern: design-system://components/{ComponentName}`,
  },
  async (uri, variables) => {
    const result = getComponent(knowledge, { name: variables.name as string });
    return {
      contents: [
        {
          uri: uri.toString(),
          mimeType: "application/json",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  }
);

// Tool: list_components
server.registerTool(
  "list_components",
  {
    title: "List Components",
    description: `List all available UI components from the ${knowledge.packageName} design system. Use this when the user asks "what components are available", "show me all components", "what does the design system have", or wants to browse the component library. Returns component names, categories, and descriptions.`,
    inputSchema: {
      category: z
        .string()
        .optional()
        .describe("Filter by category name (partial match)"),
    },
  },
  async (args) => ({
    content: [
      { type: "text", text: JSON.stringify(listComponents(knowledge, args), null, 2) },
    ],
  })
);

// Tool: get_component
server.registerTool(
  "get_component",
  {
    title: "Get Component",
    description: `Get full details about a specific UI component from ${knowledge.packageName}. Use this when the user asks about a specific component like "what is Button", "tell me about Modal", "how does Accordion work", "what does X component do", or "what does ${knowledge.packageName} expose for Y". Returns props, examples, usage guidelines, and related components.`,
    inputSchema: {
      name: z.string().describe("Component name (e.g. 'Button', 'Modal')"),
    },
  },
  async (args) => ({
    content: [
      { type: "text", text: JSON.stringify(getComponent(knowledge, args), null, 2) },
    ],
  })
);

// Tool: get_component_props
server.registerTool(
  "get_component_props",
  {
    title: "Get Component Props",
    description: `Get the props/API reference for a UI component from ${knowledge.packageName}. Use this when the user asks "what props does X accept", "what are the options for Button", "what parameters does Modal take", or needs to know types, required props, default values, or available variants of a component.`,
    inputSchema: {
      name: z.string().describe("Component name (e.g. 'Button', 'Accordion')"),
    },
  },
  async (args) => ({
    content: [
      { type: "text", text: JSON.stringify(getComponentProps(knowledge, args), null, 2) },
    ],
  })
);

// Tool: get_component_from_code
server.registerTool(
  "get_component_from_code",
  {
    title: "Get Component From Code",
    description: `Identify ${knowledge.packageName} design system components used in existing code, validate their props, or suggest which components to use for a given UI need. Use this when: (1) the user shares JSX code and wants to know which design system components are in it or if props are correct, or (2) the user describes a UI need like "I need a popup" or "something for notifications" and wants component suggestions.`,
    inputSchema: {
      code: z
        .string()
        .optional()
        .describe("JSX code snippet to analyze for design system components"),
      description: z
        .string()
        .optional()
        .describe(
          "Natural language description of what you need (e.g. 'a modal dialog with close button')"
        ),
    },
  },
  async (args) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(getComponentFromCode(knowledge, args), null, 2),
      },
    ],
  })
);

// Tool: get_component_usage_snippet
server.registerTool(
  "get_component_usage_snippet",
  {
    title: "Get Component Usage Snippet",
    description: `Get a ready-to-use JSX code example for a ${knowledge.packageName} component with the correct import statement and all required props filled in. Use when the user asks "how do I use Button", "give me example code for Modal", "show me how to implement X component", or needs a copy-paste JSX snippet.`,
    inputSchema: {
      name: z.string().describe("Component name (e.g. 'Button', 'Toast')"),
      variant: z
        .string()
        .optional()
        .describe(
          "Specific variant/example name (e.g. 'Primary', 'Secondary'). Lists available variants if not found."
        ),
    },
  },
  async (args) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(getComponentUsageSnippet(knowledge, args), null, 2),
      },
    ],
  })
);

// Tool: search_components
server.registerTool(
  "search_components",
  {
    title: "Search Components",
    description: `Search the ${knowledge.packageName} design system for components matching a keyword or concept. Use this when the user asks "is there a component for X", "find me a Y component", "what button/modal/input does the design system have", "what component should I use for Z", or any question about finding UI components in the library.`,
    inputSchema: {
      query: z
        .string()
        .describe("Search query (e.g. 'navigation', 'form input', 'modal', 'button')"),
    },
  },
  async (args) => ({
    content: [
      { type: "text", text: JSON.stringify(searchComponents(knowledge, args), null, 2) },
    ],
  })
);

// Tool: get_related_components
server.registerTool(
  "get_related_components",
  {
    title: "Get Related Components",
    description: `Find UI components from ${knowledge.packageName} that are commonly used alongside or related to a given component. Use when the user asks "what goes well with Button", "related components to Modal", or wants to build a complete UI section and needs to know companion components.`,
    inputSchema: {
      name: z.string().describe("Component name to find related components for"),
    },
  },
  async (args) => ({
    content: [
      {
        type: "text",
        text: JSON.stringify(getRelatedComponents(knowledge, args), null, 2),
      },
    ],
  })
);

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(
    `Design System MCP server started for ${knowledge.packageName} v${knowledge.version}\n` +
      `Loaded ${knowledge.totalComponents} components\n`
  );
}

main().catch((error) => {
  process.stderr.write(`Fatal error: ${error}\n`);
  process.exit(1);
});
