# design-system-mcp

A generic MCP (Model Context Protocol) server that exposes design system component knowledge to AI assistants. Works with **any design system** that provides a conforming knowledge JSON file.

## Quick Start

```bash
npx design-system-mcp
```

Requires `KNOWLEDGE_PATH` environment variable pointing to a knowledge JSON file.

## Usage with VS Code / Copilot

Add to your project's `.vscode/mcp.json`:

```json
{
  "mcpServers": {
    "design-system": {
      "command": "npx",
      "args": ["design-system-mcp"],
      "env": {
        "KNOWLEDGE_PATH": "./node_modules/package/knowledge/knowledge.json"
      }
    }
  }
}
```

## Available Tools

| Tool | Description |
|------|-------------|
| `list_components` | Browse all available components, optionally filter by category |
| `get_component` | Get full details for a specific component (props, examples, guidelines) |
| `get_component_props` | Get focused props table with types, defaults, and usage hints |
| `get_component_from_code` | Detect components in JSX code OR suggest components for a use case |
| `get_component_usage_snippet` | Get a ready-to-paste JSX snippet with import and required props |
| `search_components` | Search components by keyword across all fields |
| `get_related_components` | Find components commonly used alongside a given component |

## Knowledge JSON Schema

The knowledge file lives at `knowledge/knowledge.json` and must conform to this structure:

```json
{
  "$schema": "knowledge-schema.json",
  "packageName": "@your-org/design-system",
  "version": "1.0.0",
  "generatedAt": "2024-01-01T00:00:00.000Z",
  "totalComponents": 50,
  "components": {
    "Button": {
      "name": "Button",
      "exportName": "Button",
      "importStatement": "import { Button } from '@your-org/design-system'",
      "category": "Global Components/Buttons",
      "description": "A clickable button component",
      "usageGuidelines": ["Use for primary actions"],
      "avoidGuidelines": ["Don't use for navigation"],
      "lastUpdated": "2024-01-01",
      "owner": "Design Team",
      "props": {
        "variant": {
          "type": "oneOf",
          "values": ["primary", "secondary"],
          "required": true,
          "default": "primary",
          "description": "Visual style variant"
        }
      },
      "examples": [
        {
          "name": "Primary",
          "props": { "variant": "primary", "children": "Click me" },
          "code": "<Button variant=\"primary\">Click me</Button>"
        }
      ],
      "relatedComponents": ["Icon", "Loader"]
    }
  }
}
```

## Generating the Knowledge File

This repo ships a reference generator at [`scripts/generate-knowledge.js`](scripts/generate-knowledge.js). It parses your component source to produce `knowledge/knowledge.json` automatically, so you don't hand-write it. It:

- Reads the canonical component exports from `src/index.js` (`export { Name } from './Path/File'`)
- Parses each component's `PropTypes` and `defaultProps` via Babel AST to build the `props` table (types, defaults, `oneOf` values, descriptions)
- Pulls usage examples from stories/docs into the `examples` array
- Writes the result to `knowledge/knowledge.json`, stamping `packageName` (from `package.json`), `version`, `generatedAt`, and `totalComponents`

Run it directly:

```bash
node scripts/generate-knowledge.js
```

It expects `@babel/parser` and `@babel/traverse` to be available (install them as dev dependencies if needed).

## For Design System Maintainers

To make your design system compatible with this MCP server:

1. Adapt [`scripts/generate-knowledge.js`](scripts/generate-knowledge.js) to your repo (or write a script that emits a `knowledge.json` matching the schema above)
2. Run it as part of your `postbuild` npm script so the knowledge stays in sync with your components
3. Include the `knowledge/` directory in your npm package's `files` array so consumers can point `KNOWLEDGE_PATH` at it

Example `package.json` additions:

```json
{
  "scripts": {
    "postbuild": "npm run generate:knowledge",
    "generate:knowledge": "node scripts/generate-knowledge.js"
  },
  "files": ["dist", "knowledge"]
}
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `KNOWLEDGE_PATH` | Yes | Path to the knowledge JSON file (resolved relative to CWD) |

## License

MIT
