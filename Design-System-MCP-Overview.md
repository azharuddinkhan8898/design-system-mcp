# Design System MCP

*A tool I built that connects our design system directly to AI coding assistants.*

---

## What I Built

I built an **MCP server** that plugs a design system straight into AI coding assistants (GitHub Copilot, Cursor, Claude, etc.).

Out of the box, every developer now has an AI assistant in their editor — but that assistant **doesn't know our design system**. The design system is installed as a package in `node_modules` — to the AI it's essentially a **black box**: it can't see how the components are meant to be used, what props they take, or which ones even exist. So ask it to build UI and it'll happily invent a `<Button color="blue">` that doesn't exist in our library. This server fixes that: it feeds our real design system knowledge to the AI, turning that black box into something the AI fully understands.

The result: a developer asks a UI question in plain English, and the AI **writes the correct code directly into the file** — the right component, the right props, the right import — because the AI has edit access to the codebase. There's no copy-pasting; the working code just appears, grounded in the components we actually ship.

It's also **design-system-agnostic**. It reads a single knowledge file describing the components, so the same server works for *any* design system. Nothing is hard-coded.

---

## What It Does

Once it's connected, a developer just talks to their AI assistant like they already do:

> **Developer:** "I need a confirmation popup with a cancel and confirm button."
>
> **AI (using the MCP):** *looks up the `Modal` component, then writes it straight into the file* — correct import, required props filled in, ready to run.

This works in both directions:

- **Writing new UI** — the AI picks the right component and adds it to the code itself.
- **Editing existing UI** — if a design-system component is *already* in the code and you ask the AI to change it or fix a bug, the AI now has the component's full spec (props, types, valid variants, guidelines) on hand. Instead of guessing, it can make the fix correctly and with ease — no more hallucinated props or invalid values.

Under the hood, I exposed eight capabilities that the AI can call automatically based on what's asked:

| Capability | What the developer can ask |
|-----------|----------------------------|
| **List components** | "What components do we have?" / "Show me everything in the buttons category." |
| **Get component details** | "Tell me about the Modal component." |
| **Get props / API** | "What props does Button accept?" / "What variants are valid?" |
| **Detect components in code** | Paste JSX → "Are these the right components, and are the props valid?" |
| **Suggest components for a need** | "I need something for notifications." → ranked suggestions |
| **Get a usage snippet** | "Give me example code for a primary Button." → copy-paste-ready JSX |
| **Search** | "Is there a component for navigation?" |
| **Find related components** | "What's commonly used with Modal?" |

Two of these were the most interesting to build:

- **Detect components in code** — the developer pastes existing JSX and the server identifies which design-system components are present, then flags **missing required props** and **unknown props**. It's effectively a lightweight, on-demand design-system linter.
- **Suggest components for a need** — the developer describes a UI need in plain English and gets a *ranked* list of best-matching components, scored across name, category, description, and props, each with its import statement and required props.

---

## How It Works Behind The Scenes

The system has two parts I built: a **build-time generator** and a **runtime server**.

```
  ┌─────────────────────────┐        ┌──────────────────────┐
  │  Design System Source    │        │   knowledge.json      │
  │  (components, PropTypes,  │  ───▶  │  (machine-readable    │
  │   stories/examples)       │  gen   │   component catalog)  │
  └─────────────────────────┘        └──────────┬───────────┘
                                                  │ loaded at startup
                                                  ▼
  ┌──────────────┐   MCP    ┌─────────────────────────────────┐
  │  AI Assistant │ ◀──────▶ │   design-system-mcp server       │
  │  (Copilot/    │  tools   │   • list / search / details      │
  │   Cursor/     │          │   • props / snippets             │
  │   Claude)     │          │   • detect-in-code / suggest     │
  └──────┬───────┘          └─────────────────────────────────┘
         │
         ▼
   Developer asks a question in the editor, in plain English
```

### 1. The Knowledge File (the single source of truth)

Everything the server knows comes from one `knowledge.json` file — a structured catalog of every component: name, category, description, import statement, full props table (types, defaults, required flags, valid values), usage/avoid guidelines, code examples, and related components.

I didn't want to hand-write or maintain that by hand, so I wrote a **generator script** that produces it automatically. It:

- Reads the canonical component exports from the design system's source.
- Parses each component's `PropTypes` and `defaultProps` via a Babel AST parse to build the props table automatically.
- Pulls usage examples from stories/docs.
- Stamps metadata (package name, version, component count, timestamp) and writes the file.

This keeps the AI's knowledge **in sync with the real code** — re-run the generator whenever the design system changes, and the knowledge updates with it.

### 2. The MCP Server (the runtime)

A small Node.js/TypeScript server built on the official MCP SDK. On startup it:

1. Loads the `knowledge.json` file into memory (path given via a `KNOWLEDGE_PATH` env variable).
2. Registers its tools and resources with the AI assistant, with rich descriptions that tell the AI *when* to reach for each one.
3. Communicates with the editor over **stdio** — a local, fast, no-network channel. Nothing leaves the machine.

When a question comes in, the AI picks the right tool, the server answers from the in-memory catalog in milliseconds, and the AI weaves that into its reply. Because every answer comes from our catalog, the AI **can't invent** components or props that don't exist.

### Architecture at a glance

- **Stack:** TypeScript + Node.js (18+), official `@modelcontextprotocol/sdk`.
- **Transport:** stdio — local, private, zero infrastructure.
- **Design:** one tool = one file — clean separation, easy to extend with new capabilities.
- **Footprint:** a single runtime dependency; runs as `npx design-system-mcp`. No database, no hosting, no API keys.
- **Reusability:** fully driven by the knowledge file — the same binary serves any design system.

---

## Setup

It's a one-time, few-line config. A project adds this to its `.vscode/mcp.json`:

```json
{
  "mcpServers": {
    "design-system": {
      "command": "npx",
      "args": ["design-system-mcp"],
      "env": {
        "KNOWLEDGE_PATH": "./node_modules/<our-design-system>/knowledge/knowledge.json"
      }
    }
  }
}
```

That's it — the server starts automatically with the editor. No infrastructure to host or maintain.

---

## What It Adds

- **Turns the black box into context.** The design system package is opaque to the AI on its own; this gives the AI a full, accurate picture of every component it can use and edit.
- **Hands-free code.** With edit access, the AI doesn't just suggest — it writes the component into the file correctly, so the working code appears with no copy-paste.
- **Easier bug fixes & changes.** When a component is already in the code, the AI has its full spec on hand and can change it or fix bugs with confidence instead of guessing.
- **No context-switching.** Developers stay in the editor instead of digging through Storybook or docs.
- **Right the first time.** The AI knows required props, valid variants, and import paths, so there's less back-and-forth fixing mistakes later.
- **Discovery.** Developers find components they didn't know existed ("is there a component for X?") instead of rebuilding them.
- **Consistency.** Because the AI is constrained to components we actually ship, the UI built through it naturally stays aligned with the design system.

---

## In One Sentence

*I made our design system speak the AI's language — so a developer's assistant now recommends the right component, with the right props, the first time, without anyone leaving their editor.*
