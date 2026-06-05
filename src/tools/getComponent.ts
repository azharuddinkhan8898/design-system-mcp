import type { KnowledgeFile } from "../types.js";

export function getComponent(
  knowledge: KnowledgeFile,
  args: { name: string }
) {
  const component = knowledge.components[args.name];

  if (!component) {
    // Try case-insensitive lookup
    const key = Object.keys(knowledge.components).find(
      (k) => k.toLowerCase() === args.name.toLowerCase()
    );
    if (key) {
      return knowledge.components[key];
    }
    return {
      error: `Component "${args.name}" not found.`,
      availableComponents: Object.keys(knowledge.components).sort(),
    };
  }

  return component;
}
